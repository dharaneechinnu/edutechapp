"""Add the `games` flag, switched on: the Games tab (custom bundle activities marked "Show in Games") takes the
bottom-bar place the Me tab had. Staff can switch it off in the CMS; the activities still work as lessons in their courses."""

from django.db import migrations


def add(apps, schema_editor):
    Flag = apps.get_model("flags", "FeatureFlag")
    # get_or_create: a flag someone already made with this key keeps its settings.
    Flag.objects.get_or_create(
        key="games",
        defaults=dict(name="Games", description="Games tab in the bottom bar: custom bundle activities marked as games", enabled=True, audience="everyone", rollout=100, platforms=[]),
    )


def remove(apps, schema_editor):
    apps.get_model("flags", "FeatureFlag").objects.filter(key="games").delete()


class Migration(migrations.Migration):
    dependencies = [("flags", "0002_notes_flag")]
    operations = [migrations.RunPython(add, remove)]
