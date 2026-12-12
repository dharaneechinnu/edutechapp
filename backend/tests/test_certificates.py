import os
"""Certificates: auto and manual release, project review, verify page, designs and roles."""

import io
import shutil
import tempfile

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from certificates.models import Certificate, CourseCertificate
from content.models import Course, Lesson
from engagement.models import LessonDone
from tests.test_roles import PW, make

MEDIA = tempfile.mkdtemp(prefix="certs-test-")


def png(w=1600, h=1131):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), "#fff").save(buf, "PNG")
    return SimpleUploadedFile("design.png", buf.getvalue(), content_type="image/png")


@override_settings(MEDIA_ROOT=MEDIA, OTP_DEMO=True)
class CertificateTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.editor = make("certs@x.io", CONTENT_ADMIN)
        cls.viewer = make("seeonly@x.io", CONTENT_VIEWER)

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()

    def staff(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    def learner(self, phone="9876543210", name="Priya Raman"):
        c = APIClient()
        code = c.post("/api/auth/otp/request/", {"phone": phone}, format="json").data["debug_code"]
        r = c.post("/api/auth/otp/verify/", {"phone": phone, "code": code}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        c.patch("/api/me/", {"name": name}, format="json")
        c.user = User.objects.get(phone=phone)
        return c

    def finish(self, c, slug):
        """Do every lesson of a course in order, as the app would."""
        last = None
        for lesson in Lesson.objects.filter(module__courses__slug=slug).order_by("module__module_courses__order", "module_id", "order", "id"):
            with self.captureOnCommitCallbacks(execute=True):
                last = c.post(f"/api/lessons/{lesson.id}/done/")
        return last

    def mine(self, c):
        return {x["course"]: x for x in c.get("/api/certificates/").data["certificates"]}

    # ---------- release ----------

    def test_auto_release_on_finishing_the_course(self):
        c = self.learner()
        cpp = next(x for x in c.get("/api/bootstrap/").data["courses"] if x["id"] == "cpp")
        self.assertEqual(cpp["certificate"]["mode"], "auto")
        r = self.finish(c, "cpp")
        self.assertTrue(r.data["course_done"])
        cert = self.mine(c)["cpp"]
        self.assertEqual(cert["status"], "issued")
        self.assertRegex(cert["code"], r"^CM-[2-9A-Z]{4}-[2-9A-Z]{4}$")
        self.assertTrue(cert["image"].endswith(".png") and cert["pdf"].endswith(".pdf"))
        db = Certificate.objects.get(code=cert["code"])
        self.assertEqual((db.learner_name, db.course_title), ("Priya Raman", Course.objects.get(slug="cpp").title))
        with db.image.open("rb") as f:
            self.assertGreater(Image.open(f).width, 1000)
        with db.pdf.open("rb") as f:
            self.assertTrue(f.read(5).startswith(b"%PDF"))

    def test_no_certificate_until_every_lesson_is_done(self):
        c = self.learner()
        first = Lesson.objects.filter(module__courses__slug="cpp").order_by("module__module_courses__order", "order").first()
        with self.captureOnCommitCallbacks(execute=True):
            c.post(f"/api/lessons/{first.id}/done/")
        self.assertEqual(self.mine(c), {})

    def test_manual_with_project_review_send_back_and_approve(self):
        c = self.learner()
        self.finish(c, "fs")
        cert = self.mine(c)["fs"]
        self.assertEqual((cert["status"], cert["code"], cert["image"]), ("awaiting_project", None, None), "nothing to share before release")
        self.assertIn("GitHub", cert["project_brief"])
        bad = c.post(f"/api/certificates/{cert['id']}/project/", {"url": "javascript:alert(1)"}, format="json")
        self.assertEqual(bad.status_code, 400)
        r = c.post(f"/api/certificates/{cert['id']}/project/", {"url": "https://github.com/priya/todo-mern", "note": "Live: https://todo.example.com"}, format="json")
        self.assertEqual(r.data["status"], "pending")
        cms = self.staff(self.editor)
        queue = cms.get("/api/cms/certificates/?status=pending").data["results"]
        self.assertEqual([q["project_url"] for q in queue], ["https://github.com/priya/todo-mern"])
        self.assertEqual(queue[0]["learner"]["phone"], "•••• 3210", "phone is masked for the content team")
        self.assertEqual(cms.post(f"/api/cms/certificates/{cert['id']}/reject/", {}, format="json").status_code, 400, "a note is required")
        cms.post(f"/api/cms/certificates/{cert['id']}/reject/", {"note": "Add a README with setup steps."}, format="json")
        back = self.mine(c)["fs"]
        self.assertEqual((back["status"], back["review_note"]), ("rejected", "Add a README with setup steps."))
        c.post(f"/api/certificates/{cert['id']}/project/", {"url": "https://github.com/priya/todo-mern"}, format="json")
        r = cms.post(f"/api/cms/certificates/{cert['id']}/approve/")
        self.assertEqual(r.data["status"], "issued")
        self.assertTrue(self.mine(c)["fs"]["pdf"])

    def test_manual_without_project_waits_for_review(self):
        rule = CourseCertificate.objects.get(course__slug="fs")
        rule.requires_project = False
        rule.save()
        c = self.learner()
        self.finish(c, "fs")
        self.assertEqual(self.mine(c)["fs"]["status"], "pending")

    # ---------- verify ----------

    @override_settings(PUBLIC_SITE_URL="https://verify.example.com")
    def test_verify_api_and_revoke(self):
        c = self.learner()
        self.finish(c, "cpp")
        code = self.mine(c)["cpp"]["code"]
        anon = APIClient()
        r = anon.get(f"/api/certificates/verify/{code.lower()}/")
        self.assertEqual((r.data["valid"], r.data["name"]), (True, "Priya Raman"))
        self.assertEqual(r["Access-Control-Allow-Origin"], "*", "the portal on its own domain can read it")
        self.assertEqual(self.mine(c)["cpp"]["verify_url"], f"https://verify.example.com/c/{code}")
        self.assertEqual(anon.get("/api/certificates/verify/CM-NOPE-NOPE/").status_code, 404)
        cert = Certificate.objects.get(code=code)
        cms = self.staff(self.editor)
        cms.post(f"/api/cms/certificates/{cert.id}/revoke/", {"note": "Copied work"}, format="json")
        revoked = anon.get(f"/api/certificates/verify/{code}/").data
        self.assertEqual((revoked["valid"], revoked["status"], revoked["image"]), (False, "revoked", None))

    # ---------- CMS ----------

    def test_designs_rules_and_backfill(self):
        cms = self.staff(self.editor)
        small = cms.post("/api/cms/certificate-designs/", {"name": "Tiny", "background": png(600, 400), "layout": "[]"}, format="multipart")
        self.assertIn("background", small.data)
        no_name = cms.post("/api/cms/certificate-designs/", {"name": "x", "background": png(), "layout": '[{"key": "course", "x": 50, "y": 50, "size": 3}]'}, format="multipart")
        self.assertIn("layout", no_name.data)
        r = cms.post("/api/cms/certificate-designs/", {"name": "Dark", "background": png(), "layout": '[{"key": "name", "x": 50, "y": 50, "size": 4, "color": "#FFFFFF"}]'}, format="multipart")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data["width"], r.data["height"]), (1600, 1131))
        prev = cms.post(f"/api/cms/certificate-designs/{r.data['id']}/preview/", {"sample": {"name": "அருண்"}}, format="json")
        self.assertEqual(prev["Content-Type"], "image/png")
        # A learner finished Data Science before it had a certificate; adding the rule later can give it to them.
        c = self.learner("9876500011", "Late Finisher")
        self.finish(c, "ds")
        rule = cms.post("/api/cms/certificate-rules/", {"course": "ds", "design": r.data["id"], "mode": "auto"}, format="json")
        self.assertEqual(rule.status_code, 201, rule.data)
        self.assertEqual(rule.data["stats"]["finished_without"], 1)
        self.assertEqual(cms.post(f"/api/cms/certificate-rules/{rule.data['id']}/backfill/").data["made"], 1)
        self.assertEqual(self.mine(c)["ds"]["status"], "issued")
        self.assertEqual(cms.delete(f"/api/cms/certificate-designs/{r.data['id']}/").status_code, 400, "in use")
        needs_brief = cms.post("/api/cms/certificate-rules/", {"course": "da", "design": r.data["id"], "mode": "manual", "requires_project": True}, format="json")
        self.assertIn("project_brief", needs_brief.data)

    def test_roles(self):
        viewer = self.staff(self.viewer)
        self.assertEqual(viewer.get("/api/cms/certificates/").status_code, 200)
        self.assertEqual(viewer.get("/api/cms/certificate-designs/").status_code, 200)
        self.assertEqual(viewer.post("/api/cms/certificate-rules/", {}, format="json").status_code, 403)
        self.assertEqual(APIClient().get("/api/certificates/").status_code, 401)
        other = self.learner("9876500022", "Someone Else")
        mine = self.learner()
        self.finish(mine, "fs")
        cid = self.mine(mine)["fs"]["id"]
        self.assertEqual(other.post(f"/api/certificates/{cid}/project/", {"url": "https://x.io"}, format="json").status_code, 404)

    def test_lesson_progress_survives_a_broken_design(self):
        c = self.learner()
        design = CourseCertificate.objects.get(course__slug="cpp").design
        design.background.name = "certificates/designs/missing.png"  # file gone: rendering fails
        design.save()
        r = self.finish(c, "cpp")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(LessonDone.objects.filter(user=c.user, lesson__module__courses__slug="cpp").count(), Lesson.objects.filter(module__courses__slug="cpp").count())
