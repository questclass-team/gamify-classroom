# ruff: noqa: RUF012

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("gamification", "0007_group_rule_notes"),
    ]

    operations = [
        migrations.AddField(
            model_name="pointreward",
            name="source_key",
            field=models.CharField(blank=True, max_length=200, null=True, unique=True),
        ),
    ]
