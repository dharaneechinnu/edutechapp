"""Add the `connected_learning` flag, switched off: next-step suggestions in the app (links staff add in the CMS).
Staff can build links first and switch it on for testers, then everyone (docs/connected-learning.md)."""

from django.db import migrations


def add(apps, schema_editor):
    Flag = apps.get_model("flags", "FeatureFlag")
    # get_or_create: a flag someone already made with this key keeps its settings.
    Flag.objects.get_or_create(
        key="connected_learning",
        defaults=dict(name="Connected learning", description="Next-step suggestions after reels, lessons, quizzes and courses, from links set in the CMS", enabled=False, audience="everyone", rollout=100, platforms=[]),
    )


def remove(apps, schema_editor):
    apps.get_model("flags", "FeatureFlag").objects.filter(key="connected_learning").delete()


class Migration(migrations.Migration):
    dependencies = [("flags", "0003_games_flag")]
    operations = [migrations.RunPython(add, remove)]
