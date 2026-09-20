# Frontend

Revision notes for the defence. Every section answers a question an evaluator can reasonably ask,
and explains *why* the choice was made - that is what gets marked, not the syntax.

---

## Architecture

```
main.tsx            mounts React in StrictMode
  App.tsx           ErrorBoundary > BrowserRouter > AuthProvider > SocketProvider
                    > NotificationsProvider > Routes
    AppShell        header, main, footer, mobile tab bar
    pages/          one file per route
    components/     shared UI
    context/        app-wide state (auth, socket, notifications)
    api/            one module per backend area, plus the single request path
    lib/            pure helpers (validation, time, distance, geocoding, tags)
    types/          wire types and app types
```

**Why the provider order is not arbitrary.** `ErrorBoundary` is outermost so it catches a render
crash from anything below. `BrowserRouter` comes next because the route guards need to read and
change the URL. `AuthProvider` precedes `SocketProvider` because the socket cannot open until we
know who the user is. `SocketProvider` sits **above** `Routes`, so the connection survives
navigation - a socket owned by the chat page would die the moment you left it, and the subject
requires messages and notifications to arrive from **any** page.

## Tech stack

| Choice | Why |
| --- | --- |
| React 18 + TypeScript | Types catch wire-shape mistakes at compile time, which matters with a hand-written API |
| Vite 5 | Instant dev server, and its proxy gives the browser one origin for `/api`, `/uploads` and `/ws` |
| Tailwind CSS 4 | CSS-first `@theme`, no config file. Design tokens live in `index.css` |
| React Router 6 | Route guards as wrapper routes rather than checks scattered in pages |
| Native `WebSocket` | The backend runs raw `ws`. Socket.IO is a different wire protocol and cannot talk to it |
| `@phosphor-icons/react` | One icon family, consistent weight |
| `maplibre-gl` | The map bonus only. Reads the vector tiles OpenFreeMap serves without an API key |

**No state library.** Three contexts cover everything app-wide; anything else is local to a page.
Adding Redux here would be ceremony without a problem to solve.

## The API layer

Every request goes through one function in [`api/client.ts`](../../frontend/src/api/client.ts). It
prefixes the base URL, builds the query string, attaches the JWT, and turns **two different error
shapes** into one `ApiError`:

- `{ error: "message" }` - almost every endpoint
- `{ errors: { field: "message" } }` - register and login only

`ApiError` carries `status`, `request` (e.g. `"POST /api/auth/login"`), `fieldErrors` and `details`.
That is why no screen ever shows "something went wrong": the message always names what failed.

**The 401 rule.** A 401 on a request that carried a token means the token is dead, so the client
calls a central handler that logs out once. It deliberately skips `/api/auth/*`, because login
answers 401 for a wrong password and a failed login must not destroy an existing session.

**Why that rule has no other exception.** It is a blanket rule on purpose: any endpoint that refuses
a *valid* session for its own reasons answers **403**, not 401. The password change is the case that
proves it - a wrong current password is a typo in a form, not a dead token, so it returns 403 and
the user stays signed in. Fixing that in the client with a list of excused paths would have been a
patch over a server that used the wrong status.

**FormData gets no `Content-Type`.** The browser has to set its own multipart boundary; setting the
header by hand breaks photo uploads.

## The three contexts

| Context | Holds | Key detail |
| --- | --- | --- |
| `AuthContext` | session, current user | Three states - `loading`, `authenticated`, `anonymous` |
| `SocketContext` | one WebSocket, who is online | Reconnects with backoff; no retry on close 4001/4002 |
| `NotificationsContext` | unread notifications, unread messages | Two separate counts, from two sources |

**Why `loading` matters.** On a page refresh we hold a token but do not yet know if it is still
valid. Without a third state the app would flash the login page before deciding the user was signed
in after all.

**Why a token is only discarded on a real 401.** A network error means the backend is down.
Throwing away a valid token over a temporary outage would log the user out for nothing.

**Why two unread counts.** Notifications are their own table. Unread messages are the sum of
`unreadCount` across conversations. A message raises both, but only the conversation count clears
when you open the thread - which is the behaviour the Messages badge should follow.

## Routing and guards

Three questions, in order, in [`ProtectedRoute`](../../frontend/src/components/ProtectedRoute.tsx):

1. Do we know who this is yet? → wait, do not guess
2. Are they signed in? → if not, `/login`, remembering where they were headed
3. Is the profile complete? → if not, `/profile/setup`

Step 3 exists because the backend refuses to serve candidates until gender, orientation, biography,
coordinates and an avatar all exist. `isProfileComplete()` in `AuthContext` mirrors the server's
rule exactly - if the two disagreed, the user would be sent to a page that answers 400.

`/profile/setup` is guarded with `requireCompleteProfile={false}`, otherwise it would redirect to
itself forever. `/verify-email` and `/reset-password` are reachable signed in **or** out, because
they are opened from an email.

## Realtime

One socket, opened when authenticated, closed on logout. Frames are validated before the app trusts
them - an unknown or malformed frame is reported and skipped, never allowed to crash the connection.

- `chat_message` - a message, in either direction
- `notification:received` - any of the five notification types
- `user_status` - someone connected or disconnected
- `error` - the server refused a live action

**Reconnection:** backoff `1s, 2s, 4s, 8s, 15s`. Close codes **4001** (token missing) and **4002**
(token invalid) are permanent, so those log out instead of retrying - retrying would loop forever on
a token that will never be accepted.

**Presence is a snapshot plus a stream.** `user_status` only announces a *change*, so a browser that
connects after someone else is already online would never hear about them and would show them
offline forever. On connect the server now replays one `user_status` per person currently online.
Same frame type, so the client needed no change: every surface that shows a dot - profile, chat
header, conversation list - became correct at once.

**A refused message says why and for how long.** The chat is rate-limited server-side. The refusal
arrives as an `error` frame carrying `code: 'rate_limited'` and `retryAfterMs`, which is what makes a
usable UI possible: the pending copies are cleared instead of being left at "Sending…" for a message
the server will never echo, and the composer is disabled until the delay has passed.

**A message that arrives for the thread you are already reading** triggers a history refetch, purely
for its server-side read side-effect: the server only marks a thread read while serving its history,
so without this the badge would keep counting a message plainly on screen.

## Subject requirements and where they live

| Requirement | Where |
| --- | --- |
| Register, verify by email, login, reset password | `pages/RegisterPage`, `VerifyEmailPage`, `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage` |
| Logout from any page in one click | `AppShell` header and mobile tab bar |
| Extended profile, 5 photos, tags, GPS | `ProfileSetupPage` + `PhotoManager`, `TagInput`, `LocationPicker` |
| Change anything given at registration, password included | `ProfileSetupPage` + `PasswordChange` |
| Fame rating, who viewed, who liked | `MyProfilePage` |
| Suggestions ranked on three criteria | `BrowsePage` - sorting is a user override on top of the server's score |
| Advanced search | `SearchPage` |
| Like / unlike / block / report | `UserProfilePage` |
| Realtime chat | `ChatPage` + `MessageThread` |
| Notifications from any page | `NotificationBell` + `NotificationsContext` |

## Bonus: signing in with 42

Tony built the OAuth exchange on the backend. What the frontend owns:

**The button is a plain `<a href="/api/auth/42">`, not a router `Link`.** The backend answers with a
redirect to the 42 intranet, which only a real page load follows. The path is relative, so it goes
through the Vite proxy like every other `/api` call and works whatever port the backend runs on.

**`/auth/success` reads the token from the fragment first, the query string second.** A fragment
(`#token=`) is never sent to any server, so it cannot land in a log. It then leaves with
`location.replace`, so the address carrying the token is not kept in the history for the back button.

**Every failure comes back to `/login?error=`**, which the page shows once and then removes from the
address bar. Declining on 42 gets its own sentence, because "access_denied" tells a person nothing.

**One account, one way to sign in.** An account created with 42 signs in through 42 only, and has no
Matcha password. Signing in with 42 never hands us the 42 password - it is typed on 42's own site -
so someone typing it into our forms is the case to design for:

- the change-password section explains this instead of showing a form that can only fail, as soon
  as `/me` answers `hasPassword: false`;
- the login page shows the server's own sentence and points at the 42 button;
- both reset screens say there is nothing to reset for a 42 account.

**The server names that case with a code.** A refused login for a 42 account comes back as
`{ error, code: "use_42" }`; `client.ts` keeps `code` on the `ApiError`, and the login page shows the
message, highlights the 42 button and moves the focus to it - the password field is useless for
that account. Saying this does not reveal who is registered any more than the app already does:
registration answers "Email or username is already taken", as every sign-up form must. A wrong
password on a normal account still gets nothing but "Invalid credentials".

**The reset page still answers the same way for everyone**, before and after submitting: that choice
predates 42 and stays. No email is ever sent for an account with no password, so both screens carry
the same line for everybody, saying a 42 account will get no link. Shown to all, it tells nobody
anything about the address they typed.

**A refused session now says so.** When the server rejects a stored token - expired, or forged - the
app lands on `/login`. It used to arrive there with no word of explanation. A flag in
`sessionStorage` survives that redirect and the page explains, once; a deliberate Log out never sets
it.

## Bonus: the map

Three of the subject's bonus features are built: signing in with 42, above, and these two. The photo gallery has drag-and-drop upload with crop,
rotate and filters in `PhotoManager` + `PhotoEditor`. The interactive map is a List / Map switch on
`/browse`.

**Why a switch rather than its own page.** The map has to show the same people as the list, filtered
and sorted the same way. A separate page would mean a second copy of the filters, and two copies
drift. The choice lives in the URL as `?view=map` like every other piece of browse state, but it is
deliberately stripped out of the key the fetch depends on: switching view shows the results you
already have a different way, and must not go back to the server for them.

**Why the tiles are vector, and why they need no key.** Every free raster basemap with a calm style
now demands an API key - CARTO stamps "API KEY REQUIRED" across the image and still answers 200.
[OpenFreeMap](https://openfreemap.org/) serves vector tiles with no registration, no key and no
request limit, which is the difference between a map that works on any machine and one that breaks
when a key is missing at the defence. Vector also means crisp labels at every zoom, and a style we
could tint if we wanted to.

**Why MapLibre is driven directly.** A map is an imperative object that owns its own DOM. Wrapping
it in React components means React and MapLibre both trying to own the same nodes. So React owns the
container element and nothing inside it, and markers are rebuilt whole when the results change
rather than diffed - one page of results is cheap to redraw, and a stale pin is worse than a
redrawn one.

**Two traps worth knowing about**, because both fail silently:

- The props coming in must be stable. `viewer` was an object literal built in `BrowsePage` on every
  render, so the effect that creates the map tore it down and rebuilt it on every render, and no
  marker ever survived. The component now depends on the two numbers, not the object.
- MapLibre parses tiles in a Web Worker. Vite's dev pre-bundling rewrote that worker into a file the
  browser could not fetch, so no tile was ever requested and the map stayed blank **with no error in
  the console**. Fixed with `optimizeDeps.exclude: ['maplibre-gl']` in `vite.config.ts`.

**Why a pin can be missing.** Coordinates are rounded to three decimals server-side, about 110 m,
which is the "neighborhood" precision the subject asks for and keeps 500 people's exact addresses
out of a response any signed-in user can read. A candidate without coordinates is counted in a
message instead of being pinned at latitude zero.

**Precise localisation** is a second, separate geolocation request: the profile is filled in with a
coarse reading, while "Locate me precisely" asks with `enableHighAccuracy` and draws the accuracy
radius it gets back. Each refusal reason gets its own message, because "location failed" tells the
user nothing they can act on.

## Things worth being able to defend

**Why sorting sends no `sortBy` for "Best match".** The server computes a composite score
(45% distance, 35% shared tags, 20% fame). Sending an explicit `sortBy` overrides it with a
single-field sort. So "Best match" deliberately sends nothing and lets the server's ranking stand.

**Why the password change is its own `<form>`.** It posts to its own endpoint and asks for the
current password. Nested inside the profile form it would be submitted by the profile's Save button,
so an unrelated edit could change the password - and a password field cannot be edited by accident.

**Why the sort control is not a `<select>`.** A native option list is drawn by the operating system
and takes no CSS at all, which is why it looked nothing like the panel around it. It was replaced by
a listbox that reimplements what the native one gave for free - arrows, Home, End, Enter, Escape,
outside click, focus returned to the trigger. A dropdown that looks right but cannot be operated from
the keyboard is worse than the ugly one.

**Why the profile page never refetches after a like.** Fetching a profile records a visit
server-side and feeds the target's fame rating. Refetching after every action would count phantom
views. Each action returns enough to update state locally instead.

**Why pagination offset is not in the URL.** Filters are in the URL so refresh, back and sharing
work. How far you have scrolled is not part of what you searched for.

**Why coordinates are rounded before the geocoder.** The user consented to *this app* knowing where
they are. That is not consent for OpenStreetMap to know. Three decimals is about 110 m - enough to
name a neighbourhood, which is all the lookup is for.

**Why `localStorage` for the JWT.** The backend returns the token in the login response body rather
than setting a cookie, so an httpOnly cookie is not available. The defence against theft is not
shipping an XSS: React escapes everything it renders and `dangerouslySetInnerHTML` is never used.
