# Backend TODO — owner: Tony

## 1. BLOCKER — every email link is broken

`env.ts` comments out two variables that `mailer.ts` still reads:

```ts
// env.ts
// SMTP_FROM: required('SMTP_FROM'),      line 38
// CLIENT_URL: required('CLIENT_URL'),    line 43
```

```ts
// mailer.ts — in both sendVerificationEmail and sendPasswordResetEmail
const verificationUrl = `${env.CLIENT_URL}/verify-email?token=${token}`;
from: `"Matcha Dating" <${env.SMTP_FROM}>`,
```

Printed from inside the running container:

```
CLIENT_URL  : undefined
SMTP_FROM   : undefined
lien genere : undefined/verify-email?token=abc123
```

So **email verification and password reset both send a dead link**, and the From header reads
`<undefined>`. Both are on the evaluation sheet and both will be tested.

It runs because `tsx` strips types without checking them — `npx tsc --noEmit` reports these as four
`TS2339` errors, so the backend does not typecheck any more. Nothing in the pipeline runs it, which
is why it stayed invisible; wiring `tsc --noEmit` into `make test` would have caught it instantly.

**Fix:** point `mailer.ts` at `env.FRONTEND_URL`, the name you standardised on, and either restore
`SMTP_FROM` (adding it to `.env.example`, where it is missing) or fall back to `env.SMTP_USER`.

## 2. Two of the new checks answer 500 instead of their own message

The logic is right and the wording is right — they just never reach the client. Both throw a plain
`Error` from the service, and `errorHandler` only maps Postgres codes and multer, so both fall
through to the generic 500:

```
GET /api/profiles/7   as a blocked user   -> 500  {"error":"Internal server error"}
PUT /api/profiles/me  with a 100k bio     -> 500  {"error":"Internal server error"}

# what the log says one line later
Error: Profile unavailable
Error: Biography must not exceed 500 characters.
```

The biography case is capped at 500 by the frontend so it needs curl, but **the blocked-profile case
is reachable from a browser**, and the sheet counts any 5xx as a crash.

**Fix:** give deliberate business errors a status — `err.status = 403` / `400`, or a small
`AppError` class — and have `errorHandler` use it before falling back to 500. The messages are
already written; they just need a status to travel with.

## 3. `@matcha/shared` was removed from backend/package.json but is still imported

[chat.service.ts:3](../../backend/src/modules/chat/chat.service.ts) still has
`import { ConversationSummary } from '@matcha/shared'`. It is a type-only import, so the compiler
erases it and nothing breaks at runtime — but the dependency is gone from the manifest and the npm
workspace link is the only reason resolution still works. Either restore the dependency or move the
type into `backend/src`.
