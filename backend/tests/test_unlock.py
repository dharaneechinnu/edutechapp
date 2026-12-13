"""Which lessons are open: in order or open, dates, "finish this first", and a minimum score. Plus how staff set the rules."""

import copy
import itertools
import os
from datetime import timedelta

from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from content.models import Course, CourseSection, Module, SectionActivity
from content.unlock import course_gates, when
from engagement.models import Attempt, LessonDone
from tests.factory import activity
from tests.test_roles import PW, make


def build(unlock_mode="in_order", n=3, exercise_on=None):
    """A course with one section and n activities titled L1..Ln. `exercise_on` = the ones that are quizzes (the rest are videos)."""
    course = Course.objects.create(slug="unlock-c", title="Unlock", tag="Test", unlock_mode=unlock_mode, is_published=True)
    module = Module.objects.create(title="Part 1")
    CourseSection.objects.create(course=course, module=module, order=0)
    lessons = []
    for i in range(1, n + 1):
        quiz = bool(exercise_on and i in exercise_on)
        a = activity(f"unlock-a{i}", "quiz" if quiz else "video", f"L{i}")
        lessons.append(SectionActivity.objects.create(module=module, activity=a, order=i))
    return course, module, lessons


def gates(user, course, done=()):
    mods = [p.module for p in course.course_sections.select_related("module").prefetch_related("module__items__activity")]
    return course_gates(user, course, mods, set(done))


_phones = itertools.count(9000011111)


def learner():
    return User.objects.create_user(str(next(_phones)))


class Gates(TestCase):
    def test_in_order_opens_one_lesson_at_a_time(self):
        course, _, (a, b, c) = build()
        u = learner()
        g = gates(u, course)
        self.assertEqual([g[x.id].open for x in (a, b, c)], [True, False, False])
        self.assertEqual(g[b.id].reason, "order")
        g = gates(u, course, done=[a.id])
        self.assertEqual([g[x.id].open for x in (a, b, c)], [True, True, False])

    def test_open_mode_opens_everything(self):
        course, _, lessons = build("open")
        self.assertTrue(all(g.open for g in gates(learner(), course).values()))

    def test_a_lesson_date_keeps_it_closed_until_it_arrives(self):
        course, _, (a, b, c) = build("open")
        soon = timezone.now() + timedelta(days=2)
        SectionActivity.objects.filter(pk=b.pk).update(available_from=soon)
        b.refresh_from_db()
        g = gates(learner(), course)
        self.assertFalse(g[b.id].open)
        self.assertEqual((g[b.id].reason, g[b.id].opens_on), ("date", soon))
        self.assertIn(when(soon), g[b.id].message)
        self.assertTrue(g[a.id].open and g[c.id].open)
        SectionActivity.objects.filter(pk=b.pk).update(available_from=timezone.now() - timedelta(minutes=1))
        self.assertTrue(gates(learner(), course)[b.id].open, "a date in the past no longer holds it")

    def test_a_section_date_closes_every_lesson_in_it(self):
        course, module, lessons = build("open")
        Module.objects.filter(pk=module.pk).update(available_from=timezone.now() + timedelta(hours=3))
        g = gates(learner(), course)
        self.assertEqual({x.reason for x in g.values()}, {"date"})
        self.assertIn("This section opens on", g[lessons[0].id].message)

    def test_finish_this_first(self):
        course, _, (a, b, c) = build("open")
        SectionActivity.objects.filter(pk=c.pk).update(required_item=a)
        u = learner()
        g = gates(u, course)
        self.assertEqual((g[c.id].open, g[c.id].reason), (False, "prerequisite"))
        self.assertIn("“L1”", g[c.id].message)
        self.assertTrue(gates(u, course, done=[a.id])[c.id].open)

    def test_a_rule_adds_to_the_order_it_does_not_replace_it(self):
        course, _, (a, b, c) = build("in_order")
        SectionActivity.objects.filter(pk=c.pk).update(required_item=a)
        g = gates(learner(), course, done=[a.id])
        self.assertEqual(g[b.id].open, True)
        self.assertEqual((g[c.id].open, g[c.id].reason), (False, "order"), "L2 is not finished yet")
        self.assertTrue(gates(learner(), course, done=[a.id, b.id])[c.id].open)

    def test_minimum_score_uses_the_best_attempt_on_that_lessons_practice_set(self):
        course, _, (a, b, c) = build("open", exercise_on={1})
        SectionActivity.objects.filter(pk=c.pk).update(required_item=a, required_min_score=70)
        u = learner()
        Attempt.objects.create(user=u, exercise=a.activity, score=6, total=10)
        g = gates(u, course, done=[a.id])
        self.assertEqual((g[c.id].open, g[c.id].reason), (False, "score"))
        self.assertIn("at least 70%", g[c.id].message)
        Attempt.objects.create(user=u, exercise=a.activity, score=8, total=10)
        self.assertTrue(gates(u, course, done=[a.id])[c.id].open, "the better of two tries counts")

    def test_a_prerequisite_without_a_practice_set_counts_as_full_marks(self):
        course, _, (a, b, c) = build("open")
        SectionActivity.objects.filter(pk=c.pk).update(required_item=a, required_min_score=90)
        self.assertTrue(gates(learner(), course, done=[a.id])[c.id].open)

    def test_a_finished_lesson_stays_open_even_if_a_rule_is_added_later(self):
        course, _, (a, b, c) = build("open")
        SectionActivity.objects.filter(pk=b.pk).update(available_from=timezone.now() + timedelta(days=9), required_item=c)
        self.assertTrue(gates(learner(), course, done=[b.id])[b.id].open)

    def test_a_closed_first_lesson_holds_back_the_rest_in_order(self):
        course, _, (a, b, c) = build("in_order")
        SectionActivity.objects.filter(pk=a.pk).update(available_from=timezone.now() + timedelta(days=1))
        g = gates(learner(), course)
        self.assertEqual([x.open for x in g.values()], [False, False, False])
        self.assertEqual(g[a.id].reason, "date")

    def test_anonymous_visitors_get_gates_without_a_crash(self):
        course, _, (a, b, c) = build("open", exercise_on={1})
        SectionActivity.objects.filter(pk=c.pk).update(required_item=a, required_min_score=50)
        g = gates(None, course)
        self.assertFalse(g[c.id].open)


@override_settings(OTP_DEMO=True)
class LearnerApi(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))

    def setUp(self):
        self.course, self.module, (self.a, self.b, self.c) = build("in_order")
        self.user = learner()
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def lessons(self):
        courses = self.api.get("/api/bootstrap/?lang=en").data["courses"]
        course = next(c for c in courses if c["id"] == "unlock-c")
        return {l["title"]: l for m in course["modules"] for l in m["lessons"]}, course

    def test_the_course_says_why_a_lesson_is_closed(self):
        SectionActivity.objects.filter(pk=self.b.pk).update(available_from=timezone.now() + timedelta(days=1))
        LessonDone.objects.create(user=self.user, lesson=self.a)
        by_title, _ = self.lessons()
        self.assertEqual(by_title["L1"]["state"], "done")
        self.assertEqual((by_title["L2"]["state"], by_title["L2"]["locked_reason"]), ("locked", "date"))
        self.assertIsNotNone(by_title["L2"]["opens_on"])
        self.assertIn("opens on", by_title["L2"]["unlock_message"])
        self.assertEqual((by_title["L3"]["locked_reason"], by_title["L3"]["opens_on"]), ("order", None))

    def test_an_open_lesson_has_no_lock_fields_filled(self):
        by_title, _ = self.lessons()
        self.assertEqual(by_title["L1"]["state"], "current")
        self.assertEqual([by_title["L1"][k] for k in ("locked_reason", "unlock_message", "opens_on")], [None, None, None])

    def test_open_mode_shows_every_lesson_as_ready_to_start(self):
        Course.objects.filter(pk=self.course.pk).update(unlock_mode="open")
        by_title, _ = self.lessons()
        self.assertEqual({l["state"] for l in by_title.values()}, {"current"})

    def test_a_section_date_is_shown_on_the_section(self):
        soon = timezone.now() + timedelta(days=4)
        Module.objects.filter(pk=self.module.pk).update(available_from=soon)
        _, course = self.lessons()
        self.assertEqual(course["modules"][0]["opens_on"], soon.isoformat())

    def test_the_server_refuses_to_finish_a_closed_lesson(self):
        r = self.api.post(f"/api/lessons/{self.c.id}/done/")
        self.assertEqual(r.status_code, 403, r.data)
        self.assertFalse(LessonDone.objects.filter(lesson=self.c).exists())
        self.assertEqual(self.api.post(f"/api/lessons/{self.a.id}/done/").status_code, 200)
        self.assertEqual(self.api.post(f"/api/lessons/{self.b.id}/done/").status_code, 200)

    def test_the_server_enforces_dates_and_prerequisites_in_open_mode_too(self):
        Course.objects.filter(pk=self.course.pk).update(unlock_mode="open")
        SectionActivity.objects.filter(pk=self.b.pk).update(available_from=timezone.now() + timedelta(days=1))
        SectionActivity.objects.filter(pk=self.c.pk).update(required_item=self.a)
        self.assertEqual(self.api.post(f"/api/lessons/{self.b.id}/done/").status_code, 403)
        self.assertEqual(self.api.post(f"/api/lessons/{self.c.id}/done/").status_code, 403)
        self.assertEqual(self.api.post(f"/api/lessons/{self.a.id}/done/").status_code, 200)
        self.assertEqual(self.api.post(f"/api/lessons/{self.c.id}/done/").status_code, 200)


@override_settings(OTP_DEMO=True)
class StaffApi(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.editor = make("unlock-maker@x.io", CONTENT_ADMIN)
        cls.viewer = make("unlock-looker@x.io", CONTENT_VIEWER)

    def staff(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    def setUp(self):
        self.cms = self.staff(self.editor)
        r = self.cms.post("/api/cms/courses/", {
            "slug": "rules", "title": "Rules", "tag": "Test", "level": "Beginner",
            "modules": [{"title": "One", "items": [{"activity": activity(f"rules-{t}", "video", t).id} for t in "ABC"]}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.id = r.data["id"]
        self.modules = r.data["modules"]
        self.ids = [l["id"] for l in self.modules[0]["items"]]

    def save(self, **change):
        mods = copy.deepcopy(self.modules)  # each call sends its own copy, so one case never leaks into the next
        for k, v in change.pop("lesson", {}).items():
            mods[0]["items"][k].update(v)
        return self.cms.patch(f"/api/cms/courses/{self.id}/", {"modules": mods, **change}, format="json")

    def test_rules_are_saved_and_read_back(self):
        when_ = (timezone.now() + timedelta(days=3)).replace(microsecond=0)
        self.modules[0]["available_from"] = when_.isoformat()
        r = self.save(unlock_mode="open", lesson={2: {"required_item": self.ids[0], "required_min_score": 60}, 1: {"available_from": when_.isoformat()}})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["unlock_mode"], "open")
        lessons = r.data["modules"][0]["items"]
        self.assertEqual((lessons[2]["required_item"], lessons[2]["required_min_score"]), (self.ids[0], 60))
        self.assertIsNotNone(lessons[1]["available_from"])
        self.assertIsNotNone(r.data["modules"][0]["available_from"])
        self.assertEqual(SectionActivity.objects.get(pk=self.ids[2]).required_item_id, self.ids[0])

    def test_a_rule_can_be_taken_off_again(self):
        self.save(lesson={2: {"required_item": self.ids[0], "required_min_score": 60}})
        r = self.save(lesson={2: {"required_item": None, "required_min_score": None, "available_from": None}})
        self.assertEqual(r.status_code, 200, r.data)
        lesson = SectionActivity.objects.get(pk=self.ids[2])
        self.assertEqual((lesson.required_item_id, lesson.required_min_score, lesson.available_from), (None, None, None))

    def test_mistakes_are_refused_in_plain_words_and_change_nothing(self):
        cases = [
            ({2: {"required_item": self.ids[2]}}, "can't need itself"),
            ({2: {"required_min_score": 60}}, "no quiz to score on"),
            ({2: {"required_item": self.ids[0], "required_min_score": 101}}, "required_min_score"),
        ]
        for lesson, words in cases:
            r = self.save(lesson=lesson)
            self.assertEqual(r.status_code, 400, (words, r.data))
            self.assertIn(words, str(r.data))
        self.assertEqual(SectionActivity.objects.filter(required_item__isnull=False).count(), 0)

    def test_a_loop_is_refused(self):
        r = self.save(lesson={0: {"required_item": self.ids[1]}, 1: {"required_item": self.ids[0]}})
        self.assertEqual(r.status_code, 400)
        self.assertIn("wait for each other", str(r.data))
        self.assertEqual(SectionActivity.objects.filter(required_item__isnull=False).count(), 0, "the refused save was rolled back")

    def test_a_longer_loop_is_refused_too(self):
        r = self.save(lesson={0: {"required_item": self.ids[2]}, 1: {"required_item": self.ids[0]}, 2: {"required_item": self.ids[1]}})
        self.assertEqual(r.status_code, 400)
        self.assertIn("wait for each other", str(r.data))

    def test_a_chain_that_is_not_a_loop_is_fine(self):
        r = self.save(lesson={1: {"required_item": self.ids[0]}, 2: {"required_item": self.ids[1]}})
        self.assertEqual(r.status_code, 200, r.data)

    def test_a_lesson_from_another_course_is_refused(self):
        other, _, (x, *_rest) = build()
        r = self.save(lesson={1: {"required_item": x.id}})
        self.assertEqual(r.status_code, 400)
        self.assertIn("isn't in this course", str(r.data))

    def test_deleting_the_lesson_another_one_needed_clears_the_rule(self):
        self.save(lesson={2: {"required_item": self.ids[0], "required_min_score": 70}})
        self.modules[0]["items"].pop(0)  # still sends C's rule pointing at the deleted lesson
        r = self.save()
        self.assertEqual(r.status_code, 200, r.data)
        lesson = SectionActivity.objects.get(pk=self.ids[2])
        self.assertEqual((lesson.required_item_id, lesson.required_min_score), (None, None))

    def test_a_viewer_cannot_change_rules(self):
        r = self.staff(self.viewer).patch(f"/api/cms/courses/{self.id}/", {"unlock_mode": "open"}, format="json")
        self.assertEqual(r.status_code, 403)
