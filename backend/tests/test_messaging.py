import os
"""In-app messages: who gets them, how often, in which language, and the CMS that controls them."""

from datetime import timedelta

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from messaging.models import Message, MessageEvent
from tests.test_roles import PW, make


def msg(**kw):
    base = dict(name="Welcome", title="Welcome to Curiomate", body="Start with a 5-minute lesson.", is_active=True)
    return Message.objects.create(**{**base, **kw})


@override_settings(OTP_DEMO=True)
class MessagingTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        # The app ships English only; Tamil is added here to test the translation support that stays.
        from i18n.models import Language

        Language.objects.get_or_create(code="ta", defaults={"name": "Tamil", "native_name": "தமிழ்", "order": 1})
        cls.editor = make("editor@x.io", CONTENT_ADMIN)
        cls.viewer = make("viewer@x.io", CONTENT_VIEWER)

    def setUp(self):
        cache.clear()
        self.c = APIClient(HTTP_X_DEVICE_ID="dev-1", HTTP_X_APP_PLATFORM="android", HTTP_X_APP_VERSION="1.0.0")

    def ids(self, client=None):
        return [m["id"] for m in (client or self.c).get("/api/messages/").data["messages"]]

    def learner(self, phone="9876543210"):
        c = APIClient(HTTP_X_DEVICE_ID="dev-learner")
        code = c.post("/api/auth/otp/request/", {"phone": phone}, format="json").data["debug_code"]
        r = c.post("/api/auth/otp/verify/", {"phone": phone, "code": code}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    def staff(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    # ---------- who sees it ----------

    def test_live_messages_reach_the_app_and_bootstrap(self):
        m = msg()
        msg(name="Off", is_active=False)
        self.assertEqual(self.ids(), [str(m.id)])
        boot = self.c.get("/api/bootstrap/").data["messages"]
        self.assertEqual(boot[0]["title"], "Welcome to Curiomate")
        self.assertEqual(boot[0]["style"], "popup")

    def test_schedule_audience_platform_and_version(self):
        now = timezone.now()
        later = msg(name="Later", starts_at=now + timedelta(days=1))
        ended = msg(name="Ended", ends_at=now - timedelta(minutes=1))
        learners = msg(name="Learners", audience="learners")
        guests = msg(name="Guests", audience="guests")
        ios = msg(name="iOS", platforms=["ios"])
        new_app = msg(name="New app", min_app_version="2.0.0")
        guest_ids = self.ids()
        self.assertIn(str(guests.id), guest_ids)
        for m in (later, ended, learners, ios, new_app):
            self.assertNotIn(str(m.id), guest_ids, m.name)
        learner_ids = self.ids(self.learner())
        self.assertIn(str(learners.id), learner_ids)
        self.assertNotIn(str(guests.id), learner_ids)
        self.assertEqual((later.status, ended.status), ("scheduled", "ended"))

    def test_testers_see_messages_that_are_off(self):
        m = msg(is_active=False, testers=["9876543210"])
        self.assertNotIn(str(m.id), self.ids())
        out = self.learner().get("/api/messages/").data["messages"]
        self.assertEqual([(x["id"], x["test"]) for x in out], [(str(m.id), True)])

    def test_tamil_with_english_fallback(self):
        msg(translations={"ta": {"title": "வரவேற்கிறோம்"}}, button_label="Start", button_link="/home")
        out = self.c.get("/api/messages/?lang=ta").data["messages"][0]
        self.assertEqual(out["title"], "வரவேற்கிறோம்")
        self.assertEqual(out["body"], "Start with a 5-minute lesson.", "empty Tamil field falls back to English")
        self.assertEqual(out["button_label"], "Start")

    def test_once_daily_and_always(self):
        once, daily, always = msg(name="Once"), msg(name="Daily", frequency="daily"), msg(name="Always", frequency="always")
        for m in (once, daily, always):
            self.assertEqual(self.c.post(f"/api/messages/{m.id}/events/", {"kind": "shown"}, format="json").status_code, 200)
        self.assertEqual(self.ids(), [str(always.id)], "once and daily are hidden after being shown")
        MessageEvent.objects.filter(message=daily).update(created=timezone.now() - timedelta(days=1))
        self.assertCountEqual(self.ids(), [str(always.id), str(daily.id)], "daily comes back the next day")
        other = APIClient(HTTP_X_DEVICE_ID="dev-2")
        self.assertIn(str(once.id), self.ids(other), "another phone still gets it")

    def test_events_are_checked(self):
        m = msg()
        self.assertEqual(self.c.post(f"/api/messages/{m.id}/events/", {"kind": "hacked"}, format="json").status_code, 400)
        self.assertEqual(self.c.post("/api/messages/999/events/", {"kind": "shown"}, format="json").status_code, 404)

    # ---------- CMS ----------

    def test_cms_create_validate_and_stats(self):
        c = self.staff(self.editor)
        base = {"name": "Streak 7", "title": "7 days!", "style": "page", "trigger": "streak", "trigger_value": "7", "color": "orange", "icon": "award"}
        r = c.post("/api/cms/messages/", {**base, "button_label": "Keep going", "button_link": "javascript:alert(1)"}, format="json")
        self.assertIn("button_link", r.data)
        r = c.post("/api/cms/messages/", {**base, "button_label": "Keep going", "button_link": "/practice"}, format="json")
        self.assertIn("no page /practice", str(r.data["button_link"]))
        r = c.post("/api/cms/messages/", {**base, "button_label": "Keep going"}, format="json")
        self.assertIn("button_link", r.data, "a button needs a link")
        r = c.post("/api/cms/messages/", {**base, "trigger_value": "seven"}, format="json")
        self.assertIn("trigger_value", r.data)
        r = c.post("/api/cms/messages/", {**base, "trigger": "course_done", "trigger_value": "nope"}, format="json")
        self.assertIn("trigger_value", r.data)
        r = c.post("/api/cms/messages/", {**base, "translations": {"fr": {"title": "x"}}}, format="json")
        self.assertIn("translations", r.data)
        r = c.post("/api/cms/messages/", {**base, "button_label": "Keep going", "button_link": "/streak", "translations": {"ta": {"title": "7 நாட்கள்!", "body": ""}}}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["translations"], {"ta": {"title": "7 நாட்கள்!"}}, "empty fields are dropped")
        self.assertEqual(r.data["status"], "off", "new messages start off")
        mid = r.data["id"]
        self.c.post(f"/api/messages/{mid}/events/", {"kind": "shown"}, format="json")
        self.c.post(f"/api/messages/{mid}/events/", {"kind": "clicked"}, format="json")
        APIClient(HTTP_X_DEVICE_ID="dev-9").post(f"/api/messages/{mid}/events/", {"kind": "shown"}, format="json")
        stats = c.get("/api/cms/messages/").data[0]["stats"]
        self.assertEqual((stats["shown"], stats["clicked"], stats["people"], stats["click_rate"]), (2, 1, 2, 50))

    def test_viewer_can_look_but_not_change(self):
        m = msg()
        c = self.staff(self.viewer)
        self.assertEqual(c.get("/api/cms/messages/").status_code, 200)
        self.assertEqual(c.patch(f"/api/cms/messages/{m.id}/", {"is_active": False}, format="json").status_code, 403)
        self.assertEqual(APIClient().get("/api/cms/messages/").status_code, 401)
        learner = User.objects.create_user("9876500009")
        lc = APIClient()
        lc.force_authenticate(learner)
        self.assertEqual(lc.get("/api/cms/messages/").status_code, 403)
