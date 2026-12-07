# Cohorts

A **cohort** is a batch of learners who take one course together on set dates, for example "C++ & DSA · January batch". It adds what self-paced learning lacks: live sessions, updates from a mentor, and friendly competition. It's useful for colleges, bootcamp-style batches and placement-prep groups.

## Product decisions

- **One course, fixed dates.** A cohort is *upcoming*, *running* (showing "week N") or *finished*. Learners keep their normal course progress; the cohort just groups it.
- **Joining:**
  - **With a 6-letter code** (default): the team shares it, learners enter it in **Settings › Cohorts**. Codes skip look-alike characters (0/O, 1/I), are case-insensitive, and are rate-limited against guessing. **New code** stops the old one.
  - **Closed:** only the team adds people, by mobile number.
  - **Seats:** an optional cap; joining stops when it's full or the cohort has finished.
- **Live sessions:**
  - Each session has a title, time, length, meeting link (Meet, Zoom…) and a recording link added later.
  - The meeting link shows from **15 minutes before** the start until it ends, so links don't leak early.
  - The app shows "LIVE NOW" and a **Join session** button.
- **Updates:** posts from the team, with pinning.
- **Leaderboard:**
  - Ranked by lessons done in the cohort's course.
  - Shows **first name and last initial only.** Members never see each other's numbers or full names; staff do in the CMS.
- **Community group:** an optional WhatsApp, Discord or Telegram link.
- **Home:** a card for the learner's running cohort shows the next session ("in 3 h", "Live now").

## Run one (CMS → Cohorts)

1. **New cohort:**
   - Name, course, start and end dates, how learners join, seats.
   - Optional: mentor, community link, an "about" note.
   - **Create cohort** shows the join code. **Copy** it and share it.
2. **Learners:** see everyone ranked with progress and streak. Add people by mobile number (they must have signed in once) or remove them.
3. **Schedule:** add sessions; edit later to add the recording.
4. **Updates:** post, pin and unpin, delete.
5. **Visible to learners:** turn this off to hide a cohort without deleting it.

Content admins and up can edit; Content viewers can look.

## For developers

- **Backend:** `backend/cohorts`.
  - Models: `Cohort`, `CohortMember`, `CohortSession` and `CohortPost`.
  - The leaderboard is in `service.py`.
  - Learner API:
    - `GET /api/cohorts/`
    - `POST /api/cohorts/join/` `{code}`
    - `GET /api/cohorts/<id>/` (members only)
    - `POST /api/cohorts/<id>/leave/`
  - CMS API: `/api/cms/cohorts/`, plus:
    - `<id>/new_code/`
    - `<id>/members/` (GET, POST `{phones}`) and `<id>/members/<user>/` (DELETE)
    - `<id>/sessions/` and `<id>/posts/` (POST; PATCH and DELETE on `/<child>/`)
- **App:** `mobile-app/src/app/cohorts.tsx` (list and join), `mobile-app/src/app/cohort/[id].tsx` (schedule, updates, leaderboard), `mobile-app/src/cohorts/` (Home card, hooks).
- **Tests:** `backend/tests/test_cohorts.py`.
