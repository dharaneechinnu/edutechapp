import os
"""CMS roles: Super admin > Admin > Content admin / Content viewer."""

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import ADMIN, CONTENT_ADMIN, CONTENT_VIEWER, SUPER_ADMIN

PW = "Team-pass-2026!"


def make(email, role, **kw):
    u = User(phone=f"staff{abs(hash(email)) % 10**10:010d}", email=email, name=email.split("@")[0], role=role, **kw)
    u.set_password(PW)
    u.save()
    return u


class RoleTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.boss = User.objects.get(email="admin@curiomate.app")
        cls.boss.set_password(PW)
        cls.boss.save()
        cls.admin = make("a@x.io", ADMIN)
        cls.editor = make("e@x.io", CONTENT_ADMIN)
        cls.viewer = make("v@x.io", CONTENT_VIEWER)

    def setUp(self):
        cache.clear()

    def as_(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        c.tokens = r.data
        return c

    def test_superuser_is_super_admin_and_role_drives_flags(self):
        self.assertEqual((self.boss.role, self.boss.is_superuser, self.boss.is_staff), (SUPER_ADMIN, True, True))
        self.assertEqual((self.viewer.is_staff, self.viewer.is_superuser), (True, False))
        learner = User.objects.create_user("9876500001")
        self.assertFalse(learner.is_staff)

    def test_me_lists_what_each_role_may_do(self):
        me = self.as_(self.viewer).get("/api/cms/me/").data
        self.assertEqual(me["role"], CONTENT_VIEWER)
        self.assertEqual(me["areas"]["content"], {"read": True, "write": False})
        self.assertFalse(me["areas"]["learners"]["read"])
        self.assertEqual(me["can_create"], [])
        self.assertEqual(self.as_(self.admin).get("/api/cms/me/").data["can_create"], [ADMIN, CONTENT_ADMIN, CONTENT_VIEWER])

    def test_content_viewer_is_read_only(self):
        c = self.as_(self.viewer)
        self.assertEqual(c.get("/api/cms/courses/").status_code, 200)
        self.assertEqual(c.get("/api/cms/stats/").status_code, 200)
        self.assertEqual(c.post("/api/cms/reels/", {"slug": "x", "title": "X"}, format="json").status_code, 403)
        self.assertEqual(c.patch("/api/cms/comments/1/", {"is_hidden": True}, format="json").status_code, 403)
        for path in ("/api/cms/learners/", "/api/cms/flags/", "/api/cms/sms/", "/api/cms/auth-events/", "/api/cms/staff/"):
            self.assertEqual(c.get(path).status_code, 403, path)

    def test_content_admin_edits_content_only(self):
        c = self.as_(self.editor)
        r = c.post("/api/cms/courses/", {"slug": "r1x", "title": "Rust", "tag": "Rust"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        for path in ("/api/cms/learners/", "/api/cms/flags/", "/api/cms/staff/"):
            self.assertEqual(c.get(path).status_code, 403, path)
        self.assertEqual(c.get("/api/cms/languages/").status_code, 200, "needed to translate courses")
        self.assertEqual(c.post("/api/cms/languages/", {"code": "hi", "name": "Hindi", "native_name": "हिन्दी"}, format="json").status_code, 403)

    def test_admin_runs_the_cms_and_builds_the_team(self):
        c = self.as_(self.admin)
        for path in ("/api/cms/learners/", "/api/cms/flags/", "/api/cms/sms/", "/api/cms/auth-events/", "/api/cms/staff/"):
            self.assertEqual(c.get(path).status_code, 200, path)
        for i, role in enumerate([ADMIN, CONTENT_ADMIN, CONTENT_VIEWER]):
            r = c.post("/api/cms/staff/", {"name": f"N{i}", "email": f"n{i}@x.io", "role": role, "password": PW}, format="json")
            self.assertEqual(r.status_code, 201, r.data)
            self.assertTrue(r.data["must_change_password"])
        r = c.post("/api/cms/staff/", {"name": "S", "email": "s@x.io", "role": SUPER_ADMIN, "password": PW}, format="json")
        self.assertEqual(r.status_code, 403, "Super admins come only from Django admin")
        self.assertEqual(c.patch(f"/api/cms/staff/{self.boss.id}/", {"is_active": False}, format="json").status_code, 403)
        self.assertEqual(c.patch(f"/api/cms/staff/{self.admin.id}/", {"role": CONTENT_VIEWER}, format="json").status_code, 403, "not yourself")
        r = c.patch(f"/api/cms/staff/{self.editor.id}/", {"role": CONTENT_VIEWER}, format="json")
        self.assertEqual(r.data["role"], CONTENT_VIEWER)
        listing = {x["email"]: x for x in c.get("/api/cms/staff/").data}
        self.assertFalse(listing["admin@curiomate.app"]["can_manage"])
        self.assertTrue(listing["v@x.io"]["can_manage"])

    def test_lower_roles_cannot_manage_staff(self):
        for user in (self.editor, self.viewer):
            r = self.as_(user).post("/api/cms/staff/", {"name": "N", "email": "z@x.io", "role": CONTENT_VIEWER, "password": PW}, format="json")
            self.assertEqual(r.status_code, 403)

    def test_super_admin_creates_admins(self):
        r = self.as_(self.boss).post("/api/cms/staff/", {"name": "Ravi", "email": "ravi@x.io", "role": ADMIN, "password": PW}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(User.objects.get(email="ravi@x.io").created_by, self.boss)

    def test_new_member_must_change_password_first(self):
        self.as_(self.admin).post("/api/cms/staff/", {"name": "New", "email": "new@x.io", "role": CONTENT_ADMIN, "password": PW}, format="json")
        c = self.as_(User.objects.get(email="new@x.io"))
        self.assertTrue(c.tokens["must_change_password"])
        self.assertEqual(c.get("/api/cms/me/").status_code, 200)
        r = c.get("/api/cms/courses/")
        self.assertEqual((r.status_code, str(r.data["detail"])), (403, "Set a new password first."))
        self.assertEqual(c.post("/api/cms/me/password/", {"current": "nope", "new": "Another-pass-2026"}, format="json").status_code, 400)
        self.assertEqual(c.post("/api/cms/me/password/", {"current": PW, "new": "12345678901"}, format="json").status_code, 400, "all digits refused")
        r = c.post("/api/cms/me/password/", {"current": PW, "new": "Another-pass-2026"}, format="json")
        self.assertEqual(r.status_code, 200)
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        self.assertEqual(c.get("/api/cms/courses/").status_code, 200)

    def test_turning_off_a_member_signs_them_out(self):
        victim = self.as_(self.viewer)
        self.as_(self.admin).patch(f"/api/cms/staff/{self.viewer.id}/", {"is_active": False}, format="json")
        r = APIClient().post("/api/auth/refresh/", {"refresh": victim.tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 401)
        self.viewer.refresh_from_db()
        self.viewer.is_active = True
        self.viewer.save()

    def test_django_admin_is_super_admin_only(self):
        c = APIClient()
        c.force_login(self.admin)
        self.assertEqual(c.get("/admin/").status_code, 302, "CMS admins don't get Django admin")
        c.force_login(self.boss)
        self.assertEqual(c.get("/admin/").status_code, 200)

    def test_learners_cannot_sign_in_to_the_cms(self):
        learner = User.objects.create_user("9876500002", email="learner@x.io")
        learner.set_password(PW)
        learner.save()
        r = APIClient().post("/api/cms/auth/login/", {"email": "learner@x.io", "password": PW}, format="json")
        self.assertEqual(r.status_code, 400)
