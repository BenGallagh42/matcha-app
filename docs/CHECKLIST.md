# Manual test checklist

Everything to click through in a browser before and during the defence, grouped by feature. Each
line says what to do and what should happen.

---

## Setup

Two accounts are needed for anything involving two people. **Use two different browsers** (or one
normal window and one private window) - two tabs of the same browser share `localStorage`, so the
second login replaces the first.

```
make fclean && make          # from a clean state; prints the URL when it finishes
```

- [ ] `make` ends with the banner and a clickable URL on the port from `.env`
- [ ] `make status` reports **500 profiles** and **0 online**

Seeded accounts: `seed_user_<n>@example.com`, password `Password123!`, all verified.

**Keep the browser console open for the whole defence.** One error, warning or 5xx counts as a
crash.

---

## 1. Security

- [ ] Log in with password `blabla' OR 1='1` → refused, no crash
- [ ] Log in with username `' OR 1=1 --` → refused
- [ ] `make db-psql` then `SELECT password_hash FROM users LIMIT 1;` → starts `$2b$10$`, 60 chars
- [ ] Register with password `password` → rejected as too common
- [ ] Put `<script>alert(1)</script>` in your biography, save, view your profile → shown as plain
      text, no alert
- [ ] Try uploading a `.txt` renamed to `.png` → rejected

## 2. Registration and email verification

- [ ] Register asks for email, username, first name, last name, password
- [ ] A weak password is refused, and the checklist shows which rules are unmet
- [ ] A duplicate email or username is refused with a message naming the field
- [ ] After registering, **log in before clicking the link** → refused with
      "Please verify your email address before logging in"
- [ ] Open the link from the email → "Email confirmed"
- [ ] Open the **same link again** → explains the link works once; the account is still usable
- [ ] Log in → succeeds, lands on profile setup

## 3. Login, logout, password reset

- [ ] Log in with the **username** → works
- [ ] Log in with the **email** → works
- [ ] Wrong password → refused, existing session elsewhere is unaffected
- [ ] Log out is one click, from **every** page (header on desktop, tab bar on mobile)
- [ ] After logout, going back to `/browse` redirects to login
- [ ] Put garbage in `localStorage['matcha.token']` and reload: the login page says the session ended
- [ ] Log out normally: the login page shows no such message
- [ ] "Forgot your password" → same confirmation message whether or not the address exists
- [ ] Open the reset link, set a new password → works; the **old** password no longer does

Changing the password from `/profile/setup`:

- [ ] A wrong current password is refused **and you stay signed in** - the page does not bounce you
      to login
- [ ] A new password that breaks the policy is refused with the reason, before any request is sent
- [ ] The two new-password fields must match
- [ ] Reusing the current password as the new one is refused
- [ ] A correct change confirms, and the **new** password is the one that signs you back in
- [ ] Your session in the other browser is still open - changing a password is not a logout

## 4. Extended profile

- [ ] Gender, sexual orientation, biography, tags, birthdate all save
- [ ] First name, last name and email can be changed at any time
- [ ] The checklist at the top shows exactly what is still missing
- [ ] Browsing is blocked until the profile is complete, and the redirect explains why
- [ ] Leaving a required field empty focuses the **first** one in visual order
- [ ] A biography over 500 characters is refused
- [ ] A birthdate under 18 is refused
- [ ] Tags: typing offers suggestions from tags **other people already use**
- [ ] The same tag cannot be added twice

## 5. Photos

- [ ] Upload up to **5** photos; the sixth is refused
- [ ] Set any photo as the profile picture; the badge moves
- [ ] Delete a photo
- [ ] Deleting the **last** photo asks for confirmation first and explains the consequence
- [ ] A file over 5 MB is refused with a specific message
- [ ] A non-image file is refused

## 6. Location

- [ ] "Use my location" triggers the browser's own permission prompt
- [ ] Accepting fills in the place name
- [ ] **Refusing** shows a specific message and offers manual entry
- [ ] Searching a city works; picking one saves it
- [ ] With no network the built-in city list still works
- [ ] The location can be changed later and the change sticks after a reload

## 7. Suggestions (browse)

- [ ] `/browse` shows profiles on first load
- [ ] Every suggestion matches your orientation (a straight woman sees only men, and so on)
- [ ] Someone with an unset orientation is treated as bisexual
- [ ] You never see yourself
- [ ] "Best match" is the default and is **not** a single-field sort - be ready to explain the
      45% distance / 35% tags / 20% fame score
- [ ] The counter shows the **total**, not the page size
- [ ] "Show more" appends the next 20, with no duplicates
- [ ] Filters by age, fame and distance all narrow the list
- [ ] Clearing filters restores the full list
- [ ] Refreshing the page keeps the filters (they live in the URL)
- [ ] The browser's back button returns to the previous filter set
- [ ] The tag filter offers tags **other people use**, searchable, not the whole table at once
- [ ] The sort control opens with Enter, moves with the arrows, picks with Enter, closes with
      Escape, and focus comes back to the button - it is not a native `<select>`

## 8. Search

- [ ] `/search` starts empty until a criterion is set
- [ ] Age range, fame range, location and tags each work
- [ ] Combining several narrows further
- [ ] Results can be sorted by age, location, fame and tags
- [ ] The sort label matches the result (ascending says so)

## 9. Another user's profile

- [ ] Shows gender, orientation, biography, tags, fame, photos, age, distance
- [ ] **Never** shows their email address
- [ ] Shows "Online now" or the date and time of their last connection
- [ ] Opening the profile records a visit - check it appears in **their** Visitors tab
- [ ] Opening the same profile again within 30 minutes records one visit, not two, and sends one
      notification
- [ ] A bad URL like `/users/999999999` shows "not valid", no crash, no 5xx

## 10. Likes, matches, unlike

With two browsers, A and B.

- [ ] Without a profile picture, the Like button is disabled **and says why**
- [ ] A likes B → B gets a **like** notification within 10 seconds, without reloading
- [ ] B's profile of A shows that A liked them
- [ ] B likes A back → both get a **match** notification, the button reads "Like back" beforehand
- [ ] Once matched, a "Message" action appears for both
- [ ] A reloads the page → the like is still shown (it survives a refresh)
- [ ] A removes the like → B gets an **unlike** notification
- [ ] The conversation disappears for **both**, and the old messages are unreachable for both
- [ ] A no longer appears in B's Likes tab

## 11. Block and report

- [ ] A blocks B → confirmation first, saying what cannot be undone
- [ ] B disappears from A's suggestions **and** from A's search results
- [ ] The conversation disappears for both
- [ ] B can no longer like A - the action is refused with a clear message
- [ ] B's visit to A's profile records nothing and raises no notification
- [ ] A returns to B's profile → sees "You blocked …", with **Unblock** instead of Block, and no
      Like action
- [ ] A unblocks → Like and Block come back, B reappears in suggestions
- [ ] Report a profile as a fake account → confirmation, then acknowledgement
- [ ] `make db-psql` then `SELECT count(*) FROM reports;` → the row is there

## 12. Chat

Two browsers, both accounts matched.

- [ ] Both see the conversation in `/chat`
- [ ] B keeps the thread open; A sends a message → **it appears on B's screen without a reload**
- [ ] B replies → appears on A's screen
- [ ] The unread badge is visible from **any** page, not only from chat
- [ ] Opening the thread clears the badge
- [ ] A message received while the thread is **already open** does not leave a phantom unread
- [ ] Reloading keeps the whole history
- [ ] The conversation list is ordered most recent first
- [ ] An empty message cannot be sent
- [ ] Opening `/chat/<someone you are not matched with>` shows the empty state, not an error
- [ ] Send eleven messages as fast as you can → the eleventh is refused with a message saying how
      long to wait, no message is left stuck on "Sending…", and the composer re-enables by itself
- [ ] Paste 300 characters with no spaces → it wraps inside the bubble; the page does not scroll
      sideways

## 13. Notifications

All five, each within 10 seconds and without reloading:

- [ ] Received a like
- [ ] Received a profile visit
- [ ] Received a message
- [ ] A liked user liked back (match)
- [ ] A connected user removed their like
- [ ] The bell badge is visible from every page
- [ ] Opening the panel marks everything read and the badge clears
- [ ] Clicking a notification opens the right profile or conversation

## 14. Presence (online / offline)

- [ ] A logs in → B sees A as online
- [ ] **A is already online when B logs in** → B still sees A as online, on the profile, the
      conversation list and the chat header alike. This is the one that used to fail: a status frame
      announces a *change*, so B needs a snapshot of who is already there
- [ ] Both browsers agree - never "Online now" in one and "Offline" in the other
- [ ] A logs out → B sees A offline with a last-seen time
- [ ] A opens a **second tab** → still online, and **both tabs receive messages**
- [ ] A closes one of the two tabs → still online, the other tab still receives
- [ ] A closes the last tab → offline
- [ ] Reloading a page does not flip the user offline

## 15. Compatibility and layout

- [ ] The whole run repeated in **Firefox** - no errors, no warnings
- [ ] At **375px**: no horizontal scrolling on any page
- [ ] At 375px the bottom tab bar replaces the header nav, and every target is comfortably tappable
- [ ] Chat becomes a single pane on mobile and two panes from 1024px up
- [ ] The 404 page appears for an unknown URL, signed in and signed out
- [ ] A biography of 400 characters with no spaces wraps instead of stretching the profile
- [ ] Navigating to a new page starts at the top, not where the previous page was scrolled to

## 16. Bonus: the photo gallery

- [ ] Dropping a file on the photo area opens the editor, and so does picking one
- [ ] The corners crop, the frame moves, and the pixel size shown matches what is saved
- [ ] Rotate left and right both work, and the crop follows the rotation
- [ ] Each filter changes the preview, and the saved photo matches the preview
- [ ] Cancel adds nothing; Add photo adds exactly one
- [ ] The sixth photo is refused with a message saying five is the limit
- [ ] Adding or deleting a photo does **not** clear the other fields you were editing
- [ ] Nothing appears in the console while adding a photo

## 17. Bonus: the map

- [ ] `/browse` offers a List / Map switch, and the choice survives a refresh (it is in the URL)
- [ ] Switching to the map does **not** reload the results, and the pins match the list
- [ ] The tiles come from OpenStreetMap and the attribution is visible at the bottom right
- [ ] Clicking a pin opens a card with the name, age and distance, and a link to the profile
- [ ] Your own position is a distinct marker, and the distances are measured from it
- [ ] "Locate me precisely" asks the browser for permission and reports the accuracy in metres
- [ ] Refusing that permission shows what was refused and how to allow it, not a bare failure
- [ ] A profile with no position is counted in a message rather than pinned somewhere invented
- [ ] At 375px the map fits with no horizontal scrolling

## 18. Bonus: signing in with 42

Needs the three `FORTYTWO_*` variables in `.env`, and the backend published on the port the 42
application is registered with. Leave them empty and the button answers that it is not configured,
rather than breaking the site.

- [ ] "Sign in with 42" leads to the 42 intranet
- [ ] Authorising brings you back signed in, and on profile setup the first time
- [ ] The address bar never shows the token, and the back button never brings it back
- [ ] Declining on 42 returns to the login page with a sentence, not a page of JSON
- [ ] Refreshing the login page after an error does not show the error again
- [ ] A password login on a 42 account names that case and highlights the 42 button
- [ ] A wrong password on a normal account says only "Invalid credentials", with no 42 noise
- [ ] Signed in with 42, the profile's password section explains there is no Matcha password
- [ ] Both reset screens say a 42 account gets no link, before and after submitting
- [ ] Asking to reset a 42 account still gives the same confirmation as any other address

Be ready to explain, since neither is testable with one 42 account:

- accounts are matched on the 42 user id, never on the login name, so a 42 login that happens to
  match someone's Matcha username cannot take that account over
- the callback is refused unless it carries back the `state` the server issued

## 19. Error handling

- [ ] `docker compose stop backend`, then try any action → a specific message saying the server is
      unreachable, not a blank screen
- [ ] `docker compose start backend` → the live connection comes back on its own
- [ ] No action anywhere produces a blank page or an unexplained failure
