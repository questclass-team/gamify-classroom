from uuid import uuid4

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower

CURRENCY_NAME_MAX_LENGTH = 30
RANK_NAME_MAX_LENGTH = 40
RANK_THRESHOLD_MAX = 1_000_000
MAX_RANKS = 20
CURRENCY_ICON_MAX_BYTES = 256 * 1024
CURRENCY_ICON_CONTENT_TYPES = frozenset({"image/png", "image/gif", "image/webp"})
REWARD_REASON_MAX_LENGTH = 200
REWARD_SOURCE_KEY_MAX_LENGTH = 200
# PostgreSQL's integer range also applies when developing locally with SQLite.
POINTS_MAX = 2**31 - 1
BONUS_NAME_MAX_LENGTH = 40
BONUS_DESCRIPTION_MAX_LENGTH = 200
BONUS_LIMIT_MAX = 10_000
RULE_TEXT_MAX_LENGTH = 300
STORY_NAME_MAX_LENGTH = 60
STORY_DESCRIPTION_MAX_LENGTH = 2000
ACTIVITY_NAME_MAX_LENGTH = 60
MAX_ACTIVITIES = 20


class GameEvent(models.Model):
    class Kind(models.TextChoices):
        REWARD_GRANTED = "reward_granted", "Przyznanie punktów"
        REWARD_REVOKED = "reward_revoked", "Cofnięcie punktów"
        BADGE_AWARDED = "badge_awarded", "Przyznanie odznaki"
        BADGE_REVOKED = "badge_revoked", "Cofnięcie odznaki"
        BONUS_PURCHASED = "bonus_purchased", "Zakup bonusu"
        BONUS_REDEEMED = "bonus_redeemed", "Realizacja bonusu"
        CONFIG_CHANGED = "game_config_changed", "Zmiana konfiguracji"

    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    at = models.DateTimeField(auto_now_add=True)
    type = models.CharField(max_length=32, choices=Kind)
    actor_login = models.CharField(max_length=64, null=True)
    group_id = models.CharField(max_length=100)
    details = models.JSONField(default=dict)

    class Meta:
        ordering = ("-at", "-id")
        indexes = [  # noqa: RUF012
            models.Index(fields=["-at", "-id"], name="game_event_time_idx"),
            models.Index(fields=["type", "-at"], name="game_event_type_idx"),
        ]


class GroupGameConfiguration(models.Model):
    group_id = models.CharField(max_length=100, unique=True)
    currency_name = models.CharField(
        max_length=CURRENCY_NAME_MAX_LENGTH,
        default="Punkty",
    )
    currency_purpose = models.CharField(
        max_length=RULE_TEXT_MAX_LENGTH, blank=True, default=""
    )
    currency_consequence = models.CharField(
        max_length=RULE_TEXT_MAX_LENGTH, blank=True, default=""
    )
    currency_icon = models.FileField(
        upload_to="currency-icons/%Y/%m/",
        null=True,
        blank=True,
    )
    story_name = models.CharField(
        max_length=STORY_NAME_MAX_LENGTH, blank=True, default=""
    )
    story_description = models.CharField(
        max_length=STORY_DESCRIPTION_MAX_LENGTH, blank=True, default=""
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
    )
    updated_at = models.DateTimeField(
        auto_now=True,
    )

    def __str__(self) -> str:
        return f"Configuration for group {self.group_id}"

    @property
    def story(self) -> dict[str, str] | None:
        if not self.story_name:
            return None
        return {"name": self.story_name, "description": self.story_description}


class GroupActivity(models.Model):
    configuration = models.ForeignKey(
        GroupGameConfiguration,
        on_delete=models.CASCADE,
        related_name="activities",
    )
    name = models.CharField(max_length=ACTIVITY_NAME_MAX_LENGTH)
    points = models.IntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(POINTS_MAX)],
    )

    class Meta:
        ordering = (Lower("name"), "id")
        constraints = [  # noqa: RUF012
            models.UniqueConstraint(
                fields=("configuration", "name"),
                name="unique_group_activity_name",
            ),
            models.CheckConstraint(
                condition=Q(points__gte=1, points__lte=POINTS_MAX),
                name="group_activity_points_in_range",
            ),
        ]


class Rank(models.Model):
    configuration = models.ForeignKey(
        GroupGameConfiguration,
        on_delete=models.CASCADE,
        related_name="ranks",
    )
    name = models.CharField(
        max_length=RANK_NAME_MAX_LENGTH,
    )
    threshold = models.IntegerField(
        validators=[
            MinValueValidator(0),
            MaxValueValidator(RANK_THRESHOLD_MAX),
        ],
    )
    purpose = models.CharField(max_length=RULE_TEXT_MAX_LENGTH, blank=True, default="")
    consequence = models.CharField(
        max_length=RULE_TEXT_MAX_LENGTH, blank=True, default=""
    )

    class Meta:
        ordering = ("threshold", "id")
        constraints = [  # noqa: RUF012
            models.UniqueConstraint(
                fields=("configuration", "threshold"),
                name="unique_rank_threshold_per_configuration",
            ),
            models.UniqueConstraint(
                fields=("configuration", "name"),
                name="unique_rank_name_per_configuration",
            ),
            models.CheckConstraint(
                condition=(Q(threshold__gte=0) & Q(threshold__lte=RANK_THRESHOLD_MAX)),
                name="rank_threshold_between_0_and_1000000",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.threshold})"


class StudentProgress(models.Model):
    group_id = models.CharField(max_length=100)
    student_id = models.CharField(max_length=100)
    balance = models.IntegerField(
        default=0,
        validators=[
            MinValueValidator(0),
        ],
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
    )
    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        constraints = [  # noqa: RUF012
            models.UniqueConstraint(
                fields=("group_id", "student_id"),
                name="unique_student_progress_per_group",
            ),
            models.CheckConstraint(
                condition=Q(balance__gte=0),
                name="student_balance_not_negative",
            ),
        ]

    def __str__(self) -> str:
        return f"Progress for student {self.student_id}"


class PointReward(models.Model):
    progress = models.ForeignKey(
        StudentProgress,
        on_delete=models.CASCADE,
        related_name="rewards",
    )
    # Awards are positive (AwardPointsSerializer checks it); a bonus purchase is saved as a
    # negative entry of the price (0 for a free bonus), so every balance change is in history.
    points = models.IntegerField(
        validators=[
            MinValueValidator(-POINTS_MAX),
            MaxValueValidator(POINTS_MAX),
        ],
    )
    reason = models.CharField(
        max_length=REWARD_REASON_MAX_LENGTH,
        blank=True,
    )
    awarded_by = models.CharField(
        max_length=100,
    )
    source_key = models.CharField(
        max_length=REWARD_SOURCE_KEY_MAX_LENGTH,
        unique=True,
        null=True,
        blank=True,
    )
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoke_reason = models.CharField(
        max_length=REWARD_REASON_MAX_LENGTH, null=True, blank=True
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    class Meta:
        ordering = ("-created_at", "-id")
        constraints = [  # noqa: RUF012
            models.CheckConstraint(
                condition=Q(points__gte=-POINTS_MAX, points__lte=POINTS_MAX),
                name="reward_points_in_range",
            ),
            models.CheckConstraint(
                condition=Q(revoked_at__isnull=True, revoke_reason__isnull=True)
                | (
                    Q(
                        points__gt=0,
                        revoked_at__isnull=False,
                        revoke_reason__isnull=False,
                    )
                    & ~Q(revoke_reason="")
                ),
                name="reward_valid_revocation",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.points} points for {self.progress.student_id}"


class Badge(models.Model):
    class Icon(models.TextChoices):
        MEDAL = "medal", "Medal"
        STAR = "star", "Star"
        TROPHY = "trophy", "Trophy"

    group_id = models.CharField(max_length=100)
    name = models.CharField(
        max_length=40,
    )
    description = models.CharField(
        max_length=200,
        blank=True,
    )
    icon = models.CharField(max_length=10, choices=Icon, default=Icon.MEDAL)
    purpose = models.CharField(max_length=RULE_TEXT_MAX_LENGTH, blank=True, default="")
    consequence = models.CharField(
        max_length=RULE_TEXT_MAX_LENGTH, blank=True, default=""
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    def __str__(self) -> str:
        return f"{self.name} badge for group {self.group_id}"


class BadgeAward(models.Model):
    badge = models.ForeignKey(Badge, on_delete=models.CASCADE, related_name="awards")
    student_id = models.CharField(max_length=100)
    awarded_by = models.CharField(
        max_length=100,
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
    )
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [  # noqa: RUF012
            models.UniqueConstraint(
                fields=("badge", "student_id"),
                condition=Q(revoked_at__isnull=True),
                name="unique_active_student_badge",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.badge.name} badge for student: {self.student_id}"


class Bonus(models.Model):
    group_id = models.CharField(max_length=100, db_index=True)
    name = models.CharField(max_length=BONUS_NAME_MAX_LENGTH)
    description = models.CharField(
        max_length=BONUS_DESCRIPTION_MAX_LENGTH,
        blank=True,
    )
    purpose = models.CharField(max_length=RULE_TEXT_MAX_LENGTH, blank=True, default="")
    consequence = models.CharField(
        max_length=RULE_TEXT_MAX_LENGTH, blank=True, default=""
    )
    price = models.IntegerField(
        validators=[
            MinValueValidator(0),
            MaxValueValidator(POINTS_MAX),
        ],
    )
    limit = models.IntegerField(
        null=True,
        blank=True,
        default=None,
        validators=[
            MinValueValidator(0),
            MaxValueValidator(BONUS_LIMIT_MAX),
        ],
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
    )
    archived_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [  # noqa: RUF012
            models.CheckConstraint(
                condition=Q(price__gte=0, price__lte=POINTS_MAX),
                name="bonus_price_in_range",
            ),
            models.CheckConstraint(
                condition=Q(limit__isnull=True)
                | Q(limit__gte=0, limit__lte=BONUS_LIMIT_MAX),
                name="bonus_limit_null_or_in_range",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.name} bonus for group {self.group_id}"


class BonusPurchase(models.Model):
    """A student's purchase of a bonus (FR-25) and its redemption by the teacher (FR-26).

    The name and price are copied from the bonus at purchase time, so later edits or the
    archiving of the bonus leave the history as it was. `reward` is the negative history entry
    written in the same transaction.
    """

    bonus = models.ForeignKey(
        Bonus,
        on_delete=models.PROTECT,
        related_name="purchases",
    )
    group_id = models.CharField(max_length=100, db_index=True)
    student_id = models.CharField(max_length=100)
    bonus_name = models.CharField(max_length=BONUS_NAME_MAX_LENGTH)
    price = models.IntegerField(
        validators=[
            MinValueValidator(0),
            MaxValueValidator(POINTS_MAX),
        ],
    )
    reward = models.OneToOneField(
        PointReward,
        on_delete=models.PROTECT,
        related_name="purchase",
    )
    purchased_at = models.DateTimeField(
        auto_now_add=True,
    )
    redeemed_at = models.DateTimeField(null=True, blank=True)
    redeemed_by = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ("-purchased_at", "-id")
        indexes = [  # noqa: RUF012
            models.Index(
                fields=("group_id", "student_id"),
                name="purchase_group_student_idx",
            ),
        ]
        constraints = [  # noqa: RUF012
            models.CheckConstraint(
                condition=Q(price__gte=0, price__lte=POINTS_MAX),
                name="purchase_price_in_range",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.bonus_name} bought by {self.student_id}"
