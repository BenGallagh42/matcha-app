# Backend TODO - owner: Tony

Heads-up first: `ben` was rebuilt on top of the full history, and your branch is merged into it
(`315a1f6`, also on `master`). The school repo had been pushed to `ben` as a parentless commit,
which wiped everything before it. If you had `ben` checked out, reset it to `origin/ben` before
pushing again. From now on, branch from `ben`.

## 1. OAuth: the backend will not start on a fresh clone

Blocking for the evaluation. `env.ts` makes `FORTYTWO_CLIENT_ID`, `FORTYTWO_CLIENT_SECRET` and
`FORTYTWO_CALLBACK_URL` required, and `required()` throws at import. They are not in `.env.example`,
and `make` creates `.env` by copying `.env.example`. So on a clean clone the server crashes at boot
and the mandatory part never comes up - and the subject grades bonuses only if the mandatory part is
perfect.

It works on our machines only because we each added the three lines by hand.

Suggested fix: make them optional. When they are missing, `GET /api/auth/42` answers 503 with a
message naming the missing variable, and the rest of the app runs normally. Also list them in
`.env.example`, empty, with a comment - the secret itself must never be committed.

## 2. OAuth: signing in with 42 can take over an existing account

`authenticateWith42` looks the account up by **username**: `WHERE username = <42 login>`. Matcha
usernames are chosen freely at registration. So if someone registers as `jdupont`, the 42 student
whose login is `jdupont` signs straight into that account, no password asked. The email check only
runs when the username does not match, so it never protects this case.

Suggested fix: a `fortytwo_id` column holding the id from `/v2/me`, which never changes, and match on
that alone. Never sign into a password account by username.

## 3. OAuth: two more security points

- No `state` parameter in the authorize request, so the flow is open to login CSRF: a victim can be
  made to sign into the attacker's account. Generate one, keep it in a short-lived cookie, and refuse
  the callback when it does not match.
- The JWT is sent back in the query string (`/auth/success?token=`), so it lands in browser history
  and in any log that records URLs. Put it in the fragment instead (`#token=`): a fragment is never
  sent to a server. I will read it from there on the frontend once you switch.

Smaller: the OAuth token lasts `24h` while a normal login uses `JWT_EXPIRES_IN` (7 days).

**Frontend is ready for both.** `/auth/success` already reads `#token=` first and falls back to
`?token=`, so you can switch to the fragment without waiting for me.

## 3b. OAuth: declining on 42 shows raw JSON

When someone clicks "Deny" on the 42 page, 42 sends the browser to the callback with
`?error=access_denied` and no `code`. The callback answers `res.status(400).json(...)`, so the person
lands on a bare JSON page - it is a page navigation, not a fetch, so nothing of ours is there to
render it. The subject asks for errors to be handled gracefully.

Redirect instead, forwarding what 42 sent: `${FRONTEND_URL}/login?error=access_denied`. The login
page already turns `access_denied` into a sentence, and shows any other value after "Signing in with
42 failed:". Same for the "not configured" case from point 1: redirect there rather than answer JSON.

## 4. Refreshing a profile inflates its fame rating and spams its owner

Priority one: anyone can quadruple anyone's fame rating from the address bar.

`logProfileView` inserts a row into `views` and sends a `view` notification on **every** call, with
no check for a recent identical visit. `recalculateUserFameRating` then counts the raw rows. So one
hand on F5 moves a public score.

Measured against the running stack, user A opening user B's profile in a loop:

```
start         0 view rows   fame 13.49    0 notifications
after 5      5 view rows   fame 15.00    5 notifications
after 50    50 view rows   fame 60.00   50 notifications
```

Fifty reloads, and B's public fame goes from 13 to 60. The notifications arrive live, so B's bell
counts fifty of them. A second account pointed at your own profile does the same thing in reverse.

Suggested fix: treat a repeat visit as the same visit for a while. One row per (viewer, viewed) pair
per window - say 30 minutes - either with a partial unique index or a `WHERE NOT EXISTS` guard on a
`viewed_at` newer than the cutoff. Skip the notification and the fame recalculation on the repeat,
not just the insert: the notification is the noisiest half.

Worth doing on the same pass: `views` has no timestamp index, and the subject wants the visit
history ordered.

## 5. Small thing: notifications outlive a block

Not a bug in the block itself. I checked both directions and `logProfileView` refuses correctly, so
a blocked pair generates nothing new - verified in the browser and through the API.

But notifications sent *before* the block stay in the other person's list, and clicking one still
opens the profile of someone who has since blocked them. Defensible either way; flagging it because
it looks like the block failed when you see it in a demo.

## 6. Expose each candidate's coordinates in the browsing responses

Needed for the interactive map bonus. `GET /api/browsing/candidates` and `GET /api/browsing/search`
currently return `distance` but no position, so the frontend can place a pin for nobody.

```
"distance": 0.6,          <- what we get today
"latitude": 13.756,       <- what the map needs
"longitude": 100.502
```

The columns are already selected inside the scoring query, so this is adding two fields to the row
mapping rather than touching the SQL.

**Please round to 3 decimals.** That is about 110 m, the "neighborhood" precision the subject asks
for (IV.2), and it keeps the exact home address of 500 people out of an API response any signed-in
user can read. Same reason the frontend already rounds before calling OpenStreetMap.

Two ways to get it wrong, both worth a quick check on your side:

- A candidate with no coordinates must stay in the list with `null` position, not disappear. The
  frontend skips those pins on purpose and says how many it skipped.
- The values arrive from `pg` as strings for a NUMERIC column, like `fame_rating` does. Sending
  `"13.756"` instead of `13.756` puts the pin at latitude zero.
