# Content quality checks

The CMS checks every course, section, activity and reel for anything learners would find missing or broken (no video, no cover picture, a quiz nobody can get right) and shows it where the team works. Nothing is blocked: the checks tell you what to fix; they don't stop a save.

## Where you see it

| Place | What it shows |
|---|---|
| **Dashboard → Needs your attention** | Courses to fix, empty sections, activities to fix and reels to fix. Click one to open that list, filtered. |
| **Lists** (Courses, Sections, Activities, Reels) | A red **N to fix** or amber **N to improve** mark next to the title. Hover it to read the problems. The **Needs fixing** tile shows only the items with something to fix; click it again to show everything. |
| **Editors** | A **Needs attention** box at the top: *To fix* first, then *To improve*. When nothing is missing it says so in green. |
| **Course editor** | Everything inside the course too: its sections, their activities and the course's reels, each with a link to its editor. |
| **Section editor** | The section's own problems and those of the activities in it. |

The marks update as soon as you save: fix the video, press **Save**, and the warning goes away.

## The checks

**To fix**: learners see something empty or broken.

| Item | Check |
|---|---|
| Course | No cover picture (the app shows an empty box) |
| Course | No section with a published activity (the course opens empty) |
| Section | No published activity (it opens empty) |
| Video activity, reel | No video |
| Video activity, reel | The video was uploaded but the file is no longer on the server |
| Quiz | No questions |
| Quiz | A question's right answer isn't one of its options |
| Notes | No section with text |
| Custom bundle | No bundle chosen |

**To improve**: polish that is missing.

| Item | Check |
|---|---|
| Course | No "What you'll learn" points |
| Video activity, reel | No length |
| Quiz | A question with no "why" |
| Notes | No takeaway |
| Any | The title isn't translated into an active language (learners there see English) |

Videos on another website (a full `https://` link) are taken as working: the check only looks for files uploaded to this server.

## For developers

- The checks live in one table, `CHECKS` in `backend/cms/quality.py`. Each has a key, a severity (`must` or `should`) and the message staff read. A released key is never renamed; add a new one instead.
- `GET /api/cms/quality/` returns `{summary, items}` for all content. `?course=<slug or uid>` narrows it to one course, its sections, activities and reels. Any staff role can read it; learners can't.
- The report uses a fixed number of database queries however much content there is (tested in `tests/test_quality.py`).
- The CMS reloads the report after any save or delete (`CONTENT_CHANGED` in `cms/src/api/client.ts`, `useQuality` in `cms/src/hooks/useQuality.ts`).
