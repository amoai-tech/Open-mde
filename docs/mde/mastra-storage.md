# SAN-1807 — Private Mastra workflow storage

[Linear SAN-1807](https://linear.app/amo100/issue/SAN-1807) · implementation for the existing managed Mastra service, not another application or conversation store.

## Status on 18 December 2026

Linear records [SAN-1807](https://linear.app/amo100/issue/SAN-1807) and [SAN-1824](https://linear.app/amo100/issue/SAN-1824) as Done. Storage is off by default and no customer workflow uses it, so recovery is proven only in disposable tests. Three facts to keep in mind (evidence in the [verified audit](platform/data-and-agent-audit.md)):

- **Adapter bump.** `@mastra/pg` 1.41.1 (open PR #114, with Core 1.91.0) only adds a `body_hash` column to Knowledge importer tables, which MDE does not use. Before accepting it, run `bash scripts/mde-mastra-storage-smoke.sh` from a checkout pinned to 1.41.1 with its matching lockfile (run from `main` it tests the current 1.40.1 adapter), then compare the four-table schema and workflow suspend/resume behaviour with the 1.40.1 result.
- **Two replicas.** The dev `mde-mastra` service runs two replicas in two regions. With storage on, both must use the same store; each replica opens its own four-connection pool (8 in total).
- **OpenBot retries the turn** (v1.2.24). A resumed or re-run workflow must reauthorize the verified actor, reuse the same nonblank actor/operation-scoped key (1–200 characters), and read the canonical receipt before any retry. The key stays distinct from the request hash, which the server calculates from the normalized request; a changed payload under the same key is rejected before the listing is looked up (see [source RPC](../../supabase/schemas/mde_private/functions/request_viewing.sql): hash comparison and completed receipt replay precede business writes; disposable concurrency, changed-payload and rollback/retry probe passed on 8a4ddb417; hosted proof pending). This section's rule, "reconcile before any retry", is what makes the OpenBot retry safe.

## Scope and real-world use

If a multi-step workflow genuinely needs to suspend, the workflow state can survive a Mastra restart. For example, a viewing flow can retain a stable operation key while paused, resume only for the currently authorized customer, and reconcile the canonical receipt through the business RPC before any retry. The existing atomic viewing RPC remains the owner of the lead/showing and exactly-once business effect. A storage checkpoint is not a booking receipt or authorization.

A simple read or atomic RPC does not need a durable workflow. This implementation provides the tested persistence foundation only. It registers no new customer workflow or resume HTTP endpoint. When storage is enabled, only native agent discovery, capabilities, ordinary generate/stream and health are allowed. All other routes, including agent-builder, approvals, checkpoint reads and resume, reject shared-token-only access. The storage-enabled service is server-to-server only: canonical GET/POST routes are allowed, encoded aliases and other methods (including HEAD and OPTIONS) are denied by the storage guard. Only GET health bypasses service-token authentication. Boot-time auto-recovery is disabled until the actor-aware caller is integrated. The synthetic QA workflow is outside the production source tree and is not copied into the image. Real viewing/recovery integration remains with SAN-1762/SAN-1740 and verified actor transport; do not turn on workflow endpoints merely to bypass that work.

OpenBot/Intelligence still owns native chat, memory and history. The new MDE business Supabase still owns identities, properties, leads and transactions. Leave the 36 existing legacy Mastra tables and their historical records unchanged. No legacy record import, telemetry, scores, memory or scheduler tables are introduced.

## Design

```mermaid
flowchart TD
  A[OpenBot native chat and verified actor] --> B[Existing Mastra runtime]
  B --> C[Workflow-only composite store]
  C --> D[(Private mde_mastra database)]
  B --> E[Authorized MDE business RPC]
  E --> F[Canonical persisted receipt]
  D --> G[Resume checkpoint and reauthorize actor]
  G --> B
```

- Pin Core 1.89.0, CLI 1.43.0, official PostgreSQL adapter 1.40.1 (compatible Core peer), pg 8.23.1. `WorkflowsPG` inside `MastraCompositeStore` without a default store; runtime `disableInit: true` plus a validation-only runtime `init()` override, because the pinned bundled server explicitly invokes initialization. Runtime boot recovery is off until an actor-aware caller exists.
- Owner initializes the actual adapter schema; runtime uses a restricted role and a bounded four-connection pool with TLS certificate verification and a redacted idle-disconnect listener. Connection query options are rejected to prevent SSL/search-path overrides. Disabled storage does not read a fallback URL. Explicitly enabled but unavailable/unsafe storage fails startup, without returning a raw connection error or falling back to memory.
- Database name `mde_mastra` (dedicated) or `postgres` (shared Supabase), schema `mastra_private`, separate owner and runtime roles. Exact four tables generated by pinned adapter: `mastra_workflow_snapshot`, `mastra_workflow_runs`, `mastra_workflow_run_entries`, `mastra_workflow_run_owners`. The default workflow engine uses its supported snapshot format; creation of run/entry tables does not mean storage v2/evented workflows have been activated.
- The original dedicated operational database remains the default. The owner has authorized an explicit alternative using the NEW MDE Supabase project with an isolated private schema and restricted credentials; the legacy project and native OpenBot/Fintech storage remain prohibited. See the shared Supabase profile below. Use existing expressly authorized separate PostgreSQL capacity if available; do not create a paid service without authorization. Keep dedicated database connectivity private; the shared Supabase profile uses verified TLS to the approved direct or session-pooler endpoint. Never expose the private schema through the Data API or grant client access. Both profiles forbid runtime role memberships, persistent object creation, table ownership and access to unrelated application data. Only the dedicated profile additionally forbids PUBLIC-schema usage and temporary-table creation. Shared Supabase inherits PUBLIC USAGE on `public` and database TEMP; it permits name resolution and temporary tables, but rejects unrelated table, column, sequence and callable routine access. Both profiles require only the workflow CRUD grants. Storage role is trusted server infrastructure, not a per-user authorization boundary: all customer workflow lookup/resume must revalidate actor, resource, thread, permissions, consent and stable operation key server-side.

## Dedicated database provisioning and activation (NOT performed on hosted)

1. Confirm the exact authorized independent PostgreSQL target, private DNS/TLS certificate, backup capability, capacity, retention requirements and rollback. Never run the following on native or either existing business database. Prepare two distinct login roles `mde_mastra_owner` and `mde_mastra_runtime`, each NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT, with independent securely provisioned credentials (no plaintext password in source). Restrict connectivity to the dedicated database/server. Create database `mde_mastra` and connect to it as authorized administrator.
2. Apply the following narrowly scoped grants only on that dedicated database:

```sql
REVOKE ALL ON DATABASE mde_mastra FROM PUBLIC;
GRANT CONNECT, CREATE ON DATABASE mde_mastra TO mde_mastra_owner;
GRANT CONNECT ON DATABASE mde_mastra TO mde_mastra_runtime;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE SCHEMA mastra_private AUTHORIZATION mde_mastra_owner;
GRANT USAGE ON SCHEMA mastra_private TO mde_mastra_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE mde_mastra_owner IN SCHEMA mastra_private
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO mde_mastra_runtime;
```

3. Provision private TLS-trusted connection references through the existing 1Password/Railway workflow, using separate owner and runtime credentials. URL must use the designated database and matching role, with no query or fragment; TLS is explicitly required. Optional `MDE_MASTRA_STORAGE_CA` is a trusted PEM CA for private DNS certificates, never a private key. The owner URL is only available to the explicit migration operator, not the runtime container.
4. From the reviewed checkout, run `cd agent-mastra && bunx --bun bun@1.4.3 scripts/private-workflow-init.ts` with `MDE_MASTRA_STORAGE_OWNER_URL` (and CA if needed). This calls the official domain initializer, not hand-written table DDL. Verify catalog/ACL/index inventory, repeat initialization, and backup/restore. Review generated schema and future upgrades on disposable storage first. No runtime migration.
5. Keep `MDE_MASTRA_STORAGE_ENABLED` unset/false until independent storage review and actual actor-aware workflow integration are ready. For controlled private development activation only, configure the existing Mastra service with `MDE_MASTRA_STORAGE_ENABLED=true`, `MDE_MASTRA_STORAGE_URL` and trusted CA if needed. Do not attach owner credentials, add a new public endpoint, or change the OpenBot native storage. Check private health, exact deployed image and no change to normal Ask MDE. Real customer resume authorization must be verified before exposing any business workflow.
6. Preserve snapshots and backup, do not prune live/suspended runs. Define bounded retention and redaction with the workflow owner before production use; only necessary opaque IDs, state and operation keys in workflow inputs/checkpoints. No credentials or duplicate transcripts. No automatic cleanup is enabled. If deployment fails, disable storage and restore previous verified image; do not drop or roll back data blindly. For existing in-flight durable runs stop promotion and use a compatible restoration plan rather than discarding state.

## Existing new MDE Supabase — opt-in shared database profile

This follow-up reuses the new MDE Supabase project (`gczueoawsjyockieqqqg`), not the legacy project. It keeps exactly four workflow tables, preserves native OpenBot history/memory, and leaves all business tables and migrations unchanged. The explicit profile is `MDE_MASTRA_STORAGE_TARGET=supabase`; without it the original dedicated-database contract remains unchanged. Both profiles default to storage disabled. No new hosted database/service is required if isolation, TLS and restore are proven.

### Review and provision

1. Obtain independent review of the exact follow-up commit, the operational bootstrap SQL and the effective ACL checks. Check the actual Supabase project identity, backups, connection capacity and current hosted business migration ledger. The private vendor schema is owned by Mastra, not the Supabase declarative business ledger; do not introduce a second writer or edit applied business migrations. Never run this against legacy/native databases.
2. Review `agent-mastra/sql/mastra-private-bootstrap.sql` in the PR. It creates two restricted, initially NOLOGIN roles, the owner-controlled `mastra_private` schema, owner-specific defaults, and a fixed search path. It does not create the vendor tables, reset existing LOGIN state or passwords, grant privileges on business tables, or revoke platform defaults globally. Run the reviewed SQL once through the authorized migration operator against the exact new project, only after the reviewed provisioning plan is accepted. Keep `mastra_private` out of Settings > Data API > Exposed schemas. Do not expose the schema through REST, GraphQL, public RPCs or a client key.
3. Use the existing local 1Password process to generate and store independent credentials and enable the two restricted logins for the authorized operation. Never use postgres, service_role, the application database URL or a browser key as the Mastra runtime login. Use the direct writer host `db.gczueoawsjyockieqqqg.supabase.co` with database `postgres`, or the project-specific Supavisor session pooler username `mde_mastra_runtime.gczueoawsjyockieqqqg` (owner equivalent), port 5432. Transaction port 6543 and URL query overrides are rejected. Trust the actual certificate chain, and require PostgreSQL TLS; if session pooling does not preserve the required role settings or TLS evidence, stop and use direct connectivity. Do not relax verification.
4. In a trusted checkout of the reviewed code, from the repository root, set `MDE_MASTRA_STORAGE_TARGET=supabase` plus the **owner-only** connection reference and CA when needed. Run `(cd agent-mastra && bunx --bun bun@1.4.3 scripts/private-workflow-init.ts)`. The pinned WorkflowsPG adapter creates its four tables; the owner initializer enables and forces RLS, sets the server-only policies and verifies the exact table inventory. Repeat the initializer on disposable storage before hosted upgrades. No owner credential on Railway; keep it disabled or securely retained for reviewed upgrades. The runtime cannot do DDL.
5. Verify actual effective grants, including inherited PUBLIC grants, before connecting the application. On the currently observed project, PUBLIC grants USAGE on public and database TEMP/CONNECT, but no public-schema table/column/sequence/routine access. PostgreSQL cannot revoke those PUBLIC privileges for one role. The explicit shared profile tolerates public-schema name resolution and temporary tables only; it rejects access to unrelated schemas, tables (including column grants), sequences and executable routines, persistent schema creation, unsafe roles/memberships, unsafe search path, missing private RLS, extra runtime privileges and client API access. It does not globally revoke existing platform privileges. Re-run this verification when business grants or platform defaults change; startup validation is not continuous revocation or a substitute for migration review. If the platform cannot support the required isolation, use the original dedicated profile instead. On PostgreSQL 17+, the verifier also rejects an effective `MAINTAIN` (including `WITH GRANT OPTION`) grant on unrelated relations, workflow tables and API roles; the Docker smoke pins PostgreSQL 16, while the Supabase CLI smoke and hosted project use PostgreSQL 17.
6. After independent review and actual actor-aware integration, configure **only** the existing private Railway development Mastra service: target=supabase, the restricted runtime URL, CA as needed, and initially `MDE_MASTRA_STORAGE_ENABLED=false`. Do not create a public endpoint or put owner credentials in the runtime. Confirm exact deployed commit, private health, no regression to normal Ask MDE, and a scoped private-schema backup with a tested separate restore. Enable only for the authorized real recovery test when the caller reauthorizes the current actor, thread, resource and operation key; run real two-user denial/revocation and canonical receipt retry/concurrency tests. Never claim customer recovery from synthetic fixture checks. Preserve previous image and backups; disable storage/rollback compatible image on failures without dropping checkpoints. No production launch or legacy changes.

### Verification commands

From the repository root, run the existing local Docker test (now also exercises shared PUBLIC defaults), and the new isolated actual Supabase CLI probe:

```bash
bash scripts/mde-mastra-storage-smoke.sh
bash scripts/mde-mastra-storage-supabase-smoke.sh
```

The latter uses the pinned Supabase CLI 3.2.0, unique temporary ports/project, the active business migration ledger, actual non-superuser Supabase postgres role, fixture credentials and TLS. It checks the four-table inventory, forced RLS validation, repeat bootstrap and initialization, existing 12 business tables and existing identity/rental probes, and a real suspended workflow across process death. It never contacts a hosted database. Existing Docker CI runs the shared PostgreSQL fixture; the platform smoke is an explicit local verification command. Hosted credentials, actual Data API exposure settings, hosted backup and real customer recovery still need separate verification.

**References:** [Supabase roles](https://supabase.com/docs/guides/database/postgres/roles), [Data API security](https://supabase.com/docs/guides/api/securing-your-api), [database connections](https://supabase.com/docs/guides/database/connecting-to-postgres), [PostgreSQL storage](https://mastra.ai/integrations/databases/postgresql), [composite storage](https://mastra.ai/reference/storage/composite).

## Reproducible disposable tests

From the repo root, with Bun 1.4.3, Docker, openssl and cached/pinned PostgreSQL image:

```bash
bunx --bun bun@1.4.3 install --frozen-lockfile
(cd agent-mastra && bunx --bun bun@1.4.3 install --frozen-lockfile)
bunx --bun bun@1.4.3 test agent-mastra/src/mastra/index.test.ts agent-mastra/src/mastra/delegation.test.ts agent-mastra/src/mastra/private-workflow-storage.test.ts
bash scripts/mde-mastra-storage-smoke.sh
docker build -f agent-mastra/Dockerfile -t mde-mastra:san1807-qa .
bash scripts/mde-mastra-docker-smoke.sh mde-mastra:san1807-qa
bash scripts/mde-mastra-storage-smoke.sh mde-mastra:san1807-qa
bash supabase/probes/run_viewing_local.sh
```

The storage smoke creates a unique disposable PostgreSQL 16 container with a loopback-only host port and temporary verified TLS certificate, distinct synthetic roles, exact adapter table inventory, schema-dump equality after repeat initialization, DDL/unrelated-data denials, and real workflow suspend followed by SIGKILL. A fresh process reads the saved run ID and original operation key and resumes. A saved checkpoint is independently restored to a new empty database in the disposable cluster and resumed again. Wrong/missing/revoked fixture actor is rejected by the probe before calling Mastra. These fixture checks are not live native authorization or proof of two customer sessions. Optional image argument additionally checks the built harness with storage enabled on an internal Docker network. The script cleans only its own disposable containers/network/temp files. No hosted credentials or production databases.

The existing viewing SQL probe independently tests the canonical transaction and duplicate-retry behavior. It does not prove that a real OpenBot/Mastra business tool transports that same actor/key across a crash; that journey remains outstanding. The existing Mastra Docker CI job now runs the storage smoke using disposable PostgreSQL. Standalone Bun processes test missing schema USAGE, invalid TLS trust, idle connection recovery, and checkpoint restart/restore. The built image is separately tested for enabled-storage startup, health, native agent discovery, and service-token-only route denials. Hosted deployment and real native actor-aware recovery remain separate acceptance checks.

## Private customer authority at the native request boundary (SAN-1780)

Private authority is off unless `MDE_ASK_MDE_ENABLED=true`, **all** of these are set on the Ask MDE Mastra
service, and the private workflow storage above is enabled (it is the durable replay store). With none of
the authority settings present it stays off silently for public-only operation. If any authority setting
is present but the set is incomplete or malformed (including a rotation pair missing its key or deadline,
or with a deadline more than 10 minutes ahead), it is turned off with one fixed log line and leaves only
public rental search and details; a bad authority setting never stops startup. An expired rotation pair
is ignored and the current key remains active; remove the pair when the overlap ends. Storage itself is
separate: with `MDE_MASTRA_STORAGE_ENABLED=true`, unavailable or unsafe storage
still fails startup.

**Status:** this PR provides the boundary and `requireActorToken(context)`. No registered tool calls it yet:
the viewing tools (SAN-1782, PR #108) are switched off and will wire it after this PR is approved.

| Variable | What it is |
| --- | --- |
| `MDE_NATIVE_RUN_KEY` | The scoped 32-byte run key (base64) that verifies OpenBot's signed run assertion. Not OpenBot's root key. |
| `MDE_NATIVE_BOT_ID` | The server-selected Ask MDE bot id the assertion must name. |
| `MDE_ACTOR_RESOLVER_DATABASE_URL` | Session-pooler URL for `mde_actor_resolver_login` only (never the business or profile login). Uses `MDE_BUSINESS_CA_PEM`. |
| `MDE_ACTOR_TOKEN_KEY` | Signs the 55 s actor token; must equal `mde_private.actor_token_keys.primary`. |
| `MDE_NATIVE_RUN_KEY_PREVIOUS`, `MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL` | Optional rotation overlap (epoch ms, at most 10 minutes ahead). An expired pair is ignored; remove it when the overlap ends. |

How a request is trusted: the service token middleware runs first; then the signed assertion (bot, run,
thread, person, expiry) is verified and held in a private `WeakMap` keyed by Mastra's per-request
`RequestContext`, so a client-supplied `requestContext` body cannot forge it and the model never sees it.
The signed run is claimed once, in the middleware, before any tool runs (insert-only; a copied request is
denied on every replica and after restart), so a copied request is spent on first use even if it never
calls a private tool. If the store is down or slower than 3 s nothing is attached and the request carries
on as public discovery. A claim that passes the 3 s deadline is logged as `claim timeout (outcome
uncertain)`: the database transaction may still commit. The boundary does not retry that claim, grant
authority, or delete a receipt; the next attempt uses a fresh native signed run from OpenBot. If the
timed-out transaction later commits, its receipt blocks reuse of the same run. If that transaction
failed, the signed run was never spent and stays valid only until its own expiry. A claim that rejects
after the deadline logs `Private customer authority claim failed after the deadline`. The first private
tool call then resolves the profile with the restricted resolver and mints a token valid
for at most 55 s and never past the run's expiry. Connection reservation waits independently for at most
5 s. After the connection is reserved, the run's expiry is rechecked and the lookup transaction is
bounded by its remaining lifetime; a lookup that times out closes its reserved connection instead of
returning a busy connection to the pool.

Refusals write fixed-category log lines only (`assertion rejected`, `claim denied`,
`claim timeout (outcome uncertain)`, `claim unavailable`, `unknown customer`, `resolver unavailable`;
never a run id, subject, profile or token). A late claim failure logs the fixed line `Private customer
authority claim failed after the deadline`; it too contains no identifiers or raw error text. A verified
request refused at the claim stage (already spent, expired at the claim, or timed out) attempts one
best-effort insert-only
audit row (`mde-native-private-refusal-v1`, categories `claim_denied` and `claim_timeout`, hashes
only, one per run and category) in the same private storage. That audit runs off the request path with at most two writes at once and a bounded
process-wide queue shared across bots; a full queue or failed write logs one fixed line and changes
nothing. Rejected signed assertions
are logged; normal unsigned public requests are neither logged here nor stored. Safety comes from the
awaited insert-only claim and the verified token, never from this best-effort row.

Receipts and refusal rows are kept for 15 minutes (`prune-receipts.ts`): a claimed assertion cannot be
replayed after `exp` plus 30 s, and `exp` is at most 630 s after the claim. That leaves 240 s of margin, so
the rule assumes the claiming replica, the database and any replaying replica agree on the time within
240 s (NTP keeps them within milliseconds). Every 5 minutes the process deletes older rows of those two
workflows only, in batches of 500 (at most 20 batches or 30 s per pass, about 33 signed requests per
second sustained), as the restricted runtime role (it already has DELETE on the private schema); a
failure logs one fixed line and changes nothing. The 30 s pass budget is checked between statements, so
the last in-flight batch can finish after it, bounded by the pool's 15 s statement timeout. Passes never
overlap. Mastra's shutdown stops the timer before the workflow pool closes, starts no further batch and
waits at most 5 s for an in-flight pass; repeated close is idempotent. Pruning is scheduled only while
native authority and private workflow storage are enabled; if authority is disabled after receipts
exist, this process no longer prunes them. Before disabling it, either re-enable cleanup for a pass or
remove stale receipt and refusal rows under the restricted runtime role according to the 15-minute
retention rule. The same owner hook drains queued refusal audits briefly and closes the actor resolver
pool through the runtime that owns it. No new service and no migration. The refusal rows are a
short-lived breadcrumb, not a durable audit trail; ship the fixed-category log lines for that.

**Recovery and trust boundary:** Receipt rows are the durable replay ledger. If the workflow database is
restored from a backup that may omit receipts, or pointed at a target without them, do not re-enable
private authority until every assertion issued before the restore can no longer verify (the 10-minute
assertion lifetime, 30 s replay grace and 240 s replica clock margin; allow at least 15 minutes) or the
missing receipts are reconciled from a backup that includes them. Keep the authority settings absent or
off during that window; a restart of an intact store, or a restore that includes the receipts, preserves
the one-use check. The Mastra
runtime is the token-minting authority and holds both the actor-signing key and the business database
login; a compromise of that process can act for a known customer profile UUID even though normal paths
use the restricted resolver, short-lived tokens and read-only rental SQL. Keep the service process and
its secret store trusted and least-privileged.

Worst case a slow store adds to one Ask MDE request, public search included: 3 s for the claim. The
refusal audit row is background work and adds nothing to the response. Beyond the claim deadline the
request continues without private authority.

Resume and approve routes (`approve-tool-call`, `resume-stream`) are not bound here. If SAN-1782 opens
them to private tools, each needs its own boundary binding with a fresh signed assertion; a private tool
must call `requireActorToken` and must not trust `memory.resource`, which is not bound to the signed person.

Deployment precondition (read-only catalog query; no hosted writes): the resolver login's catalog
audit covers every non-system schema (tables, views, sequences, routines and schema CREATE).
Extension-owned objects are allowed only while their access comes from PUBLIC: any explicit grant to
`mde_actor_resolver` or `mde_actor_resolver_login` on an extension relation, column, sequence or routine
is refused. Non-extension routines are checked by effective schema `USAGE` and routine `EXECUTE` for both
resolver roles, so a PUBLIC grant is also refused. A read-only check of the approved hosted catalog found
only PUBLIC access on the extension-owned `pg_stat_statements` views and the one expected `EXECUTE` grant
on `resolve_profile_actor`; the disposable probe also proves explicit extension grants and a
non-extension PUBLIC-executable routine are refused. The audit is the `with resolver as (...) select ...`
query in `assertResolverLogin` in `agent-mastra/src/mastra/actor.ts`; run it with a session-pooler
connection as `mde_actor_resolver_login` (the URL carried by `MDE_ACTOR_RESOLVER_DATABASE_URL`) and not as
an administrator, because it requires `session_user = mde_actor_resolver_login` and
`current_user = session_user`. Obtain that login's password/URL from the deployment secret store
(1Password for this environment); the repository does not embed it. Check the hosted catalog before
provisioning the four variables; until it passes the audit refuses with `CONFIGURATION` and only public
search works.

Disposable proof: `bash supabase/probes/run_actor_resolver_local.sh` (resolver, token, 42501 denials, grant
drift) and `bash scripts/mde-mastra-storage-smoke.sh` (two-process replay race, receipt cleanup).

## References

- [Pinned upstream Core 1.89.0 and PostgreSQL domain source](https://github.com/mastra-ai/mastra/tree/%40mastra/core%401.89.0/stores/pg) — inspect adapter initialization and actual package peer constraints.
- [Mastra composite storage](https://mastra.ai/reference/storage/composite) — individual domains, no default fallback and separate initialization.
- [Suspend and resume](https://mastra.ai/docs/workflows/suspend-and-resume) — create a run by original run ID and resume its suspended step.
- [PostgreSQL adapter](https://mastra.ai/integrations/databases/postgresql) — verified pool, schema, disableInit.
- [MDE database architecture](data/database-architecture.md) — native history and business storage ownership.

### Upgrade compatibility

Before activating adapter 1.40.1 against older storage, run the existing owner initializer after a scoped recoverable backup. The runtime validates the required JSONB `step_graph` column and fails closed without DDL. The disposable CI smoke recreates the older column shape, compares persisted rows, repeats initialization and resumes the suspended workflow. This is a schema regression fixture, not a full historical adapter installation.
