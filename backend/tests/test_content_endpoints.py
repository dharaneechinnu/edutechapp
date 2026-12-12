"""Smoke test for every content endpoint the app and the CMS call, on the seeded demo data.

The learner side: bootstrap, courses, reels, videos, notes, exercises, and the actions a learner
takes (watch, read, like, save, answer, finish a lesson). The CMS side: for courses, reels,
videos, notes and exercises, list, open, save unchanged (the CMS edit form round trip), copy
and delete. Any 5xx, or a 4xx where the call should work, fails with the endpoint and body.
"""

import os

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from content.models import Course, Lesson, Note, Reel, Video

STAFF_PW = "Audit-pass-123"
CMS = "/api/cms"


class ContentEndpointAudit(TestCase):
    @classmethod
    def setUpTestData(cls):
        with open(os.devnull, "w") as quiet:
            call_command("seed_demo", stdout=quiet, stderr=quiet)
        cls.learner = User.objects.create_user(phone="9200000001", name="Audit learner")
        User.objects.create_user(phone="9200000002", password=STAFF_PW, email="audit@curiomate.app", name="audit", role="super_admin", is_staff=True, is_superuser=True)

    def setUp(self):
        self.app = APIClient()
        self.app.force_authenticate(self.learner)
        self.cms = APIClient()
        r = self.cms.post(f"{CMS}/auth/login/", {"username": "audit", "password": STAFF_PW}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.cms.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['access']}")
        self.problems: list[str] = []

    def call(self, client, method, url, body=None, ok=(200, 201, 204)):
        r = getattr(client, method)(url, body, format="json") if body is not None else getattr(client, method)(url)
        if r.status_code not in ok:
            text = r.content.decode(errors="replace")
            self.problems.append(f"{method.upper()} {url} -> {r.status_code}: {text[:400]}")
        return r

    def report(self):
        if self.problems:
            self.fail("\n" + "\n".join(self.problems))

    # ---------- learner ----------
    def test_learner_reads_everything(self):
        for url in ["/api/bootstrap/", "/api/courses/", "/api/reels/", "/api/videos/", "/api/notes/", "/api/exercises/"]:
            self.call(self.app, "get", url)
        for c in Course.objects.all():
            self.call(self.app, "get", f"/api/courses/{c.slug}/")
        for r in Reel.objects.filter(is_published=True):
            self.call(self.app, "get", f"/api/reels/{r.slug}/")
        for n in Note.objects.all():
            self.call(self.app, "get", f"/api/notes/{n.slug}/")
        self.report()

    def test_learner_actions(self):
        reel = Reel.objects.filter(is_published=True).first()
        video = Video.objects.first()
        note = Note.objects.first()
        lesson = Lesson.objects.first()
        self.call(self.app, "post", f"/api/reels/{reel.slug}/like/", {"liked": True})
        self.call(self.app, "post", f"/api/reels/{reel.slug}/like/", {"liked": False})
        self.call(self.app, "post", f"/api/reels/{reel.slug}/quiz/", {"answer": 0})
        self.call(self.app, "post", f"/api/reels/{reel.slug}/share/", {})
        self.call(self.app, "post", "/api/saved/", {"key": f"r:{reel.slug}", "saved": True})
        self.call(self.app, "post", f"/api/videos/{video.slug}/progress/", {"percent": 40})
        self.call(self.app, "post", f"/api/videos/{video.slug}/progress/", {"percent": 100})
        self.call(self.app, "post", f"/api/notes/{note.slug}/read/", {})
        self.call(self.app, "post", f"/api/lessons/{lesson.id}/done/", {})
        self.report()

    def test_learner_sees_video_files(self):
        videos = self.call(self.app, "get", "/api/videos/").json()
        videos = videos.get("results", videos) if isinstance(videos, dict) else videos
        missing = [v.get("id") for v in videos if not v.get("url")]
        self.assertEqual(missing, [], "videos without a playable url")

    # ---------- CMS ----------
    def crud(self, name, make_copy):
        base = f"{CMS}/{name}/"
        listing = self.call(self.cms, "get", base)
        if listing.status_code != 200:
            return
        rows = listing.json()
        rows = rows.get("results", rows) if isinstance(rows, dict) else rows
        if not rows:
            self.problems.append(f"GET {base} returned no rows on the demo data")
            return
        pk = rows[0]["id"]
        detail = self.call(self.cms, "get", f"{base}{pk}/")
        if detail.status_code != 200:
            return
        # Images are uploaded as files, never sent back as JSON (the CMS does the same).
        data = {k: v for k, v in detail.json().items() if k not in ("cover", "thumbnail", "image")}
        self.call(self.cms, "put", f"{base}{pk}/", data)
        self.call(self.cms, "patch", f"{base}{pk}/", {})
        copy = make_copy(dict(data))
        made = self.call(self.cms, "post", base, copy)
        if made.status_code == 201:
            self.call(self.cms, "delete", f"{base}{made.json()['id']}/")

    def test_cms_courses(self):
        # A copy starts as a draft: the demo lessons open nothing yet, and a course can only go live once they do.
        self.crud("courses", lambda d: {**d, "slug": "audit-copy", "title": "Audit copy", "is_published": False})
        self.report()

    def test_cms_reels(self):
        self.crud("reels", lambda d: {**d, "slug": "audit-copy", "title": "Audit copy"})
        self.report()

    def test_cms_videos(self):
        self.crud("videos", lambda d: {**d, "slug": "audit-copy", "title": "Audit copy"})
        self.report()

    def test_cms_notes(self):
        self.crud("notes", lambda d: {**d, "slug": "audit-copy", "title": "Audit copy"})
        self.report()

    def test_cms_exercises(self):
        self.crud("exercises", lambda d: {**d, "slug": "audit-copy", "title": "Audit copy"})
        self.report()

    def test_cms_screens(self):
        for url in ["stats/", "options/", "comments/", "learners/", "languages/", "me/"]:
            self.call(self.cms, "get", f"{CMS}/{url}")
        for name in ["reels", "videos", "notes"]:
            slug = Course.objects.first().slug
            self.call(self.cms, "get", f"{CMS}/{name}/?course__slug={slug}")
        self.report()

