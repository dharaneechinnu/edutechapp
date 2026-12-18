"""The orchestra in the MCP: team roles and prompts, project status, and the programming and soft-skill packs."""

import json

from accounts.roles import CONTENT_VIEWER
from assist import mcp_tools, team
from content.models import Activity, ActivityNote, ActivityVideo, Question
from tests.test_mcp_drafts import Drafts


class Orchestra(Drafts):
    def rpc_raw(self, method, params, user=None):
        from rest_framework.test import APIClient
        from tests.test_roles import PW

        user = user or self.editor
        c = APIClient()
        tok = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json").data["access"]
        body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
        return c.post("/mcp/", json.dumps(body), content_type="application/json", HTTP_AUTHORIZATION=f"Bearer {tok}").json()

    def test_every_role_only_names_real_tools(self):
        for rid, r in team.ROLES.items():
            for t in r["tools"]:
                self.assertIn(t, mcp_tools.TOOLS, f"{rid} names unknown tool {t}")

    def test_no_tool_can_publish(self):
        self.assertFalse([n for n in mcp_tools.TOOLS if "publish" in n and n not in ("publish_request", "publish_status")])

    def test_prompts_list_and_get(self):
        names = [p["name"] for p in self.rpc_raw("prompts/list", {})["result"]["prompts"]]
        self.assertIn("producer", names)
        r = self.rpc_raw("prompts/get", {"name": "course-designer", "arguments": {"brief": "Python for Class 11"}})["result"]
        text = r["messages"][0]["content"]["text"]
        self.assertIn("Python for Class 11", text)
        self.assertIn("never publish", text)
        self.assertIn("error", self.rpc_raw("prompts/get", {"name": "nope"}))
        self.assertIn("error", self.rpc_raw("prompts/get", {"name": "producer", "arguments": {"brief": "x" * 2001}}))

    def test_initialize_advertises_prompts(self):
        r = self.rpc_raw("initialize", {"protocolVersion": "2025-06-18"})["result"]
        self.assertIn("prompts", r["capabilities"])

    def test_status_reads_what_is_built_from_the_registry(self):
        s = self.ok("project_status", {}, user=self.viewer)
        caps = {c["capability"]: c for c in s["capabilities"]}
        self.assertEqual(caps["Programming and soft-skill course packs"]["state"], "built")
        self.assertEqual(caps["Games content"]["state"], "built")
        self.assertEqual(caps["Reels and video"]["state"], "missing")
        self.assertEqual(caps["Ask approval before publishing"]["state"], "missing")
        self.assertEqual(s["tools"]["total"], len(mcp_tools.TOOLS))
        self.assertIn("No tool publishes", s["rule"])
        self.assertNotIn("email", json.dumps(s))

    def test_roles_are_readable_by_a_viewer(self):
        self.assertEqual(len(self.ok("team_roles", {}, user=self.viewer)["roles"]), len(team.ROLES))

    def test_pack_list_and_get(self):
        packs = {p["pack"]: p for p in self.ok("skill_pack_list", {}, user=self.viewer)["packs"]}
        self.assertEqual(set(packs), {"software-developer", "soft-skills"})
        self.assertIn("Git and working in a team", packs["software-developer"]["missing_tracks"])
        self.assertTrue(self.ok("skill_pack_get", {"pack": "soft-skills"})["limits"])
        self.assertIn("Unknown pack", self.err("skill_pack_get", {"pack": "cooking"}))

    def test_plan_for_a_programming_course(self):
        p = self.ok("course_plan_from_pack", {"pack": "software-developer", "topic": "Python basics", "level": "Beginner", "sections": 3})
        self.assertEqual((p["course"]["title"], p["course"]["tag"], len(p["sections"])), ("Python basics", "Programming", 3))
        self.assertEqual([x["type"] for x in p["sections"][0]["lessons"]], ["video", "notes", "quiz", "custom", "quiz"])
        self.assertIsNone(p["sections"][0]["unlock_rule"])
        self.assertEqual(p["sections"][1]["unlock_rule"], {"on_lesson": "2.1", "required_activity": "1.checkpoint", "required_min_score": 70})
        self.assertEqual(p["course"]["hours"], "1h 54m")
        self.assertFalse(Activity.objects.exists())

    def test_plan_for_a_soft_skills_course_has_no_pass_mark(self):
        p = self.ok("course_plan_from_pack", {"pack": "soft-skills", "topic": "Interview communication"})
        self.assertEqual(len(p["sections"]), 4)
        self.assertTrue(all(s["unlock_rule"] is None for s in p["sections"]))
        self.assertTrue(any("shaming" in r for r in p["rules"]))

    def test_plan_validates_input(self):
        self.assertIn("topic", self.err("course_plan_from_pack", {"pack": "soft-skills", "topic": " "}))
        self.assertIn("level", self.err("course_plan_from_pack", {"pack": "soft-skills", "topic": "x", "level": "Expert"}))
        self.assertIn("sections", self.err("course_plan_from_pack", {"pack": "soft-skills", "topic": "x", "sections": 9}))

    def test_lint_programming_lessons(self):
        n = Activity.objects.create(title="Loops", type="notes")
        ActivityNote.objects.create(activity=n, sections=[{"heading": "Loop", "text": "x"}], takeaway="")
        r = self.ok("lesson_lint", {"item": f"activity:{n.uid}", "pack": "software-developer"})
        self.assertFalse(r["ok"])
        self.assertTrue(any("takeaway" in m for m in r["must_fix"]))
        self.assertTrue(any("code sample" in m for m in r["should_improve"]))
        v = Activity.objects.create(title="Intro", type="video")
        ActivityVideo.objects.create(activity=v, video_url="https://example.com/v.mp4", duration="12:00")
        self.assertTrue(any("over 10" in m for m in self.ok("lesson_lint", {"item": f"activity:{v.uid}", "pack": "software-developer"})["should_improve"]))

    def test_lint_soft_skill_quiz_needs_scenarios_and_reasons(self):
        q = Activity.objects.create(title="Email", type="quiz")
        Question.objects.create(exercise=q, prompt="Pick one", options=["a", "b"], answer=0, why="")
        r = self.ok("lesson_lint", {"item": f"activity:{q.uid}", "pack": "soft-skills"})
        self.assertFalse(r["ok"])
        self.assertEqual(len(r["should_improve"]), 2)

    def test_lint_refuses_other_item_kinds(self):
        self.assertIn("activity", self.err("lesson_lint", {"item": "course:3f2c0f3e-0000-4000-8000-000000000000", "pack": "soft-skills"}))
