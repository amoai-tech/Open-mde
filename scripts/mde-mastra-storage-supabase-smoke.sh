#!/usr/bin/env bash
# SAN-1807: real local Supabase platform roles + business migrations.
# Unique unlinked temp project, no hosted environment or customer data.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
test "$(supabase --version 2>/dev/null)" = 3.2.0
umask 077
qa=$(mktemp -d /tmp/mde-mastra-supabase.XXXXXX)
project="mde-mastra-supa-qa-$(id -u)-$$"
db="supabase_db_$project"
cleanup() {
  supabase --workdir "$qa" stop --project-id "$project" --no-backup >"$qa/stop.log" 2>&1 || true
  rm -rf -- "$qa"
}
trap cleanup EXIT
mkdir -p "$qa/supabase/migrations"
# Allocate distinct local ports without touching other running projects.
# Docker binds later, so retry on the remaining allocation/bind race.
allocate_ports() {
  python3 - "$project" "$qa/supabase/config.toml" <<'PY'
import re, socket, sys
from pathlib import Path
sockets = []
def port(_):
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    sockets.append(s)
    return str(s.getsockname()[1])
config = Path("supabase/config.toml").read_text()
config = re.sub(r'^project_id = .*$', f'project_id = "{sys.argv[1]}"', config, flags=re.M)
config = re.sub(r'^(port|shadow_port) = \d+$', lambda m: m[1] + " = " + port(m), config, flags=re.M)
Path(sys.argv[2]).write_text(config)
PY
}
{
  # shellcheck disable=SC2016
  printf '%s\n' 'do $bootstrap$ begin if to_regprocedure('"'"'public.rls_auto_enable()'"'"') is null then'
  cat supabase/probes/local_rls_bootstrap.sql
  # shellcheck disable=SC2016
  printf '%s\n' 'end if; end $bootstrap$;'
} > "$qa/supabase/migrations/20261130205556_qa_rls_bootstrap.sql"
cp supabase/migrations/*.sql "$qa/supabase/migrations/"
printf '\n' > "$qa/supabase/seed.sql"
# Only retry known port-binding conflicts. Other startup failures remain fatal.
# Stop only our unique disposable project before allocating fresh ports.
for attempt in 1 2 3; do
  allocate_ports
  if supabase --workdir "$qa" start --exclude gotrue,realtime,storage-api,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor >"$qa/start.log" 2>&1; then
    break
  fi
  if [[ "$attempt" == 3 ]] || ! grep -Eqi 'address already in use|port is already allocated|port already allocated|port [0-9]+ (is )?already in use|bind.*already in use|port conflict' "$qa/start.log"; then
    echo 'Isolated Supabase start failed (details withheld)'
    exit 1
  fi
  echo "Isolated Supabase port conflict (attempt $attempt/3); retrying with fresh ports"
  if ! supabase --workdir "$qa" stop --project-id "$project" --no-backup >"$qa/retry-stop.log" 2>&1; then
    echo 'Could not clean up disposable Supabase project before retry (details withheld)'
    exit 1
  fi
done
sql() { docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
# Prove platform identity and business table count before applying the private bootstrap.
test "$(sql -Atc "select count(*) from pg_tables where schemaname='public'")" = 12
test "$(sql -Atc "select rolsuper from pg_roles where rolname='postgres'")" = f
# Rehearse with the real platform operator, not a superuser.
sql < agent-mastra/sql/mastra-private-bootstrap.sql >/dev/null
sql < agent-mastra/sql/mastra-private-bootstrap.sql >/dev/null
test "$(sql -Atc "select count(*) from pg_roles where rolname in ('mde_mastra_owner','mde_mastra_runtime') and not rolcanlogin")" = 2
# Fixture-only passwords. Set LOGIN solely inside this disposable project.
owner_password=$(openssl rand -hex 24)
runtime_password=$(openssl rand -hex 24)
sql >/dev/null <<SQL
alter role mde_mastra_owner login password '$owner_password';
alter role mde_mastra_runtime login password '$runtime_password';
SQL
# Configure TLS only inside this disposable local container, with the platform superuser.
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=127.0.0.1' -addext 'subjectAltName=IP:127.0.0.1' -keyout "$qa/server.key" -out "$qa/server.crt" >/dev/null 2>&1
docker cp "$qa/server.key" "$db:/tmp/mastra-server.key"
docker cp "$qa/server.crt" "$db:/tmp/mastra-server.crt"
docker exec -u root "$db" sh -c 'chown postgres:postgres /tmp/mastra-server.*; chmod 600 /tmp/mastra-server.key'
docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U supabase_admin -d postgres >/dev/null <<'SQL'
alter system set ssl='on';
alter system set ssl_cert_file='/tmp/mastra-server.crt';
alter system set ssl_key_file='/tmp/mastra-server.key';
select pg_reload_conf();
SQL
port=$(docker port "$db" 5432/tcp | head -1 | cut -d: -f2)
MDE_MASTRA_STORAGE_CA="$(cat "$qa/server.crt")"
export MDE_MASTRA_STORAGE_CA
export MDE_MASTRA_STORAGE_OWNER_URL="postgresql://mde_mastra_owner:$owner_password@127.0.0.1:$port/mde_mastra"
export MDE_MASTRA_STORAGE_URL="postgresql://mde_mastra_runtime:$runtime_password@127.0.0.1:$port/mde_mastra"
unset owner_password runtime_password
cd "$root/agent-mastra"
run() { bunx --bun bun@1.4.3 "$@"; }
run scripts/private-workflow-supabase-fixture.ts init
run scripts/private-workflow-supabase-fixture.ts verify
run scripts/private-workflow-supabase-fixture.ts init
run scripts/private-workflow-supabase-fixture.ts verify
test "$(sql -Atc "select count(*) from pg_tables where schemaname='mastra_private' and rowsecurity")" = 4
test "$(sql -Atc "select count(*) from pg_tables where schemaname='public'")" = 12
test "$(sql -Atc "select count(*) from pg_roles where rolname in ('anon','authenticated','service_role')")" = 3
# PostgreSQL 17 MAINTAIN must be rejected on unrelated tables, workflow tables
# and API roles even though it is not part of the TRUNCATE/REFERENCES/TRIGGER set.
business_table=$(sql -Atc "select tablename from pg_tables where schemaname='public' order by tablename limit 1")
sql -c "grant maintain on public.\"$business_table\" to public" >/dev/null
run scripts/private-workflow-supabase-fixture.ts deny
sql -c "revoke maintain on public.\"$business_table\" from public" >/dev/null
sql -c 'set role mde_mastra_owner' -c 'grant maintain on mastra_private.mastra_workflow_snapshot to mde_mastra_runtime' >/dev/null
run scripts/private-workflow-supabase-fixture.ts deny
sql -c 'set role mde_mastra_owner' -c 'revoke maintain on mastra_private.mastra_workflow_snapshot from mde_mastra_runtime' >/dev/null
sql -c 'set role mde_mastra_owner' -c 'grant maintain on mastra_private.mastra_workflow_snapshot to mde_mastra_runtime with grant option' >/dev/null
run scripts/private-workflow-supabase-fixture.ts deny
sql -c 'set role mde_mastra_owner' -c 'revoke maintain on mastra_private.mastra_workflow_snapshot from mde_mastra_runtime' >/dev/null
sql -c 'set role mde_mastra_owner' -c 'grant maintain on mastra_private.mastra_workflow_snapshot to anon' >/dev/null
run scripts/private-workflow-supabase-fixture.ts deny
sql -c 'set role mde_mastra_owner' -c 'revoke maintain on mastra_private.mastra_workflow_snapshot from anon' >/dev/null
sql < "$root/supabase/probes/business_identity.sql" >/dev/null
sql < "$root/supabase/probes/rental_business.sql" >/dev/null
# A real suspended run must survive a process death in this platform as well.
set +e
run scripts/private-workflow-recovery.ts crash shared
status=$?
set -e
test "$status" = 137
run scripts/private-workflow-recovery.ts deny shared
run scripts/private-workflow-recovery.ts resume shared
echo 'Supabase local platform: existing business schema unchanged, restricted roles, four private tables, workflow recovery PASS'
