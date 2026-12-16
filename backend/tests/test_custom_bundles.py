"""Custom bundles: the catalog of reusable templates (manifest.json), activities that use them, the app feed and finishing."""

import io
import json
import os
import shutil
import tempfile
import zipfile

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from bundles.models import CustomActivity, CustomBundle
from content.models import Activity, Course
from engagement.models import Attempt
from tests.test_roles import PW, make

MEDIA = tempfile.mkdtemp(prefix="custom-bundles-test-")

PAGE = (
    '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width"></head><body><div id="app"></div>'
    "<script src=main.js></script></body></html>"
)
MAIN = """
var hasSubmitted = false;
window.addEventListener("lms:init", function (e) { document.getElementById("app").textContent = LMSBridge.t("instructions"); });
window.addEventListener("lms:reset", function () { hasSubmitted = false; });
function done() { if (hasSubmitted) return; hasSubmitted = true; LMSBridge.submit({ rawScore: 80 }); }
LMSBridge.ready();
"""


def manifest(**over):
    m = {
        "id": "word-quiz",
        "version": "1.0.0",
        "entry": "index.html",
        "minPlayerVersion": "1.0.0",
        "name": "Word quiz",
        "description": "Pick the right word.",
        "tags": ["quiz"],
        "bundleTranslationKeys": ["submit_button"],
        "activityTranslationKeys": ["instructions"],
        "payloadSchema": {"type": "object", "properties": {"words": {"type": "array", "title": "Words"}}, "required": ["words"]},
        "sampleData": {"payload": {"words": ["a", "b"]}, "text": {"en": {"instructions": "Try it"}}},
    }
    m.update(over)
    return m


def bundle_zip(m=None, extra=None, top="") -> SimpleUploadedFile:
    files = {"manifest.json": json.dumps(m or manifest()), "index.html": PAGE, "main.js": MAIN, **(extra or {})}
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for path, data in files.items():
            z.writestr(top + path, data)
    return SimpleUploadedFile("bundle.zip", buf.getvalue(), content_type="application/zip")


@override_settings(MEDIA_ROOT=MEDIA, OTP_DEMO=True)
class CustomBundleTests(TestCase):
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

    def upload(self, z=None):
        r = self.cms.post("/api/cms/custom-bundles/", {"zip": z or bundle_zip()}, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def activity(self, bundle_id, **custom):
        body = {
            "slug": "words-1",
            "title": "Words round 1",
            "type": "custom",
            "xp": 25,
            "is_published": True,
            "custom": {"bundle": bundle_id, "text": {"en": {"instructions": "Pick the noun"}, "ta": {"instructions": "பெயர்ச்சொல்லைத் தேர்ந்தெடு"}}, "payload": {"words": ["dog", "run"]}, **custom},
        }
        return self.cms.post("/api/cms/activities/", body, format="json")

    @staticmethod
    def path_of(url):
        return url.split("testserver", 1)[-1]

    # ---------- the catalog ----------

    def test_upload_reads_the_manifest_and_serves_the_page_with_lmsbridge(self):
        b = self.upload()
        self.assertEqual((b["manifest_id"], b["version"], b["name"], b["files"]), ("word-quiz", "1.0.0", "Word quiz", 3))
        page = APIClient().get(self.path_of(b["url"]))
        self.assertEqual(page.status_code, 200)
        self.assertIn('<script src="__lms.js"></script>', page.content.decode())
        self.assertIn("sandbox allow-scripts", page["Content-Security-Policy"])
        self.assertNotIn("allow-same-origin", page["Content-Security-Policy"])
        sdk = APIClient().get(self.path_of(b["url"]).replace("index.html", "__lms.js"))
        self.assertIn(b"window.LMSBridge", sdk.content)
        # The old Curiomate bridge is for Interactive uploads only.
        self.assertEqual(APIClient().get(self.path_of(b["url"]).replace("index.html", "__curiomate.js")).status_code, 404)

    def test_a_folder_inside_the_zip_is_fine(self):
        b = self.upload(bundle_zip(top="word-quiz/"))
        self.assertEqual(b["files"], 3)

    def test_minimal_manifest_uploads_with_notes(self):
        m = {"id": "rag-library", "version": "1.0.0", "name": "RAG Library"}
        z = bundle_zip(m)
        r = self.cms.post("/api/cms/custom-bundles/check/", {"zip": z}, format="multipart")
        self.assertTrue(r.data["valid"], r.data)
        codes = {i["code"] for i in r.data["warnings"] + r.data["info"]}
        self.assertTrue({"B7", "B8", "B9", "B10"} <= codes, codes)

    def test_check_refuses_bad_bundles_without_saving(self):
        cases = [
            (bundle_zip(manifest(id="Word Quiz")), "B3"),
            (bundle_zip(manifest(version="1.0")), "B4"),
            (bundle_zip(manifest(name="")), "B6"),
            (bundle_zip(manifest(entry="start.html")), "B2"),
            (bundle_zip(manifest(payloadSchema={"type": "array"})), "B10"),
            (bundle_zip(extra={"save.js": "localStorage.setItem('a', 1)"}), "B13"),
        ]
        for z, code in cases:
            r = self.cms.post("/api/cms/custom-bundles/check/", {"zip": z}, format="multipart")
            self.assertFalse(r.data["valid"], code)
            self.assertIn(code, [e["code"] for e in r.data["errors"]])
        no_manifest = io.BytesIO()
        with zipfile.ZipFile(no_manifest, "w") as z:
            z.writestr("index.html", PAGE)
        r = self.cms.post("/api/cms/custom-bundles/", {"zip": SimpleUploadedFile("x.zip", no_manifest.getvalue())}, format="multipart")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(CustomBundle.objects.count(), 0)

    def test_unsafe_files_are_refused(self):
        r = self.cms.post("/api/cms/custom-bundles/", {"zip": bundle_zip(extra={"run.exe": "MZ"})}, format="multipart")
        self.assertEqual(r.status_code, 400)
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("../escape.html", "x")
        r = self.cms.post("/api/cms/custom-bundles/", {"zip": SimpleUploadedFile("x.zip", buf.getvalue())}, format="multipart")
        self.assertEqual(r.status_code, 400)

    def test_same_id_twice_points_to_upload_a_new_version(self):
        self.upload()
        r = self.cms.post("/api/cms/custom-bundles/", {"zip": bundle_zip()}, format="multipart")
        self.assertEqual(r.status_code, 400)
        self.assertIn("new version", r.data["detail"])

    def test_new_version_must_go_up_and_keep_the_id(self):
        b = self.upload()
        url = f"/api/cms/custom-bundles/{b['id']}/upload/"
        r = self.cms.post(url, {"zip": bundle_zip()}, format="multipart")
        self.assertEqual(r.status_code, 400)
        self.assertIn("higher", r.data["detail"])
        r = self.cms.post(url, {"zip": bundle_zip(manifest(id="other", version="2.0.0"))}, format="multipart")
        self.assertEqual(r.status_code, 400)
        r = self.cms.post(url, {"zip": bundle_zip(manifest(version="1.1.0"))}, format="multipart")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["version"], "1.1.0")
        self.assertNotEqual(r.data["url"], b["url"])  # a new address, so phones never mix versions
        self.assertEqual(APIClient().get(self.path_of(b["url"])).status_code, 404)

    def test_shared_text_is_saved_and_checked(self):
        b = self.upload()
        url = f"/api/cms/custom-bundles/{b['id']}/"
        r = self.cms.patch(url, {"text": {"en": {"submit_button": "Check"}, "ta": {"submit_button": "சரிபார்"}}}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["text"]["ta"]["submit_button"], "சரிபார்")
        self.assertEqual(self.cms.patch(url, {"text": {"en": {"submit_button": 5}}}, format="json").status_code, 400)
        self.assertEqual(self.cms.patch(url, {"text": "words"}, format="json").status_code, 400)

    def test_download_gives_the_files_back(self):
        b = self.upload()
        r = self.cms.get(f"/api/cms/custom-bundles/{b['id']}/?download=1")
        self.assertEqual(r.status_code, 200)
        names = zipfile.ZipFile(io.BytesIO(r.content)).namelist()
        self.assertEqual(sorted(names), ["index.html", "main.js", "manifest.json"])

    def test_a_bundle_in_use_cannot_be_deleted(self):
        b = self.upload()
        self.assertEqual(self.activity(b["id"]).status_code, 201)
        r = self.cms.delete(f"/api/cms/custom-bundles/{b['id']}/")
        self.assertEqual(r.status_code, 409)
        Activity.objects.filter(slug="words-1").delete()
        self.assertEqual(self.cms.delete(f"/api/cms/custom-bundles/{b['id']}/").status_code, 204)
        self.assertEqual(APIClient().get(self.path_of(b["url"])).status_code, 404)

    # ---------- roles ----------

    def test_viewer_reads_but_cannot_change_and_learners_cannot_see_it(self):
        b = self.upload()
        viewer = self.staff(self.viewer)
        self.assertEqual(viewer.get("/api/cms/custom-bundles/").status_code, 200)
        self.assertEqual(viewer.post("/api/cms/custom-bundles/", {"zip": bundle_zip(manifest(id="v"))}, format="multipart").status_code, 403)
        self.assertEqual(viewer.post("/api/cms/custom-bundles/check/", {"zip": bundle_zip()}, format="multipart").status_code, 403)
        self.assertEqual(viewer.patch(f"/api/cms/custom-bundles/{b['id']}/", {"text": {}}, format="json").status_code, 403)
        self.assertEqual(viewer.delete(f"/api/cms/custom-bundles/{b['id']}/").status_code, 403)
        self.assertEqual(APIClient().get("/api/cms/custom-bundles/").status_code, 401)
        self.assertIn(self.learner().get("/api/cms/custom-bundles/").status_code, (401, 403))

    # ---------- activities using a bundle ----------

    def test_custom_activity_needs_a_bundle_and_its_required_payload(self):
        r = self.cms.post("/api/cms/activities/", {"slug": "c1", "title": "No bundle", "type": "custom"}, format="json")
        self.assertEqual(r.status_code, 400)
        b = self.upload()
        r = self.activity(b["id"], payload={})
        self.assertEqual(r.status_code, 400)
        self.assertIn("words", str(r.data))
        r = self.activity(9999)
        self.assertEqual(r.status_code, 400)

    def test_custom_activity_is_saved_and_shown_to_the_app_in_every_language(self):
        b = self.upload()
        self.cms.patch(f"/api/cms/custom-bundles/{b['id']}/", {"text": {"en": {"submit_button": "Check"}}}, format="json")
        r = self.activity(b["id"])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["custom"]["payload"], {"words": ["dog", "run"]})
        ca = CustomActivity.objects.get(exercise__slug="words-1")
        self.assertEqual(ca.bundle_id, b["id"])

        feed = self.learner().get("/api/exercises/").data
        rows = feed["results"] if isinstance(feed, dict) else feed
        row = next(x for x in rows if x["id"] == "words-1")
        self.assertEqual(row["type"], "custom")
        c = row["custom"]
        self.assertEqual((c["bundle"], c["version"]), ("word-quiz", "1.0.0"))
        self.assertTrue(c["url"].endswith("/index.html"))
        self.assertEqual(c["bundle_text"]["en"]["submit_button"], "Check")
        self.assertEqual(c["text"]["ta"]["instructions"], "பெயர்ச்சொல்லைத் தேர்ந்தெடு")
        self.assertEqual(c["payload"], {"words": ["dog", "run"]})

        # Editing moves it to another payload; the bundle stays unless changed.
        ex = Activity.objects.get(slug="words-1")
        r = self.cms.patch(f"/api/cms/activities/{ex.id}/", {"custom": {"bundle": b["id"], "text": {}, "payload": {"words": ["cat"]}}}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        ca.refresh_from_db()
        self.assertEqual(ca.payload, {"words": ["cat"]})

    def test_the_app_feed_says_which_course_an_activity_belongs_to(self):
        b = self.upload()
        self.assertEqual(self.activity(b["id"]).status_code, 201)
        course = Course.objects.live().first()
        Activity.objects.filter(slug="words-1").update(course=course)

        feed = self.learner().get("/api/exercises/").data
        rows = {x["id"]: x for x in (feed["results"] if isinstance(feed, dict) else feed)}
        # The app lists it in that course's Activities tab even when no lesson uses it.
        self.assertEqual(rows["words-1"]["course"], course.slug)
        self.assertTrue(all("course" in r for r in rows.values()))

    def test_an_activity_can_be_shown_in_games_and_stays_in_its_course(self):
        b = self.upload()
        r = self.activity(b["id"], game=True)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(r.data["custom"]["game"])
        course = Course.objects.live().first()
        ex = Activity.objects.get(slug="words-1")
        Activity.objects.filter(pk=ex.pk).update(course=course)

        rows = {x["id"]: x for x in self.rows(self.learner().get("/api/exercises/").data)}
        self.assertTrue(rows["words-1"]["custom"]["game"])
        self.assertEqual(rows["words-1"]["course"], course.slug)

        # A save that leaves `game` out (an older CMS) keeps it; an explicit false turns it off.
        self.cms.patch(f"/api/cms/activities/{ex.id}/", {"custom": {"bundle": b["id"], "text": {}, "payload": {"words": ["cat"]}}}, format="json")
        self.assertTrue(CustomActivity.objects.get(exercise=ex).is_game)
        r = self.cms.patch(f"/api/cms/activities/{ex.id}/", {"custom": {"bundle": b["id"], "text": {}, "payload": {"words": ["cat"]}, "game": False}}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(CustomActivity.objects.get(exercise=ex).is_game)

    def test_every_custom_activity_is_a_game_unless_switched_off(self):
        b = self.upload()
        r = self.activity(b["id"])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(r.data["custom"]["game"])
        self.assertTrue(CustomActivity.objects.get(exercise__slug="words-1").is_game)

    def test_game_must_be_true_or_false(self):
        b = self.upload()
        r = self.activity(b["id"], game="yes")
        self.assertEqual(r.status_code, 400)
        self.assertIn("custom", r.data)

    def test_games_flag_exists_and_starts_on(self):
        from flags.models import FeatureFlag

        flag = FeatureFlag.objects.get(key="games")
        self.assertTrue(flag.enabled)

    @staticmethod
    def rows(feed):
        return feed["results"] if isinstance(feed, dict) else feed

    def test_finishing_gives_xp_once_and_keeps_the_score(self):
        b = self.upload()
        self.activity(b["id"])
        app = self.learner()
        r = app.post("/api/exercises/words-1/attempts/", {"score": 80, "total": 100, "seconds": 40}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["xp_earned"], 25)
        r = app.post("/api/exercises/words-1/attempts/", {"score": 100, "total": 100}, format="json")
        self.assertEqual(r.data["xp_earned"], 0)
        self.assertEqual(Attempt.objects.filter(exercise__slug="words-1").count(), 2)
        self.assertEqual(app.post("/api/exercises/words-1/attempts/", {"score": 120, "total": 100}, format="json").status_code, 400)
