"""A missing table (migrations not run) answers 503 with a clear message, not a crash page."""

from django.db import IntegrityError, OperationalError, ProgrammingError
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
from django.urls import path

from config.schema_guard import SchemaGuardMiddleware, is_schema_error


class Detect(SimpleTestCase):
    def test_signs(self):
        self.assertTrue(is_schema_error(OperationalError("no such table: engagement_reelview")))
        self.assertTrue(is_schema_error(OperationalError("no such column: accounts_user.access")))
        self.assertTrue(is_schema_error(ProgrammingError('relation "engagement_reelview" does not exist')))

    def test_other_errors_are_left_alone(self):
        self.assertFalse(is_schema_error(OperationalError("database is locked")))
        self.assertFalse(is_schema_error(IntegrityError("UNIQUE constraint failed")))
        self.assertFalse(is_schema_error(ValueError("no such table")))


class Middleware(SimpleTestCase):
    def setUp(self):
        self.mw = SchemaGuardMiddleware(lambda r: None)
        self.rf = RequestFactory()

    @override_settings(DEBUG=True)
    def test_api_request_gets_503_with_fix_in_debug(self):
        r = self.mw.process_exception(self.rf.get("/api/cms/reels/"), OperationalError("no such table: engagement_reelview"))
        self.assertEqual(r.status_code, 503)
        self.assertIn(b"python manage.py migrate", r.content)
        self.assertIn(b"migrations_pending", r.content)

    @override_settings(DEBUG=False)
    def test_production_message_hides_the_sql_error(self):
        r = self.mw.process_exception(self.rf.get("/api/reels/r1/view/"), OperationalError("no such table: engagement_reelview"))
        self.assertEqual(r.status_code, 503)
        self.assertNotIn(b"engagement_reelview", r.content)

    def test_non_api_and_other_errors_pass_through(self):
        self.assertIsNone(self.mw.process_exception(self.rf.get("/admin/"), OperationalError("no such table: x")))
        self.assertIsNone(self.mw.process_exception(self.rf.get("/api/x/"), OperationalError("database is locked")))


def _missing_table_view(_request):
    raise OperationalError("no such table: engagement_reelview")


urlpatterns = [path("api/boom/", _missing_table_view)]


@override_settings(ROOT_URLCONF=__name__)
class EndToEnd(TestCase):
    def test_view_hitting_a_missing_table_returns_503(self):
        r = self.client.get("/api/boom/")
        self.assertEqual(r.status_code, 503)
        self.assertEqual(r.json()["code"], "migrations_pending")
