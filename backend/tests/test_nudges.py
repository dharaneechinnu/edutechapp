"""Staff nudges (cms/nudges.py, /api/cms/nudges/) and learner notification suggestions (the `notify` suggestion kind)."""

from datetime import timedelta

from django.core.cache import cache
from django.utils import timezone
from rest_framework.test import APIClient

from assist.models import Suggestion
from cms import nudges
from content.models import Activity, Course, Module, Notification, SectionActivity
from flags.models import FeatureFlag
from i18n.models import Language
from tests.factory import activity
from tests.test_mcp_drafts import Drafts
from tests.test_roles import PW


def keys(rows):
    return {n["key"] for n in rows}


class Nudges(Drafts):
    def setUp(self):
        super().setUp()
        FeatureFlag.objects.update_or_create(key="form_coach", defaults={"name": "Form coach", "enabled": True})

    def old(self, obj, days=10):
        type(obj).objects.filter(pk=obj.pk).update(updated=timezone.now() - timedelta(days=days))

    def test_a_quiet_site_has_no_nudges(self):
        self.assertEqual(nudges.staff_nudges(), [])

    def test_stale_drafts_name_the_oldest(self):
        a = activity("old-draft", "video", "Old draft", is_published=False)
        c = Course.objects.create(slug="fresh", title="Fresh draft", tag="x", is_published=False)
        self.old(a, 12)
        r = {n["key"]: n for n in nudges.staff_nudges()}["stale_drafts"]
        self.assertEqual(r["count"], 1)  # the fresh draft has not waited a week
        self.assertIn("Old draft", r["message"])
        self.assertIsNotNone(c)

    def test_a_translation_gap_is_counted_per_language_for_published_items_only(self):
        Language.objects.get_or_create(code="ta", defaults={"name": "Tamil", "native_name": "தமிழ்"})
        activity("live", "video", "Live", is_published=True)
        activity("hidden", "video", "Hidden", is_published=False)
        r = {n["key"]: n for n in nudges.staff_nudges()}["translation_gap:Tamil"]
        self.assertEqual(r["count"], 1)
        self.assertIn("see English", r["message"])

    def test_published_activities_in_no_section(self):
        a = activity("lonely", "video", "Lonely", is_published=True)
        self.assertIn("not_in_section", keys(nudges.staff_nudges()))
        cache.clear()
        SectionActivity.objects.create(module=Module.objects.create(title="M"), activity=a)
        self.assertNotIn("not_in_section", keys(nudges.staff_nudges()))

    def test_suggestions_waiting(self):
        a = activity("a", "video", "A")
        Suggestion.objects.create(kind="links", target_kind="activity", target_uid=a.uid, payload={}, requested_by=self.editor)
        self.assertEqual({n["key"]: n for n in nudges.staff_nudges()}["suggestions_waiting"]["to"], "/suggestions")

    def test_the_answer_is_cached_for_a_minute(self):
        nudges.staff_nudges()
        activity("late", "video", "Late", is_published=True)
        self.assertNotIn("not_in_section", keys(nudges.staff_nudges()))
        cache.clear()
        self.assertIn("not_in_section", keys(nudges.staff_nudges()))


class NudgeEndpoint(Drafts):
    def get(self, user=None):
        c = APIClient()
        if user:
            tok = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json").data["access"]
            c.credentials(HTTP_AUTHORIZATION=f"Bearer {tok}")
        return c.get("/api/cms/nudges/")

    def test_off_by_default_signed_in_only_and_readable_by_a_viewer(self):
        self.assertEqual(self.get().status_code, 401)
        self.assertEqual(self.get(self.editor).data, {"enabled": False})
        FeatureFlag.objects.update_or_create(key="form_coach", defaults={"name": "Form coach", "enabled": True})
        activity("lonely", "video", "Lonely", is_published=True)
        r = self.get(self.viewer)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data["enabled"])
        self.assertIn("not_in_section", keys(r.data["nudges"]))

    def test_the_mcp_tool_follows_the_same_flag(self):
        self.assertIn("form_coach", self.err("staff_nudges", {}))
        FeatureFlag.objects.update_or_create(key="form_coach", defaults={"name": "Form coach", "enabled": True})
        self.assertEqual(self.ok("staff_nudges", {}, user=self.viewer), {"nudges": []})


class NotificationSuggestions(Drafts):
    def setUp(self):
        super().setUp()
        self.live = activity("loops-quiz", "quiz", "Loops quiz", questions=1, is_published=True)
        self.item = f"activity:{self.live.uid}"

    def test_a_suggestion_waits_for_review_and_writes_nothing(self):
        s = self.ok("notification_suggest", {"item": self.item, "title": "Try the loops quiz", "sub": "Five quick questions"})["suggestion"]
        self.assertEqual((s["status"], s["source"], s["kind"]), ("pending", "mcp", "notify"))
        self.assertEqual(s["payload"], {"title": "Try the loops quiz", "sub": "Five quick questions", "icon": "code", "link": "/exercise/loops-quiz"})
        self.assertFalse(Notification.objects.exists())

    def test_the_title_defaults_and_the_link_cannot_be_chosen(self):
        s = self.ok("notification_suggest", {"item": self.item, "icon": "nonsense"})["suggestion"]
        self.assertEqual((s["payload"]["title"], s["payload"]["icon"], s["payload"]["link"]), ("New: Loops quiz", "code", "/exercise/loops-quiz"))

    def test_a_draft_item_gets_no_notification(self):
        d = activity("draft-video", "video", "Draft video", is_published=False)
        self.assertIn("published", self.err("notification_suggest", {"item": f"activity:{d.uid}"}))

    def test_learner_data_is_refused(self):
        for text in ("Call 98765 43210", "mail kid@school.in"):
            self.assertIn("phone number or email", self.err("notification_suggest", {"item": self.item, "sub": text}))
        self.assertFalse(Suggestion.objects.exists())

    def test_one_waiting_suggestion_per_item(self):
        self.ok("notification_suggest", {"item": self.item})
        self.assertIn("already waiting", self.err("notification_suggest", {"item": self.item}))

    def test_accepting_makes_an_unpublished_notification(self):
        sid = self.ok("notification_suggest", {"item": self.item, "title": "Loops quiz is live"})["suggestion"]["id"]
        done = self.ok("accept_suggestion", {"id": sid})["suggestion"]
        n = Notification.objects.get()
        self.assertEqual((n.title, n.link, n.icon, n.is_published), ("Loops quiz is live", "/exercise/loops-quiz", "code", False))
        self.assertEqual((done["status"], done["result"]), ("accepted", {"notification": n.pk}))

    def test_a_viewer_cannot_propose_and_the_ai_cannot_be_asked_for_one(self):
        self.assertEqual(self.rpc("notification_suggest", {"item": self.item}, user=self.viewer)["error"]["code"], -32602)
        c = APIClient()
        tok = c.post("/api/cms/auth/login/", {"email": self.editor.email, "password": PW}, format="json").data["access"]
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {tok}")
        r = c.post("/api/cms/assist/suggest/", {"kind": "notify", "target": self.item}, format="json")
        self.assertEqual(r.status_code, 400)
