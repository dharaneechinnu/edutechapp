"""Learning content managed in the CMS.

Every item has two names: a short `slug` the app uses in links, and a `uid` (a UUID) that is its permanent
reference. The slug is for people and URLs; the uid never changes and means the same thing in every environment
an item is copied to, so use it when one system needs to point at an item in another.
"""

import uuid

from django.conf import settings
from django.db import models, transaction
from django.utils.text import slugify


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

    def save(self, *args, **kwargs):
        # Staff never type the slug: it is made from the title, kept unique, and never changes after that.
        if not self.slug:
            # An empty slug on an existing item keeps the one it has: the app's links must not change.
            kept = type(self).objects.filter(pk=self.pk).values_list("slug", flat=True).first() if self.pk else None
            self.slug = kept or self.unique_slug()
        super().save(*args, **kwargs)

    def unique_slug(self) -> str:
        """loops-quiz, then loops-quiz-2, loops-quiz-3 … A title with no Latin letters (e.g. Tamil) gets a short random one."""
        base = slugify(getattr(self, "title", "") or "")[:34].strip("-") or uuid.uuid4().hex[:8]
        slug, n = base, 2
        taken = type(self).objects.exclude(pk=self.pk)
        while taken.filter(slug=slug).exists():
            slug, n = f"{base}-{n}", n + 1
        return slug


class Course(Base):
    LEVELS = [("Beginner", "Beginner"), ("Beginner to pro", "Beginner to pro"), ("Intermediate", "Intermediate"), ("Advanced", "Advanced")]
    UNLOCK_MODES = [("in_order", "In order: each activity opens after the one before it"), ("open", "Open: every activity is open unless a rule says otherwise")]

    title = models.CharField(max_length=80)
    tag = models.CharField(max_length=40, help_text="Track shown on cards, e.g. C++")
    level = models.CharField(max_length=20, choices=LEVELS, default="Beginner")
    hours = models.CharField(max_length=20, blank=True, help_text="e.g. 3h 20m")
    cover = models.ImageField(upload_to="covers/", blank=True)
    outcomes = models.JSONField(default=list, blank=True)
    ideas = models.JSONField(default=list, blank=True, help_text="Key ideas shown under the video")
    code_file = models.CharField(max_length=40, blank=True)
    code_lines = models.JSONField(default=list, blank=True)
    unlock_mode = models.CharField(max_length=10, choices=UNLOCK_MODES, default="in_order", help_text="How activities open. Rules on a section or activity (dates, an activity to finish first) apply in both modes")
    # Sections are shared: one section can sit in several courses, and a course lists its sections in the order set
    # on CourseSection. Removing a section from a course never deletes it.
    modules = models.ManyToManyField("Module", through="CourseSection", related_name="courses", blank=True)

    class Meta(Base.Meta):
        pass

    def ordered_modules(self) -> list["Module"]:
        """This course's sections in the order staff set. Uses prefetched data when the caller loaded it."""
        return [placement.module for placement in self.course_sections.all()]

    def delete(self, *args, **kwargs):
        """Deleting a course also deletes the sections only it used (and their placements; the activities stay). Sections shared with other
        courses stay: they are only taken out of this one."""
        with transaction.atomic():
            others = Course.objects.exclude(pk=self.pk)
            Module.objects.filter(courses=self).exclude(courses__in=others).delete()
            return super().delete(*args, **kwargs)


class Module(models.Model):
    """A section: an ordered list of activities. Sections live in a catalog and are placed in courses (see CourseSection)."""

    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes")
    title = models.CharField(max_length=80)
    available_from = models.DateTimeField(null=True, blank=True, help_text="The whole section stays closed until this date and time. Empty = open now")
    # Course -> section -> activity. SectionActivity keeps the order and
    # the unlock rules for one activity in this section.
    activities = models.ManyToManyField("Activity", through="SectionActivity", related_name="sections", blank=True)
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


class Activity(Base):
    """Every piece of learning content: a video, notes, a quiz or a custom bundle activity.

    One table for all of them. What only one kind needs lives next to it: ActivityVideo,
    ActivityNote, Question rows (quiz) and bundles.CustomActivity (custom).
    """

    TYPES = [("video", "Video"), ("notes", "Notes"), ("quiz", "Quiz"), ("custom", "Custom bundle")]

    course = models.ForeignKey(Course, related_name="activities", null=True, blank=True, on_delete=models.SET_NULL)
    title = models.CharField(max_length=80)
    type = models.CharField(max_length=10, choices=TYPES, default="quiz")
    meta = models.CharField(max_length=40, blank=True, help_text="Short line under the title, e.g. 6 min")
    xp = models.PositiveSmallIntegerField(default=20)

    class Meta(Base.Meta):
        verbose_name_plural = "activities"


class ActivityVideo(models.Model):
    activity = models.OneToOneField(Activity, primary_key=True, related_name="video", on_delete=models.CASCADE)
    duration = models.CharField(max_length=8, default="5:00", help_text="m:ss")
    video_url = models.CharField(max_length=500, blank=True, help_text="Full https:// link, or a /media/ path on this server")


class ActivityNote(models.Model):
    KINDS = [("NOTE", "Note"), ("PDF", "PDF"), ("SLIDES", "Slides")]
    TINTS = [("blue", "Blue"), ("orange", "Orange"), ("purple", "Purple")]

    activity = models.OneToOneField(Activity, primary_key=True, related_name="note", on_delete=models.CASCADE)
    kind = models.CharField(max_length=10, choices=KINDS, default="NOTE")
    read_time = models.CharField(max_length=10, default="3 min")
    tint = models.CharField(max_length=10, choices=TINTS, default="blue")
    sections = models.JSONField(default=list, blank=True, help_text="[{heading, text, highlight, code: [lines]}]")
    takeaway = models.CharField(max_length=200, blank=True)
    ai = models.JSONField(default=list, blank=True, help_text="[simple explanation, example]")


class SectionActivity(models.Model):
    """One activity placed in one section, at one position, with the rules that keep it closed (content/unlock.py).
    An activity can sit in several sections; each placement has its own rules. The app calls a placement a lesson."""

    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes")
    module = models.ForeignKey(Module, related_name="items", on_delete=models.CASCADE)
    # RESTRICT: deleting an activity a section still uses is refused (the CMS says which sections).
    activity = models.ForeignKey(Activity, related_name="placements", on_delete=models.RESTRICT)
    order = models.PositiveIntegerField(default=0)
    available_from = models.DateTimeField(null=True, blank=True, help_text="Closed until this date and time. Empty = open now")
    required_item = models.ForeignKey("self", null=True, blank=True, related_name="unlocks", on_delete=models.SET_NULL, help_text="An activity in the same course the learner must finish first")
    required_min_score = models.PositiveSmallIntegerField(null=True, blank=True, help_text="Percent (0-100) the learner must reach on that quiz. Empty = finishing is enough")

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"{self.module_id} / {self.activity_id}"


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


class Question(models.Model):
    KINDS = [("mcq", "Multiple choice"), ("fill", "Fill the blank"), ("tf", "True / False")]

    exercise = models.ForeignKey(Activity, related_name="questions", on_delete=models.CASCADE)
    kind = models.CharField(max_length=5, choices=KINDS, default="mcq")
    prompt = models.CharField(max_length=200)
    code = models.JSONField(default=list, blank=True)
    before = models.CharField(max_length=80, blank=True)
    after = models.CharField(max_length=80, blank=True)
    options = models.JSONField(default=list)
    answer = models.PositiveSmallIntegerField(default=0)
    why = models.CharField(max_length=200, blank=True)
    # What the question checks, so a miss can point to an item on the same topic (connected learning, phase 4).
    topic = models.ForeignKey("learning.Topic", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return self.prompt


class Notification(models.Model):
    ICONS = [("code", "Code"), ("flame", "Streak"), ("reel", "Reel"), ("play", "Lesson"), ("badge", "Badge")]

    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes")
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


class ActivityTranslation(models.Model):
    """An activity in another language: its title, and a video's own recording when one was made."""

    activity = models.ForeignKey(Activity, related_name="translations", on_delete=models.CASCADE)
    language = models.ForeignKey("i18n.Language", related_name="+", on_delete=models.CASCADE)
    title = models.CharField(max_length=120, blank=True)
    video_url = models.CharField(max_length=500, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["activity", "language"], name="one_activity_translation_per_language")]
