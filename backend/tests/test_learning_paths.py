"""Connected learning, phase 2: learning paths (CMS API, assignment, step locking, completion, student API, bootstrap)."""

from datetime import date

from django.contrib.auth import get_user_model

from accounts.roles import ADMIN
from cohorts.models import Cohort, CohortMember
from engagement.models import Attempt, NoteRead, ReelView
from learning.models import LearningPath, PathStep
from tests.test_learning_links import LinksBase, ref
from tests.test_roles import make


class PathsBase(LinksBase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.admin = make("cl-a@x.io", ADMIN)
        cls.student = get_user_model().objects.create(phone="9000000101", name="Asha")
        cls.other = get_user_model().objects.create(phone="9000000102", name="Bala")
        cls.cohort = Cohort.objects.create(name="Jan batch", course=cls.course, starts_on=date(2026, 1, 1), ends_on=date(2027, 1, 1))
        CohortMember.objects.create(cohort=cls.cohort, user=cls.student)

    def make_path(self, steps, **kw):
        r = self.as_(self.editor).post("/api/cms/paths/", {"title": "Loops path", "steps": steps, **kw}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def publish(self, pid):
        return self.as_(self.editor).patch(f"/api/cms/paths/{pid}/", {"is_published": True}, format="json")


class CmsPaths(PathsBase):
    def test_create_edit_publish_rules_and_roles(self):
        p = self.make_path([{"item": ref("reel", self.reel)}, {"item": ref("activity", self.quiz), "min_score": 60}])
        self.assertEqual([s["item"]["title"] for s in p["steps"]], ["Loops in 60 seconds", "Loops quiz"])
        self.assertFalse(p["is_published"])
        self.assertEqual(self.publish(p["id"]).status_code, 200)
        ed = self.as_(self.editor)
        bad = ed.patch(f"/api/cms/paths/{p['id']}/", {"steps": [{"item": ref("activity", self.hidden)}]}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertIn("draft", str(bad.data))
        self.assertEqual(ed.patch(f"/api/cms/paths/{p['id']}/", {"steps": [{"item": ref("reel", self.reel)}, {"item": ref("reel", self.reel)}]}, format="json").status_code, 400)
        self.assertEqual(ed.patch(f"/api/cms/paths/{p['id']}/", {"steps": [{"item": ref("reel", self.reel), "requires": 0}]}, format="json").status_code, 400)
        self.assertEqual(ed.patch(f"/api/cms/paths/{p['id']}/", {"title": "<b>"}, format="json").status_code, 400)
        viewer = self.as_(self.viewer)
        self.assertEqual(viewer.get(f"/api/cms/paths/{p['id']}/").status_code, 200)
        self.assertEqual(viewer.patch(f"/api/cms/paths/{p['id']}/", {"title": "X"}, format="json").status_code, 403)
        empty = self.make_path([])
        self.assertIn("Add at least one step", str(self.publish(empty["id"]).data))

    def test_a_path_never_contains_itself(self):
        a = self.make_path([{"item": ref("reel", self.reel)}])
        a_row = LearningPath.objects.get(pk=a["id"])
        b = self.make_path([{"item": f"path:{a_row.uid}"}])
        b_row = LearningPath.objects.get(pk=b["id"])
        ed = self.as_(self.editor)
        self.assertEqual(ed.patch(f"/api/cms/paths/{a['id']}/", {"steps": [{"item": f"path:{a_row.uid}"}]}, format="json").status_code, 400)
        ed.patch(f"/api/cms/paths/{a['id']}/", {"steps": [{"item": ref("reel", self.reel)}, {"item": f"path:{b_row.uid}"}]}, format="json")
        self.assertIn("contains itself", str(self.publish(a["id"]).data))

    def test_assign_cohort_or_learner_with_access(self):
        p = self.make_path([{"item": ref("reel", self.reel)}])
        ed = self.as_(self.editor)
        self.assertEqual(ed.post(f"/api/cms/paths/{p['id']}/assign/", {"cohort": self.cohort.id}, format="json").status_code, 201)
        self.assertEqual(ed.post(f"/api/cms/paths/{p['id']}/assign/", {"cohort": self.cohort.id, "user": self.other.id}, format="json").status_code, 400)
        # A content admin has no Learners access by default, so can't pick one learner.
        self.assertEqual(ed.post(f"/api/cms/paths/{p['id']}/assign/", {"user": self.other.id}, format="json").status_code, 403)
        r = self.as_(self.admin).post(f"/api/cms/paths/{p['id']}/assign/", {"user": self.other.id}, format="json")
        self.assertEqual((r.status_code, r.data["user"]["name"]), (201, "Bala"))
        self.assertNotIn("phone", str(r.data))
        self.assertEqual(self.as_(self.admin).post(f"/api/cms/paths/{p['id']}/assign/", {"user": self.editor.id}, format="json").status_code, 404)
        detail = ed.get(f"/api/cms/paths/{p['id']}/").data
        self.assertEqual(len(detail["assignments"]), 2)
        self.assertEqual(ed.delete(f"/api/cms/paths/{p['id']}/assign/{r.data['id']}/").status_code, 204)


class StudentPaths(PathsBase):
    def setUp(self):
        super().setUp()
        self.p = self.make_path([
            {"item": ref("reel", self.reel)},
            {"item": ref("activity", self.note), "required": False},
            {"item": ref("activity", self.quiz), "min_score": 60},
        ])
        self.publish(self.p["id"])
        self.as_(self.editor).post(f"/api/cms/paths/{self.p['id']}/assign/", {"cohort": self.cohort.id}, format="json")
        self.slug = self.p["slug"]

    def mine(self, who=None):
        return self.as_(who or self.student).get(f"/api/paths/{self.slug}/")

    def test_steps_open_in_order_and_optional_steps_never_block(self):
        d = self.mine().data
        self.assertEqual([s["state"] for s in d["steps"]], ["open", "locked", "locked"])
        self.assertIn("Loops in 60 seconds", d["steps"][2]["reason"])
        self.assertEqual(d["next"]["id"], "cl-reel")
        ReelView.objects.create(reel=self.reel, user=self.student, watched_ms=60000, completed=True)
        d = self.mine().data
        self.assertEqual([s["state"] for s in d["steps"]], ["done", "open", "open"])
        self.assertEqual((d["done"], d["total"], d["complete"]), (1, 2, False))

    def test_quiz_needs_the_score_and_then_the_path_is_complete(self):
        ReelView.objects.create(reel=self.reel, user=self.student, watched_ms=60000, completed=True)
        Attempt.objects.create(user=self.student, exercise=self.quiz, score=1, total=2)
        self.assertFalse(self.mine().data["complete"])
        Attempt.objects.create(user=self.student, exercise=self.quiz, score=2, total=2)
        d = self.mine().data
        self.assertEqual((d["percent"], d["complete"], d["next"]["id"]), (100, True, "cl-note"))
        NoteRead.objects.create(user=self.student, activity=self.note)
        self.assertIsNone(self.mine().data["next"])

    def test_only_assigned_students_see_it_and_bootstrap_carries_it(self):
        self.assertEqual(self.mine(self.other).status_code, 404)
        self.assertEqual(self.client.get(f"/api/paths/{self.slug}/").status_code, 401)
        me = self.as_(self.student).get("/api/bootstrap/").data["me"]
        self.assertEqual([p["id"] for p in me["paths"]], [self.slug])
        self.assertEqual(self.as_(self.other).get("/api/bootstrap/").data["me"]["paths"], [])
        self.as_(self.editor).patch(f"/api/cms/paths/{self.p['id']}/", {"is_published": False}, format="json")
        self.assertEqual(self.as_(self.student).get("/api/paths/").data, [])

    def test_deleted_items_leave_the_path(self):
        self.note.delete()
        self.assertEqual(PathStep.objects.filter(path_id=self.p["id"]).count(), 2)
        self.assertEqual(len(self.mine().data["steps"]), 2)


class CourseSteps(PathsBase):
    def test_a_course_step_is_done_when_every_lesson_is(self):
        from content.models import CourseSection, Module, SectionActivity
        from engagement.models import LessonDone

        module = Module.objects.create(title="Basics")
        CourseSection.objects.create(course=self.course, module=module)
        lessons = [SectionActivity.objects.create(module=module, activity=a) for a in (self.video, self.quiz)]
        p = self.make_path([{"item": ref("course", self.course)}])
        self.publish(p["id"])
        self.as_(self.editor).post(f"/api/cms/paths/{p['id']}/assign/", {"cohort": self.cohort.id}, format="json")
        mine = lambda: self.as_(self.student).get(f"/api/paths/{p['slug']}/").data  # noqa: E731
        LessonDone.objects.create(user=self.student, lesson=lessons[0])
        self.assertFalse(mine()["complete"])
        LessonDone.objects.create(user=self.student, lesson=lessons[1])
        d = mine()
        self.assertEqual((d["steps"][0]["state"], d["complete"]), ("done", True))
