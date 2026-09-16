# Backend TODO — owner: Tony

## 1. A blocked user can still open the profile of the person who blocked them

`GET /api/profiles/:userId` does not look at `blocks`. With A having blocked B, from B's browser:

```
profil de A lu par B  ->  200, full profile: name, age, bio, fame, distance, isOnline, lastSeen
```

The rule is one-directional: A keeps access to B's profile (that is where the unblock button lives),
B loses access to A's. So the check is `blocker_id = :targetId AND blocked_id = :viewerId` only —
not the two-way `OR` used in `likeUser`, which would lock A out.

Around four lines. Answer 403 or 404; the frontend already renders "Profile unavailable".

## 2. A profile too incomplete to use the site is still shown to everyone else

The completeness gate at
[browsing.service.ts:98](../backend/src/modules/browsing/browsing.service.ts) counts avatars for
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

## 3. The same person can be reported endlessly

Clicking Report twice creates two rows, and nothing tells the reporter it is already done. A unique
index on `(reporter_id, reported_id)` would settle it.
