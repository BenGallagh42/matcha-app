# Backend TODO — owner: Tony

Status: backend v1 is in place (auth, profiles, pictures, interactions, chat WS, notifications,
schema, 500-profile seed, Docker, 11 unit test files). Everything below is a gap against the
subject, found by reading the code on 2026-08-27.

Legend: **[BLOCKER]** = frontend pages cannot be built or defended without it.

---

## 1. Sexual-orientation matching is not implemented — [BLOCKER]

[browsing.service.ts:88](../backend/src/modules/browsing/browsing.service.ts#L88) selects the current
user's `gender` and `sexual_preference` into `currentUser`, then never uses either value. The
candidate query has no gender/preference clause at all, so every user currently sees every other user.

Subject IV.3 requires: a heterosexual woman sees only male profiles, bisexuality must be handled,
and a user who has not set an orientation is treated as bisexual by default.

Needs a two-way check — the candidate must match my preference **and** I must match theirs.

## 2. Age does not exist in the API — [BLOCKER]

`birthdate DATE` is in [schema.sql:24](../backend/src/db/schema.sql#L24) and the seed fills it, but:

- registration never collects it ([auth.service.ts](../backend/src/modules/auth/auth.service.ts) inserts a profile row with only gender/preference/bio)
- `updateProfile` never writes it ([profiles.service.ts:94](../backend/src/modules/profiles/profiles.service.ts#L94))
- `getProfileByUserId` never returns it or a computed age
- `minAge` / `maxAge` are declared on `BrowsingFilters` but never reach the SQL

So real (non-seeded) users have `birthdate = NULL` and age filtering is dead. Needs: collect
birthdate at registration or in profile setup, return `age` on profile and candidate payloads,
apply the age range in the browsing query.

## 3. No sorting anywhere — [BLOCKER]

Subject IV.3 and IV.4 both require results sortable by **age, location, fame rating, and common tags**.
`getBrowsingCandidates` returns rows in whatever order Postgres gives them. Needs a `sortBy` +
`order` query param on browsing and search.

## 4. Common-tag matching is not used for ranking

Tags are returned per candidate via the `ARRAY(...)` subquery, but shared-tag count is never computed
or used. Subject IV.3 lists "highest number of common tags" as one of the three ranking criteria
(alongside proximity and fame rating), with priority given to users in the same geographic area.

## 5. No advanced search endpoint — [BLOCKER]

Subject IV.4 ("Research") requires a separate advanced search by age range, fame-rating range,
location, and one or more interest tags — sortable and filterable like the suggestions list.
Only `GET /api/browsing/match` exists, and it accepts just `minFame` and `maxDistance`.

## 6. Notifications are never pushed over the WebSocket — [BLOCKER]

[interactions.service.ts](../backend/src/modules/interactions/interactions.service.ts) calls
`createNotification()`, which only does an `INSERT`. [chat.gateway.ts](../backend/src/modules/chat/chat.gateway.ts)
handles exactly two outbound types: `chat_message` and `user_status`. Nothing emits a notification event.

Result: a like, view, match or unlike is only discovered on page refresh. Subject IV.7 requires
real-time delivery with a **maximum 10-second delay**, visible from any page.

Needs the gateway's client registry exposed (singleton / event emitter) so `createNotification` can
push a `{ type: 'notification', notification: {...} }` frame to the recipient if they're connected.
The five required events: like received, profile viewed, message received, like reciprocated (match),
connected user unliked you.

## 7. No "who viewed me" / "who liked me" endpoints — [BLOCKER]

Subject IV.2 requires users to see who visited their profile and who liked them. The `views` and
`likes` tables hold the data; no route exposes it. Needs `GET /api/profiles/me/views` and
`GET /api/profiles/me/likes`.

## 8. Cannot update first name, last name, or email — [BLOCKER]

Subject IV.2: "Users must be able to modify this information at any time, as well as update their
last name, first name, and email address." `updateProfile` only writes to the `profiles` table —
it never touches `users`. Changing email should re-trigger verification.

## 9. No unread-message count, nothing marks messages read outside chat history — [BLOCKER]

Subject IV.6: users must see from **any** page when they receive a new message. `messages.is_read`
exists and `getChatHistory` marks a thread read as a side effect, but there is no endpoint returning
an unread count or a conversation list. Needs `GET /api/chat/conversations` (matches + last message
+ unread count) and/or an unread total.

## 10. Location is incomplete

`location_name` is declared in the schema and written by the seed ("Bangkok, Thailand") but never set
by the app. `is_custom_location` is stored but nothing distinguishes GPS from manual entry downstream.
Subject IV.2 requires neighbourhood-level GPS with explicit consent, and a working manual fallback
(city or neighbourhood) when the user opts out — plus the ability to change it later. Decide who
resolves coordinates to a place name (backend reverse-geocode vs frontend sends the string) and
whether there's an IP-based fallback.

---

## Additional issues found while verifying the endpoints

These are smaller but they touch the "no unhandled errors / correct status codes" rule that gets
checked hard at defense.

- **`handleBlockUser` returns an empty body.** [interactions.controller.ts:40](../backend/src/modules/interactions/interactions.controller.ts#L40) does `const result = await interactionsService.blockUser(...)` then `res.json(result)`, but `blockUser` returns `void`. Should return a message object like the unlike handler does.
- **Multer rejections become a 500.** `imageFileFilter` throws for a non-JPEG/PNG/WebP upload, and file-size overruns throw `LIMIT_FILE_SIZE`. Both bypass the controller's try/catch and land in [errorHandler.middleware.ts](../backend/src/middleware/errorHandler.middleware.ts), which answers `500 Internal server error`. A rejected upload is a legitimate error case and must be a `400`.
- **Names are HTML-escaped before being stored — wrong layer.** [auth.validators.ts:29](../backend/src/validators/auth.validators.ts#L29) runs `sanitizeString()` on username, email, firstName and lastName at registration, so a user called `O'Brien` is written to the database as `O&#x27;Brien` and a company email like `a&b@x.com` becomes `a&amp;b@x.com`. React already escapes everything it renders, so the frontend will display those entities *literally* — the user sees `O&#x27;Brien` on their own profile. Escaping belongs at output, not at rest: the stored value should be the real string. Suggest keeping `sanitizeString` for **validation only** (trim + type check) and dropping the five `.replace()` calls. Two knock-on effects if this changes: the `email` written at registration differs from what the login lookup receives, and existing seeded/registered rows would need a one-off cleanup. Flagging it rather than changing it — backend call.
- **`shared/types.ts` only covers auth.** Profile, candidate, message and notification shapes are duplicated ad hoc. Worth promoting the real payload types into `shared/` so the frontend and backend stay in sync — I'll be importing from there.
- **`GET /api/profiles/:userId` logs a view even for a blocked user**, and blocks don't suppress notification creation. Subject IV.5 says a blocked user must generate no notifications.
