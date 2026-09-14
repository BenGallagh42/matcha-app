# Frontend TODO — owner: Ben

Progress log so Tony can see where the frontend is without reading the diff.

**Every page in the subject is built.** Foundation, API layer, session, live socket, routing, the
app shell, all five signed-out pages, profile setup, browse, advanced search, the public profile,
chat, and the notification panel with unread badges.

**What is left is verification and polish**, plus the items waiting on the backend list.

Stack: React 18 + TypeScript + Vite + Tailwind v4 + react-router-dom 6, native browser `WebSocket`,
`@phosphor-icons/react`.

Decision that has held throughout: **the frontend adapts to the backend as it exists.** Where
something genuinely has to change server-side it goes in [todo_backend.md](todo_backend.md).

---

## 0. Foundation — done

- [x] Dropped `socket.io-client`; the backend runs raw `ws`, which socket.io cannot talk to.
- [x] `tsconfig.json` filled in — it was empty, so `npm run build` could not run at all.
- [x] Vite dev proxy for `/api`, `/uploads` and `/ws`, so the browser sees one origin.
- [x] `ui.types.ts` with `Wire*` types kept separate where the wire shape differs from the app shape.
- [x] `client.ts` — one request path, one `ApiError`, specific messages everywhere.
- [x] Six `*.api.ts` modules.
- [x] `AuthContext` — three states so a refresh never flashes the login page; a token is only
      discarded on a real 401, not on a network error.
- [x] `SocketContext` — one socket above the router, backoff reconnect, no retry on close codes
      4001/4002 which mean the token is dead.
- [x] `NotificationsContext` — unread counts for notifications and messages, live over the socket.
- [x] Route guards, app shell with a bottom tab bar under `md`, error boundary, 404.

## 1. Auth pages — done

- [x] `/register`, `/verify-email`, `/login`, `/forgot-password`, `/reset-password`, logout.

Verified end to end: register creates an unverified user, login before verification returns the
backend's exact wording, the token verifies, login then lands on profile setup, and a reset token
changes the password and invalidates the old one.

## 2. Profile — done

- [x] `/profile/setup` — one page with a checklist mirroring the backend's completeness rule.
      Doubles as the edit screen, retitling itself once complete.
- [x] First name, last name and email editable (IV.2). Email is only sent when it changed, because
      the backend re-verifies any address it receives.
- [x] Tag input with suggestions, shared with the search filter via `lib/tags.ts`.
- [x] Photo manager — up to 5, JPEG/PNG/WebP, 5 MB, avatar choice, delete.
- [x] Location — GPS behind the browser permission prompt, place search, and a built-in city list
      so coordinates are reachable with no network.
- [x] `/profile` — own profile with fame rating, and tabs for who viewed and who liked.

## 3. Browsing and search — done

- [x] `/browse` with filters and sorting, all state in the URL so refresh, back and sharing work.
- [x] `/search` — the IV.4 criteria, starting empty until a criterion is set.
- [x] A 400 for an incomplete profile routes to setup instead of surfacing as an error.

## 4. Profile view — done

- [x] `/users/:id` — gallery, bio, tags, fame, distance, age, gender and orientation.
- [x] Online state and last seen, live from the `user_status` frame.
- [x] Like / like back / remove like, disabled with an explanation when the viewer has no avatar.
- [x] Block and report, both behind a confirmation that says what cannot be undone.

## 5. Chat — done

- [x] `/chat` and `/chat/:userId`, two panes from `lg` up.
- [x] Sending over the socket, with the optimistic copy reconciled against the server's echo.
- [x] The `error` frame surfaces as a message, never as a console error.

## 6. Notifications and badges — done

- [x] Bell with a counted badge, in the header and on the mobile tab bar.
- [x] Unread message badge, same two places (IV.6 and IV.7 both say "from any page").
- [x] Panel rather than a page; opening it marks everything read, which is the only signal the API
      offers.
- [x] All five events arrive live over the socket.

## 7. Cross-browser — done

- [x] **Firefox 155.** Scripted pass over all fourteen routes, signed out and signed in: every page
      renders, the palette resolves (`bg-matcha` → `rgb(91, 127, 62)`), Fraunces loads, login and
      its redirect work, the native `<dialog>` opens as a true modal and closes on Escape, and the
      mobile tab bar renders at 375px. **Zero console errors and zero warnings** across the run.
      Rendering is visually identical to Chromium.
- [x] Chromium throughout development.
- [x] 375px re-checked after the footer and profile-field changes.

## 8. Still to do

- [ ] Full pass with `prefers-reduced-motion` on and with the browser's text size increased.
- [ ] Colour-contrast pass on the palette, particularly `stone` on `paper`.

## 9. Waiting on the backend

Four of the items listed here have landed and are wired up: the profile payload sends
`hasLikedTarget`, so removing a one-sided like now survives a reload; `GET /api/tags` feeds the
suggestions instead of a hardcoded copy of the seed; conversations are no longer duplicated; and the
seed gives profiles up to five photos, so the gallery is exercisable while browsing rather than only
by hand.

What is left:

- **Two timestamp formats** are still normalised in the API layer. The mismatch moved rather than
  closed — the conversation list is ISO now, the message routes are bare (backend item 7). The
  workaround stays until both agree.
- **The duplicate-conversation filter** in `chat.api.ts` is now a no-op, kept as a cheap guard.
