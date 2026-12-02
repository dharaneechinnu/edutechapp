import logging

from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

from engagement.models import LessonDone

log = logging.getLogger(__name__)


@receiver(post_save, sender=LessonDone)
def lesson_done(sender, instance, created, **kwargs):
    if not created:
        return

    def run():
        from .service import course_progress

        try:
            course_progress(instance.user, instance.lesson.module.course)
        except Exception:  # a certificate problem must never undo the learner's progress
            log.exception("certificate check failed for user %s", instance.user_id)

    transaction.on_commit(run)
