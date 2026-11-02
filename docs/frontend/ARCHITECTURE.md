# Frontend file map

Every folder and every file, with what it is for.

---

## Root of `frontend/`

| File | Role |
| --- | --- |
| `index.html` | The single HTML page. Loads the fonts and `main.tsx`; everything else is rendered by React |
| `vite.config.ts` | Dev server and build. Holds the proxy that forwards `/api`, `/uploads` and `/ws` to the backend so the browser only ever sees one origin, and the one `optimizeDeps.exclude` the map needs |
| `tsconfig.json` | Strict TypeScript, plus the `@/*` alias that lets imports read `@/components/...` instead of `../../..` |
| `package.json` | Dependencies and the `dev` / `build` / `typecheck` scripts. `maplibre-gl` is the only one added for an optional feature |
| `Dockerfile` | Builds the dev container. Installs from the workspace root so `@matcha/shared` resolves |
| `public/` | Served as-is. Holds `favicon.svg` |
| `dist/` | Build output. Generated, never edited |

## `src/` - the three entry files

| File | Role |
| --- | --- |
| `main.tsx` | Mounts React into `#root`, inside `StrictMode` |
| `App.tsx` | The provider stack and every route. Also `ScrollToTop`, which resets the scroll on each navigation, and `UserProfileRoute`, which keys the profile page by id so it remounts per person |
| `index.css` | Tailwind import, the `@theme` design tokens (colours, fonts), the two entrance keyframes and the `prefers-reduced-motion` rule. There is no `tailwind.config.js` - Tailwind 4 is configured in CSS |

---

## `src/api/` - everything that talks to the backend

One module per backend area, all going through a single request function.

| File | Role |
| --- | --- |
| `client.ts` | **The only place `fetch` is called.** Prefixes the URL, builds the query string, attaches the JWT, and turns the backend's two error shapes into one `ApiError` carrying status, the request that failed, and field errors. A 401 on a signed request means the token is dead, so it logs out centrally; a refusal for any other reason is a 403 and leaves the session alone |
| `token.ts` | Reads and writes the JWT in `localStorage`, plus the flag that lets the login page say a session was refused rather than appear unexplained. Its own module so `client.ts` and `AuthContext` can both use it without importing each other |
| `auth.api.ts` | Register, verify email, login, request and confirm a password reset |
| `profiles.api.ts` | Own profile, someone else's profile, update, photos, avatar, views, likes, change password |
| `browsing.api.ts` | Suggestions and search. Unwraps the `{data, total, limit, offset}` envelope and converts wire rows into app objects |
| `interactions.api.ts` | Like, unlike, block, unblock, the block list, report |
| `chat.api.ts` | Conversations and history. De-duplicates conversations and counts unread |
| `notifications.api.ts` | The notification list and mark-all-read |
| `tags.api.ts` | Every tag in use, for the suggestions in the tag field |

## `src/context/` - state shared by the whole app

Three providers, mounted above the router in `App.tsx`.

| File | Role |
| --- | --- |
| `AuthContext.tsx` | Who is signed in. Three states - `loading`, `authenticated`, `anonymous` - so a refresh never flashes the login page. Also `isProfileComplete()`, which mirrors the server's rule exactly |
| `SocketContext.tsx` | The one WebSocket. Opens on login, closes on logout, reconnects with backoff, and never retries close codes 4001/4002 since those mean the token is dead. Tracks who is online and hands frames to whoever subscribed |
| `NotificationsContext.tsx` | Two unread counts - notifications, and messages - because they come from different places and clear at different moments |

## `src/pages/` - one file per route

| File | Route | Role |
| --- | --- | --- |
| `LoginPage.tsx` | `/login` | Sign in, with a password or a 42 account. Doubles as the landing page, so it also sells the product to a first-time visitor |
| `RegisterPage.tsx` | `/register` | Create an account, with the live password checklist |
| `VerifyEmailPage.tsx` | `/verify-email` | Where the emailed link lands. Redeems the token once |
| `ForgotPasswordPage.tsx` | `/forgot-password` | Ask for a reset link. Same answer whether or not the address exists |
| `ResetPasswordPage.tsx` | `/reset-password` | Where the reset link lands. Sets the new password |
| `AuthSuccessPage.tsx` | `/auth/success` | Where the 42 sign-in lands. Stores the token, then reloads into the app so the session starts like any refresh |
| `ProfileSetupPage.tsx` | `/profile/setup` | Complete or edit the profile: identity, gender, orientation, biography, tags, location, photos, password. Retitles itself once complete |
| `MyProfilePage.tsx` | `/profile` | Your own profile, your fame rating with its explainer, and the tabs for who visited and who liked you |
| `BrowsePage.tsx` | `/browse` | Suggestions, with filters and sorting in the URL, and load-more paging |
| `SearchPage.tsx` | `/search` | Advanced search. Starts empty until a criterion is set |
| `UserProfilePage.tsx` | `/users/:id` | Someone else's profile, and every action on them: like, unlike, block, unblock, report, message. Arrows, keyboard and swipe walk the list you came from |
| `ChatPage.tsx` | `/chat`, `/chat/:id` | Conversation list and thread. Two panes from `lg` up, one below |
| `NotFoundPage.tsx` | `*` | 404, reachable signed in or out |

## `src/components/` - shared UI

**Layout and routing**

| File | Role |
| --- | --- |
| `AppShell.tsx` | Header, main, footer, and the bottom tab bar below `md` |
| `AuthLayout.tsx` | The split frame for signed-out pages, with the tea-bowl and whisk mark drawn in SVG |
| `ProtectedRoute.tsx` | The guards: do we know who this is, are they signed in, is their profile complete |
| `ErrorBoundary.tsx` | Catches a render crash and shows what failed instead of a blank page |

**Forms**

| File | Role |
| --- | --- |
| `form.tsx` | `Field`, `Select`, `Textarea`, `PasswordChecklist`, `PrimaryButton`. Label above, error below wired with `aria-describedby`, 44px targets |
| `Dropdown.tsx` | A styled listbox replacing the native `<select>`, whose option list the operating system draws and nothing can restyle. Keeps everything the native one gave for free: arrows, Home, End, Escape, outside click, focus returned to the trigger |
| `TagInput.tsx` | Interests. Space, comma and Enter each commit a tag; suggestions come from the tags people actually use |
| `LocationPicker.tsx` | GPS behind the browser prompt, a place search, and a built-in city list so coordinates are reachable with no network |
| `PhotoManager.tsx` | Up to five photos: drag-and-drop or pick, choose the avatar, delete, with a warning before the last one goes |
| `PhotoEditor.tsx` | The gallery: crop by the corners, rotate, filters, all in the browser before the file is sent |
| `PasswordChange.tsx` | Change your password, asking for the current one. Its own form so it cannot ride along with a profile save. An account created with 42 gets an explanation instead, since it has no Matcha password |

**Display**

| File | Role |
| --- | --- |
| `CandidateCard.tsx` | One profile tile in the browse and search grids, plus its loading skeleton |
| `BrowseFilters.tsx` | The filter and sort controls. "Best match" deliberately sends no `sortBy`, so the server's ranking stands |
| `PhotoGallery.tsx` | One large photo with thumbnails, profile picture first |
| `ConversationList.tsx` | Every match with its last message and unread count |
| `MessageThread.tsx` | The thread and the composer, with optimistic sending reconciled against the server's echo |
| `NotificationBell.tsx` | The bell, its badge, and the panel that drops out of it |
| `ConfirmDialog.tsx` | Confirmation before anything irreversible. Native `<dialog>`, so the browser handles the focus trap |
| `UserMap.tsx` | The map. MapLibre GL is driven directly rather than through a React wrapper, because the map owns its own DOM and letting React re-render it would fight the library |

## `src/lib/` - pure helpers, no React

| File | Role |
| --- | --- |
| `validation.ts` | Email, name and password rules, mirroring the server's. Also `isValidUserId`, which keeps an out-of-range id from ever reaching the API |
| `time.ts` | Timestamps as words: "3 minutes ago", a weekday, or a date |
| `distance.ts` | Turns the server's kilometres into "3.5 km away" |
| `geocoding.ts` | Browser geolocation, place lookup through OpenStreetMap, and the offline city list. Coordinates are rounded before they reach any third party |
| `tags.ts` | Tag normalisation, matching the server's, and the fallback suggestions |
| `browseList.ts` | Remembers the list of profiles you are walking through, so the profile page can offer next and previous |

## `src/types/`

| File | Role |
| --- | --- |
| `ui.types.ts` | Every shape crossing the API boundary. `Wire*` types describe what the backend actually sends; the plain types describe what the app uses. The conversion happens in `src/api/`, so no component ever deals with `snake_case` or a NUMERIC arriving as a string |
| `vite-env.d.ts` | Types for Vite's `import.meta.env` |

---

## How a request flows, end to end

Opening someone's profile:

```
UserProfilePage
  -> profilesApi.getProfileById(id)     src/api/profiles.api.ts
     -> api.get('/api/profiles/:id')    src/api/client.ts   attaches the JWT
        -> Vite proxy                   vite.config.ts      forwards to the backend
           -> backend
        <- WireProfile (snake_case)
     <- Profile (camelCase, parsed)     converted in profiles.api.ts
  <- rendered
```

An error anywhere on that path becomes one `ApiError` with a specific message, which is why no
screen ever shows "something went wrong".
