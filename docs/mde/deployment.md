# MDE Railway deployment and verification

MDE-specific operator steps complement [shared OpenBot deployment](../deployment.md) and [configuration](../configuration.md); use those guides for image signatures, native volume mounts and database setup. Use the existing OpenBot tenant, native Mastra runtime and isolated operational storage. This is an operator runbook, not a new business approval gate. Development hosting does not authorize public launch.

## 1. Establish the candidate and recovery point

- Select the clean, reviewed merged revision. Check required GitHub CI, model compatibility and security results. Record the full source SHA and pinned upstream image digest. The expected model comes from `examples/mde/model.yaml`; the expected Core version comes from `agent-mastra/package.json`.
- Inspect the actual Railway project, environment, service sources, deployment IDs, Dockerfiles, readiness, private network, variable references, volume mounts and staged changes. Do not print environment values, credentials or browser states. Never accept another operator's staged changes.
- Record previous compatible deployments and configuration references. Before a stateful change, prove backup restoration on separate storage. Follow the shared deployment guide for the native PostgreSQL volume mount. Never attach a Fintech or legacy volume. Image rollback is not database rollback.
- Use the existing GitHub source connection and reviewed SHA. If autodeploy is already building it, inspect that deployment rather than create another. A commit-pinned source does not automatically follow main. Do not upload a dirty worktree with an unscoped `railway up`. Preserve the profile service.

### Development automatic deployment and reliability

Use Railway's existing source settings, not another deployment workflow. For a branch-following source, enable [Wait for CI](https://docs.railway.com/deployments/github-autodeploys#wait-for-ci) and verify it on the actual trigger. This checks GitHub Actions workflow conclusions, not external checks; cancelled or skipped workflows can allow a deployment, and unfinished checks can time out. For a controlled runtime release require the exact reviewed commit and mandatory checks separately. An empty trigger list or an inaccessible dashboard does not prove Wait for CI is enabled. Do not recreate an existing source or trigger just to obtain a visible setting.

Keep the OpenBot and Mastra watch paths paired using the conservative union of their current Dockerfile inputs. Use [Railway watch paths](https://docs.railway.com/builds/build-configuration#configure-watch-paths) relative to the repository root, which remains the build context:

```text
/app/**
/shared/**
/tokens/**
/agent-mastra/**
/examples/mde/**
/extension/package.json
/management-agent/package.json
/package.json
/bun.lock
/tsconfig.base.json
/release-policy.json
/scripts/generate-app-config.ts
/.dockerignore
!/examples/mde/README.md
!/examples/mde/.env.example
```

Profile uses `/examples/mde/data/**` and `/.dockerignore` with its existing Dockerfile. The paired patterns conservatively include Profile changes under the tenant; Profile's own revision can otherwise remain independent if its API contract is compatible. Before changing a Dockerfile or build inputs, review the paths together and include new required files. Never broadly exclude Markdown: tenant prompts and skills may be runtime inputs. Watch paths are an include list: the deployment runbook and standalone verifier/tests are omitted, so changes only to those files do not match. Railway documents negations after an including rule; the two exact negations follow `/examples/mde/**`. Before restoring autodeploy, read back the ordered live patterns for both services and compare them with the reviewed Dockerfile inputs. A local pattern match checks intended coverage, not Railway's actual trigger behavior. Verify skipped and triggered deployments on normal future commits, including the two negated files, a tenant prompt and a shared source change. Until actual trigger behavior is observed, report it as unverified.

Remove a stale Mastra source pin only for the next authorized compatible runtime rollout, after verifying source controls and CI. Connecting a repository may immediately build it and can change triggers across environments; do not reconnect while release controls are unverified. Automatic service deployments are independent, not atomic. If compatibility or recovery cannot be proved, use the controlled release in section 3; never weaken the verifier to hide drift. A docs-only SHA mismatch can be diagnosed per service without forcing a stateful restart.

OpenBot has an attached native PostgreSQL volume, so [Railway healthchecks](https://docs.railway.com/deployments/healthchecks#services-with-attached-volumes) cannot guarantee zero downtime. Keep readiness checks and the private service topology; reduce unnecessary deployments rather than changing timeouts, adding replicas, or moving the database without evidence. Correlate 5xx with deployment transitions using scoped HTTP and runtime logs; investigate application endpoints separately. Healthchecks are startup checks, not continuous monitoring.

Use the native [Observability dashboard](https://docs.railway.com/observability) with OpenBot-only memory and volume monitors (above 1.7 GB RAM and 0.4 GB disk for the existing 2 GB and 500 MB limits). Recheck thresholds when limits change; confirm monitor settings and alert delivery separately. Native monitors require Pro; do not purchase a plan or introduce an external alert destination without authorization. Use existing notification settings for deployment failures; a configured monitor does not prove notification delivery.

Enable daily [volume backups](https://docs.railway.com/volumes/backups) on the mounted MDE operational volume only; daily backups currently retain six days and are billed incrementally. Confirm schedule and completed backups independently. Preserve existing manual recovery points and the matching encryption key. Reuse an isolated logical restore rehearsal only for the version/data it actually covers; a logical restore is not a physical volume or native startup recovery test. Never apply a test restore to the active volume. Keep the Fintech volume unchanged.

## 2. Configure the existing services

Keep the names `mde-openbot` and `mde-mastra` in each isolated environment. Mastra is private on port 4213; OpenBot serves port 3001. Both use `/health`; the development timeouts read back from Railway on 15 December 2026 are 600s for OpenBot and 120s for Mastra. Profile uses `/ready` with 120s. Recheck these platform settings in the selected environment before release. Change timeouts only for a measured startup issue.

Both services must select the reviewed provider and model. For the current Luna configuration:

```dotenv
# mde-mastra — Railway variables, not local QA
BOT_PROVIDER=openai
BOT_MODEL=gpt-6-luna
PORT=4213
MDE_ASK_MDE_ENABLED=true
OPENAI_BASE_URL=http://mde-openbot.railway.internal:3001/api/model-provider/v1
MODEL_GATEWAY_TOKEN=${{mde-openbot.MODEL_GATEWAY_TOKEN}}
MANAGED_AGENT_TOKEN=${{mde-openbot.MANAGED_AGENT_TOKEN}}
OPENAI_API_KEY=${{mde-openbot.MODEL_GATEWAY_TOKEN}}
```

```dotenv
# mde-openbot — Railway variables
BOT_PROVIDER=openai
BOT_MODEL=gpt-6-luna
PORT=3001
TENANT_PACKAGE_DIR=../examples/mde
OPENBOT_SINGLE_USER=false
# MANAGED_AGENT_TOKEN: set the existing securely stored shared secret in Railway
MDE_ASK_MDE_AGENT_TYPE=remote-mastra
PICKED_HARNESS_IMAGE=ghcr.io/copilotkit/openbot-agent-mastra
PICKED_HARNESS_URL=http://mde-mastra.railway.internal:4213
AGENT_ENDPOINT_ALLOWED_HOSTS=mde-mastra.railway.internal:4213
```

OpenBot owns the authorized OpenAI key. Mastra receives only the gateway token via service references. Retain matching managed-agent authentication, existing run assertions and approved storage settings. Set the actual `OPENBOT_PUBLIC_URL`, auth origins and credentials for the chosen environment. Do not enable optional workflow storage or migrations merely to hide a warning; verify recovery separately. Never expose Mastra publicly. The picked-harness image identifier does not provision a service.

## 3. Deploy and verify in order

Before merging a release requiring controlled ordering, pause the existing automatic deployment triggers for both runtime services and confirm no rollout is in flight. In Railway, open each service's Settings → Source; record the repository, branch, pin, trigger status and Wait for CI setting in the existing private release evidence (no credentials). Use the existing trigger control to pause, then read back both states. After rollout restore the recorded intended main-branch source and enabled Wait for CI in the same service settings and verify them. If the controls or trigger evidence are unavailable, report unknown and retain a controlled release rather than create duplicate triggers. Wait for CI does not serialize services. Keep triggers paused through recovery and exact-revision runtime verification; restore the main triggers and Wait for CI after verification, then check source policy separately. If recovery or handoff fails, keep the rollout controlled and record the blocker. Do not reconnect sources blindly.

1. Deploy `agent-mastra/Dockerfile` from the reviewed revision. Confirm readiness and native agent roster/capability auth before upgrading OpenBot. The old OpenBot must remain compatible; for a fresh environment bootstrap both services before checking gateway connectivity.
2. Deploy `examples/mde/Dockerfile` from the same revision, preserving operational storage. Check readiness, actual runtime, tenant identity and sanitized logs. Transient readiness retries followed by success are not a persistent failure.
3. With authenticated Railway CLI (scoped commands tested on 5.89.0; verify options before using other versions) and a registered SSH public key (see [Railway SSH setup](https://docs.railway.com/cli/ssh)), run the pinned Bun verifier from the root of a clean checkout of the reviewed revision, including its model/Core pins. Replace every placeholder with the explicit authorized target:

```bash
cd "$(git rev-parse --show-toplevel)" && \
  test "$(git rev-parse HEAD)" = "$REVIEWED_SHA" && \
  test -z "$(git status --porcelain)" && \
  test "bun@$(bun --version)" = "$(node -p "require('./package.json').packageManager")" && \
bun scripts/mde-deployment-check.mjs \
  --project "$PROJECT_ID" --environment "$ENVIRONMENT_ID" \
  --openbot "$OPENBOT_SERVICE_ID" --mastra "$MASTRA_SERVICE_ID" \
  --url "$PUBLIC_HTTPS_ORIGIN" --sha "$REVIEWED_SHA"
```

In default mode, after runtime probes and before final deployment identity checks, the CLI verifies the explicitly scoped environment configuration and GitHub deployment triggers for OpenBot and Mastra: MDE repository, main branch, no permanent source commit pin, one visible matching trigger and Wait for CI enabled. The scoped environment config scalar may contain variable data; the CLI captures it only in memory and never prints it. It reports only named failures; absent or null commit pins are accepted, a full SHA is reported as a pin, and malformed values (including empty strings) fail as invalid evidence. Missing trigger evidence fails closed without asserting that autodeploy is disabled. Append `--source-policy-only` to the command above for read-only policy diagnosis (same explicit target arguments; no runtime probes). For a controlled rollout with triggers paused or an authorized temporary candidate, append `--runtime-only` instead: all exact-SHA, runtime, health and final identity checks still apply, but source policy is explicitly not certified. Restore the triggers and run the default verifier before declaring normal release policy verified. These modes are mutually exclusive. When Railway correctly SKIPPED a docs-only or test-only commit for one service, that service keeps running its older revision: add `--openbot-sha` and/or `--mastra-sha` with that service's full running commit (each defaults to `--sha`). The verifier passes over SKIPPED deployments only (they never ran); BUILDING, FAILED or REMOVED still fail, the running revision must equal the expected one, and an older expected revision also needs a SKIPPED deployment of `--sha` ahead of it (if more than nine skips stack up, the check fails as not ready). Profile is not covered by this two-service verifier. See [agent Railway reference](railway.md).

4. Verify Profile independently: record its latest successful deployment and compatible source SHA; confirm no public domain and the restricted business database identity and TLS configuration without exposing credentials. Use the scoped private SSH readiness probe in [section 6 of the Railway reference](railway.md#6-release-checklist--reviewed-revision-only). The private `/ready` check is not proof of native identity linkage. Before enabling browser sync, prove the same-origin `POST /mde/business/profile` route using the [profile runtime checklist](../../examples/mde/data/runtime.md), including anonymous denial, two genuine authorized users, stable distinct persisted profile IDs and logout/revocation denial. A 404 means the route is not available; leave sync disabled and record the existing SAN-1816 dependency. Do not add a public Profile domain or bypass native authentication.

The verifier uses scoped Railway deployment-list metadata and `railway ssh` to execute an inline Bun program inside both containers. Railway documents newest-first deployment listing ([CLI reference](https://docs.railway.com/cli/deployment)). The verifier lists the latest ten and checks the newest non-SKIPPED deployment for each service (a matching older SUCCESS is accepted only behind newer SKIPPED entries, never an arbitrary older success), full source SHA and runtime deployment identity, configured provider/model, actual bundled Mastra Core (manifest under the runtime’s MASTRA_PROJECT_ROOT, default /app), native private gateway, exactly one Ask MDE agent, capability auth and guidance contract, public/private health, tenant mode and configured native Google OAuth (client ID and secret presence, Better Auth secret length and public origin, admin configuration; no secret values), native harness image, exact Mastra allowlist entry and public origin. It repeats deployment identity checks at the end. It exits 1 on drift, failed or missing evidence, or a changing deployment. Default-mode exit 0 means infrastructure and source-policy verification for the selected instances only; runtime-only and source-policy-only certify only their named scope. It never prints raw CLI responses, environment values, headers, tokens, arbitrary errors or customer data. It performs read-only metadata and HTTP GET probes and does not deploy or mutate storage.

Each private request uses an independent bounded timeout, a fixed loopback or environment-private origin and no redirects. Railway documents WireGuard encryption for internal HTTP ([networking architecture](https://docs.railway.com/networking/private-networking/how-it-works)); credentials are never sent to public endpoints or health probes. Request errors, timeouts and invalid JSON become named failed checks; for example, gateway unavailability reports the Mastra gateway health check, not an SSH or identity failure. Missing or malformed probe evidence is reported separately from a CLI transport failure. The serialized remote program is regression-tested with local HTTP fixtures, including actual JSON parsing, denied authorization, and credential-redacted subprocess output.

Each native Google sign-in prerequisite is checked individually, including explicit inclusion of the public app origin in the comma-separated `TRUSTED_ORIGINS` list (exact origin, no wildcard or lookalike). Diagnostics name the failed variable but never print its value. See [OpenBot release-specific configuration](https://github.com/CopilotKit/OpenBot/releases) (select the reviewed tag) and [Better Auth security](https://better-auth.com/docs/reference/security).

This checks the selected service instances and configured native Google sign-in, not every replica, actual login or model inference. It does not verify Supabase identity linkage, migration history or RLS; verify those separately using the [Supabase verification and acceptance checklist](data/supabase-implementation-plan.md#10-verification-commands-and-acceptance-evidence) and [SAN-1766 — real Ask MDE searches, viewings and customer privacy](https://linear.app/amo100/issue/SAN-1766). The generated Mastra output manifest is a build declaration, not proof of the installed Core version; the verifier deliberately reads the installed package manifest under the configured project root. Run a real signed-in request with a tool result continuation, verify actual provider/model usage, then run the existing private QA browser script for development with two separately authenticated test states. Verify history after refresh/restart, mobile 390px, user isolation, grounded search and authorized transactions with retry protection. No supported tool means an incomplete journey, not a successful booking.

## 4. Failure and recovery

- Revision or latest deployment mismatch: inspect the scoped Railway deployment list and correct the source using the reviewed SHA. Do not accept an older success or retry a build already underway.
- Model/gateway drift: compare the reviewed tenant model and both services' non-secret settings; repair the references, never copy a provider key into Mastra or disable TLS. Check private connectivity and managed-agent auth.
- Readiness/capabilities failure: inspect the exact deployment logs with redaction. Verify configured ports, native service name, allowlisted endpoint and credentials. Stop promotion; do not increase timeout or disable auth blindly.
- If the new release fails, restore previous compatible deployment images/configuration in a dependency-compatible order. Use the proven isolated database restore procedure if data recovery is required. Re-run the verifier from the restored release configuration with `--sha` set to the restored release’s full source SHA; the failed candidate SHA must be rejected. If the previous services used different revisions, this same-revision verifier deliberately fails; verify each previous deployment separately and restore a compatible pair. Repeat relevant customer acceptance. Never overwrite shared or Fintech data to recover a failed rollout.

## 5. Production and completion

Provision only an explicitly authorized production target, with its own native operational volume, private Mastra, profile integration, credentials, verified auth origins and real TLS domain. Preserve the canonical business database and server-side authorization; do not clone development sessions or secrets. Reuse the reviewed Dockerfiles and run the same verification against the production IDs and origin. Verify backup/restore and actual customer acceptance before recording readiness. Public launch is separately authorized. Do not use the legacy Vercel domain as proof.

Record exact deployment revisions, sanitized results, remaining gaps and recovery reference in the existing Linear task. No additional runtime, CI credentials, automatic deployment or business gate is introduced by this runbook.

## References

- [Native OpenBot deployment](../deployment.md) and [MDE tenant](../../examples/mde/README.md).
- [Railway deployment list](https://docs.railway.com/cli/deployment), [SSH](https://docs.railway.com/cli/ssh) and [provided/reference variables](https://docs.railway.com/variables/reference).
- [Private networking](https://docs.railway.com/networking/private-networking) and [health checks](https://docs.railway.com/deployments/healthchecks).
- [Deployment rollback](https://docs.railway.com/deployments/deployment-actions) and [volume backups](https://docs.railway.com/volumes/backups).
- [Node child process](https://nodejs.org/api/child_process.html): argument arrays without a shell and bounded CLI calls.
