#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
identity="${1:-supabase/drafts/20261130221355_mde_business_identity.sql}"
if [[ -n "$identity" ]]; then
  test -f "$identity"
fi
name="mde-neighborhoods-qa-$(id -u)-$$"
qa_password="$(openssl rand -hex 24)"
docker run --rm -d --name "$name" -e POSTGRES_PASSWORD="$qa_password" \
  -e POSTGRES_DB=mde_neighborhoods_qa \
  postgres@sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675 >/dev/null
trap 'docker stop "$name" >/dev/null 2>&1 || true' EXIT
ready=false
for _ in $(seq 1 30); do
  if docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres -d mde_neighborhoods_qa; then ready=true; break; fi
  sleep 1
done
test "$ready" = true
sql() { docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_neighborhoods_qa "$@"; }
sql <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
SQL
sql -1 < supabase/probes/local_rls_bootstrap.sql
sql -1 < supabase/migrations/20261130205557_harden_data_api_default_permissions.sql
if [[ -n "$identity" ]]; then
  sql -1 < "$identity"
fi
sql -1 < supabase/drafts/20261201215427_mde_neighborhoods.sql
sql < supabase/probes/neighborhoods.sql
test "$(sql -At -c 'select count(*) from public.neighborhoods;')" = 0
echo 'Neighborhoods schema, constraints, public read, denied writes, private fields, rollback: PASS.'
if [[ -n "$identity" ]]; then
  sql -1 < supabase/drafts/20261202024838_mde_rental_catalog.sql
  sql < supabase/probes/rental_catalog.sql
  test "$(sql -At -c 'select count(*) from public.apartments;')" = 0
  test "$(sql -At -c 'select count(*) from public.profiles;')" = 0
  echo 'Combined identity, neighborhoods and rental search schema/ACL/rollback: PASS.'
  sql -1 < supabase/drafts/20261202032750_mde_rental_business.sql
  sql < supabase/probes/rental_business.sql
  sql < supabase/probes/business_identity.sql
  test "$(sql -At -c "select count(*) from pg_tables where schemaname='public';")" = 12
  for table in user_roles partners partner_members leads showings idempotency_keys; do
    test "$(sql -At -c "select count(*) from public.$table;")" = 0
  done
  echo '12 core tables: constraints, role isolation, duplicate request protection, atomic rollback: PASS.'
  { printf "%s\n" "set local mde.allow_development_seed = 'on';"; cat supabase/seed.sql; } | sql -1
  { printf "%s\n" "set local mde.allow_development_seed = 'on';"; cat supabase/seed.sql; } | sql -1
  sql < supabase/probes/business_rls.sql
  echo 'Seed replay and scoped customer/broker read isolation: PASS.'
fi
