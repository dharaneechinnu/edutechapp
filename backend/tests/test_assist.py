"""Connected learning, phase 3: the AI content assistant (suggest, validate, accept, reject) and the /mcp/ endpoint.
No real AI provider is called: either `assist.service.chat` or the OpenAI SDK client is replaced with a fake."""

import json
from types import SimpleNamespace
from unittest import mock

from django.test import override_settings
from rest_framework.test import APIClient

from ai_providers.client import AIUnavailable
from ai_providers.models import AIProvider, AIUsage
from assist.models import Suggestion
from flags.models import FeatureFlag
from learning.models import ContentLink, ContentMeta, LearningPath, Subject, Topic
from tests.test_ai import FakeOpenAI, openai_response
from tests.test_learning_links import LinksBase, ref
from tests.test_roles import PW


def answer(obj_or_text, refused=False):
    text = obj_or_text if isinstance(obj_or_text, str) else json.dumps(obj_or_text)
    return SimpleNamespace(text=text, refused=refused, provider=SimpleNamespace(model="m-1", __str__=lambda self: "Fake"))


class AssistBase(LinksBase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.subject = Subject.objects.create(name="Computer science", slug="cs")
        cls.topic = Topic.objects.create(subject=cls.subject, name="Loops", slug="loops")

    def setUp(self):
        super().setUp()
        FeatureFlag.objects.update_or_create(key="ai_suggestions", defaults={"name": "AI suggestions", "enabled": True})

    def suggest(self, kind, target, replies, who=None):
        with mock.patch("assist.service.chat", side_effect=replies) as chat:
            r = self.as_(who or self.editor).post("/api/cms/assist/suggest/", {"kind": kind, "target": target}, format="json")
        return r, chat


class Suggest(AssistBase):
    def test_metadata_is_validated_and_accepting_marks_it_as_ai(self):
        reply = {"description": "Practise <b>loops</b>.", "subject": "computer science", "topic": "Loops", "tags": ["For Loops", "for loops", 3], "difficulty": "core", "minutes": 5, "objectives": ["Trace a loop"], "subtopic": "Made up"}
        r, chat = self.suggest("metadata", ref("activity", self.quiz), [answer(reply)])
        self.assertEqual(r.status_code, 201, r.data)
        p = r.data["payload"]
        self.assertEqual((p["description"], p["subject"], p["topic"], p["tags"]), ("Practise bloops/b.", "Computer science", "Loops", ["for loops"]))
        self.assertNotIn("subtopic", p)
        system = chat.call_args.args[0]
        self.assertIn("Loops quiz", system[1])
        self.assertEqual(chat.call_args.kwargs["feature"], "assist")
        self.assertFalse(ContentMeta.objects.exists(), "nothing is written before a person accepts")
        done = self.as_(self.editor).post(f"/api/cms/assist/suggestions/{r.data['id']}/accept/", {}, format="json")
        self.assertEqual(done.data["status"], "accepted")
        meta = ContentMeta.objects.get(uid=self.quiz.uid)
        self.assertEqual((meta.topic, meta.difficulty, meta.reviewed, meta.origin["topic"]), (self.topic, "core", False, "ai"))
        again = self.as_(self.editor).post(f"/api/cms/assist/suggestions/{r.data['id']}/accept/", {}, format="json")
        self.assertEqual(again.status_code, 400)

    def test_bad_json_retries_once_then_fails_without_writing(self):
        r, chat = self.suggest("links", ref("reel", self.reel), [answer("not json"), answer({"links": [{"target": "activity:nope", "relation": "next"}]})])
        self.assertEqual((r.status_code, r.data["status"]), (200, "failed"))
        self.assertIn("could not be used", r.data["error"])
        self.assertEqual(chat.call_count, 2)
        self.assertIn("could not be used", chat.call_args.args[1][-1]["content"])
        fixed, _ = self.suggest("links", ref("reel", self.reel), [answer("```json\n{oops"), answer({"links": [{"target": ref("activity", self.quiz), "relation": "practice", "note": "Try it"}, {"target": ref("reel", self.reel), "relation": "next"}, {"target": ref("activity", self.note), "relation": "teleport"}]})])
        self.assertEqual(fixed.data["status"], "pending")
        self.assertEqual([x["title"] for x in fixed.data["payload"]["links"]], ["Loops quiz"])

    def test_edit_then_accept_writes_the_edit_and_reject_writes_nothing(self):
        r, _ = self.suggest("links", ref("reel", self.reel), [answer({"links": [{"target": ref("activity", self.quiz), "relation": "practice"}]})])
        edited = {"links": [{"target": ref("activity", self.note), "relation": "related", "note": "Read this"}]}
        d = self.as_(self.editor).post(f"/api/cms/assist/suggestions/{r.data['id']}/accept/", {"payload": edited}, format="json").data
        self.assertEqual(d["status"], "edited")
        link = ContentLink.objects.get()
        self.assertEqual((link.target_uid, link.origin, link.note), (self.note.uid, "ai", "Read this"))
        r2, _ = self.suggest("links", ref("reel", self.reel), [answer({"links": [{"target": ref("activity", self.video), "relation": "next"}]})])
        self.assertEqual(self.as_(self.editor).post(f"/api/cms/assist/suggestions/{r2.data['id']}/reject/", {}, format="json").data["status"], "rejected")
        self.assertEqual(ContentLink.objects.count(), 1)

    def test_accepted_path_is_an_unpublished_draft(self):
        r, _ = self.suggest("path", ref("reel", self.reel), [answer({"title": "Loops route", "steps": [{"item": ref("reel", self.reel)}, {"item": ref("activity", self.hidden)}, {"item": ref("activity", self.quiz)}]})])
        self.assertEqual(len(r.data["payload"]["steps"]), 2, "draft items are dropped")
        d = self.as_(self.editor).post(f"/api/cms/assist/suggestions/{r.data['id']}/accept/", {}, format="json").data
        path = LearningPath.objects.get(pk=d["result"]["path"])
        self.assertFalse(path.is_published)
        self.assertEqual(path.steps.count(), 2)

    def test_roles_flag_provider_failure_and_refusal(self):
        r, _ = self.suggest("metadata", ref("activity", self.quiz), [answer({})], who=self.viewer)
        self.assertEqual(r.status_code, 403)
        self.assertEqual(self.as_(self.viewer).get("/api/cms/assist/suggestions/").status_code, 200)
        r, _ = self.suggest("metadata", ref("activity", self.quiz), AIUnavailable("none"))
        self.assertEqual(r.data["status"], "failed")
        self.assertIn("No AI provider", r.data["error"])
        r, _ = self.suggest("metadata", ref("activity", self.quiz), [answer("no", refused=True)])
        self.assertIn("declined", r.data["error"])
        FeatureFlag.objects.filter(key="ai_suggestions").update(enabled=False)
        r, _ = self.suggest("metadata", ref("activity", self.quiz), [answer({})])
        self.assertEqual(r.status_code, 403)
        self.assertIn("switched off", str(r.data))

    @override_settings(AI_KEYS_SECRET="test-secret")
    def test_works_through_an_openai_compatible_provider(self):
        p = AIProvider(name="Other", kind="deepseek", model="deepseek-chat", priority=1)
        p.set_key("sk-test-1234567890")
        p.save()
        FakeOpenAI.calls = []
        reply = openai_response(json.dumps({"duplicates": [{"item": ref("activity", self.video), "reason": "Same lesson"}]}))
        with mock.patch("ai_providers.client.openai.OpenAI", FakeOpenAI), mock.patch.object(FakeOpenAI, "_create", lambda self, **kw: reply):
            r = self.as_(self.editor).post("/api/cms/assist/suggest/", {"kind": "duplicate", "target": ref("activity", self.quiz)}, format="json")
        self.assertEqual(r.data["status"], "pending", r.data)
        self.assertEqual(r.data["payload"]["duplicates"][0]["title"], "Loops explained")
        self.assertTrue(AIUsage.objects.filter(feature="assist", ok=True).exists())
        self.assertEqual(Suggestion.objects.get().provider_label, str(p)[:80])


class MCP(AssistBase):
    def token(self, user):
        r = APIClient().post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        return r.data["access"]

    def rpc(self, method, params=None, user=None, id_=1, token=None):
        body = {"jsonrpc": "2.0", "method": method, **({"id": id_} if id_ is not None else {}), **({"params": params} if params is not None else {})}
        c = APIClient()
        tok = token if token is not None else self.token(user or self.editor)
        return c.post("/mcp/", json.dumps(body), content_type="application/json", **({"HTTP_AUTHORIZATION": f"Bearer {tok}"} if tok else {}))

    def call(self, name, args, user=None):
        return self.rpc("tools/call", {"name": name, "arguments": args}, user=user).json()["result"]

    def test_initialize_list_and_auth(self):
        self.assertEqual(self.rpc("initialize", token="").status_code, 401)
        init = self.rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "t", "version": "1"}}).json()
        self.assertEqual((init["result"]["protocolVersion"], init["result"]["serverInfo"]["name"]), ("2025-06-18", "curiomate-cms"))
        self.assertEqual(self.rpc("notifications/initialized", id_=None).status_code, 202)
        names = {t["name"] for t in self.rpc("tools/list").json()["result"]["tools"]}
        self.assertTrue({"search_content", "propose_links", "accept_suggestion"} <= names)
        self.assertFalse({n for n in names if "publish" in n or "delete" in n})
        viewer_names = {t["name"] for t in self.rpc("tools/list", user=self.viewer).json()["result"]["tools"]}
        self.assertNotIn("propose_links", viewer_names)
        self.assertIn("search_content", viewer_names)
        denied = self.rpc("tools/call", {"name": "propose_links", "arguments": {}}, user=self.viewer).json()
        self.assertEqual(denied["error"]["code"], -32602)
        self.assertEqual(self.rpc("nope").json()["error"]["code"], -32601)
        bad = APIClient().post("/mcp/", "{", content_type="application/json", HTTP_AUTHORIZATION=f"Bearer {self.token(self.editor)}")
        self.assertEqual(bad.json()["error"]["code"], -32700)
        self.assertEqual(APIClient().get("/mcp/", HTTP_AUTHORIZATION=f"Bearer {self.token(self.editor)}").status_code, 405)
        FeatureFlag.objects.filter(key="ai_suggestions").update(enabled=False)
        self.assertEqual(self.rpc("tools/list").status_code, 403)

    def test_read_and_propose_through_review(self):
        found = self.call("search_content", {"q": "loops", "kind": "activity"})
        self.assertIn("Loops quiz", found["content"][0]["text"])
        item = self.call("get_content", {"item": ref("activity", self.quiz)})["structuredContent"]
        self.assertEqual(item["item"]["title"], "Loops quiz")
        bad = self.call("propose_links", {"item": ref("reel", self.reel), "links": [{"target": "activity:zzz", "relation": "next"}]})
        self.assertTrue(bad["isError"])
        ok = self.call("propose_links", {"item": ref("reel", self.reel), "links": [{"target": ref("activity", self.quiz), "relation": "practice"}]})["structuredContent"]
        s = Suggestion.objects.get(pk=ok["suggestion"]["id"])
        self.assertEqual((s.source, s.status), ("mcp", "pending"))
        self.assertFalse(ContentLink.objects.exists())
        self.assertEqual(self.call("accept_suggestion", {"id": s.pk})["structuredContent"]["suggestion"]["status"], "accepted")
        self.assertEqual(ContentLink.objects.get().origin, "ai")
        path = self.call("propose_path", {"title": "Draft", "steps": [{"item": ref("reel", self.reel)}, {"item": ref("activity", self.quiz)}]})
        self.assertFalse(path["isError"])

    def test_calls_are_rate_limited_per_staff_member(self):
        from unittest import mock as m

        tok = self.token(self.editor)
        with m.patch("assist.mcp.PER_MINUTE", 2):
            codes = [self.rpc("ping", token=tok).status_code for _ in range(3)]
        self.assertEqual(codes, [200, 200, 429])


class MCPRegistry(MCP):
    def test_a_tool_name_used_twice_fails_loudly(self):
        from assist import mcp_tools
        from assist.mcp_tools import read_tools

        with self.assertRaises(RuntimeError) as e:
            mcp_tools.build((read_tools, read_tools))
        self.assertIn("search_content", str(e.exception))

    def test_every_tool_has_a_schema_and_none_publishes_or_deletes(self):
        from assist import mcp_tools

        for name, tool in mcp_tools.TOOLS.items():
            self.assertEqual(tool.schema["type"], "object", name)
            self.assertTrue(tool.description, name)
            self.assertNotRegex(name, "publish|delete")

    def test_field_schema_lists_what_a_form_accepts(self):
        r = self.call("field_schema", {"type": "video"})["structuredContent"]
        fields = {f["name"]: f for p in r["parts"] for f in p["fields"]}
        self.assertTrue(fields["title"]["required"])
        self.assertEqual(fields["title"]["max_length"], 80)
        self.assertIn("video_url", fields)
        self.assertNotIn("slug", fields)  # the server makes it
        self.assertNotIn("uid", fields)
        self.assertIn("drafts", " ".join(r["notes"]))

    def test_field_schema_covers_every_form_and_refuses_unknown_ones(self):
        from assist.mcp_tools.schema_tools import FORMS

        for form in FORMS:
            self.assertFalse(self.call("field_schema", {"type": form})["isError"], form)
        self.assertTrue(self.call("field_schema", {"type": "nope"})["isError"])

    def test_viewers_can_read_the_schema(self):
        r = self.rpc("tools/call", {"name": "field_schema", "arguments": {"type": "course"}}, user=self.viewer).json()
        self.assertFalse(r["result"]["isError"])
