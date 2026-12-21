# Booking backend setup (one-off, ~10 minutes)

`_booking/` starts with an underscore, so Jekyll does not publish it. It only holds the script to paste into Google.

1. Go to https://script.google.com → **New project** (sign in as the Google account whose calendar should be used).
2. Replace the contents of `Code.gs` with `_booking/Code.gs` from this repo.
3. Edit the `CONFIG` block at the top: **paste your Zoom link**, check the in-person location, hours and extra calendars (e.g. a university calendar to avoid clashes).
4. In the left sidebar press **Services (+)** → **Google Calendar API** → Add (keep the identifier `Calendar`). This lets the invite be emailed to the visitor.
5. Select the function `authorize` in the toolbar and press **Run**; accept the Calendar + Mail permissions.
6. **Deploy → New deployment → Web app**: Execute as **Me**, Who has access **Anyone** → Deploy. Copy the URL ending in `/exec`.
7. Paste that URL into `var API = "..."` in `_pages/book.md`, then commit and push.
8. Test: open `/book/`, request a slot with a different email address of yours. You should get a "Meeting request" email with a review link; Confirm sends the invite.

After changing `Code.gs` later: **Deploy → Manage deployments → edit → New version** (the URL stays the same).

Notes
- A pending request shows on your calendar as grey "[Pending] Meeting with …" and blocks the slot, but the visitor only gets a Google invite after you confirm.
- All-day events on the checked calendars block the whole day (`BLOCK_ON_ALL_DAY_EVENTS`).
- The script only sends emails that say they are automated: a receipt to the visitor, a request to you, and a short note if you decline.
- The `/exec` URL is public by design; abuse is limited by slot validation, a hidden honeypot field and 3 requests per email per day.
