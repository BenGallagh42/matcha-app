# Matcha

[![CI](https://github.com/BenGallagh42/matcha-app/actions/workflows/ci.yml/badge.svg)](https://github.com/BenGallagh42/matcha-app/actions/workflows/ci.yml)

A dating web app: users complete a profile, get suggested matches ranked on location, shared
interests and fame rating, and can chat once they have both liked each other. Built by a team of
two: frontend by [BenGallagh42](https://github.com/BenGallagh42), backend and database by
[42Monkey](https://github.com/42Monkey).

Everything is written from scratch - no ORM, no web framework beyond Express, no component library.

<p align="center">
  <img src="docs/screenshots/browse.jpg" alt="Browse page on desktop: suggested profiles with distance, fame rating and shared interests" width="600">
  <img src="docs/screenshots/browse-mobile.jpg" alt="The same Browse page on a phone" width="173">
</p>
<p align="center">
  <img src="docs/screenshots/chat.png" alt="Chat between two matched users, with online status" width="780">
</p>

## Tech stack

| | |
| --- | --- |
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 4, React Router 6 |
| Backend | Node 20, Express 5, TypeScript, raw SQL over `pg` |
| Database | PostgreSQL 16 |
| Realtime | Native WebSocket (`ws`), no Socket.IO |
| Auth | JWT, bcrypt, email verification via Nodemailer, 42 OAuth |
| Map | MapLibre GL over OpenFreeMap vector tiles |
| Tooling | Docker Compose, Vitest |

## Running it

Requires Docker and Docker Compose. Nothing else is installed on the host.

```bash
make            # build, start, load the schema and seed 500 profiles
```

`make` prints the URL to open when it finishes. With the default ports that is
<http://localhost:3000>, and the API sits on `:5000`.

`make` stops if there is no `.env`, rather than inventing one. Copy the template and fill it in:

```bash
cp .env.example .env
```

Change `JWT_SECRET` before any real deployment - the placeholder lets anyone forge a token for any
account. The three `FORTYTWO_*` values are optional: leave them empty and the 42 sign-in button
says so instead of breaking anything.

### On macOS

Ports 5000 and 3000 are taken by AirPlay Receiver and other system services. Set different host
ports in `.env`:

```
BACKEND_PORT=5001
FRONTEND_PORT=3001
```

## Commands

| Command | What it does |
| --- | --- |
| `make` | Build, start, load the schema, seed 500 profiles |
| `make down` | Stop the containers, keep the database and images |
| `make clean` | Stop the containers and drop the database, keep the images |
| `make fclean` | `clean` plus remove the built images and `node_modules` |
| `make re` | Full reset and restart |
| `make db-reset` | Reload the schema and reseed |
| `make db-psql` | Open a psql shell |
| `make status` | Containers, URLs and row counts |
| `make help` | Every command |

The backend test suite runs inside its container:

```bash
docker compose exec backend npx vitest run
```

Seeded accounts all use the password `Password123!`, with emails of the form
`seed_user_<n>@example.com`. Registering with it is refused on purpose: common passwords are
rejected. The seed also creates likes, profile views, matches and a few conversations, so fame
ratings start out consistent with real activity.

## Features

- Registration with email verification, login, password reset, logout from any page
- Profile: gender, sexual orientation, biography, reusable interest tags, up to five photos with a
  chosen profile picture, GPS or manual location
- Everything given at registration stays editable, the password included - changing it asks for the
  current one
- Suggestions ranked on a composite score over distance, shared tags and fame rating
- Advanced search and sorting on age, location, fame rating and tags
- Likes and matches, profile views, block and report
- Realtime chat and notifications over a single WebSocket, with unread badges on every page and a
  server-side send limit so a thread cannot be flooded

## Extras

- Sign in with a 42 account (OAuth), alongside the usual password
- Personal photo gallery with drag-and-drop upload and in-browser editing: crop by the corners,
  rotate, and filters, applied before the file is sent
- Interactive map of suggested profiles, with precise browser geolocation on request. Tiles are
  vector, from OpenFreeMap, which needs no API key

## Constraints

Built to a strict spec: no ORM, no full-stack framework, all SQL written by hand, at least 500 seeded
profiles, and the site must be usable on mobile with no console errors.

## Documentation

- [docs/CHECKLIST.md](docs/CHECKLIST.md) - every manual browser test, grouped by feature

**Backend** - [docs/backend/](docs/backend/)

- [BACKEND.md](docs/backend/BACKEND.md) - architecture and design decisions
- [MatchScore.md](docs/backend/MatchScore.md) - how suggestions are ranked, with
  [FameRating.md](docs/backend/FameRating.md) and
  [HaversineFormula.md](docs/backend/HaversineFormula.md) for the two values it combines

**Frontend** - [docs/frontend/](docs/frontend/)

- [FRONTEND.md](docs/frontend/FRONTEND.md) - architecture, state, routing, realtime
- [ARCHITECTURE.md](docs/frontend/ARCHITECTURE.md) - every folder and file, and what each one is for
- [DESIGN.md](docs/frontend/DESIGN.md) - design system, palette, accessibility

## Contributions

Backend and database: [42Monkey](https://github.com/42Monkey).
Frontend: [BenGallagh42](https://github.com/BenGallagh42).

## License

MIT, see [LICENSE](LICENSE).
