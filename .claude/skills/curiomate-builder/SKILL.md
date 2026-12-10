---
name: curiomate-builder
description: Build a Curiomate LMS feature (school and college students, all subjects) end to end (Django API, Expo app, CMS, portal) following this repo's conventions, then run its checks. Use when the user asks to build, implement, add or code a feature or fix in Curiomate, or to carry out a plan from curiomate-planner.
---

# Curiomate builder

Implement changes in the order data → API → client → docs, then verify. If there is no plan yet and the change touches more than one layer, run the `curiomate-planner` steps first.

**First read `.claude/skills/_shared/lms-context.md`.** Curiomate is an LMS for school and college students across all subjects, not only a coding app. That file overrides older "learn to code" wording in the repo.

Follow the standards in `.claude/rules/` (`ui-ux.md`, `backend-api.md`, `security-privacy.md`, `engineering.md`, `product-experience.md`) and the definition of done in `CLAUDE.md`.

## Order of work

### 1. Backend (`backend/`, Django 5.2 + DRF)
- Models in the owning app, then `python manage.py makemigrations <app>`. Never edit an applied migration.
- Learner endpoints: the default permission is `IsAuthenticated` + JWT (`config/settings/base.py`). Use `AllowAny` only for data that is truly public (bootstrap content, flags, verify), and say why in a comment.
- Staff endpoints go in `backend/cms/`. Set `permission_classes = [CmsArea]` with `cms_area = "<area>"` (and `cms_read_area` if reads are wider). Areas and defaults are in `accounts/roles.py`. Never return learner phone numbers to content roles.
- Wire URLs in the app's `urls.py`. New apps also go in `config/urls.py` and `INSTALLED_APPS`.
- Keep models subject-neutral: put coding-specific fields (`code_lines`, activity type `code`) behind optional fields or types. Use subject, class/year, board, semester where they apply.
- Learner data may belong to minors: store only what is needed; content roles never see phone numbers.
- Translatable fields: English required, others fall back to English (`i18n`).
- Seed data for demo or flags goes in `seed_demo` / `backend/seed/content.json`.
- Add tests in `backend/tests/test_<area>.py`, following the existing `test_api.py` / `test_roles.py` style.

### 2. Mobile and web app (`mobile-app/`, Expo SDK 57)
- Follow `mobile-app/AGENTS.md`: check versioned Expo docs, use `npx expo install`, never touch `ios/` or `android/`, keep Expo Go compatible.
- Screens in `src/app/` (Expo Router). Shared UI in `src/components/` (`Txt`, `Button`, `Card`, `Sheet`…). Colours and fonts only from `src/theme/`, never hard-coded. Read `DESIGN.md` for new screens.
- API calls go in `src/api/endpoints.ts` through `request()` in `src/api/client.ts` (tokens in SecureStore). State and sync go in `src/store/` (`ContentStore`, `AppStore`, `actions.ts`).
- Keep the no-server path working: if `EXPO_PUBLIC_API_URL` is empty, use the sample data in `src/data/`.
- Gate new features with `const { flag } = useContent(); flag('key')` when they need a rollout.
- Web: check the desktop layout (`src/layout/`) and use `.web.tsx` when a native API has no web version.
- Support light and dark themes, and English and Tamil strings.
- Use LMS wording in the UI: student, subject, class, teacher, test, assignment. Content must render well without code (formulas, tables, images, diagrams).

### 3. CMS (`cms/`, React + Vite + TS)
- Page in `cms/src/pages/`, nav entry in `cms/src/config/nav.ts` with the right `area`.
- Reuse `components/ui.tsx`, `hooks/useData.ts`, `useDirty.ts`, `useUrlState.ts`, and the editor bar (`lib/editorBar.ts`) for list + editor pages.
- Use teacher-friendly labels and flows (subject, class/batch, marks, due date), not coding-only ones.
- Hide or disable write controls for view-only roles. The server still enforces them.

### 4. Portal (`portal/`)
Public, static, read-only. Only certificate verification belongs here.

### 5. Docs
Update or add the matching `docs/*.md` and its row in `docs/README.md`. If the feature changes the product's coding-only wording (`README.md`, `PRODUCT.md`, `docs/ai-mentor.md`, mentor `DEFAULT_INSTRUCTIONS`), update it to the LMS positioning. Update `README.md` if setup, screens or "Still simulated" changed.

## Verify before saying done

Run only the checks for the parts you touched, and report real output:

```bash
cd backend && python manage.py makemigrations --check --dry-run && python manage.py test tests
cd mobile-app && npm run typecheck && npm run lint
cd cms && npm run build && npm run lint
cd portal && npm run build
```

Test with sample data for a non-coding subject as well as a coding one. Add it to `seed_demo` / `backend/seed/content.json` if missing.

If a check can't run (no deps, no network), say so. Don't claim it passed. To see the change working, use the `run` skill.

## Commit

Small commits in the repo's style: `Area: what changed` (e.g. `CMS: reel analytics tab`, `App reels: no double tap`). Commit and push only when the user asks.
