# Load test (NFR-05)

**Requirement NFR-05:** with 50 users at once, 95% of API responses take less than 1 s. It is also handover
criterion KO-4 (indicator WD-4). Jira: SCRUM-96.

**Result:** current `main` meets NFR-05 on the test machine (p95 600 ms in two runs), but with a thin margin: in an
earlier run on the same machine under heavier background load, p95 was 1.9 s. The game service runs Django's
development server, which is the bottleneck. Running game on gunicorn cuts p95 to 210 ms and the database load by
about five times, so we recommend that change before the handover.

## How it was measured

- **Tool:** [Locust](https://locust.io), scenario in [`load/locustfile.py`](../load/locustfile.py), how to run it in
  [`load/README.md`](../load/README.md).
- **Users:** 50 at once, 48 students and 2 teachers in two class groups of 24, started at 1 user per second, then
  about 5 minutes at full load. Each user signs in once, then waits 1 to 3 s between requests, like someone clicking
  through the app.
- **Students** open their state (most often), the ranking, the bonus offer and their purchases, and sometimes buy a
  bonus. **Teachers** award points and look at the ranking, the purchases and a student's progress. A refused
  purchase (too low balance or limit reached, 409) counts as a correct answer.
- **Stack:** the normal Docker Compose stack (nginx, core, game, PostgreSQL, LDAP) under its own project name, with
  generated test accounts. The only change is core's login limit, raised because all 50 users sign in from one machine
  (see the findings below).
- **Machine:** laptop with an Intel Core i7-5600U (2 cores, 4 threads) and 16 GB RAM, Ubuntu, on AC power. Locust ran
  on the same laptop, so it competed with the stack for the CPU. Numbers from a real server with a separate load
  generator would be better, not worse.

## Results

p95 and p99 over all API requests of a run, in milliseconds. Every run sent about 6,300 to 7,900 requests (about 20
per second at full load).

| Run | Date | Game server | p50 | p95 | p99 | Errors | NFR-05 |
|---|---|---|---|---|---|---|---|
| Baseline | 09.12 | development server (current `main`) | 340 | 1900 | 2800 | 0 | **not met** |
| Baseline | 15.12 | development server (current `main`) | 160 | 600 | 910 | 0 | met |
| Baseline, repeated | 15.12 | development server (current `main`) | 160 | 600 | 930 | 0 | met |
| Experiment | 09.12 | development server without auto-reload, DEBUG off, database connections kept | 280 | 1300 | 2000 | 14 (500) | not met |
| **Recommended** | 15.12 | **gunicorn, 4 workers × 4 threads**, DEBUG off, database connections kept | **74** | **210** | **350** | 0 | **met** |

p95 per endpoint, 15.12, current `main` against gunicorn:

| Endpoint | Development server | gunicorn |
|---|---|---|
| `POST /api/core/auth/login` | 49 | 30 |
| `GET …/me` (student's state) | 620 | 220 |
| `GET …/ranking` | 610 | 200 |
| `GET …/bonuses` (offer) | 540 | 200 |
| `GET …/purchases/me` | 580 | 190 |
| `POST …/bonuses/[b]/purchases` (buy) | 700 | 220 |
| `POST …/students/[s]/rewards` (award points) | 630 | 200 |
| `GET …/purchases` (teacher) | 590 | 320 |
| `GET …/students/[s]/progress` | 480 | 170 |

CPU use during the runs (sampled every 15 s, 100% = one CPU thread):

| | game | PostgreSQL | core |
|---|---|---|---|
| Development server | 100 to 310% | 35 to 72% | about 10% |
| gunicorn | 70 to 320% | 3 to 16% | about 10% |

## Findings

1. **Game is the bottleneck, core is not.** Core stays around 10% CPU and answers logins in under 50 ms, while game
   uses most of the machine. Every game request also asks core whether the caller may see the group, which is cheap
   on core's side.
2. **The margin on the development server is thin.** The same test gave p95 1.9 s on 09.12 and 600 ms on 15.12. The
   code changed little in between (course features, which the scenario does not touch); the difference is the
   machine's state (on 09.12 about 3 GB less free memory and more programs running). A production server with other
   services on it, or a slower virtual machine, could easily land on the wrong side of 1 s.
3. **Game runs Django's development server** (`manage.py runserver`), with auto-reload, which keeps checking every
   source file for changes, and with `DEBUG = True`. Django's documentation says not to use it in production.
4. **Every game request opens a new PostgreSQL connection.** That is why PostgreSQL used 35 to 72% CPU. Keeping
   connections open (`CONN_MAX_AGE`) brings it down to about 10%, but only together with a real application server:
   with the development server, which starts a new thread for every request, the kept connections piled up until
   PostgreSQL refused new ones ("remaining connection slots are reserved"), which caused the 14 errors in the
   experiment. gunicorn has a fixed number of threads (16 here), so it uses at most 16 connections.
5. **A whole class signing in at once is refused.** Core allows 20 logins per minute per client address. Tested on
   the normal stack: of 25 quick logins from one address, 20 succeeded and 5 got `429 Too Many Requests`. Students in
   a university lab or on the faculty Wi-Fi usually share one public address, so in a class of 50 that signs in at the
   start, about 30 would have to wait a minute. This did not affect the measurements above, because the load-test
   stack raises the limit.

## Recommendations

| What | Who | Why |
|---|---|---|
| Run game on gunicorn (for example 4 workers × 4 threads) instead of `runserver`, in `services/game/Dockerfile` | Piotr (game), Kajetan (review) | Finding 2 and 3: p95 from 600 ms to 210 ms |
| Read `DEBUG` from the environment, default off in the container | Piotr | Finding 3; `DEBUG = True` also shows internal details on errors, which belongs in the security review (SCRUM-100) |
| Keep database connections open (`CONN_MAX_AGE`), but only together with gunicorn | Piotr | Finding 4 |
| Raise the login limit or count it per account instead of per address | Kiryl (core) | Finding 5 |
| Repeat this test on the handover machine before the handover | Kajetan | Finding 2: the result depends on the machine |

After the game change, run `load/run.sh` again and add the result to the table.

## Reproduce

```sh
docker compose stop
docker compose -p questclass-load -f docker-compose.yml -f load/compose.yml up --build --wait
load/run.sh baseline
```

Keep the laptop awake and plugged in during a run: if it sleeps, the sign-in tokens expire and the run is worthless
(this happened once and that run is not in the table).
