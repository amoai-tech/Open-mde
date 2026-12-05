#!/usr/bin/env bash
# SAN-1761 viewing transaction: disposable PostgreSQL only.
# Never connects to hosted Supabase, native OpenBot or legacy MDE.
set -euo pipefail
cd "$(dirname "$0")/../.."
name="mde-viewing-qa-$(id -u)-$$"
qa_password="$(openssl rand -hex 24)"
image='postgres@sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675'
docker run --rm -d --name "$name" \
  -e POSTGRES_PASSWORD="$qa_password" -e POSTGRES_DB=mde_viewing_qa \
  "$image" >/dev/null
trap 'docker stop "$name" >/dev/null 2>&1 || true' EXIT
ready=false
for _ in $(seq 1 30); do
  if docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres -d mde_viewing_qa; then
    ready=true
    break
  fi
  sleep 1
done
test "$ready" = true
sql() {
  docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_viewing_qa "$@"
}
sql <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
SQL
sql -1 < supabase/probes/local_rls_bootstrap.sql
sql -1 < supabase/migrations/20261130205557_harden_data_api_default_permissions.sql
for migration in supabase/migrations/*.sql; do
  [[ "$(basename "$migration")" == 20261130205557_harden_data_api_default_permissions.sql ]] && continue
  sql -1 < "$migration"
done

sql -1 < supabase/probes/rental_viewing.sql

# Two concurrent retries with one key must commit exactly one transaction.
run_request() {
  docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_viewing_qa -q <<'SQL'
set session authorization mde_business_login;
select set_config('mde.business_actor_id', '11111111-1111-4111-8111-111111111111', false);
select mde_private.request_viewing(
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
  '2026-12-14 16:00:00-05'::timestamptz,
  'Concurrent probe',
  'rv:concurrent-1'
);
SQL
}
run_request > /tmp/mde-viewing-concurrent-1.log 2>&1 &
first=$!
run_request > /tmp/mde-viewing-concurrent-2.log 2>&1 &
second=$!
wait "$first"
wait "$second"

test "$(sql -At -c "select count(*) from public.leads where idempotency_key = 'rv:concurrent-1';")" = 1
test "$(sql -At -c "select count(*) from public.showings s join public.leads l on l.id = s.lead_id where l.idempotency_key = 'rv:concurrent-1';")" = 1
test "$(sql -At -c "select count(*) from public.idempotency_keys where key = 'rv:concurrent-1';")" = 1
test "$(sql -At -c 'select count(*) from public.leads;')" = 3
test "$(sql -At -c 'select count(*) from public.showings;')" = 3
test "$(sql -At -c 'select count(*) from public.idempotency_keys;')" = 4

# The runtime login is a real LOGIN with no table privileges and no writer membership.
test "$(sql -At -c "select rolcanlogin and not rolinherit and not rolbypassrls from pg_roles where rolname = 'mde_business_login';")" = t
test "$(sql -At -c "select count(*) from pg_auth_members m join pg_roles r on r.oid = m.member join pg_roles g on g.oid = m.roleid where r.rolname = 'mde_business_login' and g.rolname = 'mde_business_writer';")" = 0
test "$(sql -At -c "select count(*) from pg_auth_members m join pg_roles r on r.oid = m.member join pg_roles g on g.oid = m.roleid where r.rolname = 'mde_business_login' and g.rolname in ('mde_rental_reader','mde_business_reader');")" = 2
test "$(sql -At -c "select has_table_privilege('mde_business_writer','public.apartments','UPDATE');")" = f
test "$(sql -At -c "select has_column_privilege('mde_business_writer','public.apartments','id','SELECT');")" = t

# Complete revocation: NOLOGIN blocks new sessions, termination ends existing ones.
docker exec -i "$name" psql -X -U mde_business_login -d mde_viewing_qa -c 'select pg_sleep(30)' \
  > /tmp/mde-viewing-session.log 2>&1 &
session_pid=$!
sleep 1
sql -c 'alter role mde_business_login nologin;' >/dev/null
if docker exec "$name" psql -X -U mde_business_login -d mde_viewing_qa -c 'select 1' >/dev/null 2>&1; then
  echo 'NOLOGIN accepted a new runtime session' >&2
  exit 1
fi
sql -c "select pg_terminate_backend(pid) from pg_stat_activity where usename = 'mde_business_login' and pid <> pg_backend_pid();" >/dev/null
wait "$session_pid" || true
grep -qiE 'terminating connection|server closed the connection|FATAL' /tmp/mde-viewing-session.log
test "$(sql -At -c "select count(*) from pg_stat_activity where usename = 'mde_business_login';")" = 0
sql -c 'alter role mde_business_login login;' >/dev/null
echo 'Runtime login revocation (NOLOGIN + terminate): PASS'

echo 'RENTAL VIEWING PROBE: PASS (owner + agency read, revocation, rollback, concurrency).'
