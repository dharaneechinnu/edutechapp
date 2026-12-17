"""The form coach (cms/coach.py, /api/cms/coach/check/ and the coach MCP tools): advice before a form is saved."""

import json
import uuid

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from cms import coach
from content.models import Course
from flags.models import FeatureFlag
from tests.factory import activity
from tests.test_roles import PW, make


def found(result, check):
    return [f for g in coach.GROUPS for f in result[g] if f["check"] == check]


class Rules(TestCase):
    def test_a_good_video_has_no_must_or_should(self):
        r = coach.check("video", {"title": "How loops work", "video_url": "https://x.io/v.mp4", "duration": "6:30"})
        self.assertEqual((r["must"], r["should"], r["noise"]), ([], [], []))
        self.assertEqual(r["score"], 100)

    def test_a_blank_video_form_says_what_is_missing(self):
        r = coach.check("video", {})
        self.assertEqual({f["check"] for f in r["must"]}, {"title_missing", "video_missing"})
        self.assertEqual([f["check"] for f in r["should"]], ["duration_missing"])
        self.assertEqual(r["score"], 100 - 25 * 2 - 8)

    def test_test_text_and_a_default_length_are_noise(self):
        for title in ("test", "Test 2", "asdf", "lorem ipsum dolor", "aaaaa", "123", "New course"):
            self.assertTrue(found(coach.check("course", {"title": title, "has_cover": True, "outcomes": ["x"]}), "title_placeholder"), title)
        self.assertFalse(found(coach.check("course", {"title": "Testing the water cycle", "has_cover": True}), "title_placeholder"))
        r = coach.check("video", {"title": "Loops", "video_url": "/media/a.mp4", "duration": "5:00"})
        self.assertTrue(found(r, "duration_default"))

    def test_a_title_in_tamil_is_not_flagged(self):
        self.assertFalse(found(coach.check("section", {"title": "தாவரங்கள்"}), "title_placeholder"))

    def test_a_duplicate_title_is_noise_but_the_item_itself_is_not(self):
        a = activity("loops-quiz", "quiz", "Loops quiz", questions=1)
        self.assertTrue(found(coach.check("quiz", {"title": "loops QUIZ", "questions": [{"prompt": "p", "options": ["a", "b"], "answer": 0, "why": "w"}]}), "title_duplicate"))
        self.assertFalse(found(coach.check("quiz", {"title": "Loops quiz"}, uid=a.uid), "title_duplicate"))
        # a video with the same title is a different kind of activity
        self.assertFalse(found(coach.check("video", {"title": "Loops quiz"}), "title_duplicate"))

    def test_quiz_problems(self):
        qs = [
            {"prompt": "42", "options": ["a", "a"], "answer": 5, "why": ""},
            {"prompt": "Real question", "options": ["x", ""], "answer": 0, "why": "because"},
            {"prompt": "Third", "options": ["p", "q"], "answer": 0, "why": "w"},
        ]
        r = coach.check("quiz", {"title": "Mixed quiz", "questions": qs})
        self.assertIn("Question 1.", found(r, "answer_broken")[0]["message"])
        self.assertIn("Question 1.", found(r, "why_missing")[0]["message"])
        self.assertIn("Question 2.", found(r, "options_blank")[0]["message"])
        self.assertIn("Question 1.", found(r, "options_duplicate")[0]["message"])
        self.assertIn("Question 1.", found(r, "prompt_numeric")[0]["message"])
        self.assertFalse(found(r, "answer_always_first"))  # answer 5 is not 0
        same = [{"prompt": f"Q{i}", "options": ["a", "b"], "answer": 0, "why": "w"} for i in range(3)]
        self.assertTrue(found(coach.check("quiz", {"title": "Pattern quiz", "questions": same}), "answer_always_first"))
        self.assertTrue(found(coach.check("quiz", {"title": "Empty quiz"}), "questions_missing"))

    def test_notes_game_course_reel_notification(self):
        self.assertTrue(found(coach.check("notes", {"title": "Notes on loops", "sections": [{"heading": "h", "text": " "}]}), "notes_empty"))
        self.assertTrue(found(coach.check("notes", {"title": "Notes on loops", "sections": [{"text": "t"}]}), "takeaway_missing"))
        self.assertTrue(found(coach.check("game", {"title": "Sort it out"}), "bundle_missing"))
        self.assertFalse(found(coach.check("game", {"title": "Sort it out", "bundle": 3}), "bundle_missing"))
        c = coach.check("course", {"title": "Plants and animals"})
        self.assertTrue(found(c, "cover_missing") and found(c, "outcomes_missing"))
        r = coach.check("reel", {"title": "Photosynthesis", "description": "short"})
        self.assertTrue(found(r, "video_missing") and found(r, "description_short"))
        self.assertTrue(found(coach.check("reel", {"title": "Photosynthesis"}), "description_missing"))
        self.assertTrue(found(coach.check("notification", {"title": "New reel", "link": "reels"}), "link_not_route"))
        self.assertFalse(found(coach.check("notification", {"title": "New reel", "link": "/reels"}), "link_not_route"))

    def test_learner_data_in_content_is_a_must(self):
        for text in ("Call 98765 43210 for help", "mail me at kid@school.in", "+91-9876543210"):
            r = coach.check("section", {"title": "Plants", "description": text})
            self.assertTrue(found(r, "learner_data"), text)
        self.assertFalse(found(coach.check("video", {"title": "Plants", "duration": "12:30", "description": "In 2026, 120 students"}), "learner_data"))

    def test_translation_tags(self):
        r = coach.check("section", {"title": "Plants", "translations": {"ta": {"title": "plants"}, "hi": {"title": "पौधे"}}, "tags": ["Python", "python3", "loops", "Loops"]})
        self.assertEqual([f["field"] for f in found(r, "translation_same")], ["translations.ta"])
        self.assertEqual(len(found(r, "tags_near_duplicate")), 1)  # python3 vs Python; "Loops" is the same tag, not a near copy
        many = coach.check("section", {"title": "Plants", "tags": [f"tag{chr(97 + i)}" for i in range(11)]})
        self.assertTrue(found(many, "tags_too_many"))

    def test_connections_need_a_saved_item(self):
        a = activity("lonely", "video", "Lonely video")
        self.assertEqual(coach.check("video", {"title": "Lonely video"})["connect"], [])  # unsaved: nothing to connect yet
        self.assertTrue(found(coach.check("video", {"title": "Lonely video"}, uid=a.uid), "not_in_section"))
        FeatureFlag.objects.update_or_create(key="connected_learning", defaults={"name": "Connected", "enabled": True})
        self.assertTrue(found(coach.check("video", {"title": "Lonely video"}, uid=a.uid), "no_next_step"))

    def test_junk_input_never_crashes(self):
        for draft in (None, [], "x", {"title": 5, "questions": "no", "options": None, "sections": [1, None], "tags": "a"}, {"questions": [None, 3, {"options": "x", "answer": True}]}):
            for form in coach.FORMS:
                coach.check(form, draft)
        with self.assertRaises(ValueError):
            coach.check("poem", {})

    def test_query_count_does_not_grow_with_the_form(self):
        qs = [{"prompt": f"Q{i}", "options": ["a", "b"], "answer": 0, "why": "w"} for i in range(60)]
        with CaptureQueriesContext(connection) as small:
            coach.check("quiz", {"title": "A quiz on loops", "questions": qs[:2]})
        with CaptureQueriesContext(connection) as big:
            coach.check("quiz", {"title": "A quiz on loops", "questions": qs})
        self.assertEqual(len(small), len(big))


class Endpoint(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.editor = make("coach-editor@x.io", CONTENT_ADMIN)
        cls.viewer = make("coach-viewer@x.io", CONTENT_VIEWER)

    def client_for(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    def post(self, user, body):
        return self.client_for(user).post("/api/cms/coach/check/", body, format="json")

    def on(self):
        FeatureFlag.objects.update_or_create(key="form_coach", defaults={"name": "Form coach", "enabled": True})

    def test_flag_off_answers_disabled_and_nothing_else(self):
        FeatureFlag.objects.filter(key="form_coach").update(enabled=False)
        self.assertEqual(self.post(self.editor, {"type": "video", "draft": {}}).data, {"enabled": False})

    def test_signed_out_is_refused_and_a_viewer_can_read_advice(self):
        self.on()
        self.assertEqual(APIClient().post("/api/cms/coach/check/", {"type": "video", "draft": {}}, format="json").status_code, 401)
        r = self.post(self.viewer, {"type": "video", "draft": {"title": ""}})
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data["enabled"])
        self.assertIn("title_missing", [f["check"] for f in r.data["must"]])

    def test_bad_input_is_a_400_in_plain_words(self):
        self.on()
        self.assertEqual(self.post(self.editor, {"type": "poem", "draft": {}}).status_code, 400)
        self.assertEqual(self.post(self.editor, {"type": "video", "draft": "no"}).status_code, 400)
        self.assertEqual(self.post(self.editor, {"type": "video", "draft": {}, "uid": "nope"}).status_code, 400)

    def test_it_never_writes(self):
        self.on()
        before = Course.objects.count()
        self.post(self.editor, {"type": "course", "draft": {"title": "Plants"}})
        self.assertEqual(Course.objects.count(), before)


class McpTools(Endpoint):
    def rpc(self, name, args, user=None):
        user = user or self.editor
        c = APIClient()
        tok = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json").data["access"]
        body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}}
        return c.post("/mcp/", json.dumps(body), content_type="application/json", HTTP_AUTHORIZATION=f"Bearer {tok}").json()["result"]

    def setUp(self):
        FeatureFlag.objects.update_or_create(key="ai_suggestions", defaults={"name": "AI", "enabled": True})

    def test_both_flags_gate_the_tools(self):
        off = self.rpc("coach_check_form", {"type": "video", "draft": {}})
        self.assertTrue(off["isError"])
        self.assertIn("form_coach", off["content"][0]["text"])

    def test_check_form_matches_the_endpoint(self):
        self.on()
        r = self.rpc("coach_check_form", {"type": "video", "draft": {"title": "test"}}, user=self.viewer)["structuredContent"]
        self.assertTrue(found(r, "title_placeholder"))
        self.assertTrue(self.rpc("coach_check_form", {"type": "video", "draft": {}, "uid": "nope"})["isError"])

    def test_pending_course_lists_fixes_with_a_link(self):
        self.on()
        c = Course.objects.create(slug="plants", title="Plants", tag="Science", is_published=True)
        r = self.rpc("coach_pending_course", {"course": f"course:{c.uid}"})["structuredContent"]
        self.assertIn("course_cover_missing", [i["check"] for i in r["must"]])
        self.assertTrue(r["must"][0]["fix_url"].endswith("/edit"))
        self.assertTrue(self.rpc("coach_pending_course", {"course": f"course:{uuid.uuid4()}"})["isError"])
        self.assertTrue(self.rpc("coach_pending_course", {"course": f"reel:{uuid.uuid4()}"})["isError"])
