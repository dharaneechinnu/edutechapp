"""GET /api/health/ says whether the API can really serve: database, migrations, cache."""

from unittest import mock

from django.test import TestCase, override_settings

from config import health


class Health(TestCase):
    def test_all_good(self):
        r = self.client.get("/api/health/")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertTrue(body["ok"])
        self.assertEqual(body["service"], "curiomate-api")
        self.assertEqual(set(body["checks"]), {"database", "migrations", "cache"})
        self.assertEqual(body["checks"]["migrations"]["pending"], 0)

    @override_settings(DEBUG=True)
    def test_pending_migration_is_503_and_named_in_debug(self):
        fake = [(mock.Mock(app_label="engagement"), False)]
        fake[0][0].name = "0002_reel_views"
        with mock.patch.object(health.MigrationExecutor, "migration_plan", return_value=fake):
            r = self.client.get("/api/health/")
        self.assertEqual(r.status_code, 503)
        m = r.json()["checks"]["migrations"]
        self.assertFalse(m["ok"])
        self.assertEqual(m["pending"], 1)
        self.assertEqual(m["names"], ["engagement.0002_reel_views"])
        self.assertEqual(m["fix"], "python manage.py migrate")

    @override_settings(DEBUG=False)
    def test_production_hides_migration_names(self):
        fake = [(mock.Mock(app_label="engagement"), False)]
        fake[0][0].name = "0002_reel_views"
        with mock.patch.object(health.MigrationExecutor, "migration_plan", return_value=fake):
            r = self.client.get("/api/health/")
        self.assertEqual(r.status_code, 503)
        self.assertNotIn("names", r.json()["checks"]["migrations"])

    def test_database_down_is_503_without_crashing(self):
        with mock.patch.dict(health.CHECKS, {"database": mock.Mock(side_effect=RuntimeError("db gone"))}):
            r = self.client.get("/api/health/")
        self.assertEqual(r.status_code, 503)
        checks = r.json()["checks"]
        self.assertFalse(checks["database"]["ok"])
        self.assertEqual(checks["migrations"]["error"], "database unavailable")
