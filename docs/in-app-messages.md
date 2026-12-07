# In-app messages

Show a **popup**, a **top banner** or a **full page** inside the app, written and controlled from the CMS. Use them to:
- celebrate a learner's progress ("You finished C++ & DSA Foundations!")
- announce new coding content ("New: 10 SQL interview questions")
- nudge learners back to practice

Once the app version with in-app messages is installed, no new release is needed.

## Make one

CMS → **In-app messages** → **New message**. The phone preview on the right updates as you type.

| Setting | Choices |
| --- | --- |
| Style | **Popup** (card in the middle), **Banner** (slim card at the top, hides after 6 s), **Full page** (covers the screen, like a "course finished" page) |
| When | App opens · a screen opens (Home, Library, Reels, Practise, Settings, Notifications) · a lesson is finished · a course is finished (one course or any) · a practice is finished · the streak reaches N days |
| Text | Title, message, button, close button. English is required. Tamil is optional, and any empty field shows English |
| Button goes to | An app page (`/reels`, `/course/cpp`, `/exercise/sql`, `/streak`…) picked from a list, or an `https://` link. App pages that don't exist are refused |
| Look | Icon or picture, and colour (blue, green, orange, purple) |
| Who | Everyone · signed-in learners · not signed in. Also phones (Android, iOS, web) and minimum app version |
| How often | Once per person · at most once a day · every time |
| When it runs | Start and end time (empty = now / no end), plus priority |
| Testers | Phone numbers that see it even while it's **off**, marked "Test". Check it on a real phone first |

The list shows each message's status (**Live**, **Scheduled**, **Ended**, **Off**), how many times it was shown, and the share of people who tapped the button.

## Examples for coding learners

- **Full page, after a course is finished (C++ & DSA):** "You finished C++ & DSA Foundations! Try the pointers practice to lock it in." Button: `/exercise/cpp`.
- **Popup, when the app opens, once per person:** "New: SQL practice sets. 10 short questions made for placement tests." Button: `/exercise/sql`.
- **Banner, when Reels opens:** "Tip: double-tap a reel to like it."
- **Full page, at a 7-day streak:** "7 days of coding in a row!" Button: `/streak`.

## How the app decides

- **Batching:** several triggers at once (for example the app opening on Home) show only the best match: highest priority first, then the bigger moment (course > streak > practice > lesson > screen > app open).
- **One at a time:** a course or streak message can follow the one on screen.
- **Offline:** "Once" and "daily" also work offline. The phone remembers what it showed.
- **Getting new messages:** the app picks up new messages on launch, on pull-to-refresh, and when it comes back to the foreground after 5 minutes.

## For developers

- **Backend:** `backend/messaging`.
  - Model, targeting and frequency: `models.py`, `service.py`.
  - Public API: `GET /api/messages/` (also inside `/api/bootstrap/`) and `POST /api/messages/<id>/events/` with `shown`, `clicked` or `dismissed`.
  - CMS API: `/api/cms/messages/`.
- **App:** `mobile-app/src/messages/MessageHost.tsx` draws the three styles. Call `useMessages()('lesson_done', id)` to fire a trigger from new code.
- **Tests:** `backend/tests/test_messaging.py`.
