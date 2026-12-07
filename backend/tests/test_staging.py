"""Staging settings load in a fresh interpreter with only what deploy.sh writes, and stay strict."""

import os
import subprocess
import sys
from pathlib import Path

from django.test import SimpleTestCase

BACKEND = Path(__file__).resolve().parent.parent
ENV = {
    "DJANGO_ENV": "staging",
    "DJANGO_SECRET_KEY": "s" * 50,
    "JWT_SIGNING_KEY": "j" * 50,
    "AI_KEYS_SECRET": "a" * 40,
    "DATABASE_URL": "postgres://u:p@db:5432/curiomate",
    "DJANGO_ALLOWED_HOSTS": "1-2-3-4.sslip.io,verify.1-2-3-4.sslip.io",
    "CSRF_TRUSTED_ORIGINS": "https://1-2-3-4.sslip.io",
    "PUBLIC_SITE_URL": "https://verify.1-2-3-4.sslip.io",
    "ADMIN_URL": "team-abc/",
}
PROBE = (
    "import django,os;os.environ.setdefault('DJANGO_SETTINGS_MODULE','config.settings');django.setup();"
    "from django.conf import settings as s;"
    "print(s.DEBUG, s.OTP_DEMO, s.SECURE_SSL_REDIRECT, s.DATABASES['default']['ENGINE'].rsplit('.',1)[-1], s.ADMIN_URL)"
)


def run(env):
    base = {k: v for k, v in os.environ.items() if k not in ENV and not k.startswith(("MSG91", "MESSAGECENTRAL"))}
    return subprocess.run([sys.executable, "-c", PROBE], cwd=BACKEND, env={**base, **env}, capture_output=True, text=True)


class StagingSettingsTests(SimpleTestCase):
    def test_loads_without_sms_keys(self):
        r = run(ENV)
        self.assertEqual(r.returncode, 0, r.stderr[-500:])
        self.assertEqual(r.stdout.split(), ["False", "False", "True", "postgresql", "team-abc/"])

    def test_refuses_to_start_without_secrets(self):
        for missing in ("DJANGO_SECRET_KEY", "DATABASE_URL", "DJANGO_ALLOWED_HOSTS", "AI_KEYS_SECRET"):
            env = {k: v for k, v in ENV.items() if k != missing}
            self.assertNotEqual(run(env).returncode, 0, f"started without {missing}")

    def test_production_still_requires_sms_keys(self):
        self.assertNotEqual(run({**ENV, "DJANGO_ENV": "production"}).returncode, 0)
