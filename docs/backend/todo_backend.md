# Backend TODO - owner: Tony

Everything else is merged and verified on a running stack: the 42 linking by intra id, the CSRF
state, the fragment for the token, `hasPassword`, the null password hash, the coordinates, the view
throttling, the block purge, the rate limiter and the seeded interactions. The seeded fame rating no
longer collapses on the first view: I measured 59 before and 60 after, instead of 23 before and 11
after. Thank you, that was the whole list.

One thing left, and it is small.

## Password login on a 42 account: add a code to the answer

A 42 account has no password, so a password login answers "Invalid credentials", exactly like a
typo. Send the same 401 with its own message and a code:

```json
{ "error": "This account was created with 42. Use Sign in with 42.", "code": "use_42" }
```

The frontend already reads `code` on every error: it shows your message, highlights the 42 button
and moves the focus there, since the password field is useless for that account. Same code on the
`PUT /me/password` 403 if you touch it, though the form is already hidden for those accounts.

Saying it plainly reveals nothing new: `POST /api/auth/register` already answers "Email or username
is already taken", so an address can be checked today either way.

Tell me when it ships. I then remove the reminder the login page currently adds after every refused
password, which becomes noise for normal accounts.

## Not a task, just so you know

`requestPasswordReset` returns early for an account with no password, so a 42 account gets the
generic "a link has been sent" answer and no email ever arrives. That is the right call for not
revealing who is registered, and the reset page already warns a 42 account that there is nothing to
reset before they submit. Leaving it as is unless you would rather send them a short email saying
their account signs in with 42.
