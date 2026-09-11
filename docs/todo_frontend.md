# Frontend TODO — owner: Ben

Progress log so Tony can see where the frontend is without reading the diff.

**Done:** build tooling, the typed API layer over every endpoint, auth session handling, the live
socket, routing with guards, the app shell, and all five signed-out pages.
**Next:** the profile flow, then browse, then chat.

Stack: React 18 + TypeScript + Vite + Tailwind v4 + react-router-dom 6, native browser `WebSocket`,
`@phosphor-icons/react`.

Decision that has held throughout: **the frontend adapts to the backend as it exists.** Where
something genuinely has to change server-side it goes in [todo_backend.md](todo_backend.md), and
that file is currently down to two items.

---

## 0. Foundation — done

- [x] Dropped `socket.io-client`. The backend runs the raw `ws` package, which socket.io cannot talk
      to: the handshake never completes. The browser's built-in `WebSocket` needs no dependency.
- [x] `tsconfig.json` filled in — it was an empty file, so `npm run build` could not run at all.
- [x] Vite dev proxy for `/api`, `/uploads` and `/ws`, so the browser only ever sees one origin and
      CORS stays out of development. `/ws` needs `ws: true` for the upgrade handshake.
- [x] `src/types/ui.types.ts` — every payload, with `Wire*` types kept separate where the backend's
      wire shape differs from what the app wants.
- [x] `src/api/client.ts` — one request path: query strings, the JWT, FormData handling, and the
      backend's two error shapes collapsed into a single `ApiError`.
- [x] `src/api/{auth,profiles,browsing,interactions,chat,notifications}.api.ts`. `interactions` had
      no placeholder but is its own route group.
- [x] `src/context/AuthContext.tsx` — session with three states, so a refresh does not flash the
      login page while the stored token is being checked. A token is only discarded on a real 401,
      not on a network error, so a backend restart does not log everyone out.
- [x] `src/context/SocketContext.tsx` — one socket above the router, reconnect with backoff, except
      on close codes 4001/4002 which mean the token is dead and retrying would loop forever.
- [x] `<ProtectedRoute>` and `<AnonymousOnlyRoute>`. Incomplete profiles are sent to
      `/profile/setup`, mirroring the backend's own completeness rule exactly.
- [x] App shell: header / main / footer, with a bottom tab bar under `md`.
- [x] `<ErrorBoundary>` so a render crash names the component instead of showing a blank page.

## 1. Auth pages — done

- [x] `/register` — validation mirrors the backend, runs on blur, focus moves to the first visible
      error on submit. Live password checklist. Ends on a "confirm your email" screen rather than
      signing in, because the backend refuses login until the address is verified.
- [x] `/verify-email` — route name fixed by the mailer. Guards against React StrictMode running the
      effect twice, which would spend the single-use token and report a false failure.
- [x] `/login` — doubles as the landing page. Surfaces the backend's exact wording for the
      unverified-account case.
- [x] `/forgot-password` — deliberately does not reveal whether the address is registered.
- [x] `/reset-password` — route name fixed by the mailer. Handles a missing token separately from a
      rejected one.
- [x] Logout from any page, in the header.

Verified end to end against the running stack: register creates an unverified user, login before
verification returns the backend's wording, the token verifies, login then lands on profile setup,
and a reset token changes the password and invalidates the old one.

---

## 2. Profile — next up

- [ ] `/profile/setup` — first-run wizard: gender, orientation, biography, tags, birthdate,
      location, photos. Everything else stays locked until this is complete.
- [ ] `/profile` — own profile, with fame rating, who viewed me, who liked me.
- [ ] `/profile/edit` — same fields, editable later. Changing the email warns first, since it sends
      a new verification link and signs the user out until they click it.
- [ ] Tag input — free text plus suggestions, reusable across users.
- [ ] Photo manager — up to 5, JPEG/PNG/WebP, 5 MB, pick the avatar, delete any. Mirror those limits
      in the UI so nobody meets a raw 400.
- [ ] **Location — frontend owns this, nothing needed from the backend.** GPS with explicit consent
      via `navigator.geolocation`, a manual city fallback when refused, editable later. The browser
      already has the fix; the backend just stores `latitude`, `longitude` and `locationName`.

## 3. Browsing and search

- [ ] `/browse` — suggested profiles from `GET /api/browsing/candidates`.
- [ ] Filters: age, fame, distance. Sorting: age, distance, fame, common tags. All supported
      server-side now.
- [ ] `/search` — advanced search, same filters plus tags.
- [ ] Handle the 400 "Profile incomplete" by routing to setup rather than showing an error.

## 4. Profile view

- [ ] `/users/:id` — everything except email and password. Gallery, bio, tags, fame, distance, age.
- [ ] Online indicator and last seen, updated live from the `user_status` frame.
- [ ] Like / unlike, disabled with an explanation when the current user has no avatar, because the
      backend rejects it.
- [ ] "Likes you" and "connected" states — both already returned by the profile endpoint.
- [ ] Block and report. Blocking destroys the likes both ways, so confirm before it happens.

## 5. Chat

- [ ] `/chat` — conversation list with unread counts.
- [ ] `/chat/:userId` — thread. **Sending is WebSocket-only**, there is no REST endpoint for it.
- [ ] Handle the `error` frame ("You can only message mutual matches") without a console error.
- [ ] Optimistic append, reconciled against the frame the server echoes back to the sender.

## 6. Notifications and badges

- [ ] Header badge for unread notifications, visible from every page.
- [ ] Header badge for unread messages.
- [ ] Notifications list, mark all read.
- [ ] Live updates for all five events. The socket already delivers them; the UI has to consume them.

## 7. Cross-cutting

- [x] Zero unhandled errors in the console — verified on every page built so far.
- [x] Error boundary and a 404 page.
- [x] Mobile-friendly, checked at 375px.
- [x] Visible focus ring everywhere, `prefers-reduced-motion` respected.
- [x] Specific error messages: status, endpoint, and the failing field, never "something went wrong".
- [ ] Loading and empty states on every list, once there are lists.
- [ ] Final pass in current Firefox and Chrome.
