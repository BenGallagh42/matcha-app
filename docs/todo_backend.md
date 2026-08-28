# Backend TODO — owner: Tony

Last reviewed against `backend-v2` @ `fb69314`. On that branch `tsc` is clean and all 69 tests pass
across 17 files.

**Cleared in this round** — removed from this file: the email-change lockout (a new verification
token is now issued and the email sent), email format + uniqueness validation, `birthdate` write
path with an 18+ check, `age` / `birthdate` / `locationName` on the profile payload, the
`COALESCE(..., 25)` fake age, orientation matching now applied to search as well, conversations
sorted by most recent message, unblock + blocked-users endpoints, and `shared/types.ts` populated.

What follows is only what is still open.

---

## 1. `/browsing` returns numbers as strings — and `shared/types.ts` now says otherwise

`fame_rating`, `latitude` and `longitude` are `NUMERIC` columns. The `pg` driver returns `NUMERIC`
as a **JavaScript string** (`"45.00"`), not a number — deliberately, to avoid float precision loss.

[profiles.service.ts](../backend/src/modules/profiles/profiles.service.ts) handles this correctly
with `parseFloat`. [browsing.service.ts](../backend/src/modules/browsing/browsing.service.ts) does
not — candidate rows are spread straight into the response at
`return { ...candidate, distance }`, so the same three columns go out as strings.

The result is that one API contradicts the other for the same data:

```
GET /api/profiles/me          →  fameRating: 45          (number)
GET /api/browsing/candidates  →  fame_rating: "45.00"    (string)
```

This got worse this round: `shared/types.ts` now declares `BrowsingCandidate.fame_rating: number`.
TypeScript does not verify what the database driver actually returns — it simply believes the
annotation. So the shared contract now **documents the wrong type**, and any code trusting it will
do `"45.00" + 5` and get `"45.005"` instead of `50`. Sorting only works today because `-` coerces
strings to numbers; `+` would not.

Fix: `parseFloat` those three fields in `browsing.service.ts` the same way `profiles.service.ts`
does, so the value matches the declared type.

The frontend normalises defensively either way, so nothing breaks whichever order this lands in.

## 2. `shared/types.ts` uses `Date` where the wire carries a string

`UserProfileData.lastSeen`, `InteractionUserSummary.timestamp` and
`ConversationSummary.lastMessageCreatedAt` are typed `Date`. That is accurate inside the backend,
but these types are shared with the frontend, and `JSON.stringify` turns a `Date` into an ISO
**string**. Anything doing `profile.lastSeen.getTime()` on the frontend would compile and then
crash at runtime with "getTime is not a function".

Either type them as `string` (what actually crosses the network), or split the backend-internal
types from the wire types.

## 3. Location flow is still undecided

`locationName` can now be written and read — good. What is still missing is the actual flow:
GPS with explicit consent, and a manual fallback when the user refuses (subject IV.2).

**Open question, and it blocks the frontend profile setup page:** who turns coordinates into a
place name? Either the backend reverse-geocodes on save, or the frontend sends `locationName` as a
string it resolved itself. Say which and I'll build to it.

## 4. Receiving a message creates no notification

Subject IV.7 lists five events that must notify: like received, profile viewed, message received,
like reciprocated, and connected user unliked. `createNotification` is called for the other four,
never for messages — checked every call site.

The live case is covered by the `chat_message` socket frame, and the header badge can be driven
from `unreadCount`, so this is not urgent. But the notifications list will never show a message,
which an evaluator reading the subject line by line will notice.

## 5. Smaller

- **`validateForgotPasswordPayload` and `validateResetPasswordPayload` are still dead code.** Both
  are exported from [auth.validators.ts](../backend/src/validators/auth.validators.ts) and nothing
  imports them — `auth.controller.ts` still uses its own inline checks. Wire them up or delete them.
- **`getUserConversations` is still N+1**: two queries per match inside a `for` loop. Fine at
  current scale, worth knowing.
- **No pagination on browsing or search.** Every request loads all matching candidates with their
  tag arrays and sorts them in JS.
- **`getUserConversations` has defensive fallbacks that can't trigger**:
  `match.id ?? match.matchUserId ?? match.match_user_id`. The query only ever selects `u.id`, so the
  other two branches are unreachable. Harmless, but it reads as though the shape is uncertain.
- **`isSearch` parameter is now unused** in `getBrowsingCandidates` since orientation matching
  applies to both modes. Safe to drop from the signature.
- **WebSocket frame naming is inconsistent:** `chat_message` and `user_status` are snake_case,
  `notification:received` is colon-style. Cosmetic — but tell me if it changes, the frontend
  switches on these exact strings.
