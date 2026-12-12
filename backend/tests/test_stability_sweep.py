"""Stability sweep: every API route, as every kind of user, with real ids, missing ids and hostile input.

A route may answer 200, 400, 401, 403, 404, 405, 429 or 503. It may never crash: any unhandled error
(a 500) fails the sweep with the route, the user and the line that raised. Each request runs inside a
savepoint that is rolled back, so one call never changes what the next one sees.

Why this exists: crashes on bad input (an empty body, an id that isn't there, text where a number was
expected) are the most common cause of "The server hit an error (500)" for learners and staff, and
they are invisible until someone sends exactly that input. The sweep sends it first.
"""

import os
import re
import shutil
import tempfile
import traceback
from collections import Counter, defaultdict
from datetime import date, timedelta
from unittest import mock

from django.core.management import call_command
from django.db import transaction
from django.test import TestCase, override_settings
from django.urls import get_resolver
from django.urls.resolvers import URLPattern, URLResolver
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import ADMIN, CONTENT_ADMIN, CONTENT_VIEWER, SUPER_ADMIN
from bundles import builder
from certificates.models import Certificate, CourseCertificate
from cohorts.models import Cohort, CohortMember, CohortPost, CohortSession
from content.models import Course, ExerciseSet, Lesson, Module, Note, Notification, Reel, Video
from engagement.models import Comment
from flags.models import FeatureFlag
from messaging.models import Message
from mentor.models import Conversation
from tests.test_roles import PW, make

MEDIA = tempfile.mkdtemp(prefix="sweep-")
PARAM = re.compile(r"\(\?P<(\w+)>[^)]*\)|<(?:(\w+):)?(\w+)>")
SKIP_SUFFIX = re.compile(r"\\\.\(\?P<format>")  # the ".json" twin of each router path

# What a "bad" request looks like. Every route must answer these with a 4xx, never a 500.
BODIES = [
    {},
    {"title": 123, "slug": [], "text": {"a": 1}, "answers": "x", "answer": "x", "score": "high", "total": -1, "options": "nope", "percent": "x", "liked": {}, "key": 5, "code": None, "phone": 7, "name": [], "modules": "x", "questions": 5},
    [],
    {"x": None},
]
QUERIES = ["", "?page=abc&page_size=-5", "?sort=%00&q=%27&days=abc&lang=zz&limit=99999999&ordering=bogus&status=zzz&tab=x", "?page=9999&view=nope"]


def walk(patterns, prefix=""):
    for p in patterns:
        if isinstance(p, URLResolver):
            yield from walk(p.url_patterns, prefix + str(p.pattern))
        elif isinstance(p, URLPattern):
            yield prefix + str(p.pattern), p.callback


def methods_of(cb) -> list[str]:
    actions = getattr(cb, "actions", None)
    if actions:
        return sorted(m.upper() for m in actions if m not in ("head", "options"))
    cls = getattr(cb, "view_class", None) or getattr(cb, "cls", None)
    if cls is None:
        return ["GET"]
    return sorted(m.upper() for m in cls.http_method_names if m not in ("options", "head") and hasattr(cls, m))


def routes():
    """(route, methods) for every distinct API path, without the .json twins."""
    seen = set()
    for route, cb in walk(get_resolver().url_patterns):
        if not route.startswith("api/") or SKIP_SUFFIX.search(route) or route in seen:
            continue
        seen.add(route)
        yield route, methods_of(cb)


@override_settings(MEDIA_ROOT=MEDIA, OTP_DEMO=True)
class StabilitySweep(TestCase):
    @classmethod
    def setUpTestData(cls):
        with open(os.devnull, "w") as quiet:
            call_command("seed_demo", stdout=quiet, stderr=quiet)
        cls.learner = User.objects.create_user(phone="9300000001", name="Sweep learner")
        cls.course = Course.objects.first()
        cls.lesson = Lesson.objects.first()
        cls.reel = Reel.objects.first()
        cls.video = Video.objects.first()
        cls.note = Note.objects.first()
        cls.note_row = Notification.objects.first()
        cls.exercise = ExerciseSet.objects.exclude(type="web").first()
        # Things the demo data doesn't have: a cohort with a member, session and post, a comment, a certificate, a chat, a bundle.
        cls.cohort = Cohort.objects.create(name="Sweep batch", course=cls.course, starts_on=date.today(), ends_on=date.today() + timedelta(days=30))
        CohortMember.objects.create(cohort=cls.cohort, user=cls.learner)
        cls.session = CohortSession.objects.create(cohort=cls.cohort, title="Intro", starts_at=timezone.now() + timedelta(days=1))
        cls.post = CohortPost.objects.create(cohort=cls.cohort, text="Welcome")
        cls.comment = Comment.objects.create(user=cls.learner, reel=cls.reel, text="Nice one")
        rule = CourseCertificate.objects.filter(course=cls.course).first() or CourseCertificate.objects.first()
        cls.rule = rule
        cls.cert = Certificate.objects.create(user=cls.learner, course=cls.course, status="pending") if rule else None
        cls.convo = Conversation.objects.create(user=cls.learner, title="Sweep")
        web = ExerciseSet.objects.filter(type="web").first() or ExerciseSet.objects.create(slug="sweep-web", title="Sweep web", type="web", is_published=True)
        cls.bundle = builder.publish(web, builder.Built(builder.from_code("<p>hi</p><script>Curiomate.complete()</script>", "", ""), "code", {}))
        cls.web = web
        cls.staff = {
            "viewer": make("sweep-viewer@x.io", CONTENT_VIEWER),
            "content_admin": make("sweep-content@x.io", CONTENT_ADMIN),
            "admin": make("sweep-admin@x.io", ADMIN),
            "super_admin": make("sweep-super@x.io", SUPER_ADMIN, is_superuser=True, is_staff=True),
        }

    def setUp(self):
        patch = mock.patch("rest_framework.throttling.SimpleRateThrottle.allow_request", return_value=True)
        patch.start()
        self.addCleanup(patch.stop)

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    # ---------- clients ----------

    def staff_client(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.json()['access']}")
        return c

    def learner_client(self):
        c = APIClient()
        c.force_authenticate(self.learner)
        c.fresh_user = lambda: c.force_authenticate(User.objects.get(pk=self.learner.pk))  # DELETE /api/me/ clears the object's id
        return c

    # ---------- ids to put in the routes ----------

    def sample(self, segment: str, name: str, converter: str | None) -> tuple[str, str]:
        """(a value that exists, one that doesn't) for the route parameter that follows `segment`."""
        slug_like = converter == "slug" or name == "slug"
        rows = {
            "courses": self.course, "sections": Module.objects.first(), "reels": self.reel, "videos": self.video, "notes": self.note, "exercises": self.exercise,
            "notifications": self.note_row, "comments": self.comment, "cohorts": self.cohort, "sessions": self.session,
            "posts": self.post, "members": self.learner, "learners": self.learner, "lessons": self.lesson, "conversations": self.convo,
            "flags": FeatureFlag.objects.first(), "messages": Message.objects.first(), "certificate-rules": self.rule,
            "certificates": self.cert, "certificate-designs": self.rule.design if self.rule else None,
            "bundle": self.web, "events": Message.objects.first(),
        }
        if name == "key":
            return self.bundle.key, "zzzzzzzz"
        if name == "path":
            return "index.html", "nope/missing.js"
        if name == "code":
            return (self.cert.code or "CM-0000-0000") if self.cert else "CM-0000-0000", "CM-NOPE-NOPE"
        row = rows.get(segment)
        if row is None:
            return "1", "999999"
        return (row.slug, "no-such-thing") if slug_like and hasattr(row, "slug") else (str(row.pk), "999999")

    def urls(self, route: str) -> list[str]:
        """A real path, one with ids that don't exist, and (with several parameters) one of each."""
        found = list(PARAM.finditer(route))
        if not found:
            return [route.replace("^", "").replace("$", "")]
        picks = []
        for m in found:
            name = m.group(1) or m.group(3)
            converter = m.group(2)
            before = route[: m.start()].replace("^", "").replace("$", "").rstrip("/")
            segment = before.rsplit("/", 1)[-1]
            picks.append(self.sample(segment, name, converter))
        out = []
        for combo in ("good", "bad", "mixed") if len(picks) > 1 else ("good", "bad"):
            parts, last = [], 0
            for i, m in enumerate(found):
                value = picks[i][0] if combo == "good" or (combo == "mixed" and i == 0) else picks[i][1]
                parts.append(route[last : m.start()] + value)
                last = m.end()
            parts.append(route[last:])
            out.append("".join(parts).replace("^", "").replace("$", ""))
        return out

    # ---------- the sweep ----------

    def sweep(self, who: str, client: APIClient, only_learner_routes=None, bodies=BODIES, queries=QUERIES):
        crashes = defaultdict(list)
        asked = 0
        self.statuses = getattr(self, "statuses", Counter())
        for route, methods in routes():
            is_cms = route.startswith("api/cms/")
            if only_learner_routes is True and is_cms:
                continue
            if only_learner_routes is False and not is_cms:
                continue
            for url in self.urls(route):
                for method in methods:
                    sends = []
                    if method == "GET":
                        sends = [(url + q, None) for q in queries]
                    elif method == "DELETE":
                        sends = [(url, None)]
                    else:
                        sends = [(url, b) for b in bodies]
                    for target, body in sends:
                        asked += 1
                        if hasattr(client, "fresh_user"):
                            client.fresh_user()
                        try:
                            with transaction.atomic():
                                path = "/" + target
                                if body is None:
                                    resp = getattr(client, method.lower())(path)
                                else:
                                    resp = getattr(client, method.lower())(path, body, format="json")
                                transaction.set_rollback(True)
                            status = resp.status_code
                            self.statuses[status // 100] += 1
                            why = None if status != 500 and status < 505 else f"HTTP {status}: {resp.content[:160]!r}"
                            if status == 503:
                                status = 200
                        except Exception as e:  # an unhandled error is exactly what a user would see as a 500
                            frame = traceback.extract_tb(e.__traceback__)[-1]
                            status = 500
                            where = os.path.relpath(frame.filename, os.getcwd()).replace("\\", "/") if frame.filename.startswith(os.getcwd()) else frame.filename.split("site-packages")[-1]
                            why = f"{type(e).__name__}: {str(e)[:110]} @ {where}:{frame.lineno}"
                        if status >= 500:
                            crashes[why].append(f"{who} {method} /{target[:90]}" + (f"  body={str(body)[:60]}" if body is not None else ""))
        return crashes, asked

    def report(self, crashes) -> str:
        lines = []
        for why, hits in sorted(crashes.items(), key=lambda kv: -len(kv[1])):
            lines.append(f"\n[{len(hits)}x] {why}\n    e.g. {hits[0]}" + (f"\n    and {hits[1]}" if len(hits) > 1 else ""))
        return "".join(lines)

    def run_sweep(self, jobs, expect_success=True):
        crashes = defaultdict(list)
        total = 0
        for who, client, kind in jobs:
            c, n = self.sweep(who, client, kind)
            total += n
            for why, hits in c.items():
                crashes[why] += hits
        self.assertGreater(total, 300, "the sweep should be asking hundreds of questions")
        # A sweep that only ever hears 404 proves nothing: real ids must be reaching real objects.
        if expect_success:
            self.assertGreater(self.statuses[2], 20, f"too few successful answers to trust the sweep: {dict(self.statuses)}")
        print(f"\n[sweep] {[j[0] for j in jobs]}: {total} requests, answers by class {dict(sorted(self.statuses.items()))}, {sum(len(v) for v in crashes.values())} crashes")
        self.assertFalse(crashes, f"{sum(len(v) for v in crashes.values())} requests crashed ({len(crashes)} different causes):{self.report(crashes)}")

    def test_learner_routes(self):
        """The learner API: signed out, and signed in as a learner."""
        self.run_sweep([("anon", APIClient(), True), ("learner", self.learner_client(), True)])

    def test_cms_routes_signed_out_and_as_a_learner(self):
        """The CMS must refuse these callers cleanly, whatever they send."""
        self.run_sweep([("anon", APIClient(), False), ("learner", self.learner_client(), False)], expect_success=False)

    def test_cms_routes_as_content_viewer(self):
        self.run_sweep([("viewer", self.staff_client(self.staff["viewer"]), False)])

    def test_cms_routes_as_content_admin(self):
        self.run_sweep([("content_admin", self.staff_client(self.staff["content_admin"]), False)])

    def test_cms_routes_as_admin(self):
        self.run_sweep([("admin", self.staff_client(self.staff["admin"]), False)])

    def test_cms_routes_as_super_admin(self):
        self.run_sweep([("super_admin", self.staff_client(self.staff["super_admin"]), False)])
