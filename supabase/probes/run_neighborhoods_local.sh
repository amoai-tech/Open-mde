#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
# The exact active CLI-generated package, not the archived hand-written drafts.
roles=supabase/migrations/20261202041647_mde_business_roles.sql
test -f "$roles"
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
for migration in supabase/migrations/*.sql; do
  [[ "$(basename "$migration")" == 20261130205557_harden_data_api_default_permissions.sql ]] && continue
  sql -1 < "$migration"
done
sql < supabase/probes/neighborhoods.sql
# The reviewed data migration is a real reference snapshot, not a QA seed.
import=supabase/migrations/20261202071232_import_legacy_neighborhoods.sql
digest() {
  sql -At -c "set timezone='UTC'; select md5(jsonb_agg(to_jsonb(n) order by slug)::text) from public.neighborhoods n;" | tail -1
}
expected=f9126b05b352a4594c8a2d20c075aec7
test "$(sql -At -c 'select count(*) from public.neighborhoods;')" = 13
test "$(digest)" = "$expected"
sql -1 < "$import" >/dev/null
test "$(digest)" = "$expected"
# An unrelated row must survive replay; roll the extra fixture back.
{
  printf '%s\n' 'begin;' "insert into public.neighborhoods(slug,name) values ('qa-unrelated','QA unrelated');"
  cat "$import"
  printf '%s\n' "do \$\$ begin if (select count(*) from public.neighborhoods) <> 14 or not exists(select 1 from public.neighborhoods where slug='qa-unrelated') then raise exception 'Unrelated row lost'; end if; end \$\$;" 'rollback;'
} | sql >/dev/null
# Refuse changed existing records and slug collisions; the whole transaction
# (including the fixture modifications) must roll back on error.
for conflict in   "update public.neighborhoods set name='QA conflict' where slug='astorga';"   "delete from public.neighborhoods where slug='astorga'; insert into public.neighborhoods(slug,name) values ('astorga','QA conflicting slug');"
do
  if { printf '%s\n' "$conflict"; cat "$import"; } | sql -1 > /dev/null 2>&1; then
    echo 'Conflicting neighborhood import accepted' >&2; exit 1
  fi
  test "$(digest)" = "$expected"
done
echo 'Neighborhood import: 13 exact source rows, repeat, unrelated row preservation and conflict rollback: PASS.'

echo 'Neighborhoods schema, constraints, public read, denied writes, private fields, rollback: PASS.'
sql < supabase/probes/rental_catalog.sql
test "$(sql -At -c 'select count(*) from public.apartments;')" = 0
test "$(sql -At -c 'select count(*) from public.profiles;')" = 0
echo 'Combined identity, neighborhoods and rental search schema/ACL/rollback: PASS.'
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
