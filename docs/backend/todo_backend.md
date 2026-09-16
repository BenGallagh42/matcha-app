# Backend TODO — owner: Tony

## 1. Changing an email takes effect before it is confirmed

[profiles.service.ts:203](../../backend/src/modules/profiles/profiles.service.ts) swaps the address and
drops the account back to unverified in the same statement:

```sql
email = COALESCE($3, email),
is_verified = CASE WHEN $4 = TRUE THEN FALSE ELSE is_verified END,
verification_token = CASE WHEN $4 = TRUE THEN $5 ELSE verification_token END
```

The old address is gone at that instant, so:

- **A typo locks the account out permanently.** The confirmation link goes to an address that does
  not exist, the old one is no longer stored, and no sign-in will ever succeed again.
- **A hijacked session becomes an account takeover.** Whoever holds the token changes the email and
  the owner can never sign back in.
- The current session keeps working on the token it already holds, so nothing signals any of this
  until the next sign-in.

**The confirmation has to come first.** Add a `pending_email` column, write the new address there
with its token and leave `email` and `is_verified` untouched, send the link to the *new* address,
and only on `verify-email` move `pending_email` into `email` and clear it. One column, one branch.

## 2. The verification link never expires

`verification_token` is `crypto.randomBytes(32)` and is single-use — `verifyEmailToken` clears it on
success. But nothing ever expires it: there is no `verification_token_expires_at` column and no time
check, so a link found in an old mailbox still works months later. The error message even says
*"Invalid or expired verification token"*, which is not true today.

The pattern already exists twelve lines below, for password resets:

```sql
-- creating
UPDATE users SET reset_token = $1, reset_token_expires_at = $2 WHERE id = $3
-- redeeming
SELECT id FROM users WHERE reset_token = $1 AND reset_token_expires_at > NOW()
```

Same treatment for the verification token — an hour or a day — and the message becomes accurate.
This matters more once item 1 lands, since that link will then be what guards an address change.

## 3. A blocked user can still open the profile of the person who blocked them

`GET /api/profiles/:userId` does not look at `blocks`. With A having blocked B, from B's browser:

```
profil de A lu par B  ->  200, full profile: name, age, bio, fame, distance, isOnline, lastSeen
```

The rule is one-directional: A keeps access to B's profile (that is where the unblock button lives),
B loses access to A's. So the check is `blocker_id = :targetId AND blocked_id = :viewerId` only —
not the two-way `OR` used in `likeUser`, which would lock A out.

Around four lines. Answer 403 or 404; the frontend already renders "Profile unavailable".

## 4. A profile too incomplete to use the site is still shown to everyone else

The completeness gate at
[browsing.service.ts:98](../../backend/src/modules/browsing/browsing.service.ts) counts avatars for
`$1` — the **viewer** — never for the candidates. Measured on a user with zero pictures:

```
can they browse?                 403   (locked out)
do they appear in suggestions?   yes
do they appear in search?        yes
is their profile readable?       200
```

One clause fixes it:

```sql
AND EXISTS (SELECT 1 FROM pictures WHERE user_id = u.id AND is_profile_picture = TRUE)
```

## 5. The same person can be reported endlessly

Clicking Report twice creates two rows, and nothing tells the reporter it is already done. A unique
index on `(reporter_id, reported_id)` would settle it.

## 6. The biography has no server-side length limit

`PUT /api/profiles/me` accepted a 100 000-character biography with a 200. The frontend caps it at
500, but the cap has to exist on the server too — the column is `TEXT`, so nothing stops it.

It was rendering that string that exposed a matching frontend bug (a single unbroken word blew the
page width out to 932 000px, now fixed with `break-words`), so this is worth closing on both sides.
A `VARCHAR(500)` or a length check in the validator is enough.
