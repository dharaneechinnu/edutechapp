# Test server

Put the backend, the CMS and the certificate portal on your own server, then build the Android app against it to test on real phones.

**Everything runs on one Linux server with Docker:**

| Part | What it is |
| --- | --- |
| `api` | Django API (gunicorn), the image in `backend/Dockerfile` |
| `db` | Postgres 16 |
| `redis` | Shared rate limits and lockouts |
| `web` | Caddy: automatic HTTPS, the CMS, the certificate portal and uploaded files |

The server runs in **staging** mode (`DJANGO_ENV=staging`). It has production's security: HTTPS only, Postgres, a hidden admin path, separate signing keys, and codes never returned by the API. Two things differ:

- **No SMS keys needed:** testers sign in with demo accounts, which have fixed codes.
- **HSTS lasts one hour, not a year,** because staging addresses change.

## 1. Get a server

Any VPS works, for example DigitalOcean, Hetzner, AWS Lightsail or a Hostinger VPS.

- **Size:** 2 GB RAM is enough.
- **OS:** Ubuntu 22.04 or 24.04.
- **Ports:** open 22 (SSH), 80 and 443.

You don't need a domain. The script uses `<your-ip>.sslip.io`, a free name that points at any IP, and gets a real HTTPS certificate for it. To use your own domain instead, point its DNS (an A record) at the server first.

## 2. Install Docker and deploy

```bash
ssh root@<server-ip>
curl -fsSL https://get.docker.com | sh            # Docker + compose plugin
git clone https://github.com/dharaneechinnu/edutechapp.git   # private repo: sign in with a GitHub token
cd edutechapp/deploy
./deploy.sh                       # or: ./deploy.sh api.yourdomain.com
```

**The first run:**
1. Writes `deploy/.env` with new random secrets. Keep it private; it's never committed.
2. Builds the images. This takes about 5 minutes.
3. Starts everything.
4. Loads the demo courses, reels, activities, the CMS admin and the demo logins. These are saved in `deploy/.logins`.

At the end it prints the addresses:

```
App API (use in the app build):  https://203-0-113-7.sslip.io
CMS:                             https://203-0-113-7.sslip.io
Certificate check:               https://verify.203-0-113-7.sslip.io
Django admin:                    https://203-0-113-7.sslip.io/team-xxxxxxxx/
```

**Updating:** `git pull && ./deploy.sh`. It rebuilds and restarts, and keeps the database and uploads (they live in Docker volumes).

## 3. Build the Android app against it

From `mobile-app/` on your computer, with an [Expo account](https://expo.dev/signup):

```bash
cd mobile-app
npx eas-cli@latest login
npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value https://203-0-113-7.sslip.io --environment preview --visibility plaintext
npx eas-cli@latest build -p android --profile preview
```

How it works:

- The `preview` profile in `mobile-app/eas.json` builds an installable `.apk` (internal distribution) and reads the `preview` environment.
- Setting the address in your shell doesn't work: EAS cloud builds don't see your computer's environment. Use `env:set` as above.
- When the build finishes, EAS shows a link and a QR code. Open it on the phone to install.

## 4. Sign in on the phone

| Who | Number | Code |
| --- | --- | --- |
| Demo learner, with progress, a cohort and a certificate | 90000 00001 | `123456` |
| Store review account | 90000 00002 | any 6 digits |

Codes are 6 digits on a server; on your laptop they are 4. To let real phone numbers sign in, add MSG91 or Message Central keys to `deploy/.env` (see `backend/.env.example`) and run `./deploy.sh` again.

## Everyday commands

Run these in `deploy/`:

| Task | Command |
| --- | --- |
| See what's running | `docker compose ps` |
| API logs | `docker compose logs -f api` |
| Django shell | `docker compose exec api python manage.py shell` |
| Back up the database | `docker compose exec db pg_dump -U curiomate curiomate > backup.sql` |
| Stop everything | `docker compose down` (data is kept) |
| Start again from nothing | `docker compose down -v && rm .env .logins && ./deploy.sh` |

## Before going live

This setup is for testing. For production:

- Use `DJANGO_ENV=production` with real SMS keys.
- Use your own domains.
- Use a managed Postgres with backups.
- Store `media/` on S3 or persistent disk.
- Don't run `seed_demo`: it creates logins with known codes.

See the deploy section of `backend/README.md`.
