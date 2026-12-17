# Form coach

While you fill in a course, section, video, notes, quiz, game or reel, the CMS tells you what is missing, what looks like a mistake, and what the item should connect to. It **only advises**. It never blocks a save and never changes anything.

It is off until an admin switches on the **`form_coach`** flag ([feature flags](feature-flags.md)).

## What you see

A **Before you save** box at the top of the editor. It updates a moment after you stop typing, shows at most five lines (most important first) and a score out of 100. When all is well it says so in green.

| Group | Meaning | Examples |
|---|---|---|
| **To fix** | Learners would see something empty or broken | No title, no video, a quiz with no questions, a right answer that is not one of the options, a phone number or email in the text |
| **To improve** | Polish that is missing | No length, no “why” on a question, no takeaway, no “What you’ll learn” points |
| **Looks odd** | Probably a mistake | Title like “test” or “asdf”, another item with the same title, a length still at the default 5:00, two identical options, every right answer is option 1, a translation identical to the English, near-duplicate tags |
| **Connect it** | A dead end (saved items only) | Not in any section; no next step linked; quiz questions with no topic (the last two only while **Connected learning** is on) |

Each finding costs points: to fix 25, to improve 8, looks odd 4, connect 3. The score is a guide, not a gate.

## Worth doing next (dashboard)

With the same flag on, the Dashboard shows a **Worth doing next** card: suggestions the counts above it don't already say. Each line links to the page that helps.

- Drafts that have waited more than 7 days (and the oldest one's title).
- A language with published items missing a title in it (one line per language).
- Published activities that are in no section.
- Published items with no next step (while **Connected learning** is on).
- AI suggestions waiting for review.

It is read only and refreshes every minute. API: `GET /api/cms/nudges/` (`cms/nudges.py`).

## For developers

- Rules: `backend/cms/coach.py` (`CHECKS` is the table; a released key is never renamed). Plain rules, no AI call, a fixed number of queries however long the form is.
- API: `POST /api/cms/coach/check/ {type, draft, uid?}` → `{enabled, score, must, should, noise, connect}`. Any staff role that can read content may use it (it only reads, so `post_is_read` is set on the view). With the flag off it answers `{"enabled": false}`.
- CMS: `hooks/useCoach.ts` (800 ms after the last keystroke), `components/FormCoach.tsx`, placed above **Needs attention** in the Course, Section, Activity and Reel editors. The call does not trigger the "content changed" reload.
- MCP (read only, same flag): `coach_check_form {type, draft, uid?}` and `coach_pending_course {course}` (everything a course still needs, each with the CMS page that fixes it).
- Tests: `backend/tests/test_coach.py`.
