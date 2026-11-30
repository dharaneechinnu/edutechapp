# Curiomate API (Django + DRF)

One API for the mobile app and the CMS.

## Run it

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo         # sample content + admin login + demo activity
python manage.py runserver 0.0.0.0:8000
```

`seed_demo` prints the CMS login. Set your own with `CURIOMATE_ADMIN_EMAIL` and `CURIOMATE_ADMIN_PASSWORD` before running it.

Tests: `python manage.py test tests`

## Settings

Copy `.env.example` to `.env`. Everything has a safe default for local use.

| Setting | What it does |
| --- | --- |
| `DJANGO_DEBUG` | `1` for local work, `0` in production |
| `DJANGO_SECRET_KEY` | Required when `DJANGO_DEBUG=0` |
| `DATABASE_URL` | Default is SQLite. Example Postgres: `postgres://user:pass@host:5432/curiomate` |
| `CORS_ALLOWED_ORIGINS` | CMS web address(es). With debug on and this unset, any origin is allowed |
| `OTP_DEMO` | `1` = the code is printed in the server log and sent back to the app (no SMS). Set `0` once SMS is connected |

## Login

- **App:** phone + 4-digit OTP, then JWT tokens. New numbers get an account automatically.
- **CMS:** staff email + password, then the same JWT tokens.
- **SMS:** not connected yet. Plug a provider (MSG91, Twilio…) into `accounts/views.py` → `OtpRequestView`.

## Endpoints

All under `/api/`.

**App**

| Method | Path | Use |
| --- | --- | --- |
| POST | `auth/otp/request/` | Send code `{phone}` |
| POST | `auth/otp/verify/` | Check code `{phone, code}` → tokens |
| POST | `auth/refresh/` | New access token |
| GET / PATCH / DELETE | `me/` | Profile, delete account |
| GET | `bootstrap/` | Everything for the app in one call |
| GET | `courses/` `reels/` `videos/` `notes/` `exercises/` | Content lists (and `/<slug>/`) |
| POST | `reels/<slug>/like/` | `{liked: true/false}` |
| POST | `reels/<slug>/share/` | Count a share |
| POST | `reels/<slug>/quiz/` | `{answer}` → XP once |
| GET / POST | `reels/<slug>/comments/` | List / add `{text}` |
| DELETE | `comments/<id>/` | Delete own comment |
| GET / POST | `saved/` | My List `{key: "r:r1", saved}` |
| POST | `notes/<slug>/read/` | Mark read → XP |
| POST | `videos/<slug>/progress/` | `{percent}`; 100 completes the lesson |
| POST | `lessons/<id>/done/` | Complete a lesson |
| POST | `exercises/<slug>/attempts/` | `{score, total, seconds}` → XP, streak |
| POST | `notifications/read/` | `{ids: [...]}` or `{all: true}` |

**CMS (staff only):** `cms/`

| Path | Use |
| --- | --- |
| `auth/login/` | Email + password |
| `stats/?days=14` | Dashboard totals, daily likes / shares / comments, top reels |
| `courses/` `reels/` `exercises/` `videos/` `notes/` `notifications/` | Create, edit, delete. Each item includes its likes, shares, comments, learners |
| `comments/` | List, hide (`PATCH {is_hidden}`), delete |
| `learners/` | List, turn an account on or off |
| `options/` | Small lists for form pickers |

Django's built-in admin is also at `/admin/`.

## Going live

Set `DJANGO_DEBUG=0`, a strong `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL` (Postgres) and `CORS_ALLOWED_ORIGINS`. Run `python manage.py collectstatic`, then serve with gunicorn behind HTTPS. Store uploaded covers (`media/`) on persistent disk or S3.
