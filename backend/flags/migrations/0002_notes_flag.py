"""Add the `notes` flag, switched off: the standalone Notes list (and the Notes step on Home and in Search) stays hidden
until staff turn it on in the CMS. Notes that are lessons inside a course are not affected."""

from django.db import migrations


def add(apps, schema_editor):
    Flag = apps.get_model("flags", "FeatureFlag")
    # get_or_create: a flag someone already made with this key keeps its settings.
    Flag.objects.get_or_create(
        key="notes",
        defaults=dict(name="Notes", description="Notes list under Courses, the Notes step on Home and notes in Search", enabled=False, audience="everyone", rollout=100, platforms=[]),
    )


def remove(apps, schema_editor):
    apps.get_model("flags", "FeatureFlag").objects.filter(key="notes").delete()


class Migration(migrations.Migration):
    dependencies = [("flags", "0001_initial")]
    operations = [migrations.RunPython(add, remove)]
