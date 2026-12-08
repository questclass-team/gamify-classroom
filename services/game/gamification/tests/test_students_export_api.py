import csv
from codecs import BOM_UTF8
from datetime import UTC, datetime
from io import StringIO
from uuid import UUID

import httpx
import jwt
import pytest
from django.urls import reverse
from django.utils import timezone

from gamification.models import (
    BadgeAward,
    Bonus,
    GroupGameConfiguration,
    PointReward,
    Rank,
)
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
HISTORY_HEADER = [
    "Data",
    "Login",
    "Imię i nazwisko",
    "Rodzaj",
    "Punkty",
    "Powód",
    "Przyznał",
    "Cofnięto",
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


def token_subject(authorization):
    token = authorization.removeprefix("Bearer ")
    return jwt.decode(token, options={"verify_signature": False})["sub"]


@pytest.fixture
def export_core(monkeypatch):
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
            if token_subject(headers["Authorization"]) != TEACHER_ID:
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
        ("group-history-export", HISTORY_HEADER),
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


@pytest.mark.parametrize(
    "route",
    ["group-students-export", "group-grading-export", "group-history-export"],
)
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


def at(day, hour):
    return datetime(2026, 12, day, hour, tzinfo=UTC)


def local(moment):
    return timezone.localtime(moment).strftime("%Y-%m-%d %H:%M")


def set_reward_time(student_id, moment):
    reward = PointReward.objects.filter(progress__student_id=student_id).latest("id")
    PointReward.objects.filter(pk=reward.pk).update(created_at=moment)


def test_history_exports_every_entry_oldest_first(
    api_client, token_factory, export_core
):
    _, calls = export_core
    headers = auth_header(
        token_factory(role="teacher", subject=TEACHER_ID, name="Jan Nowak")
    )

    give_points(ANNA_ID, 10)
    set_reward_time(ANNA_ID, at(3, 9))
    give_points(ME_ID, 50)
    set_reward_time(ME_ID, at(1, 9))

    badge = give_badge(ME_ID, "Pomocna dłoń")
    BadgeAward.objects.filter(pk=badge.pk).update(
        created_at=at(1, 10), revoked_at=at(2, 8)
    )

    bonus = Bonus.objects.create(group_id=str(GROUP_ID), name="Próba", price=5)
    bought = purchase_bonus(
        group_id=GROUP_ID, student_id=UUID(ME_ID), bonus_id=bonus.pk
    )
    PointReward.objects.filter(pk=bought.reward_id).update(created_at=at(2, 12))
    bonus.name = "Zmieniona nazwa"
    bonus.save(update_fields=("name",))

    give_points(NO_NICK_ID, 5)
    reward = PointReward.objects.filter(progress__student_id=NO_NICK_ID).get()
    PointReward.objects.filter(pk=reward.pk).update(
        created_at=at(4, 9), reason="=SUM(A1)", awarded_by=FOREIGN_TEACHER_ID
    )

    give_points(FOREIGN_TEACHER_ID, 7)
    set_reward_time(FOREIGN_TEACHER_ID, at(5, 9))
    give_points(ME_ID, 999, group_id=FOREIGN_GROUP_ID)
    give_badge(ME_ID, "Odznaka obcej grupy", group_id=FOREIGN_GROUP_ID)

    url = reverse("game:group-history-export", kwargs={"group_id": GROUP_ID})
    response = api_client.get(url, **headers)

    assert response.status_code == 200
    assert response["Content-Type"] == "application/octet-stream"
    filename = f"algorytmy-historia-{timezone.localdate().isoformat()}.csv"
    assert response["Content-Disposition"] == f'attachment; filename="{filename}"'
    assert response.content.startswith(BOM_UTF8)
    assert len(calls) == 1
    anna = ["anna", "Anna Kowalska"]
    assert read_csv(response) == [
        HISTORY_HEADER,
        [local(at(1, 9)), *anna, "Punkty", "50", "Aktywność", "Jan Nowak", ""],
        [
            local(at(1, 10)),
            *anna,
            "Odznaka",
            "",
            "Pomocna dłoń",
            "Jan Nowak",
            local(at(2, 8)),
        ],
        [local(at(2, 12)), *anna, "Zakup", "-5", "Próba", "Anna Kowalska", ""],
        [
            local(at(3, 9)),
            "lukasz",
            'Łukasz; "Lis"',
            "Punkty",
            "10",
            "Aktywność",
            "Jan Nowak",
            "",
        ],
        [local(at(4, 9)), "ola", "Ola Nowak", "Punkty", "5", "'=SUM(A1)", "", ""],
        [local(at(5, 9)), "", "", "Punkty", "7", "Aktywność", "Jan Nowak", ""],
    ]


def test_history_without_teacher_name_leaves_awarder_empty(
    api_client, token_factory, export_core
):
    give_points(ME_ID, 3)
    headers = auth_header(token_factory(role="teacher", subject=TEACHER_ID))

    url = reverse("game:group-history-export", kwargs={"group_id": GROUP_ID})
    response = api_client.get(url, HTTP_ACCEPT="text/csv", **headers)

    assert response.status_code == 200
    assert response["Content-Type"] == "text/csv; charset=utf-8"
    assert [row[6] for row in read_csv(response)[1:]] == [""]
