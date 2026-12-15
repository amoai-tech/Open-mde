# Railway — MDE deployment reference for agents

**Purpose:** keep Ask MDE, native Mastra and the private Profile API working together while many agents ship changes. Read this before changing Railway or deploying MDE. [Deployment runbook](deployment.md) owns the detailed runtime configuration, watch paths, verification and recovery commands. [AGENTS.md](../../AGENTS.md) owns authorization and collaboration. This guide does not grant deployment permission.

## 1. The existing environment

| Item | MDE target |
| --- | --- |
| Repository | [amoai-tech/Open-mde](https://github.com/amoai-tech/Open-mde), default branch `main` |
| Railway project | [mde-openbot-dev](https://railway.com/project/255e1f45-798c-49e1-b268-9d01b530ce39) |
| Environment | `development` — shared live prelaunch integration |
| Live application | [Ask MDE](https://mde-openbot-development.up.railway.app/) |
| Local source | Configured repository checkout (see [collaboration rules](development.md)) |
| Local worktrees | Sibling `mde-open-wt/` directory |
| Deployment owner task | [SAN-1764](https://linear.app/amo100/issue/SAN-1764) |
| Reliability task | [SAN-1820](https://linear.app/amo100/issue/SAN-1820) |

No separate production release or public launch is certified by this document. Keep legacy MDE/Vercel, Fintech and other Railway projects untouched. Development must not acquire commercial eligibility gates; security, user consent and real transaction integrity are mandatory.

## 2. Architecture and service ownership

```mermaid
flowchart TD
  C[Customer browser] -->|HTTPS and native session| O[OpenBot :3001]
  O -->|Authenticated managed Mastra bridge| M[Mastra :4213 private]
  M -->|Model gateway| O
  O -->|Provider request| L[Configured AI provider]
  O --> P[(Native operational PostgreSQL)]
  O --> I[CopilotKit Intelligence]
  M -->|Restricted TLS reads and authorized RPCs| S[(MDE business Supabase)]
  O -.->|Planned verified same-origin profile routing| F[Profile :3002 private]
  F -->|Restricted provisioning RPC| S
```

OpenBot owns the UI, CopilotKit runtime, tenant, native sign-in, sessions, skills and authorization. Mastra owns agent execution and business tool integration, using the existing managed framework bridge. Profile owns the narrow business-profile provisioning boundary; its private listener being healthy does not prove the browser route is active. Supabase is the canonical business-data source, not a replacement for OpenBot's operational database. CopilotKit Intelligence owns durable thread/memory services according to the installed deployment; verify its configuration, not just the PostgreSQL volume.

| Setting | `mde-openbot` | `mde-mastra` | `mde-profile` |
| --- | --- | --- | --- |
| Dockerfile | [examples/mde/Dockerfile](../../examples/mde/Dockerfile) | [agent-mastra/Dockerfile](../../agent-mastra/Dockerfile) | [examples/mde/data/Dockerfile](../../examples/mde/data/Dockerfile) |
| Build context | Repository root | Repository root | Repository root |
| Listen port | 3001 | 4213 | 3002 |
| Readiness | /health, 600 s | /health, 120 s | /ready, 120 s |
| Public ingress | Existing HTTPS domain | None | None |
| Region / replicas | US East (iad), 1 | US East (iad), 1 | US East (iad), 1 |
| Persistent volume | /var/lib/postgresql | None attached | None attached |
| Desired GitHub source | main, no source SHA pin | main, no source SHA pin | main, no source SHA pin |

The table describes the intended shared development service contract, not a certification of current or preview settings. Discover the actual IDs, build selection, networking, sources, staged changes, trigger configuration and deployments for the selected environment before making changes. Preserve working network settings. Record dated observations in the existing Linear task.

## 3. Configuration: verify, do not overwrite

Use [tenant README](../../examples/mde/README.md), [.env.example](../../examples/mde/.env.example) and [runbook section 2](deployment.md#2-configure-the-existing-services). Local single-user examples are not hosted multi-user settings. Resolve versions from [model.yaml](../../examples/mde/model.yaml), [Mastra package.json](../../agent-mastra/package.json), Dockerfiles, lockfiles and [release policy](../../release-policy.json); do not freeze a model/version in this guide. Use repository-pinned Bun for local release proof. Preserve immutable OpenBot and Mastra base-image digests and verify upstream release signatures where provided. The reviewed Mastra Dockerfile pins both Bun stages; verify the actual installed runtime rather than inferring it from the build declaration.

| Service | Required configuration to inspect |
| --- | --- |
| OpenBot | Tenant `../examples/mde`; multi-user/team auth; exact public HTTPS origin and trusted origins; embedded native PostgreSQL with parent volume; existing managed-agent and gateway tokens; native Mastra harness URL `http://mde-mastra.railway.internal:4213` and exact host:port allowlist. |
| Mastra | `MDE_ASK_MDE_ENABLED=true` for the integrated tenant; matching reviewed provider/model; private OpenBot model gateway `http://mde-openbot.railway.internal:3001/api/model-provider/v1`; gateway and agent tokens via service references; restricted business DSN and CA; approved optional storage settings. |
| Profile | Exact trusted OpenBot origin, identity issuer and organization; dedicated profile login with TLS CA; port 3002; only verified same-origin routing. See [Profile API notes](../../examples/mde/data/README.md). |

Use Railway reference variables for matching shared tokens; OpenBot owns the provider key, Mastra uses the gateway token instead. Preserve existing 1Password Developer Environments, secret references and encryption keys. Use native 1Password MCP for names/mount metadata only; do not read or print secret values, full environment JSON, browser state, passwords, tokens or raw request headers. Never use migration-owner or service-role credentials in an app. No credential rotation, new credentials, or hosted schema changes as part of a routine deploy.

## 4. Prevent repeated commit-pinning problems

**Normal policy:** the shared development services follow `main` using native GitHub triggers and Wait for CI. No permanent commit pin, no PR branch as the shared source. GitHub branch protection, independent review, owner-authorized merge and required main checks remain mandatory. A source pin is not the same as an immutable image digest: keep reproducible image pins.

```mermaid
flowchart LR
  A[Parallel feature worktrees] --> B[Focused tests and CI]
  B --> C[Independent review]
  C --> D[Owner-authorized main merge]
  D --> E[Main CI]
  E --> F[Railway native rollout]
  F --> G[Exact release verification]
  G --> H[Real customer acceptance]
```

### 4.1 One-time restoration (authorized operator)

1. Check the current primary PR, Linear scope, source settings, actual latest deployments, main SHA/CI and staged changes. If an active owner-authorized candidate is being tested, record its handoff and do not overwrite it.
2. When the candidate has finished, merge only after independent approval and required PR CI; confirm required main CI for the reviewed release. Record the previous compatible deployments/configuration and recovery point.
3. In each existing service's Source settings, restore the repository's main branch, remove any temporary commit pin and restore its GitHub deployment trigger. Confirm GitHub installation permissions and preview all staged changes before applying. Reconnecting may deploy immediately; do not do it before the target is reviewed and safe. Do not accept unrelated staged changes.
4. Enable Wait for CI on the actual trigger. Verify source branch, absent permanent pin, trigger enabled and `checkSuites=true` by read-back. An empty trigger list does not prove enabled or disabled; cross-check the dashboard and real subsequent trigger behavior. Do not create duplicate triggers or assume a missing API row is authoritative.
5. Verify the next meaningful main release autodeploys successfully and the next documentation-only change does not needlessly restart the runtime. Do not generate commits or deploy solely to test the switch.

Railway's Wait for CI uses GitHub Actions conclusions; it is not all external review checks. See [official autodeploy docs](https://docs.railway.com/deployments/github-autodeploys#wait-for-ci) for skip/cancellation/timeout semantics. Never treat the toggle as sufficient proof of release eligibility. When a deployment is skipped, inspect its actual history and exact-commit CI before taking action; watch-path exclusions and CI failures are different causes. Once the current connected revision is reviewed and green, use Deploy Latest Commit if a new deployment is needed; do not redeploy the previous successful image.

### 4.2 Many agents and future features

- Default: each task uses its own clean worktree, local Docker, affected tests and GitHub CI. Reuse the primary PR and existing scripts.
- For hosted-only investigation, prefer an explicitly authorized isolated preview with separate operational storage, auth, test data and restricted credentials. Do not automatically duplicate the live project's secrets or attach its volumes. Account for costs and clean up the preview only when authorized.
- Exception: if the owner explicitly authorizes a temporary candidate on shared development, record the task, exact SHA, affected services, compatibility, previous source/trigger settings and restoration action in the existing PR. Keep one coordinated candidate pair; no other agent switches the environment under active testing. Restore main and triggers after the candidate finishes or rolls back. This is release coordination, not a task claim or business approval.
- Use the native dashboard Deploy Latest Commit for the reviewed connected branch when an authorized manual release is necessary. Check the latest SHA immediately before triggering it. If an exact one-off SHA is required, inspect the current official [service API](https://docs.railway.com/integrations/api/manage-services) and CLI schema first. Verify source configuration and triggers afterwards. Never substitute an unscoped `railway up` or permanently pin a service to ship one PR.
- Redeploy repeats the prior release's code/build configuration; restart repeats the running deployment. Neither is a reliable way to fetch new code. Use rollback for a known compatible recovery point, not to restore a database.

### 4.3 Avoid unnecessary builds

Preserve the paired conservative OpenBot/Mastra watch paths in [deployment.md](deployment.md#development-automatic-deployment-and-reliability). Review both Dockerfile COPY inputs, workspace manifests, lockfiles and tenant prompts when paths change. Profile has its own narrower inputs. Do not exclude all Markdown or all tenant files. GitHub CI routing and Railway watch paths are different; test both. A documentation-only revision need not deploy; an independently compatible Profile revision may remain older. The existing strict same-SHA verifier deliberately rejects mixed revisions; diagnose a harmless no-runtime-change difference separately rather than weakening its checks or forcing a restart.

Automatic service deployments are not atomic. Maintain compatible contracts across adjacent releases; pause the OpenBot and Mastra autodeploy triggers before merging a controlled release, use a compatible Mastra-then-OpenBot rollout, and restore the triggers after runtime verification. Use the runbook’s explicit runtime-only mode while paused, then verify normal source policy. Do not rely on timing or health alone for incompatible changes.

## 5. Read-only preflight commands

Use GitHub/Linear for scope, Railway MCP for settings and deployment history, scoped Railway CLI for SSH and local probes. These scoped commands were tested with Railway CLI 5.89.0. Use that version or a newer compatible version; verify the installed `railway deployment list --help` supports `--project`, `--environment`, and `--service` before proceeding. Upgrade the CLI if those options are absent; never fall back to an unrelated linked project. Read [collaboration rules](development.md). Run from the correct checkout; do not reset dirty work.

```bash
cd "$(git rev-parse --show-toplevel)"
git status --short
git fetch origin main
git rev-parse origin/main
gh pr list -R amoai-tech/Open-mde --state open
gh run list -R amoai-tech/Open-mde --branch main --limit 5

# Set these from the intended project dashboard and scoped CLI discovery.
: "${PROJECT_ID:?Set the authorized project UUID}"
: "${ENVIRONMENT_ID:?Set the selected environment UUID}"
: "${OPENBOT_SERVICE_ID:?Set OpenBot service UUID}"
: "${MASTRA_SERVICE_ID:?Set Mastra service UUID}"
: "${PROFILE_SERVICE_ID:?Set Profile service UUID}"
: "${PUBLIC_HTTPS_ORIGIN:?Set the selected public HTTPS origin}"

railway --version
railway whoami --json >/dev/null
for service in "$OPENBOT_SERVICE_ID" "$MASTRA_SERVICE_ID" "$PROFILE_SERVICE_ID"; do
  railway service status --project "$PROJECT_ID" \
    --environment "$ENVIRONMENT_ID" --service "$service" --json
  railway deployment list --project "$PROJECT_ID" \
    --environment "$ENVIRONMENT_ID" --service "$service" --limit 3
done
curl -fsS --max-time 15 "$PUBLIC_HTTPS_ORIGIN/health"
```

Read back source, Dockerfile, root directory, effective build settings, network, volume mount, health and staged changes in Railway MCP/dashboard. For OpenBot and Mastra trigger diagnosis, use the same scoped verifier as the release checklist below with `--source-policy-only` appended. It checks both runtime service sources, trigger pagination and Wait for CI, and reports only named failures. Profile is outside this verifier: inspect its source and trigger configuration separately in Railway MCP/dashboard and report unknown evidence if unavailable. Do not attempt undocumented mutations.

## 6. Release checklist — reviewed revision only

- [ ] Scope, exact PR head, required GitHub checks and independent review confirmed; owner authorizes merge/deploy.
- [ ] Required main checks passed for the selected release; record full SHA, image digests and previous compatible deployments/configuration.
- [ ] Focused tests, pinned dependencies, lint/types and affected contracts passed. For rental, auth, DB, UI or storage changes, run the matching existing disposable integration and browser tests. No hosted credentials in test fixtures.
- [ ] Stateful changes have a verified isolated recovery rehearsal and reversible reviewed migrations; preserve native operational and Fintech volumes.
- [ ] Existing automatic deployment inspected before manual action. For controlled runtime changes, follow [runbook section 3](deployment.md#3-deploy-and-verify-in-order), Mastra first when compatible, OpenBot next; Profile only if affected. Stop if a dependent service is incompatible.
- [ ] Latest deployment records are terminal SUCCESS, correct source SHA and expected runtime identity, not an older success. Public health, authenticated private capability and model gateway passed.
- [ ] Run existing verifier from a clean checkout of the reviewed release, not a dirty local checkout:

```bash
# Set REVIEWED_SHA to the full authorized reviewed release SHA.
: "${REVIEWED_SHA:?Set the exact reviewed release SHA}"
cd "$(git rev-parse --show-toplevel)" && \
  test "$(git rev-parse HEAD)" = "$REVIEWED_SHA" && \
  test -z "$(git status --porcelain)" && \
  test "bun@$(bun --version)" = "$(node -p "require('./package.json').packageManager")" && \
bun scripts/mde-deployment-check.mjs \
  --project "$PROJECT_ID" --environment "$ENVIRONMENT_ID" \
  --openbot "$OPENBOT_SERVICE_ID" --mastra "$MASTRA_SERVICE_ID" \
  --url "$PUBLIC_HTTPS_ORIGIN" --sha "$REVIEWED_SHA"
```

Default verifier exit 0 is infrastructure and source-policy proof for selected service instances only; it does not cover other replicas or customer acceptance. For an authorized temporary candidate or paused rollout, append `--runtime-only` to verify runtime without certifying normal source policy; exact SHA and deployment identity checks are unchanged. Restore triggers and verify default mode after rollout. Re-read deployment identity after acceptance; no combining evidence across changing revisions.

- [ ] Independently verify Profile's latest successful deployment, compatible source, private networking, dedicated restricted DB configuration and `/ready` (not just liveness). Use the explicit scoped IDs from preflight; the probe prints only path and HTTP status:

```bash
railway ssh --project "$PROJECT_ID" --environment "$ENVIRONMENT_ID" \
  --service "$PROFILE_SERVICE_ID" -- bun -e 'for (const path of ["/health", "/ready"]) { const r = await fetch(`http://127.0.0.1:${process.env.PORT ?? 3002}${path}`, { redirect: "error", signal: AbortSignal.timeout(10000) }); console.log(path, r.status); if (r.status !== 200) process.exitCode = 1; }'
```

Read back deployment identity after the probe. Profile readiness does not prove customer identity provisioning. Follow the [profile runtime checklist](../../examples/mde/data/runtime.md) for the same-origin route, anonymous and revoked-session denial, and two distinct signed-in profiles before enabling browser sync. If routing is absent, record the existing SAN-1816 blocker; preserve the working native route and keep sync disabled.

## 7. Real customer acceptance (reuse existing QA tools)

| Scenario | Evidence required |
| --- | --- |
| Login / workspace | Actual approved Google accounts sign in; native identity, roles and membership correct. |
| Rental search | Canonical read-only RPC returns real IDs and prices; model calls actual search/detail tools and presents truthful unknowns. |
| Budget refinement | Retain neighborhood/bedroom/currency filters; correct empty vs unavailable behavior. |
| Cards and comparison | Exact tool result references, prices and distinct listings; no invented source URLs, pins, photos or availability. |
| Refresh / mobile | Actual native cards and history survive reload; desktop and 390px no overflow. |
| Stop / Retry / restart | Recover without duplicate responses or transactions; test reconnection after authorized release. |
| User isolation | Two distinct non-global-admin identities with separate browser contexts; direct unauthorized read/actions denied, including private conversation and computer state. |
| Business integrity | Read-only searches do not create leads/showings; applicable transactions require consent, atomic persistence, idempotency and role/RLS checks. |

Use [existing QA browser runner](../../scripts/mde-qa-browser.mjs), current tests and [SAN-1766](https://linear.app/amo100/issue/SAN-1766). Read its current flags and required variables before running. Native Google sign-in is completed normally using two authorized accounts; verify actual subjects, not filenames. Save browser states privately outside Git, owner-only permissions, never upload cookies. A separate real provider request and rendering fixture do not replace the combined signed-in journey. Verify plain AG-UI parity for shared OpenBot capabilities.

## 8. Troubleshooting and recovery

| Symptom | First check / correction |
| --- | --- |
| Old code / source pinned | Actual source and trigger vs latest reviewed runtime release; follow section 4, not repeated pin/unpin. |
| No autodeploy | Branch, GitHub permissions, trigger, Wait for CI, watch paths, skipped deployments and main CI. |
| Build failure | Exact deployment build logs, root build context, Dockerfile COPY inputs, pinned lockfiles. |
| 502 / 503 | Correlate timestamps with deployment, readiness, internal routes and endpoint errors. Confirm cause, not just correlation. |
| AI 429 insufficient_quota | Verify funded provider project and usage limits; do not retry indefinitely or rebuild Railway. |
| AI timeout / retryable 429 | Respect provider backoff, bound retries and confirm a completed run. |
| Agent 401 / gateway failure | Private service DNS/port, allowlist, matching references and auth. Never disable auth or TLS. |
| Database errors / no matches | Verify restricted role, TLS, RPC arguments and canonical records; distinguish failures from legitimate empty results. |
| Cards disappear / drawing fails | Compare stored tool result, native draw receipt, replay, actual DOM; route issue to existing rendering owner. |
| Profile startup / sync | Effective build, /ready and dedicated DB identity; verify actual same-origin route before enabling browser sync. |
| Lost chat / history | Native persistence and Intelligence replay; inspect mounted volume and identity; do not replace volumes. |

Select the failing deployment ID from the scoped deployment list, then read `railway logs "$DEPLOYMENT_ID" --project "$PROJECT_ID" --environment "$ENVIRONMENT_ID" --lines 100`. Append `--build` for build failures. Do not rely on the default most-recent-successful deployment. Sanitize locally before sharing. Check native Observability metrics and alerts; compare actual limits, baseline and peaks before scaling. Startup healthchecks are not continuous uptime monitors. OpenBot has an attached volume: brief replacement downtime is possible; do not add replicas sharing it. Confirm daily backups actually complete and alert delivery works. Preserve the matching encryption key.

On failure: stop rollout, identify first failing boundary, preserve evidence, have the authorized operator restore compatible previous images and variables (Railway rollback retention applies), verify source/trigger state and re-run health plus relevant customer checks. Image rollback does not restore data. Restore databases only through an explicitly authorized, rehearsed isolated recovery plan. Never use the active or Fintech volume as a restore test.

## 9. Record proof and finish

Record in existing Linear task/PR: full reviewed SHA, service/deployment IDs and actual runtime versions, CI links, source/trigger read-back, before/after health and data evidence, screenshots/traces stored privately, recovery reference, unresolved defects and next action. Do not mark Done from Online, health 200, local tests or one QA account alone. Delete only your own clean unused merged worktree after proving all commits preserved. No public launch without explicit owner authorization.

In default mode, the verifier runs exact-revision runtime and public-health probes, checks source branch, pin, trigger evidence and CI gating, then rechecks deployment identities before success. Use `--runtime-only` for an authorized temporary candidate or controlled rollout with paused triggers; it does not certify source policy. Append `--source-policy-only` to the scoped verifier command in section 6 to inspect both services even during a temporary candidate deployment. This mode does not certify runtime, customer acceptance or Profile. Empty trigger evidence fails certification; inspect the dashboard and subsequent real deployment events. Track unresolved drift and the next observed normal release under SAN-1820.

## 10. Official references and how to use them

| Source | Apply to MDE |
| --- | --- |
| [OpenBot agent frameworks](https://github.com/CopilotKit/OpenBot/blob/main/docs/agent-frameworks.md) | Verify native managed framework/AG-UI role and tool guidance exactly once per run and continuation; do not duplicate the existing receiver. |
| [OpenBot architecture](https://github.com/CopilotKit/OpenBot/blob/main/docs/architecture.md) | Preserve one native runtime, private networking, authorization, thread replay and isolated computers. |
| [OpenBot configuration](https://github.com/CopilotKit/OpenBot/blob/main/docs/configuration.md) | Check actual supported variable names and auth origins, using the installed release. |
| [OpenBot deployment](https://github.com/CopilotKit/OpenBot/blob/main/docs/deployment.md) | Use signed native images, correct parent volume and native recovery process. |
| [OpenBot release guides](https://github.com/CopilotKit/OpenBot/releases) | Match behavior to current reviewed image pin; recheck on upgrade rather than apply upstream main blindly. |
| [Railway autodeploy](https://docs.railway.com/deployments/github-autodeploys) | Source and Wait for CI controls. |
| [Railway monorepo](https://docs.railway.com/deployments/monorepo) / [watch paths](https://docs.railway.com/builds/build-configuration#configure-watch-paths) | Root build context and selective deployment. |
| [Railway service API](https://docs.railway.com/integrations/api/manage-services) | Discover current API operations; use CLI schema and explicit target. |
| [Railway healthchecks](https://docs.railway.com/deployments/healthchecks) / [private networking](https://docs.railway.com/networking/private-networking) | Verify readiness and private routes without public Mastra/Profile. |
| [Railway rollback](https://docs.railway.com/deployments/deployment-actions) / [backups](https://docs.railway.com/volumes/backups) | Restore compatible releases and rehearse separate data recovery. |
| [Railway environments](https://docs.railway.com/environments) | Isolate authorized previews, never clone live data by default. |
| [Railway CLI deployment](https://docs.railway.com/cli/deployment) / [SSH](https://docs.railway.com/cli/ssh) | Scoped read-back, runtime inspection and verification. |
| [1Password Developer Environments](https://www.1password.dev/environments) | Keep credentials local and use existing secure references. |

Read current upstream main for changes, then confirm against the pinned source. If an upstream instruction conflicts with the installed version or MDE security contract, report the difference before adapting it.
