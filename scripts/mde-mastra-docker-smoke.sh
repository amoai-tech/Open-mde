#!/usr/bin/env bash
# Disposable managed Mastra image QA. No network, real credentials or persistent storage.
set -euo pipefail
cd "$(dirname "$0")/.."
image="${1:?Pass the already-built managed Mastra image tag}"
fixture="$(mktemp)"
name="mde-mastra-smoke-$(id -u)-$$"
cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  rm -f "$fixture"
}
trap cleanup EXIT
printf 'agents: [ QA_FIXTURE_PRIVATE_MARKER\n' > "$fixture"
chmod 644 "$fixture"
common=(--network none -e MANAGED_AGENT_TOKEN=qa-fixture-only -e DO_NOT_TRACK=1 -e MASTRA_TELEMETRY_DISABLED=true)
# Execute from the rental source directory as the image's default non-root user.
# This exercises the symlink target, not a conveniently hoisted package in /app.
docker run --rm --pull=never --network none --workdir /examples/mde/rentals --entrypoint bun "$image" -e '
  import { z } from "zod";
  import { statSync } from "node:fs";
  if (process.getuid?.() === 0 || !z.string().safeParse("qa").success) throw Error("Non-root dependency import failed");
  const target = statSync("/app/node_modules");
  if (target.uid !== 0 || target.gid !== process.getgid?.() || (target.mode & 0o050) !== 0o050 || (target.mode & 0o020) !== 0) throw Error("Unexpected dependency ownership or permissions");
'
echo 'Non-root rental dependency import and directory permissions: PASS'
# Check the direct source imports as well as the built bundle. Moving /examples to
# /app/examples would break the three-level relative paths in the harness.
docker run --rm --pull=never --network none --workdir /app/src/mastra --entrypoint bun "$image" -e '
  import { resolve } from "node:path";
  import { existsSync } from "node:fs";
  const source = resolve("/app/src/mastra", "../../../examples/mde/rentals/db.ts");
  if (source !== "/examples/mde/rentals/db.ts" || !existsSync(source) || process.getuid?.() === 0) throw Error("Rental source layout mismatch");
  const tools = await import("/app/src/mastra/mde-tools.ts");
  const actor = await import("/app/src/mastra/actor.ts");
  const consent = await import("/app/src/mastra/private-run-authority.ts");
  if (!tools.mdeRentalTools.searchRentals || typeof actor.connectActorResolver !== "function" || typeof consent.authorizeViewingResume !== "function") throw Error("Rental harness import failed");
'
echo 'Non-root direct rental, actor and consent source imports: PASS'


for mode in enabled disabled invalid; do
  flags=()
  provider=()
  case "$mode" in
    enabled)
      flag=true
      provider=(-e BOT_PROVIDER=anthropic -e BOT_MODEL=claude-sonnet-5-5 -e OPENAI_BASE_URL= -e ANTHROPIC_BASE_URL=http://127.0.0.1:9 -e ANTHROPIC_API_KEY=fixture-only)
      ;;
    disabled)
      flag=false
      provider=(-e BOT_PROVIDER=openai -e BOT_MODEL=gpt-4o-mini -e ANTHROPIC_BASE_URL= -e OPENAI_BASE_URL=http://127.0.0.1:9/v1 -e OPENAI_API_KEY=fixture-only)
      ;;
    invalid)
      flag=true
      flags=(-v "$fixture:/app/examples/mde/agents.yaml:ro")
      ;;
  esac
  docker run -d --pull=never --name "$name" "${common[@]}" "${provider[@]}" "${flags[@]}" -e MDE_ASK_MDE_ENABLED="$flag" "$image" >/dev/null
  if [[ "$mode" == invalid ]]; then
    for _ in $(seq 1 25); do
      if [[ "$(docker inspect -f '{{.State.Running}}' "$name")" == false ]]; then break; fi
      sleep 1
    done
    test "$(docker inspect -f '{{.State.Running}}' "$name")" = false
    test "$(docker inspect -f '{{.State.ExitCode}}' "$name")" != 0
    logs="$(docker logs "$name" 2>&1)"
    # Match the registration diagnostic tested by index.test.ts, not an
    # arbitrary occurrence of the parser category in unrelated output.
    [[ "$logs" == *'Ask MDE registration failed: invalid_yaml'* ]]
    [[ "$logs" != *QA_FIXTURE_PRIVATE_MARKER* ]]
    echo 'Invalid enabled package: refused startup, sanitized error'
  else
    # Probe the image's advertised default port and native Mastra routes.
    # Do not inherit the host PORT: a changed image contract must fail here.
    ready=false
    for _ in $(seq 1 30); do
      if [[ "$(docker inspect -f '{{.State.Running}}' "$name")" == false ]]; then
        docker inspect -f 'Container exited {{.State.ExitCode}} OOM={{.State.OOMKilled}}' "$name"
        exit 1
      fi
      if docker exec "$name" bun -e 'const r=await fetch("http://127.0.0.1:4213/health",{signal:AbortSignal.timeout(1000)});if(!r.ok)process.exit(1)' >/dev/null 2>&1; then ready=true; break; fi
      sleep 1
    done
    if [[ "$ready" != true ]]; then
      echo "$mode: native Mastra health at port 4213 did not become ready" >&2
      exit 1
    fi
    docker exec "$name" bun -e '
      const base="http://127.0.0.1:4213";
      const enabled=process.env.MDE_ASK_MDE_ENABLED==="true";
      const token=process.env.MANAGED_AGENT_TOKEN;
      const headers={"x-openbot-agent-token":token};
      const response=await fetch(base+"/api/agents",{headers,signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw Error("Agent roster unavailable");
      const agents=await response.json();
      const expectedRoster=enabled?["ask-mde"]:["openbot"];
      if(Object.keys(agents).sort().join(",")!==expectedRoster.join(","))throw Error("Unexpected roster");
      for(const id of expectedRoster){
        for(const [credential,status] of [[null,401],["wrong-fixture",401],[token,200]]){
          const result=await fetch(base+"/"+id+"/capabilities",{headers:credential?{"x-openbot-agent-token":credential}:{},signal:AbortSignal.timeout(5000)});
          if(result.status!==status)throw Error("Unexpected capability authorization");
          if(result.ok&&(await result.json()).custom?.["openbot.runGuidance"]?.version!==1)throw Error("Missing guidance contract");
        }
      }
      const {existsSync}=await import("node:fs");
      for(const path of ["/app/node_modules","/app/.mastra/.build","/app/.mastra/output/node_modules/mastra","/app/.mastra/output/node_modules/@mastra/platform","/app/.mastra/output/node_modules/e2b","/app/.mastra/output/node_modules/tar"]){
        if(existsSync(path))throw Error("Unexpected build-only package or directory: "+path);
      }
      const expected=await Bun.file("/app/package.json").json();
      const installed=await Bun.file("/app/.mastra/output/node_modules/@mastra/core/package.json").json();
      if(installed.version!==expected.dependencies["@mastra/core"])throw Error("Bundled Core version mismatch");
      console.log("Core "+installed.version+" "+(enabled?"enabled":"disabled")+": health, roster, authentication and guidance PASS");
    '
  fi
  if [[ "$mode" != invalid ]]; then
    docker stop --time 10 "$name" >/dev/null
    test "$(docker inspect -f '{{.State.ExitCode}}' "$name")" = 0
    echo "$mode: graceful shutdown PASS"
  fi
  docker rm -f "$name" >/dev/null
done
