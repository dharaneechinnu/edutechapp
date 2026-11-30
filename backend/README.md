# Curiomate API (Django + DRF)

One API for the mobile app and the CMS.

## Run it (development)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate           # also adds English + Tamil
python manage.py seed_demo         # sample content, admin login, demo accounts, flags
python manage.py runserver 0.0.0.0:8000
```

`seed_demo` prints the CMS login and the demo account logins. Set your own admin login with `CURIOMATE_ADMIN_EMAIL` / `CURIOMATE_ADMIN_PASSWORD` (10+ characters).

Tests: `python manage.py test tests` (30 tests).

## Apps

| App | Owns |
| --- | --- |
| `accounts` | Learner and staff profiles (name, stage, interests, language, XP, streak) |
| `security` | Login for real users (SMS) and demo accounts, staff login, tokens, lockouts, audit log, security headers |
| `i18n` | Languages; English is required and the fallback |
| `flags` | Feature flags |
| `content` | Courses → sections → lessons (with translations), videos, notes, reels, activities, notifications |
| `engagement` | Likes, shares, comments, saves, progress, practice results |
| `cms` | Staff-only API for the CMS |

## Login: two separate paths

**Real users (SMS)**
1. `POST /api/auth/otp/request/ {phone}`: valid Indian mobile only. Limits: 1 code per 30 s, 5 per hour per phone, plus per-IP limits.
2. The **active SMS provider** sends the code: Console (development only), **MSG91** or **Message Central**. Staff switch providers in the CMS (Login & security) or Django admin (SMS settings). Keys stay in env vars.
3. `POST /api/auth/otp/verify/ {phone, code}`: codes are hashed, expire in 5 min, work once, 5 tries per code. 10 wrong tries lock the number for 15 min.
4. The account is created on first login. Tokens: access 30 min, refresh 30 days, rotated, with old ones blocked.

**Demo accounts (no SMS)**
- Created in **Django admin → Security → Demo accounts**: name, email, phone, and either a fixed code or any code.
- They log in on the same screen with the same phone rules, limits and lockouts. No provider is ever called.
- A demo account can't use a real learner's number.

**Staff (CMS):** email + password (10+ characters, not common, not all digits). 10 wrong passwords lock the email for 15 min.

**Log out:** `POST /api/auth/logout/ {refresh}` (this device) or `/api/auth/logout-all/` (every device). Turning an account off in the CMS signs it out everywhere.

Every login event goes to the audit log (CMS → Login & security, or Django admin).

## SMS providers

Code: `security/sms.py`, one class per provider.

| Provider | How it works | Settings |
| --- | --- | --- |
| Console | Prints the code in the server log. Development only | none |
| MSG91 | We make the code; MSG91 delivers it (OTP API v5) | `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` (DLT template with `##OTP##`) |
| Message Central | Message Central makes, sends and checks the code (VerifyNow) | `MESSAGECENTRAL_CUSTOMER_ID`, `MESSAGECENTRAL_PASSWORD`, `MESSAGECENTRAL_COUNTRY` |

> **Check before going live:** the MSG91 and Message Central URLs and parameters were written from their public API formats without access to their docs. Compare `security/sms.py` with your provider dashboard docs and send one real test SMS.

## Languages

- English is the main text of every course, section and lesson. The API refuses to save one without it.
- Other languages are optional rows. Each field falls back to English when empty.
- Language per request: `?lang=ta`, then the learner's saved language, then the `Accept-Language` header, else English.
- Add a language in the CMS (Languages) or Django admin; it shows up in the course editor and the app with no code change.

## Feature flags

A flag has a key (for example `reel_comments`), an on/off switch, an audience (everyone / learners / staff), a % rollout (stable per learner), platforms, a minimum app version and testers (phones that always get it). The app reads `GET /api/flags/` and the `flags` in `bootstrap/`. Manage flags in the CMS or Django admin.

## Endpoints

All under `/api/`.

| Method | Path | Use |
| --- | --- | --- |
| POST | `auth/otp/request/` `auth/otp/verify/` | Login (real or demo) |
| POST | `auth/refresh/` `auth/logout/` `auth/logout-all/` | Tokens |
| GET / PATCH / DELETE | `me/` | Profile (incl. `language`), delete account |
| GET | `bootstrap/?lang=ta` | Everything for the app, incl. `languages` and `flags` |
| GET | `languages/` `flags/` | Language list, flags for this person |
| GET | `courses/` `reels/` `videos/` `notes/` `exercises/` | Content (and `/<slug>/`) |
| POST | `reels/<slug>/like/` `share/` `quiz/` | Reel actions |
| GET / POST | `reels/<slug>/comments/` | Comments |
| GET / POST | `saved/` | My List |
| POST | `notes/<slug>/read/` `videos/<slug>/progress/` `lessons/<id>/done/` `exercises/<slug>/attempts/` | Progress, XP, streak |
| POST | `notifications/read/` | Mark read |

**CMS (staff only), under `cms/`:** `auth/login/`, `stats/`, `courses/`, `reels/`, `exercises/`, `videos/`, `notes/`, `notifications/`, `comments/`, `learners/`, `flags/`, `languages/`, `sms/` (provider switch), `auth-events/` (audit log), `options/`.

## Production

Set `DJANGO_ENV=production`. The server **refuses to start** without:
`DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY` (different from the secret key), `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL` (Postgres), `ADMIN_URL` (hidden admin path), and MSG91 or Message Central keys.

What production turns on:
- HTTPS redirect and HSTS for a year
- Secure cookies, no framing
- JSON-only API, strict CORS
- No OTP codes in responses or logs
- Console SMS blocked

Also set `REDIS_URL` so limits and lockouts are shared between servers, and `NUM_PROXIES` for your load balancer. `python manage.py check --deploy` passes with these set.

```bash
docker build -t curiomate-api backend/
docker run --env-file backend/.env -p 8000:8000 curiomate-api   # migrates, collects static, runs gunicorn
```

Store uploaded covers (`media/`) on persistent disk or S3.
