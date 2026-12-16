"""Load test for NFR-05 (SCRUM-96): with 50 users at once, 95% of API responses
take less than 1 s.

Runs against the load-test stack (see load/README.md). Before the users start, the
admin imports load/accounts.csv and each of the two teachers gets a group with 24
students, two bonuses and 50 starting points per student. Then 48 students and 2
teachers use the API like the frontend does, with a few seconds between clicks.
"""

import csv
import os
import random
from pathlib import Path
from queue import Empty, Queue
from uuid import uuid4

import requests
from locust import HttpUser, between, events, task

PASSWORD = os.environ.get("LDAP_TEST_USER_PASSWORD", "haslo")
ACCOUNTS = Path(__file__).with_name("accounts.csv")
START_POINTS = 50
SETUP_TIMEOUT = 300  # seconds

# Filled once in setup(): one entry per class group.
GROUPS: list[dict] = []
STUDENTS: Queue = Queue()
TEACHERS: Queue = Queue()


def sign_in(session: requests.Session, base: str, login: str) -> None:
    response = session.post(
        f"{base}/api/core/auth/login", json={"login": login, "password": PASSWORD}
    )
    response.raise_for_status()
    session.headers["Authorization"] = f"Bearer {response.json()['accessToken']}"


def check(response: requests.Response, *expected: int) -> dict | list | None:
    if response.status_code not in expected:
        raise RuntimeError(
            f"{response.request.method} {response.url}: "
            f"{response.status_code} {response.text}"
        )
    return response.json() if response.content else None


@events.test_start.add_listener
def setup(environment, **_kwargs) -> None:
    base = environment.host.rstrip("/")
    with requests.Session() as admin:
        sign_in(admin, base, "admin")
        with ACCOUNTS.open("rb") as file:
            check(
                admin.post(
                    f"{base}/api/core/admin/users/import",
                    files={"file": ("accounts.csv", file, "text/csv")},
                ),
                200,
            )

    with ACCOUNTS.open(encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    teachers = [row["login"] for row in rows if row["role"] == "teacher"]
    students = [row["login"] for row in rows if row["role"] == "student"]
    per_group = len(students) // len(teachers)

    for index, teacher_login in enumerate(teachers):
        members = students[index * per_group : (index + 1) * per_group]
        with requests.Session() as teacher:
            sign_in(teacher, base, teacher_login)
            group = check(
                teacher.post(
                    f"{base}/api/core/groups",
                    json={"name": f"Load test {uuid4().hex[:6]}"},
                ),
                201,
            )
            gid = group["id"]
            student_ids = {}
            for login in members:
                found = check(
                    teacher.get(f"{base}/api/core/students", params={"query": login}),
                    200,
                )
                [student] = [s for s in found if s["login"] == login]
                check(
                    teacher.post(
                        f"{base}/api/core/groups/{gid}/students",
                        json={"studentId": student["id"]},
                    ),
                    201,
                )
                check(
                    teacher.post(
                        f"{base}/api/game/groups/{gid}/students/{student['id']}/rewards",
                        json={"points": START_POINTS, "reason": "Na start"},
                    ),
                    201,
                )
                student_ids[login] = student["id"]
            bonuses = [
                check(
                    teacher.post(f"{base}/api/game/groups/{gid}/bonuses", json=bonus),
                    201,
                )["id"]
                for bonus in (
                    {"name": "Dodatkowa próba", "price": 2},
                    {"name": "Zwolnienie z kartkówki", "price": 40, "limit": 1},
                )
            ]
        entry = {"id": gid, "students": student_ids, "bonuses": bonuses}
        GROUPS.append(entry)
        TEACHERS.put((teacher_login, entry))
        for login in members:
            STUDENTS.put((login, entry))


class SignedInUser(HttpUser):
    abstract = True
    wait_time = between(1, 3)
    accounts: Queue

    def on_start(self) -> None:
        # Locust starts users while setup() is still creating the groups: wait for it.
        try:
            self.login, self.class_group = self.accounts.get(timeout=SETUP_TIMEOUT)
        except Empty as exc:
            raise RuntimeError("setup failed or more users than accounts") from exc
        response = self.client.post(
            "/api/core/auth/login",
            json={"login": self.login, "password": PASSWORD},
            name="POST /api/core/auth/login",
        )
        response.raise_for_status()
        self.client.headers["Authorization"] = (
            f"Bearer {response.json()['accessToken']}"
        )
        self.base = f"/api/game/groups/{self.class_group['id']}"


class Student(SignedInUser):
    """48 students: mostly look at their state, the ranking and the shop."""

    weight = 1
    accounts = STUDENTS

    @task(5)
    def my_state(self) -> None:
        self.client.get(f"{self.base}/me", name="GET /api/game/groups/[g]/me")

    @task(3)
    def ranking(self) -> None:
        self.client.get(f"{self.base}/ranking", name="GET /api/game/groups/[g]/ranking")

    @task(2)
    def offer(self) -> None:
        self.client.get(f"{self.base}/bonuses", name="GET /api/game/groups/[g]/bonuses")

    @task(1)
    def my_purchases(self) -> None:
        self.client.get(
            f"{self.base}/purchases/me", name="GET /api/game/groups/[g]/purchases/me"
        )

    @task(1)
    def buy(self) -> None:
        bonus = random.choice(self.class_group["bonuses"])
        with self.client.post(
            f"{self.base}/bonuses/{bonus}/purchases",
            name="POST /api/game/groups/[g]/bonuses/[b]/purchases",
            catch_response=True,
        ) as response:
            # A refused purchase (too low balance, limit reached) is a correct answer.
            if response.status_code in (201, 409):
                response.success()


class Teacher(SignedInUser):
    """2 teachers: award points during class and watch the ranking and purchases."""

    fixed_count = 2
    accounts = TEACHERS

    @task(3)
    def award(self) -> None:
        student = random.choice(list(self.class_group["students"].values()))
        self.client.post(
            f"{self.base}/students/{student}/rewards",
            json={"points": random.randint(1, 5), "reason": "Aktywność"},
            name="POST /api/game/groups/[g]/students/[s]/rewards",
        )

    @task(2)
    def ranking(self) -> None:
        self.client.get(f"{self.base}/ranking", name="GET /api/game/groups/[g]/ranking")

    @task(1)
    def purchases(self) -> None:
        self.client.get(
            f"{self.base}/purchases", name="GET /api/game/groups/[g]/purchases"
        )

    @task(1)
    def progress(self) -> None:
        student = random.choice(list(self.class_group["students"].values()))
        self.client.get(
            f"{self.base}/students/{student}/progress",
            name="GET /api/game/groups/[g]/students/[s]/progress",
        )
