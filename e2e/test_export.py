"""SCRUM-74 (KW-2, WD-2): rewards, a purchase and the CSV export, end to end.

The teacher sets up ranks, awards points and a badge, the student buys a bonus, the
teacher redeems it and downloads the three CSV files through nginx, like the export
tab does. Every file must agree with what the system shows.

Dates are compared with the redemption date the API returns and otherwise only by
format and order, so the test keeps working if the export's time zone changes.
"""

import csv
import re
from codecs import BOM_UTF8
from io import StringIO

import httpx
import pytest

from helpers import award, buy_url, create_bonus, student_state, teacher_view

EXPORTS = {"students": "studenci", "grading": "zaliczenie", "history": "historia"}
TIMESTAMP = re.compile(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}")


def export_url(group: dict, name: str) -> str:
    return f"/api/game/groups/{group['id']}/export/{name}.csv"


def download(teacher: httpx.Client, group: dict, name: str) -> list[dict]:
    response = teacher.get(export_url(group, name))
    assert response.status_code == 200, response.text
    disposition = response.headers["content-disposition"]
    assert disposition.startswith("attachment; filename=")
    assert f"-{EXPORTS[name]}-" in disposition and disposition.endswith('.csv"')
    assert response.content.startswith(BOM_UTF8)
    text = response.content.decode("utf-8-sig")
    header, *rows = csv.reader(StringIO(text, newline=""), delimiter=";")
    return [dict(zip(header, row, strict=True)) for row in rows]


@pytest.fixture
def scenario(teacher, student, group) -> dict:
    """Points, a badge and a redeemed purchase that takes the student down a rank."""
    gid = group["id"]
    config = teacher.put(
        f"/api/game/groups/{gid}/config",
        json={
            "currencyName": "Gwiazdy",
            "ranks": [
                {"name": "Początkujący", "threshold": 0, "consequence": "Brak"},
                {"name": "Rycerz", "threshold": 10, "consequence": "+0,5 do oceny"},
            ],
        },
    )
    assert config.status_code == 200, config.text

    badge = teacher.post(
        f"/api/game/groups/{gid}/badges",
        json={"name": "Pomocna dłoń", "consequence": "Zwolnienie z kartkówki"},
    )
    assert badge.status_code == 201, badge.text
    given = teacher.post(
        f"/api/game/groups/{gid}/students/{group['student_id']}/badges",
        json={"badgeId": badge.json()["id"]},
    )
    assert given.status_code == 201, given.text

    award(teacher, group, 12, "Aktywność na zajęciach")
    assert student_state(student, group)["rank"]["name"] == "Rycerz"

    bonus = create_bonus(
        teacher, group, name="Poprawa kolokwium", price=5, consequence="Druga próba"
    )
    bought = student.post(buy_url(group, bonus))
    assert bought.status_code == 201, bought.text
    redeemed = teacher.post(
        f"/api/game/groups/{gid}/purchases/{bought.json()['id']}/redeem"
    )
    assert redeemed.status_code == 200, redeemed.text
    return {"redeemed_at": redeemed.json()["redeemedAt"]}


def test_exported_files_match_the_system(teacher, student, group, scenario):
    state = student_state(student, group)
    balance, history = teacher_view(teacher, group)
    ranking = teacher.get(f"/api/game/groups/{group['id']}/ranking?by=points")
    assert ranking.status_code == 200, ranking.text
    # 12 points minus the bonus for 5 leaves 7, below Rycerz.
    assert balance == state["balance"] == 7
    assert state["rank"]["name"] == "Początkujący"

    students = download(teacher, group, "students")
    [entry] = ranking.json()["entries"]
    assert students == [
        {
            "Login": "student",
            "Imię i nazwisko": "Ewa Nowak",
            "Nick": entry["nickname"] or "",
            "Saldo": "7",
            "Ranga": "Początkujący",
            "Liczba odznak": "1",
            "Miejsce w rankingu": str(entry["position"]),
        }
    ]

    grading = download(teacher, group, "grading")
    assert [
        (row["Login"], row["Rodzaj"], row["Nazwa"], row["Na zaliczeniu"])
        for row in grading
    ] == [
        ("student", "Ranga", "Początkujący", "Brak"),
        ("student", "Odznaka", "Pomocna dłoń", "Zwolnienie z kartkówki"),
        ("student", "Bonus", "Poprawa kolokwium", "Druga próba"),
    ]
    assert grading[2]["Realizacja bonusu"] == scenario["redeemed_at"][:10]

    rows = download(teacher, group, "history")
    assert all(TIMESTAMP.fullmatch(row["Data"]) for row in rows)
    assert [row["Data"] for row in rows] == sorted(row["Data"] for row in rows)
    assert {row["Login"] for row in rows} == {"student"}
    assert [(row["Rodzaj"], row["Punkty"], row["Powód"]) for row in rows] == [
        ("Odznaka", "", "Pomocna dłoń"),
        ("Punkty", "12", "Aktywność na zajęciach"),
        ("Zakup", "-5", "Poprawa kolokwium"),
    ]
    assert sum(int(row["Punkty"] or 0) for row in rows) == balance
    assert sorted((entry["points"], entry["reason"]) for entry in history) == sorted(
        (int(row["Punkty"]), row["Powód"])
        if row["Rodzaj"] == "Punkty"
        else (int(row["Punkty"]), f"Zakup: {row['Powód']}")
        for row in rows
        if row["Rodzaj"] != "Odznaka"
    )
    assert rows[2]["Przyznał"] == "Ewa Nowak"


@pytest.mark.parametrize("name", EXPORTS)
@pytest.mark.parametrize(
    ("account", "status"),
    [("mwisniewski", 404), ("student", 403), ("admin", 403)],
)
def test_only_the_owning_teacher_can_download(
    login, accounts, group, scenario, name, account, status
):
    response = login(account).get(export_url(group, name))

    assert response.status_code == status, response.text
    assert "content-disposition" not in response.headers
