#!/usr/bin/env bash
# Real Supabase local PostgreSQL reset, type generation and advisors.
# Only a new unlinked temp project; never touch other Supabase containers.
set -euo pipefail
cd "$(dirname "$0")/../.."
root="$PWD"
generate=""
if [[ $# -gt 0 ]]; then
  [[ $# == 2 && "$1" == --generate && "$2" =~ ^[a-z][a-z0-9_]*$ ]] || {
    echo 'Usage: run_supabase_rebuild_local.sh [--generate migration_name]' >&2; exit 2;
  }
  generate="$2"
fi
test "$(supabase --version 2>/dev/null)" = 3.2.0
qa="$(mktemp -d /tmp/mde-core-supabase.XXXXXX)"
project="mde-core-qa-$(id -u)-$$"
cleanup() {
  supabase --workdir "$qa" stop --project-id "$project" --no-backup >"$qa/stop.log" 2>&1 || true
  rm -rf -- "$qa"
}
trap cleanup EXIT
mkdir -p "$qa/supabase/migrations"
sed "s/^project_id = .*/project_id = \"$project\"/" supabase/config.toml > "$qa/supabase/config.toml"
# The native auto-RLS event trigger is present on the managed target.
# Local-only shim installs it only when missing; never copy to hosted ledger.
{
  printf '%s\n' 'do $bootstrap$ begin if to_regprocedure('"'"'public.rls_auto_enable()'"'"') is null then'
  cat supabase/probes/local_rls_bootstrap.sql
  printf '%s\n' 'end if; end $bootstrap$;'
} > "$qa/supabase/migrations/20261130205556_qa_rls_bootstrap.sql"
cp supabase/migrations/*.sql "$qa/supabase/migrations/"
# Cluster-role DDL is outside database-scope pg-delta; enforce exact parity.
role_declaration=supabase/schemas/_custom/business_roles.sql
role_migration=supabase/migrations/20261202041647_mde_business_roles.sql
cmp "$role_declaration" <(head -n "$(wc -l < "$role_declaration")" "$role_migration")
cmp supabase/schemas/_custom/business_runtime_roles.sql supabase/migrations/20261205180000_mde_business_runtime_roles.sql
cmp supabase/schemas/_custom/actor_resolver_owner.sql supabase/migrations/20261208073613_actor_resolver_owner_role.sql
cp -a supabase/schemas "$qa/supabase/"
# Restore the platform-only shadow definitions for this disposable environment.
cp -a supabase/probes/declarative-platform/. "$qa/supabase/schemas/"
# Regeneration compares the desired schema to the exact active migration ledger.
# Strict coverage plus no new migration file is required; never use a live database diff.
before="$(find "$qa/supabase/migrations" -maxdepth 1 -type f -name '*.sql' | sort)"
if [[ -n "$generate" ]]; then
  supabase --workdir "$qa" db schema declarative sync -f "$generate" --no-apply --strict-coverage --agent no
  mapfile -t files < <(comm -13 <(printf '%s\n' "$before") <(find "$qa/supabase/migrations" -maxdepth 1 -type f -name '*.sql' | sort))
  if [[ ${#files[@]} == 0 ]]; then
    echo 'No new migration generated.'
  else
    for file in "${files[@]}"; do
      dest="$root/supabase/migrations/$(basename "$file")"
      test ! -e "$dest"
      cp "$file" "$dest"
      echo "Generated migration: $dest — review before running tests."
    done
  fi
  exit 0
fi
supabase --workdir "$qa" db schema declarative sync -f verify_no_drift --no-apply --strict-coverage --agent no >"$qa/drift.log" 2>&1 || { tail -20 "$qa/drift.log" >&2; exit 1; }
test "$before" = "$(find "$qa/supabase/migrations" -maxdepth 1 -type f -name '*.sql' | sort)"
grep -F 'No schema changes found' "$qa/drift.log"
echo 'Declarative schema / generated migration drift: PASS'
cp supabase/seed.sql "$qa/supabase/seed.sql"
# Database-only stack: native auth and public service integrations are not in this proof.
# Ports in this local config must be free; fail rather than stop someone else's stack.
if ! supabase --workdir "$qa" start --exclude gotrue,realtime,storage-api,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor >"$qa/start.log" 2>&1; then
  echo 'Isolated Supabase start failed' >&2
  grep -Ei 'error|failed|conflict|invalid|already in use' "$qa/start.log" | sed -E 's#(postgres(ql)?://)[^ ]+#\1[redacted]#g' | head -15 >&2 || true
  exit 1
fi
echo 'Supabase local start: PASS'
# Rehearse upgrading the existing security-baseline database, not merely a fresh reset.
supabase --workdir "$qa" db reset --version 20261130205557 --no-seed >"$qa/upgrade-reset.log" 2>&1 || { echo 'Baseline reset failed' >&2; tail -10 "$qa/upgrade-reset.log" >&2; exit 1; }
db="supabase_db_$project"
sql() { docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
test "$(sql -At -c "select count(*) from pg_tables where schemaname='public';")" = 0
test "$(sql -At -c "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations where version <> '20261130205556';")" = 20261130205557
supabase --workdir "$qa" db push --dry-run --skip-vault --agent no >"$qa/upgrade-plan.log" 2>&1
# Reject additional, missing or reordered migration versions in the first release.
expected_plan="$(printf '%s\n' 20261202041647_mde_business_roles.sql 20261202041853_mde_core_schema.sql 20261202071232_import_legacy_neighborhoods.sql 20261202144000_grant_rental_reader_updated_at.sql 20261202144500_search_rentals_updated_at_and_unknown_neighborhood.sql 20261202202718_reconcile_rental_search_schema.sql 20261205180000_mde_business_runtime_roles.sql 20261206003353_add_viewing_transaction.sql 20261207160000_add_actor_profile_resolver.sql 20261207161000_grant_profile_resolver_read.sql 20261207162000_scope_profile_resolver_policy.sql 20261207163000_consolidate_profile_writer_select.sql 20261207164000_add_actor_resolver_login.sql 20261208051203_restrict_profile_runtime_resolver.sql 20261208073613_actor_resolver_owner_role.sql 20261208073713_isolate_actor_resolver_owner.sql)"
actual_plan="$(grep -oE '[0-9]{14}_[[:alnum:]_-]+\.sql' "$qa/upgrade-plan.log")"
if [[ "$actual_plan" != "$expected_plan" ]]; then
  echo 'Unexpected migration plan; expected exactly the reviewed schema and reference-data migrations in order' >&2
  exit 1
fi
printf '%s\n' "$actual_plan"
test "$(sql -At -c "select count(*) from pg_tables where schemaname='public';")" = 0
supabase --workdir "$qa" migration up --agent no >"$qa/upgrade.log" 2>&1 || { echo 'Incremental upgrade failed' >&2; tail -12 "$qa/upgrade.log" >&2; exit 1; }
test "$(sql -At -c "select count(*) from pg_tables where schemaname='public' and rowsecurity;")" = 12
test "$(sql -At -c "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations where version <> '20261130205556';")" = 20261130205557,20261202041647,20261202041853,20261202071232,20261202144000,20261202144500,20261202202718,20261205180000,20261206003353,20261207160000,20261207161000,20261207162000,20261207163000,20261207164000,20261208051203,20261208073613,20261208073713
# rental_catalog.sql switches session authorization to a disposable login;
# it runs in the existing plain PostgreSQL neighborhoods runner, not managed Postgres.
sql < supabase/probes/business_identity.sql >/dev/null
sql < supabase/probes/rental_business.sql >/dev/null
supabase --workdir "$qa" db push --dry-run --skip-vault --agent no >"$qa/upgrade-repeat.log" 2>&1
if grep -Eq '[0-9]{14}_[[:alnum:]_-]+\.sql' "$qa/upgrade-repeat.log"; then
  echo 'Unexpected pending migration after incremental upgrade' >&2
  exit 1
fi
test "$(sql -At -c "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations where version <> '20261130205556';")" = 20261130205557,20261202041647,20261202041853,20261202071232,20261202144000,20261202144500,20261202202718,20261205180000,20261206003353,20261207160000,20261207161000,20261207162000,20261207163000,20261207164000,20261208051203,20261208073613,20261208073713
echo 'Incremental upgrade from security baseline, dry run and repeat: PASS'
# Test the actual deployed predecessor independently: three schema receipts,
# empty neighborhoods, only the new DML migration pending.
supabase --workdir "$qa" db reset --version 20261202041853 --no-seed >"$qa/prior-reset.log" 2>&1 || { echo 'Prior deployed-core reset failed' >&2; tail -12 "$qa/prior-reset.log" >&2; exit 1; }
test "$(sql -At -c 'select count(*) from public.neighborhoods;')" = 0
supabase --workdir "$qa" db push --dry-run --skip-vault --agent no >"$qa/prior-plan.log" 2>&1
expected_prior="$(printf '%s\n' 20261202071232_import_legacy_neighborhoods.sql 20261202144000_grant_rental_reader_updated_at.sql 20261202144500_search_rentals_updated_at_and_unknown_neighborhood.sql 20261202202718_reconcile_rental_search_schema.sql 20261205180000_mde_business_runtime_roles.sql 20261206003353_add_viewing_transaction.sql 20261207160000_add_actor_profile_resolver.sql 20261207161000_grant_profile_resolver_read.sql 20261207162000_scope_profile_resolver_policy.sql 20261207163000_consolidate_profile_writer_select.sql 20261207164000_add_actor_resolver_login.sql 20261208051203_restrict_profile_runtime_resolver.sql 20261208073613_actor_resolver_owner_role.sql 20261208073713_isolate_actor_resolver_owner.sql)"
test "$(grep -oE '[0-9]{14}_[[:alnum:]_-]+\.sql' "$qa/prior-plan.log")" = "$expected_prior"
supabase --workdir "$qa" migration up --agent no >"$qa/prior-upgrade.log" 2>&1 || { echo 'Predecessor upgrade failed' >&2; tail -12 "$qa/prior-upgrade.log" >&2; exit 1; }
test "$(sql -At -c 'select count(*) from public.neighborhoods;')" = 13
test "$(sql -At -c "set timezone='UTC'; select md5(jsonb_agg(to_jsonb(n) order by slug)::text) from public.neighborhoods n;" | tail -1)" = f9126b05b352a4594c8a2d20c075aec7
supabase --workdir "$qa" db push --dry-run --skip-vault --agent no >"$qa/prior-repeat.log" 2>&1 || { echo 'Prior repeat dry-run failed' >&2; tail -12 "$qa/prior-repeat.log" >&2; exit 1; }
if grep -Eq '[0-9]{14}_[[:alnum:]_-]+\.sql' "$qa/prior-repeat.log"; then
  echo 'Unexpected pending migration after predecessor upgrade' >&2
  exit 1
fi
echo 'Upgrade from deployed core schema: 13 source neighborhoods match exactly, no pending migrations: PASS'

# Rehearse the actual fourteen-receipt predecessor, including the extra grant.
supabase --workdir "$qa" db reset --version 20261207164000 --no-seed >"$qa/acl-reset.log" 2>&1 || { echo 'ACL predecessor reset failed' >&2; tail -12 "$qa/acl-reset.log" >&2; exit 1; }
test "$(sql -At -c "select has_function_privilege('mde_profile_runtime','mde_private.resolve_profile_actor(text)','EXECUTE');")" = t || { echo 'Runtime resolver privilege assertion failed' >&2; exit 1; }
test "$(sql -At -c "select pg_has_role('postgres','mde_profile_writer','SET') and not pg_has_role('postgres','mde_profile_writer','USAGE');")" = t || { echo 'Profile writer role membership assertion failed' >&2; exit 1; }
supabase --workdir "$qa" db push --dry-run --skip-vault --agent no >"$qa/acl-plan.log" 2>&1
expected_acl="$(printf '%s\n' 20261208051203_restrict_profile_runtime_resolver.sql 20261208073613_actor_resolver_owner_role.sql 20261208073713_isolate_actor_resolver_owner.sql)"
test "$(grep -oE '[0-9]{14}_[[:alnum:]_-]+\.sql' "$qa/acl-plan.log")" = "$expected_acl"
supabase --workdir "$qa" migration up --agent no >"$qa/acl-upgrade.log" 2>&1 || { echo 'ACL corrective upgrade failed' >&2; tail -12 "$qa/acl-upgrade.log" >&2; exit 1; }
{ printf '%s\n' 'begin;'; cat supabase/schemas/_custom/actor_resolver_roles.sql supabase/schemas/_custom/actor_resolver_roles.sql; printf '%s\n' 'rollback;'; } | sql >/dev/null || { echo 'Actor resolver roles idempotency check failed' >&2; exit 1; }
sql < supabase/probes/profile_resolver_acl.sql >/dev/null || { echo 'ACL probe failed' >&2; exit 1; }
supabase --workdir "$qa" db push --dry-run --skip-vault --agent no >"$qa/acl-repeat.log" 2>&1
if grep -Eq '[0-9]{14}_[[:alnum:]_-]+\.sql' "$qa/acl-repeat.log"; then
  echo 'Unexpected pending migration after ACL correction' >&2; exit 1
fi
echo 'Fourteen-receipt upgrade, exact ACL correction and repeat dry-run: PASS'

# Rehearse PR 2 independently from the exact PR 1 predecessor.
supabase --workdir "$qa" db reset --version 20261208051203 --no-seed >"$qa/owner-reset.log" 2>&1 || { echo 'Owner predecessor reset failed' >&2; tail -12 "$qa/owner-reset.log" >&2; exit 1; }
test "$(sql -At -c "select pg_get_userbyid(proowner) from pg_proc where oid='mde_private.resolve_profile_actor(text)'::regprocedure;")" = mde_profile_writer
# PR #85 already made the writer actor-scoped at 15 receipts; this predecessor must hide
# native profiles without actor settings and expose only the current actor with them.
sql <<'SQL' || { echo 'Actor-scoped predecessor assertion failed' >&2; exit 1; }
begin;
insert into public.profiles(identity_issuer,identity_subject,email) values
('mde-native-development','before-a','a@example.invalid'),
('mde-native-development','before-b','b@example.invalid');
set local role mde_profile_writer;
do $$ begin
  if exists (select id from public.profiles) then
    raise exception 'Expected actor-scoped predecessor to hide native profiles';
  end if;
  perform set_config('mde.actor_issuer','mde-native-development',true);
  perform set_config('mde.actor_subject','before-a',true);
  if (select count(id) from public.profiles) <> 1
    or exists (select id from public.profiles where identity_subject <> 'before-a') then
    raise exception 'Expected actor-scoped predecessor to expose only the current actor';
  end if;
end $$;
rollback;
SQL
supabase --workdir "$qa" db push --dry-run --skip-vault --agent no >"$qa/owner-plan.log" 2>&1
expected_owner="$(printf '%s\n' 20261208073613_actor_resolver_owner_role.sql 20261208073713_isolate_actor_resolver_owner.sql)"
test "$(grep -oE '[0-9]{14}_[[:alnum:]_-]+\.sql' "$qa/owner-plan.log")" = "$expected_owner"
supabase --workdir "$qa" migration up --agent no >"$qa/owner-upgrade.log" 2>&1 || { echo 'Owner isolation upgrade failed' >&2; tail -12 "$qa/owner-upgrade.log" >&2; exit 1; }
sql < supabase/probes/profile_resolver_acl.sql >/dev/null || { echo 'Owner isolation ACL probe failed' >&2; exit 1; }
supabase --workdir "$qa" db push --dry-run --skip-vault --agent no >"$qa/owner-repeat.log" 2>&1
if grep -Eq '[0-9]{14}_[[:alnum:]_-]+\.sql' "$qa/owner-repeat.log"; then
  echo 'Unexpected pending owner migration' >&2; exit 1
fi
echo 'Fifteen-receipt upgrade and independent resolver owner isolation: PASS'


supabase --workdir "$qa" db reset --no-seed >"$qa/reset.log" 2>&1 || { echo 'Local reset failed' >&2; grep -Ei 'error|failed|sqlstate' "$qa/reset.log" | head -15 >&2 || true; exit 1; }
echo 'Supabase local migration reset: PASS'

db="supabase_db_$project"
sql() { docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
test "$(sql -At -c "select count(*) from pg_tables where schemaname='public';")" = 12
test "$(sql -At -c 'select count(*) from public.neighborhoods;')" = 13
test "$(sql -At -c "set timezone='UTC'; select md5(jsonb_agg(to_jsonb(n) order by slug)::text) from public.neighborhoods n;" | tail -1)" = f9126b05b352a4594c8a2d20c075aec7

sql < supabase/probes/business_identity.sql >/dev/null
sql < supabase/probes/neighborhoods.sql >/dev/null
sql < supabase/probes/rental_business.sql >/dev/null
test "$(sql -At -c "select pg_get_userbyid(proowner) = 'mde_profile_writer' and not has_schema_privilege('mde_profile_writer','mde_private','CREATE') from pg_proc where oid='mde_private.ensure_profile(text,text,text,text)'::regprocedure;")" = t
{ printf "%s\n" "set local mde.allow_development_seed = 'on';"; cat supabase/seed.sql; } | sql -1 >/dev/null
{ printf "%s\n" "set local mde.allow_development_seed = 'on';"; cat supabase/seed.sql; } | sql -1 >/dev/null
# Managed postgres is not a superuser; allow explicit SET ROLE only inside this disposable DB.
sql -c 'grant mde_business_reader,mde_rental_reader to postgres with inherit false, set true;' >/dev/null
sql < supabase/probes/business_rls.sql >/dev/null
echo 'Actual Supabase PostgreSQL: 12 tables, repeatable seed, scoped RLS: PASS'
# Generate from actual rebuilt schema. No service key or remote database required.
supabase --workdir "$qa" gen types --lang typescript --schema public,mde_private >"$qa/database.types.ts" 2>"$qa/types.log" || { echo 'Type generation failed' >&2; grep -Ei 'error|failed' "$qa/types.log" | head -10 >&2 || true; exit 1; }
test -s "$qa/database.types.ts"
if ! grep -Eq '["]?user_role_events["]?:' "$qa/database.types.ts" || ! grep -Eq '["]?apartments["]?:' "$qa/database.types.ts"; then
  echo 'Generated types lack expected private/public table names' >&2
  grep -nE 'mde_private|user_role_events|apartments|^export type Database' "$qa/database.types.ts" | head -12 >&2 || true
  echo "Generated bytes: $(wc -c < "$qa/database.types.ts")" >&2
  exit 1
fi
mkdir -p "$root/supabase/types"
# Normalize CLI-generated formatting using the repo's pinned Biome.
biome="${MDE_BIOME_BIN:-$root/node_modules/.bin/biome}"
test -x "$biome"
"$biome" format --write "$qa/database.types.ts" >/dev/null
if [[ "${MDE_WRITE_TYPES:-0}" == 1 ]]; then
  cp "$qa/database.types.ts" "$root/supabase/types/database.types.ts"
else
  cmp "$qa/database.types.ts" "$root/supabase/types/database.types.ts"
fi
echo 'Generated TypeScript schema types: PASS'
# Fail on any warning or error; this is an isolated local stack, not a hosted scan.
supabase --workdir "$qa" db advisors --type all --level warn --fail-on warn >"$qa/advisors.log" 2>&1 || { echo 'Local advisors failed' >&2; grep -Ei 'error|failed' "$qa/advisors.log" | head -10 >&2 || true; exit 1; }
cat "$qa/advisors.log"
echo 'Supabase security/performance advisors executed'
