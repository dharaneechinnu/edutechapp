"""Load the app's sample content, an admin login, and demo activity for the CMS dashboard.

    python manage.py seed_demo            # safe to run again; skips items that exist
    python manage.py seed_demo --reset    # wipe content + demo learners first
"""

import json
import os
import random
import secrets
import shutil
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
    Activity,
    ActivityNote,
    ActivityVideo,
    Course,
    CourseSection,
    Module,
    Notification,
    Question,
    Reel,
    SectionActivity,
)
from flags.models import FeatureFlag
from security.models import DemoAccount
from engagement.models import Attempt, Comment, LessonDone, Like, NoteRead, Share

SEED = Path(settings.BASE_DIR) / "seed"
EXERCISE_FOR_COURSE = {"cpp": "cpp", "ds": "sql", "da": "sql"}
# Only these activity kinds exist; older seed entries of other kinds are skipped.
KINDS = {"quiz"}
NOTE_COURSE = {"d1": "cpp", "d2": "cpp", "d3": "cpp", "d4": "fs"}
# Sample learners for the dashboard. Kept apart from demo account numbers (90000000xx).
SAMPLE_PREFIX = "70000"
DEMO_NAMES = ["Arjun", "Priya", "Rahul", "Sneha", "Karthik", "Ananya", "Vikram", "Divya", "Rohan", "Meera"]
# Demo reel videos: seed/reels/<reel id>-en.mp4 (make_reel_videos.py draws them). The app is English only.
# Demo lesson videos: seed/videos/<video id>.mp4 (make_lesson_videos.py draws them).
LESSON_VIDEOS = SEED / "videos"
REEL_VIDEOS = SEED / "reels"
FLAGS = [
    ("reel_comments", "Reel comments", "Comment button and list on reels", True, "everyone", 100, []),
    ("ask_ai", "Ask AI", "Ask AI on notes and Ask a doubt in the player", True, "everyone", 100, []),
    ("offline_downloads", "Offline downloads", "Download notes and videos", True, "everyone", 100, ["android", "ios"]),
    ("streak_freeze", "Streak freeze", "Protect one missed day", True, "learners", 100, []),
    ("new_practice_ui", "New practice screen", "Trial of a new practice layout", False, "everyone", 20, []),
    ("notes", "Notes", "Notes list under Courses, the Notes step on Home and notes in Search", False, "everyone", 100, []),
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
        data = json.loads((SEED / "content.json").read_text(encoding="utf8"))
        if opts["reset"]:
            # Sections go first: their placements are what stop an activity from being deleted.
            for m in (Notification, Module, Course, Reel, Activity):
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
        self._reel_videos(reels)
        self._lesson_videos(data, videos)
        self._flags()
        self._demo_accounts()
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
            a, created = Activity.objects.get_or_create(
                slug=v["id"], defaults=dict(type="video", course=courses[v["course"]], title=v["title"], xp=0, order=i)
            )
            if created:
                ActivityVideo.objects.create(activity=a, duration=v["duration"])
            out[v["id"]] = a
        return out

    def _notes(self, data, courses):
        out = {}
        for i, n in enumerate(data["notes"]):
            a, created = Activity.objects.get_or_create(
                slug=n["id"], defaults=dict(type="notes", course=courses.get(NOTE_COURSE.get(n["id"], "")), title=n["title"], meta=n["meta"], xp=0, order=i)
            )
            if created:
                ActivityNote.objects.create(activity=a, kind=n["kind"], read_time=n["read"], tint=n["tint"], sections=n["sections"], takeaway=n["takeaway"], ai=n["ai"])
            out[n["id"]] = a
        return out

    def _exercises(self, data, courses):
        out = {}
        course_for = {v: k for k, v in EXERCISE_FOR_COURSE.items()}
        for i, e in enumerate(data["exercises"]):
            if e["type"] not in KINDS:
                continue
            ex, created = Activity.objects.get_or_create(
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
            # Place an activity only when a matching one exists.
            course_videos = {v.title: v for v in videos.values() if v.course_id == course.id}
            notes_by_title = {n.title: n for n in notes.values()}
            for mi, m in enumerate(c["modules"]):
                mod = Module.objects.create(title=m["title"])
                CourseSection.objects.create(course=course, module=mod, order=mi)
                order = 0
                for lesson in m["lessons"]:
                    if lesson["type"] == "video":
                        activity = course_videos.get(lesson["title"])
                    elif lesson["type"] == "doc":
                        activity = notes_by_title.get(lesson["title"])
                    else:
                        activity = exercises.get(EXERCISE_FOR_COURSE.get(c["id"], "cpp"))
                    if activity is not None:
                        SectionActivity.objects.create(module=mod, activity=activity, order=order)
                        order += 1

    def _reels(self, data, courses):
        out = {}
        # New reels go above every reel already in the database (newest first), in the file's order,
        # so re-running the seed on an older database puts the added reels at the top of the feed.
        newest = Reel.objects.order_by("-created").values_list("created", flat=True).first()
        now = timezone.now()
        if newest and newest + timedelta(minutes=len(data["reels"])) > now:
            now = newest + timedelta(minutes=len(data["reels"]))
        for i, r in enumerate(data["reels"]):
            reel, created = Reel.objects.get_or_create(
                slug=r["id"],
                defaults=dict(
                    course=courses[r["course"]], topic=r["topic"], title=r["title"], description=r["description"],
                    duration=r["duration"], quiz_question=r["quiz"]["q"], quiz_options=r["quiz"]["options"],
                    quiz_answer=r["quiz"]["answer"], quiz_why=r["quiz"]["why"],
                ),
            )
            if created:  # the file's first reel shows at the top of "newest"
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

    def _reel_video(self, reel_id, lang):
        """Copy a demo reel video into media/ and return its /media/ path, or "" when there is none."""
        src = REEL_VIDEOS / f"{reel_id}-{lang}.mp4"
        if not src.exists():
            return ""
        dest = Path(settings.MEDIA_ROOT) / "reels" / src.name
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not dest.exists() or dest.stat().st_size != src.stat().st_size:
            shutil.copyfile(src, dest)
        return f"{settings.MEDIA_URL}reels/{src.name}"

    def _copy_media(self, src, folder):
        """Copy a seed file into media/<folder>/ and return its /media/ path."""
        dest = Path(settings.MEDIA_ROOT) / folder / src.name
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not dest.exists() or dest.stat().st_size != src.stat().st_size:
            shutil.copyfile(src, dest)
        return f"{settings.MEDIA_URL}{folder}/{src.name}"

    def _lesson_videos(self, data, videos):
        """Attach the demo lesson videos and keep their lengths (and their "n min" line) in step."""
        durations = {v["id"]: v["duration"] for v in data["videos"]}
        for slug, video in videos.items():
            src = LESSON_VIDEOS / f"{slug}.mp4"
            if not src.exists():
                continue
            url = self._copy_media(src, "videos")
            detail = video.video
            fields = {}
            if not detail.video_url:
                fields["video_url"] = url
            if slug in durations and detail.duration != durations[slug]:
                fields["duration"] = durations[slug]
            if fields:
                ActivityVideo.objects.filter(pk=detail.pk).update(**fields)
            m, s = map(int, durations.get(slug, detail.duration).split(":"))
            Activity.objects.filter(pk=video.pk).update(meta=f"{-(-(m * 60 + s) // 60)} min")

    def _reel_videos(self, reels):
        for slug, reel in reels.items():
            url = self._reel_video(slug, "en")
            if url and not reel.video_url:
                Reel.objects.filter(pk=reel.pk).update(video_url=url)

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
            for ex in rnd.sample(list(exercises.values()), rnd.randint(1, min(3, len(exercises)))):
                total = ex.questions.count() or 1
                score = rnd.randint(max(0, total - 2), total)
                earned = round(ex.xp * score / total)
                a = Attempt.objects.create(user=u, exercise=ex, score=score, total=total, seconds=rnd.randint(60, 300), xp_earned=earned)
                Attempt.objects.filter(pk=a.pk).update(created=when())
                xp += earned
                for lesson in ex.placements.all():
                    LessonDone.objects.get_or_create(user=u, lesson=lesson)
            for note in rnd.sample(list(notes.values()), rnd.randint(0, 2)):
                NoteRead.objects.get_or_create(user=u, activity=note)
                xp += 10
            User.objects.filter(pk=u.pk).update(
                xp=xp, streak=rnd.randint(0, 9), last_active=timezone.localdate() - timedelta(days=rnd.randint(0, 3))
            )
