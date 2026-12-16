"""Connected learning, phase 1: links between content (learning/), their CMS API, bootstrap and the next-step rules."""

import json
from pathlib import Path

from django.core.cache import cache
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from content.models import Activity, Course, Reel
from learning.models import ContentLink, RecDaily, RecEvent
from learning.recommend import next_steps
from tests.factory import activity
from tests.test_roles import make

CASES = json.loads((Path(__file__).resolve().parent.parent / "learning" / "fixtures" / "next_steps_cases.json").read_text(encoding="utf-8"))["cases"]


def ref(kind, row):
    return f"{kind}:{row.uid}"


class LinksBase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.editor = make("cl-e@x.io", CONTENT_ADMIN)
        cls.viewer = make("cl-v@x.io", CONTENT_VIEWER)
        cls.course = Course.objects.create(slug="cl-c", title="Loops course", tag="T")
        cls.reel = Reel.objects.create(slug="cl-reel", course=cls.course, topic="Loops", title="Loops in 60 seconds", duration="1:00")
        cls.video = activity("cl-video", "video", "Loops explained", course=cls.course)
        cls.quiz = activity("cl-quiz", "quiz", "Loops quiz", questions=2)
        cls.note = activity("cl-note", "notes", "Loops notes")
        cls.hidden = activity("cl-hidden", "quiz", "Draft quiz", is_published=False)

    def setUp(self):
        cache.clear()

    def as_(self, user):
        c = APIClient()
        c.force_authenticate(user)
        return c

    def link(self, source, target, relation="next", **kw):
        return self.as_(self.editor).post("/api/cms/links/", {"source": source, "target": target, "relation": relation, **kw}, format="json")


class CmsLinks(LinksBase):
    def test_content_admin_links_and_viewer_only_reads(self):
        r = self.link(ref("reel", self.reel), ref("activity", self.quiz), "practice", note="Try it now")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["target"]["title"], "Loops quiz")
        self.assertEqual(r.data["target"]["route"], "/exercise/cl-quiz")
        self.assertEqual(r.data["source"]["route"], "/reels?start=cl-reel")
        viewer = self.as_(self.viewer)
        self.assertEqual(viewer.get("/api/cms/links/", {"source": ref("reel", self.reel)}).status_code, 200)
        self.assertEqual(viewer.post("/api/cms/links/", {"source": ref("reel", self.reel), "target": ref("activity", self.note), "relation": "next"}, format="json").status_code, 403)
        self.assertEqual(viewer.delete(f"/api/cms/links/{r.data['id']}/").status_code, 403)
        self.assertEqual(APIClient().get("/api/cms/links/", {"source": ref("reel", self.reel)}).status_code, 401)

    def test_bad_links_are_refused_with_plain_words(self):
        src = ref("activity", self.video)
        self.assertEqual(self.link(src, src).status_code, 400)
        self.assertEqual(self.link(src, "activity:00000000-0000-0000-0000-000000000000").status_code, 400)
        self.assertEqual(self.link(src, ref("activity", self.quiz), "sideways").status_code, 400)
        self.assertEqual(self.link("section:" + str(self.quiz.uid), ref("activity", self.quiz)).status_code, 400)
        self.assertEqual(self.link(src, "nonsense").status_code, 400)
        self.assertEqual(self.link(src, ref("activity", self.quiz), note="<b>hi</b>").status_code, 400)
        self.assertEqual(self.link(src, ref("activity", self.quiz), note="x" * 121).status_code, 400)
        self.assertEqual(self.link(src, ref("activity", self.quiz)).status_code, 201)
        dup = self.link(src, ref("activity", self.quiz))
        self.assertEqual(dup.status_code, 400)
        self.assertIn("already linked", str(dup.data))
        # The same pair with another relation is fine.
        self.assertEqual(self.link(src, ref("activity", self.quiz), "practice").status_code, 201)

    def test_list_both_ways_edit_reorder_and_delete(self):
        src = ref("activity", self.video)
        a = self.link(src, ref("activity", self.quiz)).data
        b = self.link(src, ref("activity", self.note), "related").data
        self.assertEqual([a["order"], b["order"]], [0, 1])
        c = self.as_(self.editor)
        incoming = c.get("/api/cms/links/", {"target": ref("activity", self.quiz)}).data
        self.assertEqual([l["id"] for l in incoming], [a["id"]])
        r = c.patch(f"/api/cms/links/{a['id']}/", {"relation": "practice", "note": "Check yourself"}, format="json")
        self.assertEqual((r.status_code, r.data["relation"], r.data["note"]), (200, "practice", "Check yourself"))
        self.assertEqual(c.post("/api/cms/links/reorder/", {"ids": [b["id"], a["id"]]}, format="json").status_code, 200)
        self.assertEqual([l["id"] for l in c.get("/api/cms/links/", {"source": src}).data], [b["id"], a["id"]])
        other = self.link(ref("reel", self.reel), ref("activity", self.quiz)).data
        self.assertEqual(c.post("/api/cms/links/reorder/", {"ids": [a["id"], other["id"]]}, format="json").status_code, 400)
        self.assertEqual(c.delete(f"/api/cms/links/{a['id']}/").status_code, 204)
        self.assertFalse(ContentLink.objects.filter(pk=a["id"]).exists())
        self.assertEqual(c.get("/api/cms/links/").status_code, 400)

    def test_preview_uses_student_rules_and_hides_drafts(self):
        src = ref("reel", self.reel)
        self.link(src, ref("activity", self.hidden), "next")
        self.link(src, ref("activity", self.quiz), "practice")
        self.link(src, ref("activity", self.note), "alternative")  # not shown after a reel
        r = self.as_(self.viewer).get(f"/api/cms/links/preview/reel/{self.reel.uid}/", {"surface": "reel"})
        self.assertEqual([l["target"]["id"] for l in r.data], ["cl-quiz"])
        self.assertEqual(self.as_(self.viewer).get(f"/api/cms/links/preview/reel/{self.reel.uid}/", {"surface": "nowhere"}).status_code, 400)

    def test_search_finds_every_kind(self):
        rows = self.as_(self.viewer).get("/api/cms/search/", {"q": "loops"}).data
        self.assertEqual({r["kind"] for r in rows}, {"course", "reel", "activity"})
        only = self.as_(self.viewer).get("/api/cms/search/", {"q": "loops", "kind": "reel"}).data
        self.assertEqual([r["id"] for r in only], ["cl-reel"])
        self.assertEqual(self.as_(self.viewer).get("/api/cms/search/", {"kind": "section"}).status_code, 400)

    def test_deleting_an_item_removes_its_links_and_warns_first(self):
        spare = activity("cl-spare", "quiz", "Spare quiz")
        self.link(ref("activity", self.video), ref("activity", spare))
        self.link(ref("activity", spare), ref("reel", self.reel), "related")
        lines = self.as_(self.viewer).get(f"/api/cms/usage/activity/{spare.pk}/").data["lines"]
        self.assertIn("2 connections to or from it are removed too.", lines)
        self.assertEqual(self.as_(self.editor).delete(f"/api/cms/activities/{spare.pk}/").status_code, 204)
        self.assertFalse(ContentLink.objects.filter(target_uid=spare.uid).exists())
        self.assertFalse(ContentLink.objects.filter(source_uid=spare.uid).exists())


class Bootstrap(LinksBase):
    def test_links_ship_in_app_ids_and_skip_drafts(self):
        self.link(ref("reel", self.reel), ref("activity", self.quiz), "practice", note="Try it now")
        self.link(ref("reel", self.reel), ref("activity", self.hidden), "next")
        links = APIClient().get("/api/bootstrap/").data["links"]
        self.assertEqual(len(links), 1)
        self.assertEqual({k: links[0][k] for k in ("source", "target", "targetType", "relation", "note")},
                         {"source": "reel:cl-reel", "target": "activity:cl-quiz", "targetType": "quiz", "relation": "practice", "note": "Try it now"})

    def test_query_count_does_not_grow_with_links(self):
        self.link(ref("reel", self.reel), ref("activity", self.quiz))
        with CaptureQueriesContext(connection) as few:
            APIClient().get("/api/bootstrap/")
        for target in (self.note, self.video):
            self.link(ref("reel", self.reel), ref("activity", target), "related")
            self.link(ref("activity", target), ref("course", self.course), "next")
        with CaptureQueriesContext(connection) as many:
            APIClient().get("/api/bootstrap/")
        self.assertEqual(len(many), len(few))


class Rules(TestCase):
    def test_shared_cases(self):
        for case in CASES:
            with self.subTest(case["name"]):
                got = next_steps(case["links"], case["surface"], done=set(case.get("done", [])), hidden=set(case.get("hidden", [])), preferred=set(case.get("preferred", [])))
                self.assertEqual([l["target"] for l in got], case["expect"])


class Events(LinksBase):
    def test_signed_out_events_and_shown_counts(self):
        uid = self.link(ref("reel", self.reel), ref("activity", self.quiz), "practice").data["uid"]
        c = APIClient()
        body = {
            "events": [{"link": uid, "surface": "reel", "event": "opened"}, {"link": "not-a-uid", "surface": "reel", "event": "opened"}, {"link": uid, "surface": "moon", "event": "opened"}],
            "shown": [{"link": uid, "surface": "reel", "n": 3}],
        }
        r = c.post("/api/recs/events/", body, format="json", HTTP_X_DEVICE_ID="dev-1")
        self.assertEqual((r.status_code, r.data["saved"]), (201, 1))
        c.post("/api/recs/events/", {"shown": [{"link": uid, "surface": "reel", "n": 2}]}, format="json")
        e = RecEvent.objects.get()
        self.assertEqual((e.device, e.user, e.event), ("dev-1", None, "opened"))
        self.assertEqual(RecDaily.objects.get().shown, 5)

    def test_signed_in_event_keeps_the_user_and_limits_batches(self):
        uid = self.link(ref("reel", self.reel), ref("activity", self.quiz), "practice").data["uid"]
        c = self.as_(self.viewer)
        c.post("/api/recs/events/", {"events": [{"link": uid, "surface": "reel", "event": "completed"}]}, format="json", HTTP_X_DEVICE_ID="ignored")
        e = RecEvent.objects.get()
        self.assertEqual((e.user, e.device, e.event), (self.viewer, "", "completed"))
        too_many = [{"link": uid, "surface": "reel", "event": "opened"}] * 51
        self.assertEqual(APIClient().post("/api/recs/events/", {"events": too_many}, format="json").status_code, 400)
        self.assertEqual(APIClient().post("/api/recs/events/", {"events": "nope"}, format="json").status_code, 400)

    def test_odd_shapes_are_skipped_not_crashed_on(self):
        uid = self.link(ref("reel", self.reel), ref("activity", self.quiz), "practice").data["uid"]
        c = APIClient()
        odd = {
            "events": [{"link": uid, "surface": ["reel"], "event": "opened"}, {"link": uid, "surface": "reel", "event": {"x": 1}}, "text", None],
            "shown": [{"link": uid, "surface": {"a": 1}, "n": 1}, {"link": uid, "surface": "reel", "n": "9"}],
        }
        r = c.post("/api/recs/events/", odd, format="json")
        self.assertEqual((r.status_code, r.data["saved"]), (201, 0))
        self.assertEqual(c.post("/api/recs/events/", [1, 2], format="json").status_code, 400)
        self.assertFalse(RecEvent.objects.exists() or RecDaily.objects.filter(shown__gt=0).exists())

    def test_the_connected_learning_flag_exists_and_starts_off(self):
        from flags.models import FeatureFlag

        self.assertFalse(FeatureFlag.objects.get(key="connected_learning").enabled)
