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
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from content.models import Course, ExerciseSet, Lesson, Module, Note, Notification, Question, Reel, Video
from engagement.models import Attempt, Comment, LessonDone, Like, NoteRead, Share

SEED = Path(settings.BASE_DIR) / "seed"
EXERCISE_FOR_COURSE = {"cpp": "cpp", "ds": "py", "da": "sql"}
NOTE_COURSE = {"d1": "cpp", "d2": "cpp", "d3": "cpp", "d4": "fs"}
DEMO_NAMES = ["Arjun", "Priya", "Rahul", "Sneha", "Karthik", "Ananya", "Vikram", "Divya", "Rohan", "Meera"]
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

    @transaction.atomic
    def handle(self, *args, **opts):
        data = json.loads((SEED / "content.json").read_text())
        if opts["reset"]:
            for m in (Notification, Reel, ExerciseSet, Note, Video, Course):
                m.objects.all().delete()
            User.objects.filter(is_staff=False, phone__startswith="90000").delete()

        courses = self._courses(data)
        videos = self._videos(data, courses)
        notes = self._notes(data, courses)
        exercises = self._exercises(data, courses)
        self._lessons(data, courses, videos, notes, exercises)
        reels = self._reels(data, courses)
        self._notifications(data)
        self._admin()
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

    def _admin(self):
        email = os.environ.get("CURIOMATE_ADMIN_EMAIL", "admin@curiomate.app")
        if User.objects.filter(email=email).exists():
            self.stdout.write(f"Admin exists: {email}")
            return
        password = os.environ.get("CURIOMATE_ADMIN_PASSWORD") or secrets.token_urlsafe(9)
        User.objects.create_superuser(phone="0000000000", email=email, password=password, name="Admin")
        self.stdout.write(self.style.WARNING(f"CMS login → email: {email}  password: {password}  (change it after first login)"))

    def _activity(self, reels, exercises, notes):
        if User.objects.filter(phone__startswith="90000").exists():
            return
        rnd = random.Random(7)
        now = timezone.now()
        stages = ["school", "college", "college", "grad", "self"]
        learners = []
        for i, name in enumerate(DEMO_NAMES):
            u = User.objects.create_user(
                phone=f"90000{i:05d}", name=name, stage=stages[i % len(stages)],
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
