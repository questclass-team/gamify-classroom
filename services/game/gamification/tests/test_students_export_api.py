import csv
from codecs import BOM_UTF8
from io import StringIO

import httpx
import pytest
from django.urls import reverse
from django.utils import timezone

from gamification.models import GroupGameConfiguration, Rank
from gamification.tests.test_api import auth_header
from gamification.tests.test_student_api import (
    ANNA_ID,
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

pytestmark = pytest.mark.django_db


@pytest.fixture
def export_url():
    return reverse("game:group-students-export", kwargs={"group_id": GROUP_ID})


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


def test_empty_group_exports_only_header(
    api_client,
    export_url,
    teacher_headers,
    export_core,
):
    group, calls = export_core
    group["students"] = []

    response = api_client.get(export_url, **teacher_headers)

    assert response.status_code == 200
    assert response.content.startswith(BOM_UTF8)
    assert read_csv(response) == [HEADER]
    assert len(calls) == 1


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
    export_url,
    token_factory,
    export_core,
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

    response = api_client.get(
        export_url, HTTP_ACCEPT="application/octet-stream", **headers
    )

    assert response.status_code == expected_status
    assert response["Content-Type"] == "application/json"
    assert len(calls) == expected_core_calls
