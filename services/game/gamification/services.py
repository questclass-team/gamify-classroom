from typing import NotRequired, TypedDict, Unpack
from uuid import UUID

from django.core.files.uploadedfile import UploadedFile
from django.db import transaction
from django.db.models import Count, QuerySet
from django.utils import timezone

from common.core_client import RosterMember

from .models import (
    CURRENCY_ICON_CONTENT_TYPES,
    CURRENCY_ICON_MAX_BYTES,
    MAX_ACTIVITIES,
    POINTS_MAX,
    Badge,
    BadgeAward,
    Bonus,
    BonusPurchase,
    GameEvent,
    GroupActivity,
    GroupGameConfiguration,
    PointReward,
    Rank,
    StudentProgress,
)


def _record(
    kind: GameEvent.Kind, group_id: UUID, actor_login: str | None, **details: int | str
) -> None:
    # Called inside the business transaction. Never copy free text or student IDs.
    GameEvent.objects.create(
        type=kind, group_id=str(group_id), actor_login=actor_login, details=details
    )


def _config_changed(group_id: UUID, actor_login: str | None, action: str) -> None:
    _record(GameEvent.Kind.CONFIG_CHANGED, group_id, actor_login, action=action)


class CurrencyIconError(ValueError):
    pass


class BalanceLimitError(Exception):
    pass


class RewardSourceConflictError(Exception):
    pass


class ActivityNotFoundError(Exception):
    pass


class ActivityNameExistsError(Exception):
    pass


class ActivityLimitReachedError(Exception):
    pass


class RewardNotFoundError(Exception):
    pass


class RewardAlreadyRevokedError(Exception):
    pass


class PurchaseNotRevocableError(Exception):
    pass


class BadgeNotFoundError(Exception):
    pass


class BonusNotFoundError(Exception):
    pass


class BadgeAwardNotFoundError(Exception):
    pass


class InsufficientBalanceError(Exception):
    pass


class PurchaseLimitReachedError(Exception):
    pass


class PurchaseNotFoundError(Exception):
    pass


class BadgeAlreadyAwardedError(Exception):
    pass


class RankInput(TypedDict):
    name: str
    threshold: int
    purpose: NotRequired[str]
    consequence: NotRequired[str]


class StoryInput(TypedDict):
    name: str
    description: str


def get_group_game_config(*, group_id: UUID) -> GroupGameConfiguration:
    configuration, _ = GroupGameConfiguration.objects.get_or_create(
        group_id=str(group_id)
    )
    return configuration


def _lock_group_game_config(group_id: UUID) -> GroupGameConfiguration:
    configuration, _ = GroupGameConfiguration.objects.select_for_update().get_or_create(
        group_id=str(group_id)
    )
    return configuration


@transaction.atomic
def update_group_game_config(
    *,
    group_id: UUID,
    currency_name: str,
    ranks: list[RankInput],
    currency_purpose: str | None = None,
    currency_consequence: str | None = None,
    story: StoryInput | None = None,
    actor_login: str | None = None,
) -> GroupGameConfiguration:
    configuration = _lock_group_game_config(group_id)
    before = (
        configuration.currency_name,
        configuration.currency_purpose,
        configuration.currency_consequence,
        configuration.story,
    )
    configuration.currency_name = currency_name
    fields = ["currency_name", "updated_at"]
    if currency_purpose is not None:
        configuration.currency_purpose = currency_purpose
        fields.append("currency_purpose")
    if currency_consequence is not None:
        configuration.currency_consequence = currency_consequence
        fields.append("currency_consequence")
    if story is not None:
        configuration.story_name = story["name"]
        configuration.story_description = story["description"]
        fields.extend(("story_name", "story_description"))
    configuration.save(update_fields=fields)

    # The current API identifies a rank by its name and threshold, not by a client-supplied ID.
    existing = {(rank.name, rank.threshold): rank for rank in configuration.ranks.all()}
    new_ranks: list[Rank] = []
    updated_ranks: list[Rank] = []
    for data in ranks:
        rank = existing.pop((data["name"], data["threshold"]), None)
        if rank is None:
            new_ranks.append(Rank(configuration=configuration, **data))
        elif "purpose" in data or "consequence" in data:
            purpose = data.get("purpose", rank.purpose)
            consequence = data.get("consequence", rank.consequence)
            if (rank.purpose, rank.consequence) != (purpose, consequence):
                rank.purpose, rank.consequence = purpose, consequence
                updated_ranks.append(rank)

    if existing:
        configuration.ranks.filter(
            pk__in=[rank.pk for rank in existing.values()]
        ).delete()
    if updated_ranks:
        Rank.objects.bulk_update(updated_ranks, fields=("purpose", "consequence"))
    if new_ranks:
        Rank.objects.bulk_create(new_ranks)
    after = (
        configuration.currency_name,
        configuration.currency_purpose,
        configuration.currency_consequence,
        configuration.story,
    )
    if before != after or existing or new_ranks or updated_ranks:
        _config_changed(group_id, actor_login, "rules_updated")
    return configuration


@transaction.atomic
def upload_currency_icon(
    *, group_id: UUID, uploaded_file: UploadedFile, actor_login: str | None = None
) -> str:
    if uploaded_file.content_type not in CURRENCY_ICON_CONTENT_TYPES:
        raise CurrencyIconError("Icon must be PNG, GIF or WebP.")
    if uploaded_file.size > CURRENCY_ICON_MAX_BYTES:
        raise CurrencyIconError("Icon must not exceed 256 KB.")

    configuration = get_group_game_config(group_id=group_id)
    if configuration.currency_icon:
        configuration.currency_icon.delete(save=False)
    configuration.currency_icon.save(uploaded_file.name, uploaded_file, save=True)
    if not configuration.currency_icon:
        raise CurrencyIconError("Icon could not be stored.")
    _config_changed(group_id, actor_login, "icon_uploaded")
    return configuration.currency_icon.url


@transaction.atomic
def delete_currency_icon(*, group_id: UUID, actor_login: str | None = None) -> None:
    configuration = (
        GroupGameConfiguration.objects.select_for_update()
        .filter(group_id=str(group_id))
        .first()
    )
    if configuration is not None and configuration.currency_icon:
        configuration.currency_icon.delete(save=True)
        _config_changed(group_id, actor_login, "icon_removed")


def calculate_rank(group_id: UUID, balance: int) -> Rank | None:
    return (
        Rank.objects.filter(
            configuration__group_id=str(group_id), threshold__lte=balance
        )
        .order_by("-threshold")
        .first()
    )


def get_student_progress(
    *,
    group_id: UUID,
    student_id: UUID,
) -> dict[str, UUID | int | Rank | None]:
    balance = (
        StudentProgress.objects.filter(
            group_id=str(group_id), student_id=str(student_id)
        )
        .values_list("balance", flat=True)
        .first()
    ) or 0

    return {
        "group_id": group_id,
        "student_id": student_id,
        "balance": balance,
        "rank": calculate_rank(group_id, balance),
    }


def get_reward_history(
    *,
    group_id: UUID,
    student_id: UUID,
) -> QuerySet[PointReward]:
    return PointReward.objects.select_related("progress").filter(
        progress__group_id=str(group_id),
        progress__student_id=str(student_id),
    )


def _lock_student_progress(group_id: UUID, student_id: UUID) -> StudentProgress:
    progress, _ = StudentProgress.objects.select_for_update().get_or_create(
        group_id=str(group_id),
        student_id=str(student_id),
    )
    return progress


def _add_to_balance(progress: StudentProgress, points: int) -> None:
    new_balance = progress.balance + points
    if new_balance < 0:
        raise InsufficientBalanceError
    if new_balance > POINTS_MAX:
        raise BalanceLimitError

    progress.balance = new_balance
    progress.save(update_fields=("balance", "updated_at"))


@transaction.atomic
def revoke_reward(
    *,
    group_id: UUID,
    student_id: UUID,
    reward_id: int,
    reason: str,
    actor_login: str | None = None,
) -> PointReward:
    # Lock the same balance as purchases and awards before checking the reward.
    try:
        progress = StudentProgress.objects.select_for_update().get(
            group_id=str(group_id), student_id=str(student_id)
        )
        reward = PointReward.objects.get(pk=reward_id, progress=progress)
    except (StudentProgress.DoesNotExist, PointReward.DoesNotExist) as exc:
        raise RewardNotFoundError from exc

    if reward.revoked_at is not None:
        raise RewardAlreadyRevokedError
    if reward.points <= 0:  # Includes free purchases.
        raise PurchaseNotRevocableError

    _add_to_balance(progress, -reward.points)
    reward.revoked_at = timezone.now()
    reward.revoke_reason = reason
    reward.save(update_fields=("revoked_at", "revoke_reason"))
    _record(GameEvent.Kind.REWARD_REVOKED, group_id, actor_login, points=reward.points)
    return reward


@transaction.atomic
def award_points(
    *,
    group_id: UUID,
    student_id: UUID,
    points: int,
    reason: str,
    awarded_by: str,
    actor_login: str | None = None,
) -> PointReward:
    progress = _lock_student_progress(group_id, student_id)
    _add_to_balance(progress, points)
    reward = PointReward.objects.create(
        progress=progress,
        points=points,
        reason=reason,
        awarded_by=awarded_by,
    )
    _record(GameEvent.Kind.REWARD_GRANTED, group_id, actor_login, points=points)
    return reward


@transaction.atomic
def award_course_points(
    *,
    group_id: UUID,
    student_id: UUID,
    points: int,
    reason: str,
    source_key: str,
    awarded_by: str,
) -> tuple[PointReward, bool]:
    progress = _lock_student_progress(group_id, student_id)
    # Resolve retries before checking the balance: the original award may have filled it.
    reward, created = PointReward.objects.get_or_create(
        source_key=source_key,
        defaults={
            "progress": progress,
            "points": points,
            "reason": reason,
            "awarded_by": awarded_by,
        },
    )
    if created:
        _add_to_balance(progress, points)
        _record(
            GameEvent.Kind.REWARD_GRANTED, group_id, None, points=points, source="core"
        )
    elif (reward.progress_id, reward.points, reward.reason, reward.awarded_by) != (
        progress.pk,
        points,
        reason,
        awarded_by,
    ):
        raise RewardSourceConflictError
    return reward, created


def list_group_activities(*, group_id: UUID) -> QuerySet[GroupActivity]:
    return GroupActivity.objects.filter(configuration__group_id=str(group_id))


def _get_activity(
    activities: QuerySet[GroupActivity], activity_id: int
) -> GroupActivity:
    try:
        return activities.get(pk=activity_id)
    except GroupActivity.DoesNotExist as exc:
        raise ActivityNotFoundError from exc


def _ensure_activity_name_available(
    activities: QuerySet[GroupActivity], name: str
) -> None:
    # Callers lock the group configuration before checking, so this also works
    # for concurrent writes and does not rely on the database's Unicode collation.
    name_key = name.casefold()
    existing = activities.order_by().values_list("name", flat=True)
    if any(saved_name.casefold() == name_key for saved_name in existing):
        raise ActivityNameExistsError


@transaction.atomic
def create_activity(
    *, group_id: UUID, name: str, points: int, actor_login: str | None = None
) -> GroupActivity:
    configuration = _lock_group_game_config(group_id)
    activities = configuration.activities.all()
    if activities.count() >= MAX_ACTIVITIES:
        raise ActivityLimitReachedError
    _ensure_activity_name_available(activities, name)
    activity = configuration.activities.create(name=name, points=points)
    _config_changed(group_id, actor_login, "activity_created")
    return activity


@transaction.atomic
def update_activity(
    *,
    group_id: UUID,
    activity_id: int,
    name: str,
    points: int,
    actor_login: str | None = None,
) -> GroupActivity:
    configuration = _lock_group_game_config(group_id)
    activities = configuration.activities.all()
    activity = _get_activity(activities, activity_id)
    if (activity.name, activity.points) == (name, points):
        return activity
    _ensure_activity_name_available(activities.exclude(pk=activity.pk), name)
    activity.name = name
    activity.points = points
    activity.save(update_fields=("name", "points"))
    _config_changed(group_id, actor_login, "activity_updated")
    return activity


@transaction.atomic
def delete_activity(
    *, group_id: UUID, activity_id: int, actor_login: str | None = None
) -> None:
    configuration = _lock_group_game_config(group_id)
    _get_activity(configuration.activities.all(), activity_id).delete()
    _config_changed(group_id, actor_login, "activity_deleted")


@transaction.atomic
def award_activity(
    *,
    group_id: UUID,
    activity_id: int,
    student_ids: list[UUID],
    awarded_by: str,
    actor_login: str | None = None,
) -> list[PointReward]:
    activity = _get_activity(list_group_activities(group_id=group_id), activity_id)
    # Lock balances in the same order even when two batches list students differently.
    rewards = {
        student_id: award_points(
            group_id=group_id,
            student_id=student_id,
            points=activity.points,
            reason=activity.name,
            awarded_by=awarded_by,
            actor_login=actor_login,
        )
        for student_id in sorted(student_ids)
    }
    return [rewards[student_id] for student_id in student_ids]


@transaction.atomic
def create_badge(
    *,
    group_id: UUID,
    name: str,
    description: str,
    icon: str,
    purpose: str = "",
    consequence: str = "",
    actor_login: str | None = None,
) -> Badge:
    badge = Badge.objects.create(
        group_id=str(group_id),
        name=name,
        description=description,
        icon=icon,
        purpose=purpose,
        consequence=consequence,
    )
    _config_changed(group_id, actor_login, "badge_created")
    return badge


def list_group_badges(*, group_id: UUID) -> QuerySet[Badge]:
    return Badge.objects.filter(group_id=str(group_id)).order_by("created_at", "id")


def get_badge(*, group_id: UUID, badge_id: int) -> Badge:
    try:
        return Badge.objects.get(pk=badge_id, group_id=str(group_id))
    except Badge.DoesNotExist as exc:
        raise BadgeNotFoundError from exc


@transaction.atomic
def update_badge(
    *,
    group_id: UUID,
    badge_id: int,
    name: str | None = None,
    description: str | None = None,
    icon: str | None = None,
    purpose: str | None = None,
    consequence: str | None = None,
    actor_login: str | None = None,
) -> Badge:
    badge = get_badge(group_id=group_id, badge_id=badge_id)
    changes = {
        field: value
        for field, value in (
            ("name", name),
            ("description", description),
            ("icon", icon),
            ("purpose", purpose),
            ("consequence", consequence),
        )
        if value is not None and value != getattr(badge, field)
    }
    if changes:
        for field, value in changes.items():
            setattr(badge, field, value)
        badge.save(update_fields=changes.keys())
        _config_changed(group_id, actor_login, "badge_updated")
    return badge


@transaction.atomic
def award_badge(
    *,
    group_id: UUID,
    badge_id: int,
    student_id: UUID,
    awarded_by: str,
    actor_login: str | None = None,
) -> BadgeAward:
    badge = get_badge(group_id=group_id, badge_id=badge_id)
    award, created = BadgeAward.objects.get_or_create(
        badge=badge,
        student_id=str(student_id),
        revoked_at__isnull=True,
        defaults={
            "awarded_by": awarded_by,
        },
    )

    if not created:
        raise BadgeAlreadyAwardedError

    _record(GameEvent.Kind.BADGE_AWARDED, group_id, actor_login, badgeId=badge_id)
    return award


def list_student_badges(
    *,
    group_id: UUID,
    student_id: UUID,
) -> QuerySet[BadgeAward]:
    return (
        BadgeAward.objects.select_related("badge")
        .filter(
            badge__group_id=str(group_id),
            student_id=str(student_id),
            revoked_at__isnull=True,
        )
        .order_by("-created_at", "-id")
    )


@transaction.atomic
def revoke_badge(
    *, group_id: UUID, student_id: UUID, award_id: int, actor_login: str | None = None
) -> None:
    awards = BadgeAward.objects.filter(
        pk=award_id,
        badge__group_id=str(group_id),
        student_id=str(student_id),
    )
    updated = BadgeAward.objects.filter(
        pk__in=awards.values("pk"), revoked_at__isnull=True
    ).update(revoked_at=timezone.now())
    if not updated and not awards.exists():
        raise BadgeAwardNotFoundError
    if updated:
        _record(
            GameEvent.Kind.BADGE_REVOKED,
            group_id,
            actor_login,
            badgeId=awards.values_list("badge_id", flat=True).get(),
        )


RANKING_BY_POINTS = "points"
RANKING_BY_BADGES = "badges"
RANKING_CRITERIA = (RANKING_BY_POINTS, RANKING_BY_BADGES)


def rank_for_balance(ranks: list[Rank], balance: int) -> Rank | None:
    """Highest rank reached; ``ranks`` must be sorted by threshold ascending."""
    reached = [rank for rank in ranks if rank.threshold <= balance]
    return reached[-1] if reached else None


def _next_rank_for_balance(ranks: list[Rank], balance: int) -> Rank | None:
    """Lowest rank not reached yet; ``ranks`` must be sorted by threshold ascending."""
    return next((rank for rank in ranks if rank.threshold > balance), None)


def _currency_icon_url(configuration: GroupGameConfiguration) -> str | None:
    return configuration.currency_icon.url if configuration.currency_icon else None


def get_group_rules(*, group_id: UUID) -> dict[str, object]:
    configuration = GroupGameConfiguration.objects.filter(
        group_id=str(group_id)
    ).first()
    ranks = configuration.ranks.all() if configuration else []
    if configuration is None:
        configuration = GroupGameConfiguration(group_id=str(group_id))

    return {
        "currency": {
            "name": configuration.currency_name,
            "icon_url": _currency_icon_url(configuration),
            "purpose": configuration.currency_purpose,
            "consequence": configuration.currency_consequence,
        },
        "ranks": ranks,
        "badges": list_group_badges(group_id=group_id),
        "bonuses": list_group_bonuses(group_id=group_id),
        "story": configuration.story,
    }


def get_student_group_state(
    *,
    group_id: UUID,
    student_id: UUID,
    nickname: str | None,
    avatar: str | None,
) -> dict[str, object]:
    configuration = get_group_game_config(group_id=group_id)
    ranks = list(configuration.ranks.order_by("threshold", "id"))
    balance = (
        StudentProgress.objects.filter(
            group_id=str(group_id), student_id=str(student_id)
        )
        .values_list("balance", flat=True)
        .first()
    ) or 0

    return {
        "group_id": group_id,
        "nickname": nickname,
        "avatar": avatar,
        "currency_name": configuration.currency_name,
        "currency_icon_url": _currency_icon_url(configuration),
        "balance": balance,
        "rank": rank_for_balance(ranks, balance),
        "next_rank": _next_rank_for_balance(ranks, balance),
        "badges": list_student_badges(group_id=group_id, student_id=student_id),
        "rewards": get_reward_history(group_id=group_id, student_id=student_id),
    }


class RankedStudent(TypedDict):
    student_id: str
    position: int
    nickname: str | None
    avatar: str | None
    balance: int
    rank: Rank | None
    badge_count: int


def build_ranking_entries(
    *,
    group_id: UUID,
    roster: list[RosterMember],
    ranks: list[Rank],
    by: str,
) -> list[RankedStudent]:
    balances = dict(
        StudentProgress.objects.filter(group_id=str(group_id)).values_list(
            "student_id",
            "balance",
        ),
    )
    badge_counts = dict(
        BadgeAward.objects.filter(
            badge__group_id=str(group_id),
            revoked_at__isnull=True,
        )
        .values("student_id")
        .annotate(count=Count("id"))
        .values_list("student_id", "count"),
    )

    rows = [
        {
            "student_id": member.student_id,
            "nickname": member.nickname,
            "avatar": member.avatar,
            "balance": balances.get(member.student_id, 0),
            "badge_count": badge_counts.get(member.student_id, 0),
        }
        for member in roster
    ]
    primary, secondary = (
        ("balance", "badge_count")
        if by == RANKING_BY_POINTS
        else ("badge_count", "balance")
    )
    rows.sort(
        key=lambda row: (
            -row[primary],
            -row[secondary],
            row["nickname"] is None,
            (row["nickname"] or "").casefold(),
            row["student_id"],
        ),
    )

    entries: list[RankedStudent] = []
    position = 0
    for index, row in enumerate(rows):
        if index == 0 or row[primary] != rows[index - 1][primary]:
            position = index + 1
        entries.append(
            {
                "student_id": row["student_id"],
                "position": position,
                "nickname": row["nickname"],
                "avatar": row["avatar"],
                "balance": row["balance"],
                "rank": rank_for_balance(ranks, row["balance"]),
                "badge_count": row["badge_count"],
            },
        )

    return entries


def get_group_ranking(
    *,
    group_id: UUID,
    roster: list[RosterMember],
    by: str,
    viewer_id: str | None,
) -> dict[str, object]:
    configuration = get_group_game_config(group_id=group_id)
    ranks = list(configuration.ranks.order_by("threshold", "id"))
    ranked_students = build_ranking_entries(
        group_id=group_id,
        roster=roster,
        ranks=ranks,
        by=by,
    )

    entries = []
    for student in ranked_students:
        entry = {
            field: value for field, value in student.items() if field != "student_id"
        }
        entry["is_me"] = student["student_id"] == viewer_id
        entries.append(entry)

    return {
        "group_id": group_id,
        "by": by,
        "currency_name": configuration.currency_name,
        "currency_icon_url": _currency_icon_url(configuration),
        "entries": entries,
    }


class BonusChanges(TypedDict, total=False):
    name: str
    description: str
    price: int
    limit: int | None
    purpose: str
    consequence: str


@transaction.atomic
def create_bonus(
    *,
    group_id: UUID,
    name: str,
    description: str,
    price: int,
    limit: int | None,
    purpose: str = "",
    consequence: str = "",
    actor_login: str | None = None,
) -> Bonus:
    bonus = Bonus.objects.create(
        group_id=str(group_id),
        name=name,
        description=description,
        price=price,
        limit=limit,
        purpose=purpose,
        consequence=consequence,
    )
    _config_changed(group_id, actor_login, "bonus_created")
    return bonus


def list_group_bonuses(*, group_id: UUID) -> QuerySet[Bonus]:
    return Bonus.objects.filter(
        group_id=str(group_id), archived_at__isnull=True
    ).order_by("created_at", "id")


def get_bonus(*, group_id: UUID, bonus_id: int) -> Bonus:
    try:
        return Bonus.objects.get(
            pk=bonus_id, group_id=str(group_id), archived_at__isnull=True
        )
    except Bonus.DoesNotExist as exc:
        raise BonusNotFoundError from exc


@transaction.atomic
def update_bonus(
    *,
    group_id: UUID,
    bonus_id: int,
    actor_login: str | None = None,
    **changes: Unpack[BonusChanges],
) -> Bonus:
    bonus = get_bonus(group_id=group_id, bonus_id=bonus_id)
    changes = {
        field: value
        for field, value in changes.items()
        if value != getattr(bonus, field)
    }
    if changes:
        for field, value in changes.items():
            setattr(bonus, field, value)
        bonus.save(update_fields=changes.keys())
        _config_changed(group_id, actor_login, "bonus_updated")
    return bonus


@transaction.atomic
def archive_bonus(
    *, group_id: UUID, bonus_id: int, actor_login: str | None = None
) -> None:
    bonuses = Bonus.objects.filter(pk=bonus_id, group_id=str(group_id))
    archived = bonuses.filter(archived_at__isnull=True).update(
        archived_at=timezone.now()
    )
    if not archived and not bonuses.exists():
        raise BonusNotFoundError
    if archived:
        _config_changed(group_id, actor_login, "bonus_archived")


PURCHASE_REASON_PREFIX = "Zakup: "


@transaction.atomic
def purchase_bonus(
    *, group_id: UUID, student_id: UUID, bonus_id: int, actor_login: str | None = None
) -> BonusPurchase:
    """Buy a bonus for a student (FR-25) in one transaction.

    The student's progress row is locked first, so two purchases of the same student run one
    after another: the limit count and the balance check always see the latest state. The
    price is taken from the balance and written to the history as a negative entry; the
    balance never goes below zero (NFR-04).
    """
    progress, _ = StudentProgress.objects.select_for_update().get_or_create(
        group_id=str(group_id),
        student_id=str(student_id),
    )
    try:
        bonus = Bonus.objects.get(
            pk=bonus_id, group_id=str(group_id), archived_at__isnull=True
        )
    except Bonus.DoesNotExist as exc:
        raise BonusNotFoundError from exc

    if bonus.limit is not None:
        bought = BonusPurchase.objects.filter(
            bonus=bonus, student_id=str(student_id)
        ).count()
        if bought >= bonus.limit:
            raise PurchaseLimitReachedError

    if progress.balance < bonus.price:
        raise InsufficientBalanceError

    reward = PointReward.objects.create(
        progress=progress,
        points=-bonus.price,
        reason=f"{PURCHASE_REASON_PREFIX}{bonus.name}",
        awarded_by=str(student_id),
    )
    progress.balance -= bonus.price
    progress.save(update_fields=("balance", "updated_at"))

    purchase = BonusPurchase.objects.create(
        bonus=bonus,
        group_id=str(group_id),
        student_id=str(student_id),
        bonus_name=bonus.name,
        price=bonus.price,
        reward=reward,
    )
    _record(
        GameEvent.Kind.BONUS_PURCHASED,
        group_id,
        actor_login,
        bonusId=bonus_id,
        price=bonus.price,
    )
    return purchase


def list_student_purchases(
    *, group_id: UUID, student_id: UUID
) -> QuerySet[BonusPurchase]:
    return BonusPurchase.objects.filter(
        group_id=str(group_id), student_id=str(student_id)
    ).order_by("-purchased_at", "-id")


def list_group_purchases(*, group_id: UUID) -> QuerySet[BonusPurchase]:
    return BonusPurchase.objects.filter(group_id=str(group_id)).order_by(
        "-purchased_at", "-id"
    )


@transaction.atomic
def redeem_purchase(
    *,
    group_id: UUID,
    purchase_id: int,
    redeemed_by: str,
    actor_login: str | None = None,
) -> BonusPurchase:
    """Mark a purchase as done in class (FR-26); redeeming again keeps the first time."""
    try:
        purchase = BonusPurchase.objects.select_for_update().get(
            pk=purchase_id, group_id=str(group_id)
        )
    except BonusPurchase.DoesNotExist as exc:
        raise PurchaseNotFoundError from exc

    if purchase.redeemed_at is None:
        purchase.redeemed_at = timezone.now()
        purchase.redeemed_by = redeemed_by
        purchase.save(update_fields=("redeemed_at", "redeemed_by"))
        _record(
            GameEvent.Kind.BONUS_REDEEMED,
            group_id,
            actor_login,
            bonusId=purchase.bonus_id,
        )
    return purchase
