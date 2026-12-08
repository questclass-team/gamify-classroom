import csv
from codecs import BOM_UTF8
from datetime import UTC, datetime
from io import StringIO
from uuid import UUID

import httpx
import pytest
from django.urls import reverse
from django.utils import timezone

from gamification.models import Bonus, GroupGameConfiguration, Rank
from gamification.services import purchase_bonus, redeem_purchase
from gamification.tests.test_api import auth_header
from gamification.tests.test_student_api import (
    ANNA_ID,
    FOREIGN_GROUP_ID,
    FOREIGN_TEACHER_ID,
    GROUP_ID,
    ME_ID,
    NO_NICK_ID,
    TEACHER_ID,
    FakeCore,
    give_badge,
    give_points,
    ranking_url,
)

HEADER = [
    "Login",
    "Imię i nazwisko",
    "Nick",
    "Saldo",
    "Ranga",
    "Liczba odznak",
    "Miejsce w rankingu",
]
GRADING_HEADER = [
    "Login",
    "Imię i nazwisko",
    "Rodzaj",
    "Nazwa",
    "Na zaliczeniu",
    "Realizacja bonusu",
]

pytestmark = pytest.mark.django_db


@pytest.fixture
def export_url():
    return reverse("game:group-students-export", kwargs={"group_id": GROUP_ID})


@pytest.fixture
def grading_url():
    return reverse("game:group-grading-export", kwargs={"group_id": GROUP_ID})


@pytest.fixture
def teacher_headers(token_factory):
    return auth_header(token_factory(role="teacher", subject=TEACHER_ID))


@pytest.fixture
def export_core(monkeypatch, teacher_headers):
    core = FakeCore()
    core.roster = [
        {"studentId": ME_ID, "nickname": "Cichy Lis"},
        {"studentId": ANNA_ID, "nickname": "=1+1"},
        {"studentId": NO_NICK_ID, "nickname": None},
    ]
    group = {
        "name": "Algorytmy",
        "archivedAt": "2026-12-01T10:00:00Z",
        "students": [
            {"id": ME_ID, "login": "anna", "displayName": "Anna Kowalska"},
            {"id": ANNA_ID, "login": "lukasz", "displayName": 'Łukasz; "Lis"'},
            {"id": NO_NICK_ID, "login": "ola", "displayName": "Ola Nowak"},
        ],
    }
    calls = []

    def get(url, *, headers, timeout):
        calls.append(url)
        if url.endswith(f"/api/core/groups/{GROUP_ID}"):
            if headers["Authorization"] != teacher_headers["HTTP_AUTHORIZATION"]:
                return httpx.Response(404)
            return httpx.Response(200, json=group)
        return core.get(url, headers=headers, timeout=timeout)

    monkeypatch.setattr("common.core_client.httpx.get", get)
    return group, calls


def read_csv(response):
    return list(
        csv.reader(
            StringIO(response.content.decode("utf-8-sig")),
            delimiter=";",
        ),
    )


@pytest.mark.parametrize(
    ("accept", "content_type"),
    [
        ("*/*", "application/octet-stream"),
        ("application/octet-stream", "application/octet-stream"),
        ("text/csv", "text/csv; charset=utf-8"),
    ],
)
def test_export_matches_ranking_for_archived_group(
    api_client,
    export_url,
    teacher_headers,
    export_core,
    accept,
    content_type,
):
    _, calls = export_core
    config = GroupGameConfiguration.objects.create(group_id=str(GROUP_ID))
    Rank.objects.create(configuration=config, name="Nowicjusz", threshold=0)
    Rank.objects.create(configuration=config, name="Giermek", threshold=100)
    give_points(ME_ID, 120)
    give_points(ANNA_ID, 120)
    give_badge(ME_ID, "Pomocna dłoń")
    give_badge(ME_ID, "Cofnięta odznaka", revoked=True)

    response = api_client.get(
        export_url,
        HTTP_ACCEPT=accept,
        **teacher_headers,
    )

    assert response.status_code == 200
    assert response["Content-Type"] == content_type
    filename = f"algorytmy-studenci-{timezone.localdate().isoformat()}.csv"
    assert response["Content-Disposition"] == f'attachment; filename="{filename}"'
    assert response.content.startswith(BOM_UTF8)
    assert len(calls) == 2
    assert calls[0].endswith(f"/groups/{GROUP_ID}")
    assert calls[1].endswith(f"/groups/{GROUP_ID}/roster")

    assert read_csv(response) == [
        HEADER,
        ["anna", "Anna Kowalska", "Cichy Lis", "120", "Giermek", "1", "1"],
        ["lukasz", 'Łukasz; "Lis"', "'=1+1", "120", "Giermek", "0", "1"],
        ["ola", "Ola Nowak", "", "0", "Nowicjusz", "0", "3"],
    ]

    ranking = api_client.get(ranking_url(by="points"), **teacher_headers)
    assert ranking.status_code == 200
    assert [
        (entry["balance"], entry["badgeCount"], entry["position"])
        for entry in ranking.json()["entries"]
    ] == [(120, 1, 1), (120, 0, 1), (0, 0, 3)]


@pytest.mark.parametrize(
    ("route", "header"),
    [
        ("group-students-export", HEADER),
        ("group-grading-export", GRADING_HEADER),
    ],
)
def test_empty_group_exports_only_header(
    api_client,
    teacher_headers,
    export_core,
    route,
    header,
):
    group, calls = export_core
    group["students"] = []

    url = reverse(f"game:{route}", kwargs={"group_id": GROUP_ID})
    response = api_client.get(url, **teacher_headers)

    assert response.status_code == 200
    assert response.content.startswith(BOM_UTF8)
    assert read_csv(response) == [header]
    assert len(calls) == 1


@pytest.mark.parametrize("route", ["group-students-export", "group-grading-export"])
@pytest.mark.parametrize(
    ("role", "subject", "expected_status", "expected_core_calls"),
    [
        (None, None, 401, 0),
        ("student", ME_ID, 403, 0),
        ("admin", "admin", 403, 0),
        ("teacher", FOREIGN_TEACHER_ID, 404, 1),
    ],
)
def test_export_access(
    api_client,
    token_factory,
    export_core,
    route,
    role,
    subject,
    expected_status,
    expected_core_calls,
):
    _, calls = export_core
    headers = (
        auth_header(token_factory(role=role, subject=subject))
        if role is not None
        else {}
    )

    url = reverse(f"game:{route}", kwargs={"group_id": GROUP_ID})
    response = api_client.get(url, HTTP_ACCEPT="application/octet-stream", **headers)

    assert response.status_code == expected_status
    assert response["Content-Type"] == "application/json"
    assert len(calls) == expected_core_calls


def test_grading_exports_current_rank_active_badges_and_purchases(
    api_client, grading_url, teacher_headers, export_core, monkeypatch
):
    _, calls = export_core
    config = GroupGameConfiguration.objects.create(group_id=str(GROUP_ID))
    Rank.objects.create(configuration=config, name="Giermek", threshold=10)
    Rank.objects.create(
        configuration=config,
        name="Rycerz",
        threshold=100,
        consequence="Dodatkowa próba",
    )
    give_points(ME_ID, 120)
    award = give_badge(ME_ID, "Pomocna dłoń")
    award.badge.consequence = "=1+1"
    award.badge.save(update_fields=("consequence",))
    give_badge(ME_ID, "Cofnięta odznaka", revoked=True)
    give_badge(FOREIGN_TEACHER_ID, "Były student grupy")
    give_badge(ME_ID, "Odznaka obcej grupy", group_id=FOREIGN_GROUP_ID)
    foreign_bonus = Bonus.objects.create(
        group_id=str(FOREIGN_GROUP_ID), name="Próba w innej grupie", price=0
    )
    purchase_bonus(
        group_id=FOREIGN_GROUP_ID, student_id=UUID(ME_ID), bonus_id=foreign_bonus.pk
    )

    bonus = Bonus.objects.create(group_id=str(GROUP_ID), name="Próba", price=5)
    bought = purchase_bonus(
        group_id=GROUP_ID, student_id=UUID(ME_ID), bonus_id=bonus.pk
    )
    purchase_bonus(group_id=GROUP_ID, student_id=UUID(ME_ID), bonus_id=bonus.pk)
    redeemed_at = datetime(2026, 12, 2, 12, tzinfo=UTC)
    monkeypatch.setattr("gamification.services.timezone.now", lambda: redeemed_at)
    redeem_purchase(group_id=GROUP_ID, purchase_id=bought.pk, redeemed_by=TEACHER_ID)
    bonus.name = "Zmieniona nazwa"
    bonus.consequence = 'Poprawa; "jedna"'
    bonus.archived_at = redeemed_at
    bonus.save(update_fields=("name", "consequence", "archived_at"))

    response = api_client.get(grading_url, **teacher_headers)

    assert response.status_code == 200
    assert response["Content-Type"] == "application/octet-stream"
    filename = f"algorytmy-zaliczenie-{timezone.localdate().isoformat()}.csv"
    assert response["Content-Disposition"] == f'attachment; filename="{filename}"'
    assert response.content.startswith(BOM_UTF8)
    assert len(calls) == 1
    assert calls[0].endswith(f"/groups/{GROUP_ID}")
    assert read_csv(response) == [
        GRADING_HEADER,
        ["anna", "Anna Kowalska", "Ranga", "Rycerz", "Dodatkowa próba", ""],
        ["anna", "Anna Kowalska", "Odznaka", "Pomocna dłoń", "'=1+1", ""],
        ["anna", "Anna Kowalska", "Bonus", "Próba", 'Poprawa; "jedna"', "2026-12-02"],
        ["anna", "Anna Kowalska", "Bonus", "Próba", 'Poprawa; "jedna"', "czeka"],
    ]
