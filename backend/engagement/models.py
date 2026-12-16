"""What learners do: likes, shares, comments, saves, reads, practice attempts."""

from django.conf import settings
from django.db import models

from content.models import Activity, Notification, Reel, SectionActivity

USER = settings.AUTH_USER_MODEL


class Like(models.Model):
    user = models.ForeignKey(USER, related_name="likes", on_delete=models.CASCADE)
    reel = models.ForeignKey(Reel, related_name="likes", on_delete=models.CASCADE)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "reel"], name="one_like_per_user")]


class Share(models.Model):
    user = models.ForeignKey(USER, related_name="shares", null=True, blank=True, on_delete=models.SET_NULL)
    reel = models.ForeignKey(Reel, related_name="shares", on_delete=models.CASCADE)
    created = models.DateTimeField(auto_now_add=True)


class Comment(models.Model):
    user = models.ForeignKey(USER, related_name="comments", on_delete=models.CASCADE)
    reel = models.ForeignKey(Reel, related_name="comments", on_delete=models.CASCADE)
    text = models.CharField(max_length=500)
    is_hidden = models.BooleanField(default=False, help_text="Hidden by a moderator")
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created", "-id"]


class Save(models.Model):
    """A bookmark. `key` matches the app: c:<course> v:<video> n:<note> r:<reel>."""

    user = models.ForeignKey(USER, related_name="saves", on_delete=models.CASCADE)
    key = models.CharField(max_length=50)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="one_save_per_item")]
        ordering = ["-created"]


class NoteRead(models.Model):
    user = models.ForeignKey(USER, related_name="notes_read", on_delete=models.CASCADE)
    activity = models.ForeignKey(Activity, related_name="reads", on_delete=models.CASCADE)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "activity"], name="one_read_per_note")]


class Attempt(models.Model):
    user = models.ForeignKey(USER, related_name="attempts", on_delete=models.CASCADE)
    exercise = models.ForeignKey(Activity, related_name="attempts", on_delete=models.CASCADE)
    score = models.PositiveSmallIntegerField()
    total = models.PositiveSmallIntegerField()
    seconds = models.PositiveIntegerField(default=0)
    xp_earned = models.PositiveSmallIntegerField(default=0)
    # Graded on the server. Positions of the questions answered wrong, and their topics at that moment (questions are
    # rebuilt when staff edit a quiz, so ids would not last). Empty for custom bundles and older attempts.
    wrong = models.JSONField(default=list, blank=True)
    wrong_topics = models.JSONField(default=list, blank=True)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created"]


class NotificationRead(models.Model):
    user = models.ForeignKey(USER, related_name="notifications_read", on_delete=models.CASCADE)
    notification = models.ForeignKey(Notification, related_name="reads", on_delete=models.CASCADE)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "notification"], name="one_read_per_notification")]


class LessonDone(models.Model):
    user = models.ForeignKey(USER, related_name="lessons_done", on_delete=models.CASCADE)
    lesson = models.ForeignKey(SectionActivity, related_name="done_by", on_delete=models.CASCADE)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "lesson"], name="one_done_per_lesson")]


class VideoProgress(models.Model):
    user = models.ForeignKey(USER, related_name="video_progress", on_delete=models.CASCADE)
    activity = models.ForeignKey(Activity, related_name="progress", on_delete=models.CASCADE)
    percent = models.PositiveSmallIntegerField(default=0)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "activity"], name="one_progress_per_video")]


class QuizAnswer(models.Model):
    """First answer a learner gave to a reel's quick check (XP is awarded once)."""

    user = models.ForeignKey(USER, related_name="quiz_answers", on_delete=models.CASCADE)
    reel = models.ForeignKey(Reel, related_name="quiz_answers", on_delete=models.CASCADE)
    correct = models.BooleanField()
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "reel"], name="one_answer_per_reel")]


class ReelView(models.Model):
    """One watch of a reel: sent by the app when the learner swipes away, leaves the tab or the app.

    A watch shorter than MIN_MS is not stored, so a fast
    scroll past a reel is not a view. `completed` = watched to the end at least once.
    """

    MIN_MS = 1000

    reel = models.ForeignKey(Reel, related_name="views", on_delete=models.CASCADE)
    user = models.ForeignKey(USER, related_name="reel_views", null=True, blank=True, on_delete=models.SET_NULL)
    device = models.CharField(max_length=64, blank=True, help_text="Counts signed-out viewers once each")
    watched_ms = models.PositiveIntegerField()
    duration_ms = models.PositiveIntegerField(default=0)
    completed = models.BooleanField(default=False)
    created = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created"]
        indexes = [models.Index(fields=["reel", "created"])]
