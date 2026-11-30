#!/usr/bin/env bash
# Disposable PostgreSQL QA; no hosted DB connection or existing volumes used.
set -euo pipefail
cd "$(dirname "$0")/../.."
name="mde-identity-qa-$(id -u)-$$"
qa_password="$(openssl rand -hex 24)"
docker run --rm -d --name "$name" --publish 127.0.0.1::5432 \
  -e POSTGRES_PASSWORD="$qa_password" -e POSTGRES_DB=mde_identity_qa \
  postgres:17 >/dev/null
trap 'docker stop "$name" >/dev/null 2>&1 || true' EXIT
for _ in $(seq 1 30); do
  if docker exec "$name" pg_isready -q -U postgres -d mde_identity_qa; then
    break
  fi
  sleep 1
done
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_identity_qa <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
SQL
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_identity_qa < supabase/migrations/20261130221300_openbot_identity_mapping.sql
docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_identity_qa < supabase/probes/identity_mapping.sql
# Password is randomly generated, disposable and used only by the local test.
printf "create role mde_identity_qa_login login noinherit password '%s'; grant mde_identity_writer to mde_identity_qa_login;\n" "$qa_password" |
  docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_identity_qa
port="$(docker port "$name" 5432/tcp | sed -n 's/^127\.0\.0\.1://p')"
test -n "$port"
(
  cd examples/mde/identity
  MDE_IDENTITY_QA_URL="postgresql://mde_identity_qa_login:${qa_password}@127.0.0.1:${port}/mde_identity_qa" bun test
)
# Verify the integration actually wrote only two distinct profiles.
count="$(docker exec "$name" psql -X -At -U postgres -d mde_identity_qa -c 'select count(*) from mde_identity.profiles;')"
test "$count" = 2
echo 'Identity migration, ACL probe and concurrent adapter provisioning passed.'
