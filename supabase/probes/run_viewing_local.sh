#!/usr/bin/env bash
# SAN-1761 viewing transaction: disposable PostgreSQL only.
# Never connects to hosted Supabase, native OpenBot or legacy MDE.
set -euo pipefail
cd "$(dirname "$0")/../.."
# Check the Bun/Node types with the pinned workspace dependencies before SQL QA.
if [[ ! -x node_modules/.bin/tsc ]]; then
  echo 'Install pinned workspace dependencies with bun install --frozen-lockfile before SQL QA.' >&2
  exit 1
fi
bunx --no-install tsc -p examples/mde/rentals/tsconfig.json --noEmit
name="mde-viewing-qa-$(id -u)-$$"
qa_password="$(openssl rand -hex 24)"
logs="$(mktemp -d /tmp/mde-viewing-logs.XXXXXX)"
image='postgres@sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675'
cleanup() {
  docker stop "$name" >/dev/null 2>&1 || true
  rm -rf -- "$logs"
}
trap cleanup EXIT
POSTGRES_PASSWORD="$qa_password" docker run --rm -d --name "$name" --publish 127.0.0.1::5432 \
  -e POSTGRES_PASSWORD -e POSTGRES_DB=mde_viewing_qa \
  "$image" >/dev/null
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
create schema if not exists extensions;
create extension if not exists pgcrypto schema extensions;
SQL
sql -1 < supabase/probes/local_rls_bootstrap.sql
sql -1 < supabase/migrations/20261130205557_harden_data_api_default_permissions.sql
for migration in supabase/migrations/*.sql; do
  [[ "$(basename "$migration")" == 20261130205557_harden_data_api_default_permissions.sql ]] && continue
  sql -1 < "$migration"
done

sql -1 < supabase/probes/rental_viewing.sql

# Two concurrent retries with one key must commit exactly one transaction.
sql -c "create table public.qa_barrier(id integer); grant select on public.qa_barrier to mde_business_login;" >/dev/null
run_request() {
  docker exec -i "$name" psql -X -A -t -v ON_ERROR_STOP=1 -U postgres -d mde_viewing_qa -q <<'SQL'
insert into public.qa_barrier values (1);
do $$
declare i integer := 0;
begin
  while (select count(*) from public.qa_barrier) < 2 and i < 200 loop
    perform pg_sleep(0.02);
    i := i + 1;
  end loop;
  if (select count(*) from public.qa_barrier) <> 2 then
    raise exception 'concurrency barrier did not meet';
  end if;
end $$;
set session authorization mde_business_login;
select public.qa_actor_token('11111111-1111-4111-8111-111111111111',
                             clock_timestamp() + interval '55 seconds') as t \gset
select mde_private.request_viewing(
  :'t',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
  (select future_at from public.qa_params),
  'Concurrent probe',
  'rv:concurrent-1'
);
SQL
}
run_request > "$logs/concurrent-1.log" 2>&1 &
first=$!
run_request > "$logs/concurrent-2.log" 2>&1 &
second=$!
wait "$first"
wait "$second"

committed="$(sql -At -c "select response::text from public.idempotency_keys where key = 'rv:concurrent-1';")"
python3 - "$logs/concurrent-1.log" "$logs/concurrent-2.log" "$committed" <<'PY'
import json, sys
receipts = []
for path in sys.argv[1:3]:
    lines = [l.strip() for l in open(path) if l.strip().startswith('{')]
    if not lines:
        raise SystemExit(f'no receipt returned by {path}')
    receipts.append(json.loads(lines[-1]))
committed = json.loads(sys.argv[3])
if {r.get('idempotent_replay') for r in receipts} != {True, False}:
    raise SystemExit(f'expected one first write and one replay: {receipts}')
for key in ('lead_id', 'showing_id', 'apartment_id', 'scheduled_at', 'status'):
    if receipts[0].get(key) != receipts[1].get(key) or receipts[0].get(key) != committed.get(key):
        raise SystemExit(f'receipt mismatch on {key}: {receipts} committed={committed}')
print('concurrent receipts match')
PY

test "$(sql -At -c "select count(*) from public.leads where idempotency_key = 'rv:concurrent-1';")" = 1
test "$(sql -At -c "select count(*) from public.showings s join public.leads l on l.id = s.lead_id where l.idempotency_key = 'rv:concurrent-1';")" = 1
test "$(sql -At -c "select count(*) from public.idempotency_keys where key = 'rv:concurrent-1';")" = 1
test "$(sql -At -c 'select count(*) from public.leads;')" = 3
test "$(sql -At -c 'select count(*) from public.showings;')" = 3
test "$(sql -At -c 'select count(*) from public.idempotency_keys;')" = 4
sql -c 'drop table public.qa_barrier;' >/dev/null

# SAN-1783: exercise the same restricted login used by the business runtime.
runtime_sql() {
  docker exec -i "$name" psql -X -Atq -v ON_ERROR_STOP=1 -U mde_business_login -d mde_viewing_qa "$@"
}
runtime_sql <<'SQL' >/dev/null
select mde_private.request_viewing(
  public.qa_actor_token('22222222-2222-4222-8222-222222222222',
                         clock_timestamp() + interval '55 seconds'),
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid,
  (select future_at from public.qa_params),
  'Isolation probe B',
  'rv:isolation-b'
);
SQL
# Privileged fixture truth is independent of the restricted RPC results.
a_expected="$(sql -At -c "select string_agg(s.id::text, ',' order by s.id) from public.leads l join public.showings s on s.lead_id = l.id where l.user_id = '11111111-1111-4111-8111-111111111111';")"
b_expected="$(sql -At -c "select string_agg(s.id::text, ',' order by s.id) from public.leads l join public.showings s on s.lead_id = l.id where l.user_id = '22222222-2222-4222-8222-222222222222';")"
test -n "$a_expected"; test -n "$b_expected"
actual="$(runtime_sql <<'SQL'
do $$
begin
  if session_user <> 'mde_business_login' or current_user <> 'mde_business_login' then
    raise exception 'isolation probe requires the restricted runtime login';
  end if;
end $$;
select string_agg(viewing_id::text, ',' order by viewing_id)
from mde_private.list_my_viewings(public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds'), 50, null, null);
select string_agg(viewing_id::text, ',' order by viewing_id)
from mde_private.list_my_viewings(public.qa_actor_token('22222222-2222-4222-8222-222222222222', clock_timestamp() + interval '55 seconds'), 50, null, null);
select count(*)
from mde_private.list_my_viewings(public.qa_actor_token('55555555-5555-4555-8555-555555555555', clock_timestamp() + interval '55 seconds'), 50, null, null);

-- A valid bearer token identifies its signed subject. Changing the subject
-- while retaining A's signature is forgery, not a legitimately signed B token.
do $$
declare
  a text := public.qa_actor_token('11111111-1111-4111-8111-111111111111', clock_timestamp() + interval '55 seconds');
  b text := public.qa_actor_token('22222222-2222-4222-8222-222222222222', clock_timestamp() + interval '55 seconds');
  invalid_token text;
  rejected boolean;
begin
  foreach invalid_token in array array[
    a || 'x',
    split_part(b, '.', 1) || '.' || split_part(a, '.', 2)
  ] loop
    rejected := false;
    begin
      perform 1 from mde_private.list_my_viewings(invalid_token, 50, null, null);
    exception when sqlstate '28000' then
      rejected := true;
    end;
    if not rejected then
      raise exception 'forged actor token was accepted';
    end if;
  end loop;
end $$;
SQL
)"
test "$actual" = "$(printf '%s\n%s\n0' "$a_expected" "$b_expected")"
echo 'Cross-customer viewing isolation and forged-token rejection: PASS'
sql -c 'revoke select on public.qa_params from mde_business_login;' >/dev/null

# The runtime login is a passwordless LOGIN with one public reader membership.
test "$(sql -At -c "select rolcanlogin and not rolinherit and not rolbypassrls from pg_roles where rolname = 'mde_business_login';")" = t
test "$(sql -At -c "select pg_authid.rolpassword is null from pg_authid where rolname = 'mde_business_login';")" = t
test "$(sql -At -c "select count(*) from pg_auth_members m join pg_roles r on r.oid = m.member join pg_roles g on g.oid = m.roleid where r.rolname = 'mde_business_login';")" = 1
test "$(sql -At -c "select count(*) from pg_auth_members m join pg_roles r on r.oid = m.member join pg_roles g on g.oid = m.roleid where r.rolname = 'mde_business_login' and g.rolname = 'mde_rental_reader' and not m.admin_option and m.set_option and not m.inherit_option;")" = 1
test "$(sql -At -c "select count(*) from information_schema.role_table_grants where grantee = 'mde_business_login';")" = 0
test "$(sql -At -c "select has_table_privilege('mde_business_writer','public.apartments','UPDATE');")" = f
test "$(sql -At -c "select has_column_privilege('mde_business_writer','public.apartments','id','SELECT');")" = f
test "$(sql -At -c "select has_column_privilege('mde_business_writer','public.landlord_profiles','user_id','SELECT');")" = f
test "$(sql -At -c "select has_function_privilege('mde_business_writer','mde_private.resolve_listing_broker(uuid)','EXECUTE');")" = t
test "$(sql -At -c "select has_column_privilege('mde_business_writer','mde_private.actor_token_keys','secret','SELECT');")" = f
test "$(sql -At -c "select has_column_privilege('mde_business_writer','public.user_roles','user_id','SELECT');")" = f
test "$(sql -At -c "select has_column_privilege('mde_listing_resolver','public.user_roles','user_id','SELECT');")" = t
test "$(sql -At -c "select has_schema_privilege('mde_listing_resolver','mde_private','CREATE');")" = f
test "$(sql -At -c "select count(*) from information_schema.column_privileges where grantee = 'mde_listing_resolver' and table_schema = 'public' and privilege_type = 'SELECT';")" = 8
test "$(sql -At -c "select count(*) from pg_policies where schemaname = 'public' and 'mde_listing_resolver' = any(roles);")" = 3
test "$(sql -At -c "select has_function_privilege('mde_business_writer','mde_private.verify_actor_token(text)','EXECUTE');")" = t
test "$(sql -At -c "select has_function_privilege('mde_business_login','mde_private.verify_actor_token(text)','EXECUTE');")" = f
test "$(sql -At -c "select proowner = 'mde_token_verifier'::regrole from pg_proc where oid = 'mde_private.verify_actor_token(text)'::regprocedure;")" = t
test "$(sql -At -c "select proowner = 'mde_listing_resolver'::regrole from pg_proc where oid = 'mde_private.resolve_listing_broker(uuid)'::regprocedure;")" = t
test "$(sql -At -c "select not rolcanlogin and not rolinherit and not rolbypassrls from pg_roles where rolname = 'mde_listing_resolver';")" = t
test "$(sql -At -c "select has_function_privilege('mde_business_login','mde_private.resolve_listing_broker(uuid)','EXECUTE');")" = f
test "$(sql -At -c "select has_function_privilege('mde_token_verifier','extensions.hmac(bytea,bytea,text)','EXECUTE');")" = t

test "$(sql -At -c "select has_schema_privilege('mde_business_writer','mde_private','CREATE');")" = f
test "$(sql -At -c "select has_schema_privilege('mde_token_verifier','mde_private','CREATE');")" = f
test "$(sql -At -c "select has_schema_privilege('mde_business_login','mde_private','CREATE');")" = f
test "$(sql -At -c "select not rolcanlogin and not rolinherit and not rolbypassrls from pg_roles where rolname = 'mde_business_writer';")" = t
test "$(sql -At -c "select not rolcanlogin and not rolinherit and not rolbypassrls from pg_roles where rolname = 'mde_token_verifier';")" = t
test "$(sql -At -c "select proowner = 'mde_business_writer'::regrole from pg_proc where oid = 'mde_private.request_viewing(text,uuid,timestamp with time zone,text,text)'::regprocedure;")" = t
test "$(sql -At -c "select proowner = 'mde_business_writer'::regrole from pg_proc where oid = 'mde_private.list_my_viewings(text,integer,timestamp with time zone,uuid)'::regprocedure;")" = t
test "$(sql -At -c "select proowner = 'mde_token_verifier'::regrole from pg_proc where oid = 'mde_private.verify_actor_token(text)'::regprocedure;")" = t
test "$(sql -At -c "select coalesce(array_to_string(proconfig, ','), '') like '%search_path=%' from pg_proc where oid = 'mde_private.request_viewing(text,uuid,timestamp with time zone,text,text)'::regprocedure;")" = t
test "$(sql -At -c "select coalesce(array_to_string(proconfig, ','), '') like '%search_path=%' from pg_proc where oid = 'mde_private.list_my_viewings(text,integer,timestamp with time zone,uuid)'::regprocedure;")" = t
test "$(sql -At -c "select coalesce(array_to_string(proconfig, ','), '') like '%search_path=%' from pg_proc where oid = 'mde_private.verify_actor_token(text)'::regprocedure;")" = t
test "$(sql -At -c "select has_function_privilege('anon','mde_private.request_viewing(text,uuid,timestamp with time zone,text,text)','EXECUTE');")" = f
test "$(sql -At -c "select has_function_privilege('anon','mde_private.list_my_viewings(text,integer,timestamp with time zone,uuid)','EXECUTE');")" = f
test "$(sql -At -c "select has_function_privilege('anon','mde_private.verify_actor_token(text)','EXECUTE');")" = f
test "$(sql -At -c "select not rolcanlogin from pg_roles where rolname = 'mde_token_verifier';")" = t
test "$(sql -At -c "select count(*) from pg_auth_members m join pg_roles r on r.oid = m.member join pg_roles g on g.oid = m.roleid where g.rolname = 'mde_token_verifier' and r.rolname <> 'postgres';")" = 0

# The writer cannot read the signing key either.
if sql -c "set role mde_business_writer; select secret from mde_private.actor_token_keys" >/dev/null 2>&1; then
  echo 'Business writer can read the actor token key' >&2
  exit 1
fi

# The login cannot read the actor token key.
if docker exec -i "$name" psql -X -U mde_business_login -d mde_viewing_qa -c 'select secret from mde_private.actor_token_keys' >/dev/null 2>&1; then
  echo 'Runtime login can read the actor token key' >&2
  exit 1
fi

# Complete revocation: NOLOGIN blocks new sessions, termination ends existing ones.
docker exec -i "$name" psql -X -U mde_business_login -d mde_viewing_qa -c 'select pg_sleep(30)' \
  > "$logs/session.log" 2>&1 &
session_pid=$!
session_seen=false
for _ in $(seq 1 20); do
  if [ "$(sql -At -c "select count(*) from pg_stat_activity where usename = 'mde_business_login';")" -ge 1 ]; then
    session_seen=true
    break
  fi
  sleep 0.5
done
test "$session_seen" = true
sql -c 'alter role mde_business_login nologin;' >/dev/null
if docker exec "$name" psql -X -U mde_business_login -d mde_viewing_qa -c 'select 1' >/dev/null 2>&1; then
  echo 'NOLOGIN accepted a new runtime session' >&2
  exit 1
fi
test "$(sql -At -c "select count(*) from (select pg_terminate_backend(pid) from pg_stat_activity where usename = 'mde_business_login' and pid <> pg_backend_pid()) t where t.pg_terminate_backend;")" -ge 1
wait "$session_pid" || true
grep -qiE 'terminating connection|server closed the connection' "$logs/session.log"
test "$(sql -At -c "select count(*) from pg_stat_activity where usename = 'mde_business_login';")" = 0
# Reapplying cluster-global role DDL must preserve an operator-disabled login.
role_migration=supabase/migrations/20261205180000_mde_business_runtime_roles.sql
cmp supabase/schemas/_custom/business_runtime_roles.sql "$role_migration"
sql -1 < "$role_migration" >/dev/null
test "$(sql -At -c "select not rolcanlogin from pg_roles where rolname = 'mde_business_login';")" = t
# Exercise preservation with a disposable, random credential; no secret output.
# Send the disposable random credential over stdin, never a process argument.
printf "alter role mde_business_login login password '%s';\n" "$qa_password" | sql >/dev/null
sql -1 < "$role_migration" >/dev/null
test "$(sql -At -c "select rolcanlogin and rolpassword is not null from pg_authid where rolname = 'mde_business_login';")" = t
echo 'Role DDL replay preserves disabled login and provisioned credential: PASS'
echo 'Runtime login revocation (NOLOGIN + terminate): PASS'

echo 'RENTAL VIEWING PROBE: PASS (token identity, cross-customer isolation, owner + agency read, revocation, rollback, concurrency).'

# Use the same fixture and restricted login, not a second database or hosted data.
# Require exactly one loopback mapping. Do not accept a wildcard or IPv6 fallback.
port="$(docker port "$name" 5432/tcp | sed -n 's/^127\.0\.0\.1://p')"
if [[ ! "$port" =~ ^[0-9]{1,5}$ ]] || (( 10#$port < 1 || 10#$port > 65535 )); then
  echo 'Invalid disposable PostgreSQL loopback port' >&2
  exit 1
fi
# SQL-only fixture helper still has EXECUTE here. The runtime must reject this extra
# capability; then revoke fixture-only grants before testing the canonical adapter.
MDE_RENTALS_QA_EXPECT_DRIFT=1 \
MDE_RENTALS_QA_URL="postgresql://mde_business_login:${qa_password}@127.0.0.1:${port}/mde_viewing_qa" \
  bun test tests/mde-rentals-postgres.integration.test.ts --test-name-pattern 'runtime refuses a drifted restricted login'
sql -c 'revoke execute on function public.qa_actor_token(uuid,timestamp with time zone) from public,mde_business_login;' >/dev/null
sql -c 'revoke execute on function public.qa_actor_token_at(uuid,timestamp with time zone,timestamp with time zone) from public,mde_business_login;' >/dev/null
# SAN-1780 isolated actor candidate. The real dedicated login, not a SET ROLE
# from a privileged session, resolves only the pinned native development issuer.
# Send the disposable random credential over stdin, never a process argument.
printf "alter role mde_actor_resolver_login login password '%s';\n" "$qa_password" | sql >/dev/null
sql <<'SQL' >/dev/null
insert into public.profiles(id, identity_issuer, identity_subject, email) values
 ('11111111-1111-4111-8111-111111111112','mde-native-development','qa-native-a','native-a@example.invalid'),
 ('22222222-2222-4222-8222-222222222223','mde-native-development','qa-native-b','native-b@example.invalid'),
 ('33333333-3333-4333-8333-333333333334','other-issuer','qa-native-foreign','native-foreign@example.invalid');
SQL
MDE_ACTOR_RESOLVER_QA_URL="postgresql://mde_actor_resolver_login:${qa_password}@127.0.0.1:${port}/mde_viewing_qa" \
MDE_RENTALS_QA_URL="postgresql://mde_business_login:${qa_password}@127.0.0.1:${port}/mde_viewing_qa" \
  bun test tests/mde-rentals-actor-postgres.integration.test.ts tests/mde-rentals-postgres.integration.test.ts agent-mastra/src/mastra/mde-rentals-native.integration.test.ts agent-mastra/src/mastra/private-run-authority.test.ts

# The resolver also needs schema USAGE on its capability role.
sql -c 'revoke usage on schema mde_private from mde_actor_resolver;' >/dev/null
MDE_ACTOR_QA_SCHEMA_DRIFT=1 \
MDE_ACTOR_RESOLVER_QA_URL="postgresql://mde_actor_resolver_login:${qa_password}@127.0.0.1:${port}/mde_viewing_qa" \
  bun test tests/mde-rentals-actor-postgres.integration.test.ts --test-name-pattern 'resolver denies missing schema USAGE'
sql -c 'grant usage on schema mde_private to mde_actor_resolver;' >/dev/null

# Negative schema drift: required USAGE is distinct from EXECUTE.
for role in mde_business_login mde_rental_reader; do
  sql -c "revoke usage on schema mde_private from $role;" >/dev/null
  MDE_RENTALS_QA_EXPECT_DRIFT=1 \
  MDE_RENTALS_QA_URL="postgresql://mde_business_login:${qa_password}@127.0.0.1:${port}/mde_viewing_qa" \
    bun test tests/mde-rentals-postgres.integration.test.ts --test-name-pattern 'runtime refuses a drifted restricted login'
  sql -c "grant usage on schema mde_private to $role;" >/dev/null
done

# Negative role-drift test: reduce permissions in the disposable fixture.
# Every failure exits through cleanup, which destroys the entire --rm container.
sql -c 'grant mde_rental_reader to mde_business_login with set false, inherit false, admin false;' >/dev/null
MDE_RENTALS_QA_EXPECT_DRIFT=1 \
MDE_RENTALS_QA_URL="postgresql://mde_business_login:${qa_password}@127.0.0.1:${port}/mde_viewing_qa" \
  bun test tests/mde-rentals-postgres.integration.test.ts --test-name-pattern 'runtime refuses a drifted restricted login'
