# Frontend TODO — owner: Ben

Progress log so Tony can see where the frontend is without reading the diff.

**Every page in the subject is built.** Foundation, API layer, session, live socket, routing, the
app shell, all five signed-out pages, profile setup, browse, advanced search, the public profile,
chat, and the notification panel with unread badges.

**What is left is verification and polish**, plus the items waiting on the backend list.

Stack: React 18 + TypeScript + Vite + Tailwind v4 + react-router-dom 6, native browser `WebSocket`,
`@phosphor-icons/react`.

Decision that has held throughout: **the frontend adapts to the backend as it exists.** Where
something genuinely has to change server-side it goes in [todo_backend.md](../backend/todo_backend.md).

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

- [x] Pagination. Both endpoints now answer `{data, total, limit, offset}` at 20 per page; the API
      layer unwraps it and both pages load more on demand, de-duplicating by id because a like or a
      block between two requests can shift the window. The count shown is the total, not the page.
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

## 8. Accessibility — done, with one known limit

- [x] **Colour contrast.** Measured all 15 palette pairs. Three sat just under WCAG AA on `paper`:
      `stone` at 4.24, `matcha` at 4.32, `rose` at 4.40, plus `rose` on `rose-soft` at 4.06. All
      three were darkened by the minimum needed (`#6b7a6e`→`#67756a`, `#5b7f3e`→`#587b3c`,
      `#c2496d`→`#b54466`); the shift is invisible and all 15 pairs now clear 4.5:1.
- [x] **Reduced motion.** `prefers-reduced-motion` was already handled in `index.css`; confirmed at
      runtime, transitions resolve to `1e-05s`.
- [ ] **Text scaling, known limit.** At 150% browser text the header row overflows by 12px at 375px
      (the logout button in `AppShell`, whose padding grows with the root font). Desktop is fine at
      any size, and 375px is clean at normal text. Left alone deliberately: the header is shared by
      every page, and the subject does not ask for it.

## 9. Waiting on the backend — nothing left

Every item this section was waiting on has landed. `hasLikedTarget` means removing a one-sided like
survives a reload, `GET /api/tags` feeds the suggestions instead of a hardcoded copy of the seed,
conversations are no longer duplicated, the seed gives profiles up to five photos so the gallery is
exercisable while browsing, and both chat routes now return the same ISO timestamps.

Two workarounds in the API layer are now no-ops and are kept as cheap guards: the
duplicate-conversation filter and the timestamp normalisation in `chat.api.ts`.
