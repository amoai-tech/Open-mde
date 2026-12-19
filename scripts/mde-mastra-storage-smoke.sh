#!/usr/bin/env bash
# SAN-1807: disposable, loopback-only PostgreSQL with verified TLS; no hosted connections.
set -euo pipefail
cd "$(dirname "$0")/../agent-mastra"
umask 077
name="mde-mastra-storage-qa-$(id -u)-$$"
scratch=$(mktemp -d)
harness_image=${1:-}
network="$name-net"
harness="$name-harness"
image='postgres@sha256:57c72fd2a128e416c7fcc499958864df5301e940bca0a56f58fddf30ffc07777'
cleanup() { docker rm -f "$harness" "$name" >/dev/null 2>&1 || true; docker network rm "$network" >/dev/null 2>&1 || true; rm -rf -- "$scratch"; }
trap cleanup EXIT
owner_password=$(openssl rand -hex 24)
runtime_password=$(openssl rand -hex 24)
POSTGRES_PASSWORD=$(openssl rand -hex 24)
export POSTGRES_PASSWORD
bash ../scripts/pull-image.sh "$image"
docker run --pull=never --rm -d --name "$name" -p 127.0.0.1::5432 -e POSTGRES_PASSWORD -e POSTGRES_DB=mde_mastra "$image" >/dev/null
unset POSTGRES_PASSWORD
ready=false
for _ in $(seq 1 30); do
  if docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres -d mde_mastra; then ready=true; break; fi
  sleep 1
done
test "$ready" = true
sql() { docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d mde_mastra "$@"; }
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=127.0.0.1' -addext "subjectAltName=IP:127.0.0.1,DNS:$name" -keyout "$scratch/server.key" -out "$scratch/server.crt" >/dev/null 2>&1
docker cp "$scratch/server.key" "$name:/tmp/mastra-server.key"
docker cp "$scratch/server.crt" "$name:/tmp/mastra-server.crt"
docker exec -u root "$name" sh -c 'chown postgres:postgres /tmp/mastra-server.*; chmod 600 /tmp/mastra-server.key'
sql >/dev/null <<SQL
alter system set ssl='on';
alter system set ssl_cert_file='/tmp/mastra-server.crt';
alter system set ssl_key_file='/tmp/mastra-server.key';
select pg_reload_conf();
create role mde_mastra_owner login password '$owner_password' nosuperuser nocreatedb nocreaterole noinherit;
create role mde_mastra_runtime login password '$runtime_password' nosuperuser nocreatedb nocreaterole noinherit;
revoke all on database mde_mastra from public;
grant connect, create on database mde_mastra to mde_mastra_owner;
grant connect on database mde_mastra to mde_mastra_runtime;
revoke all on schema public from public;
create schema mastra_private authorization mde_mastra_owner;
grant usage on schema mastra_private to mde_mastra_runtime;
alter default privileges for role mde_mastra_owner in schema mastra_private grant select,insert,update,delete on tables to mde_mastra_runtime;
SQL
port=$(docker port "$name" 5432/tcp | head -1 | cut -d: -f2)
test "$(docker port "$name" 5432/tcp | head -1)" = "127.0.0.1:$port"
case "$name" in mde-mastra-storage-qa-"$(id -u)"-*) ;; *) echo 'Unexpected disposable container'; exit 1;; esac
MDE_MASTRA_STORAGE_CA=$(cat "$scratch/server.crt")
export MDE_MASTRA_STORAGE_CA
export MDE_MASTRA_STORAGE_OWNER_URL="postgresql://mde_mastra_owner:$owner_password@127.0.0.1:$port/mde_mastra"
export MDE_MASTRA_STORAGE_URL="postgresql://mde_mastra_runtime:$runtime_password@127.0.0.1:$port/mde_mastra"
case "$MDE_MASTRA_STORAGE_OWNER_URL" in postgresql://mde_mastra_owner:*@127.0.0.1:"$port"/mde_mastra) ;; *) echo 'Unexpected disposable owner database target'; exit 1;; esac
case "$MDE_MASTRA_STORAGE_URL" in postgresql://mde_mastra_runtime:*@127.0.0.1:"$port"/mde_mastra) ;; *) echo 'Unexpected disposable runtime database target'; exit 1;; esac
export MDE_MASTRA_STORAGE_ENABLED=true
unset owner_password runtime_password
# Use the pinned toolchain and child processes, not one in-memory Mastra instance.
run() { bunx --bun bun@1.4.3 "$@"; }
run scripts/private-workflow-init.ts
inventory() { sql -Atc "select tablename from pg_tables where schemaname='mastra_private' order by tablename"; }
expected=$(printf '%s\n' mastra_workflow_run_entries mastra_workflow_run_owners mastra_workflow_runs mastra_workflow_snapshot)
test "$(inventory)" = "$expected"
schema_dump() { docker exec "$name" pg_dump -U postgres -d mde_mastra --schema=mastra_private --schema-only | sed '/^\\restrict /d; /^\\unrestrict /d'; }
# Repeated initialization must preserve both table inventory and schema shape.
schema_dump > "$scratch/before.sql"
run scripts/private-workflow-init.ts
test "$(inventory)" = "$expected"
schema_dump > "$scratch/after.sql"
diff -u "$scratch/before.sql" "$scratch/after.sql"
printf 'Generated private tables (exact):\n%s\n' "$expected"
# SAN-1780: two separate native Bun processes race the same signed run.
# A third fresh process must deny replay; no hosted data is contacted.
export MDE_QA_PRIVATE_RUN_CONTAINER="$name"
# Whole seconds only: GNU-only `%N` aborts on BSD/macOS `date`.
now_ms=$(($(date +%s) * 1000))
export MDE_QA_PRIVATE_RUN_EXP="$((now_ms + 300000))"
# Both probes sleep until this instant after opening storage, so their guarded inserts really race.
export MDE_QA_PRIVATE_RUN_START="$((now_ms + 8000))"
export MDE_MASTRA_STORAGE_TARGET=dedicated
run scripts/private-run-authority-probe.ts >"$scratch/claim-a.log" &
claim_a=$!
run scripts/private-run-authority-probe.ts >"$scratch/claim-b.log" &
claim_b=$!
claim_failed=false
wait "$claim_a" || claim_failed=true
wait "$claim_b" || claim_failed=true
if [[ "$claim_failed" == true ]]; then echo "Disposable private-run claim failed"; exit 1; fi
test "$(grep -hxc GRANTED "$scratch/claim-a.log" "$scratch/claim-b.log" | awk '{s+=$1} END{print s}')" = 1
test "$(grep -hxc DENIED "$scratch/claim-a.log" "$scratch/claim-b.log" | awk '{s+=$1} END{print s}')" = 1
MDE_QA_PRIVATE_RUN_START= run scripts/private-run-authority-probe.ts >"$scratch/claim-restart.log"
grep -qx DENIED "$scratch/claim-restart.log"
test "$(sql -Atc "select count(*) from mastra_private.mastra_workflow_snapshot where workflow_name='mde-native-private-run-v1'")" = 1
printf 'Initial replay: one grant, one concurrent denial, one fresh-process denial, one durable receipt\n'
# Receipt cleanup: as the restricted runtime role, remove only an expired receipt. A fresh receipt
# and an old row of any other workflow must survive. Triggers are skipped only to backdate the seed.
sql >/dev/null <<'SQL'
set session_replication_role = replica;
insert into mastra_private.mastra_workflow_snapshot
  (workflow_name, run_id, snapshot, "createdAt", "updatedAt", "createdAtZ", "updatedAtZ")
select workflow_name, 'qa-old-receipt',
  jsonb_set(snapshot, '{value,expires}', to_jsonb(((extract(epoch from now() - interval '1 hour') * 1000)::bigint)::text)),
  now() - interval '1 hour', now(), now() - interval '1 hour', now()
  from mastra_private.mastra_workflow_snapshot where workflow_name = 'mde-native-private-run-v1' limit 1;
insert into mastra_private.mastra_workflow_snapshot
  (workflow_name, run_id, snapshot, "createdAt", "updatedAt", "createdAtZ", "updatedAtZ")
select 'qa-other-checkpoint', 'qa-old-other', snapshot, now() - interval '1 hour', now(), now() - interval '1 hour', now()
  from mastra_private.mastra_workflow_snapshot where workflow_name = 'mde-native-private-run-v1' limit 1;
SQL
run scripts/private-receipt-prune-probe.ts >"$scratch/prune.log"
grep -qx 'PRUNED 1' "$scratch/prune.log"
test "$(sql -Atc "select count(*) from mastra_private.mastra_workflow_snapshot where run_id = 'qa-old-receipt'")" = 0
test "$(sql -Atc "select count(*) from mastra_private.mastra_workflow_snapshot where run_id = 'qa-old-other'")" = 1
test "$(sql -Atc "select count(*) from mastra_private.mastra_workflow_snapshot where workflow_name='mde-native-private-run-v1'")" = 1
sql -c "delete from mastra_private.mastra_workflow_snapshot where run_id = 'qa-old-other'" >/dev/null
printf 'Receipt cleanup: only the expired receipt removed; fresh receipt and other checkpoints kept\n'
unset MDE_QA_PRIVATE_RUN_CONTAINER MDE_QA_PRIVATE_RUN_EXP MDE_QA_PRIVATE_RUN_START MDE_MASTRA_STORAGE_TARGET
# Separate owner and runtime, no grants on public or ability to create objects.
sql -Atc "select relname, pg_get_userbyid(relowner) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='mastra_private' and c.relkind='r' order by relname"
# Runtime cannot create schema/table, alter owned tables, or access unrelated public data.
sql -c 'create table public.qa_unrelated(id integer)' >/dev/null
for denied in 'create schema qa_forbidden' 'create table mastra_private.qa_forbidden(id integer)' 'alter table mastra_private.mastra_workflow_snapshot add column qa_forbidden int' 'select * from public.qa_unrelated'; do
  if sql -c 'set role mde_mastra_runtime' -c "$denied" >"$scratch/denied.log" 2>&1; then echo 'Unexpected runtime privilege'; exit 1; fi
  grep -qi 'permission denied\|must be owner' "$scratch/denied.log"
done
sql -c 'drop table public.qa_unrelated' >/dev/null
printf 'Runtime DDL and unrelated data access denied\n'
sql -c 'revoke usage on schema mastra_private from mde_mastra_runtime' >/dev/null
run scripts/private-workflow-recovery.ts reject-boundary
sql -c 'grant usage on schema mastra_private to mde_mastra_runtime' >/dev/null
MDE_MASTRA_STORAGE_CA='' run scripts/private-workflow-recovery.ts reject-boundary
run scripts/private-workflow-recovery.ts idle-disconnect
# Force termination after the real persisted suspension (not a reused JS instance).
# The shell may report SIGKILL; 137 is the only expected exit.
set +e
run scripts/private-workflow-recovery.ts crash upgrade
crash_status=$?
set -e
test "$crash_status" = 137
# Reproduce the older column shape on disposable storage only.
workflow_rows() {
  for table in $expected; do
    sql -Atc "select (to_jsonb(t)-'step_graph')::text from mastra_private.$table t order by 1"
  done
}
# Convert the actual v2 graph to the legacy header representation before removing the column.
test "$(sql -Atc "select count(*) from mastra_private.mastra_workflow_runs where jsonb_typeof(step_graph)='array' and step_graph <> '[]'::jsonb")" -gt 0
sql -c "update mastra_private.mastra_workflow_runs set header=jsonb_set(header,'{serializedStepGraph}',step_graph) where step_graph is not null" >/dev/null
workflow_rows > "$scratch/upgrade-before.rows"
test -s "$scratch/upgrade-before.rows"
sql -c 'alter table mastra_private.mastra_workflow_runs drop column step_graph' >/dev/null
run scripts/private-workflow-recovery.ts reject-upgrade
run scripts/private-workflow-init.ts
workflow_rows > "$scratch/upgrade-after.rows"
diff -u "$scratch/upgrade-before.rows" "$scratch/upgrade-after.rows"
schema_dump > "$scratch/upgrade-schema.sql"
run scripts/private-workflow-init.ts
schema_dump > "$scratch/upgrade-repeat.sql"
diff -u "$scratch/upgrade-schema.sql" "$scratch/upgrade-repeat.sql"
workflow_rows > "$scratch/upgrade-repeat.rows"
diff -u "$scratch/upgrade-before.rows" "$scratch/upgrade-repeat.rows"
echo 'Upgrade fixture: records preserved and repeated initialization stable'
run scripts/private-workflow-recovery.ts resume upgrade
# Preserve the original default snapshot recovery coverage.
set +e
run scripts/private-workflow-recovery.ts crash
crash_status=$?
set -e
test "$crash_status" = 137
run scripts/private-workflow-recovery.ts deny
run scripts/private-workflow-recovery.ts revoked
run scripts/private-workflow-recovery.ts missing
# Dump checkpoint before resume; original is retained; restore later to a fresh DB.
docker exec "$name" pg_dump -U postgres -d mde_mastra -Fc -f /tmp/mastra-qa.dump
run scripts/private-workflow-recovery.ts resume
# Restore into a distinct, empty database using the same test roles and namespace.
sql -c 'create database mde_mastra_restore' >/dev/null
docker exec "$name" pg_restore -U postgres -d mde_mastra_restore --exit-on-error /tmp/mastra-qa.dump
docker exec "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c 'alter database mde_mastra rename to mde_mastra_original' -c 'alter database mde_mastra_restore rename to mde_mastra' -c 'revoke all on database mde_mastra from public' -c 'grant connect on database mde_mastra to mde_mastra_runtime' >/dev/null
run scripts/private-workflow-recovery.ts resume
test "$(inventory)" = "$expected"
# Test the shared database profile against actual PostgreSQL, with Supabase-like
# inherited PUBLIC defaults and unrelated schema/table/function privileges.
# The hosted project is never contacted. This is not hosted Supabase acceptance.
shared_sql() { docker exec -i "$name" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
shared_sql >/dev/null <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to public;
grant temporary on database postgres to public;
create table public.qa_unrelated(id integer);
create sequence public.qa_sequence;
create function public.qa_rpc() returns integer language sql as 'select 1';
revoke all on function public.qa_rpc() from public;
create schema qa_hidden;
create function qa_hidden.qa_rpc() returns integer language sql as 'select 1';
SQL
shared_sql < sql/mastra-private-bootstrap.sql >/dev/null
shared_sql < sql/mastra-private-bootstrap.sql >/dev/null
run scripts/private-workflow-supabase-fixture.ts init
run scripts/private-workflow-supabase-fixture.ts verify
run scripts/private-workflow-supabase-fixture.ts init
run scripts/private-workflow-supabase-fixture.ts verify
# An unexpected extra policy must fail initialization before it commits.
# Revoke a grant first so a partial commit of the initializer's grant loop is observable.
shared_sql -c 'set role mde_mastra_owner' -c 'revoke select on mastra_private.mastra_workflow_snapshot from mde_mastra_runtime' >/dev/null
shared_sql -c "create policy qa_extra on mastra_private.mastra_workflow_snapshot for select to mde_mastra_runtime using (true)" >/dev/null
if run scripts/private-workflow-supabase-fixture.ts init >"$scratch/extra-policy.log" 2>&1; then
  echo 'Unexpected initialization success with an extra policy'
  exit 1
fi
grep -q 'Private Mastra workflow policies rejected' "$scratch/extra-policy.log"
test "$(shared_sql -Atc "select has_table_privilege('mde_mastra_runtime','mastra_private.mastra_workflow_snapshot','SELECT')")" = f
shared_sql -c 'set role mde_mastra_owner' -c 'grant select on mastra_private.mastra_workflow_snapshot to mde_mastra_runtime' >/dev/null
shared_sql -c 'drop policy qa_extra on mastra_private.mastra_workflow_snapshot' >/dev/null
run scripts/private-workflow-supabase-fixture.ts verify
for pair in \
  'grant select on public.qa_unrelated to public|revoke select on public.qa_unrelated from public' \
  'grant select(id) on public.qa_unrelated to public|revoke select(id) on public.qa_unrelated from public' \
  'grant usage on sequence public.qa_sequence to public|revoke usage on sequence public.qa_sequence from public' \
  'grant execute on function public.qa_rpc() to public|revoke execute on function public.qa_rpc() from public' \
  'grant usage on schema qa_hidden to public|revoke usage on schema qa_hidden from public' \
  'grant usage on schema mastra_private to authenticated|revoke usage on schema mastra_private from authenticated' \
  'grant select on mastra_private.mastra_workflow_snapshot to anon|revoke select on mastra_private.mastra_workflow_snapshot from anon' \
  'alter role mde_mastra_runtime inherit|alter role mde_mastra_runtime noinherit' \
  'alter schema mastra_private owner to postgres|alter schema mastra_private owner to mde_mastra_owner' \
  'grant truncate on mastra_private.mastra_workflow_snapshot to mde_mastra_runtime|revoke truncate on mastra_private.mastra_workflow_snapshot from mde_mastra_runtime' \
  'alter table mastra_private.mastra_workflow_snapshot no force row level security|alter table mastra_private.mastra_workflow_snapshot force row level security'; do
  shared_sql -c "${pair%%|*}" >/dev/null
  run scripts/private-workflow-supabase-fixture.ts deny
  shared_sql -c "${pair#*|}" >/dev/null
done
run scripts/private-workflow-supabase-fixture.ts verify
set +e
run scripts/private-workflow-recovery.ts crash shared
crash_status=$?
set -e
test "$crash_status" = 137
run scripts/private-workflow-recovery.ts deny shared
run scripts/private-workflow-recovery.ts revoked shared
run scripts/private-workflow-recovery.ts missing shared
run scripts/private-workflow-recovery.ts resume shared
echo 'Shared database profile: inherited grants, RLS, init and restart/resume PASS'
if [[ -n "$harness_image" ]]; then
  # Validate the built managed Mastra image with actual storage enabled on a
  # disposable, internal Docker network. No provider, hosted database or user secrets.
  docker network create --internal "$network" >/dev/null
  docker network connect "$network" "$name"
  MDE_MASTRA_STORAGE_URL="${MDE_MASTRA_STORAGE_URL/127.0.0.1:$port/$name:5432}" \
    docker run -d --pull=never --name "$harness" --network "$network" \
      -e MDE_MASTRA_STORAGE_ENABLED -e MDE_MASTRA_STORAGE_URL -e MDE_MASTRA_STORAGE_CA \
      -e MDE_ASK_MDE_ENABLED=true -e MANAGED_AGENT_TOKEN=qa-fixture-only \
      -e BOT_PROVIDER=openai -e BOT_MODEL=gpt-4o-mini -e OPENAI_API_KEY=fixture-only \
      -e OPENAI_BASE_URL=http://127.0.0.1:9/v1 -e ANTHROPIC_BASE_URL= \
      -e DO_NOT_TRACK=1 -e MASTRA_TELEMETRY_DISABLED=true "$harness_image" >/dev/null
  healthy=false
  for _ in $(seq 1 30); do
    if [[ $(docker inspect -f '{{.State.Running}}' "$harness") != true ]]; then
      echo 'Enabled managed Mastra container exited (redacted)'
      docker logs "$harness" 2>&1 | grep -Eo 'Private Mastra workflow storage is unavailable or unsafe|Invalid private Mastra storage connection configuration|permission denied|ERR_[A-Z_]+|ECONNREFUSED|ENOTFOUND|EACCES|[Tt]imeout|[Cc]ertificate|[Cc]annot find module|SyntaxError|TypeError' | sort -u || true
      exit 1
    fi
    if docker exec "$harness" bun -e 'const r=await fetch("http://127.0.0.1:4213/health",{signal:AbortSignal.timeout(1000)});if(!r.ok)process.exit(1)' >/dev/null 2>&1; then healthy=true; break; fi
    sleep 1
  done
  test "$healthy" = true
  docker exec "$harness" bun -e '
    const base="http://127.0.0.1:4213";
    const headers={"x-openbot-agent-token":"qa-fixture-only"};
    for (const [path,method] of [
      ["/api/workflows","GET"],
      ["/api/workflows/private-recovery-probe/runs","GET"],
      ["/api/stored/workflows","GET"],
      ["/api/agent-builder/create-agent/create-run","POST"],
      ["/api/agents/ask-mde/approve-tool-call","POST"],
      ["/api/agents/ask-mde/decline-tool-call","POST"],
      ["/api/agents/ask-mde/resume-stream","POST"],
      ["/api/agents/ask-mde/send-tool-approval","POST"]
    ]) {
      const response=await fetch(base+path,{method,headers,signal:AbortSignal.timeout(5000)});
      if(response.status!==403||(await response.json()).error!=="actor_required")throw Error("Workflow route did not reject service-only access: "+response.status);
    }
    const roster=await fetch(base+"/api/agents",{headers,signal:AbortSignal.timeout(5000)});
    if(!roster.ok||!Object.hasOwn(await roster.json(),"ask-mde"))throw Error("Agent roster unavailable");
    const detail=await fetch(base+"/api/agents/ask-mde",{headers,signal:AbortSignal.timeout(5000)});
    if(!detail.ok)throw Error("Agent discovery unavailable");
    const capabilities=await fetch(base+"/ask-mde/capabilities",{headers,signal:AbortSignal.timeout(5000)});
    if(!capabilities.ok)throw Error("Agent capability discovery unavailable");
    console.log("Workflow routes reject shared service token; Ask MDE roster PASS");
  '
  test "$(inventory)" = "$expected"
  echo 'Built managed Mastra container: enabled private TLS workflow storage and health PASS'
fi
printf 'PASS: exact four tables; repeat initialization; process restart/resume; unrelated fixture actor denied; separate database dump/restore/resume.\n'
