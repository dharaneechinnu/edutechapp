import os
"""Interactive activities: building bundles safely, serving them in a sandbox, and finishing them in the app."""

import io
import shutil
import tempfile
import zipfile

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from bundles.models import ActivityBundle
from content.models import ExerciseSet
from tests.test_roles import PW, make

MEDIA = tempfile.mkdtemp(prefix="bundles-test-")


def zip_of(files: dict[str, bytes | str], big: dict[str, int] | None = None) -> SimpleUploadedFile:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for path, data in files.items():
            z.writestr(path, data)
        for path, size in (big or {}).items():
            z.writestr(path, b"\0" * size)
    return SimpleUploadedFile("activity.zip", buf.getvalue(), content_type="application/zip")


@override_settings(MEDIA_ROOT=MEDIA, OTP_DEMO=True)
class BundleTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.editor = make("maker@x.io", CONTENT_ADMIN)
        cls.viewer = make("looker@x.io", CONTENT_VIEWER)

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.cms = self.staff(self.editor)
        r = self.cms.post("/api/cms/exercises/", {"slug": "drag-sort", "title": "Sort the planets", "type": "web", "xp": 30, "is_published": True}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.ex = ExerciseSet.objects.get(slug="drag-sort")
        self.up = f"/api/cms/exercises/{self.ex.id}/bundle/"

    def staff(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    def learner(self, phone="9876543210"):
        c = APIClient()
        code = c.post("/api/auth/otp/request/", {"phone": phone}, format="json").data["debug_code"]
        r = c.post("/api/auth/otp/verify/", {"phone": phone, "code": code}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    def path_of(self, url):
        return url.split("testserver", 1)[-1]

    # ---------- building ----------

    def test_uploaded_page_gets_the_bridge_and_a_sandbox(self):
        z = zip_of({"index.html": "<h1>Hi</h1><button id=b>Done</button><link rel=stylesheet href=style.css>", "style.css": "h1{color:red}", "script.js": "b.onclick=()=>Curiomate.complete({score:1,total:1})"})
        r = self.cms.post(self.up, {"zip": z}, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)
        info = r.data["bundle"]
        self.assertEqual((info["source"], info["files"], info["version"]), ("upload", 3, 1))
        page = APIClient().get(self.path_of(info["url"]))
        self.assertEqual(page.status_code, 200)
        html = page.content.decode()
        self.assertIn('<script src="__curiomate.js"></script>', html)
        self.assertIn("style.css", html)
        self.assertTrue(page["Content-Security-Policy"].startswith("sandbox allow-scripts"), "no allow-same-origin: no access to tokens")
        self.assertNotIn("allow-same-origin", page["Content-Security-Policy"])
        self.assertEqual(page["Access-Control-Allow-Origin"], "*")
        self.assertNotIn("X-Frame-Options", page, "the CMS preview shows it in a frame")
        base = self.path_of(info["url"]).rsplit("/", 1)[0]
        self.assertIn("window.Curiomate", APIClient().get(f"{base}/__curiomate.js").content.decode())
        self.assertEqual(APIClient().get(f"{base}/style.css")["Content-Type"], "text/css; charset=utf-8")

    def test_zip_with_a_top_folder_and_nested_pages(self):
        z = zip_of({"game/index.html": "<html><head><title>x</title></head><body>hi</body></html>", "game/levels/two.html": "<p>2</p>", "game/img/a.png": b"\x89PNG", "__MACOSX/._x": "junk", "game/.DS_Store": "junk"})
        r = self.cms.post(self.up, {"zip": z}, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(sorted(r.data["bundle"]["paths"]), ["img/a.png", "index.html", "levels/two.html"])
        base = self.path_of(r.data["bundle"]["url"]).rsplit("/", 1)[0]
        self.assertIn('<head><script src="__curiomate.js"></script>', APIClient().get(f"{base}/index.html").content.decode())
        self.assertIn('<script src="../__curiomate.js"></script>', APIClient().get(f"{base}/levels/two.html").content.decode())

    def test_folder_upload_keeps_sub_folders(self):
        files = [SimpleUploadedFile("index.html", b"<p>x</p>"), SimpleUploadedFile("app.js", b"1"), SimpleUploadedFile("a.css", b"p{}")]
        r = self.cms.post(self.up, {"files": files, "paths": ["quiz/index.html", "quiz/js/app.js", "quiz/css/a.css"]}, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(sorted(r.data["bundle"]["paths"]), ["css/a.css", "index.html", "js/app.js"])

    def test_bad_bundles_are_refused(self):
        cases = {
            "no index": zip_of({"main.html": "<p>"}),
            "escape": zip_of({"index.html": "x", "../../etc/evil.js": "x"}),
            "absolute": zip_of({"index.html": "x", "/etc/evil.js": "x"}),
            "exe": zip_of({"index.html": "x", "setup.exe": "x"}),
            "python": zip_of({"index.html": "x", "run.py": "x"}),
            "bomb": zip_of({"index.html": "x"}, big={"big.json": 31 * 1024 * 1024}),
            "not a zip": SimpleUploadedFile("a.zip", b"hello"),
        }
        for name, z in cases.items():
            r = self.cms.post(self.up, {"zip": z}, format="multipart")
            self.assertEqual(r.status_code, 400, name)
            self.assertTrue(r.data["detail"], name)
        self.assertFalse(ActivityBundle.objects.exists())

    def test_new_upload_replaces_files_and_url(self):
        first = self.cms.post(self.up, {"zip": zip_of({"index.html": "<p>v1</p>"})}, format="multipart").data["bundle"]
        second = self.cms.post(self.up, {"zip": zip_of({"index.html": "<p>v2</p>"})}, format="multipart").data["bundle"]
        self.assertEqual(second["version"], 2)
        self.assertNotEqual(first["url"], second["url"])
        self.assertEqual(APIClient().get(self.path_of(first["url"])).status_code, 404, "old version is gone")
        self.assertIn("v2", APIClient().get(self.path_of(second["url"])).content.decode())

    def test_only_listed_files_are_served(self):
        url = self.cms.post(self.up, {"zip": zip_of({"index.html": "<p>x</p>"})}, format="multipart").data["bundle"]["url"]
        base = self.path_of(url).rsplit("/", 1)[0]
        for bad in ("missing.js", "../../../config/settings/base.py", "%2e%2e/secret"):
            self.assertEqual(APIClient().get(f"{base}/{bad}").status_code, 404, bad)
        self.assertEqual(APIClient().get("/api/bundles/nope/index.html").status_code, 404)

    def test_writing_code_in_the_cms_is_gone(self):
        r = self.cms.post(self.up, {"html": "<p>x</p>", "css": "", "js": ""}, format="json")
        self.assertEqual(r.status_code, 415, "only files can be uploaded")

    def test_files_are_not_left_behind_when_the_database_write_fails(self):
        import os
        from unittest import mock
        from django.core.files.storage import default_storage

        def stored():
            root = default_storage.path("bundles")
            return sum(len(names) for _, _, names in os.walk(root)) if os.path.isdir(root) else 0

        before = stored()
        with mock.patch("bundles.builder.ActivityBundle.objects.create", side_effect=RuntimeError("db down")):
            r = self.cms.post(self.up, {"zip": zip_of({"index.html": "<p>x</p>"})}, format="multipart")
        self.assertEqual(r.status_code, 500)
        self.assertEqual(stored(), before)

    def test_roles_and_types(self):
        viewer = self.staff(self.viewer)
        self.assertEqual(viewer.post(self.up, {"zip": zip_of({"index.html": "<p>x</p>"})}, format="multipart").status_code, 403)
        self.assertEqual(viewer.get(self.up).status_code, 200)
        quiz = ExerciseSet.objects.get(slug="cpp")
        self.assertEqual(self.cms.post(f"/api/cms/exercises/{quiz.id}/bundle/", {"zip": zip_of({"index.html": "<p>x</p>"})}, format="multipart").status_code, 400)
        r = self.cms.post("/api/cms/exercises/", {"slug": "q2", "title": "Quiz", "type": "quiz"}, format="json")
        self.assertIn("questions", r.data, "quizzes still need questions")

    # ---------- the app ----------

    def test_app_gets_it_once_uploaded_and_xp_is_for_finishing_once(self):
        ids = lambda: {e["id"]: e for e in APIClient().get("/api/bootstrap/").data["exercises"]}  # noqa: E731
        self.assertNotIn("drag-sort", ids(), "hidden until it has files")
        self.cms.post(self.up, {"zip": zip_of({"index.html": "<p>x</p>"})}, format="multipart")
        ex = ids()["drag-sort"]
        self.assertEqual((ex["type"], ex["questions"]), ("web", []))
        self.assertTrue(ex["bundle_url"].endswith("/index.html"))
        c = self.learner()
        r = c.post("/api/exercises/drag-sort/attempts/", {"score": 4, "total": 5, "seconds": 40}, format="json")
        self.assertEqual((r.status_code, r.data["xp_earned"]), (200, 30))
        r = c.post("/api/exercises/drag-sort/attempts/", {"score": 5, "total": 5}, format="json")
        self.assertEqual(r.data["xp_earned"], 0, "XP only the first time")
        self.assertEqual(c.post("/api/exercises/drag-sort/attempts/", {"score": 6, "total": 5}, format="json").status_code, 400)
        stats = self.cms.get("/api/cms/exercises/").data
        row = next(e for e in (stats["results"] if isinstance(stats, dict) else stats) if e["slug"] == "drag-sort")
        self.assertEqual(row["stats"]["attempts"], 2)
        self.assertEqual(row["bundle"]["version"], 1)
