# Backend TODO - owner: Tony

Everything from the previous list is in your branch: the 42 variables no longer stop the backend,
the takeover is fixed, the coordinates are exposed, views are throttled and a block purges its
notifications. Thank you.

Answering your "(why?)" on the env commit, because my first answer was wrong. `required()` throws
while `env.ts` loads, and `server.ts` loads it at boot, so any `.env` missing the three `FORTYTWO_*`
names stopped the whole backend, not just the bonus. I told you `make` builds `.env` from
`.env.example`; it used to, but the `env:` target on `ben` only checks that a `.env` exists. So the
case was narrower than I said. Your fix is still the right one. I added the three names to
`.env.example`, empty, so a hand-built `.env` knows they exist.

Ben decided to skip the OAuth `state` parameter and the token in the query string: out of the
subject's mandatory security list, and not something an evaluator will reach.

Two things left, and one question.

## 1. OAuth: declining on 42 shows raw JSON

When someone clicks "Deny" on the 42 page, 42 sends the browser to the callback with
`?error=access_denied` and no `code`. The callback answers `res.status(400).json(...)`, so the person
lands on a bare JSON page - it is a page navigation, not a fetch, so nothing of ours is there to
render it. The subject asks for errors to be handled gracefully.

Redirect instead, forwarding what 42 sent: `${FRONTEND_URL}/login?error=access_denied`. The login
page already turns `access_denied` into a sentence, and shows any other value after "Signing in with
42 failed:". Same for the "not configured" case from point 1: redirect there rather than answer JSON.

## 2. OAuth: one account, one way to sign in

Ben's call: an account created with 42 signs in through 42 only - no Matcha password to change or
to reset. Today it gets a random password nobody knows, so every password screen answers as if the
person had typed it wrong. Tested with an account created exactly as `authenticateWith42` does:

```
password login              "Invalid credentials"                  (same as a typo)
change password (profile)   "Your current password is not correct" (even with the 42 password)
forgot password             sends a reset link, which creates a Matcha password after all
```

The frontend side is done. What it needs from you:

1. Create 42 accounts with `password_hash = NULL` instead of a random hash. The column is already
   nullable in your schema change, and together with `fortytwo_id` that is how the server knows.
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

## Question: is the seeded fame rating meant to be rewritten on the first view?

Not filing this as a bug, because you may have meant it. `seed.ts` writes
`faker.number.float({ min: 10, max: 95 })` into `fame_rating`, while the seed creates no likes and
no views at all. `logProfileView` then recalculates from the real counts, and the formula is
`10 + likes * 5 + views * 1 + matches * 10`.

So the first time anyone opens a seeded profile, its fame drops to the truth. Measured just now:

```
user 300, straight from the seed : 23.02   (0 likes, 0 views)
after one profile view           : 11.00   (10 + 0 + 1 + 0)
```

At the defence that is visible: a card shows 92, the evaluator opens the profile, and it reads 11.

If it was not deliberate, two ways out, your call:

- seed `fame_rating = 10` for everyone, the formula's floor. Consistent, but every profile then
  shows the same number and sorting by fame stops meaning anything.
- seed real likes and views between profiles and compute `fame_rating` from them. The values stay
  varied and become true, sorting by fame works, and the "who viewed you" and "who liked you" tabs
  stop being empty, which they are today since the seed creates no likes.
