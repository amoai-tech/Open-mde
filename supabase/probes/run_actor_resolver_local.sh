#!/usr/bin/env bash
# SAN-1780: restricted actor resolver + actor-token contract against a fresh disposable PostgreSQL.
# Loopback only. Never connects to hosted Supabase, native OpenBot or legacy MDE.
set -euo pipefail
cd "$(dirname "$0")/../.."
name="mde-actor-resolver-qa-$(id -u)-$$"
qa_password="$(openssl rand -hex 24)"
admin_password="$(openssl rand -hex 24)"
token_key="$(openssl rand -hex 32)"
image='postgres@sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675'
trap 'docker stop "$name" >/dev/null 2>&1 || true' EXIT
# The default database name is `postgres`, the same one the production adapter pins.
docker run --rm -d --name "$name" --publish 127.0.0.1::5432 \
  -e POSTGRES_PASSWORD="$admin_password" "$image" >/dev/null
ready=false
for _ in $(seq 1 30); do
  if docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres -d postgres; then ready=true; break; fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo "Disposable PostgreSQL did not become ready" >&2
  exit 1
fi
sql() { docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
sql <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema if not exists extensions;
create extension if not exists pgcrypto schema extensions;
SQL
sql -1 < supabase/probes/local_rls_bootstrap.sql
for migration in supabase/migrations/*.sql; do sql -1 < "$migration" >/dev/null; done
# Disposable PostgreSQL's extension-owned view has the same PUBLIC grant as the hosted catalog.
sql -c 'create extension if not exists pg_stat_statements with schema extensions;' >/dev/null
# Two customers under the native issuer, plus the same subject under a foreign issuer.
sql >/dev/null <<SQL
insert into public.profiles(id, identity_issuer, identity_subject, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'mde-native-development', 'qa-ana', 'ana@example.invalid'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'mde-native-development', 'qa-carlos', 'carlos@example.invalid'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'other-issuer', 'qa-ana', 'foreign@example.invalid'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'other-issuer', 'qa-foreign-only', 'foreign-only@example.invalid');
insert into mde_private.actor_token_keys(id, secret) values ('primary', '$token_key');
alter role mde_actor_resolver_login login password '$qa_password';
SQL
port="$(docker port "$name" 5432/tcp | sed -n 's/^127\.0\.0\.1://p')"
[[ "$port" =~ ^[0-9]+$ ]]
# A wrong inherited database must not redirect the adapter, which pins its own.
run_actor_clean() {
  PG_DATABASE=wrong_database PGDATABASE=wrong_database \
  MDE_ACTOR_RESOLVER_QA_DRIFT=0 \
  MDE_ACTOR_RESOLVER_QA_URL="postgresql://mde_actor_resolver_login:${qa_password}@127.0.0.1:${port}/postgres" \
  MDE_ACTOR_RESOLVER_QA_ADMIN_URL="postgresql://postgres:${admin_password}@127.0.0.1:${port}/postgres" \
  MDE_ACTOR_RESOLVER_QA_TOKEN_KEY="$token_key" \
    bun test agent-mastra/src/mastra/actor-postgres.integration.test.ts
}
run_actor_clean
# Grant drift must be refused by the resolver's own catalog audit, not trusted.
sql -c 'grant select on public.profiles to mde_actor_resolver;' >/dev/null
run_actor_drift() {
  PG_DATABASE=wrong_database PGDATABASE=wrong_database MDE_ACTOR_RESOLVER_QA_DRIFT=1 \
  MDE_ACTOR_RESOLVER_QA_URL="postgresql://mde_actor_resolver_login:${qa_password}@127.0.0.1:${port}/postgres" \
  MDE_ACTOR_RESOLVER_QA_ADMIN_URL="postgresql://postgres:${admin_password}@127.0.0.1:${port}/postgres" \
  MDE_ACTOR_RESOLVER_QA_TOKEN_KEY="$token_key" \
    bun test agent-mastra/src/mastra/actor-postgres.integration.test.ts
}
run_actor_drift
sql -c 'revoke select on public.profiles from mde_actor_resolver;' >/dev/null
# Database-level CREATE can create new schemas even when no existing schema grants it.
sql -c 'grant create on database postgres to mde_actor_resolver;' >/dev/null
run_actor_drift
sql -c 'revoke create on database postgres from mde_actor_resolver;' >/dev/null
sql -c 'grant create on database postgres to mde_actor_resolver_login;' >/dev/null
run_actor_drift
sql -c 'revoke create on database postgres from mde_actor_resolver_login;' >/dev/null
sql -c 'grant create on database postgres to public;' >/dev/null
run_actor_drift
sql -c 'revoke create on database postgres from public;' >/dev/null
# An explicit grant on an extension-owned relation is not legitimized by the PUBLIC default.
sql -c 'grant select on extensions.pg_stat_statements to mde_actor_resolver;' >/dev/null
run_actor_drift
sql -c 'revoke select on extensions.pg_stat_statements from mde_actor_resolver;' >/dev/null
# Column-level and function-level explicit grants to either resolver role are also refused.
sql -c 'grant select (query) on extensions.pg_stat_statements to mde_actor_resolver_login;' >/dev/null
run_actor_drift
sql -c 'revoke select (query) on extensions.pg_stat_statements from mde_actor_resolver_login;' >/dev/null
sql -c 'grant select (query) on extensions.pg_stat_statements to mde_actor_resolver;' >/dev/null
run_actor_drift
sql -c 'revoke select (query) on extensions.pg_stat_statements from mde_actor_resolver;' >/dev/null
sql -c 'grant execute on function extensions.digest(bytea, text) to mde_actor_resolver_login;' >/dev/null
run_actor_drift
sql -c 'revoke execute on function extensions.digest(bytea, text) from mde_actor_resolver_login;' >/dev/null
sql -c 'grant execute on function extensions.digest(bytea, text) to mde_actor_resolver;' >/dev/null
run_actor_drift
sql -c 'revoke execute on function extensions.digest(bytea, text) from mde_actor_resolver;' >/dev/null
# A relation grant to the login is refused too, not only one to the NOLOGIN role.
sql -c 'grant select on extensions.pg_stat_statements to mde_actor_resolver_login;' >/dev/null
run_actor_drift
sql -c 'revoke select on extensions.pg_stat_statements from mde_actor_resolver_login;' >/dev/null
# Extension-owned sequences are inspected too: make one, then grant its usage to each role.
sql -c 'create sequence extensions.qa_ext_sequence; alter extension pgcrypto add sequence extensions.qa_ext_sequence;' >/dev/null
sql -c 'grant usage on sequence extensions.qa_ext_sequence to mde_actor_resolver;' >/dev/null
run_actor_drift
sql -c 'revoke usage on sequence extensions.qa_ext_sequence from mde_actor_resolver;' >/dev/null
sql -c 'grant usage on sequence extensions.qa_ext_sequence to mde_actor_resolver_login;' >/dev/null
run_actor_drift
sql -c 'revoke usage on sequence extensions.qa_ext_sequence from mde_actor_resolver_login;' >/dev/null
# A non-extension routine with PUBLIC EXECUTE must be refused even without a direct grant.
sql -c 'create function public.qa_public_noop() returns integer language sql immutable as $$ select 1 $$; grant execute on function public.qa_public_noop() to public; grant usage on schema public to mde_actor_resolver;' >/dev/null
run_actor_drift
sql -c 'drop function public.qa_public_noop(); revoke usage on schema public from mde_actor_resolver;' >/dev/null
# Re-run the reviewed-grant contract after the final revoke: PASS now proves the clean state.
run_actor_clean
echo 'Restricted actor resolver, actor token contract and grant drift: PASS'
