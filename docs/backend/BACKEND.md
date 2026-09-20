# Backend

This is the backend, doing backend stuff.

## Architecture

```text
src/
├── config/              → Database connection & environment configuration
├── db/                  → SQL schema and seeding scripts
├── middleware/          → Auth, error handling, file upload
├── modules/             → Feature-based modules (main business logic)
│   ├── auth/
│   ├── profiles/
│   ├── browsing/
│   ├── chat/
│   ├── interactions/
│   └── notifications/
├── routes/              → Additional shared routes (ex: tags)
├── utils/               → Pure utility functions (distance, fame rating, password, etc.)
├── validators/          → Input validation
├── app.ts               → Express app setup
└── server.ts            → Server entry point + WebSocket initialization
```

### Key Design Decisions

- **Feature modules**: One folder per domain (`controller` + `service` + `routes`)
- **Separation of concerns**: Controllers handle HTTP, services contain business logic, utils stay pure and reusable
- **No ORM allowed**: Raw SQL with parameterized queries via `node-postgres`
- **Real-time**: Native WebSockets integrated for chat and notifications
- **Security-first**: Centralized authentication middleware and magic-byte file validation

## Backend Tech Stack

| Component | Technology | Description |
| :--- | :--- | :--- |
| **Runtime** | Node.js | JavaScript execution environment |
| **Language** | TypeScript | Typed superset of JavaScript ensuring type safety |
| **Framework** | Express.js | Lightweight micro-framework for routing and middleware |
| **Database** | PostgreSQL | Relational database using raw queries via `node-postgres` (no ORMs) |
| **Real-Time** | ws (Native WebSockets) | Bi-directional communication for live chat and events |
| **Email** | Nodemailer | Transactional email dispatch via SMTP |

## Database

```mermaid
erDiagram
    users {
        int id PK
        varchar email UK
        varchar pending_email
        varchar username UK
        varchar first_name
        varchar last_name
        varchar password_hash
        boolean is_verified
        timestamp created_at
    }

    profiles {
        int user_id PK, FK
        varchar gender
        varchar sexual_preference
        text biography
        date birthdate
        numeric fame_rating
        numeric latitude
        numeric longitude
        varchar location_name
        boolean is_custom_location
        boolean is_online
        timestamp last_seen
    }

    tags {
        int id PK
        varchar name UK
    }

    profile_tags {
        int user_id PK, FK
        int tag_id PK, FK
    }

    pictures {
        int id PK
        int user_id FK
        varchar url
        boolean is_profile_picture
        timestamp created_at
    }

    likes {
        int liker_id PK, FK
        int liked_id PK, FK
        timestamp created_at
    }

    views {
        int id PK
        int viewer_id FK
        int viewed_id FK
        timestamp created_at
    }

    blocks {
        int blocker_id PK, FK
        int blocked_id PK, FK
        timestamp created_at
    }

    reports {
        int id PK
        int reporter_id FK
        int reported_id FK
        text reason
        timestamp created_at
    }

    messages {
        int id PK
        int sender_id FK
        int receiver_id FK
        text content
        boolean is_read
        timestamp created_at
    }

    notifications {
        int id PK
        int user_id FK
        int sender_id FK
        varchar type
        text message
        boolean is_read
        timestamp created_at
    }

    users ||--o{ profiles : "has"
    users ||--o{ profile_tags : "tags"
    tags ||--o{ profile_tags : "used in"
    users ||--o{ pictures : "uploads"
    users ||--o{ likes : "likes / liked by"
    users ||--o{ views : "views / viewed by"
    users ||--o{ blocks : "blocks / blocked by"
    users ||--o{ reports : "reports / reported by"
    users ||--o{ messages : "sends / receives"
    users ||--o{ notifications : "receives"
```
- Built entirely on PostgreSQL using raw SQL queries and parameterized statements via `node-postgres` (No ORM allowed)
- `ON DELETE CASCADE` used when an account is deleted, everything related to it gets deleted, preventing orphaned data.
- `SERIAL` generates sequentials, auto-incrementing interger primary keys.
- `NUMERIC(precision, scale)` is an exact precision data type for high-precision values/metrics, such as GPS coordinates.
- `LATERAL` acts like a SQL `for` loop, allowing subqueries to reference previous tables to fetch latest message and unread count for each chat thread.
- `COALESCE` checks a list of values, returns the first non-null value from left to right, providing fallback defaults for optional fields.
- `CREATE INDEX` is an index to go straight to specific data instantly instead of scanning entire tables, optimizing hot path queries.

## Seeding

- [seed.ts](../../backend/src/db/seed.ts)
- `@faker-js/faker` generates dataset instantly for development and evaluation.
- 500 fully randomized user accounts and profiles centered around Bangkok coordinates (`13.70` to `13.80` latitude, `100.48` to `100.60` longitude).
- *Tags*: 10 default common interest tags randomly assigned (2 to 4 tags per profile).
- *Media*: 1 to 5 profile pictures per user via `picsum.photos` with designated profile pictures.
- *Interactions*: 300 randomized profile views, 80 single-sided likes, reciprocal matches (with a 40% match probability), active chat message threads, user blocks, and moderation reports.
- Executes inside a secure SQL transaction (`BEGIN`, `COMMIT`, `ROLLBACK`), allowing a complete database wipe and re-seed in under a second when paired with your custom `Makefile`.

## Security

### Passwords

- [password.util.ts](../../backend/src/utils/password.util.ts)
- [forbiddenPasswords.ts](../../backend/src/utils/forbiddenPasswords.ts)
- [auth.test.ts](../../backend/test/unit/auth.test.ts)
- `bcrypt` hashes all user passwords before they reach the database.
- `SALT_ROUNDS`: controls how many times the hashing algorithm repeats its work.
    - Makes cracking a password slower and harder.
    - `Salt` is a random string of extra data added to the password, ensuring two users with the same password end up with different hash outputs.
- Login attempts compare the incoming plaintext password against the stored hash using `bcrypt.compare()`.
- Passwords must be at least 8 characters long and cannot exceed 100 characters to prevent denial-of-service via excessively long inputs.
- Every password must include at least one uppercase letter, one lowercase letter, one number, and one special character.
- Uses a strict blocklist of 1,000 common passwords ([source](https://github.com/DavidWittman/wpxmlrpcbrute/blob/master/wordlists/1000-most-common-passwords.txt)).
- Input passwords are converted to lowercase before checking the blocklist to prevent simple capitalization bypasses (ex: `Password123`).

<details>
<summary>Password Diagram</summary>

```mermaid
flowchart TD
    A[User Submits Password] --> B{Check length 8-100}
    B -->|Failed| C[Reject: Missing Uppercase / Number / Special]
    B -->|Passed| D{Check against 1,000 Common Blocklist}
    D -->|Found in Blocklist| E[Reject: Password is too common]
    D -->|Safe / Not Found| F[Generate Salt & Hash via bcrypt]
    F --> G[Store secure password_hash in PostgreSQL]
```
</details>

### SQL Injection

- [db.ts](../../backend/src/config/db.ts)
- [auth.service.ts](../../backend/src/modules/auth/auth.service.ts)
- `node-postgres`: every database query uses parameterized queries (`$1`, `$2`, etc.), ensuring all inputs are treated strictly as plain text rather than executable SQL commands.
- Trying payloads like `blabla OR 1='1` in forms is treated as a literal search string, stopping SQL injection.
- No raw query string concatenation is used anywhere in the codebase.
- Uses SQL transactions (`BEGIN`, `COMMIT`, `ROLLBACK`) in `auth.service.ts` so user creation and profile setup happen atomically without leaving orphaned data.
- Unit tests for this are unnecessary as parameterization is built into `node-postgres`. Evaluators can have fun testing it.

```bash
# inside input fields
admin' --

' OR '1'='1

' UNION SELECT null, null, null --

'; DROP TABLE profiles; --

'; SELECT pg_sleep(5); --
```

### XSS & Input

- [app.ts](../../backend/src/app.ts)
- [auth.validators.ts](../../backend/src/validators/auth.validators.ts)
- [auth.test.ts](../../backend/test/unit/auth.test.ts)
- `Helmet` via `app.use(helmet())` automatically configures secure HTTP headers (`X-Content-Type-Options: nosniff`) to shield the app.
  - `nosniff` tells the browser to strictly follow the file type `Content-Type` declared by the server. No MIME-sniffing (guessing).
- *XSS (Cross-Site Scripting):*
  - is a vulnerability where attackers inject malicious client-side scripts into web pages viewed by other users.
- `sanitizeString()` checks data types and trims trailing/leading whitespaces without HTML escaping.
- *Regex validation*
  - with `/^[a-zA-Z0-9_]{3,30}$/` enforced on usernames, along with email formats and name lengths.

```bash
# inside input fields
<script>alert('XSS-Test')</script>

<img src="does-not-exist.jpg" onerror="alert('XSS-Test')">

<svg onload="alert('XSS-Test')">
```

### Files

- [upload.middleware.ts](../../backend/src/middleware/upload.middleware.ts)
- [fileSignature.util.ts](../../backend/src/utils/fileSignature.util.ts)
- [system.test.ts](../../backend/test/unit/system.test.ts)
- `Multer` safely parses incoming `multipart/form-data` streams, restricting file types to `image/jpeg`, `image/png`, and `image/webp` via header checks, while enforcing a strict 5 MB size limit.
- *Magic Byte verification*
  - prevents malicious files disguised as images (ex: a script renamed to `.png`)
  - `fileSignature.util.ts` reads the raw binary buffer to verify true magic bytes.
  - Invalid files are immediately unlinked (deleted from disk).
- *Filename hashing:*
  - filenames are randomized using `crypto.randomBytes(16)` to generate a secure 32-character hex hash
  - completely neutralizing path traversal, collisions, and overwrites.

### CSRF Protection

- [auth.controller.ts](../../backend/src/modules/auth/auth.controller.ts)
- [auth.test.ts](../../backend/test/unit/auth.test.ts)
- `Cross-Site Request Forgery` is when a malicious website tricks a user's web browser into performing an unwanted action on a trusted site where the user is currently logged in.
- During `GET /api/auth/42`, the server generates a high-entropy 16-byte cryptographic state using `crypto.randomBytes(16)`.
- The state is stored in a short-lived, secure, HTTP-only cookie (`oauth_state`, 10-minute expiry, `sameSite: 'lax'`).
- Upon callback, `handle42Callback` validates that the query parameter `state` matches the cookie state before proceeding.
- *URL Fragment Token Transmission*: successful authentication tokens are appended to the frontend URL via a fragment (`#token=`) instead of a query parameter (`?token=`).
- Because URL fragments are handled entirely on the client side and are never transmitted to the server or recorded in browser history/access logs, sensitive JWT sessions remain protected from leaks.
- Clicking "Deny" on the 42 auth page or trying to log in when OAuth environment variables are unconfigured triggers an immediate redirect back to the frontend login page with a clean error message.

## Account

### Authentification
- [auth.service.ts](../../backend/src/modules/auth/auth.service.ts)
- [mailer.ts](../../backend/src/utils/mailer.ts)
- [auth.test.ts](../../backend/test/unit/auth.test.ts)
- `nodemailer` handles HTML (verification, password resets) emails via  SMTP.
- `jsonwebtoken` issues 24h session tokens containing `userId` and `username`.
- Generates a secure 32-byte token with `crypto.randomBytes` for email validation and 1h password resets.
- Validates credentials using `bcrypt.compare()` and blocks access if `is_verified` is false.

### 42OAuth

<details>
<summary>42 OAuth Sequence Diagram</summary>

```mermaid
sequenceDiagram
    autonumber
    participant User
    participant Frontend
    participant Backend
    participant Intra as 42 Intra API

    User->>Frontend: Clicks "Sign in with 42"
    Frontend->>Backend: GET /api/auth/42
    Note over Backend: Validates configuration,<br/>generates secure CSRF state cookie
    Backend-->>Frontend: Redirects to 42 Authorize URL (+ state)
    Frontend-->>User: Redirects browser to 42 login page

    User->>Intra: Authenticates & grants access
    Intra-->>Frontend: Redirects to callback (?code=&state=)

    Frontend->>Backend: GET /api/auth/42/callback
    Note over Backend: Verifies state cookie (CSRF check),<br/>handles ?error= if denied

    Backend->>Intra: POST /oauth/token (Exchange code)
    Intra-->>Backend: Returns access_token

    Backend->>Intra: GET /v2/me (Fetch user profile)
    Intra-->>Backend: Returns 42 user metadata

    Note over Backend: Matches by fortytwo_id,<br/>resolves unique username, creates user (password_hash = NULL)

    Backend-->>Frontend: Redirects to /auth/success#token=JWT
    Note over Frontend: Reads token from URL fragment<br/>(hidden from server logs & browser history)
    Frontend-->>User: Session established & logged in
```
</details>

### Management
- [auth.service.ts](../../backend/src/modules/auth/auth.service.ts)
- *Registration* uses SQL transaction (`BEGIN`, `COMMIT`, `ROLLBACK`) for user creation and profile init, without leaving orphaned data.
- Handles database queries for user lookups, token validation updates and credentials changes in a safe way.

### Profile
- [profiles.service.ts](../../backend/src/modules/profiles/profiles.service.ts)
- [profiles.controller.ts](../../backend/src/modules/profiles/profiles.controller.ts)
- [profiles.test.ts](../../backend/test/unit/profiles.test.ts)
- Sensitive fields like `email` and precise coordinates (`latitude`/`longitude`) are restricted and exposed ***only*** to the profile owner (`viewerId === userId`).
- Profile updates enforcing birthdates calculate age dynamically and reject changes if the user is under 18 years old.
- If a user updates their email, `is_verified` automatically resets to `false` and a fresh verification token is dispatched.
- Automatically cleans, lowercases, deduplicates, and links profile tags through relational join tables (`profile_tags`).

## User Engagement

### Browsing

- [browsing.service.ts](../../backend/src/modules/browsing/browsing.service.ts)
- [browsing.controller.ts](../../backend/src/modules/browsing/browsing.controller.ts)
- [browsing.test.ts](../../backend/test/unit/browsing.test.ts)
- *Discovery*:
  - uses `isProfileComplete()` to enforce that users have a complete profile (bio, gender, orientation, location, and at least one profile picture) before accessing the feed.
- *Filtering*:
  - handled by `getBrowsingCandidates()` and `searchBrowsingCandidates()`
  - filters two-way gender and sexual preference (treating unspecified preferences as bisexual by default)
  - applies blocklist and self-exclusion checks
  - processes query parameters for age ranges, fame bounds, maximum distance, and shared tags.
- *Scoring*:
  - uses `calculateMatchScore()` to rank candidates by match score descending.
- *Sorting*:
  - supports custom sorting parameters (`age`, `distance`, `fame`, `commonTags`) with configurable ascending or descending order.

### Chat

- [chat.service.ts](../../backend/src/modules/chat/chat.service.ts)
- [chat.gateway.ts](../../backend/src/modules/chat/chat.gateway.ts)
- [chat.controller.ts](../../backend/src/modules/chat/chat.controller.ts)
- *Real-Time*:
  - uses native WebSockets via `ws` mounted on the main HTTP server at `/ws`
  - authenticates incoming connections using query-string JWT tokens checked with `jwt.verify()`
- *Security*:
  - checks `checkMutualMatch()` before letting users send messages or view chat history
  - stops unliked or blocked users from chatting
- *Persistence*:
  - saves all messages in the PostgreSQL database
  - auto-marks unread messages as read when you fetch chat history
  - broadcasts user online/offline status (`is_online`, `last_seen`)
- *Conversations*:
  - fetches a summary of all active chats for a user using `getUserConversations()` including last message, unread count, and match details
  - checks mutual matches and active blocks
  - uses PostgreSQL `LATERAL` queries to pull just the latest message and unread count for each person efficiently
  - puts chats with the newest messages right at the top, then sorts alphabetically by username

### Notifications

- [notifications.service.ts](../../backend/src/modules/notifications/notifications.service.ts)
- [notifications.routes.ts](../../backend/src/modules/notifications/notifications.routes.ts)
- *Delivery*:
  - sends real-time alerts (profile views, likes, matches, messages) instantly over active `ws` connections using `sendNotification()`
- *Persistence*:
  - saves notification history in PostgreSQL using `createNotification()`
  - keeps track of read and unread statuses for each user

### Interactions

- [interactions.service.ts](../../backend/src/modules/interactions/interactions.service.ts)
- [interactions.controller.ts](../../backend/src/modules/interactions/interactions.controller.ts)
- *Likes & Unlikes*:
  - handles liking and unliking users using `likeUser()` and `unlikeUser()`
  - automatically checks if the other person already liked you to trigger a mutual match and dispatch a notification
- *Blocks & Unblocks*:
  - lets users block or unblock others using `blockUser()` and `unblockUser()`
  - instantly cuts off visibility, chat access, and browsing results between blocked accounts
- *Match Status*:
  - verifies if two users are mutually matched using `checkMutualMatch()`

## Algorithms

- [Harvesine](./HaversineFormula.md) calculates the distance between two users.
- [FameRating](./FameRating.md) is a dynamic popularity rating based on user interactions.
- [MatchScore](./MatchScore.md) is our Weighted Sum Model

## Testing

```shell
# run all
npm test

# run single file
npm test -- browsing.test.ts

# run in watch mode (active development)
npx vitest
```

Here is the updated testing table incorporating all 10 test files and the current total of 156 passing tests:

| File | Domain | Total (156) |
| --- | --- | --- |
| [auth.test.ts](../../backend/test/unit/auth.test.ts) | Authentication & Passwords | 18 |
| [browsing.test.ts](../../backend/test/unit/browsing.test.ts) | Discovery & Pagination | 16 |
| [errorHandler.test.ts](../../backend/test/unit/errorHandler.test.ts) | Centralized Error Handling | 28 |
| [profiles.test.ts](../../backend/test/unit/profiles.test.ts) | Profile Security & Privacy | 14 |
| [interactions.test.ts](../../backend/test/unit/interactions.test.ts) | Likes, Blocks & Moderation | 12 |
| [system.test.ts](../../backend/test/unit/system.test.ts) | WebSockets, Chat & Security | 28 |
| [algorithms.test.ts](../../backend/test/unit/algorithms.test.ts) | Pure Core Math | 20 |
| [end-to-end.test.ts](../../backend/test/unit/end-to-end.test.ts) | System Integration Flows | 6 |
| [parseParamId.test.ts](../../backend/test/unit/parseParamId.test.ts) | Parameter Strictness | 7 |
| [todo.test.ts](../../backend/test/unit/todo.test.ts) | Last changes | 7 |
