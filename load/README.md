# Load test

Checks NFR-05: with 50 users at once, 95% of API responses take less than 1 s. The results and conclusions are in
[`docs/load-test.md`](../docs/load-test.md). Run it by hand on your machine, not in CI: shared CI runners give
unstable timings.

## What it does

[`locustfile.py`](locustfile.py) first sets up the data through the API:

- the admin imports [`accounts.csv`](accounts.csv) (2 teachers, 48 students);
- each teacher creates a group with 24 students, two bonuses and 50 starting points per student.

Then 50 simulated users sign in once and use the API like the frontend does, waiting 1 to 3 s between requests:

- 48 students open their state, the ranking, the shop and their purchases, and sometimes buy a bonus;
- 2 teachers award points and look at the ranking, the purchases and a student's progress.

A refused purchase (too low balance or limit reached, 409) counts as a correct answer.

## Separate stack

The test runs on its own copy of the stack ([`compose.yml`](compose.yml)), with its own database and LDAP, so it does
not fill your development data with test groups. Compared to the normal stack it:

- seeds the accounts from `accounts.csv` into LDAP as well (all with the usual test password);
- raises core's login limit, because every simulated user signs in from this machine;
- serves nginx on port `LOAD_NGINX_PORT` (default 8090) and publishes no database or LDAP port.

Stop the development stack first, so both do not share the CPU.

```sh
docker compose stop
docker compose -p questclass-load -f docker-compose.yml -f load/compose.yml up --build --wait
```

## Run

```sh
load/run.sh baseline
```

50 users start over 50 seconds, then the full load runs for about 5 minutes. The script prints the p50, p95 and p99
per endpoint and the CPU use of game, core and PostgreSQL every 15 s. `results/` (git-ignored) keeps the statistics
as CSV and an HTML report with charts. Keep the laptop awake and plugged in during the run: if it sleeps, the sign-in
tokens expire and the run is worthless.

To watch a run live, start Locust with its web interface instead and open http://localhost:8089:

```sh
cd load && uv run locust -f locustfile.py --host http://localhost:8090
```

Each run creates two new groups, so it can be repeated on the same stack. To start clean, or when done:

```sh
docker compose -p questclass-load -f docker-compose.yml -f load/compose.yml down --volumes
```
