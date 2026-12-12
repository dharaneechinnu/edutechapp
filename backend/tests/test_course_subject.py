"""Courses carry where they fit in a student's studies: subject, class/year and board/university.

Checked with one school subject course (Class 10 Science, CBSE), one college course (B.Com
Accountancy) and one skill course (C++) that leaves all three empty.
"""

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from content.models import Course

STAFF_PW = "Subject-pass-123"


class CourseSubjectTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        Course.objects.create(slug="sci10", title="Light and electricity", tag="Science", subject="Science", class_year="Class 10", board="CBSE", order=1)
        Course.objects.create(slug="acc2", title="Partnership accounts", tag="Commerce", subject="Accountancy", class_year="B.Com year 2", board="Anna University", order=2)
        Course.objects.create(slug="cpp", title="C++ basics", tag="C++", order=3)
        Course.objects.create(slug="sci10-draft", title="Draft", tag="Science", subject="Science", class_year="Class 10", board="CBSE", is_published=False)
        User.objects.create_user(phone="9200000011", password=STAFF_PW, email="subject@curiomate.app", name="subjectadmin", role="super_admin", is_staff=True, is_superuser=True)

    def setUp(self):
        cache.clear()  # reset rate limits between tests
        self.app = APIClient()

    def ids(self, query=""):
        r = self.app.get(f"/api/courses/{query}")
        self.assertEqual(r.status_code, 200, r.content)
        rows = r.json()
        rows = rows["results"] if isinstance(rows, dict) else rows
        return [c["id"] for c in rows]

    def cms(self):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"username": "subjectadmin", "password": STAFF_PW}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['access']}")
        return c

    # ---------- learner app ----------

    def test_course_shows_subject_class_and_board(self):
        r = self.app.get("/api/courses/sci10/")
        self.assertEqual(r.status_code, 200, r.content)
        body = r.json()
        self.assertEqual((body["subject"], body["classYear"], body["board"]), ("Science", "Class 10", "CBSE"))
        skill = self.app.get("/api/courses/cpp/").json()
        self.assertEqual((skill["subject"], skill["classYear"], skill["board"]), ("", "", ""), "skill courses leave them empty")

    def test_course_list_filters_by_subject_class_and_board(self):
        self.assertEqual(self.ids(), ["sci10", "acc2", "cpp"])
        self.assertEqual(self.ids("?subject=science"), ["sci10"], "case does not matter; drafts stay hidden")
        self.assertEqual(self.ids("?class_year=B.Com%20year%202"), ["acc2"])
        self.assertEqual(self.ids("?board=CBSE&class_year=Class%2010"), ["sci10"])
        self.assertEqual(self.ids("?subject=Science&board=Anna%20University"), [])
        self.assertEqual(self.ids("?subject=%20%20"), ["sci10", "acc2", "cpp"], "an empty filter is ignored")

    # ---------- CMS ----------

    def test_cms_saves_and_returns_subject_class_and_board(self):
        cms = self.cms()
        r = cms.post("/api/cms/courses/", {
            "slug": "maths12", "title": "Calculus", "tag": "Maths", "level": "Intermediate",
            "subject": "Maths", "class_year": "Class 12", "board": "State Board",
            "modules": [{"title": "Limits", "lessons": []}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.json()["subject"], r.json()["class_year"], r.json()["board"]), ("Maths", "Class 12", "State Board"))
        course_id = r.json()["id"]
        r = cms.patch(f"/api/cms/courses/{course_id}/", {"board": "CBSE"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        course = Course.objects.get(pk=course_id)
        self.assertEqual((course.subject, course.class_year, course.board), ("Maths", "Class 12", "CBSE"))

    def test_cms_course_without_subject_still_saves(self):
        cms = self.cms()
        r = cms.post("/api/cms/courses/", {"slug": "py", "title": "Python", "tag": "Python", "level": "Beginner", "modules": []}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.json()["subject"], r.json()["class_year"], r.json()["board"]), ("", "", ""))

    def test_cms_search_matches_subject(self):
        r = self.cms().get("/api/cms/courses/?q=accountancy")
        self.assertEqual(r.status_code, 200, r.content)
        rows = r.json()
        rows = rows["results"] if isinstance(rows, dict) else rows
        self.assertEqual([c["slug"] for c in rows], ["acc2"])
