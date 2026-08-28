# Backend TODO — owner: Tony

Last reviewed against `backend-v2` @ `ef46a1c`. On that branch `tsc` is clean and all 63 tests
pass across 15 files.

**Cleared since the last version of this file:** two-way orientation matching, age filtering,
sorting (age/distance/fame/commonTags), common-tag ranking, advanced search, WebSocket-pushed
notifications, `GET /profiles/me/views` + `/me/likes`, name/email updates, chat conversations with
unread counts, block returning JSON, Multer errors returning 400, HTML escaping removed from
storage, block suppression on likes/unlikes/views, and DB indexes. Those are all deleted from this
file — what follows is only what is still open.

---

## Critical

### 1. Changing your email locks the account permanently

[profiles.service.ts:127](../backend/src/modules/profiles/profiles.service.ts) sets `is_verified = FALSE`
when the email changes, but never issues a new `verification_token` and never sends a verification
email.

Checked every reference on the branch: `verification_token` is written only at registration
([auth.service.ts:39](../backend/src/modules/auth/auth.service.ts)) and set to `NULL` on first
verify ([auth.service.ts:68](../backend/src/modules/auth/auth.service.ts)). Login refuses
unverified accounts ([auth.service.ts:94](../backend/src/modules/auth/auth.service.ts)).

So the sequence is: user updates their email → `is_verified` false → cannot log in → no token
exists anywhere → **no way back into the account, ever.**

Fix: on email change, generate a fresh `verification_token` and call `sendVerificationEmail()` with
the new address, same as registration does. Editing your email is an explicit subject requirement
(IV.2), so an evaluator will walk straight into this.

---

## Still required by the subject

### 2. `birthdate` cannot be set by anyone, so every real user is 25

The browsing query reads age as
`COALESCE(EXTRACT(YEAR FROM AGE(NOW(), p.birthdate)), 25)::int`
([browsing.service.ts:111](../backend/src/modules/browsing/browsing.service.ts)), and age filtering
uses the same expression.

But no code path ever writes `birthdate`. Registration doesn't collect it, `updateProfile` doesn't
accept it. Only the 500 seeded profiles have one. Every genuinely registered account silently
becomes 25 years old, and the `COALESCE` hides that instead of surfacing it — age filters look
like they work because the seed data is populated.

Needs: accept `birthdate` in the profile update payload (and/or at registration), validate 18+, and
drop the `COALESCE` default so a missing birthdate is visible rather than fabricated.

### 3. Age is missing from the profile payload

`UserProfileData` has no `age` or `birthdate` field, so `GET /api/profiles/:userId` can't show a
user's age. Browsing candidates carry `age`, profiles don't. The profile view page needs it —
subject IV.5 says profiles display all available information except email and password.

### 4. Location is still incomplete

`location_name` is in the schema and written by the seed ("Bangkok, Thailand") but never set by the
app, and nothing downstream distinguishes a GPS fix from a manual entry. Subject IV.2 requires
neighbourhood-level GPS with explicit consent plus a working manual fallback (city or
neighbourhood) when the user opts out, editable later.

Open question worth settling before the frontend builds the location step: does the backend
reverse-geocode the coordinates into `location_name`, or does the frontend send the string?

---

## Smaller

- **Email uniqueness isn't checked on update.** `users.email` is `UNIQUE`, so updating to an
  address that already exists throws a raw Postgres error that reaches the client as
  `duplicate key value violates unique constraint "users_email_key"`. Should be a clean
  `400 { error: "Email already in use" }`. Same for the format — the update path doesn't validate
  the email at all.
- **`validateForgotPasswordPayload` and `validateResetPasswordPayload` are dead code.** Both were
  added to [auth.validators.ts](../backend/src/validators/auth.validators.ts) but nothing imports
  them — `auth.controller.ts` still uses its own inline checks. Either wire them up or drop them.
- **No unblock endpoint,** and no way to list who you've blocked. A user can block and never undo it.
- **`shared/types.ts` still only covers auth.** `UserProfileData`, `BrowsingCandidate`,
  `ConversationSummary`, `InteractionUserSummary`, `MessageRow` and `NotificationRow` are named in
  ENDPOINTS.md but defined only inside backend modules. Promoting them to `shared/` would keep the
  frontend and backend from drifting. Until then the frontend keeps its own copies.
- **Search bypasses orientation matching entirely.** `searchBrowsingCandidates` passes
  `isSearch = true`, which skips the two-way gender/preference clause. Defensible reading of IV.4,
  but worth being a deliberate decision rather than a side effect — a straight woman currently gets
  women in her search results.
- **`getUserConversations` is N+1.** Two queries per match inside a `for` loop
  ([chat.service.ts](../backend/src/modules/chat/chat.service.ts)). Also not sorted — conversations
  come back in match order, not by most recent message.
- **No pagination on browsing or search.** Every request loads all matching candidates with their
  tag arrays and sorts in JS. Fine at 500 profiles, worth knowing.
- **WebSocket frame naming is inconsistent:** `chat_message` and `user_status` are snake_case,
  `notification:received` is colon-style. Cosmetic — but if it changes, say so, because the
  frontend switches on these strings.
