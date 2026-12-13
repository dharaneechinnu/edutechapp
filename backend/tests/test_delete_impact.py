"""The CMS asks /api/cms/usage/<kind>/<pk>/ before it shows a delete dialog: what goes with the item, or what is in the way."""

import itertools
from datetime import date, timedelta

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from cohorts.models import Cohort, CohortMember
from content.models import Activity, Course, CourseSection, Module, Reel, SectionActivity
from tests.test_roles import make

_n = itertools.count(1)


class DeleteImpact(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.editor = make("impact-e@x.io", CONTENT_ADMIN)
        cls.viewer = make("impact-v@x.io", CONTENT_VIEWER)
        cls.course = Course.objects.create(slug="impact-c", title="Impact course", tag="T")
        cls.section = Module.objects.create(title="Loops")
        CourseSection.objects.create(course=cls.course, module=cls.section, order=0)
        cls.placed = Activity.objects.create(slug="impact-placed", title="Loops quiz", type="quiz")
        SectionActivity.objects.create(module=cls.section, activity=cls.placed, order=0)
        cls.loose = Activity.objects.create(slug="impact-loose", title="Spare quiz", type="quiz")
        cls.free_section = Module.objects.create(title="Unused")
        cls.reel = Reel.objects.create(course=cls.course, topic="Loops", title="Short one", duration="0:30")

    def setUp(self):
        cache.clear()

    def client_for(self, user):
        c = APIClient()
        c.force_authenticate(user)
        return c

    def get(self, kind, pk, user=None):
        return self.client_for(user or self.editor).get(f"/api/cms/usage/{kind}/{pk}/")

    def test_an_activity_in_a_section_is_blocked_and_names_where(self):
        r = self.get("activity", self.placed.pk)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data["blocked"])
        self.assertEqual(r.data["name"], "Loops quiz")
        self.assertIn("Loops", r.data["lines"][0])
        self.assertIn("Impact course", r.data["lines"][0])

    def test_an_unplaced_activity_can_go(self):
        r = self.get("activity", self.loose.pk)
        self.assertFalse(r.data["blocked"])

    def test_a_section_used_by_a_course_is_blocked(self):
        self.assertTrue(self.get("section", self.section.pk).data["blocked"])
        self.assertFalse(self.get("section", self.free_section.pk).data["blocked"])

    def test_a_course_says_what_goes_with_it_and_is_blocked_by_a_cohort(self):
        r = self.get("course", self.course.pk)
        self.assertFalse(r.data["blocked"])
        self.assertTrue(any("reel" in line for line in r.data["lines"]))
        Cohort.objects.create(name="Batch A", course=self.course, starts_on=date.today(), ends_on=date.today() + timedelta(days=5))
        r = self.get("course", self.course.pk)
        self.assertTrue(r.data["blocked"])
        self.assertIn("Batch A", r.data["lines"][0])

    def test_a_cohort_counts_its_members(self):
        h = Cohort.objects.create(name="Batch B", course=self.course, starts_on=date.today(), ends_on=date.today() + timedelta(days=5))
        CohortMember.objects.create(cohort=h, user=User.objects.create_user(str(9400000000 + next(_n))))
        r = self.get("cohort", h.pk)
        self.assertFalse(r.data["blocked"])
        self.assertIn("1 learner", r.data["lines"][0])

    def test_reel_unknown_kind_and_missing_item(self):
        self.assertFalse(self.get("reel", self.reel.pk).data["blocked"])
        self.assertEqual(self.get("planet", 1).status_code, 404)
        self.assertEqual(self.get("activity", 999999).status_code, 404)

    def test_viewers_may_read_it_learners_and_anonymous_may_not(self):
        self.assertEqual(self.get("activity", self.loose.pk, self.viewer).status_code, 200)
        learner = User.objects.create_user(str(9400000000 + next(_n)))
        self.assertEqual(self.get("activity", self.loose.pk, learner).status_code, 403)
        self.assertIn(APIClient().get(f"/api/cms/usage/activity/{self.loose.pk}/").status_code, (401, 403))

    def test_the_delete_itself_still_refuses_a_placed_activity(self):
        r = self.client_for(self.editor).delete(f"/api/cms/activities/{self.placed.pk}/")
        self.assertEqual(r.status_code, 409)
        self.assertTrue(Activity.objects.filter(pk=self.placed.pk).exists())
