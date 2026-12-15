from uuid import UUID

import httpx
import pytest
from django.urls import reverse
from django.utils import timezone

from gamification.models import Badge, Bonus, GroupGameConfiguration, Rank
from gamification.tests.test_api import auth_header

GROUP_ID = UUID("11111111-1111-4111-8111-111111111111")
FOREIGN_GROUP_ID = UUID("22222222-2222-4222-8222-222222222222")
MEMBER = "33333333-3333-4333-8333-333333333333"
OUTSIDER = "44444444-4444-4444-8444-444444444444"
pytestmark = pytest.mark.django_db


def group_url(name, *, group_id=GROUP_ID, **kwargs):
    return reverse(f"game:{name}", kwargs={"group_id": group_id, **kwargs})


@pytest.fixture
def core(monkeypatch):
    def get(url, *, headers, timeout):
        assert headers["Authorization"].startswith("Bearer ")
        if url.endswith(f"/api/core/groups/{GROUP_ID}/roster"):
            return httpx.Response(200, json=[{"studentId": MEMBER, "nickname": "Lis"}])
        if url.endswith(f"/api/core/groups/{GROUP_ID}"):
            return httpx.Response(200, json={})
        return httpx.Response(404)

    monkeypatch.setattr("common.core_client.httpx.get", get)


def test_rules_show_saved_notes_and_only_the_current_groups_offer(
    api_client, token_factory, core
):
    teacher = auth_header(token_factory(role="teacher"))
    student = auth_header(token_factory(role="student", subject=MEMBER))
    config = api_client.put(
        group_url("group-game-config"),
        {
            "currencyName": "Gwiazdy",
            "currencyPurpose": "  Systematyczność  ",
            "currencyConsequence": "+0,5 do oceny",
            "ranks": [
                {"name": "Rycerz", "threshold": 50, "purpose": "Regularna praca"},
                {"name": "Start", "threshold": 0, "consequence": "Pierwsze zaliczenie"},
            ],
        },
        format="json",
        **teacher,
    )
    assert config.status_code == 200
    assert config.json()["currencyPurpose"] == "Systematyczność"

    badge = api_client.post(
        group_url("group-badge-create"),
        {"name": "Pomocna dłoń", "purpose": "Za pomoc", "consequence": "+1 aktywność"},
        format="json",
        **teacher,
    )
    assert badge.status_code == 201
    assert badge.json()["consequence"] == "+1 aktywność"
    edited_badge = api_client.patch(
        group_url("group-badge-detail", badge_id=badge.json()["id"]),
        {"consequence": "  Dodatkowa aktywność  "},
        format="json",
        **teacher,
    )
    assert edited_badge.status_code == 200
    assert edited_badge.json()["purpose"] == "Za pomoc"
    bonus = api_client.post(
        group_url("group-bonus-list"),
        {"name": "Próba", "price": 0, "purpose": "Poprawa wyniku"},
        format="json",
        **teacher,
    )
    assert bonus.status_code == 201
    assert bonus.json()["purpose"] == "Poprawa wyniku"
    patched = api_client.patch(
        group_url("group-bonus-detail", bonus_id=bonus.json()["id"]),
        {"consequence": "Jedna poprawa"},
        format="json",
        **teacher,
    )
    assert patched.status_code == 200
    assert patched.json()["purpose"] == "Poprawa wyniku"
    Badge.objects.create(group_id=str(FOREIGN_GROUP_ID), name="Obca")
    Bonus.objects.create(group_id=str(FOREIGN_GROUP_ID), name="Obcy", price=1)
    Bonus.objects.create(
        group_id=str(GROUP_ID), name="Wycofany", price=1, archived_at=timezone.now()
    )

    response = api_client.get(group_url("group-rules"), **student)
    assert response.status_code == 200
    rules = response.json()
    assert rules["currency"] == {
        "name": "Gwiazdy",
        "iconUrl": None,
        "purpose": "Systematyczność",
        "consequence": "+0,5 do oceny",
    }
    assert [
        (rank["threshold"], rank["purpose"], rank["consequence"])
        for rank in rules["ranks"]
    ] == [
        (0, "", "Pierwsze zaliczenie"),
        (50, "Regularna praca", ""),
    ]
    assert [
        (badge["name"], badge["purpose"], badge["consequence"])
        for badge in rules["badges"]
    ] == [("Pomocna dłoń", "Za pomoc", "Dodatkowa aktywność")]
    assert [(bonus["name"], bonus["consequence"]) for bonus in rules["bonuses"]] == [
        ("Próba", "Jedna poprawa")
    ]
    assert api_client.get(group_url("group-rules"), **teacher).json() == rules


def test_old_config_payload_keeps_rank_notes_and_explicit_empty_clears_them(
    api_client, token_factory, core
):
    configuration = GroupGameConfiguration.objects.create(
        group_id=str(GROUP_ID), currency_consequence="+0,5 do oceny"
    )
    rank = Rank.objects.create(
        configuration=configuration, name="Start", threshold=0, purpose="Na początek"
    )
    teacher = auth_header(token_factory(role="teacher"))
    url = group_url("group-game-config")
    old_payload = {
        "currencyName": "Gwiazdy",
        "ranks": [{"name": "Start", "threshold": 0}],
    }

    assert api_client.put(url, old_payload, format="json", **teacher).status_code == 200
    rank.refresh_from_db()
    configuration.refresh_from_db()
    assert rank.purpose == "Na początek"
    assert configuration.currency_consequence == "+0,5 do oceny"

    payload = old_payload | {
        "currencyConsequence": "",
        "ranks": [old_payload["ranks"][0] | {"purpose": ""}],
    }
    response = api_client.put(url, payload, format="json", **teacher)
    assert response.status_code == 200
    assert response.json()["currencyConsequence"] == ""
    assert response.json()["ranks"][0]["purpose"] == ""


def test_rules_enforce_access_and_do_not_create_default_configuration(
    api_client, token_factory, core
):
    member = auth_header(token_factory(role="student", subject=MEMBER))
    outsider = auth_header(token_factory(role="student", subject=OUTSIDER))
    admin = auth_header(token_factory(role="admin"))
    url = group_url("group-rules")

    assert api_client.get(url).status_code == 401
    assert api_client.get(url, **admin).status_code == 403
    assert api_client.get(url, **outsider).status_code == 404
    assert (
        api_client.get(
            group_url("group-rules", group_id=FOREIGN_GROUP_ID), **member
        ).status_code
        == 404
    )
    response = api_client.get(url, **member)
    assert response.status_code == 200
    assert response.json() == {
        "currency": {
            "name": "Punkty",
            "iconUrl": None,
            "purpose": "",
            "consequence": "",
        },
        "ranks": [],
        "badges": [],
        "bonuses": [],
        "story": None,
    }
    assert not GroupGameConfiguration.objects.exists()


def test_story_is_shared_with_students_and_null_removes_it(
    api_client, token_factory, core
):
    teacher = auth_header(token_factory(role="teacher"))
    student = auth_header(token_factory(role="student", subject=MEMBER))
    config_url = group_url("group-game-config")
    rules_url = group_url("group-rules")
    base = {"currencyName": "Punkty", "ranks": []}
    story = {"name": "Zakon", "description": "Pierwszy rozdział\n\nDrugi rozdział"}
    response = api_client.put(
        config_url,
        base
        | {"story": {"name": "  Zakon  ", "description": f" {story['description']} "}},
        format="json",
        **teacher,
    )
    assert response.status_code == 200
    assert response.json()["story"] == story
    assert api_client.get(config_url, **teacher).json()["story"] == story
    assert api_client.get(rules_url, **student).json()["story"] == story

    legacy = api_client.put(config_url, base, format="json", **teacher)
    assert legacy.status_code == 200
    assert legacy.json()["story"] == story

    cleared = api_client.put(
        config_url, base | {"story": None}, format="json", **teacher
    )
    assert cleared.status_code == 200
    assert cleared.json()["story"] is None
    assert api_client.get(rules_url, **student).json()["story"] is None


@pytest.mark.parametrize(
    "story",
    [
        {"name": "  "},
        {"name": "x" * 61},
        {"name": "Zakon", "description": "x" * 2001},
        {"name": 123},
        {"name": "Zakon", "description": 123},
    ],
)
def test_config_rejects_an_invalid_story(api_client, token_factory, core, story):
    response = api_client.put(
        group_url("group-game-config"),
        {"currencyName": "Punkty", "ranks": [], "story": story},
        format="json",
        **auth_header(token_factory(role="teacher")),
    )
    assert response.status_code == 400
    assert "story" in response.json()
    assert not GroupGameConfiguration.objects.exists()


def test_rule_notes_reject_overlong_or_non_text_values(api_client, token_factory, core):
    teacher = auth_header(token_factory(role="teacher"))
    for purpose in ("x" * 301, 123, None):
        response = api_client.post(
            group_url("group-badge-create"),
            {"name": "Pomocna dłoń", "purpose": purpose},
            format="json",
            **teacher,
        )
        assert response.status_code == 400
        assert "purpose" in response.json()
    assert not Badge.objects.exists()
