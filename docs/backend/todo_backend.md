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

## 3c. OAuth: one account, one way to sign in

Ben's call: an account created with 42 signs in through 42 only - no Matcha password to change or
to reset. Today it gets a random password nobody knows, so every password screen answers as if the
person had typed it wrong. Tested with an account created exactly as `authenticateWith42` does:

```
password login              "Invalid credentials"                  (same as a typo)
change password (profile)   "Your current password is not correct" (even with the 42 password)
forgot password             sends a reset link, which creates a Matcha password after all
```

The frontend side is done. What it needs from you:

1. Create 42 accounts with `password_hash = NULL` (make the column nullable) instead of a random
   hash. Together with `fortytwo_id` from point 2, that is how the server knows.
2. `GET /api/profiles/me` returns `hasPassword: boolean`. The frontend already reads it: `false`
   replaces the change-password form with an explanation.
3. Password login on such an account: answer 401 with its own message **and a code**:

   ```json
   { "error": "This account was created with 42. Use Sign in with 42.", "code": "use_42" }
   ```

   The frontend already reads `code`: it shows your message, highlights the 42 button and moves
   the focus there. I first argued for keeping the generic "Invalid credentials" so the login
   would not reveal who is registered - that was wrong: `POST /api/auth/register` already answers
   "Email or username is already taken", so anyone can check an address today. The specific
   message costs nothing more. Tell me when it ships: I then remove the reminder the login page
   currently adds after every refused password, which becomes noise for normal accounts.
4. Forgot password on such an account: the same HTTP answer as today, but the **email** says the
   account signs in with 42 and has no password to reset, with no link. Only the owner of the inbox
   learns it, which keeps the page from revealing who is registered.
5. `confirm-password-reset` refuses to set a password on such an account, in case a link predates
   the change.
6. `PUT /me/password` on such an account: 403 with "This account signs in with 42 and has no Matcha
   password to change." and `"code": "use_42"`. The form is already hidden; this is the server not
   trusting the client.
7. After point 2's fix, a new 42 user whose login is already a Matcha username will hit
   `users_username_key`. Pick a free name instead (`login`, `login_42`, `login_42_2`...): today the
   Postgres error text would travel through `?error=` and appear on the login page word for word.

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

## 7. The auth rate limiter can lock out a normal login during the evaluation

`authLimiter` allows 20 requests per 15 minutes per IP, counts **successful** logins, and is shared
by login, register, both password-reset routes and both 42 routes. At the evaluation both browsers
run on one machine, so one IP. Measured: consecutive correct logins were refused from the 13th
(earlier tests had used the rest of the 20):

```
200 200 200 200 200 200 200 200 200 200 200 429 429 429 ...
```

An evaluator who logs two accounts in and out a few times, tests a wrong password, registers and
resets can reach that, and then the ordinary login answers "Too many requests" mid-defence. On the
42 button it is worse: a raw JSON 429 page.

Suggested fix: `skipSuccessfulRequests: true` on the login limiter - brute-force protection only
needs to count failures - and a separate limiter for the 42 routes that redirects to
`/login?error=` instead of answering JSON.
