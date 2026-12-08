import csv
from collections import defaultdict
from collections.abc import Iterable
from io import StringIO
from uuid import UUID

from django.utils import timezone
from django.utils.text import slugify

from common.core_client import GroupDetails, RosterMember

from .models import BadgeAward, Rank, StudentProgress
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
