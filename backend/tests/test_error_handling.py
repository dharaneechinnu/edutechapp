"""How the API answers when a request is wrong or something unplanned goes wrong: a clear message, never a bare 500."""

import logging
import os
import shutil
import tempfile

from django.core.management import call_command
from django.db import OperationalError
from django.http import Http404
from django.test import TestCase, override_settings
from django.urls import path
from rest_framework.response import Response
from rest_framework.test import APIClient
from rest_framework.views import APIView

from accounts.models import User
from accounts.roles import ADMIN
from bundles import builder
from bundles.models import ActivityBundle
from cohorts.models import Cohort
from content.models import Course, ExerciseSet
from tests.test_roles import PW, make

MEDIA = tempfile.mkdtemp(prefix="errors-")


class Boom(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        raise RuntimeError("something nobody planned for")


class MissingTable(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        raise OperationalError("no such table: engagement_reelview")


urlpatterns = [path("api/boom/", Boom.as_view()), path("api/missing-table/", MissingTable.as_view())]


@override_settings(MEDIA_ROOT=MEDIA, OTP_DEMO=True)
class Errors(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.learner = User.objects.create_user("9400000001", name="Errors learner")
        cls.admin = make("errors-admin@x.io", ADMIN)

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def app(self):
        c = APIClient()
        c.force_authenticate(self.learner)
        return c

    def cms(self):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": self.admin.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    # ---------- a JSON list where an object belongs ----------

    def test_a_json_list_is_a_400_on_the_learner_api(self):
        for url in ("/api/saved/", "/api/reels/r1/like/", "/api/reels/r1/quiz/", "/api/videos/v1/progress/", "/api/notifications/read/", "/api/cohorts/join/"):
            r = self.app().post(url, [], format="json")
            self.assertEqual(r.status_code, 400, (url, r.content))
            self.assertIn("JSON object", r.json()["detail"])

    def test_a_json_list_is_a_400_on_the_cms_api(self):
        for url in ("/api/cms/courses/reorder/", "/api/cms/courses/"):
            r = self.cms().post(url, [], format="json")
            self.assertEqual(r.status_code, 400, (url, r.content))
        r = self.cms().put("/api/cms/sms/", [], format="json")
        self.assertEqual(r.status_code, 400, r.content)

    def test_a_json_list_is_a_400_when_signing_out_too(self):
        self.assertEqual(self.app().post("/api/auth/logout/", [], format="json").status_code, 400)

    def test_normal_object_bodies_still_work(self):
        r = self.app().post("/api/saved/", {"key": "r:r1", "saved": True}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

    # ---------- deleting something that is in use ----------

    def test_deleting_a_course_a_cohort_uses_says_what_is_in_the_way(self):
        course = Course.objects.first()
        from datetime import date, timedelta

        Cohort.objects.create(name="Batch A", course=course, starts_on=date.today(), ends_on=date.today() + timedelta(days=5))
        r = self.cms().delete(f"/api/cms/courses/{course.id}/")
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn("1 cohort", r.json()["detail"])
        self.assertTrue(Course.objects.filter(pk=course.pk).exists(), "nothing was deleted")

    # ---------- the unexpected ----------

    @override_settings(ROOT_URLCONF=__name__, DEBUG=False)
    def test_an_unexpected_error_is_logged_with_a_reference_and_answered_as_json(self):
        with self.assertLogs("curiomate", level=logging.ERROR) as logs:
            r = APIClient().get("/api/boom/")
        self.assertEqual(r.status_code, 500)
        ref = r.json()["error_id"]
        self.assertRegex(ref, r"^[0-9a-f]{8}$")
        self.assertIn(ref, logs.output[0])
        self.assertIn("RuntimeError", logs.output[0])
        self.assertIn("GET /api/boom/", logs.output[0])
        self.assertNotIn("nobody planned", r.content.decode(), "the message for people never leaks the internal error text")

    @override_settings(ROOT_URLCONF=__name__, DEBUG=True)
    def test_in_development_the_debug_page_is_kept(self):
        client = APIClient()
        with self.assertRaises(RuntimeError):
            client.get("/api/boom/")

    @override_settings(ROOT_URLCONF=__name__, DEBUG=False)
    def test_a_database_that_needs_updating_still_says_so(self):
        r = APIClient().get("/api/missing-table/")
        self.assertEqual(r.status_code, 503)
        self.assertEqual(r.json()["code"], "migrations_pending")

    # ---------- files that went missing ----------

    def test_an_activity_file_that_is_gone_from_storage_is_a_404(self):
        ex = ExerciseSet.objects.create(slug="gone", title="Gone", type="web", is_published=True)
        bundle = builder.publish(ex, builder.Built(builder.from_code("<p>hi</p>", "", ""), "code", {}))
        shutil.rmtree(os.path.join(MEDIA, "bundles"), ignore_errors=True)
        self.assertEqual(ActivityBundle.objects.count(), 1)
        r = APIClient().get(f"/api/bundles/{bundle.key}/index.html")
        self.assertEqual(r.status_code, 404)
