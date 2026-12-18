"""MCP tools that build content as drafts (assist/mcp_tools/draft_tools.py): preview first, drafts only, nothing published."""

import json
import uuid
from unittest import mock

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from content.models import Activity, Course, CourseSection, Module, SectionActivity
from flags.models import FeatureFlag
from tests.factory import activity
from tests.test_roles import PW, make

GOOD_Q = [{"prompt": "What does a loop do?", "options": ["Repeats", "Stops"], "answer": 0, "why": "It runs the block again."}]


class Drafts(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.editor = make("draft-editor@x.io", CONTENT_ADMIN)
        cls.viewer = make("draft-viewer@x.io", CONTENT_VIEWER)

    def setUp(self):
        cache.clear()
        FeatureFlag.objects.update_or_create(key="ai_suggestions", defaults={"name": "AI", "enabled": True})

    def rpc(self, name, args, user=None):
        user = user or self.editor
        c = APIClient()
        tok = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json").data["access"]
        body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}}
        return c.post("/mcp/", json.dumps(body), content_type="application/json", HTTP_AUTHORIZATION=f"Bearer {tok}").json()

    def call(self, name, args, user=None):
        r = self.rpc(name, args, user)["result"]
        return r, (r.get("structuredContent") or {})

    def ok(self, name, args, **kw):
        r, data = self.call(name, args, **kw)
        self.assertFalse(r["isError"], r["content"][0]["text"])
        return data

    def err(self, name, args, **kw):
        r, _ = self.call(name, args, **kw)
        self.assertTrue(r["isError"], f"{name} should have been refused")
        return r["content"][0]["text"]


class CreateDrafts(Drafts):
    def test_a_preview_is_the_default_and_saves_nothing(self):
        data = self.ok("video_create_draft", {"title": "How loops work", "video_url": "https://x.io/v.mp4", "duration": "6:30"})
        self.assertTrue(data["dry_run"])
        self.assertFalse(Activity.objects.exists())
        self.assertIn("advice", data)

    def test_dry_run_false_saves_a_draft_made_by_the_caller(self):
        data = self.ok("video_create_draft", {"title": "How loops work", "video_url": "https://x.io/v.mp4", "duration": "6:30", "dry_run": False})
        a = Activity.objects.get()
        self.assertEqual((a.type, a.is_published, a.created_by), ("video", False, self.editor))
        self.assertEqual(a.video.video_url, "https://x.io/v.mp4")
        self.assertEqual(data["created"]["item"], f"activity:{a.uid}")
        self.assertEqual(data["created"]["is_published"], False)

    def test_a_published_flag_in_the_input_is_ignored(self):
        data = self.ok("course_create_draft", {"title": "Plants", "tag": "Science", "outcomes": ["Name the parts"], "is_published": True, "dry_run": False})
        c = Course.objects.get()
        self.assertFalse(c.is_published)
        self.assertEqual(data["created"]["course"], f"course:{c.uid}")

    def test_a_bad_quiz_is_refused_in_plain_words(self):
        bad = [{"prompt": "Q", "options": ["a", "b"], "answer": 5}]
        self.assertIn("right answer", self.err("quiz_create_draft", {"title": "Bad", "questions": bad, "dry_run": False}))
        self.assertFalse(Activity.objects.exists())

    def test_quiz_create_add_and_lint(self):
        q = self.ok("quiz_create_draft", {"title": "Loops quiz", "questions": GOOD_Q, "dry_run": False})["created"]["item"]
        more = [{"prompt": "What is an index?", "options": ["A position", "A loop"], "answer": 0}]
        self.assertEqual(self.ok("quiz_add_questions", {"quiz": q, "questions": more})["total_after"], 2)  # preview
        self.assertEqual(Activity.objects.get().questions.count(), 1)
        self.assertEqual(self.ok("quiz_add_questions", {"quiz": q, "questions": more, "dry_run": False})["questions"], 2)
        lint = self.ok("quiz_lint", {"quiz": q})
        self.assertIn("why_missing", [f["check"] for f in lint["should"]])

    def test_video_media_and_check(self):
        v = self.ok("video_create_draft", {"title": "Plants", "dry_run": False})["created"]["item"]
        self.assertFalse(self.ok("video_check_media", {"video": v})["has_video"])
        self.ok("video_set_media", {"video": v, "video_url": "https://x.io/p.mp4", "duration": "4:10", "dry_run": False})
        self.assertTrue(self.ok("video_check_media", {"video": v})["has_video"])
        self.assertEqual(Activity.objects.get().video.duration, "4:10")
        self.assertIn("Send video_url", self.err("video_set_media", {"video": v}))

    def test_writes_are_limited_per_minute(self):
        with mock.patch("assist.mcp_tools.drafts.WRITES_PER_MINUTE", 1):
            self.ok("video_create_draft", {"title": "One", "dry_run": False})
            self.assertIn("Too many", self.err("video_create_draft", {"title": "Two", "dry_run": False}))


class OnlyDrafts(Drafts):
    def test_a_published_item_is_not_changed_by_a_tool(self):
        a = activity("live-video", "video", "Live video", is_published=True)
        self.assertIn("published", self.err("video_set_media", {"video": f"activity:{a.uid}", "video_url": "https://x.io/a.mp4", "dry_run": False}))
        quiz = activity("live-quiz", "quiz", "Live quiz", questions=1, is_published=True)
        self.assertIn("published", self.err("quiz_add_questions", {"quiz": f"activity:{quiz.uid}", "questions": GOOD_Q, "dry_run": False}))
        c = Course.objects.create(slug="live", title="Live", tag="x", is_published=True)
        self.assertIn("published", self.err("course_update", {"course": f"course:{c.uid}", "title": "New", "dry_run": False}))
        self.assertIn("published", self.err("course_reorder_sections", {"course": f"course:{c.uid}", "sections": []}))
        self.assertEqual(Course.objects.get().title, "Live")

    def test_wrong_kind_or_missing_item(self):
        q = activity("a-quiz", "quiz", "A quiz", questions=1)
        self.assertIn("not a video", self.err("video_check_media", {"video": f"activity:{q.uid}"}))
        self.assertIn("no activity", self.err("video_check_media", {"video": f"activity:{uuid.uuid4()}"}))

    def test_viewers_read_but_cannot_write(self):
        c = Course.objects.create(slug="d", title="D", tag="x", is_published=False)
        self.assertEqual(self.ok("course_get_tree", {"course": f"course:{c.uid}"}, user=self.viewer)["title"], "D")
        denied = self.rpc("video_create_draft", {"title": "x", "dry_run": False}, user=self.viewer)
        self.assertEqual(denied["error"]["code"], -32602)
        self.assertFalse(Activity.objects.exists())


class Sections(Drafts):
    def setUp(self):
        super().setUp()
        self.course = Course.objects.create(slug="draft-course", title="Draft course", tag="x", is_published=False)
        self.v = activity("vid", "video", "Intro video", is_published=False)
        self.q = activity("qz", "quiz", "Check quiz", questions=1, is_published=False)

    def make_section(self, **kw):
        return self.ok("section_create", {"title": "Basics", "dry_run": False, **kw})["created"]["section"]

    def test_create_in_a_draft_course_attach_reorder(self):
        s1 = self.make_section(course=f"course:{self.course.uid}")
        s2 = self.make_section(course=f"course:{self.course.uid}")
        self.assertEqual(list(CourseSection.objects.filter(course=self.course).order_by("order").values_list("module__uid", flat=True)), [uuid.UUID(s1), uuid.UUID(s2)])
        self.ok("section_attach_activity", {"section": s1, "activity": f"activity:{self.v.uid}", "dry_run": False})
        self.ok("section_attach_activity", {"section": s1, "activity": f"activity:{self.q.uid}", "dry_run": False})
        self.assertEqual(list(SectionActivity.objects.filter(module__uid=s1).order_by("order").values_list("activity__slug", flat=True)), ["vid", "qz"])
        self.assertIn("already", self.err("section_attach_activity", {"section": s1, "activity": f"activity:{self.v.uid}", "dry_run": False}))
        tree = self.ok("course_get_tree", {"course": f"course:{self.course.uid}"})
        self.assertEqual([len(s["activities"]) for s in tree["sections"]], [2, 0])
        self.ok("course_reorder_sections", {"course": f"course:{self.course.uid}", "sections": [s2, s1], "dry_run": False})
        self.assertEqual(self.ok("course_get_tree", {"course": f"course:{self.course.uid}"})["sections"][0]["section"], s2)
        self.assertIn("every section", self.err("course_reorder_sections", {"course": f"course:{self.course.uid}", "sections": [s1]}))

    def test_a_published_course_is_left_alone(self):
        live = Course.objects.create(slug="live-c", title="Live", tag="x", is_published=True)
        self.assertIn("published", self.err("section_create", {"title": "Basics", "course": f"course:{live.uid}", "dry_run": False}))
        m = Module.objects.create(title="In live")
        CourseSection.objects.create(course=live, module=m, order=0)
        self.assertIn("published course", self.err("section_attach_activity", {"section": str(m.uid), "activity": f"activity:{self.v.uid}", "dry_run": False}))
        self.assertFalse(SectionActivity.objects.exists())

    def test_unlock_rules(self):
        s = self.make_section()
        for a in (self.v, self.q):
            self.ok("section_attach_activity", {"section": s, "activity": f"activity:{a.uid}", "dry_run": False})
        item = f"activity:{self.q.uid}"
        self.ok("section_set_unlock_rule", {"section": s, "activity": item, "required_activity": f"activity:{self.v.uid}", "available_from": "2027-01-01T09:00:00+05:30", "dry_run": False})
        p = SectionActivity.objects.get(activity=self.q)
        self.assertEqual(p.required_item.activity, self.v)
        self.assertIsNotNone(p.available_from)
        self.assertIn("minimum score only works on a quiz", self.err("section_set_unlock_rule", {"section": s, "activity": item, "required_min_score": 60}))
        v = f"activity:{self.v.uid}"
        self.assertIn("loop", self.err("section_set_unlock_rule", {"section": s, "activity": v, "required_activity": item, "required_min_score": 60, "dry_run": False}))  # the quiz already needs the video
        self.ok("section_set_unlock_rule", {"section": s, "activity": item, "required_activity": None, "dry_run": False})
        self.ok("section_set_unlock_rule", {"section": s, "activity": v, "required_activity": item, "required_min_score": 60, "dry_run": False})
        self.assertEqual(SectionActivity.objects.get(activity=self.v).required_min_score, 60)
        self.assertIn("needs required_activity", self.err("section_set_unlock_rule", {"section": s, "activity": item, "required_activity": None, "required_min_score": 50}))
        self.assertIn("date and time", self.err("section_set_unlock_rule", {"section": s, "activity": item, "available_from": "tomorrow"}))
        self.assertIn("different activity", self.err("section_set_unlock_rule", {"section": s, "activity": item, "required_activity": item}))
        self.assertIn("Send available_from", self.err("section_set_unlock_rule", {"section": s, "activity": item}))
