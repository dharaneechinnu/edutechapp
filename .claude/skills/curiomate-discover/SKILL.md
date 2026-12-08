---
name: curiomate-discover
description: Discover what Curiomate already does and find the next features worth building. Use when the user asks what features exist, what's missing, what's half-built or simulated, where a feature lives in the code, or wants feature ideas, a gap analysis or a roadmap for the Curiomate app, CMS, API or portal.
---

# Curiomate feature discovery

Build a picture of the product from the code, not from memory, then find gaps. Report what you found with file paths.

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
| Untested | No backend test | Compare apps with `backend/tests/test_*.py` |

## 3. Find opportunities

Judge ideas against `PRODUCT.md`: coaching-institute SaaS, daily habit first, bilingual, certificates employers trust, institute controls content from the CMS. Look for:
- Simulated features ready to make real (e.g. `expo-video` playback, real AI answers through `ai_providers`)
- Learner journey gaps: onboarding → daily practice → course finish → certificate
- Institute/staff gaps: reporting, bulk actions, cohort management, analytics (compare with reel analytics)
- Retention: streaks, reminders, notifications, in-app messages
- Web app / PWA parity with mobile

Don't invent market data, institute names or learner numbers.

## 4. Report

1. **Feature map**: table of feature → status → key files (API / app / CMS)
2. **Gaps & simulated parts**: with file:line evidence
3. **Top 3–5 next features**: for each: who it helps, why now, rough size (S/M/L), layers touched
4. Offer to plan one with `curiomate-planner`
