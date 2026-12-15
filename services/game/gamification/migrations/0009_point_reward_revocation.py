# ruff: noqa: RUF012

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("gamification", "0008_pointreward_source_key"),
    ]

    operations = [
        migrations.AddField(
            model_name="pointreward",
            name="revoke_reason",
            field=models.CharField(blank=True, max_length=200, null=True),
        ),
        migrations.AddField(
            model_name="pointreward",
            name="revoked_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddConstraint(
            model_name="pointreward",
            constraint=models.CheckConstraint(
                condition=models.Q(
                    models.Q(
                        ("revoke_reason__isnull", True), ("revoked_at__isnull", True)
                    ),
                    models.Q(
                        ("points__gt", 0),
                        ("revoke_reason__isnull", False),
                        ("revoked_at__isnull", False),
                        models.Q(("revoke_reason", ""), _negated=True),
                    ),
                    _connector="OR",
                ),
                name="reward_valid_revocation",
            ),
        ),
    ]
