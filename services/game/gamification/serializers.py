from uuid import UUID

from rest_framework import serializers

from .models import (
    ACTIVITY_NAME_MAX_LENGTH,
    BONUS_DESCRIPTION_MAX_LENGTH,
    BONUS_LIMIT_MAX,
    BONUS_NAME_MAX_LENGTH,
    CURRENCY_NAME_MAX_LENGTH,
    MAX_RANKS,
    POINTS_MAX,
    RANK_NAME_MAX_LENGTH,
    RANK_THRESHOLD_MAX,
    REWARD_REASON_MAX_LENGTH,
    REWARD_SOURCE_KEY_MAX_LENGTH,
    RULE_TEXT_MAX_LENGTH,
    STORY_DESCRIPTION_MAX_LENGTH,
    STORY_NAME_MAX_LENGTH,
    Badge,
    BadgeAward,
    Bonus,
    BonusPurchase,
    GroupActivity,
    PointReward,
    Rank,
)
from .services import RANKING_BY_POINTS, RANKING_CRITERIA, StoryInput


class RankSerializer(serializers.ModelSerializer):
    class Meta:
        model = Rank
        fields = ("name", "threshold")


class StrictCharField(serializers.CharField):
    def to_internal_value(self, data: object) -> str:
        if not isinstance(data, str):
            self.fail("invalid")
        return super().to_internal_value(data)


class RuleNoteField(StrictCharField):
    def __init__(self, **kwargs):
        super().__init__(
            max_length=RULE_TEXT_MAX_LENGTH, allow_blank=True, required=False, **kwargs
        )


class RuleNotesSerializer(serializers.Serializer):
    purpose = RuleNoteField()
    consequence = RuleNoteField()


class ConfiguredRankSerializer(serializers.ModelSerializer):
    class Meta:
        model = Rank
        fields = ("name", "threshold", "purpose", "consequence")


class UpdateRankSerializer(RuleNotesSerializer):
    name = serializers.CharField(
        max_length=RANK_NAME_MAX_LENGTH,
        trim_whitespace=True,
    )
    threshold = serializers.IntegerField(
        min_value=0,
        max_value=RANK_THRESHOLD_MAX,
    )


class GroupStorySerializer(serializers.Serializer):
    name = StrictCharField(max_length=STORY_NAME_MAX_LENGTH)
    description = StrictCharField(
        max_length=STORY_DESCRIPTION_MAX_LENGTH, allow_blank=True, default=""
    )


class UpdateGameConfigSerializer(serializers.Serializer):
    currencyName = serializers.CharField(
        source="currency_name",
        max_length=CURRENCY_NAME_MAX_LENGTH,
        trim_whitespace=True,
    )
    currencyPurpose = RuleNoteField(source="currency_purpose")
    currencyConsequence = RuleNoteField(source="currency_consequence")
    ranks = UpdateRankSerializer(many=True)
    story = GroupStorySerializer(required=False, allow_null=True)

    def validate_story(self, value: StoryInput | None) -> StoryInput:
        # Null clears the story; omitting the field leaves it untouched for older clients.
        if value is None:
            return {"name": "", "description": ""}
        return value

    def validate_currencyName(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Currency name is required.")
        return value

    def validate_ranks(self, ranks: list[dict[str, object]]) -> list[dict[str, object]]:
        if len(ranks) > MAX_RANKS:
            raise serializers.ValidationError(
                f"A group can have at most {MAX_RANKS} ranks.",
            )

        names: set[str] = set()
        thresholds: set[int] = set()
        for rank in ranks:
            name = str(rank["name"]).casefold()
            threshold = int(rank["threshold"])
            if name in names:
                raise serializers.ValidationError("Rank names must be unique.")
            if threshold in thresholds:
                raise serializers.ValidationError("Rank thresholds must be unique.")
            names.add(name)
            thresholds.add(threshold)
        return ranks


class CurrencyIconRequestSerializer(serializers.Serializer):
    file = serializers.FileField()


class CurrencyIconResponseSerializer(serializers.Serializer):
    currencyIconUrl = serializers.CharField()


class GroupGameConfigSerializer(serializers.Serializer):
    currencyName = serializers.CharField(source="currency_name")
    currencyIconUrl = serializers.SerializerMethodField(
        method_name="get_currency_icon_url",
    )
    currencyPurpose = serializers.CharField(source="currency_purpose", read_only=True)
    currencyConsequence = serializers.CharField(
        source="currency_consequence", read_only=True
    )
    ranks = ConfiguredRankSerializer(many=True, read_only=True)
    story = GroupStorySerializer(read_only=True, allow_null=True)

    def get_currency_icon_url(self, instance) -> str | None:
        if not instance.currency_icon:
            return None
        return instance.currency_icon.url


class CurrencyRuleSerializer(serializers.Serializer):
    name = serializers.CharField()
    iconUrl = serializers.CharField(source="icon_url", allow_null=True)
    purpose = serializers.CharField()
    consequence = serializers.CharField()


class RankRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Rank
        fields = ("id", "name", "threshold", "purpose", "consequence")


class BadgeRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Badge
        fields = ("id", "name", "icon", "description", "purpose", "consequence")


class BonusRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Bonus
        fields = (
            "id",
            "name",
            "description",
            "price",
            "limit",
            "purpose",
            "consequence",
        )


class GroupRulesSerializer(serializers.Serializer):
    currency = CurrencyRuleSerializer(read_only=True)
    ranks = RankRuleSerializer(many=True, read_only=True)
    badges = BadgeRuleSerializer(many=True, read_only=True)
    bonuses = BonusRuleSerializer(many=True, read_only=True)
    story = GroupStorySerializer(read_only=True, allow_null=True)


class StrictIntegerField(serializers.IntegerField):
    def to_internal_value(self, data: object) -> int:
        if isinstance(data, bool) or not isinstance(data, int):
            self.fail("invalid")

        return data


class AwardPointsSerializer(serializers.Serializer):
    points = StrictIntegerField(min_value=1, max_value=POINTS_MAX)
    reason = serializers.CharField(
        max_length=REWARD_REASON_MAX_LENGTH,
        allow_blank=True,
        default="",
    )


class AwardCoursePointsSerializer(AwardPointsSerializer):
    reason = StrictCharField(max_length=REWARD_REASON_MAX_LENGTH, allow_blank=True)
    sourceKey = StrictCharField(
        source="source_key", max_length=REWARD_SOURCE_KEY_MAX_LENGTH
    )
    awardedBy = StrictCharField(source="awarded_by", max_length=36)

    def validate_awardedBy(self, value: str) -> str:
        if value == "core":
            return value
        try:
            return str(UUID(value))
        except ValueError as exc:
            raise serializers.ValidationError(
                'Expected a teacher UUID or "core".'
            ) from exc


class ActivityRequestSerializer(serializers.Serializer):
    name = StrictCharField(max_length=ACTIVITY_NAME_MAX_LENGTH)
    points = StrictIntegerField(min_value=1, max_value=POINTS_MAX)


class GroupActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = GroupActivity
        fields = ("id", "name", "points")
        read_only_fields = fields


class AwardActivitySerializer(serializers.Serializer):
    studentIds = serializers.ListField(
        child=serializers.UUIDField(), source="student_ids", allow_empty=False
    )

    def validate_studentIds(self, value: list[UUID]) -> list[UUID]:
        if len(set(value)) != len(value):
            raise serializers.ValidationError("Student IDs must be unique.")
        return value


class StudentProgressSerializer(serializers.Serializer):
    groupId = serializers.UUIDField(source="group_id")
    studentId = serializers.UUIDField(source="student_id")
    balance = serializers.IntegerField()
    rank = RankSerializer(allow_null=True, read_only=True)


class RevokeRewardSerializer(serializers.Serializer):
    reason = StrictCharField(max_length=REWARD_REASON_MAX_LENGTH)


class RevokeRewardConflictSerializer(serializers.Serializer):
    detail = serializers.CharField()
    code = serializers.ChoiceField(
        choices=("already_revoked", "purchase", "insufficient_balance")
    )


class RewardHistoryItemSerializer(serializers.ModelSerializer):
    studentId = serializers.UUIDField(source="progress.student_id", read_only=True)
    awardedBy = serializers.CharField(source="awarded_by", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    revokedAt = serializers.DateTimeField(
        source="revoked_at", read_only=True, allow_null=True
    )
    revokeReason = serializers.CharField(
        source="revoke_reason", read_only=True, allow_null=True
    )

    class Meta:
        model = PointReward
        fields = (
            "id",
            "points",
            "reason",
            "studentId",
            "awardedBy",
            "createdAt",
            "revokedAt",
            "revokeReason",
        )
        read_only_fields = ("points", "reason")


class CreateBadgeSerializer(RuleNotesSerializer):
    name = serializers.CharField(
        max_length=40,
    )
    description = serializers.CharField(
        max_length=200,
        allow_blank=True,
        default="",
    )
    icon = serializers.ChoiceField(choices=Badge.Icon.choices, default=Badge.Icon.MEDAL)


class BadgeSerializer(serializers.ModelSerializer):
    groupId = serializers.UUIDField(
        source="group_id",
        read_only=True,
    )
    createdAt = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )

    class Meta:
        model = Badge
        fields = (
            "id",
            "groupId",
            "name",
            "description",
            "purpose",
            "consequence",
            "icon",
            "createdAt",
        )
        read_only_fields = fields


class AwardBadgeSerializer(serializers.Serializer):
    badgeId = StrictIntegerField(min_value=1, max_value=2**63 - 1)


class BadgeAwardSerializer(serializers.ModelSerializer):
    badge = BadgeSerializer(read_only=True)
    badgeId = serializers.IntegerField(
        source="badge_id",
        read_only=True,
    )
    studentId = serializers.UUIDField(
        source="student_id",
        read_only=True,
    )
    awardedBy = serializers.CharField(
        source="awarded_by",
        read_only=True,
    )
    createdAt = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )

    class Meta:
        model = BadgeAward
        fields = (
            "id",
            "badgeId",
            "badge",
            "studentId",
            "awardedBy",
            "createdAt",
        )
        read_only_fields = fields


class StudentGroupStateSerializer(serializers.Serializer):
    groupId = serializers.UUIDField(source="group_id")
    nickname = serializers.CharField(allow_null=True)
    avatar = serializers.CharField(allow_null=True)
    currencyName = serializers.CharField(source="currency_name")
    currencyIconUrl = serializers.CharField(source="currency_icon_url", allow_null=True)
    balance = serializers.IntegerField()
    rank = RankSerializer(allow_null=True, read_only=True)
    nextRank = RankSerializer(source="next_rank", allow_null=True, read_only=True)
    badges = BadgeAwardSerializer(many=True, read_only=True)
    rewards = RewardHistoryItemSerializer(many=True, read_only=True)


class RankingQuerySerializer(serializers.Serializer):
    by = serializers.ChoiceField(choices=RANKING_CRITERIA, default=RANKING_BY_POINTS)


class RankingEntrySerializer(serializers.Serializer):
    position = serializers.IntegerField()
    nickname = serializers.CharField(allow_null=True)
    avatar = serializers.CharField(allow_null=True)
    balance = serializers.IntegerField()
    rank = RankSerializer(allow_null=True, read_only=True)
    badgeCount = serializers.IntegerField(source="badge_count")
    isMe = serializers.BooleanField(source="is_me")


class GroupRankingSerializer(serializers.Serializer):
    groupId = serializers.UUIDField(source="group_id")
    by = serializers.ChoiceField(choices=RANKING_CRITERIA)
    currencyName = serializers.CharField(source="currency_name")
    currencyIconUrl = serializers.CharField(source="currency_icon_url", allow_null=True)
    entries = RankingEntrySerializer(many=True, read_only=True)


class BonusSerializer(serializers.ModelSerializer):
    groupId = serializers.UUIDField(
        source="group_id",
        read_only=True,
    )
    createdAt = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )

    class Meta:
        model = Bonus
        fields = (
            "id",
            "groupId",
            "name",
            "description",
            "purpose",
            "consequence",
            "price",
            "limit",
            "createdAt",
        )
        read_only_fields = fields


class CreateBonusSerializer(RuleNotesSerializer):
    name = serializers.CharField(
        max_length=BONUS_NAME_MAX_LENGTH,
    )
    description = serializers.CharField(
        max_length=BONUS_DESCRIPTION_MAX_LENGTH,
        allow_blank=True,
        default="",
    )
    price = StrictIntegerField(
        min_value=0,
        max_value=POINTS_MAX,
    )
    limit = StrictIntegerField(
        min_value=0,
        max_value=BONUS_LIMIT_MAX,
        allow_null=True,
        default=None,
    )


class PurchaseSerializer(serializers.ModelSerializer):
    bonusId = serializers.IntegerField(source="bonus_id", read_only=True)
    bonusName = serializers.CharField(source="bonus_name", read_only=True)
    purchasedAt = serializers.DateTimeField(source="purchased_at", read_only=True)
    redeemedAt = serializers.DateTimeField(
        source="redeemed_at", read_only=True, allow_null=True
    )

    class Meta:
        model = BonusPurchase
        fields = (
            "id",
            "bonusId",
            "bonusName",
            "price",
            "purchasedAt",
            "redeemedAt",
        )
        read_only_fields = fields


class GroupPurchaseSerializer(PurchaseSerializer):
    """A purchase as the teacher sees it: with the buyer's Core id."""

    studentId = serializers.UUIDField(source="student_id", read_only=True)

    class Meta(PurchaseSerializer.Meta):
        fields = (*PurchaseSerializer.Meta.fields, "studentId")
        read_only_fields = fields


class PurchaseConflictSerializer(serializers.Serializer):
    detail = serializers.CharField()
    code = serializers.ChoiceField(choices=("insufficient_balance", "limit_reached"))
