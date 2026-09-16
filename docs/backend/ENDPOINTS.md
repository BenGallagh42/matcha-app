# API Endpoints Reference

Base URL: `http://localhost:5000`
Auth Header: `Authorization: Bearer <jwt>` (all endpoints except Auth module)

| Module | Method | Endpoint | Description | Request Payload / Params | Success Response | Failure Response |
| --- | --- | --- | --- | --- | --- | --- |
| **Auth** | `POST` | `/api/auth/register` | Register new user account | `{ email, username, firstName, lastName, password }` | `201 { message, user: { id, email, username } }` | `400 { errors: { field: message } }` |
| **Auth** | `GET` | `/api/auth/verify-email` | Verify email address token | Query `?token=string` | `200 { message }` | `400 { error: string }` |
| **Auth** | `POST` | `/api/auth/login` | Authenticate user & receive JWT | `{ username, password }` | `200 { token, user: { id, username, email } }` | `401 { error: string }` / `400 { errors }` |
| **Auth** | `POST` | `/api/auth/request-password-reset` | Send password reset link | `{ email }` | `200 { message }` | `400 { error: string }` |
| **Auth** | `POST` | `/api/auth/confirm-password-reset` | Reset password using token | `{ token, newPassword }` | `200 { message }` | `400 { error: string }` |
| **Profiles** | `GET` | `/api/profiles/me` | Fetch authenticated user's profile | *None* | `200 UserProfileData` | `401 { error: string }` |
| **Profiles** | `PUT` | `/api/profiles/me` | Update profile info, credentials, birthdate, or location | `{ firstName?, lastName?, email?, gender?, sexualPreference?, biography?, birthdate?, latitude?, longitude?, locationName?, isCustomLocation?, tags?: string[] }` | `200 { message: string, profile: UserProfileData }` | `400 { error: string }` / `401 { error: string }` |
| **Profiles** | `GET` | `/api/profiles/me/views` | Get list of users who visited profile | *None* | `200 InteractionUserSummary[]` | `500 { error: string }` |
| **Profiles** | `GET` | `/api/profiles/me/likes` | Get list of users who liked profile | *None* | `200 InteractionUserSummary[]` | `500 { error: string }` |
| **Profiles** | `GET` | `/api/profiles/:userId` | Get target profile details & log visit | *None* | `200 UserProfileData` | `404 { error: "Profile not found" }` |
| **Profiles** | `POST` | `/api/profiles/me/pictures` | Upload profile photo (max 5) | `multipart/form-data` (`picture`) | `201 { message, picture: { id, url, isProfilePicture } }` | `400 { error: string }` |
| **Profiles** | `PUT` | `/api/profiles/me/pictures/:id/avatar` | Set designated primary avatar | *None* | `200 { message: string }` | `400 { error: string }` |
| **Profiles** | `DELETE` | `/api/profiles/me/pictures/:id` | Remove picture by ID | *None* | `200 { message: string }` | `400 { error: string }` |
| **Browsing** | `GET` | `/api/browsing/candidates` | Fetch match suggestions (2-way orientation matched) | Query `minAge?`, `maxAge?`, `minFame?`, `maxFame?`, `maxDistance?`, `sortBy?`, `order?` | `200 BrowsingCandidate[]` | `400 { error: "Profile incomplete..." }` |
| **Browsing** | `GET` | `/api/browsing/search` | Advanced multi-criteria search | Query `minAge?`, `maxAge?`, `minFame?`, `maxFame?`, `maxDistance?`, `tags?`, `sortBy?`, `order?` | `200 BrowsingCandidate[]` | `400 { error: string }` |
| **Interactions** | `POST` | `/api/interactions/like/:id` | Like target profile / detect mutual match | *None* | `200 { isMatch: boolean }` | `400 { error: string }` |
| **Interactions** | `DELETE` | `/api/interactions/like/:id` | Remove like / break match | *None* | `200 { message: string }` | `400 { error: string }` |
| **Interactions** | `POST` | `/api/interactions/block/:id` | Block user & clear mutual likes | *None* | `200 { message: string }` | `400 { error: string }` |
| **Interactions** | `DELETE` | `/api/interactions/block/:id` | Unblock a previously blocked user | *None* | `200 { message: string }` | `400 { error: string }` |
| **Interactions** | `GET` | `/api/interactions/blocks` | Fetch list of users blocked by current user | *None* | `200 InteractionUserSummary[]` | `500 { error: string }` |
| **Interactions** | `POST` | `/api/interactions/report/:id` | Report user profile as fake | `{ reason?: string }` | `200 { id: number }` | `400 { error: string }` |
| **Chat** | `GET` | `/api/chat/conversations` | List active matches, latest message & unread count | *None* | `200 ConversationSummary[]` | `500 { error: string }` |
| **Chat** | `GET` | `/api/chat/history/:userId` | Fetch chat history & mark thread as read | *None* | `200 MessageRow[]` | `400 { error: "Chat restricted..." }` |
| **Notifications** | `GET` | `/api/notifications` | Fetch latest 50 notifications | *None* | `200 NotificationRow[]` | `500 { error: string }` |
| **Notifications** | `PATCH` | `/api/notifications/read` | Mark all notifications as read | *None* | `200 { message: string }` | `500 { error: string }` |
| **WebSocket** | `CLIENT` | `ws://localhost:5000/ws?token=<jwt>` | Send real-time chat message | `{ type: "chat_message", recipientId: number, content: string }` | *None* | `{ type: "error", message: string }` |
| **WebSocket** | `SERVER` | `ws://localhost:5000/ws?token=<jwt>` | Dispatch live message frame | *None* | `{ type: "chat_message", message: MessageRow }` | *None* |
| **WebSocket** | `SERVER` | `ws://localhost:5000/ws?token=<jwt>` | Dispatch live notification event | *None* | `{ type: "notification:received", notification: NotificationRow }` | *None* |
| **WebSocket** | `SERVER` | `ws://localhost:5000/ws?token=<jwt>` | Broadcast user online/offline status | *None* | `{ type: "user_status", userId: number, isOnline: boolean }` | *None* |
