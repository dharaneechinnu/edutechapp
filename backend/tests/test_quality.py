"""Content quality report (cms/quality.py and /api/cms/quality/): what each item still needs."""

import itertools
import shutil
import tempfile

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import CONTENT_ADMIN, CONTENT_VIEWER
from bundles.models import CustomActivity, CustomBundle
from content.models import Course, CourseSection, Module, Question, Reel, SectionActivity
from cms import quality
from i18n.models import Language
from tests.factory import activity
from tests.test_roles import PW, make

_n = itertools.count(1)
MEDIA = tempfile.mkdtemp()


def checks(items, kind, obj):
    return {i["check"] for i in items if i["kind"] == kind and i["id"] == obj.id}


@override_settings(MEDIA_ROOT=MEDIA)
class QualityReport(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        self.course = Course.objects.create(slug=f"q-{next(_n)}", title="Plants", tag="Science", is_published=True)
        self.section = Module.objects.create(title="Parts of a plant")
        CourseSection.objects.create(course=self.course, module=self.section)

    def place(self, a):
        SectionActivity.objects.create(module=self.section, activity=a, order=SectionActivity.objects.filter(module=self.section).count())
        return a

    def test_an_empty_course_needs_a_cover_a_section_and_outcomes(self):
        items = quality.report(self.course)
        self.assertEqual(checks(items, "course", self.course), {"course_cover_missing", "course_no_sections", "course_outcomes_missing"})
        self.assertEqual(checks(items, "section", self.section), {"section_empty"})
        must = {i["check"]: i["severity"] for i in items}
        self.assertEqual(must["course_cover_missing"], "must")
        self.assertEqual(must["course_outcomes_missing"], "should")

    def test_a_finished_course_has_no_problems(self):
        self.course.cover.save("c.png", ContentFile(b"png"), save=False)
        self.course.outcomes = ["Name the parts"]
        self.course.save()
        v = self.place(activity(f"q-{next(_n)}", "video", "Roots"))
        v.video.video_url = "https://videos.example.com/roots.mp4"
        v.video.save()
        self.assertEqual(quality.report(self.course), [])

    def test_video_missing_and_uploaded_file_gone(self):
        empty = self.place(activity(f"q-{next(_n)}", "video", "No video"))
        gone = self.place(activity(f"q-{next(_n)}", "video", "Gone"))
        gone.video.video_url = "/media/videos/gone.mp4"
        gone.video.save()
        there = self.place(activity(f"q-{next(_n)}", "video", "There"))
        default_storage.save("videos/there.mp4", ContentFile(b"mp4"))
        there.video.video_url = "/media/videos/there.mp4"
        there.video.duration = ""
        there.video.save()
        items = quality.report(self.course)
        self.assertIn("video_missing", checks(items, "activity", empty))
        self.assertIn("video_file_missing", checks(items, "activity", gone))
        self.assertEqual(checks(items, "activity", there), {"duration_missing"})

    def test_quiz_without_questions_or_with_a_broken_answer(self):
        none = self.place(activity(f"q-{next(_n)}", "quiz", "Empty quiz"))
        broken = self.place(activity(f"q-{next(_n)}", "quiz", "Broken", questions=2))
        q = broken.questions.last()
        q.answer, q.why = 5, ""
        q.save()
        Question.objects.filter(exercise=broken).exclude(pk=q.pk).update(why="Because")
        items = quality.report(self.course)
        self.assertEqual(checks(items, "activity", none), {"questions_missing"})
        self.assertEqual(checks(items, "activity", broken), {"answer_broken", "why_missing"})
        msg = next(i["message"] for i in items if i["check"] == "answer_broken")
        self.assertIn("Question 2", msg)

    def test_notes_and_custom_bundle(self):
        notes = self.place(activity(f"q-{next(_n)}", "notes", "Notes"))
        notes.note.sections = [{"heading": "Only a heading"}]
        notes.note.save()
        custom = self.place(activity(f"q-{next(_n)}", "custom", "Game"))
        items = quality.report(self.course)
        self.assertEqual(checks(items, "activity", notes), {"notes_empty", "takeaway_missing"})
        self.assertEqual(checks(items, "activity", custom), {"bundle_missing"})
        bundle = CustomBundle.objects.create(manifest_id=f"b-{next(_n)}", name="B", version="1.0.0")
        CustomActivity.objects.create(exercise=custom, bundle=bundle)
        self.assertEqual(checks(quality.report(self.course), "activity", custom), set())

    def test_reels_and_missing_translations(self):
        ta = Language.objects.get_or_create(code="ta", defaults={"name": "Tamil", "native_name": "தமிழ்"})[0]
        ta.is_active = True
        ta.save()
        reel = Reel.objects.create(slug=f"r-{next(_n)}", course=self.course, topic="T", title="Reel", duration="")
        items = quality.report(self.course)
        self.assertEqual(checks(items, "reel", reel), {"video_missing", "duration_missing", "not_translated"})
        msg = next(i["message"] for i in items if i["kind"] == "course" and i["check"] == "not_translated")
        self.assertIn("Tamil", msg)

    def test_query_count_does_not_grow_with_content(self):
        for _ in range(2):
            self.place(activity(f"q-{next(_n)}", "quiz", questions=2))
        with CaptureQueriesContext(connection) as few:
            quality.report()
        for _ in range(6):
            self.place(activity(f"q-{next(_n)}", "quiz", questions=3))
            self.place(activity(f"q-{next(_n)}", "video"))
        with CaptureQueriesContext(connection) as many:
            quality.report()
        self.assertEqual(len(few), len(many))


class QualityApi(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.editor = make("quality-editor@x.io", CONTENT_ADMIN)
        cls.viewer = make("quality-viewer@x.io", CONTENT_VIEWER)
        cls.course = Course.objects.create(slug="api-q", title="Q", tag="T", is_published=True)

    def client_for(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    def test_staff_can_read_it_for_everything_or_one_course(self):
        for user in (self.editor, self.viewer):
            r = self.client_for(user).get("/api/cms/quality/")
            self.assertEqual(r.status_code, 200, r.data)
            self.assertIn("summary", r.data)
        r = self.client_for(self.editor).get(f"/api/cms/quality/?course={self.course.uid}")
        self.assertEqual({i["kind"] for i in r.data["items"]}, {"course"})
        self.assertEqual(self.client_for(self.editor).get("/api/cms/quality/?course=gone").status_code, 404)

    def test_learners_and_anonymous_are_refused(self):
        self.assertEqual(APIClient().get("/api/cms/quality/").status_code, 401)
        learner = User.objects.create_user(phone="9000099999")
        c = APIClient()
        c.force_authenticate(learner)
        self.assertEqual(c.get("/api/cms/quality/").status_code, 403)
