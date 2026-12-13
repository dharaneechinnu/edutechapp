import os
"""Cohorts: joining, capacity, members-only detail, leaderboard privacy, sessions, updates and CMS roles."""

from datetime import timedelta

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from cohorts.models import Cohort, CohortMember
from content.models import Course, SectionActivity
from engagement.models import LessonDone
from tests.test_roles import PW, make


@override_settings(OTP_DEMO=True)
class CohortTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.editor = make("coh-editor@x.io", CONTENT_ADMIN)
        cls.viewer = make("coh-viewer@x.io", CONTENT_VIEWER)

    def setUp(self):
        cache.clear()
        self.cms = self.staff(self.editor)
        today = timezone.localdate()
        r = self.cms.post("/api/cms/cohorts/", {"name": "C++ · January batch", "course": "cpp", "starts_on": str(today - timedelta(days=8)), "ends_on": str(today + timedelta(days=50)), "capacity": 2, "community_url": "https://chat.whatsapp.com/abc"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.cohort = r.data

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

    def test_join_with_code_capacity_and_phase(self):
        self.assertRegex(self.cohort["join_code"], r"^[2-9A-HJ-NP-Z]{6}$")
        self.assertEqual((self.cohort["phase"], self.cohort["week"]), ("running", 2))
        a, b, c = self.learner(), self.learner("9876500001", "Arun Kumar"), self.learner("9876500002", "Third Person")
        self.assertEqual(a.post("/api/cohorts/join/", {"code": "WRONG1"}, format="json").status_code, 404)
        r = a.post("/api/cohorts/join/", {"code": self.cohort["join_code"].lower()}, format="json")
        self.assertEqual((r.status_code, r.data["members"]), (201, 1))
        self.assertEqual(a.post("/api/cohorts/join/", {"code": self.cohort["join_code"]}, format="json").status_code, 200, "joining twice is fine")
        b.post("/api/cohorts/join/", {"code": self.cohort["join_code"]}, format="json")
        full = c.post("/api/cohorts/join/", {"code": self.cohort["join_code"]}, format="json")
        self.assertEqual((full.status_code, full.data["detail"]), (400, "This cohort is full."))
        Cohort.objects.filter(pk=self.cohort["id"]).update(join_mode="closed", capacity=0)
        self.assertEqual(c.post("/api/cohorts/join/", {"code": self.cohort["join_code"]}, format="json").status_code, 404, "closed cohorts need the team")
        new = self.cms.post(f"/api/cms/cohorts/{self.cohort['id']}/new_code/").data["join_code"]
        self.assertNotEqual(new, self.cohort["join_code"])

    def test_detail_is_members_only_with_a_private_leaderboard(self):
        a, b = self.learner(), self.learner("9876500001", "Arun Kumar")
        outsider = self.learner("9876500003", "Out Sider")
        for c in (a, b):
            c.post("/api/cohorts/join/", {"code": self.cohort["join_code"]}, format="json")
        first_two = SectionActivity.objects.filter(module__courses__slug="cpp").order_by("module__module_courses__order", "order")[:2]
        for lesson in first_two:
            LessonDone.objects.create(user=b.user, lesson=lesson)
        self.assertEqual(outsider.get(f"/api/cohorts/{self.cohort['id']}/").status_code, 404)
        d = a.get(f"/api/cohorts/{self.cohort['id']}/").data
        self.assertEqual([(r["name"], r["done"], r["me"]) for r in d["leaderboard"]], [("Arun K.", 2, False), ("Priya R.", 0, True)])
        self.assertEqual(d["my_rank"], 2)
        self.assertNotIn("phone", str(d["leaderboard"]), "members never see each other's numbers")
        self.assertEqual(d["community_url"], "https://chat.whatsapp.com/abc")
        self.assertEqual([c["id"] for c in a.get("/api/cohorts/").data["cohorts"]], [self.cohort["id"]])
        a.post(f"/api/cohorts/{self.cohort['id']}/leave/")
        self.assertEqual(a.get("/api/cohorts/").data["cohorts"], [])

    def test_sessions_meeting_link_only_near_start_and_updates(self):
        cid = self.cohort["id"]
        soon = timezone.now() + timedelta(minutes=5)
        later = timezone.now() + timedelta(days=3)
        bad = self.cms.post(f"/api/cms/cohorts/{cid}/sessions/", {"title": "x", "starts_at": soon.isoformat(), "meeting_url": "http://meet.example.com"}, format="json")
        self.assertIn("meeting_url", bad.data)
        s1 = self.cms.post(f"/api/cms/cohorts/{cid}/sessions/", {"title": "Live: pointers", "starts_at": soon.isoformat(), "duration_minutes": 60, "meeting_url": "https://meet.google.com/abc-defg-hij"}, format="json")
        self.assertEqual(s1.status_code, 201, s1.data)
        self.cms.post(f"/api/cms/cohorts/{cid}/sessions/", {"title": "Office hours", "starts_at": later.isoformat(), "meeting_url": "https://meet.google.com/zzz"}, format="json")
        self.cms.post(f"/api/cms/cohorts/{cid}/posts/", {"text": "Week 2 starts today!", "pinned": True}, format="json")
        a = self.learner()
        a.post("/api/cohorts/join/", {"code": self.cohort["join_code"]}, format="json")
        d = a.get(f"/api/cohorts/{cid}/").data
        self.assertEqual([s["meeting_url"] for s in d["sessions"]], ["https://meet.google.com/abc-defg-hij", None], "the link shows from 15 minutes before")
        self.assertEqual(d["next_session"]["title"], "Live: pointers")
        self.assertEqual((d["posts"][0]["text"], d["posts"][0]["pinned"]), ("Week 2 starts today!", True))
        self.cms.patch(f"/api/cms/cohorts/{cid}/sessions/{s1.data['id']}/", {"recording_url": "https://youtu.be/xyz"}, format="json")
        self.assertEqual(a.get(f"/api/cohorts/{cid}/").data["sessions"][0]["recording_url"], "https://youtu.be/xyz")

    def test_cms_members_validation_and_roles(self):
        cid = self.cohort["id"]
        a = self.learner()
        r = self.cms.post(f"/api/cms/cohorts/{cid}/members/", {"phones": ["98765 43210", "9123456789", "123"]}, format="json")
        self.assertEqual((r.data["added"], r.data["not_found"]), (1, ["9123456789"]))
        rows = self.cms.get(f"/api/cms/cohorts/{cid}/members/").data
        self.assertEqual((rows[0]["full_name"], rows[0]["phone"]), ("Priya Raman", "•••• 3210"))
        self.cms.delete(f"/api/cms/cohorts/{cid}/members/{a.user.id}/")
        self.assertFalse(CohortMember.objects.exists())
        bad = self.cms.post("/api/cms/cohorts/", {"name": "x", "course": "cpp", "starts_on": "2027-02-01", "ends_on": "2027-01-01"}, format="json")
        self.assertIn("ends_on", bad.data)
        viewer = self.staff(self.viewer)
        self.assertEqual(viewer.get("/api/cms/cohorts/").status_code, 200)
        self.assertEqual(viewer.post(f"/api/cms/cohorts/{cid}/posts/", {"text": "hi"}, format="json").status_code, 403)
        self.assertEqual(APIClient().get("/api/cohorts/").status_code, 401)
        self.assertTrue(Course.objects.filter(slug="cpp").exists())
