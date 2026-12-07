"""Reel watch tracking (POST /api/reels/<slug>/view/) and the CMS reels analytics."""

import os

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from content.models import Reel
from engagement.models import ReelView

STAFF_PW = "Views-pass-123"


class ReelViews(TestCase):
    @classmethod
    def setUpTestData(cls):
        with open(os.devnull, "w") as quiet:
            call_command("seed_demo", stdout=quiet, stderr=quiet)
        cls.learner = User.objects.create_user(phone="9300000001", name="Viewer")
        User.objects.create_user(phone="9300000002", password=STAFF_PW, email="views@curiomate.app", name="views", role="super_admin", is_staff=True, is_superuser=True)
        cls.reel = Reel.objects.filter(is_published=True).first()

    def url(self, reel=None):
        return f"/api/reels/{(reel or self.reel).slug}/view/"

    def test_signed_out_view_is_counted_by_device(self):
        r = APIClient().post(self.url(), {"watched_ms": 4000, "duration_ms": 30000}, format="json", HTTP_X_DEVICE_ID="dev-1")
        self.assertEqual(r.status_code, 201)
        v = ReelView.objects.get()
        self.assertIsNone(v.user)
        self.assertEqual(v.device, "dev-1")
        self.assertFalse(v.completed)

    def test_signed_in_view_and_completion(self):
        c = APIClient()
        c.force_authenticate(self.learner)
        self.assertEqual(c.post(self.url(), {"watched_ms": 29000, "duration_ms": 30000}, format="json").status_code, 201)
        v = ReelView.objects.get()
        self.assertEqual(v.user, self.learner)
        self.assertTrue(v.completed, "90% or more of the reel counts as completed")

    def test_short_or_bad_watches_are_not_stored(self):
        c = APIClient()
        self.assertEqual(c.post(self.url(), {"watched_ms": 400}, format="json").status_code, 204)
        self.assertEqual(c.post(self.url(), {"watched_ms": "abc"}, format="json").status_code, 204)
        self.assertEqual(ReelView.objects.count(), 0)

    def test_watch_time_is_capped(self):
        APIClient().post(self.url(), {"watched_ms": 10**9}, format="json")
        self.assertEqual(ReelView.objects.get().watched_ms, 30 * 60 * 1000)

    def test_hidden_reel_is_404(self):
        hidden = Reel.objects.filter(is_published=True).last()
        hidden.is_published = False
        hidden.save()
        self.assertEqual(APIClient().post(self.url(hidden), {"watched_ms": 5000}, format="json").status_code, 404)

    def test_cms_list_and_analytics(self):
        app = APIClient()
        for ms in (5000, 30000):
            app.post(self.url(), {"watched_ms": ms, "duration_ms": 30000}, format="json", HTTP_X_DEVICE_ID=f"d{ms}")
        cms = APIClient()
        tok = cms.post("/api/cms/auth/login/", {"username": "views", "password": STAFF_PW}, format="json").json()["access"]
        cms.credentials(HTTP_AUTHORIZATION=f"Bearer {tok}")

        rows = cms.get("/api/cms/reels/?sort=views").json()
        self.assertEqual(rows[0]["slug"], self.reel.slug, "sort=views puts the watched reel first")
        self.assertEqual(rows[0]["stats"]["views"], 2)
        self.assertEqual(rows[0]["stats"]["completed"], 1)

        a = cms.get("/api/cms/reels/analytics/?days=7").json()
        self.assertEqual(len(a["days"]), 7)
        self.assertEqual(a["totals"]["views"], 2)
        self.assertEqual(a["period"]["viewers"], 2)
        self.assertEqual(a["period"]["completion"], 50)
        self.assertEqual(a["series"]["views"][-1], 2)
        self.assertEqual(a["top"][0]["slug"], self.reel.slug)
        self.assertEqual(APIClient().get("/api/cms/reels/analytics/").status_code, 401)


class CourseReorder(TestCase):
    @classmethod
    def setUpTestData(cls):
        with open(os.devnull, "w") as quiet:
            call_command("seed_demo", stdout=quiet, stderr=quiet)
        User.objects.create_user(phone="9300000003", password=STAFF_PW, email="order@curiomate.app", name="order", role="super_admin", is_staff=True, is_superuser=True)

    def setUp(self):
        self.cms = APIClient()
        tok = self.cms.post("/api/cms/auth/login/", {"username": "order", "password": STAFF_PW}, format="json").json()["access"]
        self.cms.credentials(HTTP_AUTHORIZATION=f"Bearer {tok}")

    def test_reorder_sets_app_order(self):
        from content.models import Course

        slugs = list(Course.objects.values_list("slug", flat=True))[::-1]
        r = self.cms.post("/api/cms/courses/reorder/", {"slugs": slugs}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(list(Course.objects.order_by("order").values_list("slug", flat=True)), slugs)

    def test_reorder_needs_every_course_once(self):
        from content.models import Course

        slugs = list(Course.objects.values_list("slug", flat=True))
        self.assertEqual(self.cms.post("/api/cms/courses/reorder/", {"slugs": slugs[1:]}, format="json").status_code, 400)
        self.assertEqual(self.cms.post("/api/cms/courses/reorder/", {"slugs": slugs + slugs[:1]}, format="json").status_code, 400)
        self.assertEqual(self.cms.post("/api/cms/courses/reorder/", {"slugs": "x"}, format="json").status_code, 400)


class MediaUpload(TestCase):
    @classmethod
    def setUpTestData(cls):
        User.objects.create_user(phone="9300000004", password=STAFF_PW, email="up@curiomate.app", name="up", role="super_admin", is_staff=True, is_superuser=True)

    def setUp(self):
        import tempfile

        from django.test import override_settings

        self.tmp = tempfile.TemporaryDirectory()
        self.media = override_settings(MEDIA_ROOT=self.tmp.name)
        self.media.enable()
        self.cms = APIClient()
        tok = self.cms.post("/api/cms/auth/login/", {"username": "up", "password": STAFF_PW}, format="json").json()["access"]
        self.cms.credentials(HTTP_AUTHORIZATION=f"Bearer {tok}")

    def tearDown(self):
        self.media.disable()
        self.tmp.cleanup()

    def file(self, name, ctype, size=1024):
        from django.core.files.uploadedfile import SimpleUploadedFile

        return SimpleUploadedFile(name, b"\0" * size, content_type=ctype)

    def test_video_upload_returns_media_path(self):
        r = self.cms.post("/api/cms/uploads/", {"kind": "video", "file": self.file("clip.mp4", "video/mp4")}, format="multipart")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertTrue(r.json()["path"].startswith("/media/uploads/videos/"))
        self.assertTrue(r.json()["path"].endswith(".mp4"))

    def test_wrong_type_and_no_file_are_refused(self):
        self.assertEqual(self.cms.post("/api/cms/uploads/", {"kind": "video", "file": self.file("x.exe", "application/octet-stream")}, format="multipart").status_code, 400)
        self.assertEqual(self.cms.post("/api/cms/uploads/", {"kind": "video", "file": self.file("x.mp4", "text/html")}, format="multipart").status_code, 400)
        self.assertEqual(self.cms.post("/api/cms/uploads/", {"kind": "video"}, format="multipart").status_code, 400)
        self.assertEqual(self.cms.post("/api/cms/uploads/", {"kind": "zip", "file": self.file("a.mp4", "video/mp4")}, format="multipart").status_code, 400)

    def test_needs_staff(self):
        self.assertEqual(APIClient().post("/api/cms/uploads/", {"kind": "video", "file": self.file("a.mp4", "video/mp4")}, format="multipart").status_code, 401)
