# Backend TODO — owner: Tony

Reviewed against `backend-v2` @ `c0155ec`. Everything below was checked against the running API
after that commit. Items you fixed have been removed.

---

## 1. Distance lost its rounding, which gives back most of what S2 removed

`calculateDistanceKm` used to return `Math.round(R * c * 10) / 10`. It now returns the raw float:

```
$ curl -s /api/browsing/candidates -H "Authorization: Bearer <token>"
"distance":3.534099240861128
```

Coordinates are gone from the payload, which was the point of S2 — but a distance at fifteen
decimals is a precise radius around a known centre. A user can set their own location by hand, so
reading the same target from three chosen positions trilaterates their exact coordinates. That is
the result S2 was meant to prevent.

Rounding to 0.1 km changes nothing on screen — the UI prints `3.5 km` either way — and removes the
attack. `matchScore` can keep using the unrounded value internally; it is only the field that leaves
the server that needs it.

**Fix:** restore the rounding on the value returned in the response.

## 2. No pagination on browsing or search — low priority, but it has to be server-side

The candidate query still has no `LIMIT`/`OFFSET`: every request reads all matching rows with their
tag arrays, computes a distance for each in JS, scores and sorts the whole set, and sends the lot.

Slicing in the browser would shrink the *display* only — the database has already read every row,
the server has already scored everything, and the payload has already crossed the network. Paging
and ranking have to live in the same place, and the ranking is here.

Genuinely low priority: at 500 profiles it is not measurable and the defence will not exercise it.

## Smaller notes

- **Logout is client-side only.** A stolen JWT stays valid for its full lifetime; the frontend can
  only forget it, not revoke it. Standard for stateless tokens, and only fixable server-side with a
  blocklist. Worth knowing rather than necessarily doing.
- **`/uploads` is unauthenticated**, so photo URLs keep working for anyone who has them, including
  after a block. Filenames are `crypto.randomBytes(16)` now, so they are no longer guessable.
- **The test suite still mocks `pool.query` wholesale**, `end-to-end.test.ts` included, so no test
  executes real SQL and no SQL error of any kind is catchable. That is how the report bug survived
  its green tests. Worth knowing when reading the 115 passing tests.

---

## Not on this list, on purpose

**Location handling** is frontend work. The browser already has the GPS fix, and turning coordinates
into a place name needs no server involvement — the backend keeps storing whatever `latitude`,
`longitude` and `locationName` it is given. Nothing needed from you.
