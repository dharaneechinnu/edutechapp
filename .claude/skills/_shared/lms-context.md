# Curiomate product context (read by every curiomate-* skill)

**Curiomate is a learning management system (LMS) for school and college students.** It covers all subjects, not just coding. Coding tracks (C++ & DSA, Python, SQL, MERN, AI) are one part of the catalogue.

This was confirmed by the product owner on 2026-12-08. **It overrides older text in `README.md`, `PRODUCT.md`, `DESIGN.md`, `docs/` and code comments that describe Curiomate as a "learn to code" app.** When you touch those files, update the wording too.

## Who uses it

| User | Where | Needs |
|---|---|---|
| **School students** (Class 6–12, often under 18) | Mobile / web app | Subjects (Maths, Science, Physics, Chemistry, Biology, English, Tamil, Social Science, Computer Science), board syllabus (State Board, CBSE, ICSE), board exam and entrance prep (NEET, JEE), short daily study, a safe environment |
| **College students** (UG / PG, arts, science, commerce, engineering) | Mobile / web app | Semester subjects, university syllabus, assignments, placement and skill courses (coding, aptitude, communication), certificates |
| **Teachers / mentors** | CMS (and cohorts) | Build courses and lessons, set assessments and assignments, run batches (cohorts) and live classes, track and grade students |
| **Institution staff** (school, college, coaching institute) | CMS | Admin, Content admin and Content viewer roles; manage students, content, certificates, messages, flags |
| **Parents** (school students) | Not built yet | Progress and attendance visibility. A likely future need; don't assume it exists |
| **Verifiers** (colleges, employers) | Portal | Check a certificate is real |

## LMS building blocks, and where they live today

| LMS concept | Current code | Notes |
|---|---|---|
| Course → module → lesson | `backend/content` (`Course`, lessons, videos, notes `NOTE/PDF/SLIDES`) | Generic enough. Has optional `subject`, `class_year` and `board` (board or university) fields, empty for skill courses; `/api/courses/` filters by them |
| Assessments / quizzes | `content` exercise sets: `mcq`, `fill`, `tf` | Missing: numeric answer, match the following, short/long answer, timed tests, marks and negative marking |
| Activities | `content` activity types `quiz`, `code`, `cards`, `web`; `bundles` (HTML/CSS/JS) | `code` is coding-only; `web` bundles suit any subject (simulations, diagrams) |
| Notes | `content` notes with `sections[].code` | Code blocks are optional; other subjects need formulas, diagrams and tables |
| Short videos | `reels` | "60-second coding reels" should become topic reels for any subject |
| Batches / classes | `backend/cohorts` (join codes, live sessions, updates, leaderboard) | The natural home for class sections, timetable and attendance |
| AI tutor | `backend/mentor` + `ai_providers` | `DEFAULT_INSTRUCTIONS` in `mentor/models.py` says "coding mentor" and must stay on coding. Needs to be a study tutor for all subjects, age-appropriate for minors |
| Certificates | `backend/certificates` + `portal/` | Course completion, now for any subject |
| Gamification | XP, streak, streak freeze (`engagement`, flags) | Keep: daily habit first |
| Messages | `messaging`, notifications | Announcements from teachers and the institution |
| Onboarding | `mobile-app/src/app/onboarding/` with `stages`, `tracks` in `src/data/content` | Interests are coding tracks (falls back to `['C++', 'Data Science']`). Should ask class/year, board/university and subjects |
| Languages | `i18n`: English required, Tamil with fallback | Medium of instruction matters for school students |

## Coding-only assumptions to generalise (known so far)

- `backend/mentor/models.py`: `DEFAULT_INSTRUCTIONS`, `greeting` and the sample questions are about coding
- `backend/content/models.py`: lesson `code_file` / `code_lines`, activity type `code`, notes `sections[].code`. Keep them as optional and add subject-neutral options next to them
- `mobile-app/src/app/onboarding/index.tsx` and `ready.tsx`: coding `tracks` as interests
- `backend/seed/content.json` and `mobile-app/src/data/`: only coding courses in the sample data
- `README.md`, `PRODUCT.md`, `docs/ai-mentor.md`: describe a coding-career app

## Rules that follow from this

- Use **student, teacher, subject, class/year** in new UI and docs, rather than coding-only words.
- New content features must work for a non-coding subject (e.g. Class 10 Science, B.Com Accountancy) as well as a coding one. Test with one of each.
- Many school students are **minors**: collect minimal personal data, keep the AI tutor age-appropriate, moderate comments, and plan for parental consent under India's DPDP Act.
- Don't invent schools, boards' official content, student counts or results.

## Claude agents and skills in this repo

| Run | What it does |
|---|---|
| `/curio-agent <feature>` | Full pipeline: research → plan → visual plan artifact → (you approve) → build → UI check → security review → tests → PR → PR review → (you approve) → merge |
| `/curio-ux-review` | UI/UX audit against DESIGN.md, WCAG 2.2 AA, Nielsen, Material/HIG |
| `/curio-product-review` | Product and feature experience review: journeys, learning value, metrics, rollout, industry parity |
| `/curiomate-discover` | What features exist, what's missing, ideas |
| `/curiomate-planner`, `/curiomate-builder`, `/curiomate-security` | Single stages on their own |

Agents (`.claude/agents/`): `curiomate-researcher`, `curiomate-builder`, `curiomate-ui-checker`, `curiomate-security-reviewer`, `curiomate-pr-reviewer`.
