# Backend TODO — owner: Tony

Last reviewed against `backend-v2` @ `5cf5fae`.

**Cleared since the last version** — all verified on that branch and removed from this file:
`/browsing` now parses its NUMERIC columns, `shared/types.ts` no longer types wire fields as `Date`,
receiving a message now creates a notification and pushes it over the socket, the forgot/reset
password validators are wired into the controller, the N+1 loop in `getUserConversations` is gone,
and the unused `isSearch` parameter has been removed.

Eight items left.

---

## 1. A failed reset email returns 500, which reveals whether an account exists

[auth.service.ts:131](../backend/src/modules/auth/auth.service.ts) awaits `sendPasswordResetEmail`
without guarding it, so an SMTP failure propagates and the controller answers
`500 { error: "Failed to process request" }`.

That breaks the anti-enumeration design of the endpoint. `requestPasswordReset` returns early with
a `200` when the email is unknown, and only reaches the mail call when the account **does** exist:

| Email submitted | Response |
| --- | --- |
| not registered | `200` |
| registered, mail send fails | `500` |

The response body is already identical in both cases, which is the right instinct — the status code
undoes it. An attacker does not use the UI; they read the status code, and learn whether a given
person has an account on a dating site. Nothing the frontend does can mask that.

**Registration already handles this correctly.** `registerUser` catches the failure, logs
`Failed to send verification email during registration`, and still returns 201. The reset path just
needs the same treatment: catch, log, return the neutral 200 either way.

Scope, honestly: this only leaks while SMTP is misconfigured. With working credentials the send
succeeds and both cases return 200. But a fresh clone is misconfigured by default, since
`.env.example` ships placeholder SMTP credentials — so password reset is broken out of the box for
anyone setting the project up, which is how I found it.

## 2. The suggestion list ranks on one criterion, not several

Found while writing [MATCHING.md](MATCHING.md), which documents the algorithm end to end.

The subject asks for two separate things. We have built the second but not the first:

> Matches must be intelligently determined³ based on:
> - Proximity to the user's geographical location.
> - The highest number of shared tags.
> - The highest "fame rating".
>
> ³ *Take multiple criteria into account.*

and then, separately:

> The list of suggested profiles must be **sortable** by age, location, "fame rating", and common
> tags.

The sortable half works. The ranking half does not: `candidates.sort()` compares exactly one field,
whichever the user picked, defaulting to distance alone. So a profile 400 m away with nothing in
common outranks one 2 km away sharing every interest — the opposite of "intelligently determined",
and it ignores the footnote asking for multiple criteria.

The subject also says *"priority should be given to users within the same geographical area"*. That
currently happens only as a side effect of the default sort, and disappears the moment the user
sorts by anything else.

**Suggested shape:** compute a relevance score once — normalise distance, shared tag count and fame
into comparable ranges, weight them, sum, and sort by that whenever no explicit sort is requested.
Keep the existing single-field sorts as user overrides on top. All three inputs are already on the
row, so this is arithmetic on data you have rather than new queries, and the sort is already in JS.

**Why this is yours and not mine.** Everything needed is in the response I receive, so I could score
and sort in the browser today and it would look identical. It stops being identical the moment
item 3 lands: with pagination the server must rank before it slices, otherwise the client only
reorders the page it was given and the best match stays stranded on page four. Ranking belongs
wherever the slicing happens. Ben and I weighed doing it frontend-side and chose this deliberately.

This is the one remaining gap I would expect an evaluator to actually probe, since "explain your
matching algorithm" is the obvious question for this project.

## 3. No pagination on browsing or search — low priority, but it has to be server-side

The candidate query has no `LIMIT`/`OFFSET`. Every request reads all matching rows with their tag
arrays, computes a distance for each in JS, sorts the whole set, and sends the lot.

**Why this cannot be solved on the frontend.** Slicing the array in the browser would show the user
twenty profiles, but by then the database has already read every row, the server has already
computed every distance and sorted everything, and the whole payload has already crossed the
network. The frontend can only make the *display* smaller; only the query can make the *work*
smaller.

It is also locked to the sort. Ordering by distance or common tags requires the full set in hand
first, so paginating client-side would mean fetching everything anyway. Sorting and paging have to
live in the same place, and the sorting is already here.

Priority is genuinely low: at 500 seeded profiles this is not measurable, and the defence will not
exercise it. Worth doing if the candidate query grows filters that widen the result set, or if you
are touching that function anyway.

---

## 4. The profile payload drops "I liked them", so a one-sided like is invisible

[profiles.service.ts:90](../backend/src/modules/profiles/profiles.service.ts) computes both
directions and then only exposes one of them:

```js
const { viewer_liked_them, they_liked_viewer } = likeRes.rows[0];
profile.hasLikedViewer = they_liked_viewer;
profile.isConnected    = viewer_liked_them && they_liked_viewer;   // the AND survives
// viewer_liked_them is never sent on its own
```

So from the frontend these two situations are identical:

| Situation | `hasLikedViewer` | `isConnected` |
| --- | --- | --- |
| I liked them, they have not liked back | `false` | `false` |
| Neither of us has liked the other | `false` | `false` |

The subject asks for this directly:

> Users must clearly see if the profile they are viewing has "liked" them or if they are already
> "connected". They must also have the option to **"unlike"** or disconnect from that profile.

I can offer "disconnect" for a match, because `isConnected` tells me. I cannot reliably offer
"remove my like" for a like that has not been reciprocated, because after a page reload I have no
way to know I sent it. Right now the profile page remembers it for the current visit only, which is
the best the payload allows and is wrong the moment someone refreshes.

Fix is one line — send `viewer_liked_them` as its own field:

```js
profile.hasLikedTarget = viewer_liked_them;
```

I will use it as soon as it exists and drop the local workaround.

## 5. The seed gives every profile exactly one photo, so the gallery is never exercised

[seed.ts:77](../backend/src/db/seed.ts) inserts a single picture per user with
`is_profile_picture = true`. Checked against the database: all 501 profiles have exactly one.

The subject allows *"up to 5 pictures, including one designated as the profile picture"*, and the
frontend supports all five — upload, choose the avatar, delete, and a gallery with thumbnails. None
of that is visible while browsing seeded data, because there is never a second photo to show. I had
to insert extra rows by hand to confirm the gallery works at all.

At the defence an evaluator browsing 500 profiles would never see a multi-photo profile and would
reasonably conclude the feature is missing.

Two lines in the seed loop: pick a count between 1 and 5, insert that many, mark only the first as
the profile picture. The URLs already use a per-user `picsum.photos` seed, so varying the suffix is
enough to get different images.

## 6. Every conversation is returned twice

`GET /api/chat/conversations` returns each mutual match duplicated. Confirmed against the running
API — a single match between two users came back as two identical objects, which React rejects as a
duplicate key and a user would see as the same conversation listed twice.

The cause is in the `mutual_matches` CTE in
[chat.service.ts](../backend/src/modules/chat/chat.service.ts):

```sql
WHERE (l1.liker_id = $1 OR l1.liked_id = $1)
```

For a reciprocal pair both like rows satisfy that condition:

| `l1` row | matched by | `match_user_id` |
| --- | --- | --- |
| `(501, 6)` | `liker_id = 501` | 6 |
| `(6, 501)` | `liked_id = 501` | 6 |

There is no `DISTINCT`, so both survive. Either add `SELECT DISTINCT`, or drop to
`WHERE l1.liker_id = $1` — one direction is enough, because the self-join already proves the like is
reciprocated.

The frontend deduplicates by match id for now; that filter is harmless once this is fixed.

## 7. Two different timestamp formats in the same API

Message rows serialise as proper ISO — `"2026-09-12T12:37:50.523Z"` — because the `pg` driver hands
the route a `Date` and `JSON.stringify` formats it. But the conversation list casts with
`created_at::text`:

```sql
lm.created_at::text AS "lastMessageCreatedAt"
```

which yields Postgres's own shape: `"2026-09-12 12:37:50.523296"` — a space instead of the `T`, and
no timezone at all.

A browser reads a bare timestamp like that as **local** time. The database stores UTC, so on a
machine at UTC+7 every conversation in the list was stamped seven hours ahead of the identical
message inside the thread. Both were describing the same message.

Dropping `::text` and letting the driver return a `Date` makes it match every other timestamp in the
API. The frontend normalises the bare form to UTC in the meantime, which is why the list and the
thread now agree.

## 8. A request, not a bug: an endpoint listing existing tags

`GET /api/tags` returning the names already in the `tags` table. One query, no
parameters.

**Why I am asking.** The subject requires tags to be *reusable* (IV.2) and makes the number of
shared tags one of the three things matches are ranked on (IV.3). Your implementation already
satisfies the reusable part correctly — there is one shared `tags` table and writing `coffee` reuses
the existing row instead of creating a second one. I verified that: after adding two tags from the
frontend the table was still at ten rows.

What is missing is a way for the reuse to actually happen. With nothing to suggest, the setup form
can only offer a list I hardcoded from the seed, so anything a user invents is invisible to everyone
else forever. And because the ranking compares tag names exactly, one person writing `coding` and
another writing `programming` share zero tags despite liking the same thing — a third of the
matching criteria quietly stops working.

To be clear about what this is: the subject does not ask for this endpoint. It asks for reusable
tags that drive matching, and this is the simplest way to make that true in practice rather than
only on paper. Low priority, small change.

---

## Not on this list, on purpose

**Location handling** is frontend work, not backend. The browser already has the GPS fix, and
turning coordinates into a place name needs no server involvement — the backend keeps storing
whatever `latitude`, `longitude` and `locationName` it is given. Nothing needed from you.
