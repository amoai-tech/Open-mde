#!/usr/bin/env bash
# SAN-1782: viewing adapter and tools against a fresh disposable PostgreSQL (real driver, real RPC).
# Never connects to hosted Supabase, native OpenBot or legacy MDE.
set -euo pipefail
cd "$(dirname "$0")/../.."
name="mde-viewing-adapter-qa-$(id -u)-$$"
qa_password="$(openssl rand -hex 24)"
admin_password="$(openssl rand -hex 24)"
image='postgres@sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675'
trap 'docker stop "$name" >/dev/null 2>&1 || true' EXIT
docker run --rm -d --name "$name" --publish 127.0.0.1::5432 \
  -e POSTGRES_PASSWORD="$admin_password" -e POSTGRES_DB=mde_viewing_adapter_qa "$image" >/dev/null
ready=false
for _ in $(seq 1 30); do
  if docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres -d mde_viewing_adapter_qa; then ready=true; break; fi
  sleep 1
done
test "$ready" = true
sql() { docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_viewing_adapter_qa "$@"; }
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
  sql -1 < "$migration" >/dev/null
done
# The canonical synthetic fixture and signing key from the viewing probe, nothing more.
marker="$(grep -n '^create table public.qa_params' supabase/probes/rental_viewing.sql)"
[[ "$marker" =~ ^[0-9]+:create ]]
head -n "$((${marker%%:*}-1))" supabase/probes/rental_viewing.sql | sql -1 >/dev/null
# One native-identity profile for the resolver lookup.
sql -c "insert into public.profiles(id, identity_issuer, identity_subject, email, full_name) values ('66666666-6666-4666-8666-666666666666','mde-native-development','native-customer-ana','ana@example.invalid','Ana');" >/dev/null
sql -c "alter role mde_business_login login password '$qa_password'; alter role mde_actor_resolver_login login password '$qa_password';" >/dev/null
port="$(docker port "$name" 5432/tcp | sed -n 's/^127\.0\.0\.1://p')"
[[ "$port" =~ ^[0-9]+$ ]]
base="127.0.0.1:${port}/mde_viewing_adapter_qa"
# Pin the database and neutralize any inherited connection settings.
PG_DATABASE=wrong_database PGDATABASE=wrong_database \
MDE_VIEWINGS_QA_URL="postgresql://mde_business_login:${qa_password}@${base}" \
MDE_VIEWINGS_QA_RESOLVER_URL="postgresql://mde_actor_resolver_login:${qa_password}@${base}" \
MDE_VIEWINGS_QA_ADMIN_URL="postgresql://postgres:${admin_password}@${base}" \
  bun test tests/mde-viewings-postgres.integration.test.ts
echo 'Viewing adapter (atomic receipt, replay, conflict, lost response, isolation, resolver): PASS'
