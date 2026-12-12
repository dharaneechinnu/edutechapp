# Product and feature experience standards

Applies to every feature, before and during the build. Read with `PRODUCT.md` and `.claude/skills/_shared/lms-context.md`.

## Before building: answer these in the plan
- **Who and what job**: which user (school student, college student, teacher, institution admin, parent later, verifier) and the job they're trying to get done, in one sentence ("When ___, I want to ___, so I can ___").
- **Success measure**: one main measure and how we'd see it. Use LMS metrics: activation (finishes onboarding and first lesson), daily active learners and streaks, lesson and course completion, test attempt and pass rate, time to first submission, teacher time saved, certificate verifications. Note where the data comes from; if it isn't tracked yet, say what event to add.
- **Smallest useful version**: the MVP, and what is left for later.
- **Industry reference**: how 2–3 known products do it (Google Classroom, Moodle, Canvas, Khan Academy, Duolingo, Teachmint, Physics Wallah…). Borrow patterns students and teachers already know; differ only on purpose.

## Learning experience
- Daily habit first: every screen makes the next short study step obvious (`PRODUCT.md` principle 1).
- Use proven learning techniques where they fit: retrieval practice (quick checks after content), immediate and specific feedback (why an answer is wrong), spaced review, mastery before moving on, short chunks (5–10 minutes).
- Works for every subject: text, formulas, diagrams, tables and images, not only code.
- Bilingual: English required, Tamil with English fallback per field.

## Teacher and institution experience
- Anything a student sees can be set or changed from the CMS without an app release (`PRODUCT.md` principle 2).
- Teachers get a clear "what needs my attention" view (to mark, to review, to reply) and bulk actions for a whole batch.
- Every CMS action is reversible, or asks for confirmation and says what will happen.

## Ethical engagement (many students are minors)
- Streaks, XP and leaderboards motivate; they never shame. No guilt messages, no fake urgency, no dark patterns, no endless feeds designed to keep children scrolling.
- Notifications are useful, few, and respect quiet hours and the student's reminder time. Students can turn each kind off.
- Leaderboards show a display name, never phone numbers or school; let students hide themselves.
- Reference: the UK Age Appropriate Design Code (an industry benchmark) and India's DPDP Act 2023 for children's data.

## States every feature needs
First use (with guidance), empty, loading (skeletons, not spinners for content), partly filled, full, error (what happened and what to do), offline (show the saved copy, queue actions), no permission, feature flag off.

## Rollout
- Ship visible or risky changes behind a flag (`docs/feature-flags.md`): testers → small % → everyone.
- Write the "what's new" message (in-app message or notification) and the teacher-facing doc in `docs/`.
- Plan how we'd know it failed and how to switch it off.
