# Backend TODO — owner: Tony

Last reviewed against `backend-v2` @ `5cf5fae`.

**Cleared since the last version** — all verified on that branch and removed from this file:
`/browsing` now parses its NUMERIC columns, `shared/types.ts` no longer types wire fields as `Date`,
receiving a message now creates a notification and pushes it over the socket, the forgot/reset
password validators are wired into the controller, the N+1 loop in `getUserConversations` is gone,
and the unused `isSearch` parameter has been removed.

Three items left.

---

## 1. A failed reset email returns 500, which reveals whether an account exists

[auth.service.ts:131](../backend/src/modules/auth/auth.service.ts) awaits `sendPasswordResetEmail`
without guarding it, so an SMTP failure propagates and the controller answers
`500 { error: "Failed to process request" }`.

That breaks the anti-enumeration design of the endpoint. `requestPasswordReset` returns early with
a `200` when the email is unknown, and only reaches the mail call when the account **does** exist:

| Email submitted | Response |
| --- | --- |
| not registered | `200` |
| registered, mail send fails | `500` |

The response body is already identical in both cases, which is the right instinct — the status code
undoes it. An attacker does not use the UI; they read the status code, and learn whether a given
person has an account on a dating site. Nothing the frontend does can mask that.

**Registration already handles this correctly.** `registerUser` catches the failure, logs
`Failed to send verification email during registration`, and still returns 201. The reset path just
needs the same treatment: catch, log, return the neutral 200 either way.

Scope, honestly: this only leaks while SMTP is misconfigured. With working credentials the send
succeeds and both cases return 200. But a fresh clone is misconfigured by default, since
`.env.example` ships placeholder SMTP credentials — so password reset is broken out of the box for
anyone setting the project up, which is how I found it.

## 2. No pagination on browsing or search — low priority, but it has to be server-side

The candidate query has no `LIMIT`/`OFFSET`. Every request reads all matching rows with their tag
arrays, computes a distance for each in JS, sorts the whole set, and sends the lot.

**Why this cannot be solved on the frontend.** Slicing the array in the browser would show the user
twenty profiles, but by then the database has already read every row, the server has already
computed every distance and sorted everything, and the whole payload has already crossed the
network. The frontend can only make the *display* smaller; only the query can make the *work*
smaller.

It is also locked to the sort. Ordering by distance or common tags requires the full set in hand
first, so paginating client-side would mean fetching everything anyway. Sorting and paging have to
live in the same place, and the sorting is already here.

Priority is genuinely low: at 500 seeded profiles this is not measurable, and the defence will not
exercise it. Worth doing if the candidate query grows filters that widen the result set, or if you
are touching that function anyway.

---

## 3. A request, not a bug: an endpoint listing existing tags

`GET /api/tags` returning the names already in the `tags` table. One query, no
parameters.

**Why I am asking.** The subject requires tags to be *reusable* (IV.2) and makes the number of
shared tags one of the three things matches are ranked on (IV.3). Your implementation already
satisfies the reusable part correctly — there is one shared `tags` table and writing `coffee` reuses
the existing row instead of creating a second one. I verified that: after adding two tags from the
frontend the table was still at ten rows.

What is missing is a way for the reuse to actually happen. With nothing to suggest, the setup form
can only offer a list I hardcoded from the seed, so anything a user invents is invisible to everyone
else forever. And because the ranking compares tag names exactly, one person writing `coding` and
another writing `programming` share zero tags despite liking the same thing — a third of the
matching criteria quietly stops working.

To be clear about what this is: the subject does not ask for this endpoint. It asks for reusable
tags that drive matching, and this is the simplest way to make that true in practice rather than
only on paper. Low priority, small change.

---

## Not on this list, on purpose

**Location handling** is frontend work, not backend. The browser already has the GPS fix, and
turning coordinates into a place name needs no server involvement — the backend keeps storing
whatever `latitude`, `longitude` and `locationName` it is given. Nothing needed from you.
