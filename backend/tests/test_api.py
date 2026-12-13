import os
from datetime import timedelta

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from security.models import OtpCode
from content.models import Activity, Course, Reel, SectionActivity
from engagement.models import Comment, LessonDone


@override_settings(OTP_DEMO=True)
class ApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.admin = User.objects.get(email="admin@curiomate.app")
        cls.admin.set_password("admin-pass-123")
        cls.admin.save()

    def setUp(self):
        cache.clear()  # reset rate limits between tests
        self.c = APIClient()

    def login(self, phone="9876543210"):
        r = self.c.post("/api/auth/otp/request/", {"phone": phone}, format="json")
        self.assertEqual(r.status_code, 200)
        code = r.data["debug_code"]
        r = self.c.post("/api/auth/otp/verify/", {"phone": phone, "code": code}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return r.data

    # ---------- auth ----------

    def test_otp_login_creates_user_and_rejects_bad_codes(self):
        r = self.c.post("/api/auth/otp/request/", {"phone": "12345"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.c.post("/api/auth/otp/request/", {"phone": "+91 98765 43210"}, format="json")
        good = r.data["debug_code"]
        wrong = "0000" if good != "0000" else "1111"
        r = self.c.post("/api/auth/otp/verify/", {"phone": "9876543210", "code": wrong}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.c.post("/api/auth/otp/request/", {"phone": "9876543210"}, format="json")
        self.assertEqual(r.status_code, 429, "a new code needs a 30s wait")
        r = self.c.post("/api/auth/otp/verify/", {"phone": "9876543210", "code": good}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data["is_new"])
        self.assertTrue(User.objects.filter(phone="9876543210").exists())

    def test_expired_code_is_refused(self):
        self.c.post("/api/auth/otp/request/", {"phone": "9876543210"}, format="json")
        OtpCode.objects.update(created=timezone.now() - timedelta(minutes=10))
        otp_code = "1234"
        r = self.c.post("/api/auth/otp/verify/", {"phone": "9876543210", "code": otp_code}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("expired", r.data["detail"])

    def test_profile_update_and_delete(self):
        self.login()
        r = self.c.patch("/api/me/", {"name": "Arjun", "stage": "college", "interests": ["C++"], "daily_min": 20}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["name"], "Arjun")
        r = self.c.patch("/api/me/", {"daily_min": 7}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.c.delete("/api/me/").status_code, 204)
        self.assertFalse(User.objects.filter(phone="9876543210").exists())

    # ---------- content ----------

    def test_bootstrap_shapes_match_the_app(self):
        r = self.c.get("/api/bootstrap/")
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(r.data["me"])
        course = next(c for c in r.data["courses"] if c["id"] == "cpp")
        self.assertEqual(course["done"], 0)
        self.assertEqual(course["modules"][0]["lessons"][0]["state"], "current")
        self.assertTrue(course["cover"].endswith(".jpg"))
        reel = r.data["reels"][0]
        for key in ("id", "course", "title", "description", "quiz", "likes", "shares", "comments", "liked"):
            self.assertIn(key, reel)
        fill = [q for e in r.data["exercises"] for q in e["questions"] if q["kind"] == "fill"][0]
        self.assertIn("before", fill)
        self.login()
        me = self.c.get("/api/bootstrap/").data["me"]
        self.assertEqual(me["saved"], [])

    # ---------- engagement ----------

    def test_like_share_comment_flow(self):
        self.login()
        r = self.c.post("/api/reels/r1/like/", {"liked": True}, format="json")
        self.assertEqual(r.data, {"liked": True, "likes": 1})
        r = self.c.post("/api/reels/r1/like/", {"liked": True}, format="json")
        self.assertEqual(r.data["likes"], 1, "liking twice must not double count")
        r = self.c.post("/api/reels/r1/like/", {}, format="json")
        self.assertEqual(r.data, {"liked": False, "likes": 0})
        self.assertEqual(self.c.post("/api/reels/r1/share/").data["shares"], 1)
        r = self.c.post("/api/reels/r1/comments/", {"text": "  Great reel  "}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["text"], "Great reel")
        self.assertTrue(r.data["mine"])
        anon = APIClient()
        self.assertEqual(anon.get("/api/reels/r1/comments/").data["count"], 1)
        self.assertEqual(anon.post("/api/reels/r1/comments/", {"text": "x"}, format="json").status_code, 401)
        Comment.objects.update(is_hidden=True)
        self.assertEqual(anon.get("/api/reels/r1/comments/").data["count"], 0)

    def test_lessons_unlock_in_order(self):
        self.login()
        course = Course.objects.filter(is_published=True, modules__items__isnull=False).distinct().first()
        lessons = list(SectionActivity.objects.filter(module__courses=course).order_by("module__module_courses__order", "module_id", "order", "id"))
        first, second, third = lessons[:3]
        self.assertEqual(self.c.post(f"/api/lessons/{third.id}/done/").status_code, 403, "locked lesson")
        self.assertFalse(LessonDone.objects.filter(lesson=third).exists())
        r = self.c.post(f"/api/lessons/{first.id}/done/")
        self.assertEqual((r.status_code, r.data["xp_earned"]), (200, 20))
        self.assertEqual(self.c.post(f"/api/lessons/{first.id}/done/").data["xp_earned"], 0, "only once")
        self.assertEqual(self.c.post(f"/api/lessons/{second.id}/done/").status_code, 200, "next one is unlocked")
        r = self.c.post(f"/api/lessons/{third.id}/done/")
        self.assertEqual((r.status_code, r.data["course"], r.data["course_done"]), (200, course.slug, len(lessons) == 3))
        for lesson in lessons[3:]:
            r = self.c.post(f"/api/lessons/{lesson.id}/done/")
        self.assertTrue(r.data["course_done"], "finishing the last lesson finishes the course")

    def test_linked_content_skips_locked_lessons(self):
        self.login()
        from content.models import CourseSection, Module
        from tests.factory import activity

        course = Course.objects.create(slug="skip-c", title="Skip", tag="T", is_published=True)
        module = Module.objects.create(title="S")
        CourseSection.objects.create(course=course, module=module)
        SectionActivity.objects.create(module=module, activity=activity("skip-first", "notes"), order=0)
        lesson = SectionActivity.objects.create(module=module, activity=activity("skip-video", "video"), order=1)
        r = self.c.post(f"/api/videos/{lesson.activity.slug}/progress/", {"percent": 100}, format="json")
        self.assertEqual(r.data["percent"], 100)
        self.assertFalse(LessonDone.objects.filter(lesson=lesson).exists(), "watching a video can't skip ahead")

    def test_saves_and_unknown_items(self):
        self.login()
        self.assertTrue(self.c.post("/api/saved/", {"key": "r:r2"}, format="json").data["saved"])
        self.assertEqual(self.c.post("/api/saved/", {"key": "r:nope"}, format="json").status_code, 400)
        self.assertEqual(self.c.get("/api/saved/").data["saved"], ["r:r2"])
        self.c.post("/api/saved/", {"key": "r:r2", "saved": False}, format="json")
        self.assertEqual(self.c.get("/api/saved/").data["saved"], [])

    def test_progress_and_xp(self):
        self.login()
        key = list(Activity.objects.get(slug="cpp").questions.order_by("order").values_list("answer", flat=True))
        three = key[:3] + [key[3] + 1]  # one wrong answer
        r = self.c.post("/api/exercises/cpp/attempts/", {"answers": three, "seconds": 90}, format="json")
        self.assertEqual((r.data["score"], r.data["total"], r.data["xp_earned"]), (3, 4, 30), "server grades the answers")
        self.assertEqual(r.data["streak"], 1)
        again = self.c.post("/api/exercises/cpp/attempts/", {"answers": three}, format="json")
        self.assertEqual(again.data["xp_earned"], 0, "repeating a set earns nothing")
        better = self.c.post("/api/exercises/cpp/attempts/", {"answers": key}, format="json")
        self.assertEqual(better.data["xp_earned"], 10, "only the improvement counts")
        # A made-up score is ignored, and the answer count must match.
        self.assertEqual(self.c.post("/api/exercises/cpp/attempts/", {"score": 4, "total": 4}, format="json").status_code, 400)
        self.assertEqual(self.c.post("/api/exercises/cpp/attempts/", {"answers": key[:2]}, format="json").status_code, 400)
        r = self.c.post("/api/notes/d1/read/")
        self.assertEqual(r.data["xp_earned"], 10)
        self.assertEqual(self.c.post("/api/notes/d1/read/").data["xp_earned"], 0, "XP for a note only once")
        r = self.c.post("/api/videos/v1/progress/", {"percent": 100}, format="json")
        self.assertEqual(r.data["percent"], 100)
        from content.models import Reel

        Reel.objects.filter(slug="r2").update(quiz_question="")
        self.assertEqual(self.c.post("/api/reels/r2/quiz/", {"answer": 0}, format="json").status_code, 400, "no quiz, no XP")
        r = self.c.post("/api/reels/r1/quiz/", {"answer": 0}, format="json")
        self.assertEqual((r.data["correct"], r.data["xp_earned"]), (True, 5))
        self.assertEqual(self.c.post("/api/reels/r1/quiz/", {"answer": 0}, format="json").data["xp_earned"], 0)
        first = SectionActivity.objects.filter(module__courses__slug="cpp").order_by("module__module_courses__order", "order").first()
        self.assertEqual(self.c.post(f"/api/lessons/{first.id}/done/").status_code, 200)
        course = next(c for c in self.c.get("/api/bootstrap/").data["courses"] if c["id"] == "cpp")
        self.assertGreater(course["done"], 0)

    # ---------- CMS ----------

    def cms_login(self):
        r = self.c.post("/api/cms/auth/login/", {"email": "admin@curiomate.app", "password": "admin-pass-123"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")

    def test_cms_requires_staff(self):
        self.assertEqual(self.c.get("/api/cms/stats/").status_code, 401)
        self.login()
        self.assertEqual(self.c.get("/api/cms/stats/").status_code, 403)
        bad = APIClient().post("/api/cms/auth/login/", {"email": "admin@curiomate.app", "password": "nope"}, format="json")
        self.assertEqual(bad.status_code, 400)

    def test_cms_course_editing_keeps_lesson_progress(self):
        self.cms_login()
        r = self.c.post("/api/cms/courses/", {
            "slug": "py", "title": "Python Basics", "tag": "Python", "level": "Beginner",
            "modules": [{"title": "Start", "items": [{"activity": Activity.objects.get(slug="v2").id}]}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        course_id = r.data["id"]
        lesson = SectionActivity.objects.get(module__courses__id=course_id)
        learner = User.objects.create_user("9000099999")
        LessonDone.objects.create(user=learner, lesson=lesson)
        modules = r.data["modules"]
        modules[0]["items"].append({"activity": Activity.objects.get(slug="sql").id})
        r = self.c.patch(f"/api/cms/courses/{course_id}/", {"modules": modules}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(LessonDone.objects.filter(lesson_id=lesson.id).exists(), "editing must keep progress")
        self.assertEqual([x["slug"] for x in r.data["modules"][0]["items"]], ["v2", "sql"])
        self.assertEqual(r.data["stats"]["learners"], 1)

    def test_cms_reels_activities_comments_stats(self):
        self.login("9123456780")
        self.c.post("/api/reels/r2/like/", {"liked": True}, format="json")
        self.c.post("/api/reels/r2/comments/", {"text": "spam spam"}, format="json")
        self.c.post("/api/saved/", {"key": "r:r2"}, format="json")
        self.cms_login()
        reels = self.c.get("/api/cms/reels/?sort=likes").data
        self.assertEqual(reels[0]["slug"], "r2")
        self.assertEqual(reels[0]["stats"]["likes"], 1)
        self.assertEqual(reels[0]["stats"]["comments"], 1)
        self.assertEqual(reels[0]["stats"]["saves"], 1)
        r = self.c.post("/api/cms/reels/", {"slug": "r9", "course": "cpp", "topic": "DSA", "title": "Stacks", "duration": "0:40",
                                           "quiz_question": "LIFO?", "quiz_options": ["Stack"], "quiz_answer": 0}, format="json")
        self.assertEqual(r.status_code, 400, "quiz needs 2+ options")
        r = self.c.post("/api/cms/activities/", {"slug": "st", "title": "Stacks", "type": "quiz", "xp": 20,
                                               "questions": [{"kind": "tf", "prompt": "Stacks are LIFO", "answer": 0}]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["questions"][0]["options"], ["True", "False"])
        comment = self.c.get("/api/cms/comments/").data["results"][0]
        self.assertEqual(self.c.patch(f"/api/cms/comments/{comment['id']}/", {"is_hidden": True}, format="json").status_code, 200)
        stats = self.c.get("/api/cms/stats/?days=7").data
        self.assertEqual(len(stats["series"]["likes"]), 7)
        self.assertEqual(stats["totals"]["likes"], 1)
        self.assertEqual(stats["totals"]["comments"], 0, "hidden comments are not counted")
        self.assertEqual(stats["top_reels"][0]["slug"], "r2")

    def test_unpublished_content_is_hidden_from_app(self):
        Reel.objects.filter(slug="r1").update(is_published=False)
        Course.objects.filter(slug="ai").update(is_published=False)
        data = self.c.get("/api/bootstrap/").data
        self.assertNotIn("r1", [r["id"] for r in data["reels"]])
        self.assertNotIn("ai", [c["id"] for c in data["courses"]])
        self.assertEqual(self.c.get("/api/reels/r1/").status_code, 404)
