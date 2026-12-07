from django.conf import settings
from django.test import TestCase

from accounts.models import User

LOGIN = f"/{settings.ADMIN_URL}login/"


class AdminUsernameLoginTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.boss = User.objects.create_superuser(phone="9000000001", password="1234", email="boss@example.com", name="dharanee")
        User.objects.create_user(phone="9000000002", password="1234", name="learner")

    def login(self, username, password="1234"):
        return self.client.post(LOGIN, {"username": username, "password": password, "next": f"/{settings.ADMIN_URL}"})

    def test_form_asks_for_a_username(self):
        self.assertContains(self.client.get(LOGIN), "Username")

    def test_username_and_password_sign_in(self):
        r = self.login("dharanee")
        self.assertEqual(r.status_code, 302)
        self.assertEqual(int(self.client.session["_auth_user_id"]), self.boss.pk)

    def test_username_ignores_letter_case(self):
        self.assertEqual(self.login("Dharanee").status_code, 302)

    def test_phone_still_works(self):
        self.assertEqual(self.login("9000000001").status_code, 302)

    def test_wrong_password_is_refused(self):
        r = self.login("dharanee", "wrong")
        self.assertContains(r, "Wrong username or password.")

    def test_learners_cannot_sign_in_by_name(self):
        r = self.login("learner")
        self.assertNotIn("_auth_user_id", self.client.session)
        self.assertEqual(r.status_code, 200)

    def test_two_admins_with_one_name_sign_in_by_phone_only(self):
        User.objects.create_superuser(phone="9000000003", password="1234", email="b2@example.com", name="Dharanee")
        self.assertEqual(self.login("dharanee").status_code, 200)
        self.assertEqual(self.login("9000000003").status_code, 302)


class CmsUsernameLoginTests(TestCase):
    PW = "Strong-pass-123"

    @classmethod
    def setUpTestData(cls):
        cls.staff = User.objects.create_user(phone="9100000001", password=cls.PW, email="kavin@curiomate.app", name="Kavin (Content admin)", role="content_admin")
        User.objects.create_user(phone="9100000002", password=cls.PW, email="learner@curiomate.app", name="learner")

    def login(self, **body):
        return self.client.post("/api/cms/auth/login/", {"password": self.PW, **body}, content_type="application/json")

    def test_name_before_the_at_signs_in(self):
        r = self.login(username="kavin")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertIn("access", r.json())

    def test_full_name_signs_in_any_case(self):
        self.assertEqual(self.login(username="kavin (content ADMIN)").status_code, 200)

    def test_full_email_still_signs_in(self):
        self.assertEqual(self.login(username="kavin@curiomate.app").status_code, 200)
        self.assertEqual(self.login(email="kavin@curiomate.app").status_code, 200)

    def test_wrong_password(self):
        r = self.login(username="kavin", password="nope")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["detail"], "Wrong username or password.")

    def test_learners_are_refused(self):
        self.assertEqual(self.login(username="learner").status_code, 400)

    def test_shared_name_is_refused(self):
        User.objects.create_user(phone="9100000003", password=self.PW, email="kavin2@curiomate.app", name="kavin", role="content_viewer")
        self.assertEqual(self.login(username="kavin").status_code, 400)
        self.assertEqual(self.login(username="kavin2").status_code, 200)
