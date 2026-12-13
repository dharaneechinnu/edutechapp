"""CMS editors link by each item's permanent uid: /api/cms/<things>/<uuid>/ and /api/cms/find/<uuid>/."""

import itertools
import uuid
from datetime import date, timedelta

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from cohorts.models import Cohort
from content.models import Activity, Course, Notification
from tests.factory import activity
from messaging.models import Message
from tests.test_roles import make

_n = itertools.count(1)


class UidLinks(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.editor = make("uid-e@x.io", CONTENT_ADMIN)
        cls.viewer = make("uid-v@x.io", CONTENT_VIEWER)
        cls.course = Course.objects.create(slug="uid-c", title="Uid course", tag="T")
        cls.quiz = activity("uid-quiz", "quiz", "Loops quiz")
        cls.video = activity("uid-video", "video", "Loops video", course=cls.course)
        cls.note = activity("uid-note", "notes", "Loops note")
        cls.notice = Notification.objects.create(title="Lesson 3 unlocked")
        cls.message = Message.objects.create(name="Welcome", title="Welcome", body="Hi", is_active=True)
        cls.cohort = Cohort.objects.create(name="Batch U", course=cls.course, starts_on=date.today(), ends_on=date.today() + timedelta(days=5))

    def setUp(self):
        cache.clear()

    def client_for(self, user):
        c = APIClient()
        c.force_authenticate(user)
        return c

    def test_every_editable_kind_has_its_own_uid(self):
        uids = [self.quiz.uid, self.video.uid, self.note.uid, self.notice.uid, self.message.uid, self.cohort.uid, self.course.uid]
        self.assertTrue(all(isinstance(u, uuid.UUID) for u in uids))
        self.assertEqual(len(set(uids)), len(uids))

    def test_lists_send_the_uid(self):
        c = self.client_for(self.editor)
        for path, obj in [("notifications", self.notice), ("messages", self.message), ("cohorts", self.cohort), ("activities", self.quiz)]:
            data = c.get(f"/api/cms/{path}/").data
            rows = data["results"] if isinstance(data, dict) else data
            self.assertIn(str(obj.uid), [str(r["uid"]) for r in rows], path)

    def test_an_item_can_be_read_and_changed_by_uid(self):
        c = self.client_for(self.editor)
        r = c.get(f"/api/cms/activities/{self.quiz.uid}/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["id"], self.quiz.id)
        r = c.patch(f"/api/cms/notifications/{self.notice.uid}/", {"title": "Lesson 4 unlocked"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.notice.refresh_from_db()
        self.assertEqual(self.notice.title, "Lesson 4 unlocked")
        # The number id still works, for old links and the app.
        self.assertEqual(c.get(f"/api/cms/activities/{self.quiz.id}/").status_code, 200)

    def test_an_unknown_uid_is_not_found(self):
        self.assertEqual(self.client_for(self.editor).get(f"/api/cms/activities/{uuid.uuid4()}/").status_code, 404)
        # A course's uid doesn't open an activity.
        self.assertEqual(self.client_for(self.editor).get(f"/api/cms/activities/{self.course.uid}/").status_code, 404)

    def test_find_says_what_a_uid_is(self):
        c = self.client_for(self.viewer)
        for obj, kind, type_ in [(self.quiz, "activity", "quiz"), (self.video, "activity", "video"), (self.note, "activity", "notes"), (self.course, "course", None)]:
            r = c.get(f"/api/cms/find/{obj.uid}/")
            self.assertEqual(r.data["type"], type_)
            self.assertEqual(r.status_code, 200)
            self.assertEqual((r.data["kind"], r.data["id"]), (kind, obj.id))
        self.assertEqual(c.get(f"/api/cms/find/{uuid.uuid4()}/").status_code, 404)
        self.assertEqual(c.get("/api/cms/find/not-a-uuid/").status_code, 404)

    def test_learners_and_anonymous_cannot_use_find(self):
        learner = User.objects.create_user(str(9400100000 + next(_n)))
        self.assertEqual(self.client_for(learner).get(f"/api/cms/find/{self.quiz.uid}/").status_code, 403)
        self.assertIn(APIClient().get(f"/api/cms/find/{self.quiz.uid}/").status_code, (401, 403))
        self.assertIn(APIClient().get(f"/api/cms/activities/{self.quiz.uid}/").status_code, (401, 403))

    def test_viewers_cannot_change_by_uid(self):
        r = self.client_for(self.viewer).patch(f"/api/cms/notifications/{self.notice.uid}/", {"title": "x"}, format="json")
        self.assertEqual(r.status_code, 403)


class SlugMadeFromTitle(TestCase):
    """Staff don't type an ID: the server makes the slug from the title and keeps it unique and fixed."""

    @classmethod
    def setUpTestData(cls):
        cls.editor = make("slug-e@x.io", CONTENT_ADMIN)
        cls.course = Course.objects.create(slug="slug-c", title="Slug course", tag="T")

    def setUp(self):
        cache.clear()
        self.c = APIClient()
        self.c.force_authenticate(self.editor)

    def test_a_new_activity_gets_a_slug_from_its_title(self):
        body = {"title": "Loops practice", "type": "quiz", "questions": [{"kind": "tf", "prompt": "A loop repeats", "options": ["True", "False"], "answer": 0}]}
        first = self.c.post("/api/cms/activities/", body, format="json")
        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(first.data["slug"], "loops-practice")
        second = self.c.post("/api/cms/activities/", {**body, "slug": ""}, format="json")
        self.assertEqual(second.status_code, 201, second.data)
        self.assertEqual(second.data["slug"], "loops-practice-2")

    def test_a_title_with_no_latin_letters_still_gets_one(self):
        r = self.c.post("/api/cms/activities/", {"title": "சுழற்சிகள்", "type": "video", "course": "slug-c", "video": {"duration": "5:00"}}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(r.data["slug"])

    def test_the_slug_never_changes_after_create(self):
        v = activity("keep-me", "video", "Old", course=self.course)
        r = self.c.patch(f"/api/cms/activities/{v.id}/", {"title": "New title", "slug": ""}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        v.refresh_from_db()
        self.assertEqual(v.slug, "keep-me")
