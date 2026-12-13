from django.db import migrations


class Migration(migrations.Migration):
    """Interactive (web) activities are gone: custom bundle activities replace them."""

    dependencies = [("bundles", "0005_custombundle_uid_unique"), ("content", "0011_activity_table")]

    operations = [migrations.DeleteModel(name="ActivityBundle")]
