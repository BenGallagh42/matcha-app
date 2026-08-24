| Category | Type | Endpoint / Event Name | Description | Payload / Request Body Structure |
| --- | --- | --- | --- | --- |
| **Auth** | `POST` | `/api/auth/register` | Register new account | `{ "email": "...", "username": "...", "firstName": "...", "lastName": "...", "password": "..." }` |
| **Auth** | `GET` | `/api/auth/verify/:token` | Verify email address | *None (URL param)* |
| **Auth** | `POST` | `/api/auth/login` | Authenticate & get JWT | `{ "username": "...", "password": "..." }` |
| **Auth** | `POST` | `/api/auth/request-password-reset` | Send password reset email | `{ "email": "..." }` |
| **Auth** | `POST` | `/api/auth/confirm-password-reset` | Reset password using token | `{ "token": "...", "newPassword": "..." }` |
| **Profile** | `GET` | `/api/profiles/me` | Get current user profile | *None* |
| **Profile** | `PUT` | `/api/profiles/me` | Update profile info & location | `{ "gender": "...", "sexualPreference": "...", "biography": "...", "latitude": 0.0, "longitude": 0.0, "isCustomLocation": false, "tags": ["..."] }` |
| **Profile** | `POST` | `/api/profiles/me/pictures` | Upload photo (max 5) | `multipart/form-data` (file field: `picture`) |
| **Profile** | `PUT` | `/api/profiles/me/pictures/:id/avatar` | Set designated primary avatar | *None (URL param)* |
| **Profile** | `DELETE` | `/api/profiles/me/pictures/:id` | Delete a photo | *None (URL param)* |
| **Profile** | `GET` | `/api/profiles/:userId` | View public profile & log visit | *None (URL param)* |
| **Browsing** | `GET` | `/api/browsing/candidates` | Browse/filter match candidates | *Query Params:* `?minAge=18&maxAge=30&minFame=10&maxDistance=50` |
| **Interactions** | `POST` | `/api/interactions/like/:userId` | Like user (check match) | *None (URL param)* |
| **Interactions** | `DELETE` | `/api/interactions/like/:userId` | Unlike user (breaks match) | *None (URL param)* |
| **Interactions** | `POST` | `/api/interactions/block/:userId` | Block user from search/chat | *None (URL param)* |
| **Interactions** | `POST` | `/api/interactions/report/:userId` | Report abusive or fake account | `{ "reason": "..." }` |
| **Chat** | `GET` | `/api/chat/history/:otherUserId` | Fetch mutual match chat history | *None (URL param)* |
| **Chat** | `POST` | `/api/chat/message` | Send message to mutual match | `{ "receiverId": 12, "content": "..." }` |
| **Notifications** | `GET` | `/api/notifications` | Fetch notification history | *None* |
| **Notifications** | `PUT` | `/api/notifications/read` | Mark all notifications read | *None* |
| **WebSocket** | `Socket Event` | `notification:received` | Live interaction notifications | `{ "type": "like|match|view|unlike", "senderId": 12, "message": "..." }` |
| **WebSocket** | `Socket Event` | `chat:message` | Live message dispatch | `{ "id": 1, "sender_id": 12, "receiver_id": 3, "content": "...", "created_at": "..." }` |
| **WebSocket** | `Socket Event` | `user:online` | Matched user connection status | `{ "userId": 12 }` |
| **WebSocket** | `Socket Event` | `user:offline` | Matched user disconnection status | `{ "userId": 12, "lastSeen": "..." }` |

// some are missing, I know.
