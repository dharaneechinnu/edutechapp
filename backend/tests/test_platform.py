import os
"""Security (login, demo accounts, SMS providers, tokens), feature flags and course languages."""

from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from content.models import Course
from flags.models import FeatureFlag
from security.models import AuthEvent, DemoAccount, OtpCode, SmsSettings

ADMIN_PW = "Admin-pass-12345"


class Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.admin = User.objects.get(email="admin@curiomate.app")
        cls.admin.set_password(ADMIN_PW)
        cls.admin.save()

    def setUp(self):
        cache.clear()
        self.c = APIClient()

    def ask(self, phone):
        return self.c.post("/api/auth/otp/request/", {"phone": phone}, format="json")

    def verify(self, phone, code):
        return self.c.post("/api/auth/otp/verify/", {"phone": phone, "code": code}, format="json")

    def staff(self):
        r = self.c.post("/api/cms/auth/login/", {"email": "admin@curiomate.app", "password": ADMIN_PW}, format="json")
        self.c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")


@override_settings(OTP_DEMO=True, OTP_LENGTH=4)
class LoginTests(Base):
    def test_demo_fixed_code_needs_no_sms(self):
        r = self.ask("9000000001")
        self.assertEqual(r.status_code, 200)
        self.assertNotIn("debug_code", r.data, "demo accounts never go through an SMS provider")
        self.assertEqual(OtpCode.objects.get(phone="9000000001").provider, "demo")
        self.assertEqual(self.verify("9000000001", "9999").status_code, 400)
        r = self.verify("9000000001", "1234")
        self.assertEqual(r.status_code, 200, r.data)
        user = User.objects.get(phone="9000000001")
        self.assertTrue(user.is_demo)
        self.assertEqual((user.name, user.email), ("Demo Learner", "demo@curiomate.app"))
        self.assertTrue(AuthEvent.objects.filter(kind="demo_login").exists())

    def test_demo_email_already_taken_does_not_crash(self):
        User.objects.create_user("9876588888", email="demo@curiomate.app")
        self.ask("9000000001")
        r = self.verify("9000000001", "1234")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIsNone(User.objects.get(phone="9000000001").email)

    def test_seed_refuses_production(self):
        import os
        from django.core.management.base import CommandError

        os.environ["DJANGO_ENV"] = "production"
        try:
            with self.assertRaises(CommandError):
                call_command("seed_demo", verbosity=0)
        finally:
            del os.environ["DJANGO_ENV"]

    def test_demo_any_code_still_checks_format(self):
        self.ask("9000000002")
        self.assertEqual(self.verify("9000000002", "12").status_code, 400)
        self.assertEqual(self.verify("9000000002", "8086").status_code, 200)

    def test_demo_numbers_follow_real_phone_rules(self):
        d = DemoAccount(phone="1234567890", name="Bad", otp_mode="any")
        with self.assertRaises(Exception):
            d.full_clean()

    def test_demo_account_cannot_take_a_real_learners_number(self):
        User.objects.create_user("9876599999", name="Real")
        d = DemoAccount(phone="9876599999", name="Sneaky", otp_mode="any")
        with self.assertRaisesMessage(Exception, "belongs to a real learner"):
            d.full_clean()

    def test_lockout_after_repeated_wrong_codes(self):
        for _ in range(2):
            code = self.ask("9876500000").data["debug_code"]
            wrong = "0000" if code != "0000" else "1111"
            for _ in range(5):
                r = self.verify("9876500000", wrong)
            OtpCode.objects.update(created=timezone.now() - timedelta(seconds=40))
        self.assertEqual(r.status_code, 429)
        self.assertEqual(self.ask("9876500000").status_code, 429, "locked phones can't ask for codes")
        self.assertTrue(AuthEvent.objects.filter(kind="locked").exists())

    def test_logout_and_refresh_rotation(self):
        code = self.ask("9876511111").data["debug_code"]
        tokens = self.verify("9876511111", code).data
        r = self.c.post("/api/auth/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 200)
        again = self.c.post("/api/auth/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(again.status_code, 401, "a used refresh token is blocked")
        self.c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        self.assertEqual(self.c.post("/api/auth/logout/", {"refresh": r.data["refresh"]}, format="json").status_code, 204)
        self.assertEqual(self.c.post("/api/auth/refresh/", {"refresh": r.data["refresh"]}, format="json").status_code, 401)

    def test_turning_off_an_account_signs_it_out(self):
        code = self.ask("9876522222").data["debug_code"]
        tokens = self.verify("9876522222", code).data
        learner = User.objects.get(phone="9876522222")
        self.staff()
        self.assertEqual(self.c.patch(f"/api/cms/learners/{learner.id}/", {"is_active": False}, format="json").status_code, 200)
        r = APIClient().post("/api/auth/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 401)

    def test_staff_lockout(self):
        for _ in range(10):
            r = self.c.post("/api/cms/auth/login/", {"email": "admin@curiomate.app", "password": "nope-nope"}, format="json")
        self.assertEqual(r.status_code, 429)
        r = self.c.post("/api/cms/auth/login/", {"email": "admin@curiomate.app", "password": ADMIN_PW}, format="json")
        self.assertEqual(r.status_code, 429, "even the right password waits out the lock")


@override_settings(OTP_DEMO=False, OTP_LENGTH=6, MSG91_AUTH_KEY="k", MSG91_TEMPLATE_ID="t", MESSAGECENTRAL_CUSTOMER_ID="C-1", MESSAGECENTRAL_PASSWORD="pw")
class ProviderTests(Base):
    def switch(self, provider):
        self.staff()
        r = self.c.put("/api/cms/sms/", {"provider": provider}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.c.credentials()

    def test_msg91_delivers_our_code(self):
        self.switch("msg91")
        with mock.patch("security.sms._http", return_value={"type": "success", "request_id": "abc"}) as http:
            r = self.ask("9876533333")
        self.assertEqual(r.status_code, 200)
        self.assertNotIn("debug_code", r.data)
        method, url, headers = http.call_args.args[:3]
        self.assertEqual((method, headers["authkey"]), ("POST", "k"))
        self.assertIn("mobile=919876533333", url)
        sent = url.split("otp=")[1].split("&")[0]
        self.assertEqual(len(sent), 6)
        self.assertEqual(self.verify("9876533333", sent).status_code, 200)

    def test_msg91_failure_is_reported_not_leaked(self):
        self.switch("msg91")
        with mock.patch("security.sms._http", return_value={"type": "error", "message": "bad template"}):
            r = self.ask("9876544444")
        self.assertEqual(r.status_code, 502)
        self.assertNotIn("template", r.data["detail"])
        self.assertTrue(AuthEvent.objects.filter(kind="otp_send_failed", detail__contains="bad template").exists())

    def test_message_central_checks_its_own_code(self):
        self.switch("messagecentral")
        replies = [{"token": "tok"}, {"responseCode": 200, "data": {"verificationId": "v-1"}}]
        with mock.patch("security.sms._http", side_effect=replies):
            self.assertEqual(self.ask("9876555555").status_code, 200)
        otp = OtpCode.objects.get(phone="9876555555")
        self.assertEqual((otp.provider, otp.provider_ref, otp.code_hash), ("messagecentral", "v-1", ""))
        ok = {"responseCode": 200, "data": {"verificationStatus": "VERIFICATION_COMPLETED"}}
        with mock.patch("security.sms._http", return_value=ok) as http:
            self.assertEqual(self.verify("9876555555", "482913").status_code, 200)
        self.assertIn("verificationId=v-1", http.call_args.args[1])

    @override_settings(SMS_ALLOW_CONSOLE=False)
    def test_console_is_refused_where_not_allowed(self):
        self.staff()
        r = self.c.put("/api/cms/sms/", {"provider": "console"}, format="json")
        self.assertEqual(r.status_code, 400)

    @override_settings(MSG91_AUTH_KEY="")
    def test_cannot_switch_to_a_provider_without_keys(self):
        self.staff()
        r = self.c.put("/api/cms/sms/", {"provider": "msg91"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("keys are missing", r.data["detail"])
        self.assertNotEqual(SmsSettings.current().provider, "msg91")


class FlagTests(Base):
    def test_rules(self):
        f = FeatureFlag(key="x", name="X", enabled=True, rollout=100)
        learner = User(id=5, phone="9876566666")
        staff = User(id=6, phone="9876577777", is_staff=True)
        self.assertTrue(f.is_on_for(learner))
        f.audience = "staff"
        self.assertFalse(f.is_on_for(learner))
        self.assertTrue(f.is_on_for(staff))
        f.audience, f.testers = "everyone", ["9876566666"]
        f.rollout = 0
        self.assertTrue(f.is_on_for(learner), "testers always get it")
        f.testers, f.rollout = [], 100
        f.platforms = ["android"]
        self.assertFalse(f.is_on_for(learner, platform="ios"))
        f.platforms, f.min_app_version = [], "1.2.0"
        self.assertFalse(f.is_on_for(learner, app_version="1.1.9"))
        self.assertTrue(f.is_on_for(learner, app_version="1.10.0"))
        f.enabled = False
        self.assertFalse(f.is_on_for(staff))

    def test_rollout_is_stable_and_close_to_target(self):
        f = FeatureFlag(key="half", name="Half", enabled=True, rollout=50)
        on = sum(f.is_on_for(User(id=i, phone="9876500000")) for i in range(1, 1001))
        self.assertTrue(420 < on < 580, on)
        u = User(id=42, phone="9876500000")
        self.assertEqual({f.is_on_for(u) for _ in range(5)}, {f.is_on_for(u)})

    def test_api_and_cms(self):
        flags = self.c.get("/api/flags/?platform=web").data["flags"]
        self.assertTrue(flags["reel_comments"])
        self.assertFalse(flags["offline_downloads"], "downloads are phone-only")
        self.assertIn("flags", self.c.get("/api/bootstrap/").data)
        self.staff()
        r = self.c.post("/api/cms/flags/", {"key": "Bad Key", "name": "x"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.c.post("/api/cms/flags/", {"key": "dark_reels", "name": "Dark reels", "enabled": True, "rollout": 30, "testers": ["+91 98765 43210"]}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["testers"], ["9876543210"])


class EnglishOnlyTests(Base):
    def test_app_ships_english_only(self):
        self.assertEqual([x["code"] for x in self.c.get("/api/languages/").data], ["en"])
        data = self.c.get("/api/bootstrap/?lang=ta").data
        self.assertEqual(data["lang"], "en", "an unknown language falls back to English")
        r1 = next(r for r in data["reels"] if r["id"] == "r1")
        self.assertEqual(r1["title"], "Recursion in 45 seconds")
        self.assertTrue(r1["url"].startswith("http") and r1["url"].endswith("/media/reels/r1-en.mp4"), r1["url"])
        self.assertNotRegex(str(data["courses"]) + str(data["reels"]), "[஀-௿]", "no Tamil anywhere")


class LessonVideoTests(Base):
    def test_lesson_videos_have_files_and_real_lengths(self):
        videos = {v["id"]: v for v in self.c.get("/api/bootstrap/").data["videos"]}
        self.assertTrue(videos["v1"]["url"].endswith("/media/videos/v1.mp4"), videos["v1"]["url"])
        self.assertEqual(videos["v1"]["duration"], "1:45")
        self.assertEqual(videos["v3"]["title"], "SQL GROUP BY, step by step")
        cpp = next(c for c in self.c.get("/api/bootstrap/").data["courses"] if c["id"] == "cpp")
        pointers = next(l for m in cpp["modules"] for l in m["lessons"] if l["video"] == "v1")
        self.assertEqual(pointers["meta"], "2 min", "the lesson shows the video's real length")


class LanguageTests(Base):
    """English only ships today, but the translation support stays; these tests add Tamil themselves."""

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        from i18n.models import Language

        cls.ta, _ = Language.objects.get_or_create(code="ta", defaults={"name": "Tamil", "native_name": "தமிழ்", "order": 1})

    def course(self, data):
        return next(c for c in data["courses"] if c["id"] == "cpp")

    def test_tamil_with_english_fallback(self):
        from content.models import ActivityTranslation, CourseTranslation, SectionActivity

        cpp_course = Course.objects.get(slug="cpp")
        CourseTranslation.objects.create(course=cpp_course, language=self.ta, title="C++ & DSA அடிப்படைகள்")
        first, second = SectionActivity.objects.filter(module__courses=cpp_course).select_related("activity").order_by("module__module_courses__order", "order")[:2]
        ActivityTranslation.objects.create(activity=first.activity, language=self.ta, title="மாறிகள் & வகைகள்")
        data = self.c.get("/api/bootstrap/?lang=ta").data
        cpp = self.course(data)
        self.assertEqual(data["lang"], "ta")
        self.assertEqual(cpp["title"], "C++ & DSA அடிப்படைகள்")
        lessons = [l for m in cpp["modules"] for l in m["lessons"]]
        self.assertEqual(lessons[0]["title"], "மாறிகள் & வகைகள்")
        self.assertEqual(lessons[1]["title"], second.activity.title, "an untranslated activity falls back to English")
        self.assertEqual(cpp["tag"], "C++", "empty Tamil field falls back to English")
        self.assertEqual(self.course(self.c.get("/api/bootstrap/?lang=fr").data)["title"], "C++ & DSA Foundations")
        self.assertEqual(self.course(self.c.get("/api/bootstrap/", HTTP_ACCEPT_LANGUAGE="ta-IN,ta;q=0.9").data)["lang"], "ta")
        self.assertEqual([lang["code"] for lang in data["languages"]], ["en", "ta"])

    def test_reel_translation_falls_back_to_english_video(self):
        from content.models import Reel, ReelTranslation

        ReelTranslation.objects.create(
            reel=Reel.objects.get(slug="r1"), language=self.ta, title="45 விநாடிகளில் ரிகர்ஷன்",
            quiz_options=["ஒரு base case", "பெரிய உள்ளீடு", "வேகமான கணினி"],
        )
        ta = next(r for r in self.c.get("/api/bootstrap/?lang=ta").data["reels"] if r["id"] == "r1")
        self.assertEqual(ta["title"], "45 விநாடிகளில் ரிகர்ஷன்")
        self.assertTrue(ta["url"].endswith("/media/reels/r1-en.mp4"), "no Tamil video, so the English one plays")
        self.assertEqual(ta["quiz"]["options"][0], "ஒரு base case")
        self.assertEqual(ta["quiz"]["q"], "What stops a recursive function from running forever?")

    def test_english_is_required_in_the_cms(self):
        self.staff()
        r = self.c.post("/api/cms/courses/", {"slug": "t1", "title": "", "tag": "X", "translations": {"ta": {"title": "தமிழ் மட்டும்"}}}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("English is required.", str(r.data["title"]))
        r = self.c.post("/api/cms/courses/", {"slug": "t1", "title": "T", "tag": "X", "modules": [{"title": "", "translations": {"ta": {"title": "பகுதி"}}}]}, format="json")
        self.assertEqual(r.status_code, 400, "a section needs English too")
        r = self.c.post("/api/cms/activities/", {"title": "", "type": "video", "translations": {"ta": {"title": "காணொளி"}}}, format="json")
        self.assertEqual(r.status_code, 400, "an activity needs English too")
        self.assertIn("English is required.", str(r.data["title"]))
        r = self.c.post("/api/cms/courses/", {"slug": "t1", "title": "T", "tag": "X", "translations": {"xx": {"title": "?"}}}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_cms_saves_tamil_and_reports_coverage(self):
        from content.models import ActivityTranslation

        self.staff()
        hello = self.c.post("/api/cms/activities/", {"title": "Hello", "type": "video", "translations": {"ta": {"title": "வணக்கம்"}}}, format="json").data
        loops = self.c.post("/api/cms/activities/", {"title": "Loops", "type": "video"}, format="json").data
        r = self.c.post("/api/cms/courses/", {
            "slug": "py1", "title": "Python Basics", "tag": "Python",
            "translations": {"ta": {"title": "பைத்தான் அடிப்படைகள்"}},
            "modules": [{"title": "Start", "translations": {"ta": {"title": "தொடக்கம்"}}, "items": [{"activity": hello["id"]}, {"activity": loops["id"]}]}],
        }, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["languages"]["ta"], {"done": 3, "total": 4})
        self.assertEqual(r.data["translations"]["ta"]["title"], "பைத்தான் அடிப்படைகள்")
        self.c.patch(f"/api/cms/activities/{hello['id']}/", {"translations": {"ta": {"title": ""}}}, format="json")
        self.assertFalse(ActivityTranslation.objects.filter(activity_id=hello["id"]).exists(), "clearing Tamil removes it")
        Course.objects.filter(slug="py1").update(is_published=True)

    def test_new_language_needs_no_code(self):
        self.staff()
        r = self.c.post("/api/cms/languages/", {"code": "hi", "name": "Hindi", "native_name": "हिन्दी"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIn("hi", [x["code"] for x in APIClient().get("/api/languages/").data])
        self.assertEqual(self.course(APIClient().get("/api/bootstrap/?lang=hi").data)["title"], "C++ & DSA Foundations")
        en = self.c.get("/api/cms/languages/").data[0]
        self.assertEqual(self.c.patch(f"/api/cms/languages/{en['id']}/", {"is_active": False}, format="json").status_code, 400)


class NotesFlagTests(Base):
    """The standalone Notes list is behind the `notes` flag, which starts switched off."""

    def test_notes_flag_exists_and_is_off_for_everyone(self):
        flag = FeatureFlag.objects.get(key="notes")
        self.assertFalse(flag.enabled)
        self.assertFalse(self.c.get("/api/flags/?platform=web").data["flags"]["notes"])
        self.assertFalse(self.c.get("/api/flags/?platform=android").data["flags"]["notes"])

    def test_switching_it_on_reaches_the_app(self):
        FeatureFlag.objects.filter(key="notes").update(enabled=True)
        self.assertTrue(self.c.get("/api/flags/?platform=web").data["flags"]["notes"])

    def test_the_migration_keeps_a_flag_staff_already_made(self):
        import importlib

        FeatureFlag.objects.filter(key="notes").update(enabled=True, name="My notes")
        from django.apps import apps

        importlib.import_module("flags.migrations.0002_notes_flag").add(apps, None)
        kept = FeatureFlag.objects.get(key="notes")
        self.assertTrue(kept.enabled)
        self.assertEqual(kept.name, "My notes")
