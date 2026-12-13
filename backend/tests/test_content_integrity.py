"""Content is stored the way production needs: a permanent reference on every item, who changed it, no silent
overwrites, no half-made items going live, and no deleting something a lesson still opens."""

import os
import uuid

from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient

from accounts.roles import CONTENT_ADMIN
from content.models import Activity, Course, Module, Reel, SectionActivity
from tests.factory import activity
from tests.test_roles import PW, make


def course_payload(**extra):
    """A course with one section holding one draft video activity, L1."""
    l1 = activity(f"l1-{Activity.objects.count()}", "video", "L1", is_published=False)
    return {"slug": "integrity", "title": "Integrity", "tag": "Test", "level": "Beginner", "modules": [{"title": "S1", "items": [{"activity": l1.id}]}], **extra}


@override_settings(OTP_DEMO=True)
class Integrity(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.ann = make("integrity-ann@x.io", CONTENT_ADMIN)
        cls.bob = make("integrity-bob@x.io", CONTENT_ADMIN)

    def staff(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    # ---------- permanent reference ----------

    def test_every_kind_of_item_has_its_own_permanent_uid(self):
        kinds = [Course, Activity, Reel, Module, SectionActivity]
        for model in kinds:
            uids = list(model.objects.values_list("uid", flat=True))
            self.assertTrue(uids, model.__name__)
            self.assertEqual(len(set(uids)), len(uids), f"{model.__name__} uids must be unique")
            self.assertNotIn(None, uids)
        new = Course.objects.create(slug="fresh", title="Fresh", tag="T")
        self.assertIsInstance(new.uid, uuid.UUID)

    def test_the_cms_shows_the_uid_and_it_cannot_be_changed(self):
        cms = self.staff(self.ann)
        made = cms.post("/api/cms/activities/", {"title": "Uid video", "type": "video", "video": {"duration": "1:00"}}, format="json")
        self.assertEqual(made.status_code, 201, made.data)
        uid = made.data["uid"]
        self.assertEqual(str(uuid.UUID(uid)), uid)
        cms.patch(f"/api/cms/activities/{made.data['id']}/", {"title": "Renamed", "uid": str(uuid.uuid4())}, format="json")
        self.assertEqual(str(Activity.objects.get(pk=made.data["id"]).uid), uid, "the reference never changes")
        course = cms.post("/api/cms/courses/", course_payload(), format="json").data
        self.assertTrue(course["modules"][0]["uid"] and course["modules"][0]["items"][0]["uid"])

    # ---------- who changed it ----------

    def test_who_created_and_last_changed_an_item_is_recorded(self):
        made = self.staff(self.ann).post("/api/cms/activities/", {"title": "Who", "type": "notes", "note": {"kind": "NOTE"}}, format="json")
        self.assertEqual(made.status_code, 201, made.data)
        self.assertEqual((made.data["created_by_name"], made.data["updated_by_name"]), ("integrity-ann", "integrity-ann"))
        edited = self.staff(self.bob).patch(f"/api/cms/activities/{made.data['id']}/", {"title": "Edited"}, format="json")
        self.assertEqual((edited.data["created_by_name"], edited.data["updated_by_name"]), ("integrity-ann", "integrity-bob"))

    def test_a_new_item_is_a_draft_unless_it_says_otherwise(self):
        cms = self.staff(self.ann)
        draft = cms.post("/api/cms/activities/", {"type": "video", "course": Course.objects.first().slug, "title": "Draft", "video": {"duration": "1:00"}}, format="json")
        live = cms.post("/api/cms/activities/", {"type": "video", "course": Course.objects.first().slug, "title": "Live", "video": {"duration": "1:00"}, "is_published": True}, format="json")
        self.assertEqual((draft.status_code, live.status_code), (201, 201), (draft.data, live.data))
        self.assertFalse(draft.data["is_published"])
        self.assertTrue(live.data["is_published"])

    # ---------- two editors ----------

    def test_a_save_from_an_out_of_date_copy_is_refused_and_changes_nothing(self):
        mine, theirs = self.staff(self.ann), self.staff(self.bob)
        course = mine.post("/api/cms/courses/", course_payload(), format="json").data
        opened_at = course["updated"]
        # Bob adds an activity while Ann still has the old copy open.
        bobs = theirs.get(f"/api/cms/courses/{course['id']}/").data
        bobs["modules"][0]["items"].append({"activity": activity("bobs", "video", "Bob's video").id})
        self.assertEqual(theirs.patch(f"/api/cms/courses/{course['id']}/", {"modules": bobs["modules"], "updated": bobs["updated"]}, format="json").status_code, 200)
        stale = mine.patch(f"/api/cms/courses/{course['id']}/", {"modules": course["modules"], "updated": opened_at}, format="json")
        self.assertEqual(stale.status_code, 409, stale.data)
        self.assertIn("Someone else saved", stale.data["detail"])
        self.assertEqual(SectionActivity.objects.filter(module__courses__id=course["id"]).count(), 2, "Bob's activity survived")

    def test_a_fresh_copy_saves_and_so_does_a_caller_that_sends_no_time(self):
        cms = self.staff(self.ann)
        course = cms.post("/api/cms/courses/", course_payload(), format="json").data
        ok = cms.patch(f"/api/cms/courses/{course['id']}/", {"title": "Again", "updated": course["updated"]}, format="json")
        self.assertEqual(ok.status_code, 200, ok.data)
        self.assertEqual(cms.patch(f"/api/cms/courses/{course['id']}/", {"title": "No time sent"}, format="json").status_code, 200)

    # ---------- going live ----------

    def test_a_course_cannot_go_live_while_one_of_its_activities_is_a_draft(self):
        cms = self.staff(self.ann)
        course = cms.post("/api/cms/courses/", course_payload(), format="json").data
        r = cms.patch(f"/api/cms/courses/{course['id']}/", {"is_published": True}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("“L1”, is still a draft", str(r.data))
        Activity.objects.filter(placements__module__courses__id=course["id"]).update(is_published=True)
        self.assertEqual(cms.patch(f"/api/cms/courses/{course['id']}/", {"is_published": True}, format="json").status_code, 200)

    def test_a_course_that_is_already_live_can_still_be_edited(self):
        cms = self.staff(self.ann)
        live = Course.objects.filter(is_published=True).first()
        r = cms.patch(f"/api/cms/courses/{live.id}/", {"hours": "9h"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)

    def test_only_the_four_activity_kinds_can_be_made_and_a_kind_never_changes(self):
        cms = self.staff(self.ann)
        for old in ("code", "cards", "web"):
            r = cms.post("/api/cms/activities/", {"title": "Old kind", "type": old}, format="json")
            self.assertEqual(r.status_code, 400, (old, r.data))
        made = cms.post("/api/cms/activities/", {"title": "A video", "type": "video"}, format="json")
        self.assertEqual(made.status_code, 201, made.data)
        self.assertEqual(made.data["video"], {"duration": "5:00", "video_url": ""}, "a new video gets its video part")
        r = cms.patch(f"/api/cms/activities/{made.data['id']}/", {"type": "quiz"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("can't change", str(r.data))

    # ---------- deleting ----------

    def test_an_activity_a_section_still_uses_cannot_be_deleted_and_the_message_says_where(self):
        cms = self.staff(self.ann)
        course = cms.post("/api/cms/courses/", course_payload(), format="json").data
        video = Activity.objects.get(placements__module__courses__id=course["id"])
        r = cms.delete(f"/api/cms/activities/{video.id}/")
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn("1 section", r.json()["detail"])
        self.assertIn("“S1”", r.json()["detail"])
        self.assertIn("Integrity", r.json()["detail"])
        self.assertTrue(Activity.objects.filter(pk=video.pk).exists())
        # Take it out of the section and it can go.
        SectionActivity.objects.filter(activity=video).delete()
        self.assertEqual(cms.delete(f"/api/cms/activities/{video.id}/").status_code, 204)

    def test_deleting_a_whole_course_keeps_its_activities_in_the_library(self):
        cms = self.staff(self.ann)
        course = cms.post("/api/cms/courses/", course_payload(), format="json").data
        video = Activity.objects.get(placements__module__courses__id=course["id"])
        Activity.objects.filter(pk=video.pk).update(course_id=course["id"])
        self.assertEqual(cms.delete(f"/api/cms/courses/{course['id']}/").status_code, 204)
        video.refresh_from_db()
        self.assertIsNone(video.course_id, "the activity stays, now without a course")
        self.assertFalse(SectionActivity.objects.filter(activity=video).exists(), "its section went with the course")


class ReferenceMigration(TransactionTestCase):
    """The migration that adds uids must give every EXISTING row its own value (a plain default would give them all the same)."""

    before = [("content", "0004_unlock_rules")]
    after = [("content", "0005_reference_and_audit")]

    def migrate(self, targets):
        executor = MigrationExecutor(connection)
        executor.migrate(targets)
        return executor.loader.project_state(targets).apps

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())

    def test_old_rows_each_get_a_different_uid(self):
        old = self.migrate(self.before)
        Course_, Module_, Lesson_ = old.get_model("content", "Course"), old.get_model("content", "Module"), old.get_model("content", "Lesson")
        courses = [Course_.objects.create(slug=f"old-{i}", title=f"Old {i}", tag="T") for i in range(4)]
        modules = [Module_.objects.create(course=c, title="S", order=0) for c in courses]
        for m in modules:
            Lesson_.objects.create(module=m, title="L", type="video", order=0)
        new = self.migrate(self.after)
        for name in ("Course", "Module", "Lesson"):
            uids = list(new.get_model("content", name).objects.values_list("uid", flat=True))
            self.assertEqual(len(uids), 4, name)
            self.assertEqual(len(set(uids)), 4, f"{name}: every old row needs its own uid")
            self.assertNotIn(None, uids)
