# Curiomate API (Django + DRF)

One API for the Curiomate mobile app (for people learning to code) and the CMS the team uses to make its lessons.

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

`seed_demo` is safe to run again. On a database you already have, it adds only what is missing, such as the 10 tech reels, and puts new reels at the top of the feed.

With `DEBUG` on, `/media/` answers byte-range requests, so reel videos play on iPhone and can be dragged to any point on Android.

Tests: `python manage.py test tests`.

## Apps

| App | Owns |
| --- | --- |
| `accounts` | Learner and staff profiles (name, stage, interests, language, XP, streak) and staff roles |
| `security` | Login for real users (SMS) and demo accounts, staff login, tokens, lockouts, audit log, security headers |
| `i18n` | Languages; English is required and the fallback |
| `flags` | Feature flags |
| `messaging` | In-app messages: popups, banners and full pages controlled from the CMS |
| `certificates` | Course certificates: designs, auto or manual release (with project review), PNG + PDF, public verify page |
| `cohorts` | Cohorts: a batch taking one course on set dates, join codes, live sessions, updates, private leaderboard |
| `ai_providers` | AI providers configured in the CMS (Claude, ChatGPT, DeepSeek, Grok, Gemini, Mistral, Groq, OpenRouter, any OpenAI-compatible): encrypted keys, priority failover, test button, usage log |
| `mentor` | The AI coding mentor: instructions, limits and screens from the CMS; learners' conversations |
| `bundles` | Interactive activities: HTML/CSS/JS uploaded or written in the CMS, served in a sandbox to the app's WebView |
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

## Staff roles (hierarchy)

| Role | Created by | Can do |
| --- | --- | --- |
| **Super admin** | Django admin / `createsuperuser` only | Everything in the CMS **and Django admin**. Creates Admins and below |
| **Admin** | Super admin or Admin | Whole CMS: content, comments, learners, flags, languages, SMS switch, login activity, team. Creates Admins, Content admins, Content viewers |
| **Content admin** | Super admin or Admin | Create / edit / delete content, moderate comments. No learners, settings or team |
| **Content viewer** | Super admin or Admin | Read-only: dashboard, content, comments |

Rules (in `accounts/roles.py`, enforced on every `/api/cms/` request by `cms/permissions.py`):
- Nobody can create, change or turn off a Super admin from the CMS, change their own role, or turn themselves off.
- New team members get a temporary password and must set their own before using the CMS.
- Changing a role, turning someone off or resetting a password signs them out everywhere.
- Django admin is for Super admins only.
- Learner phone numbers are hidden from content roles.

`seed_demo` adds one sample person per role: `manager@` (Admin), `content@` (Content admin), `viewer@` (Content viewer), all `@curiomate.app`, with the password printed or set by `CURIOMATE_STAFF_PASSWORD`.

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

Full guide: [docs/feature-flags.md](../docs/feature-flags.md).

A flag has a key (for example `reel_comments`), an on/off switch, an audience (everyone / learners / staff), a % rollout (stable per learner), platforms, a minimum app version and testers (phones that always get it). The app reads `GET /api/flags/` and the `flags` in `bootstrap/`. Manage flags in the CMS or Django admin.

## In-app messages

Show a popup, a top banner or a full page (like a "course finished" page) in the app without releasing a new version. Create them in the CMS (**In-app messages**) or Django admin.

- **When:** app opens, a screen opens (Home, Library, Reels, Practise, Settings, Notifications), a lesson / course / practice is finished, or the streak reaches N days.
- **Text:** English is required; other languages are optional and fall back to English field by field.
- **Who and how often:** everyone, signed-in learners or guests; platforms; minimum app version; start and end time; once per person, at most once a day, or every time.
- **Testers:** phone numbers that see the message even while it is off, marked "Test" in the app.
- **Button:** an app page (`/reels`, `/course/cpp`, `/exercise/sql`, …) or an `https://` link. Unknown app pages are refused.
- **Stats:** the app reports shown / clicked / dismissed; the CMS shows reach and tap rate.

The app gets messages in `bootstrap/` and from `GET /api/messages/` when it comes back to the foreground after 5 minutes.

## Interactive activities

An activity of type **Interactive** is web code (HTML, CSS, JS, images…) made in the CMS: written there, or uploaded as a .zip, a folder or files. The app opens it in a WebView on Android and iOS, and it reports back through `Curiomate.complete({score, total})`. Files are checked on upload and served with a sandbox policy so they can't reach anyone's login. Set `BUNDLE_BASE_URL` to serve them from their own domain in production. Full guide: [docs/interactive-activities.md](../docs/interactive-activities.md).

## Certificates

The team uploads a certificate design, places the learner name, course, date and ID on it, and picks it for a course. Each course is **auto release** (issued the moment every lesson is done) or **manual release** (the team reviews it in the CMS, optionally after the learner submits a project link). Certificates are drawn as PNG and PDF with the fonts in `certificates/fonts` (Tamil names included), and anyone can check one on the verify portal (`portal/`) at `<PUBLIC_SITE_URL>/c/<code>`. Full guide: [docs/certificates.md](../docs/certificates.md).

## Cohorts

A batch of learners taking one course together, with a join code, live sessions (the meeting link shows from 15 minutes before), team updates and a leaderboard that shows first names only. Full guide: [docs/cohorts.md](../docs/cohorts.md).

## AI mentor

A floating coding mentor in the app. The team writes its instructions and picks the AI provider in the CMS; keys are encrypted with `AI_KEYS_SECRET` (required in production) and providers fail over in priority order. Full guide: [docs/ai-mentor.md](../docs/ai-mentor.md).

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
| GET | `messages/` | In-app messages for this person (also in `bootstrap/`) |
| GET / POST | `cohorts/` `cohorts/join/` | My cohorts; join with `{code}` |
| GET / POST | `cohorts/<id>/` `cohorts/<id>/leave/` | A cohort (members only): sessions, updates, leaderboard; leave |
| GET | `mentor/` | Is the mentor on, its name, greeting, starter questions, screens, questions left today |
| POST | `mentor/chat/` | `{message, conversation?, context?}` → the mentor's answer |
| GET / DELETE | `mentor/conversations/` `mentor/conversations/<id>/` | Earlier chats |
| GET | `certificates/` | My certificates and their status |
| POST | `certificates/<id>/project/` | `{url, note}`: send the project for review |
| GET | `certificates/verify/<code>/` | Is this certificate real? Public, used by the verify portal |
| GET | `bundles/<key>/<path>` | Interactive activity files (sandboxed); `bundles/sdk.js` is the bridge on its own |
| POST | `messages/<id>/events/` | `{kind: shown \| clicked \| dismissed}` |

**CMS (staff only), under `cms/`:** `auth/login/`, `me/` (my role and permissions), `me/password/`, `staff/` (team: add, change role, turn off, `reset-password/`), `stats/`, `courses/`, `reels/`, `exercises/`, `videos/`, `notes/`, `notifications/`, `comments/`, `learners/`, `flags/`, `messages/` (in-app messages with stats), `cohorts/` (+ `new_code/`, `members/`, `sessions/`, `posts/`), `mentor/` (instructions and limits), `ai-providers/` (+ `<id>/test/`), `ai-provider-kinds/`, `ai-usage/`, `certificate-designs/` (+ `<id>/preview/`), `certificate-rules/` (+ `<id>/backfill/`), `certificates/` (+ `approve/`, `reject/`, `revoke/`), `exercises/<id>/bundle/` (upload / write / download an Interactive activity's files), `languages/`, `sms/` (provider switch), `auth-events/` (audit log), `options/`.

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
