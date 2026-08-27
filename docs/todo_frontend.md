# Frontend TODO — owner: Ben

Status: nothing built yet. [App.tsx](../frontend/src/App.tsx) is an 8-line placeholder and every file
in `frontend/src/api/`, `frontend/src/context/` and `frontend/src/types/` is empty (0 bytes).

Decision: **the frontend adapts to the backend as it exists.** No backend changes requested for the
sake of frontend convenience — where the backend is missing a feature it's tracked in
[todo_backend.md](todo_backend.md) and the matching page here is blocked until Tony lands it.

Stack: React 18 + TypeScript + Vite + react-router-dom 6, native browser `WebSocket`.

---

## 0. Foundation (do first — nothing else works without it)

- [ ] **Remove `socket.io-client` from [package.json](../frontend/package.json).** The backend runs the raw `ws` package ([chat.gateway.ts:24](../backend/src/modules/chat/chat.gateway.ts#L24)), which is wire-incompatible with socket.io. Use the browser's built-in `WebSocket` — no dependency needed.
- [ ] Vite dev proxy for `/api` and `/uploads` → `http://backend:5000`, so the app talks to one origin and `cors` stays simple.
- [ ] `src/types/ui.types.ts` — mirror the real backend payloads (see [ENDPOINTS.md](ENDPOINTS.md)). Import shared shapes from `@matcha/shared` once Tony promotes them there.
- [ ] `src/api/client.ts` — one fetch wrapper: injects `Authorization: Bearer <token>`, parses `{ error }` / `{ errors }` bodies, throws a typed error. Every `*.api.ts` goes through it.
- [ ] `src/api/{auth,profiles,browsing,chat,notifications}.api.ts` — thin typed functions per endpoint.
- [ ] `src/context/AuthContext.tsx` — token + current user, `login`/`logout`/`register`, persist token, hydrate on boot, expose `isAuthenticated` and `isProfileComplete`.
- [ ] `src/context/SocketContext.tsx` — single `WebSocket` to `ws://<host>:5000/ws?token=<jwt>`, opened on login, closed on logout. Auto-reconnect with backoff. Routes inbound frames by `type` (`chat_message`, `user_status`, `error`, and `notification` once item 6 of the backend TODO lands). Must be mounted **above** the router so it stays alive across every page.
- [ ] `<ProtectedRoute>` — redirect to `/login` when unauthenticated; redirect to `/profile/setup` when authenticated but the profile is incomplete (backend refuses browsing until gender, orientation, bio, location and an avatar all exist — [browsing.service.ts:36](../backend/src/modules/browsing/browsing.service.ts#L36)).
- [ ] App shell: `<Header>` / `<main>` / `<Footer>`. **Mandatory** — the subject requires all three.

## 1. Auth pages

- [ ] `/register` — email, username, first name, last name, password. Mirror the backend rules client-side so errors are caught before the request: username `^[a-zA-Z0-9_]{3,30}$`, valid email ≤255 chars, names 1–50 chars, password 8–100 chars with upper + lower + digit + special, and not a common dictionary word (backend checks ~1000 of them). Render the per-field `{ errors: { field: msg } }` object the API returns.
- [ ] `/verify-email` — **route name is fixed**: the verification email links to `${CLIENT_URL}/verify-email?token=...` ([mailer.ts:15](../backend/src/utils/mailer.ts#L15)). Read `token` from the query string, call `GET /api/auth/verify-email?token=`, show success or failure, link to login.
- [ ] `/login` — username **or** email, plus password. Handle the specific 401 "Please verify your email address before logging in" distinctly from bad credentials.
- [ ] `/forgot-password` — email field. Always show the same neutral confirmation (the backend deliberately doesn't reveal whether the account exists).
- [ ] `/reset-password` — **route name is fixed**: reset email links to `${CLIENT_URL}/reset-password?token=...` ([mailer.ts:32](../backend/src/utils/mailer.ts#L32)). Token from query, new password + confirm, same password policy.
- [ ] Logout — one click, reachable from every page (header). Clears token, closes the socket.

## 2. Profile

- [ ] `/profile/setup` — first-run wizard: gender, sexual preference (default bisexual), biography, interest tags, location, photos. Block access to the rest of the app until complete.
- [ ] `/profile/edit` — same fields, editable at any time.
- [ ] **Tags input** — free text + reusable: suggest existing tags, allow new ones. Backend lowercases and trims, and upserts into the shared `tags` table.
- [ ] **Photo manager** — up to 5 (backend rejects the 6th), `multipart/form-data` field name is `picture`, only JPEG/PNG/WebP, 5 MB cap. Pick which one is the avatar, delete any. Show the constraints in the UI so the user never hits a raw error.
- [ ] **Location** — ask for GPS with explicit consent (`navigator.geolocation`), fall back to a manual city/neighbourhood field on refusal or failure. Editable later. Coordination needed on `location_name` — see item 10 of the backend TODO.
- [ ] **Fame rating** displayed on own profile.
- [ ] "Who viewed me" and "Who liked me" lists. *Blocked on backend item 7.*
- [ ] Age / birthdate field. *Blocked on backend item 2.*
- [ ] Edit first name / last name / email. *Blocked on backend item 8.*

## 3. Browsing & search

- [ ] `/browse` — suggested profiles from `GET /api/browsing/match`. Card grid, avatar, name, age, distance, fame, shared tags.
- [ ] Filter controls: age range, fame range, distance, tags. Only `minFame` and `maxDistance` work today — *the rest is blocked on backend items 2, 3 and 4.*
- [ ] Sort controls: age, location, fame rating, common tags. *Blocked on backend item 3.*
- [ ] `/search` — advanced search page. *Blocked on backend item 5.*
- [ ] Handle the 400 "Profile incomplete" response gracefully by routing to `/profile/setup` rather than showing an error.

## 4. Profile view

- [ ] `/users/:id` — everything except email and password. Photo gallery, bio, tags, fame, distance.
- [ ] Online indicator, and last-seen date/time when offline (`isOnline` / `lastSeen` come back on the profile; live updates arrive via the `user_status` socket frame).
- [ ] Like / unlike button. Must be disabled with an explanation when the current user has no avatar — the backend rejects it ([interactions.service.ts:10](../backend/src/modules/interactions/interactions.service.ts#L10)).
- [ ] Clear relationship state: "likes you" (`hasLikedViewer`) and "connected" (`isConnected`) are already returned by `GET /api/profiles/:userId`.
- [ ] Block button and report-as-fake-account button (report takes an optional `{ reason }`).
- [ ] Visiting the page records a visit automatically — no extra call needed.

## 5. Chat

- [ ] `/chat` and `/chat/:userId` — conversation list + thread.
- [ ] History via `GET /api/chat/history/:userId`. Note: **sending is WebSocket-only**, there is no REST send endpoint. Send `{ type: 'chat_message', recipientId, content }` over the socket.
- [ ] Handle the `{ type: 'error' }` frame ("You can only message mutual matches") without a console error.
- [ ] Optimistic append, then reconcile with the echoed `chat_message` frame the server sends back to the sender.
- [ ] Conversation list with unread counts. *Blocked on backend item 9.*

## 6. Notifications & global indicators

- [ ] Header badge for unread notifications, visible from **every** page (subject requirement).
- [ ] Header badge for unread messages, visible from every page. *Blocked on backend item 9.*
- [ ] Notifications dropdown/page: list from `GET /api/notifications`, mark all read with `PATCH /api/notifications/read`.
- [ ] Live updates for the five required events (like, view, message, match, unlike) within 10 seconds. Right now only `chat_message` arrives live — *blocked on backend item 6.* Until then the badge will only be accurate on page load.

## 7. Cross-cutting — checked hard at defense

- [ ] **Zero unhandled errors in the browser console.** Every rejected promise caught, every API error surfaced as UI.
- [ ] Error boundary + a 404 page for unknown routes.
- [ ] Loading and empty states on every list (no bare white screens).
- [ ] **Mobile-friendly** at small widths — mandatory, not polish.
- [ ] Verified working in current **Firefox and Chrome**.
- [ ] No XSS: never `dangerouslySetInnerHTML`. Note the backend HTML-escapes names at registration, so `&#x27;` style entities may come back in stored strings — decide whether to unescape on display or ask Tony to stop escaping at rest.
- [ ] All forms validated client-side, with the server response as the source of truth.
- [ ] No secrets in frontend code; API base URL comes from a Vite env var.
