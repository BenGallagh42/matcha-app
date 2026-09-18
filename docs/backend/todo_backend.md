# Backend TODO - owner: Tony

## 1. Refreshing a profile inflates its fame rating and spams its owner

Priority one: anyone can quadruple anyone's fame rating from the address bar.

`logProfileView` inserts a row into `views` and sends a `view` notification on **every** call, with
no check for a recent identical visit. `recalculateUserFameRating` then counts the raw rows. So one
hand on F5 moves a public score.

Measured against the running stack, user A opening user B's profile in a loop:

```
start         0 view rows   fame 13.49    0 notifications
after 5      5 view rows   fame 15.00    5 notifications
after 50    50 view rows   fame 60.00   50 notifications
```

Fifty reloads, and B's public fame goes from 13 to 60. The notifications arrive live, so B's bell
counts fifty of them. A second account pointed at your own profile does the same thing in reverse.

Suggested fix: treat a repeat visit as the same visit for a while. One row per (viewer, viewed) pair
per window - say 30 minutes - either with a partial unique index or a `WHERE NOT EXISTS` guard on a
`viewed_at` newer than the cutoff. Skip the notification and the fame recalculation on the repeat,
not just the insert: the notification is the noisiest half.

Worth doing on the same pass: `views` has no timestamp index, and the subject wants the visit
history ordered.

## 2. Small thing: notifications outlive a block

Not a bug in the block itself. I checked both directions and `logProfileView` refuses correctly, so
a blocked pair generates nothing new - verified in the browser and through the API.

But notifications sent *before* the block stay in the other person's list, and clicking one still
opens the profile of someone who has since blocked them. Defensible either way; flagging it because
it looks like the block failed when you see it in a demo.

## 3. Expose each candidate's coordinates in the browsing responses

Needed for the interactive map bonus. `GET /api/browsing/candidates` and `GET /api/browsing/search`
currently return `distance` but no position, so the frontend can place a pin for nobody.

```
"distance": 0.6,          <- what we get today
"latitude": 13.756,       <- what the map needs
"longitude": 100.502
```

The columns are already selected inside the scoring query, so this is adding two fields to the row
mapping rather than touching the SQL.

**Please round to 3 decimals.** That is about 110 m, the "neighborhood" precision the subject asks
for (IV.2), and it keeps the exact home address of 500 people out of an API response any signed-in
user can read. Same reason the frontend already rounds before calling OpenStreetMap.

Two ways to get it wrong, both worth a quick check on your side:

- A candidate with no coordinates must stay in the list with `null` position, not disappear. The
  frontend skips those pins on purpose and says how many it skipped.
- The values arrive from `pg` as strings for a NUMERIC column, like `fame_rating` does. Sending
  `"13.756"` instead of `13.756` puts the pin at latitude zero.
