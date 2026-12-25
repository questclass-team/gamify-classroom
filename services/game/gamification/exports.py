import csv
from collections import defaultdict
from collections.abc import Iterable
from datetime import datetime
from io import StringIO
from uuid import UUID

from django.utils import timezone
from django.utils.text import slugify
from rest_framework.negotiation import DefaultContentNegotiation

from common.core_client import GroupDetails, RosterMember

from .admin_stats import WARSAW
from .models import BadgeAward, GameEvent, PointReward, Rank, StudentProgress
from .services import (
    RANKING_BY_POINTS,
    build_ranking_entries,
    list_group_purchases,
    rank_for_balance,
)

STUDENTS_CSV_HEADER = (
    "Login",
    "Imię i nazwisko",
    "Nick",
    "Saldo",
    "Ranga",
    "Liczba odznak",
    "Miejsce w rankingu",
)
GRADING_CSV_HEADER = (
    "Login",
    "Imię i nazwisko",
    "Rodzaj",
    "Nazwa",
    "Na zaliczeniu",
    "Realizacja bonusu",
)
HISTORY_CSV_HEADER = (
    "Data",
    "Login",
    "Imię i nazwisko",
    "Rodzaj",
    "Punkty",
    "Powód",
    "Przyznał",
    "Cofnięto",
)


class CSVDownloadNegotiation(DefaultContentNegotiation):
    def select_renderer(self, request, renderers, format_suffix=None):
        # The view returns an HttpResponse for CSV; DRF renders errors as JSON.
        renderer = renderers[0]
        return renderer, renderer.media_type


def csv_text(value: str | None) -> str:
    if value is None:
        return ""
    if value.startswith(("\t", "\r", "\n")) or value.lstrip().startswith(
        ("=", "+", "-", "@"),
    ):
        return f"'{value}"
    return value


def encode_csv(
    header: Iterable[str],
    rows: Iterable[Iterable[object]],
) -> bytes:
    output = StringIO(newline="")
    writer = csv.writer(output, delimiter=";")
    writer.writerow(header)
    writer.writerows(rows)
    return output.getvalue().encode("utf-8-sig")


CONFIG_ACTIONS = {
    "rules_updated": "Zmieniono zasady grywalizacji",
    "icon_uploaded": "Zapisano ikonę waluty",
    "icon_removed": "Usunięto ikonę waluty",
    "activity_created": "Dodano aktywność",
    "activity_updated": "Zmieniono aktywność",
    "activity_deleted": "Usunięto aktywność",
    "badge_created": "Dodano odznakę",
    "badge_updated": "Zmieniono odznakę",
    "bonus_created": "Dodano bonus",
    "bonus_updated": "Zmieniono bonus",
    "bonus_archived": "Zarchiwizowano bonus",
}


def _event_summary(details: dict) -> str:
    if "action" in details:
        return CONFIG_ACTIONS.get(details["action"], "")
    if "points" in details:
        return f"Punkty: {details['points']}"
    if "badgeId" in details:
        return f"Odznaka: {details['badgeId']}"
    if "bonusId" in details:
        price = f", cena: {details['price']}" if "price" in details else ""
        return f"Bonus: {details['bonusId']}{price}"
    return ""


def build_events_csv(events: Iterable[GameEvent]) -> bytes:
    return encode_csv(
        ("Data", "Rodzaj", "Kto", "Czego dotyczy", "Szczegóły"),
        (
            (
                event.at.astimezone(WARSAW).strftime("%Y-%m-%d %H:%M:%S"),
                event.get_type_display(),
                csv_text(event.actor_login or event.details.get("source")),
                csv_text(event.group_id),
                _event_summary(event.details),
            )
            for event in events
        ),
    )


def export_filename(group_name: str, report: str) -> str:
    group_slug = slugify(group_name, allow_unicode=True) or "grupa"
    return f"{group_slug}-{report}-{timezone.localdate().isoformat()}.csv"


def build_students_csv(
    *,
    group_id: UUID,
    group: GroupDetails,
    roster: list[RosterMember],
) -> bytes:
    if not group.students:
        return encode_csv(STUDENTS_CSV_HEADER, [])

    students = {student.student_id: student for student in group.students}
    roster_by_id = {member.student_id: member for member in roster}
    members = [
        roster_by_id.get(student_id)
        or RosterMember(student_id=student_id, nickname=None, avatar=None)
        for student_id in students
    ]

    ranks = list(Rank.objects.filter(configuration__group_id=str(group_id)))
    entries = build_ranking_entries(
        group_id=group_id,
        roster=members,
        ranks=ranks,
        by=RANKING_BY_POINTS,
    )

    rows = []
    for entry in entries:
        student = students[entry["student_id"]]
        rank = entry["rank"]
        rows.append(
            (
                csv_text(student.login),
                csv_text(student.display_name),
                csv_text(entry["nickname"]),
                entry["balance"],
                csv_text(rank.name if rank is not None else None),
                entry["badge_count"],
                entry["position"],
            ),
        )

    return encode_csv(STUDENTS_CSV_HEADER, rows)


def build_grading_csv(*, group_id: UUID, group: GroupDetails) -> bytes:
    if not group.students:
        return encode_csv(GRADING_CSV_HEADER, [])

    ranks = list(Rank.objects.filter(configuration__group_id=str(group_id)))
    balances = dict(
        StudentProgress.objects.filter(group_id=str(group_id)).values_list(
            "student_id",
            "balance",
        ),
    )
    elements: defaultdict[str, list[tuple[str, str, str, str]]] = defaultdict(list)

    awards = BadgeAward.objects.filter(
        badge__group_id=str(group_id),
        revoked_at__isnull=True,
    ).order_by("created_at", "id")
    for student_id, name, consequence in awards.values_list(
        "student_id",
        "badge__name",
        "badge__consequence",
    ):
        elements[student_id].append(("Odznaka", name, consequence, ""))

    purchases = list_group_purchases(group_id=group_id).order_by("purchased_at", "id")
    for student_id, name, consequence, redeemed_at in purchases.values_list(
        "student_id",
        "bonus_name",
        "bonus__consequence",
        "redeemed_at",
    ):
        realization = (
            timezone.localdate(redeemed_at).isoformat() if redeemed_at else "czeka"
        )
        elements[student_id].append(("Bonus", name, consequence, realization))

    rows = []
    for student in group.students:
        identity = (csv_text(student.login), csv_text(student.display_name))
        rank = rank_for_balance(ranks, balances.get(student.student_id, 0))
        if rank is not None:
            rows.append(
                (
                    *identity,
                    "Ranga",
                    csv_text(rank.name),
                    csv_text(rank.consequence),
                    "",
                )
            )
        for kind, name, consequence, realization in elements.get(
            student.student_id, ()
        ):
            rows.append(
                (*identity, kind, csv_text(name), csv_text(consequence), realization)
            )

    return encode_csv(GRADING_CSV_HEADER, rows)


def csv_datetime(value: datetime | None) -> str:
    if value is None:
        return ""
    return timezone.localtime(value).strftime("%Y-%m-%d %H:%M")


def build_history_csv(
    *,
    group_id: UUID,
    group: GroupDetails,
    teacher_id: str,
    teacher_name: str,
) -> bytes:
    """Every point reward, purchase and badge award of the group, oldest first."""
    students = {student.student_id: student for student in group.students}

    def person(user_id: str) -> str:
        if user_id == teacher_id:
            return teacher_name
        student = students.get(user_id)
        return student.display_name if student is not None else ""

    # (created_at, kind order, id, row); a purchase is a negative point reward.
    entries: list[tuple] = []

    rewards = PointReward.objects.filter(progress__group_id=str(group_id))
    for (
        created_at,
        pk,
        student_id,
        points,
        reason,
        awarded_by,
        bonus_name,
        revoked_at,
    ) in rewards.values_list(
        "created_at",
        "id",
        "progress__student_id",
        "points",
        "reason",
        "awarded_by",
        "purchase__bonus_name",
        "revoked_at",
    ):
        if bonus_name is not None:
            row = (student_id, "Zakup", points, bonus_name, person(awarded_by), "")
        else:
            row = (
                student_id,
                "Punkty",
                points,
                reason,
                person(awarded_by),
                csv_datetime(revoked_at),
            )
        entries.append((created_at, 0, pk, row))

    awards = BadgeAward.objects.filter(badge__group_id=str(group_id))
    for created_at, pk, student_id, name, awarded_by, revoked_at in awards.values_list(
        "created_at",
        "id",
        "student_id",
        "badge__name",
        "awarded_by",
        "revoked_at",
    ):
        row = (
            student_id,
            "Odznaka",
            "",
            name,
            person(awarded_by),
            csv_datetime(revoked_at),
        )
        entries.append((created_at, 1, pk, row))

    entries.sort(key=lambda entry: entry[:3])

    rows = []
    for created_at, _, _, (student_id, kind, points, reason, by, revoked) in entries:
        student = students.get(student_id)
        rows.append(
            (
                csv_datetime(created_at),
                csv_text(student.login if student is not None else None),
                csv_text(student.display_name if student is not None else None),
                kind,
                points,
                csv_text(reason),
                csv_text(by),
                revoked,
            ),
        )

    return encode_csv(HISTORY_CSV_HEADER, rows)
