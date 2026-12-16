"""Links and metadata have no database foreign key (refs.py), so deleting an item removes its links and metadata here."""

from django.db.models import Q
from django.db.models.signals import post_delete
from django.dispatch import receiver

from content.models import Activity, Course, Reel

from .models import ContentLink, ContentMeta

KIND_OF = {Course: "course", Activity: "activity", Reel: "reel"}


def links_of(kind, uid):
    return ContentLink.objects.filter(Q(source_kind=kind, source_uid=uid) | Q(target_kind=kind, target_uid=uid))


@receiver(post_delete, sender=Course)
@receiver(post_delete, sender=Activity)
@receiver(post_delete, sender=Reel)
def drop_links(sender, instance, **kwargs):
    links_of(KIND_OF[sender], instance.uid).delete()
    ContentMeta.objects.filter(kind=KIND_OF[sender], uid=instance.uid).delete()
