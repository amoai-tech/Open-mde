#!/usr/bin/env bash
# Disposable PostgreSQL QA only. Never connects to hosted or native DBs.
set -euo pipefail
cd "$(dirname "$0")/../.."
name="mde-profile-qa-$(id -u)-$$"
qa_password="$(openssl rand -hex 24)"
image='postgres@sha256:67f41722b7a8cbdb868a44a4995c846eddfdc2973bccb291ce937dce88ad5675'
docker run --rm -d --name "$name" --publish 127.0.0.1::5432 \
  -e POSTGRES_PASSWORD="$qa_password" -e POSTGRES_DB=mde_profile_qa \
  "$image" >/dev/null
ingress_qa="mde-ingress-qa:$(id -u)-$$"
trap 'docker image rm "$ingress_qa" >/dev/null 2>&1 || true; docker stop "$name" >/dev/null 2>&1 || true' EXIT
ready=false
for _ in $(seq 1 30); do
  # TCP excludes the image's temporary Unix-socket init server.
  if docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres -d mde_profile_qa; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo "Disposable PostgreSQL did not become ready" >&2
  exit 1
fi
sql() {
  docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_profile_qa "$@"
}
sql <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
SQL
sql -1 < supabase/probes/local_rls_bootstrap.sql
sql -1 < supabase/migrations/20261130205557_harden_data_api_default_permissions.sql
# A hostile pre-existing writer membership must abort the migration atomically.
sql <<'SQL'
create role mde_profile_writer nologin noinherit;
create role mde_qa_untrusted;
grant mde_profile_writer to mde_qa_untrusted;
SQL
roles=supabase/migrations/20261202041647_mde_business_roles.sql
if sql -1 < "$roles" > /dev/null 2>&1; then
  echo "Unsafe pre-existing writer membership accepted" >&2
  exit 1
fi
test "$(sql -At -c "select to_regclass('public.profiles') is null;")" = t
sql -c 'drop role mde_qa_untrusted; drop role mde_profile_writer;'
for migration in supabase/migrations/*.sql; do
  [[ "$(basename "$migration")" == 20261130205557_harden_data_api_default_permissions.sql ]] && continue
  sql -1 < "$migration"
done
sql < supabase/probes/business_identity.sql
printf "create role mde_profile_qa_login login noinherit password '%s'; grant mde_profile_runtime to mde_profile_qa_login with inherit false, set true; insert into mde_private.profile_issuers values ('mde_profile_qa_login','qa-openbot');\n" "$qa_password" | sql
port="$(docker port "$name" 5432/tcp | sed -n 's/^127\.0\.0\.1://p')"
test -n "$port"
# The existing identity integration test now exercises the pinned same-origin ingress.
ingress_image='caddy@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d'
docker image inspect "$ingress_image" >/dev/null 2>&1 || docker pull "$ingress_image" >/dev/null
docker build -q -f examples/mde/data/Ingress.Dockerfile -t "$ingress_qa" . >/dev/null
MDE_INGRESS_QA_IMAGE="$ingress_qa" MDE_PROFILE_QA_URL="postgresql://mde_profile_qa_login:${qa_password}@127.0.0.1:${port}/mde_profile_qa" \
  bun test tests/mde-profile-postgres.integration.test.ts
count="$(sql -At -c 'select count(*) from public.profiles;')"
test "$count" = 2
test "$(sql -At -c 'select count(*) from mde_private.profile_provision_audit;')" = 32
test "$(sql -At -c "select count(*) from mde_private.profile_provision_audit where runtime_login = 'mde_profile_qa_login';")" = 32
echo 'Canonical identity SQL, ACL probe, ingress isolation and rate limits: PASS (two profiles, 32 receipts).'
