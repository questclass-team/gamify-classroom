#!/usr/bin/env bash
# Runs the standard load test (50 users, 6 minutes) against the load-test stack and prints the
# percentiles per endpoint. Usage: load/run.sh <name>   Results go to load/results/<name>*.
set -euo pipefail

name=${1:?usage: load/run.sh <name>}
host=${LOAD_HOST:-http://localhost:${LOAD_NGINX_PORT:-8090}}
cd "$(dirname "$0")"
mkdir -p results
rm -f results/"$name"*

# Container CPU every 15 s, to see which service is the bottleneck.
(
    while sleep 15; do
        docker stats --no-stream --format '{{.Name}} {{.CPUPerc}}' | grep questclass-load || true
        echo "--"
    done
) > results/"$name"-cpu.txt &
sampler=$!
trap 'kill "$sampler" 2>/dev/null || true' EXIT

status=0
timeout 500 uv run --frozen locust -f locustfile.py --headless -u 50 -r 1 --run-time 6m \
    --host "$host" --csv results/"$name" --html results/"$name".html --only-summary \
    > results/"$name".log 2>&1 || status=$?

uv run --frozen python - "$name" <<'PY'
import csv
import sys

name = sys.argv[1]
print(f"{'endpoint':55} {'reqs':>6} {'fails':>6} {'p50':>6} {'p95':>6} {'p99':>6}")
for row in csv.DictReader(open(f"results/{name}_stats.csv")):
    print(
        f"{row['Name'][:55]:55} {row['Request Count']:>6} {row['Failure Count']:>6}"
        f" {row['50%']:>6} {row['95%']:>6} {row['99%']:>6}"
    )
PY
echo "CPU per container (every 15 s):"
grep -E "game-1|core-1|postgres-1" results/"$name"-cpu.txt \
    | awk '{cpu[$1] = cpu[$1] " " $2} END {for (c in cpu) print " ", c, cpu[c]}'
exit "$status"
