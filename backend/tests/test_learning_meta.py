"""Connected learning, phase 1 (rest): taxonomy, item metadata, bootstrap meta, the next-step quality check and the
event retention command."""

import io
from datetime import timedelta

from django.core.management import call_command
from django.utils import timezone

from flags.models import FeatureFlag
from learning.models import ContentLink, ContentMeta, RecDaily, RecEvent, Subject, Tag, Topic
from tests.test_learning_links import LinksBase, ref


class Taxonomy(LinksBase):
    def test_subjects_topics_two_levels_and_roles(self):
        ed = self.as_(self.editor)
        s = ed.post("/api/cms/subjects/", {"name": "Computer science"}, format="json")
        self.assertEqual(s.status_code, 201, s.data)
        self.assertEqual(ed.post("/api/cms/subjects/", {"name": "computer science"}, format="json").status_code, 400)
        t = ed.post("/api/cms/topics/", {"subject": s.data["id"], "name": "Loops"}, format="json").data
        sub = ed.post("/api/cms/topics/", {"subject": s.data["id"], "parent": t["id"], "name": "For loops"}, format="json")
        self.assertEqual(sub.status_code, 201)
        too_deep = ed.post("/api/cms/topics/", {"subject": s.data["id"], "parent": sub.data["id"], "name": "Nested"}, format="json")
        self.assertEqual(too_deep.status_code, 400)
        self.assertIn("two levels", str(too_deep.data))
        other = Subject.objects.create(name="Maths", slug="maths")
        self.assertEqual(ed.post("/api/cms/topics/", {"subject": other.id, "parent": t["id"], "name": "X"}, format="json").status_code, 400)
        tree = self.as_(self.viewer).get("/api/cms/taxonomy/").data
        cs = next(x for x in tree["subjects"] if x["name"] == "Computer science")
        self.assertEqual([c["name"] for c in cs["topics"][0]["children"]], ["For loops"])
        self.assertEqual(self.as_(self.viewer).post("/api/cms/subjects/", {"name": "Art"}, format="json").status_code, 403)
        self.assertEqual(ed.post("/api/cms/subjects/", {"name": "<b>x</b>"}, format="json").status_code, 400)

    def test_tags_are_normalised_and_rename_merges(self):
        ed = self.as_(self.editor)
        a = ed.post("/api/cms/tags/", {"name": "  For   Loops "}, format="json")
        self.assertEqual((a.status_code, a.data["name"]), (201, "for loops"))
        self.assertEqual(ed.post("/api/cms/tags/", {"name": "FOR LOOPS"}, format="json").status_code, 200)
        b = ed.post("/api/cms/tags/", {"name": "iteration"}, format="json").data
        ed.put(f"/api/cms/meta/activity/{self.quiz.uid}/", {"tags": ["iteration"]}, format="json")
        merged = ed.patch(f"/api/cms/tags/{b['id']}/", {"name": "for loops"}, format="json").data
        self.assertEqual((merged["id"], merged["used"]), (a.data["id"], 1))
        self.assertEqual(Tag.objects.count(), 1)


class Meta(LinksBase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.subject = Subject.objects.create(name="CS", slug="cs")
        cls.topic = Topic.objects.create(subject=cls.subject, name="Loops", slug="loops")
        cls.sub = Topic.objects.create(subject=cls.subject, parent=cls.topic, name="While", slug="while")
        cls.other = Topic.objects.create(subject=Subject.objects.create(name="Maths", slug="m"), name="Algebra", slug="algebra")

    def test_save_and_read_metadata_with_checks(self):
        ed = self.as_(self.editor)
        url = f"/api/cms/meta/activity/{self.quiz.uid}/"
        empty = ed.get(url).data
        self.assertEqual((empty["saved"], empty["tags"]), (False, []))
        body = {"description": "Check you can read a while loop.", "topic": self.topic.id, "subtopic": self.sub.id, "tags": ["Loops", "loops", "Beginner"],
                "objectives": ["Trace a loop", ""], "difficulty": "intro", "audience": "school", "class_from": 6, "class_to": 8, "minutes": 5}
        r = ed.put(url, body, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data["subject"], r.data["tags"], r.data["objectives"]), (self.subject.id, ["beginner", "loops"], ["Trace a loop"]))
        self.assertEqual(ed.put(url, {"topic": self.other.id, "subject": self.subject.id}, format="json").status_code, 400)
        self.assertEqual(ed.put(url, {"topic": self.topic.id, "subtopic": self.other.id}, format="json").status_code, 400)
        self.assertEqual(ed.put(url, {"class_from": 9, "class_to": 7}, format="json").status_code, 400)
        self.assertEqual(ed.put(url, {"description": "<script>"}, format="json").status_code, 400)
        self.assertEqual(self.as_(self.viewer).put(url, body, format="json").status_code, 403)
        self.assertEqual(self.as_(self.viewer).get(url).status_code, 200)
        self.assertEqual(ed.get(f"/api/cms/meta/section/{self.quiz.uid}/").status_code, 400)

    def test_bootstrap_ships_meta_for_published_items_only(self):
        ed = self.as_(self.editor)
        ed.put(f"/api/cms/meta/activity/{self.quiz.uid}/", {"topic": self.topic.id, "tags": ["loops"], "difficulty": "core", "minutes": 4}, format="json")
        ed.put(f"/api/cms/meta/activity/{self.hidden.uid}/", {"topic": self.topic.id}, format="json")
        meta = self.as_(self.viewer).get("/api/bootstrap/").data["meta"]
        self.assertEqual(meta["activity:cl-quiz"], {"subject": "CS", "topic": "Loops", "subtopic": None, "tags": ["loops"], "difficulty": "core", "minutes": 4, "description": None})
        self.assertNotIn("activity:cl-hidden", meta)

    def test_deleting_an_item_removes_its_metadata(self):
        self.as_(self.editor).put(f"/api/cms/meta/activity/{self.note.uid}/", {"minutes": 3}, format="json")
        uid = self.note.uid
        self.note.delete()
        self.assertFalse(ContentMeta.objects.filter(uid=uid).exists())


class Quality(LinksBase):
    def test_no_next_step_shows_only_while_the_flag_is_on(self):
        ed = self.as_(self.editor)
        checks = lambda: {(i["kind"], i["uid"]) for i in ed.get("/api/cms/quality/").data["items"] if i["check"] == "no_next_step"}  # noqa: E731
        FeatureFlag.objects.filter(key="connected_learning").update(enabled=False)
        self.assertEqual(checks(), set())
        FeatureFlag.objects.filter(key="connected_learning").update(enabled=True)
        self.link(ref("reel", self.reel), ref("activity", self.quiz), "practice")
        found = checks()
        self.assertIn(("activity", str(self.quiz.uid)), found)
        self.assertNotIn(("reel", str(self.reel.uid)), found)
        self.assertNotIn(("activity", str(self.hidden.uid)), found)


class Retention(LinksBase):
    def test_old_events_fold_into_daily_totals(self):
        uid = self.link(ref("reel", self.reel), ref("activity", self.quiz), "practice").data["uid"]
        link = ContentLink.objects.get(uid=uid)
        old = timezone.now() - timedelta(days=200)
        for event in ("opened", "opened", "completed"):
            e = RecEvent.objects.create(link=link, surface="reel", event=event, device="d")
            RecEvent.objects.filter(pk=e.pk).update(created=old)
        RecEvent.objects.create(link=link, surface="reel", event="opened", device="d")
        call_command("prune_rec_events", stdout=io.StringIO())
        self.assertEqual(RecEvent.objects.count(), 1)
        d = RecDaily.objects.get(link=link)
        self.assertEqual((d.opened, d.completed, d.date), (2, 1, timezone.localdate(old)))  # days are counted in the server's time zone
