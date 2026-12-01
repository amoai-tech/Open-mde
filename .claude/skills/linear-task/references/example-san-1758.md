# Example: SAN-1758 — Prove native OpenBot PostgreSQL on a fresh Supabase project

Illustrative consolidated description based on the actual issue's current scope and lack of blocking edges. All execution and acceptance results are pending. This example does not change Linear, create a Supabase project, authorize spend or assert compatibility. Re-fetch the live issue and pinned release before using it.

## Objective

Determine whether the pinned native OpenBot migration runner and persistent PostgreSQL listeners work safely on a disposable fresh Supabase database. Choose a separate native PostgreSQL fallback if compatibility or isolation cannot be proven.

## Real-world scenario

An operator boots the MDE tenant, streams a synthetic chat, restarts two replicas, and restores the native database without losing its operational records or touching MDE business embeddings.

## Current state and scope

[SAN-1758](https://linear.app/amo100/issue/SAN-1758) is Todo and had no blocking prerequisites at the 2026-11-29 review. SAN-1759 can run independently. Native startup, extension ownership, listener sessions, grants, restore and isolation are in scope. Business data import, production cutover and live legacy writes are out of scope. [PR #3](https://github.com/amoai-tech/Open-mde/pull/3) is historical implementation reference, not a merge prerequisite. Current OpenBot deployment docs describe a vector extension lifecycle; inspect the pinned release, because schema separation alone cannot isolate a database-wide extension.

## Implementation plan

### Step 1 — Inspect pinned contracts

**1.1** Read actual AGENTS.md, release image tag/digest, native migration behavior and existing isolated boot harness. Locate the exact files before editing.

**1.2** Verify required roles, schema qualification, vector extension create/drop lifecycle, TLS and direct/session connectivity. Use Context7 and Supabase docs MCP for pinned database contracts; Firecrawl official release notes as needed. Read-only inspection only; no customer data in research.

**References:** [OpenBot API and migrations](https://github.com/amoai-tech/Open-mde/blob/main/docs/api-and-migrations.md) for compatibility; [architecture](https://github.com/amoai-tech/Open-mde/blob/main/docs/architecture.md) for listeners; [deployment](https://github.com/amoai-tech/Open-mde/blob/main/docs/deployment.md) for extension ownership; [Supabase connections](https://supabase.com/docs/guides/database/connecting-to-postgres) for pool modes; [Supabase skill](../../supabase/SKILL.md) for catalog/role inspection.

**Expected output:** Versioned compatibility matrix and identified experiment boundaries. Reuse existing isolated boot harness instead of creating another deployment engine; record extension safety tradeoff and fallback.

### Step 2 — Prepare and test the disposable environment

**2.1** Confirm explicitly authorized target/cost and use the existing 1Password skill for scoped development credentials (MCP metadata/mount or verified op run reference flow, no secret output); create isolated development roles and storage using the verified native configuration. Keep legacy MDE and Fintech intact. Never run native migrations against a database with real business embeddings.

**2.2** Run pinned native boot/reseed, concurrent startup and upgrade against the disposable target; test direct/session LISTEN/NOTIFY, reconnect, TLS and API exposure. Use only synthetic business-vector canaries in a safe disposable experiment to assess shared-database risk.

**References:** [Configuration](https://github.com/amoai-tech/Open-mde/blob/main/docs/configuration.md) for actual env names; [development](https://github.com/amoai-tech/Open-mde/blob/main/docs/development.md) for startup/test commands; [database tests](https://supabase.com/docs/guides/database/testing) for positive/negative SQL assertions. Read [1Password skill](../../1password/SKILL.md) for credential setup. Use local Docker, target-scoped Supabase MCP and read-only catalog checks; verify installed CLI flags with help.

**Expected output:** Actual migration, listener and isolation test results.

### Step 3 — Select architecture

**3.1** Choose private hosted native PostgreSQL only if migrations, roles, notifications and extension isolation pass. Otherwise select separate native PostgreSQL and retain one new Supabase business project; do not fork upstream migrations to force co-location.

**3.2** Record the decision, rejected alternative and exact supported deployment contract for SAN-1760 and SAN-1740. No business approval gate; no real data import here.

```mermaid
flowchart TD
 A["1.1 Inspect pinned release"] --> B["1.2 Verify database requirements"]
 B --> C["2.1 Prepare isolated target"]
 C --> D["2.2 Test boot, migration and listeners"]
 D --> E{"Compatibility and isolation proven?"}
 E -->|Yes| F["3.1 Select supported hosted native storage"]
 E -->|No| G["3.1 Select separate native PostgreSQL"]
 F --> H["3.2 Record decision"]
 G --> H
 H --> I["4.1 Prove restart and restore"]
```

**References:** [OpenBot architecture](https://github.com/amoai-tech/Open-mde/blob/main/docs/architecture.md), [deployment](https://github.com/amoai-tech/Open-mde/blob/main/docs/deployment.md), and actual results from 2.2. Record supported release, connection and role contract.

**Expected output:** Evidence-based native database decision.

### Step 4 — Verify restart, restore and denial

**4.1** On the selected disposable architecture, verify restart/reseed without duplicates, reconnect/re-read behavior, separate restore and unauthorized access denied. Exercise an authorized synthetic native chat and operational read-back when supported; customer Auth is SAN-1760/1719 scope. Verify no interference with synthetic business vector data when testing co-location.

**4.2** Run relevant pinned repository regression/CI checks; independently inspect positive and negative results, actual restore and recovery. If failed, fix at owner or reconsider 3.1; record skipped checks.

**References:** [Development guide](https://github.com/amoai-tech/Open-mde/blob/main/docs/development.md), [task verifier skill](../../task-verifier/SKILL.md), [database tests](https://supabase.com/docs/guides/database/testing). Use authorized Docker/terminal, GitHub CI and target-scoped Supabase MCP.

**Expected output:** Actual compatibility, isolation and recovery evidence.

### Step 5 — Record evidence and hand off

**5.1** Link the verified branch/PR, commands, version, logs and decision; distinguish local proof from hosted proof.

**5.2** Update the existing issue's acceptance matrix and next action; communicate the chosen boundary to SAN-1760 and SAN-1740. Keep status honest; no production change.

**References:** [SAN-1758](https://linear.app/amo100/issue/SAN-1758), [SAN-1760](https://linear.app/amo100/issue/SAN-1760), [SAN-1740](https://linear.app/amo100/issue/SAN-1740), [releasing](https://github.com/amoai-tech/Open-mde/blob/main/docs/releasing.md).

**Expected output:** Verified decision and reproducible handoff.

## Acceptance criteria

These are planned test identifiers, not claims that test files already exist. Map them to actual files/commands during implementation.

| Requirement | Step | Expected outcome | Named test or evidence | Actual result |
| --- | --- | --- | --- | --- |
| REQ-01 | 2.2 | Pinned native bootstrap, upgrade and reseed without duplicates | native-bootstrap-upgrade | Pending |
| REQ-02 | 2.2 | Persistent listener works across reconnect or fallback selected | native-listener-reconnect | Pending |
| SEC-01 | 2.2, 4.1 | No private API exposure or business extension interference | native-boundary-denial | Pending |
| REC-01 | 4.1 | Restart and separate restore preserve operational records | native-restore | Pending |
| REQ-03 | 3.1, 5.2 | Supported boundary and rationale communicated | compatibility-decision | Pending |

## Delivery status and evidence

Implementation, PR/CI, merge and disposable runtime verification: Pending. Production deployment: Not applicable. Blocker/unknown: hosted native migration and extension safety unproven. Next action: verify pinned native contracts and authorized disposable target. No customer data or live database writes performed.
