from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from .models import BadgeAward, BonusPurchase, PointReward

WARSAW = ZoneInfo("Europe/Warsaw")
METRICS = ("rewards", "points", "revoked", "purchases", "badges")


def get_admin_stats(days: int) -> dict:
    today = timezone.localdate(timezone=WARSAW)
    first = today - timedelta(days=days - 1)
    start = datetime.combine(first, time.min, tzinfo=WARSAW)
    end = datetime.combine(today + timedelta(days=1), time.min, tzinfo=WARSAW)
    calendar = {
        first + timedelta(days=i): dict.fromkeys(METRICS, 0) for i in range(days)
    }

    # A purchase also creates a non-positive history row. Count it only from purchases.
    awards = PointReward.objects.filter(
        points__gt=0, created_at__gte=start, created_at__lt=end
    )
    purchases = BonusPurchase.objects.filter(
        purchased_at__gte=start, purchased_at__lt=end
    )
    badges = BadgeAward.objects.filter(
        created_at__gte=start, created_at__lt=end, revoked_at__isnull=True
    )
    # The original award can be older than the reporting window.
    revoked = PointReward.objects.filter(revoked_at__gte=start, revoked_at__lt=end)
    points = Sum("points", filter=Q(revoked_at__isnull=True), default=0)
    for row in awards.values(day=TruncDate("created_at", tzinfo=WARSAW)).annotate(
        rewards=Count("pk"), points_given=points
    ):
        calendar[row["day"]].update(rewards=row["rewards"], points=row["points_given"])
    for key, records, field in (
        ("revoked", revoked, "revoked_at"),
        ("badges", badges, "created_at"),
        ("purchases", purchases, "purchased_at"),
    ):
        for row in records.values(day=TruncDate(field, tzinfo=WARSAW)).annotate(
            count=Count("pk")
        ):
            calendar[row["day"]][key] = row["count"]

    groups = {}
    for row in awards.values("progress__group_id").annotate(
        rewards=Count("pk"), points_given=points
    ):
        group_id = row["progress__group_id"]
        groups[group_id] = {
            "groupId": group_id,
            "rewards": row["rewards"],
            "points": row["points_given"],
            "purchases": 0,
        }
    for row in purchases.values("group_id").annotate(count=Count("pk")):
        group_id = row["group_id"]
        group = groups.setdefault(
            group_id, {"groupId": group_id, "rewards": 0, "points": 0}
        )
        group["purchases"] = row["count"]
    top = sorted(
        groups.values(),
        key=lambda g: (-g["points"], -g["rewards"] - g["purchases"], g["groupId"]),
    )
    return {
        "from": first.isoformat(),
        "to": today.isoformat(),
        "days": [
            {"date": date.isoformat(), **values} for date, values in calendar.items()
        ],
        "totals": {key: sum(day[key] for day in calendar.values()) for key in METRICS},
        "topGroups": top[:5],
    }
