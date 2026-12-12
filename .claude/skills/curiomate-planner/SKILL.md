---
name: curiomate-planner
description: Plan a Curiomate LMS feature (school and college students, all subjects) or change before any code is written. Use when the user asks to plan, design, scope or break down work ("plan X", "how should we build X", "what would it take to add X") for the Curiomate mobile app, CMS, portal or Django API. Produces a plan that names the exact apps, files, endpoints, flags, roles and docs the change touches.
---

# Curiomate planner

Turn a request into a concrete, file-level plan for this repo. Do not write code in this skill; hand the plan to `curiomate-builder`.

**First read `.claude/skills/_shared/lms-context.md`.** Curiomate is an LMS for school and college students across all subjects, not only a coding app. That file overrides older "learn to code" wording in the repo.

## 1. Read the ground truth first

- `CLAUDE.md` and `.claude/rules/product-experience.md`: the plan must answer its "Before building" questions (job, success measure, MVP, industry reference)

- `README.md`: the parts of the system and how the app talks to the API
- `.claude/skills/_shared/lms-context.md`: users (school students, college students, teachers, institution staff, parents later, verifiers) and the LMS concept map
- `PRODUCT.md`: product principles (its coding-only positioning is out of date)
- `DESIGN.md` and `docs/design.md`: before planning any screen
- The matching guide in `docs/` (feature-flags, certificates, cohorts, ai-mentor, in-app-messages, interactive-activities, web-app, cms-guide)
- `mobile-app/AGENTS.md`: Expo rules (Expo SDK 57, Expo Router, must keep working in Expo Go)

## 2. Map the change onto the system

For each layer, decide whether it is touched and name the files:

| Layer | Where | What to decide |
|---|---|---|
| Academic structure | `backend/content`, `backend/cohorts`, `accounts` | Does it need subject, class/year, board (State Board/CBSE/ICSE) or university/semester? Course vs cohort (class section)? |
| Data | `backend/<app>/models.py` + migration | Which Django app owns it (`content`, `engagement`, `cohorts`, `certificates`, `mentor`, `messaging`, `flags`, `bundles`, `i18n`, `accounts`, `security`, `ai_providers`). New app only if none fits. |
| Learner API | `backend/<app>/views.py`, `urls.py`, `serializers.py` | Endpoint path under `/api/`, auth (default `IsAuthenticated`; `AllowAny` only with a reason), throttling. Does it belong in `/api/bootstrap/`? |
| Staff API | `backend/cms/views.py`, `serializers.py`, `urls.py` (under `/api/cms/`) | Which `cms_area` (`dashboard`, `content`, `comments`, `learners`, `settings`, `team`) from `backend/accounts/roles.py`. |
| App | `mobile-app/src/app/` (screens), `src/api/endpoints.ts`, `src/store/` (`ContentStore`, `AppStore`, `actions.ts`), `src/components/` | Offline behaviour: the app shows its last saved copy and also runs with no server on sample data in `src/data/`. Plan both paths. |
| Web app | Same code; `src/layout/` for desktop | Wide layout, keyboard shortcuts, `.web.tsx` variants. |
| CMS | `cms/src/pages/`, `cms/src/config/nav.ts`, `cms/src/components/` | Nav entry with the right `area`; list + editor pattern (dirty state, prev/next, URL filters). |
| Portal | `portal/src/` | Only for public certificate verification. |
| i18n | `backend/i18n`, app `src/i18n` | English required, Tamil optional with English fallback per field. |
| Flag | `backend/flags`, `mobile-app/src/flags/FlagsStore.tsx` | Should it ship behind a flag (`useContent().flag('key')`) and be added to `seed_demo`? |
| Deploy | `deploy/`, `backend/config/settings/{base,staging,production}.py` | New env vars or services. |

## 3. Check the constraints

- **Works for every subject**: walk through the plan for one school subject (e.g. Class 10 Science) and one college subject (e.g. B.Com Accountancy), not only a coding course. If the plan relies on code blocks or coding exercises, make that part optional.
- **Students who are minors**: what personal data does it collect, who can see it (teachers, other students in a leaderboard, parents), and is any learner-written text moderated?
- **Teacher workflow**: how does a teacher set it up in the CMS, and how do they see results?

- Expo Go: no native modules outside Expo Go's bundle unless a dev build is accepted.
- Roles: content roles never see learner phone numbers.
- Learner sign-in is phone + SMS OTP only. No registration form.
- Don't invent institute names, learner counts, pricing or testimonials (`PRODUCT.md`).
- White-label vs single brand is an open decision. Don't plan as if either is settled.

## 4. Write the plan

Use this shape:

1. **Goal**: one sentence, and which user it serves (school student / college student / teacher / staff role / parent / verifier)
2. **Scope**: in and out
3. **Changes by layer**: table of file → change, backend first, then app/CMS
4. **API contract**: method, path, auth, request and response JSON
5. **Flag & rollout**: flag key, default, audience
6. **Tests**: new cases in `backend/tests/test_*.py`; manual checks in the app and CMS
7. **Docs**: which `docs/*.md` to add or update and the `docs/README.md` row
8. **Subject check**: how it looks for a school subject, a college subject and a coding course
9. **Risks / open questions**: ask the user only about real product decisions

Keep the plan in chat unless the user asks for a file. If they do, write it to `docs/plans/<feature>.md`.
