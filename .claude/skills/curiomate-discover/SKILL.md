---
name: curiomate-discover
description: Discover what the Curiomate LMS (school and college students, all subjects) already does and find the next features worth building. Use when the user asks what features exist, what's missing, what's half-built or simulated, where a feature lives in the code, or wants feature ideas, a gap analysis or a roadmap for the Curiomate app, CMS, API or portal.
---

# Curiomate feature discovery

Build a picture of the product from the code, not from memory, then find gaps. Report what you found with file paths.

**First read `.claude/skills/_shared/lms-context.md`.** Curiomate is an LMS for school and college students across all subjects, not only a coding app. That file overrides older "learn to code" wording in the repo.

## 1. Inventory what exists

Go through each source and note each feature across the layers (API → app → CMS → docs):

- **API surface**: `backend/config/urls.py`, then every `backend/<app>/urls.py` and `backend/cms/urls.py`. List endpoints with their permission class.
- **Data model**: `backend/*/models.py`
- **App screens**: `mobile-app/src/app/` (routes), plus feature folders `src/{activity,certificates,cohorts,mentor,messages,reels,flags,i18n}`
- **CMS pages**: `cms/src/pages/` and `cms/src/config/nav.ts`
- **Flags**: `backend/flags`, `seed_demo`, `docs/feature-flags.md`
- **Docs**: `docs/README.md` table, `README.md` "App screens" and "Still simulated"
- **History**: `git log --oneline -40` for what is active right now

## 2. Classify each feature

| Status | Meaning | How to spot it |
|---|---|---|
| Complete | API + app + CMS + docs + tests | Present in all layers and in `backend/tests/` |
| Partial | Missing a layer | E.g. a model with no CMS page, or an endpoint the app never calls (grep `src/api/endpoints.ts`) |
| Simulated | Fake data or behaviour | `README.md` "Still simulated" (video timer, canned Ask AI answers, sample weekly minutes chart, untested SMS keys), plus grep for `sample`, `mock`, `TODO`, `FIXME`, `canned` |
| Flagged off | Built but not live | Flags defaulted off, e.g. `new_practice_ui` |
| Coding-only | Works only for coding courses | Code fields, coding tracks, coding mentor prompt. Start from the list in `lms-context.md`, then grep `code`, `coding`, `C++`, `DSA`, `tracks` |
| Untested | No backend test | Compare apps with `backend/tests/test_*.py` |

## 3. Find opportunities

Judge ideas against the LMS context: school and college students, all subjects, teachers running classes, institutions controlling content from the CMS, daily habit first, bilingual, trusted certificates. Compare against a standard LMS feature set and mark each as **Have / Partial / Missing**:

- **Academic structure**: subjects, class/year, board (State Board, CBSE, ICSE), university/semester, syllabus mapping
- **Teaching**: courses, lessons, notes/PDF/slides, video, live classes (cohort sessions), timetable
- **Assessment**: quizzes, timed tests, question banks, more question types (numeric, match, short answer), marks, negative marking, results analysis, exam prep (board, NEET, JEE, university)
- **Assignments**: submit (file or photo), due dates, teacher grading and feedback (`certificates` project review is a starting point)
- **Class management**: attendance, class sections (cohorts), announcements, doubt-solving with teachers
- **Progress & reports**: student report card, teacher class view, institution dashboard, parent view
- **Engagement**: streaks, XP, leaderboards, reels per topic, reminders
- **AI tutor**: subject-aware study help, safe for minors
- **Access**: offline, low data, web/PWA, English and Tamil (more Indian languages later)

Also look for:
- Simulated features ready to make real (e.g. `expo-video` playback, real AI answers through `ai_providers`)
- Student journey gaps: onboarding (class/year, board, subjects) → daily study → tests → course finish → certificate
- Institute/staff gaps: reporting, bulk actions, cohort management, analytics (compare with reel analytics)
- Retention: streaks, reminders, notifications, in-app messages
- Web app / PWA parity with mobile

Don't invent market data, school or college names, or student numbers.

## 4. Report

1. **LMS feature map**: table of LMS capability → Have/Partial/Missing → key files (API / app / CMS)
2. **Coding-only assumptions**: what to generalise, with file:line
3. **Gaps & simulated parts**: with file:line evidence
4. **Top 3–5 next features**: for each: who it helps (school student / college student / teacher / institution), why now, rough size (S/M/L), layers touched
5. Offer to plan one with `curiomate-planner`
