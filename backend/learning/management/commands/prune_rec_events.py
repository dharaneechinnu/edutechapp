"""Keep suggestion events for a limited time (default 180 days).

Older RecEvent rows are added to the daily totals (RecDaily.opened / completed) and then deleted, so the numbers in
the CMS stay right while no per-student row is kept for longer than needed. Safe to run every day:

    python manage.py prune_rec_events            # keep 180 days
    python manage.py prune_rec_events --days 90
"""

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Count, F
from django.db.models.functions import TruncDate
from django.utils import timezone

from learning.models import RecDaily, RecEvent


class Command(BaseCommand):
    help = "Fold suggestion events older than --days into daily totals and delete them."

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=180)

    def handle(self, *args, days, **opts):
        if days < 1:
            self.stderr.write("--days must be 1 or more.")
            return
        cutoff = timezone.now() - timedelta(days=days)
        old = RecEvent.objects.filter(created__lt=cutoff)
        groups = old.exclude(link=None).annotate(day=TruncDate("created")).values("day", "link_id", "surface", "event").annotate(n=Count("id"))
        folded = 0
        with transaction.atomic():
            for g in groups:
                daily, _ = RecDaily.objects.get_or_create(date=g["day"], link_id=g["link_id"], surface=g["surface"])
                RecDaily.objects.filter(pk=daily.pk).update(**{g["event"]: F(g["event"]) + g["n"]})
                folded += g["n"]
            deleted, _ = old.delete()
        self.stdout.write(f"Folded {folded} events into daily totals; deleted {deleted} rows older than {days} days.")
