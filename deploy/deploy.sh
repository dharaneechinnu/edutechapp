#!/usr/bin/env sh
# Put Curiomate on this server for testing app builds. Run it again any time to update.
#
#   ./deploy.sh                      # uses https://<this server's IP>.sslip.io (no domain needed)
#   ./deploy.sh api.example.com      # or your own domain (point its DNS at this server first)
#
# Needs: Docker with the compose plugin, and ports 80 and 443 open.
set -eu
cd "$(dirname "$0")"

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
rand() { LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c "$1"; }

command -v docker >/dev/null || { echo "Install Docker first: https://docs.docker.com/engine/install/"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Install the Docker compose plugin."; exit 1; }

if [ ! -f .env ]; then
  DOMAIN="${1:-}"
  if [ -z "$DOMAIN" ]; then
    IP="$(curl -fsS https://api.ipify.org || true)"
    [ -n "$IP" ] || { echo "Couldn't find this server's public IP. Run: ./deploy.sh <your-domain>"; exit 1; }
    DOMAIN="$(echo "$IP" | tr . -).sslip.io"
  fi
  ADMIN_PASSWORD="$(rand 20)"
  say "First run: writing .env for https://$DOMAIN"
  umask 077
  cat > .env <<ENV
# Written by deploy.sh. Keep this file private: it holds the server's secrets.
DOMAIN=$DOMAIN
DJANGO_ENV=staging
DJANGO_SECRET_KEY=$(rand 60)
JWT_SIGNING_KEY=$(rand 60)
AI_KEYS_SECRET=$(rand 48)
POSTGRES_PASSWORD=$(rand 32)
DJANGO_ALLOWED_HOSTS=$DOMAIN,verify.$DOMAIN
CSRF_TRUSTED_ORIGINS=https://$DOMAIN
CORS_ALLOWED_ORIGINS=https://$DOMAIN,https://verify.$DOMAIN
PUBLIC_SITE_URL=https://verify.$DOMAIN
ADMIN_URL=team-$(rand 8 | tr 'A-Z' 'a-z')/
NUM_PROXIES=1
CURIOMATE_ADMIN_EMAIL=admin@curiomate.app
CURIOMATE_ADMIN_PASSWORD=$ADMIN_PASSWORD
# Optional: let real phone numbers sign in (demo accounts work without these)
# MSG91_AUTH_KEY=
# MSG91_TEMPLATE_ID=
ENV
  FIRST=1
else
  FIRST=0
fi
DOMAIN="$(grep '^DOMAIN=' .env | cut -d= -f2)"

say "Building and starting (the first build takes a few minutes)"
docker compose up -d --build

say "Waiting for the API"
i=0
# Ask inside the container, with the public host name: Django only answers for its own domain.
until docker compose exec -T api python -c "import urllib.request as u;u.urlopen(u.Request('http://localhost:8000/api/health/',headers={'Host':'$DOMAIN'}))" >/dev/null 2>&1; do
  i=$((i + 1)); [ "$i" -gt 60 ] && { docker compose logs --tail=50 api; echo "The API didn't start. Logs above."; exit 1; }
  sleep 3
done

if [ "$FIRST" = 1 ]; then
  say "Adding demo content, the CMS admin and demo logins"
  # Kept in deploy/.logins (private) so later runs can show the logins again.
  (umask 077 && docker compose exec -T api python manage.py seed_demo | tee .logins)
fi

ADMIN_URL="$(grep '^ADMIN_URL=' .env | cut -d= -f2)"
say "Curiomate is running"
cat <<INFO
  App API (use in the app build):  https://$DOMAIN
  CMS:                             https://$DOMAIN
  Certificate check:               https://verify.$DOMAIN
  Django admin:                    https://$DOMAIN/$ADMIN_URL
  Health:                          https://$DOMAIN/api/health/

  Logins (CMS, team, demo learners) are in deploy/.logins.
  Demo learner in the app: 90000 00001 with code 123456 (6 digits on a server).
  Store-review demo: 90000 00002 with any code.

  Build the Android test app against this server, from the repo root:
    npx eas-cli@latest env:set --name EXPO_PUBLIC_API_URL --value https://$DOMAIN --environment preview --visibility plaintext
    npx eas-cli@latest build -p android --profile preview
INFO
