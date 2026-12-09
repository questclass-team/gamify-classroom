"""Cross-checks for the CSV exports (SCRUM-73, FR-28, NFR-02, KW-3).

`test_students_export_api.py` pins each file's exact content. These tests check
that the files agree with what the API shows the teacher and with each other, that
every risky first character is defused, and that a core outage gives 503 instead
of a broken file.
"""

from collections import defaultdict
from uuid import UUID

import httpx
import pytest
from django.urls import reverse

from gamification.exports import csv_text
from gamification.models import Bonus, GroupGameConfiguration, Rank
from gamification.services import purchase_bonus, redeem_purchase
from gamification.tests.test_api import auth_header
from gamification.tests.test_student_api import (
    ANNA_ID,
    GROUP_ID,
    ME_ID,
    NO_NICK_ID,
    TEACHER_ID,
    give_badge,
    give_points,
    ranking_url,
)

# Piotr's export fixture fakes core's group details and roster for GROUP_ID.
from gamification.tests.test_students_export_api import (  # noqa: F401
    export_core,
    read_csv,
)

pytestmark = pytest.mark.django_db
using_core = pytest.mark.usefixtures("export_core")

EXPORTS = ("group-students-export", "group-grading-export", "group-history-export")
LOGINS = {ME_ID: "anna", ANNA_ID: "lukasz", NO_NICK_ID: "ola"}


def export(api_client, headers, route):
    url = reverse(f"game:{route}", kwargs={"group_id": GROUP_ID})
    response = api_client.get(url, **headers)
    assert response.status_code == 200, response.content
    header, *rows = read_csv(response)
    return [dict(zip(header, row, strict=True)) for row in rows]


@pytest.fixture
def teacher(token_factory):
    return auth_header(token_factory(role="teacher", subject=TEACHER_ID))


@pytest.fixture
def busy_group():
    """Ranks, points, badges and purchases; anna's purchase moves her down a rank."""
    config = GroupGameConfiguration.objects.create(group_id=str(GROUP_ID))
    Rank.objects.create(configuration=config, name="Nowicjusz", threshold=0)
    Rank.objects.create(
        configuration=config, name="Giermek", threshold=100, consequence="+0,5"
    )
    give_points(ME_ID, 110)
    give_points(ANNA_ID, 60)
    give_points(ANNA_ID, 50)
    give_badge(ME_ID, "Pomocna dłoń")
    give_badge(ANNA_ID, "Cofnięta", revoked=True)
    bonus = Bonus.objects.create(group_id=str(GROUP_ID), name="Próba", price=30)
    bought = purchase_bonus(
        group_id=GROUP_ID, student_id=UUID(ME_ID), bonus_id=bonus.pk
    )
    redeem_purchase(group_id=GROUP_ID, purchase_id=bought.pk, redeemed_by=TEACHER_ID)


@using_core
def test_students_file_matches_the_ranking_the_teacher_sees(
    api_client, teacher, busy_group
):
    rows = export(api_client, teacher, "group-students-export")
    ranking = api_client.get(ranking_url(by="points"), **teacher)
    assert ranking.status_code == 200

    # The ranking shows nicknames, not logins; both lists are in ranking order.
    assert [
        (
            row["Nick"],
            int(row["Saldo"]),
            row["Ranga"],
            int(row["Liczba odznak"]),
            int(row["Miejsce w rankingu"]),
        )
        for row in rows
    ] == [
        (
            csv_text(entry["nickname"]),
            entry["balance"],
            entry["rank"]["name"] if entry["rank"] else "",
            entry["badgeCount"],
            entry["position"],
        )
        for entry in ranking.json()["entries"]
    ]
    by_login = {row["Login"]: row for row in rows}
    # The purchase took anna from 110 to 80, below Giermek; lukasz stays there.
    assert by_login["anna"]["Ranga"] == "Nowicjusz"
    assert by_login["lukasz"]["Ranga"] == "Giermek"


@using_core
def test_history_file_matches_each_students_reward_history(
    api_client, teacher, busy_group
):
    rows = export(api_client, teacher, "group-history-export")

    for student_id, login in LOGINS.items():
        url = reverse(
            "game:student-rewards",
            kwargs={"group_id": GROUP_ID, "student_id": student_id},
        )
        api = api_client.get(url, **teacher)
        assert api.status_code == 200
        from_api = sorted((entry["points"], entry["reason"]) for entry in api.json())
        from_file = sorted(
            (
                int(row["Punkty"]),
                f"Zakup: {row['Powód']}" if row["Rodzaj"] == "Zakup" else row["Powód"],
            )
            for row in rows
            if row["Login"] == login and row["Rodzaj"] in ("Punkty", "Zakup")
        )
        assert from_file == from_api


@using_core
def test_the_files_agree_with_each_other(api_client, teacher, busy_group):
    students = export(api_client, teacher, "group-students-export")
    grading = export(api_client, teacher, "group-grading-export")
    history = export(api_client, teacher, "group-history-export")

    points = defaultdict(int)
    badges = defaultdict(int)
    for row in history:
        if row["Rodzaj"] in ("Punkty", "Zakup"):
            points[row["Login"]] += int(row["Punkty"])
        if row["Rodzaj"] == "Odznaka" and not row["Cofnięto"]:
            badges[row["Login"]] += 1
    for row in students:
        login = row["Login"]
        assert int(row["Saldo"]) == points[login], login
        assert int(row["Liczba odznak"]) == badges[login], login
        ranks = [g["Nazwa"] for g in grading if g["Login"] == login]
        assert ranks[:1] == [row["Ranga"]], login

    bought = [row for row in history if row["Rodzaj"] == "Zakup"]
    redeemed = [row for row in grading if row["Rodzaj"] == "Bonus"]
    assert [(r["Login"], r["Powód"]) for r in bought] == [
        (r["Login"], r["Nazwa"]) for r in redeemed
    ]
    assert redeemed[0]["Realizacja bonusu"] != "czeka"


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("=SUM(A1)", "'=SUM(A1)"),
        ("+48 600", "'+48 600"),
        ("-5 za spóźnienie", "'-5 za spóźnienie"),
        ("@cmd", "'@cmd"),
        ("  =1+1", "'  =1+1"),
        ("\t=1", "'\t=1"),
        ("\r=1", "'\r=1"),
        ("\n=1", "'\n=1"),
        ("Zadanie 1-2", "Zadanie 1-2"),
        ("e-mail", "e-mail"),
        ('Łukasz; "Lis"', 'Łukasz; "Lis"'),
        ("", ""),
        (None, ""),
    ],
)
def test_text_cells_cannot_start_a_spreadsheet_formula(value, expected):
    assert csv_text(value) == expected


@pytest.mark.parametrize("route", EXPORTS)
@pytest.mark.parametrize(
    "outage",
    [
        pytest.param(httpx.ConnectError("core is down"), id="unreachable"),
        pytest.param(httpx.Response(500), id="server-error"),
    ],
)
def test_core_outage_gives_503_not_a_file(
    api_client, teacher, monkeypatch, busy_group, route, outage
):
    def get(url, *, headers, timeout):
        if isinstance(outage, Exception):
            raise outage
        return outage

    monkeypatch.setattr("common.core_client.httpx.get", get)
    url = reverse(f"game:{route}", kwargs={"group_id": GROUP_ID})

    response = api_client.get(url, **teacher)

    assert response.status_code == 503
    assert "Content-Disposition" not in response
