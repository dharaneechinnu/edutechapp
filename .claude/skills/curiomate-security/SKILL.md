---
name: curiomate-security
description: Find security and privacy issues in the Curiomate LMS (school and college students, many of them minors): Django API auth and roles, OTP/SMS login, JWT, CMS role leaks, learner personal data, AI provider keys, sandboxed interactive activities, certificate verification, uploads and deploy config. Use when the user asks for a security review, audit, vulnerability scan or "is this safe" for this repo or a change in it.
---

# Curiomate security review

Review the whole repo, or just the current diff (`git diff origin/main...HEAD`) if the user asks about a change. Report only issues you have traced in the code, each with file:line, impact and a fix. Don't make changes unless asked.

**First read `.claude/skills/_shared/lms-context.md`.** Curiomate is an LMS for school and college students across all subjects, not only a coding app. That file overrides older "learn to code" wording in the repo.

## What to protect here

- **Minors' data**: school students are often under 18. Under India's DPDP Act 2023, children's data needs verifiable parental consent, no tracking or targeted ads aimed at children, and no processing likely to harm them
- **Student records**: marks, test results, attendance, assignments, certificates. Only the student, their teachers or batch, and admins should see them

- **Student personal data**: phone numbers, names, class/school, progress (`accounts`, `engagement`, CMS `learners` area)
- **Staff power**: content editing, comment moderation, flags, SMS provider and AI keys, team accounts
- **Certificate trust**: verify codes must not be guessable or forgeable
- **Secrets**: `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY`, SMS keys (MSG91 / Message Central), encrypted AI provider keys

## Checklist

### Authentication (`backend/security/`, `backend/accounts/`)
- OTP: code length, expiry, attempt limits, per-phone and per-IP throttles (`DEFAULT_THROTTLE_RATES` in `config/settings/base.py`), no code in responses outside development. Check that `seed_demo` demo accounts (`9000000001` code `1234`, `9000000002` any code) can't exist or log in on staging/production.
- JWT (`SIMPLE_JWT`): lifetimes, rotation, blacklist on logout, signing key required outside dev.
- Staff login: `accounts/backends.py`, `must_change_password` enforcement, lockout, audit log.
- Django admin: superuser only (`config/urls.py`), hidden `ADMIN_URL` in production.

### Authorization
- List every `AllowAny` view (`grep -rn AllowAny backend --include=*.py`). Each must expose only public data. Known ones are in `content`, `engagement`, `flags`, `i18n`, `messaging`, `mentor`, `certificates` (verify) and `security` (login). Confirm `mentor` can't be used as a free AI proxy without auth or rate limits.
- IDOR: learner endpoints filter by `request.user` (comments delete own only, certificates, project submission, progress, cohort membership).
- CMS: every view in `backend/cms/` uses `CmsArea` with the correct `cms_area`. Serializers for content roles must not include phone numbers. `CAN_MANAGE` stops privilege escalation (nobody can create Super admins; Admin-only team changes).
- Cohort join codes: guessable? Rate limited?

### Students who are minors & student records
- Does onboarding collect age or class? Is there a parental consent path for under-18s? Can a minor's account be deleted on request?
- Leaderboards (`cohorts`) and comments: what other students can see (full name, phone, school). Default to first name or display name only.
- Marks, test results, attendance, assignments: a student must not reach another student's results; teachers only their own batches; content roles none.
- Assessment integrity: answers or correct options must not be sent to the client before submission (check exercise and bootstrap serializers), and scores must be computed on the server, not trusted from the client.
- Comments, reels and messages reachable by minors: moderation tools, reporting, and no links to the outside or direct contact between students.
- AI tutor: instructions keep it age-appropriate and on study topics; refuses to collect personal data; rate limited per student.

### Input & content
- Uploads (`cms/uploads.py`, `bundles`, media): type and size checks, path traversal in zip bundles, served from a safe origin.
- Interactive activities: `mobile-app/src/activity/ActivityFrame.tsx` (WebView `originWhitelist`, injected JS, the bridge's message handling) and `ActivityFrame.web.tsx` (iframe `sandbox`). Make sure `allow-same-origin` is never combined with `allow-scripts`, and check the server's CSP / sandbox headers for bundles.
- Comments, notes, in-app messages: XSS in the CMS (`dangerouslySetInnerHTML`), the portal and web app rendering.
- AI tutor: prompt injection from learner input or content into staff-set instructions; provider keys never sent to the client (`ai_providers`).
- Raw SQL / `extra()` / `RawSQL` usage.

### Clients
- App: tokens only in SecureStore (`src/api/client.ts`), nothing sensitive in AsyncStorage or logs, `EXPO_PUBLIC_*` vars hold no secrets.
- CMS: token storage, logout on 401, no secrets in the Vite env (`VITE_*` is public).
- Portal: only public verify data, no PII beyond what the certificate shows.

### Config & deploy
- `config/settings/{staging,production}.py`: `DEBUG=False`, required secrets, `ALLOWED_HOSTS`, CORS not wildcard, `CORS_ALLOW_CREDENTIALS`, HSTS, SSL redirect, secure cookies.
- `security/middleware.py` headers. `deploy/Caddyfile` headers and TLS. `deploy/docker-compose.yml` ports, default passwords. `deploy/deploy.sh` secret handling.
- Dependencies: `backend/requirements.txt`, the `package.json` files (`npm audit --omit=dev` if network allows).
- Secrets committed: `git grep -nE "(api[_-]?key|secret|password|token)\s*[:=]\s*['\"][^'\"]{8,}"` and `.env*` files.

## Report format

Sort by severity (Critical / High / Medium / Low). For each finding:
- **Title**: file:line
- **Issue**: what is wrong, with the code path traced
- **Impact**: who can do what (e.g. "any signed-in student can read another student's test marks")
- **Fix**: concrete change, plus a test to add in `backend/tests/test_access.py` or `test_roles.py`

Finish with what you checked and found safe, so the review is clearly scoped. For a pending-branch review the built-in `security-review` skill also works. This skill adds the Curiomate-specific threat model.
