import os
"""Per-person access: each area is No access, View or Admin on top of the role's defaults."""

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import ADMIN, CONTENT_ADMIN, CONTENT_VIEWER, access_of, can

from .test_roles import PW, make


class AccessTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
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
        return c

    def test_role_defaults_unchanged(self):
        self.assertEqual(access_of(CONTENT_VIEWER), {"dashboard": "view", "content": "view", "comments": "view", "learners": "none", "settings": "none", "team": "none"})
        self.assertEqual(access_of(CONTENT_ADMIN)["content"], "admin")
        self.assertTrue(all(v != "none" for v in access_of(ADMIN).values()))

    def test_admin_gives_viewer_learner_view_and_comment_admin(self):
        a = self.as_(self.admin)
        r = a.patch(f"/api/cms/staff/{self.viewer.id}/", {"access": {"learners": "view", "comments": "admin"}}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["access"]["learners"], "view")
        self.assertTrue(r.data["custom_access"])
        self.viewer.refresh_from_db()
        self.assertEqual(self.viewer.access, {"learners": "view", "comments": "admin"})  # only the changes are stored
        v = self.as_(self.viewer)
        self.assertEqual(v.get("/api/cms/learners/").status_code, 200)
        self.assertEqual(v.get("/api/cms/flags/").status_code, 403)
        me = v.get("/api/cms/me/").data
        self.assertEqual(me["areas"]["learners"], {"read": True, "write": False})
        self.assertEqual(me["areas"]["comments"], {"read": True, "write": True})

    def test_take_away_access(self):
        self.editor.access = {"content": "none"}
        self.editor.save()
        self.assertFalse(can(self.editor, "content"))
        self.assertEqual(self.as_(self.editor).get("/api/cms/courses/").status_code, 403)

    def test_view_only_content_cannot_write(self):
        self.editor.access = {"content": "view"}
        self.editor.save()
        e = self.as_(self.editor)
        self.assertEqual(e.get("/api/cms/courses/").status_code, 200)
        self.assertEqual(e.post("/api/cms/courses/", {"title": "x"}, format="json").status_code, 403)

    def test_team_view_lists_but_cannot_manage(self):
        self.viewer.access = {"team": "view"}
        self.viewer.save()
        v = self.as_(self.viewer)
        r = v.get("/api/cms/staff/")
        self.assertEqual(r.status_code, 200)
        self.assertFalse(any(m["can_manage"] for m in r.data))
        self.assertEqual(v.patch(f"/api/cms/staff/{self.editor.id}/", {"name": "x"}, format="json").status_code, 403)

    def test_limits_are_enforced(self):
        a = self.as_(self.admin)
        r = a.patch(f"/api/cms/staff/{self.viewer.id}/", {"access": {"team": "admin", "dashboard": "admin"}}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.data["access"]["team"], r.data["access"]["dashboard"]), ("view", "view"))
        self.assertEqual(a.patch(f"/api/cms/staff/{self.viewer.id}/", {"access": {"nope": "view"}}, format="json").status_code, 400)
        self.assertEqual(a.patch(f"/api/cms/staff/{self.viewer.id}/", {"access": {"content": "owner"}}, format="json").status_code, 400)

    def test_admin_roles_ignore_custom_access(self):
        a = self.as_(self.admin)
        other = make("a2@x.io", ADMIN)
        r = a.patch(f"/api/cms/staff/{other.id}/", {"access": {"learners": "none"}}, format="json")
        self.assertEqual(r.data["access"]["learners"], "admin")
        other.refresh_from_db()
        self.assertEqual(other.access, {})

    def test_role_change_resets_to_new_defaults(self):
        self.viewer.access = {"learners": "view"}
        self.viewer.save()
        r = self.as_(self.admin).patch(f"/api/cms/staff/{self.viewer.id}/", {"role": CONTENT_ADMIN}, format="json")
        self.assertEqual(r.data["access"]["learners"], "none")
        self.assertFalse(r.data["custom_access"])

    def test_create_with_access_and_options(self):
        a = self.as_(self.admin)
        r = a.post("/api/cms/staff/", {"name": "Lee", "email": "lee@x.io", "role": CONTENT_VIEWER, "password": "Fresh-pass-2026!", "access": {"learners": "view"}}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(User.objects.get(email="lee@x.io").access, {"learners": "view"})
        o = a.get("/api/cms/staff/access-options/").data
        self.assertEqual([x["key"] for x in o["areas"]][:2], ["dashboard", "content"])
        self.assertEqual(o["defaults"][CONTENT_VIEWER]["content"], "view")

    def test_access_change_is_audited(self):
        from security.models import AuthEvent as AuditEvent

        self.as_(self.admin).patch(f"/api/cms/staff/{self.viewer.id}/", {"access": {"learners": "view"}}, format="json")
        e = AuditEvent.objects.filter(kind="staff_changed").latest("id")
        self.assertIn("learners none → view", e.detail)
