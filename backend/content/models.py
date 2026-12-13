"""Learning content managed in the CMS.

Every item has two names: a short `slug` the app uses in links, and a `uid` (a UUID) that is its permanent
reference. The slug is for people and URLs; the uid never changes and means the same thing in every environment
an item is copied to, so use it when one system needs to point at an item in another.
"""

import uuid

from django.conf import settings
from django.db import models, transaction


class Published(models.QuerySet):
    def live(self):
        return self.filter(is_published=True)


class Base(models.Model):
    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes")
    slug = models.SlugField(max_length=40, unique=True)
    is_published = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", editable=False)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", editable=False)

    objects = Published.as_manager()

    class Meta:
        abstract = True
        ordering = ["order", "id"]

    def __str__(self):
        return getattr(self, "title", self.slug)


class Course(Base):
    LEVELS = [("Beginner", "Beginner"), ("Beginner to pro", "Beginner to pro"), ("Intermediate", "Intermediate"), ("Advanced", "Advanced")]
    UNLOCK_MODES = [("in_order", "In order: each lesson opens after the one before it"), ("open", "Open: every lesson is open unless a rule says otherwise")]

    title = models.CharField(max_length=80)
    tag = models.CharField(max_length=40, help_text="Track shown on cards, e.g. C++")
    level = models.CharField(max_length=20, choices=LEVELS, default="Beginner")
    hours = models.CharField(max_length=20, blank=True, help_text="e.g. 3h 20m")
    cover = models.ImageField(upload_to="covers/", blank=True)
    outcomes = models.JSONField(default=list, blank=True)
    ideas = models.JSONField(default=list, blank=True, help_text="Key ideas shown under the video")
    code_file = models.CharField(max_length=40, blank=True)
    code_lines = models.JSONField(default=list, blank=True)
    unlock_mode = models.CharField(max_length=10, choices=UNLOCK_MODES, default="in_order", help_text="How lessons open. Rules on a section or lesson (dates, a lesson to finish first) apply in both modes")
    # Sections are shared: one section can sit in several courses, and a course lists its sections in the order set
    # on CourseSection. Removing a section from a course never deletes it.
    modules = models.ManyToManyField("Module", through="CourseSection", related_name="courses", blank=True)

    class Meta(Base.Meta):
        pass

    def ordered_modules(self) -> list["Module"]:
        """This course's sections in the order staff set. Uses prefetched data when the caller loaded it."""
        return [placement.module for placement in self.course_sections.all()]

    def delete(self, *args, **kwargs):
        """Deleting a course also deletes the sections only it used (and their lessons). Sections shared with other
        courses stay: they are only taken out of this one."""
        with transaction.atomic():
            others = Course.objects.exclude(pk=self.pk)
            Module.objects.filter(courses=self).exclude(courses__in=others).delete()
            return super().delete(*args, **kwargs)


class Module(models.Model):
    """A section: a titled list of lessons. Sections live in a catalog and are placed in courses (see CourseSection)."""

    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes")
    title = models.CharField(max_length=80)
    available_from = models.DateTimeField(null=True, blank=True, help_text="The whole section stays closed until this date and time. Empty = open now")
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", editable=False)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", editable=False)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.title


class CourseSection(models.Model):
    """One section placed in one course, at one position. A section can be placed in many courses."""

    course = models.ForeignKey(Course, related_name="course_sections", on_delete=models.CASCADE)
    module = models.ForeignKey(Module, related_name="module_courses", on_delete=models.CASCADE)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]
        constraints = [models.UniqueConstraint(fields=["course", "module"], name="one_place_per_section_in_course")]

    def __str__(self):
        return f"{self.course_id} / {self.module_id}"


class Lesson(models.Model):
    TYPES = [("video", "Video"), ("doc", "Notes"), ("activity", "Activity")]

    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes")
    module = models.ForeignKey(Module, related_name="lessons", on_delete=models.CASCADE)
    title = models.CharField(max_length=80)
    type = models.CharField(max_length=10, choices=TYPES, default="video")
    meta = models.CharField(max_length=40, blank=True, help_text="e.g. 6 min or 3 pages")
    order = models.PositiveIntegerField(default=0)
    # What the lesson opens. Set the one that matches `type`. RESTRICT, not SET_NULL: deleting a video, note or
    # practice set that a lesson still opens is refused (the CMS says which lessons), instead of silently
    # leaving those lessons with nothing to open. Deleting the whole course is still allowed.
    video = models.ForeignKey("Video", null=True, blank=True, related_name="lessons", on_delete=models.RESTRICT)
    note = models.ForeignKey("Note", null=True, blank=True, related_name="lessons", on_delete=models.RESTRICT)
    exercise = models.ForeignKey("ExerciseSet", null=True, blank=True, related_name="lessons", on_delete=models.RESTRICT)
    # Rules that keep this lesson closed (see content/unlock.py). All optional.
    available_from = models.DateTimeField(null=True, blank=True, help_text="Closed until this date and time. Empty = open now")
    required_lesson = models.ForeignKey("self", null=True, blank=True, related_name="unlocks", on_delete=models.SET_NULL, help_text="A lesson in the same course the learner must finish first")
    required_min_score = models.PositiveSmallIntegerField(null=True, blank=True, help_text="Percent (0-100) the learner must reach on that lesson's practice set. Empty = finishing is enough")

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return self.title


class Video(Base):
    course = models.ForeignKey(Course, related_name="videos", on_delete=models.CASCADE)
    title = models.CharField(max_length=80)
    duration = models.CharField(max_length=8, help_text="m:ss")
    video_url = models.CharField(max_length=500, blank=True, help_text="Full https:// link, or a /media/ path on this server")

    class Meta(Base.Meta):
        pass


class Note(Base):
    KINDS = [("NOTE", "Note"), ("PDF", "PDF"), ("SLIDES", "Slides")]
    TINTS = [("blue", "Blue"), ("orange", "Orange"), ("purple", "Purple")]

    course = models.ForeignKey(Course, related_name="notes", null=True, blank=True, on_delete=models.SET_NULL)
    title = models.CharField(max_length=80)
    kind = models.CharField(max_length=10, choices=KINDS, default="NOTE")
    meta = models.CharField(max_length=40, blank=True)
    read_time = models.CharField(max_length=10, default="3 min")
    tint = models.CharField(max_length=10, choices=TINTS, default="blue")
    sections = models.JSONField(default=list, blank=True, help_text="[{heading, text, highlight, code: [lines]}]")
    takeaway = models.CharField(max_length=200, blank=True)
    ai = models.JSONField(default=list, blank=True, help_text="[simple explanation, example]")

    class Meta(Base.Meta):
        pass


class Reel(Base):
    course = models.ForeignKey(Course, related_name="reels", on_delete=models.CASCADE)
    topic = models.CharField(max_length=40)
    title = models.CharField(max_length=80)
    description = models.TextField(blank=True)
    duration = models.CharField(max_length=6, help_text="m:ss")
    video_url = models.CharField(max_length=500, blank=True, help_text="Full https:// link, or a /media/ path on this server")
    quiz_question = models.CharField(max_length=200, blank=True)
    quiz_options = models.JSONField(default=list, blank=True)
    quiz_answer = models.PositiveSmallIntegerField(default=0)
    quiz_why = models.CharField(max_length=200, blank=True)

    class Meta(Base.Meta):
        ordering = ["-created", "-id"]


class ExerciseSet(Base):
    TYPES = [("quiz", "Quiz"), ("code", "Code"), ("cards", "Cards"), ("web", "Interactive"), ("custom", "Custom bundle")]

    course = models.ForeignKey(Course, related_name="exercises", null=True, blank=True, on_delete=models.SET_NULL)
    title = models.CharField(max_length=80)
    type = models.CharField(max_length=10, choices=TYPES, default="quiz")
    meta = models.CharField(max_length=40, blank=True)
    xp = models.PositiveSmallIntegerField(default=20)

    class Meta(Base.Meta):
        pass


class Question(models.Model):
    KINDS = [("mcq", "Multiple choice"), ("fill", "Fill the blank"), ("tf", "True / False")]

    exercise = models.ForeignKey(ExerciseSet, related_name="questions", on_delete=models.CASCADE)
    kind = models.CharField(max_length=5, choices=KINDS, default="mcq")
    prompt = models.CharField(max_length=200)
    code = models.JSONField(default=list, blank=True)
    before = models.CharField(max_length=80, blank=True)
    after = models.CharField(max_length=80, blank=True)
    options = models.JSONField(default=list)
    answer = models.PositiveSmallIntegerField(default=0)
    why = models.CharField(max_length=200, blank=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return self.prompt


class Notification(models.Model):
    ICONS = [("code", "Code"), ("flame", "Streak"), ("reel", "Reel"), ("play", "Lesson"), ("badge", "Badge")]

    title = models.CharField(max_length=80)
    sub = models.CharField(max_length=120, blank=True)
    icon = models.CharField(max_length=10, choices=ICONS, default="play")
    link = models.CharField(max_length=80, blank=True, help_text="App route, e.g. /reels")
    is_published = models.BooleanField(default=True)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created", "-id"]

    def __str__(self):
        return self.title


# ---------- translations ----------
# English lives in the main fields above (required). Other languages are optional rows here;
# any empty field falls back to English when the app asks for that language.


class CourseTranslation(models.Model):
    course = models.ForeignKey(Course, related_name="translations", on_delete=models.CASCADE)
    language = models.ForeignKey("i18n.Language", related_name="+", on_delete=models.CASCADE)
    title = models.CharField(max_length=120, blank=True)
    tag = models.CharField(max_length=40, blank=True)
    outcomes = models.JSONField(default=list, blank=True)
    ideas = models.JSONField(default=list, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["course", "language"], name="one_course_translation_per_language")]


class ModuleTranslation(models.Model):
    module = models.ForeignKey(Module, related_name="translations", on_delete=models.CASCADE)
    language = models.ForeignKey("i18n.Language", related_name="+", on_delete=models.CASCADE)
    title = models.CharField(max_length=120, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["module", "language"], name="one_module_translation_per_language")]


class LessonTranslation(models.Model):
    lesson = models.ForeignKey(Lesson, related_name="translations", on_delete=models.CASCADE)
    language = models.ForeignKey("i18n.Language", related_name="+", on_delete=models.CASCADE)
    title = models.CharField(max_length=120, blank=True)
    meta = models.CharField(max_length=40, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["lesson", "language"], name="one_lesson_translation_per_language")]


class ReelTranslation(models.Model):
    """A reel in another language: its words, and its own recording when one was made."""

    reel = models.ForeignKey(Reel, related_name="translations", on_delete=models.CASCADE)
    language = models.ForeignKey("i18n.Language", related_name="+", on_delete=models.CASCADE)
    topic = models.CharField(max_length=40, blank=True)
    title = models.CharField(max_length=120, blank=True)
    description = models.TextField(blank=True)
    video_url = models.CharField(max_length=500, blank=True)
    quiz_question = models.CharField(max_length=240, blank=True)
    quiz_options = models.JSONField(default=list, blank=True)
    quiz_why = models.CharField(max_length=240, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["reel", "language"], name="one_reel_translation_per_language")]


class VideoTranslation(models.Model):
    video = models.ForeignKey(Video, related_name="translations", on_delete=models.CASCADE)
    language = models.ForeignKey("i18n.Language", related_name="+", on_delete=models.CASCADE)
    title = models.CharField(max_length=120, blank=True)
    video_url = models.CharField(max_length=500, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["video", "language"], name="one_video_translation_per_language")]
