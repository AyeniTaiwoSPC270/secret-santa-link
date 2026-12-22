#!/usr/bin/env bash
# Runs the database tests against a SCRATCH Postgres 15+ database.
# DATABASE_URL must be a "postgres" superuser connection whose database name contains "scratch" or ends in "_test".
# WARNING: this drops and recreates the public schema.
set -euo pipefail
: "${DATABASE_URL:?set DATABASE_URL to a superuser connection to a scratch database}"
DB_NAME="${DATABASE_URL##*/}"; DB_NAME="${DB_NAME%%\?*}"
case "$DB_NAME" in *scratch*|*_test) ;; *) echo "refusing: database name must contain 'scratch' or end in '_test'" >&2; exit 1;; esac
cd "$(dirname "$0")/.."
export PGOPTIONS="--client-min-messages=warning"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
drop schema if exists public cascade;
create schema public;
drop schema if exists extensions cascade;
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
grant usage on schema public to anon, authenticated;
-- Supabase grants new functions and tables in public to the API roles by default; simulate that.
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
SQL
for m in migrations/*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$m"; done
# Every migration must be safe to apply a second time, and must not reopen anything when it is.
for m in migrations/*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$m" >/dev/null || { echo "FAIL: $m is not re-runnable" >&2; exit 1; }; done
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f tests/helpers.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f tests/rpc_tests.sql

q() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -At -q -c "$1"; }
fail() { echo "FAIL: $1" >&2; exit 1; }
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
new_group() { q "select g->>'slug' || ' ' || (g->>'organizer_token') from (select create_group('Race', 'Org', null, null, null, null) g) s"; }

# Concurrency 1: 16 parallel draws produce exactly one draw.
read -r SLUG TOKEN <<<"$(new_group)"
for i in 1 2 3 4 5 6; do q "select test.j('$SLUG', 'Friend $i', null)" >/dev/null; done
for i in $(seq 1 16); do (q "select test.d('$SLUG', '$TOKEN')" >"$OUT/draw$i" 2>&1 && touch "$OUT/ok$i") & done
wait
[ "$(ls "$OUT" | grep -c '^ok')" = 1 ] || fail "$(ls "$OUT" | grep -c '^ok') of 16 parallel draws succeeded, expected 1"
[ "$(grep -l 'already been drawn' "$OUT"/draw* | wc -l)" = 15 ] || fail "the other 15 draws must say it is already drawn"
[ "$(q "select count(*) from assignments a join groups g on g.id = a.group_id where g.slug = '$SLUG'")" = 7 ] || fail "parallel draws left the wrong number of assignments"

# Concurrency 2: 16 parallel joins with one name let exactly one in.
read -r SLUG TOKEN <<<"$(new_group)"
for i in $(seq 1 16); do q "select test.j('$SLUG', 'Same Name', null)" >/dev/null 2>&1 & done
wait
[ "$(q "select count(*) from members m join groups g on g.id = m.group_id where g.slug = '$SLUG'")" = 2 ] || fail "parallel joins duplicated a name"

# Concurrency 3: parallel joins never pass the 50 member cap.
read -r SLUG TOKEN <<<"$(new_group)"
q "insert into members (group_id, name, name_key, token_hashes, recovery_hash, joined_at) select id, 'm' || i, 'm' || i, '{}', 'x', now() - interval '1 hour' from groups, generate_series(1, 47) i where slug = '$SLUG'" >/dev/null
for i in $(seq 1 16); do q "select test.j('$SLUG', 'Late $i', null)" >/dev/null 2>&1 & done
wait
[ "$(q "select count(*) from members m join groups g on g.id = m.group_id where g.slug = '$SLUG'")" = 50 ] || fail "parallel joins passed the member cap"

# Concurrency 4: joins racing a draw are either in the ring or refused, never left without a match.
read -r SLUG TOKEN <<<"$(new_group)"
for i in 1 2 3; do q "select test.j('$SLUG', 'Friend $i', null)" >/dev/null; done
for i in $(seq 1 6); do q "select test.j('$SLUG', 'Racer $i', null)" >/dev/null 2>&1 & done
(for i in $(seq 1 20); do q "select test.d('$SLUG', '$TOKEN')" >/dev/null 2>&1 && break; done) & # a join can slip in between counting and drawing
wait
[ "$(q "select drawn_at is not null from groups where slug = '$SLUG'")" = t ] || fail "the racing draw never went through"
[ "$(q "select count(*) from members m join groups g on g.id = m.group_id left join assignments a on a.giver_id = m.id where g.slug = '$SLUG' and a.giver_id is null")" = 0 ] || fail "someone joined during the draw and has no match"

# Concurrency 5: parallel wrong recovery codes are all counted, so guessing in parallel does not beat the lock.
read -r SLUG TOKEN <<<"$(new_group)"
for i in $(seq 1 16); do q "select recover('$SLUG', 'Org', 'AAAA$i')" >"$OUT/rec$i" 2>&1 & done
wait
[ "$(grep -l 'Too many tries' "$OUT"/rec* | wc -l)" -ge 11 ] || fail "parallel recovery guesses slipped past the lock"
q "delete from groups" >/dev/null
echo "database tests passed"
