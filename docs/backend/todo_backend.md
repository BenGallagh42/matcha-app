# Backend TODO - owner: Tony

## 1. Dictionary passwords are accepted - the forbidden list can never fire

The subject (IV.1) says *"Commonly used dictionary words (regardless of language) should not be
accepted as passwords."* Right now none are rejected.

`FORBIDDEN_PASSWORDS` holds 1006 words, but the lookup is `FORBIDDEN_PASSWORDS.has(password.toLowerCase())` -
an exact match on the whole password. The complexity rule already demands an uppercase, a digit and
a special character, so **not one of the 1006 entries can reach that check**: they all fail
complexity first. I measured it - zero words in the list are rejected by the list rather than by
complexity. It is dead code.

Registering through the API confirms it, all five answered `201`:

```
Qwerty123!    Password123!    Motdepasse1!    Iloveyou1!    Azerty123!
```

`Qwerty123!` is "qwerty" with the decoration the policy itself forces you to add.

Suggested fix: normalise before the lookup instead of matching the raw string - lowercase, undo
common leet substitutions (`4→a`, `3→e`, `1→i`, `0→o`, `$→s`), strip digits and specials, then test
the remaining core against the set. `Qwerty123!` becomes `qwerty` and is refused.

The list is also English-only, and the subject says *regardless of language*: `motdepasse`,
`soleil`, `bonjour`, `contrasena`, `passwort` are all missing.

Careful with the seed: every seeded account uses `Password123!`, which this change would forbid at
registration. Logging in only compares hashes, so the demo keeps working - but reseeding must not
run the new rule over the seed, or bypass it.

## 2. Messages have no length limit server-side

The composer caps at 2000 characters and shows a counter near the ceiling, but nothing in
`chat.service.ts` or the gateway checks `content.length`. Worth the same treatment as the
biography.

## Heads-up: I touched the backend for the password change

You flagged that the password cannot be changed while signed in, and the subject does require it
(IV.2, "the information given during registration"). It needed an endpoint, so rather than leave it
open I added one - shout if you want it moved or reworked.

- `PUT /api/profiles/me/password`, behind `requireAuth` and its own rate limiter (10 per 15
  minutes), since it is the one authenticated endpoint that checks a password.
- `changePassword` in `profiles.service.ts` reuses your `validatePasswordPolicy`, `comparePassword`
  and `hashPassword` - identical rules to registration, no second policy to drift.
- It refuses without the current password (so a borrowed session cannot take the account over),
  refuses a new password equal to the current one, and answers through your `AppError` so each case
  gets its own status and message: **403** for a wrong current password, 400 for a weak or unchanged
  one.
- 403 and not 401 on purpose: the frontend logs out on any 401 carrying a token, because that means
  the token is dead. A mistyped current password is a form error, not an expired session - sending
  401 there signed the user out mid-form.
