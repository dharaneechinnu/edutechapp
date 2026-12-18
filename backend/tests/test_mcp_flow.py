"""End-to-end flow of the MCP, driven the way an AI client drives it: JSON-RPC over HTTP, from the handshake to a
finished set of drafts, for a programming course and a soft-skills course. Checks the whole chain and that nothing
ever reaches students."""

from flags.models import FeatureFlag
from content.models import Activity, Course, CourseSection, Module, SectionActivity
from tests.test_mcp_orchestra import Orchestra

CODE_Q = {"kind": "mcq", "prompt": "What does this print?", "options": ["1", "2", "3"], "answer": 1, "why": "The loop runs twice, so i ends at 2."}
SCENE_Q = {"kind": "mcq", "prompt": "Your teammate misses the deadline for the second time. What do you do first?", "options": ["Tell the whole class", "Ask privately what is blocking them", "Do their work silently"], "answer": 1, "why": "Asking first is fair and keeps trust. The other two hide the problem or embarrass them."}


class Flow(Orchestra):
    def setUp(self):
        super().setUp()
        FeatureFlag.objects.update_or_create(key="form_coach", defaults={"name": "Coach", "enabled": True})

    def build_course(self, pack, topic, video_minutes, question):
        plan = self.ok("course_plan_from_pack", {"pack": pack, "topic": topic, "sections": 2})
        self.assertEqual(len(plan["sections"]), 2)
        # the course, previewed then saved
        made = {"title": topic, "tag": plan["course"]["tag"], "level": plan["course"]["level"], "hours": plan["course"]["hours"], "outcomes": ["Use the idea in a small example"]}
        self.assertTrue(self.ok("course_create_draft", made)["dry_run"])
        course = self.ok("course_create_draft", {**made, "dry_run": False, "is_published": True})["created"]
        self.assertFalse(course["is_published"])
        prev_quiz = None
        for n, sec in enumerate(plan["sections"], 1):
            s = self.ok("section_create", {"title": f"Part {n}: {topic}", "course": course["course"], "dry_run": False})["created"]["section"]
            vid = self.ok("video_create_draft", {"title": f"{topic} idea {n}", "video_url": "https://example.com/v.mp4", "duration": video_minutes, "dry_run": False})["created"]["item"]
            quiz = self.ok("quiz_create_draft", {"title": f"{topic} check {n}", "questions": [question], "dry_run": False})["created"]["item"]
            for item in (vid, quiz):
                self.ok("section_attach_activity", {"section": s, "activity": item, "dry_run": False})
            rule = sec["unlock_rule"]
            if rule:  # the plan gates this section's first lesson on the previous checkpoint quiz
                self.ok("section_set_unlock_rule", {"section": s, "activity": vid, "required_activity": prev_quiz, "required_min_score": rule["required_min_score"], "dry_run": False})
            prev_quiz = quiz
            self.assertTrue(self.ok("lesson_lint", {"item": vid, "pack": pack})["ok"])
            self.assertTrue(self.ok("lesson_lint", {"item": quiz, "pack": pack})["ok"])
        tree = self.ok("course_get_tree", {"course": course["course"]})
        self.assertEqual([len(s["activities"]) for s in tree["sections"]], [2, 2])
        # what is left for a person: the cover picture is uploaded in the CMS, and drafts are published there
        left = {m["check"] for m in self.ok("coach_pending_course", {"course": course["course"]})["must"]}
        self.assertEqual(left, {"course_cover_missing", "course_no_sections", "section_empty"})
        return course

    def test_handshake_and_access(self):
        from rest_framework.test import APIClient

        self.assertEqual(APIClient().post("/mcp/", "{}", content_type="application/json").status_code, 401)
        init = self.rpc_raw("initialize", {"protocolVersion": "2025-06-18"})["result"]
        self.assertEqual(init["serverInfo"]["name"], "curiomate-cms")
        writer = {t["name"] for t in self.rpc_raw("tools/list", {})["result"]["tools"]}
        reader = {t["name"] for t in self.rpc_raw("tools/list", {}, user=self.viewer)["result"]["tools"]}
        self.assertTrue(reader < writer)
        self.assertIn("project_status", reader)
        self.assertNotIn("course_create_draft", reader)
        self.assertIn("Your role can only read", str(self.rpc_raw("tools/call", {"name": "course_create_draft", "arguments": {"title": "x", "tag": "y"}}, user=self.viewer)))

    def test_programming_course_flow_ends_as_drafts(self):
        status = self.ok("project_status", {})
        self.assertEqual(status["content"]["courses"], {"published": 0, "draft": 0})
        course = self.build_course("software-developer", "Python loops", "8:00", CODE_Q)
        self.assertEqual((Course.objects.count(), CourseSection.objects.count(), Activity.objects.count()), (1, 2, 4))
        self.assertFalse(Course.objects.filter(is_published=True).exists())
        self.assertFalse(Activity.objects.filter(is_published=True).exists())
        self.assertEqual(SectionActivity.objects.filter(required_min_score=70).count(), 1)
        after = self.ok("project_status", {})["content"]
        self.assertEqual((after["courses"], after["activities"]["video"], after["activities"]["quiz"]), ({"published": 0, "draft": 1}, 2, 2))
        self.assertTrue(course["edit_url"].startswith("/courses/"))

    def test_soft_skills_course_flow_has_no_pass_mark(self):
        self.build_course("soft-skills", "Handling teamwork", "4:00", SCENE_Q)
        self.assertFalse(SectionActivity.objects.filter(required_min_score__isnull=False).exists())
        self.assertFalse(Course.objects.filter(is_published=True).exists())

    def test_lint_catches_what_a_weak_draft_misses_and_the_ai_can_fix_it(self):
        weak = self.ok("quiz_create_draft", {"title": "Weak", "questions": [{"prompt": "Pick", "options": ["a", "b"], "answer": 0}], "dry_run": False})["created"]["item"]
        first = self.ok("lesson_lint", {"item": weak, "pack": "soft-skills"})
        self.assertFalse(first["ok"])
        self.ok("quiz_add_questions", {"quiz": weak, "questions": [SCENE_Q], "dry_run": False})
        self.assertEqual(len(self.ok("lesson_lint", {"item": weak, "pack": "soft-skills"})["must_fix"]), 1)

    def test_nothing_can_publish_or_delete(self):
        names = {t["name"] for t in self.rpc_raw("tools/list", {})["result"]["tools"]}
        self.assertFalse({n for n in names if any(w in n for w in ("publish", "delete", "remove"))})
        self.assertIn("Unknown tool", str(self.rpc_raw("tools/call", {"name": "publish_course", "arguments": {}})))

    def test_a_published_course_is_left_alone(self):
        c = Course.objects.create(title="Live", tag="Programming", is_published=True)
        self.assertIn("published", self.err("course_update", {"course": f"course:{c.uid}", "title": "Hacked", "dry_run": False}))
        c.refresh_from_db()
        self.assertEqual(c.title, "Live")

    def test_a_gate_across_sections_works_and_a_loop_is_refused(self):
        self.build_course("software-developer", "Loops", "8:00", CODE_Q)
        first, second = [SectionActivity.objects.filter(module=m).order_by("order") for m in Module.objects.order_by("id")]
        a, b = first.last(), second.first()  # section 1's quiz gates section 2's video (the plan's rule)
        self.assertEqual(b.required_item, a)
        text = self.err("section_set_unlock_rule", {"section": str(first.first().module.uid), "activity": f"activity:{a.activity.uid}", "required_activity": f"activity:{b.activity.uid}", "dry_run": False})
        self.assertIn("loop", text)
