"""Sections are shared: one section can sit in several courses. Courses link to sections, sections hold lessons."""

import itertools
import os

from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from certificates.models import Certificate, CertificateDesign, CourseCertificate
from content.models import Course, CourseSection, Lesson, Module
from engagement.models import LessonDone
from tests.test_roles import PW, make

_n = itertools.count(1)


def course(title, **kw):
    n = next(_n)
    return Course.objects.create(slug=f"sc-{n}", title=title, tag="T", is_published=True, **kw)


def section(title, lessons=2, courses=()):
    m = Module.objects.create(title=title)
    for i in range(lessons):
        Lesson.objects.create(module=m, title=f"{title} {i + 1}", type="video", order=i)
    for order, c in enumerate(courses):
        CourseSection.objects.create(course=c, module=m, order=order)
    return m


def learner():
    return User.objects.create_user(str(9500000000 + next(_n)))


@override_settings(OTP_DEMO=True)
class Shared(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))

    def setUp(self):
        self.a, self.b = course("Course A"), course("Course B")
        self.shared = section("Shared", 2, [self.a, self.b])
        self.only_a = section("Only A", 1, [])
        CourseSection.objects.create(course=self.a, module=self.only_a, order=1)
        self.user = learner()
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def learner_course(self, slug):
        return next(c for c in self.api.get("/api/bootstrap/?lang=en").data["courses"] if c["id"] == slug)

    # ---------- the learner sees it in both ----------

    def test_both_courses_show_the_shared_section_with_the_same_lessons(self):
        for c in (self.a, self.b):
            titles = [m["title"] for m in self.learner_course(c.slug)["modules"]]
            self.assertIn("Shared", titles)
        self.assertEqual([m["title"] for m in self.learner_course(self.a.slug)["modules"]], ["Shared", "Only A"])
        self.assertEqual([m["title"] for m in self.learner_course(self.b.slug)["modules"]], ["Shared"])
        self.assertEqual(self.learner_course(self.a.slug)["lessons"], 3)
        self.assertEqual(self.learner_course(self.b.slug)["lessons"], 2)

    def test_each_course_keeps_its_own_order_of_the_same_sections(self):
        CourseSection.objects.filter(course=self.a, module=self.shared).update(order=5)
        self.assertEqual([m["title"] for m in self.learner_course(self.a.slug)["modules"]], ["Only A", "Shared"])
        self.assertEqual([m["title"] for m in self.learner_course(self.b.slug)["modules"]], ["Shared"])

    def test_finishing_a_shared_lesson_counts_in_every_course_that_has_it(self):
        first = self.shared.lessons.order_by("order").first()
        r = self.api.post(f"/api/lessons/{first.id}/done/", {"course": self.a.slug}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["course"], self.a.slug)
        self.assertEqual(self.learner_course(self.a.slug)["done"], 1)
        self.assertEqual(self.learner_course(self.b.slug)["done"], 1, "the same lesson, so the same progress")

    def test_a_lesson_done_names_a_course_that_has_it_or_is_refused(self):
        first = self.shared.lessons.order_by("order").first()
        other = course("Not here")
        self.assertEqual(self.api.post(f"/api/lessons/{first.id}/done/", {"course": other.slug}, format="json").status_code, 404)
        self.assertEqual(self.api.post(f"/api/lessons/{first.id}/done/", {}, format="json").status_code, 200, "no course named: the first live course that has it")

    def test_the_same_section_can_be_strict_in_one_course_and_open_in_another(self):
        Course.objects.filter(pk=self.b.pk).update(unlock_mode="open")
        second = self.shared.lessons.order_by("order")[1]
        self.assertEqual(self.api.post(f"/api/lessons/{second.id}/done/", {"course": self.a.slug}, format="json").status_code, 403, "in order, the first lesson comes first")
        self.assertEqual(self.api.post(f"/api/lessons/{second.id}/done/", {"course": self.b.slug}, format="json").status_code, 200, "everything is open in course B")

    def test_a_certificate_counts_lessons_from_shared_sections(self):
        design = CertificateDesign.objects.first()
        CourseCertificate.objects.create(course=self.b, design=design, mode="auto")
        with self.captureOnCommitCallbacks(execute=True):  # certificates are issued once the save commits
            for lesson in self.shared.lessons.all():
                LessonDone.objects.create(user=self.user, lesson=lesson)
        self.assertTrue(Certificate.objects.filter(user=self.user, course=self.b).exists(), "finishing course B's lessons through the shared section issues its certificate")


@override_settings(OTP_DEMO=True)
class StaffSections(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.editor = make("sections-maker@x.io", CONTENT_ADMIN)
        cls.viewer = make("sections-looker@x.io", CONTENT_VIEWER)

    def staff(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    def setUp(self):
        self.cms = self.staff(self.editor)
        self.a, self.b = course("Course A"), course("Course B")

    # ---------- the sections catalog ----------

    def test_make_a_section_with_lessons_then_use_it_in_two_courses(self):
        made = self.cms.post("/api/cms/sections/", {"title": "Loops", "lessons": [{"title": "for", "type": "video"}, {"title": "while", "type": "video"}]}, format="json")
        self.assertEqual(made.status_code, 201, made.data)
        self.assertEqual(made.data["lesson_count"], 2)
        sid = made.data["id"]
        self.assertTrue(made.data["uid"])
        self.assertEqual(made.data["courses"], [])
        for c in (self.a, self.b):
            r = self.cms.patch(f"/api/cms/courses/{c.id}/", {"modules": [{"id": sid}]}, format="json")
            self.assertEqual(r.status_code, 200, r.data)
            self.assertEqual(r.data["modules"][0]["id"], sid)
            self.assertEqual(len(r.data["modules"][0]["lessons"]), 2, "attaching by id keeps the lessons")
        listed = self.cms.get(f"/api/cms/sections/{sid}/").data
        self.assertEqual({c["slug"] for c in listed["courses"]}, {self.a.slug, self.b.slug})
        self.assertEqual(listed["lesson_count"], 2)

    def test_editing_a_shared_section_changes_it_for_every_course(self):
        sid = self.cms.post("/api/cms/sections/", {"title": "Shared", "lessons": [{"title": "One", "type": "video"}]}, format="json").data["id"]
        for c in (self.a, self.b):
            self.cms.patch(f"/api/cms/courses/{c.id}/", {"modules": [{"id": sid}]}, format="json")
        sec = self.cms.get(f"/api/cms/sections/{sid}/").data
        sec["title"] = "Renamed"
        sec["lessons"][0]["title"] = "One, renamed"
        self.assertEqual(self.cms.patch(f"/api/cms/sections/{sid}/", {"title": sec["title"], "lessons": sec["lessons"], "updated": sec["updated"]}, format="json").status_code, 200)
        for c in (self.a, self.b):
            mods = self.cms.get(f"/api/cms/courses/{c.id}/").data["modules"]
            self.assertEqual((mods[0]["title"], mods[0]["lessons"][0]["title"]), ("Renamed", "One, renamed"))

    def test_the_course_lists_sections_in_the_order_it_was_given(self):
        ids = [self.cms.post("/api/cms/sections/", {"title": t}, format="json").data["id"] for t in ("First", "Second", "Third")]
        r = self.cms.patch(f"/api/cms/courses/{self.a.id}/", {"modules": [{"id": ids[2]}, {"id": ids[0]}, {"id": ids[1]}]}, format="json")
        self.assertEqual([m["title"] for m in r.data["modules"]], ["Third", "First", "Second"])
        r = self.cms.patch(f"/api/cms/courses/{self.b.id}/", {"modules": [{"id": ids[1]}]}, format="json")
        self.assertEqual([m["title"] for m in self.cms.get(f"/api/cms/courses/{self.a.id}/").data["modules"]], ["Third", "First", "Second"], "course B's list didn't touch course A's")

    def test_taking_a_section_out_of_a_course_does_not_delete_it_or_its_lessons(self):
        sid = self.cms.post("/api/cms/sections/", {"title": "Keep me", "lessons": [{"title": "L", "type": "video"}]}, format="json").data["id"]
        self.cms.patch(f"/api/cms/courses/{self.a.id}/", {"modules": [{"id": sid}]}, format="json")
        r = self.cms.patch(f"/api/cms/courses/{self.a.id}/", {"modules": []}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["modules"], [])
        self.assertTrue(Module.objects.filter(pk=sid).exists())
        self.assertEqual(Lesson.objects.filter(module_id=sid).count(), 1)

    def test_a_new_section_can_still_be_made_inside_the_course_editor(self):
        r = self.cms.patch(f"/api/cms/courses/{self.a.id}/", {"modules": [{"title": "Brand new", "lessons": [{"title": "L1", "type": "video"}]}]}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["modules"][0]["title"], "Brand new")
        self.assertEqual(self.cms.get(f"/api/cms/sections/{r.data['modules'][0]['id']}/").status_code, 200)

    def test_a_section_that_is_gone_is_a_clear_error(self):
        r = self.cms.patch(f"/api/cms/courses/{self.a.id}/", {"modules": [{"id": 999999}]}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("no longer exists", str(r.data))

    # ---------- finding and removing ----------

    def test_list_filters_find_unused_and_not_yet_added_sections(self):
        used = self.cms.post("/api/cms/sections/", {"title": "Used one"}, format="json").data["id"]
        free = self.cms.post("/api/cms/sections/", {"title": "Free one"}, format="json").data["id"]
        self.cms.patch(f"/api/cms/courses/{self.a.id}/", {"modules": [{"id": used}]}, format="json")

        def titles(q):
            data = self.cms.get(f"/api/cms/sections/?{q}").data
            return {x["title"] for x in (data["results"] if isinstance(data, dict) else data)}

        self.assertEqual(titles("unused=1") & {"Used one", "Free one"}, {"Free one"})
        self.assertEqual(titles(f"not_in_course={self.a.id}") & {"Used one", "Free one"}, {"Free one"})
        self.assertEqual(titles(f"course={self.a.slug}"), {"Used one"})
        self.assertEqual(titles("q=free"), {"Free one"})

    def test_a_section_in_use_cannot_be_deleted_and_says_where(self):
        sid = self.cms.post("/api/cms/sections/", {"title": "In use"}, format="json").data["id"]
        self.cms.patch(f"/api/cms/courses/{self.a.id}/", {"modules": [{"id": sid}]}, format="json")
        r = self.cms.delete(f"/api/cms/sections/{sid}/")
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn("Course A", r.json()["detail"])
        self.cms.patch(f"/api/cms/courses/{self.a.id}/", {"modules": []}, format="json")
        self.assertEqual(self.cms.delete(f"/api/cms/sections/{sid}/").status_code, 204)

    def test_deleting_a_course_deletes_only_the_sections_nobody_else_uses(self):
        alone = section("Alone", 1, [self.a])
        shared = section("Shared too", 1, [self.a, self.b])
        self.assertEqual(self.cms.delete(f"/api/cms/courses/{self.a.id}/").status_code, 204)
        self.assertFalse(Module.objects.filter(pk=alone.pk).exists(), "only course A used it")
        self.assertTrue(Module.objects.filter(pk=shared.pk).exists(), "course B still does")
        self.assertEqual([m["title"] for m in self.cms.get(f"/api/cms/courses/{self.b.id}/").data["modules"]], ["Shared too"])

    def test_the_stale_copy_rule_covers_sections_too(self):
        sec = self.cms.post("/api/cms/sections/", {"title": "S", "lessons": [{"title": "L", "type": "video"}]}, format="json").data
        self.assertEqual(self.cms.patch(f"/api/cms/sections/{sec['id']}/", {"title": "Mine", "updated": sec["updated"]}, format="json").status_code, 200)
        stale = self.cms.patch(f"/api/cms/sections/{sec['id']}/", {"title": "Theirs", "updated": sec["updated"]}, format="json")
        self.assertEqual(stale.status_code, 409)

    # ---------- unlock rules across sections ----------

    def test_a_lesson_can_need_one_in_another_section_of_the_same_course_but_not_an_unrelated_one(self):
        first = self.cms.post("/api/cms/sections/", {"title": "First", "lessons": [{"title": "A1", "type": "video"}]}, format="json").data
        second = self.cms.post("/api/cms/sections/", {"title": "Second", "lessons": [{"title": "B1", "type": "video"}]}, format="json").data
        self.cms.patch(f"/api/cms/courses/{self.a.id}/", {"modules": [{"id": first["id"]}, {"id": second["id"]}]}, format="json")
        a1 = first["lessons"][0]["id"]
        lessons = self.cms.get(f"/api/cms/sections/{second['id']}/").data["lessons"]
        lessons[0]["required_lesson"] = a1
        ok = self.cms.patch(f"/api/cms/sections/{second['id']}/", {"lessons": lessons}, format="json")
        self.assertEqual(ok.status_code, 200, ok.data)
        loner = self.cms.post("/api/cms/sections/", {"title": "Alone", "lessons": [{"title": "X1", "type": "video"}]}, format="json").data
        lessons = self.cms.get(f"/api/cms/sections/{second['id']}/").data["lessons"]
        lessons[0]["required_lesson"] = loner["lessons"][0]["id"]
        bad = self.cms.patch(f"/api/cms/sections/{second['id']}/", {"lessons": lessons}, format="json")
        self.assertEqual(bad.status_code, 400)
        self.assertIn("isn't in this course", str(bad.data))

    def test_roles(self):
        self.assertEqual(APIClient().get("/api/cms/sections/").status_code, 401)
        looker = self.staff(self.viewer)
        self.assertEqual(looker.get("/api/cms/sections/").status_code, 200)
        self.assertEqual(looker.post("/api/cms/sections/", {"title": "No"}, format="json").status_code, 403)


class SectionsMigration(TransactionTestCase):
    """Existing sections must come through with their course and their position."""

    before = [("content", "0005_reference_and_audit")]
    after = [("content", "0006_sections_in_many_courses")]

    def migrate(self, targets):
        executor = MigrationExecutor(connection)
        executor.migrate(targets)
        return executor.loader.project_state(targets).apps

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())

    def test_every_section_keeps_its_course_and_position(self):
        old = self.migrate(self.before)
        Course_, Module_, Lesson_ = old.get_model("content", "Course"), old.get_model("content", "Module"), old.get_model("content", "Lesson")
        c1 = Course_.objects.create(slug="m-1", title="One", tag="T")
        c2 = Course_.objects.create(slug="m-2", title="Two", tag="T")
        made = [Module_.objects.create(course=c, title=f"S{i}", order=i) for i, c in enumerate([c1, c1, c2])]
        for m in made:
            Lesson_.objects.create(module=m, title="L", type="video", order=0)
        new = self.migrate(self.after)
        placed = list(new.get_model("content", "CourseSection").objects.order_by("module_id").values_list("course_id", "module_id", "order"))
        self.assertEqual(placed, [(c1.id, made[0].id, 0), (c1.id, made[1].id, 1), (c2.id, made[2].id, 2)])
        self.assertEqual(new.get_model("content", "Lesson").objects.count(), 3, "no lesson was lost")
