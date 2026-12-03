import csv
from collections.abc import Iterable
from io import StringIO
from uuid import UUID

from django.utils import timezone
from django.utils.text import slugify

from common.core_client import GroupDetails, RosterMember

from .models import GroupGameConfiguration
from .services import RANKING_BY_POINTS, build_ranking_entries

STUDENTS_CSV_HEADER = (
    "Login",
    "Imię i nazwisko",
    "Nick",
    "Saldo",
    "Ranga",
    "Liczba odznak",
    "Miejsce w rankingu",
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

    configuration = GroupGameConfiguration.objects.filter(
        group_id=str(group_id),
    ).first()
    ranks = (
        list(configuration.ranks.order_by("threshold", "id"))
        if configuration is not None
        else []
    )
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
