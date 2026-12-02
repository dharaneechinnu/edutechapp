"""Load the app's sample content, an admin login, and demo activity for the CMS dashboard.

    python manage.py seed_demo            # safe to run again; skips items that exist
    python manage.py seed_demo --reset    # wipe content + demo learners first
"""

import json
import os
import random
import secrets
from datetime import timedelta
from pathlib import Path

from django.conf import settings
from django.core.files import File
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from content.models import (
    Course,
    CourseTranslation,
    ExerciseSet,
    Lesson,
    LessonTranslation,
    Module,
    ModuleTranslation,
    Note,
    Notification,
    Question,
    Reel,
    Video,
)
from flags.models import FeatureFlag
from i18n.models import Language
from security.models import DemoAccount
from engagement.models import Attempt, Comment, LessonDone, Like, NoteRead, Share

SEED = Path(settings.BASE_DIR) / "seed"
EXERCISE_FOR_COURSE = {"cpp": "cpp", "ds": "py", "da": "sql"}
NOTE_COURSE = {"d1": "cpp", "d2": "cpp", "d3": "cpp", "d4": "fs"}
# Sample learners for the dashboard. Kept apart from demo account numbers (90000000xx).
SAMPLE_PREFIX = "70000"
DEMO_NAMES = ["Arjun", "Priya", "Rahul", "Sneha", "Karthik", "Ananya", "Vikram", "Divya", "Rohan", "Meera"]
# Sample Tamil text (course, section and lesson titles). Anything missing falls back to English.
TAMIL = {
    "cpp": {
        "title": "C++ & DSA அடிப்படைகள்",
        "outcomes": ["பாயிண்டர்கள், ரெஃபரன்ஸ்களுடன் C++ எழுதுங்கள்", "அரே, ஸ்ட்ரிங் கேள்விகளைத் தீர்க்கவும்", "நேர்காணலில் Big-O விளக்குங்கள்"],
        "modules": ["C++ இல் சிந்தித்தல்", "அரேகள் & ஸ்ட்ரிங்குகள்", "DSA தொடக்கம்"],
        "lessons": {"Variables & types": "மாறிகள் & வகைகள்", "Pointers, visually": "பாயிண்டர்கள், காட்சியாக", "Loops cheat sheet": "லூப் குறிப்புத் தாள்"},
    },
    "ds": {"title": "பைத்தானுடன் டேட்டா சயின்ஸ்", "modules": ["டேட்டாவுக்கான பைத்தான்"]},
}
FLAGS = [
    ("reel_comments", "Reel comments", "Comment button and list on reels", True, "everyone", 100, []),
    ("ask_ai", "Ask AI", "Ask AI on notes and Ask a doubt in the player", True, "everyone", 100, []),
    ("offline_downloads", "Offline downloads", "Download notes and videos", True, "everyone", 100, ["android", "ios"]),
    ("streak_freeze", "Streak freeze", "Protect one missed day", True, "learners", 100, []),
    ("new_practice_ui", "New practice screen", "Trial of a new practice layout", False, "everyone", 20, []),
]
DEMO_ACCOUNTS = [
    ("9000000001", "Demo Learner", "demo@curiomate.app", "fixed", "Team demos"),
    ("9000000002", "Store Review", "review@curiomate.app", "any", "Play Store / App Store review"),
]
DEMO_COMMENTS = [
    "This finally made sense!", "Can you do one on linked lists?", "Short and clear, thanks",
    "Saved for my placement prep", "Need more like this", "The example helped a lot",
    "Watched it twice", "Please make a part 2", "Super easy to follow",
]


class Command(BaseCommand):
    help = "Seed sample content, an admin user and demo engagement."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete existing content and demo learners first")
        parser.add_argument("--no-activity", action="store_true", help="Skip demo learners, likes and comments")
        parser.add_argument("--allow-production", action="store_true", help="Run even with DJANGO_ENV=production (creates known demo logins!)")

    @transaction.atomic
    def handle(self, *args, **opts):
        if os.environ.get("DJANGO_ENV", "").lower() == "production" and not opts["allow_production"]:
            raise CommandError("seed_demo adds demo logins with known codes. Don't run it on production (or pass --allow-production).")
        data = json.loads((SEED / "content.json").read_text())
        if opts["reset"]:
            for m in (Notification, Reel, ExerciseSet, Note, Video, Course):
                m.objects.all().delete()
            User.objects.filter(is_staff=False, phone__startswith=SAMPLE_PREFIX).delete()
            User.objects.filter(is_demo=True).delete()
            DemoAccount.objects.all().delete()

        courses = self._courses(data)
        videos = self._videos(data, courses)
        notes = self._notes(data, courses)
        exercises = self._exercises(data, courses)
        self._lessons(data, courses, videos, notes, exercises)
        reels = self._reels(data, courses)
        self._notifications(data)
        self._tamil(courses)
        self._flags()
        self._demo_accounts()
        call_command("seed_certificates", stdout=self.stdout)
        self._admin()
        self._team()
        if not opts["no_activity"]:
            self._activity(reels, exercises, notes)
        self.stdout.write(self.style.SUCCESS(
            f"Seeded {len(courses)} courses, {len(videos)} videos, {len(notes)} notes, "
            f"{len(reels)} reels, {len(exercises)} activities."
        ))

    def _courses(self, data):
        out = {}
        for i, c in enumerate(data["courses"]):
            course, created = Course.objects.get_or_create(
                slug=c["id"],
                defaults=dict(
                    title=c["title"], tag=c["tag"], level=c["level"], hours=c["hours"], outcomes=c["outcomes"],
                    ideas=c["ideas"], code_file=c["code"]["file"], code_lines=c["code"]["lines"], order=i,
                ),
            )
            cover = SEED / f"cover-{c['id']}.jpg"
            if created and cover.exists():
                with cover.open("rb") as f:
                    course.cover.save(cover.name, File(f), save=True)
            out[c["id"]] = course
        return out

    def _videos(self, data, courses):
        out = {}
        for i, v in enumerate(data["videos"]):
            out[v["id"]], _ = Video.objects.get_or_create(
                slug=v["id"], defaults=dict(course=courses[v["course"]], title=v["title"], duration=v["duration"], order=i)
            )
        return out

    def _notes(self, data, courses):
        out = {}
        for i, n in enumerate(data["notes"]):
            out[n["id"]], _ = Note.objects.get_or_create(
                slug=n["id"],
                defaults=dict(
                    course=courses.get(NOTE_COURSE.get(n["id"], "")), title=n["title"], kind=n["kind"], meta=n["meta"],
                    read_time=n["read"], tint=n["tint"], sections=n["sections"], takeaway=n["takeaway"], ai=n["ai"], order=i,
                ),
            )
        return out

    def _exercises(self, data, courses):
        out = {}
        course_for = {v: k for k, v in EXERCISE_FOR_COURSE.items()}
        for i, e in enumerate(data["exercises"]):
            ex, created = ExerciseSet.objects.get_or_create(
                slug=e["id"],
                defaults=dict(title=e["title"], type=e["type"], meta=e["meta"], xp=e["xp"], order=i, course=courses.get(course_for.get(e["id"], "cpp"))),
            )
            if created:
                Question.objects.bulk_create([
                    Question(
                        exercise=ex, order=qi, kind=q["kind"], prompt=q["q"], code=q.get("code", []), before=q.get("before", ""),
                        after=q.get("after", ""), options=q["options"], answer=q["answer"], why=q["why"],
                    )
                    for qi, q in enumerate(e["questions"])
                ])
            out[e["id"]] = ex
        return out

    def _lessons(self, data, courses, videos, notes, exercises):
        for c in data["courses"]:
            course = courses[c["id"]]
            if course.modules.exists():
                continue
            # Link a lesson only when a matching item exists; the app falls back to the course's first one.
            course_videos = {v.title: v for v in videos.values() if v.course_id == course.id}
            notes_by_title = {n.title: n for n in notes.values()}
            for mi, m in enumerate(c["modules"]):
                mod = Module.objects.create(course=course, title=m["title"], order=mi)
                for li, lesson in enumerate(m["lessons"]):
                    link = {}
                    if lesson["type"] == "video":
                        link["video"] = course_videos.get(lesson["title"])
                    elif lesson["type"] == "doc":
                        link["note"] = notes_by_title.get(lesson["title"])
                    elif lesson["type"] == "activity":
                        link["exercise"] = exercises.get(EXERCISE_FOR_COURSE.get(c["id"], "cpp"))
                    Lesson.objects.create(module=mod, title=lesson["title"], type=lesson["type"], meta=lesson["meta"], order=li, **link)

    def _reels(self, data, courses):
        out = {}
        now = timezone.now()
        for i, r in enumerate(data["reels"]):
            reel, created = Reel.objects.get_or_create(
                slug=r["id"],
                defaults=dict(
                    course=courses[r["course"]], topic=r["topic"], title=r["title"], description=r["description"],
                    duration=r["duration"], quiz_question=r["quiz"]["q"], quiz_options=r["quiz"]["options"],
                    quiz_answer=r["quiz"]["answer"], quiz_why=r["quiz"]["why"],
                ),
            )
            if created:  # oldest first, so r1 shows at the top of "newest"
                Reel.objects.filter(pk=reel.pk).update(created=now - timedelta(minutes=i))
            out[r["id"]] = reel
        return out

    def _notifications(self, data):
        if Notification.objects.exists():
            return
        now = timezone.now()
        ages = [timedelta(minutes=2), timedelta(hours=1), timedelta(hours=3), timedelta(days=1), timedelta(days=2)]
        for n, age in zip(data["notifications"], ages):
            obj = Notification.objects.create(title=n["title"], sub=n["sub"], icon=n["icon"], link=n["to"])
            Notification.objects.filter(pk=obj.pk).update(created=now - age)

    def _tamil(self, courses):
        ta = Language.objects.filter(code="ta").first()
        if not ta:
            return
        for slug, t in TAMIL.items():
            course = courses.get(slug)
            if not course or CourseTranslation.objects.filter(course=course, language=ta).exists():
                continue
            CourseTranslation.objects.create(course=course, language=ta, title=t["title"], outcomes=t.get("outcomes", []))
            for mod, title in zip(course.modules.all(), t.get("modules", [])):
                ModuleTranslation.objects.create(module=mod, language=ta, title=title)
            for lesson in Lesson.objects.filter(module__course=course):
                if lesson.title in t.get("lessons", {}):
                    LessonTranslation.objects.create(lesson=lesson, language=ta, title=t["lessons"][lesson.title])

    def _flags(self):
        for key, name, desc, enabled, audience, rollout, platforms in FLAGS:
            FeatureFlag.objects.get_or_create(
                key=key, defaults=dict(name=name, description=desc, enabled=enabled, audience=audience, rollout=rollout, platforms=platforms)
            )

    def _demo_accounts(self):
        code = "123456"[: settings.OTP_LENGTH].ljust(settings.OTP_LENGTH, "0")
        for phone, name, email, mode, note in DEMO_ACCOUNTS:
            _, made = DemoAccount.objects.get_or_create(
                phone=phone, defaults=dict(name=name, email=email, otp_mode=mode, fixed_code=code if mode == "fixed" else "", note=note)
            )
            if made:
                how = f"code {code}" if mode == "fixed" else "any code"
                self.stdout.write(f"Demo login → {phone} ({name}): {how}")

    def _team(self):
        """One sample person per CMS role (Super admin is the admin login above)."""
        from accounts.roles import ADMIN, CONTENT_ADMIN, CONTENT_VIEWER

        boss = User.objects.filter(email=os.environ.get("CURIOMATE_ADMIN_EMAIL", "admin@curiomate.app")).first()
        password = os.environ.get("CURIOMATE_STAFF_PASSWORD") or secrets.token_urlsafe(9)
        made = []
        for email, name, role in [
            ("manager@curiomate.app", "Meena (Admin)", ADMIN),
            ("content@curiomate.app", "Kavin (Content admin)", CONTENT_ADMIN),
            ("viewer@curiomate.app", "Vijay (Content viewer)", CONTENT_VIEWER),
        ]:
            if User.objects.filter(email=email).exists():
                continue
            u = User(phone=f"staff{secrets.token_hex(5)}", email=email, name=name, role=role, created_by=boss)
            u.set_password(password)
            u.save()
            made.append(email)
        if made:
            self.stdout.write(self.style.WARNING(f"Team logins ({', '.join(made)}) → password: {password}"))

    def _admin(self):
        email = os.environ.get("CURIOMATE_ADMIN_EMAIL", "admin@curiomate.app")
        if User.objects.filter(email=email).exists():
            self.stdout.write(f"Admin exists: {email}")
            return
        password = os.environ.get("CURIOMATE_ADMIN_PASSWORD") or secrets.token_urlsafe(9)
        User.objects.create_superuser(phone="0000000000", email=email, password=password, name="Super admin")
        self.stdout.write(self.style.WARNING(f"CMS login → email: {email}  password: {password}  (change it after first login)"))

    def _activity(self, reels, exercises, notes):
        if User.objects.filter(phone__startswith=SAMPLE_PREFIX).exists():
            return
        rnd = random.Random(7)
        now = timezone.now()
        stages = ["school", "college", "college", "grad", "self"]
        learners = []
        for i, name in enumerate(DEMO_NAMES):
            u = User.objects.create_user(
                phone=f"{SAMPLE_PREFIX}{i:05d}", name=name, stage=stages[i % len(stages)],
                interests=rnd.sample(["C++", "Data Science", "Data Analysis", "Full Stack", "AI Engineering", "SQL"], 2),
            )
            User.objects.filter(pk=u.pk).update(date_joined=now - timedelta(days=rnd.randint(0, 13), hours=rnd.randint(0, 20)))
            learners.append(u)

        def when():
            return now - timedelta(days=rnd.randint(0, 13), hours=rnd.randint(0, 23), minutes=rnd.randint(0, 59))

        reel_list = list(reels.values())
        for u in learners:
            for reel in rnd.sample(reel_list, rnd.randint(2, len(reel_list))):
                Like.objects.filter(pk=Like.objects.create(user=u, reel=reel).pk).update(created=when())
            for reel in rnd.sample(reel_list, rnd.randint(0, 3)):
                Share.objects.filter(pk=Share.objects.create(user=u, reel=reel).pk).update(created=when())
            for reel in rnd.sample(reel_list, rnd.randint(0, 2)):
                c = Comment.objects.create(user=u, reel=reel, text=rnd.choice(DEMO_COMMENTS))
                Comment.objects.filter(pk=c.pk).update(created=when())
            xp = 0
            for ex in rnd.sample(list(exercises.values()), rnd.randint(1, 3)):
                total = ex.questions.count() or 1
                score = rnd.randint(max(0, total - 2), total)
                earned = round(ex.xp * score / total)
                a = Attempt.objects.create(user=u, exercise=ex, score=score, total=total, seconds=rnd.randint(60, 300), xp_earned=earned)
                Attempt.objects.filter(pk=a.pk).update(created=when())
                xp += earned
                for lesson in ex.lessons.all():
                    LessonDone.objects.get_or_create(user=u, lesson=lesson)
            for note in rnd.sample(list(notes.values()), rnd.randint(0, 2)):
                NoteRead.objects.get_or_create(user=u, note=note)
                xp += 10
            User.objects.filter(pk=u.pk).update(
                xp=xp, streak=rnd.randint(0, 9), last_active=timezone.localdate() - timedelta(days=rnd.randint(0, 3))
            )
