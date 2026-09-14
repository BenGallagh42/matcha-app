# Backend TODO — owner: Tony

Reviewed against `backend-v2` @ `0143fae`. Everything below was reproduced against the running API
after that commit, and the command is given. Items you fixed have been removed.

---

## S2. HIGH — exact coordinates still ship with every browse and search result

Fixed on `GET /api/profiles/:userId`, still open on the browsing endpoints:

```
$ curl -s /api/browsing/candidates -H "Authorization: Bearer <token>"
{"id":99,"username":"stacy.bechtelar_98",...,
 "latitude":13.7383,"longitude":100.5327,      <-- should not be here
 "distance":5.2,"matchScore":75.43}
```

`distance` and `matchScore` are already in the payload, so nothing on the frontend needs these
coordinates — yet one request still maps where 500 people live. `latitude` and `longitude` are on
the `Candidate` interface in
[browsing.service.ts:33](../backend/src/modules/browsing/browsing.service.ts); they are needed to
compute the distance, just not to send it.

**Fix:** drop both fields from the returned object once the distance is computed, in
`/api/browsing/candidates` and `/api/browsing/search`.

Nothing needed from me — I switched the profile page to the server's `distance` when you added it,
so this change is invisible to the frontend.

## S5. MEDIUM — the Postgres error handler is written but unreachable

```
$ curl -X POST /api/interactions/like/999999 -H "Authorization: Bearer <token>"
{"error":"insert or update on table \"likes\" violates foreign key constraint \"likes_liked_id_fkey\""}
```

[errorHandler.middleware.ts](../backend/src/middleware/errorHandler.middleware.ts) is correct and
mounted: `23503` to a 404, `23505` to a 409, everything else to a logged generic 500. It never runs.
Every controller catches first and formats the message itself:

```js
} catch (err: unknown) {
  res.status(400).json({ error: getErrorMessage(err, 'Failed to like user') });   // err.message
}
```

Express only reaches an error middleware for errors passed to `next(err)`. Because each controller
answers directly, table, column and constraint names leak, and a missing row answers 400 rather than
the 404 the handler would have produced.

**Fix:** `next(err)` in the `catch` blocks — the handler already does the rest. Service-thrown
business errors (`'Chat restricted: ...'`, `'You cannot like yourself'`) are deliberate messages and
should keep their current path; it is the driver errors that need to fall through.

## 3. No pagination on browsing or search — low priority, but it has to be server-side

The candidate query has no `LIMIT`/`OFFSET`: every request reads all matching rows with their tag
arrays, computes a distance for each in JS, scores and sorts the whole set, and sends the lot.

Slicing in the browser would shrink the *display* only — the database has already read every row,
the server has already scored everything, and the payload has already crossed the network. Paging
and ranking have to live in the same place, and the ranking is here.

Genuinely low priority: at 500 profiles it is not measurable and the defence will not exercise it.

## 7. Still two timestamp formats — the mismatch moved rather than closed

The conversation list is fixed: `lm.created_at` with no cast, normalised with `toISOString()`. But
the message routes picked up the cast the list dropped —
[chat.service.ts:35](../backend/src/modules/chat/chat.service.ts) and
[chat.service.ts:67](../backend/src/modules/chat/chat.service.ts) both return
`created_at::text`, and `return result.rows` ships it unchanged.

| Route | Shape |
| --- | --- |
| `GET /api/chat/conversations` | `2026-09-12T12:37:50.523Z` |
| `GET /api/chat/messages/:id` | `2026-09-12 12:37:50.523296` |

A browser reads the bare form as **local** time. On a machine at UTC+7 the same message is stamped
seven hours apart depending on which route it came from. Dropping `::text` from both queries lets
the driver return a `Date` and matches the rest of the API. The frontend normalises the bare form in
the meantime, so nothing is visibly wrong today.

## Smaller notes

- **`parseInt` is lenient with ids.** `/api/profiles/1;DROP TABLE users` still returns profile 1
  with a `200` rather than a `400`. Not exploitable — the value is parameterised — but a malformed
  id silently resolving to a different user is worth rejecting.
- **Logout is client-side only.** A stolen JWT stays valid for its full lifetime; the frontend can
  only forget it, not revoke it. Standard for stateless tokens, and only fixable server-side with a
  blocklist. Worth knowing rather than necessarily doing.
- **`/uploads` is unauthenticated**, so photo URLs keep working for anyone who has them, including
  after a block. Filenames use `Math.random`, which is not cryptographically random.
- **The test suite mocks `pool.query` wholesale**, so no test executes real SQL and no SQL error of
  any kind is catchable. That is how the report bug survived. Worth knowing when reading the 83
  green tests.

---

## Not on this list, on purpose

**Location handling** is frontend work. The browser already has the GPS fix, and turning coordinates
into a place name needs no server involvement — the backend keeps storing whatever `latitude`,
`longitude` and `locationName` it is given. Nothing needed from you.
