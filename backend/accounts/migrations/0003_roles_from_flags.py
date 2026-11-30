from django.db import migrations


def forwards(apps, schema_editor):
    """Existing superusers become Super admins; other existing staff become Admins."""
    User = apps.get_model("accounts", "User")
    User.objects.filter(is_superuser=True, role="").update(role="super_admin")
    User.objects.filter(is_staff=True, is_superuser=False, role="").update(role="admin")


class Migration(migrations.Migration):
    dependencies = [("accounts", "0002_user_created_by_user_must_change_password_user_role")]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
