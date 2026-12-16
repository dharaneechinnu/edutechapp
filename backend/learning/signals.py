"""Links, metadata and path steps have no database foreign key (refs.py), so deleting an item removes them here.

A deleted item leaves every path it was a step of, so no student meets a step that can't open."""

from django.db.models import Q
from django.db.models.signals import post_delete
from django.dispatch import receiver

from content.models import Activity, Course, Reel

from .models import ContentLink, ContentMeta, LearningPath, PathStep

KIND_OF = {Course: "course", Activity: "activity", Reel: "reel", LearningPath: "path"}


def links_of(kind, uid):
    return ContentLink.objects.filter(Q(source_kind=kind, source_uid=uid) | Q(target_kind=kind, target_uid=uid))


@receiver(post_delete, sender=Course)
@receiver(post_delete, sender=Activity)
@receiver(post_delete, sender=Reel)
@receiver(post_delete, sender=LearningPath)
def drop_links(sender, instance, **kwargs):
    kind = KIND_OF[sender]
    links_of(kind, instance.uid).delete()
    ContentMeta.objects.filter(kind=kind, uid=instance.uid).delete()
    PathStep.objects.filter(kind=kind, uid=instance.uid).delete()
