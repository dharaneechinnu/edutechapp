from django.db import migrations

# Certificates were removed from the product. Their app is gone, so its tables are dropped here.
TABLES = ["certificates_certificate", "certificates_coursecertificate", "certificates_certificatedesign"]


def drop(apps, schema_editor):
    conn = schema_editor.connection
    existing = set(conn.introspection.table_names())
    with conn.cursor() as cur:
        for table in TABLES:  # the order matters: certificates point to rules, rules to designs
            if table in existing:
                cur.execute(f"DROP TABLE {conn.ops.quote_name(table)}")
        cur.execute("DELETE FROM django_migrations WHERE app = %s", ["certificates"])


class Migration(migrations.Migration):
    dependencies = [("content", "0013_activity_cleanup")]

    operations = [migrations.RunPython(drop, migrations.RunPython.noop)]
