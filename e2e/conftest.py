"""Shared setup for the end-to-end tests.

They run against a stack started with `docker compose up --build --wait` and talk to
it only through nginx, like the browser does. Every run creates its own class group,
so the tests can be repeated on the same database.
"""

import os
from collections.abc import Callable, Iterator
from pathlib import Path
from uuid import uuid4

import httpx
import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
SAMPLE_IMPORT = REPO_ROOT / "infra" / "ldap" / "sample-import.csv"
BASE_URL = os.environ.get(
    "E2E_BASE_URL", f"http://localhost:{os.environ.get('NGINX_PORT', '8080')}"
)
PASSWORD = os.environ.get("LDAP_TEST_USER_PASSWORD", "haslo")


@pytest.fixture(scope="session")
def login() -> Iterator[Callable[[str], httpx.Client]]:
    """Return a client signed in as the given test account (all share one password).

    Each account signs in once per run: core allows 20 logins per minute per address.
    """
    clients: dict[str, httpx.Client] = {}

    def sign_in(account: str) -> httpx.Client:
        if account in clients:
            return clients[account]
        client = httpx.Client(base_url=BASE_URL, timeout=10)
        response = client.post(
            "/api/core/auth/login", json={"login": account, "password": PASSWORD}
        )
        assert response.status_code == 200, f"login {account}: {response.text}"
        client.headers["Authorization"] = f"Bearer {response.json()['accessToken']}"
        clients[account] = client
        return client

    yield sign_in
    for client in clients.values():
        client.close()


@pytest.fixture(scope="session")
def accounts(login) -> None:
    """Import the test accounts into core; repeating the import changes nothing."""
    admin = login("admin")
    with SAMPLE_IMPORT.open("rb") as csv:
        response = admin.post(
            "/api/core/admin/users/import",
            files={"file": ("sample-import.csv", csv, "text/csv")},
        )
    assert response.status_code == 200, response.text


@pytest.fixture
def teacher(accounts, login) -> httpx.Client:
    return login("nauczyciel")


@pytest.fixture
def student(accounts, login) -> httpx.Client:
    return login("student")


@pytest.fixture
def group(teacher) -> Iterator[dict]:
    """A new class group of `nauczyciel` with `student` in it; archived afterwards."""
    created = teacher.post("/api/core/groups", json={"name": f"e2e {uuid4().hex[:8]}"})
    assert created.status_code == 201, created.text
    group_id = created.json()["id"]

    found = teacher.get("/api/core/students", params={"query": "student"})
    student_id = next(s["id"] for s in found.json() if s["login"] == "student")
    added = teacher.post(
        f"/api/core/groups/{group_id}/students", json={"studentId": student_id}
    )
    assert added.status_code == 201, added.text

    yield {"id": group_id, "student_id": student_id}
    teacher.post(f"/api/core/groups/{group_id}/archive")
