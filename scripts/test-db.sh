#!/usr/bin/env bash
# Runs the migrations and schema tests against a throwaway local Postgres.
# Needs Postgres 15+ binaries (initdb, pg_ctl, psql) on PATH or in /usr/lib/postgresql/*/bin.
set -euo pipefail
cd "$(dirname "$0")/.."

PG_BIN="$(dirname "$(command -v initdb || ls -d /usr/lib/postgresql/*/bin/initdb | tail -1)")"
DATA="$(mktemp -d)"
PORT="${TEST_DB_PORT:-54329}"
trap '"$PG_BIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"' EXIT

"$PG_BIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
"$PG_BIN/pg_ctl" -D "$DATA" -o "-p $PORT -k $DATA -c listen_addresses=''" -w start >/dev/null

PSQL=(psql -h "$DATA" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
# schema_test.sql counts every player, so it runs before the others add theirs.
for f in supabase/tests/schema_test.sql supabase/tests/raids_test.sql supabase/tests/availability_test.sql supabase/tests/plans_test.sql supabase/tests/pings_test.sql supabase/tests/signups_test.sql supabase/tests/placeholders_test.sql supabase/tests/raiders_test.sql supabase/tests/discord_names_test.sql supabase/tests/activity_test.sql supabase/tests/player_pings_test.sql; do "${PSQL[@]}" -f "$f"; done
