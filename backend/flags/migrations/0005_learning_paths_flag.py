"""Add the `learning_paths` flag, switched off: paths staff assign in the CMS show in the app once it is on
(docs/learning-paths.md)."""

from django.db import migrations


def add(apps, schema_editor):
    Flag = apps.get_model("flags", "FeatureFlag")
    # get_or_create: a flag someone already made with this key keeps its settings.
    Flag.objects.get_or_create(
        key="learning_paths",
        defaults=dict(name="Learning paths", description="Learning paths assigned to students or cohorts in the CMS", enabled=False, audience="everyone", rollout=100, platforms=[]),
    )


def remove(apps, schema_editor):
    apps.get_model("flags", "FeatureFlag").objects.filter(key="learning_paths").delete()


class Migration(migrations.Migration):
    dependencies = [("flags", "0004_connected_learning_flag")]
    operations = [migrations.RunPython(add, remove)]
