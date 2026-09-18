# How matching works

Written from the code, not from intent. Everything below is what
[browsing.service.ts](../../backend/src/modules/browsing/browsing.service.ts) actually does today,
with the gaps against the subject called out at the end.

Two stages: an **eligibility** stage that decides who may appear at all, then a **ranking** stage
that decides in what order.

---

## Stage 0: the viewer must have a usable profile

`getBrowsingCandidates` refuses to run at all until the viewer has a gender, a sexual preference, a
biography, coordinates, and at least one picture marked as their profile picture. Anything less
throws `Profile incomplete`, which the frontend turns into a redirect to profile setup rather than
an error message.

The reason is mechanical rather than editorial: without coordinates there is no distance to compute,
and without an orientation there is no way to decide who this person should see.

## Stage 1: eligibility

A candidate has to survive every one of these to appear.

### 1.1 Not the viewer, and locatable

`u.id != $1`, plus `latitude IS NOT NULL AND longitude IS NOT NULL`. Someone with no location cannot
be ranked by proximity, so they are left out entirely.

### 1.2 Not blocked, in either direction

```sql
u.id NOT IN (
  SELECT blocked_id FROM blocks WHERE blocker_id = $1
  UNION
  SELECT blocker_id FROM blocks WHERE blocked_id = $1
)
```

Blocking is symmetric here: blocking someone also removes you from their suggestions, not just them
from yours.

### 1.3 Two-way orientation matching

This is the part worth understanding, because the subject is specific about it: *"a heterosexual
woman should only see male profiles"*, and *"if a user has not specified their orientation, they
should be considered bisexual by default"*.

Two clauses, both of which must hold:

| Clause | In words |
| --- | --- |
| `CASE WHEN $2 = 'male' THEN p.gender = 'male' WHEN $2 = 'female' THEN p.gender = 'female' ELSE TRUE END` | **The candidate is the gender I am looking for.** |
| `CASE WHEN COALESCE(p.sexual_preference,'bisexual') = 'male' THEN $3 = 'male' … ELSE TRUE END` | **I am the gender the candidate is looking for.** |

`$2` is the viewer's preference, `$3` is the viewer's gender.

Checking both directions is what stops one-sided suggestions - a straight man is not shown to a
straight man just because the second one happens to be interested in men.

`COALESCE(..., 'bisexual')` is where the "unspecified means bisexual" rule lives, and `ELSE TRUE`
is where "bisexual means everyone" lives.

**Consequence worth knowing:** a viewer whose gender is neither `male` nor `female` passes `'other'`
as `$3`. The second clause then excludes every candidate who is looking specifically for men or for
women, leaving only candidates whose preference is bisexual. That falls out of the logic rather than
being a decision anyone made.

### 1.4 Optional filters the user asked for

Applied in SQL, and only when the user actually set them:

- `minAge` / `maxAge` → `EXTRACT(YEAR FROM AGE(NOW(), p.birthdate))` between the two.
  A candidate with no birthdate has a `NULL` age, and `NULL >= 25` is `NULL`, so **they drop out of
  any age-filtered result**. That is the correct behaviour: we cannot claim someone is in range when
  we do not know their age.
- `minFame` / `maxFame` → against `p.fame_rating`.
- `tags` → `EXISTS` against `profile_tags`, matching **any** of the requested tags, not all of them.

### 1.5 Distance cut-off

Distance is not computed in SQL. Rows come back first, the distance is calculated per row in
JavaScript, and then anything beyond `maxDistance` is dropped. The default ceiling is **1000 km**
when the user sets nothing.

---

## Stage 2: ranking

Every candidate carries four comparable numbers:

| Field | Where it comes from |
| --- | --- |
| `distance` | Haversine, in JS, see below |
| `common_tags_count` | SQL subquery joining the viewer's `profile_tags` to the candidate's |
| `fame_rating` | Stored on the profile, recomputed on every interaction |
| `age` | `EXTRACT(YEAR FROM AGE(NOW(), birthdate))`, `null` when unset |

The list is then sorted by **one** of them, chosen by the user, ascending or descending:

```js
const sortBy = filters.sortBy || 'distance';
const order  = filters.order === 'desc' ? -1 : 1;
```

The default is distance ascending - closest first.

### Shared tag count

```sql
SELECT COUNT(*)::int
FROM profile_tags pt1
JOIN profile_tags pt2 ON pt1.tag_id = pt2.tag_id
WHERE pt1.user_id = $1 AND pt2.user_id = u.id
```

It joins on `tag_id`, not on the tag text, which is why tags being a single shared table matters.
Two people who both picked `coffee` reference the same row and count as one match. Two people who
typed `coding` and `programming` reference different rows and count as zero, however similar the
words look.

The frontend marks shared tags rather than only counting them, and offers existing tags as
suggestions, precisely to push people onto the same rows.

### Fame rating

Defined in [fameRating.util.ts](../../backend/src/utils/fameRating.util.ts):

```
fame = 10 + (likes received × 5) + (profile views × 1) + (mutual matches × 10)
clamped to 0-100
```

Everyone starts at 10. It is recalculated on the target whenever someone likes them, unlikes them,
or views their profile. The subject leaves the definition open - *"you are responsible for defining
what fame rating means, as long as your criteria are consistent"* - so this weighting is our choice:
a mutual match is worth ten views, because it is a far stronger signal that someone is worth seeing.

### Distance

[distance.util.ts](../../backend/src/utils/distance.util.ts) implements the Haversine formula, which
gives great-circle distance between two points on a sphere, with an Earth radius of 6371 km. The
result is rounded to one decimal place in kilometres.

It is straight-line distance, not travel distance - "3 km away" means 3 km as the crow flies.

---

## Where each piece lives

| Piece | File |
| --- | --- |
| Eligibility, filters, ranking | `backend/src/modules/browsing/browsing.service.ts` |
| Fame formula | `backend/src/utils/fameRating.util.ts` |
| Distance formula | `backend/src/utils/distance.util.ts` |
| Suggestion endpoint | `GET /api/browsing/candidates` |
| Search endpoint | `GET /api/browsing/search` |
| Controls, URL state, display | `frontend/src/pages/BrowsePage.tsx`, `frontend/src/components/BrowseFilters.tsx` |

---

## Known gaps against the subject

Recorded honestly so nobody is surprised at the defence.

### The default list ranks on one criterion, not several

The subject says matches must be *"intelligently determined"* based on proximity, shared tags and
fame rating, with a footnote adding *"take multiple criteria into account"*. It then **separately**
requires the list to be sortable and filterable by those fields.

Today only the second half exists. The list is sorted by whichever single field the user picks, and
the default is distance alone. There is no combined relevance score weighing the three together, so
a very close profile with nothing in common outranks a slightly further one sharing every interest.

A weighted score - normalise each of the three, combine them, sort by the result, and keep the
manual sorts as overrides - would close this. Tracked in [todo_backend.md](todo_backend.md).

### "Priority to users in the same geographical area" is only implicit

The subject asks for it explicitly. Sorting by distance ascending gives it as a side effect when the
default sort is in use, but choosing any other sort drops it entirely. There is no notion of an
"area" - only a continuous distance.

### Search and suggestions are now the same function

`searchBrowsingCandidates` currently just calls `getBrowsingCandidates` with the same arguments, so
`/api/browsing/search` and `/api/browsing/candidates` behave identically. That is defensible - an
advanced search is a filtered suggestion list - but it is worth knowing that the two endpoints are
not doing different things.

### People you have already liked still appear

Nothing excludes them. Whether that is right is a product decision rather than a bug: seeing someone
you liked is arguably useful, and the profile itself shows the relationship state.
