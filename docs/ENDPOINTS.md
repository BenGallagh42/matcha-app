# API Endpoints

Written by reading the route and controller files directly (2026-08-27). This reflects what the
backend **actually serves today**, not what it will eventually serve. Missing features are tracked in
[todo_backend.md](todo_backend.md).

- Base URL: `http://localhost:5000`
- Auth: `Authorization: Bearer <jwt>` on every route except the five `/api/auth` ones. Token is
  HS256, payload `{ userId, username }`, expires in 24h.
- Errors: `{ "error": "message" }`, except validation failures on register/login which return
  `{ "errors": { "field": "message" } }`.

---

## Auth — `/api/auth` (public)

| Method | Endpoint | Description | Request | Success |
| --- | --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Create account, send verification email | `{ email, username, firstName, lastName, password }` | `201 { message, user: { id, email, username } }` |
| `GET` | `/api/auth/verify-email?token=...` | Verify email address | *query param `token`* | `200 { message }` |
| `POST` | `/api/auth/login` | Authenticate, get JWT | `{ username, password }` — `username` also accepts an email | `200 { token, user: { id, username, email } }` |
| `POST` | `/api/auth/request-password-reset` | Send reset email (1h token) | `{ email }` | `200 { message }` — same response whether or not the account exists |
| `POST` | `/api/auth/confirm-password-reset` | Set new password | `{ token, newPassword }` | `200 { message }` |

Validation on register: username `^[a-zA-Z0-9_]{3,30}$`, email ≤255 chars, first/last name 1–50
chars, password 8–100 chars with upper + lower + digit + special and not in the ~1000-word forbidden
list. Login returns `401` with "Please verify your email address before logging in" if unverified.

Email links point at the **frontend**: `${CLIENT_URL}/verify-email?token=...` and
`${CLIENT_URL}/reset-password?token=...`.

## Profiles — `/api/profiles` (auth required)

| Method | Endpoint | Description | Request | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/api/profiles/me` | Own profile | *none* | `200 UserProfileData` |
| `PUT` | `/api/profiles/me` | Update profile & location | `{ gender?, sexualPreference?, biography?, latitude?, longitude?, isCustomLocation?, tags?: string[] }` | `200 { message, profile }` |
| `GET` | `/api/profiles/:userId` | View another profile — **records a visit** and bumps their fame rating | *none* | `200 UserProfileData` + `hasLikedViewer`, `isConnected` |
| `POST` | `/api/profiles/me/pictures` | Upload photo (max 5) | `multipart/form-data`, field `picture`. JPEG/PNG/WebP only, 5 MB max | `201 { message, picture: { id, url, isProfilePicture } }` |
| `PUT` | `/api/profiles/me/pictures/:id/avatar` | Set the designated profile picture | *none* | `200 { message }` |
| `DELETE` | `/api/profiles/me/pictures/:id` | Delete a photo — promotes the oldest remaining one if it was the avatar | *none* | `200 { message }` |

`UserProfileData`: `{ userId, username, email, firstName, lastName, gender, sexualPreference,
biography, fameRating, latitude, longitude, isCustomLocation, isOnline, lastSeen, tags: string[],
pictures: [{ id, url, isProfilePicture }] }`. The first upload becomes the avatar automatically.

> No `age` / `birthdate` field is returned or accepted yet — backend TODO item 2.

## Browsing — `/api/browsing` (auth required)

| Method | Endpoint | Description | Query params | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/api/browsing/match` | Suggested profiles | `minFame`, `maxDistance` (km, defaults to 100) | `200 BrowsingCandidate[]` |

`BrowsingCandidate`: `{ id, username, first_name, last_name, is_online, gender, sexual_preference,
biography, fame_rating, latitude, longitude, avatar_url, tags: string[], distance }` — note these
come back **snake_case**, unlike the profile payload.

Returns `400 { error: "Profile incomplete..." }` until gender, orientation, biography, coordinates
and an avatar are all set. Excludes users blocked in either direction.

> `minAge` / `maxAge` are accepted by the type but ignored by the query. No sorting, no orientation
> filtering, no shared-tag ranking, and no advanced-search endpoint yet — backend TODO items 1–5.

## Interactions — `/api/interactions` (auth required)

| Method | Endpoint | Description | Request | Success |
| --- | --- | --- | --- | --- |
| `POST` | `/api/interactions/like/:id` | Like a user, detect mutual match | *none* | `200 { isMatch: boolean }` |
| `DELETE` | `/api/interactions/like/:id` | Remove a like, breaks the match | *none* | `200 { message }` |
| `POST` | `/api/interactions/block/:id` | Block — hides them from browsing and deletes likes both ways | *none* | `200` *(empty body — backend TODO)* |
| `POST` | `/api/interactions/report/:id` | Report as fake account | `{ reason?: string }` | `200 { id }` |

Liking requires the liker to have a profile picture, otherwise `400`. Likes, unlikes, matches and
profile views all write a row to `notifications` and recalculate the target's fame rating.

> No unblock endpoint, and no "who viewed me" / "who liked me" endpoints — backend TODO items 7 and
> the extras section.

## Chat — `/api/chat` (auth required)

| Method | Endpoint | Description | Request | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/api/chat/history/:userId` | Full thread with a mutual match — also marks their messages read | *none* | `200 MessageRow[]` |

`MessageRow`: `{ id, sender_id, receiver_id, content, is_read, created_at }`, oldest first.
Returns `400` if the two users are not a mutual match.

> **There is no REST endpoint for sending a message.** Sending is WebSocket-only, see below.
> No conversation list and no unread count yet — backend TODO item 9.

## Notifications — `/api/notifications` (auth required)

| Method | Endpoint | Description | Request | Success |
| --- | --- | --- | --- | --- |
| `GET` | `/api/notifications` | Latest 50, newest first | *none* | `200 NotificationRow[]` |
| `PATCH` | `/api/notifications/read` | Mark all as read | *none* | `200 { message }` |

`NotificationRow`: `{ id, user_id, type, sender_id, message, is_read, created_at }`.
`type` is one of `like`, `match`, `unlike`, `view`.

## Misc

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | `200 { status: "ok" }` — no auth |
| `GET` | `/uploads/<filename>` | Static uploaded pictures — no auth |

---

## WebSocket — `ws://localhost:5000/ws?token=<jwt>`

Raw `ws` protocol (the `ws` npm package), **not socket.io**. The JWT goes in the query string; the
server closes with code `4001` if the token is missing and `4002` if it's invalid. Server pings every
30s and terminates clients that don't pong. Connecting sets the user online, disconnecting sets them
offline and stamps `last_seen`.

All frames are JSON with a `type` discriminator.

### Client → server

| `type` | Payload | Notes |
| --- | --- | --- |
| `chat_message` | `{ type: "chat_message", recipientId: number, content: string }` | Rejected unless the two users are a mutual match. Empty/whitespace content is silently dropped. |

### Server → client

| `type` | Payload | Notes |
| --- | --- | --- |
| `chat_message` | `{ type: "chat_message", message: { id, sender_id, receiver_id, content, created_at } }` | Sent to the recipient **and echoed back to the sender**. |
| `user_status` | `{ type: "user_status", userId: number, isOnline: boolean }` | Currently broadcast to **every** connected client, not just matches. |
| `error` | `{ type: "error", message: string }` | e.g. "You can only message mutual matches", "Invalid payload". |

> Notifications are **not** pushed over the socket yet — they are only written to the database, so
> likes/views/matches/unlikes are invisible until a page reload. This breaks the subject's 10-second
> rule and is backend TODO item 6. The expected future frame is
> `{ type: "notification", notification: NotificationRow }`.

---

## Corrections applied to the previous version of this file

The earlier draft did not match the code. For the record, the following were wrong:

| Was documented | Actually |
| --- | --- |
| `GET /api/auth/verify/:token` | `GET /api/auth/verify-email?token=` (query, not path param) |
| `GET /api/browsing/candidates` | `GET /api/browsing/match` |
| `PUT /api/notifications/read` | `PATCH /api/notifications/read` |
| `POST /api/chat/message` | Does not exist — sending is WebSocket-only |
| `/api/interactions/*/:userId` | Param is `:id` |
| `/api/chat/history/:otherUserId` | Param is `:userId` |
| Socket events `notification:received`, `chat:message`, `user:online`, `user:offline` | socket.io-style names that do not exist. Real types: `chat_message`, `user_status`, `error` |
