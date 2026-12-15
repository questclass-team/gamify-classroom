# ruff: noqa: RUF012

import django.core.validators
import django.db.models.deletion
import django.db.models.functions.text
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("gamification", "0007_group_rule_notes"),
    ]

    operations = [
        migrations.AddField(
            model_name="groupgameconfiguration",
            name="story_name",
            field=models.CharField(blank=True, default="", max_length=60),
        ),
        migrations.AddField(
            model_name="groupgameconfiguration",
            name="story_description",
            field=models.CharField(blank=True, default="", max_length=2000),
        ),
        migrations.CreateModel(
            name="GroupActivity",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("name", models.CharField(max_length=60)),
                (
                    "points",
                    models.IntegerField(
                        validators=[
                            django.core.validators.MinValueValidator(1),
                            django.core.validators.MaxValueValidator(2147483647),
                        ],
                    ),
                ),
                (
                    "configuration",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="activities",
                        to="gamification.groupgameconfiguration",
                    ),
                ),
            ],
            options={
                "ordering": (django.db.models.functions.text.Lower("name"), "id"),
                "constraints": [
                    models.UniqueConstraint(
                        fields=("configuration", "name"),
                        name="unique_group_activity_name",
                    ),
                    models.CheckConstraint(
                        condition=models.Q(
                            ("points__gte", 1), ("points__lte", 2147483647)
                        ),
                        name="group_activity_points_in_range",
                    ),
                ],
            },
        ),
    ]
