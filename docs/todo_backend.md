# Backend TODO — owner: Tony

Reviewed against `backend-v2` @ `c0155ec`. Everything below was reproduced against the running API
after that commit. Items you fixed have been removed.

---

## 1. HIGH — one socket per account, so a second tab breaks presence and delivery

The defence happens on a single machine, with several tabs or browsers open at once. That is the
one case this breaks.

[chat.gateway.ts:24](../backend/src/modules/chat/chat.gateway.ts) keys connections by user:

```js
private clients: Map<number, AuthenticatedSocket> = new Map();
```

One socket per account. A second tab overwrites the first, and `close` deletes the account's only
entry regardless of how many tabs are still open. Message delivery, notifications and status
broadcasts all read through that single entry.

Measured with two browser contexts driving the app (14 presence cases, 11 passed):

```
T4b  with two tabs open, tab 1 receives a message      expected true    got false
T5   closing ONE of two tabs, account stays online     expected online  got offline
T5b  the surviving tab still receives                  expected true    got false
```

So: open the app in two tabs and the older one goes deaf. Close either one and the account is
marked offline while still being used — and the tab that is still open stops receiving messages
entirely, with no error and no reconnect, because the gateway has forgotten it.

**Fix:** `Map<number, Set<AuthenticatedSocket>>`. Add the socket on connect; on close remove *that*
socket and only write `is_online = false` when the set is empty; send to every socket in the set in
`handleMessage`, `sendNotification` and `broadcastStatus`.

**What already works, so it does not need touching:** login, logout, navigation, page reload, two
different accounts side by side, and closing the last tab all set presence correctly. A reload in
particular is clean — the client closes its socket before opening the new one, so the ordering
holds. The single-socket map is the only defect.

## 2. HIGH — the seed invents `is_online`, so half the site is permanently "online"

[seed.ts:50](../backend/src/db/seed.ts) inserts a random `is_online` with the rest of the profile.
Right now **255 of 500 profiles claim to be online** while no socket exists for any of them:

```
$ SELECT count(*) FROM profiles WHERE is_online = true;
 255
```

Nothing will ever clear them: the flag is only written to `false` by a socket closing, and these
accounts never connect. An evaluator browsing the site sees half of it permanently online, and the
green dot stops meaning anything.

**Fix:** seed `is_online = FALSE` for everyone. `last_seen` can stay random — that is the field that
is supposed to look lived-in.

## 3. MEDIUM — `is_online` is never reset when the server starts

If the backend stops while anyone is connected, their `close` handler never runs and they stay
online in the database forever. This is not hypothetical — it happened here when `tsx watch`
restarted mid-session.

**Fix:** `UPDATE profiles SET is_online = FALSE` once at boot, before the gateway accepts
connections. Two lines, and it makes the flag self-healing after any crash or restart.

## 4. Distance lost its rounding, which gives back most of what S2 removed

`calculateDistanceKm` used to return `Math.round(R * c * 10) / 10`. It now returns the raw float:

```
$ curl -s /api/browsing/candidates -H "Authorization: Bearer <token>"
"distance":3.534099240861128
```

Coordinates are gone from the payload, which was the point of S2 — but a distance at fifteen
decimals is a precise radius around a known centre. A user can set their own location by hand, so
reading the same target from three chosen positions trilaterates their exact coordinates. That is
the result S2 was meant to prevent.

Rounding to 0.1 km changes nothing on screen — the UI prints `3.5 km` either way — and removes the
attack. `matchScore` can keep the unrounded value internally; only the field that leaves the server
needs it.

## 5. No pagination on browsing or search — low priority, but it has to be server-side

The candidate query still has no `LIMIT`/`OFFSET`: every request reads all matching rows with their
tag arrays, computes a distance for each in JS, scores and sorts the whole set, and sends the lot.

Slicing in the browser would shrink the *display* only — the database has already read every row,
the server has already scored everything, and the payload has already crossed the network. Paging
and ranking have to live in the same place, and the ranking is here.

Genuinely low priority: at 500 profiles it is not measurable and the defence will not exercise it.

## Smaller notes

- **Logout is client-side only.** A stolen JWT stays valid for its full lifetime; the frontend can
  only forget it, not revoke it. Standard for stateless tokens, and only fixable server-side with a
  blocklist. Worth knowing rather than necessarily doing.
- **`/uploads` is unauthenticated**, so photo URLs keep working for anyone who has them, including
  after a block. Filenames are `crypto.randomBytes(16)` now, so they are no longer guessable.
- **`broadcastStatus` goes to every connected client**, so everyone learns when anyone connects,
  including people who have blocked each other. Harmless today, worth knowing.
- **The test suite still mocks `pool.query` wholesale**, `end-to-end.test.ts` included, so no test
  executes real SQL and no SQL error of any kind is catchable. That is how the report bug survived
  its green tests. Worth knowing when reading the 115 passing tests.

---

## Not on this list, on purpose

**Location handling** is frontend work. The browser already has the GPS fix, and turning coordinates
into a place name needs no server involvement — the backend keeps storing whatever `latitude`,
`longitude` and `locationName` it is given. Nothing needed from you.
