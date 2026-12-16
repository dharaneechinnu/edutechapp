"""Add the `ai_suggestions` flag, switched off: the CMS AI assistant and the /mcp/ endpoint stay off until it is on
(docs/ai-content-assistant.md). Only staff ever see this feature."""

from django.db import migrations


def add(apps, schema_editor):
    Flag = apps.get_model("flags", "FeatureFlag")
    # get_or_create: a flag someone already made with this key keeps its settings.
    Flag.objects.get_or_create(
        key="ai_suggestions",
        defaults=dict(name="AI suggestions", description="AI suggestions for staff in the CMS (subject and tags, next steps, draft paths) and the /mcp/ endpoint", enabled=False, audience="everyone", rollout=100, platforms=[]),
    )


def remove(apps, schema_editor):
    apps.get_model("flags", "FeatureFlag").objects.filter(key="ai_suggestions").delete()


class Migration(migrations.Migration):
    dependencies = [("flags", "0005_learning_paths_flag")]
    operations = [migrations.RunPython(add, remove)]
