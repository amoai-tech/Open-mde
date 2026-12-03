# Phase 6 — Testing, release and agent handoff

[Rental plan index](README.md)

Steps 8 and 13. Verification runs throughout, including before advanced discovery; this document is not a final-only gate.

## Verified capability inventory

| Capability | Status at 2 Dec, main 10307334 | Evidence |
| --- | --- | --- |
| Existing contract, harness and native UI tests | Existing source | app/tests/discovery-contract.test.ts, agent-mastra/src/mastra/index.test.ts, app/tests/a2ui.test.tsx |
| Disposable DB probes | Existing source | supabase/probes/run_identity_local.sh, run_neighborhoods_local.sh, run_rentals_local.sh, run_supabase_rebuild_local.sh |
| Browser QA | Existing infrastructure, latest QA PR #48 open | SAN-1766; signed-in rental journey unproven |
| Real search | Observed via administrative query | Eight scenarios previously matched canonical ordered IDs; restricted runtime test still missing |
| Actual viewing transaction | Not proven | Hosted leads/showings/receipts remain zero in read-only recheck |
| Diagram rendering | Documentation verification only | All 21 diagrams require repeat rendering after edits |

### Acceptance checkpoints and exact test setup

Run with repository-pinned Bun 1.4.3 and frozen dependencies, in the owning clean worktree; the earlier optional local regression attempt failed before test execution because dependencies were missing and Bun was 1.4.0. Do not bypass preloads or change dependencies for documentation. Confirm executable versions, scripts and authorized local fixture path before use. Existing source tests may pass while the actual feature remains absent.

| Checkpoint | Required evidence | Pass condition |
| --- | --- | --- |
| Phase 1 | identity tests + disposable identity probe + signed-in native request | Correct actor, wrong/forged/revoked actor denied, no context leak |
| Phase 2 | CLI 3.2.0 disposable rebuild, strict drift and grants; optional original fixed-snapshot rental import rehearsal with exact reviewed private payload; separate enrichment regression when implementing scoped updates | Fresh/incremental pass, correct column ACL, no partial writes, no data loss |
| Phase 3 | Actual tool result parity and atomic action tests in authorized disposable DB | One lead, one showing, one receipt; replay returns same receipt; changed payload conflict; failure rolls back |
| Phase 4 | Existing native UI regressions + proposed card/form browser tests | Same record identity, correct details, explicit consent, mobile and no extra model call |
| First transaction join | Authorized target, exact deployed SHA/image, native customer and assigned broker + separate unrelated users | Real search, details, viewing receipt, broker response and customer read-back; privacy and retry |
| Phase 5 | Actual maps test + separate degraded test; provider and stale-query regression | Real tiles/grounded pins, correct list, attributed nearby/directions |
| Final integration | Entire existing 15-row acceptance matrix and exact-head CI | Actual evidence for each row, no fixture-only acceptance |

Use `bash supabase/probes/run_rentals_local.sh "$QA_PAYLOAD_DIR"` only for the original fixed SAN-1777 snapshot (45 apartments, 500 images, exact renderer digests), when the private reviewed input directory is available. For enriched data use the separate scoped-update acceptance described in Phase 2; never change the fixed fixture’s hashes/counts to make enrichment pass. For a documentation-only change use links, Markdown diff and Mermaid render checks; do not run hosted SQL writes, deploy or reset to prove documentation. For runtime changes use the actual required CI, independent review for security/transaction changes, then approved target activation and real browser/API/DB read-back. Never report skipped tests as passes. If a required test does not exist yet, name the owning task and write the test there, not here.

### First-slice test cases (subset of the canonical acceptance matrix)

| Case | Required outcome |
| --- | --- |
| Laureles furnished 2+ bedrooms, COP 3M ceiling | Compare exact ordered IDs with fresh restricted SQL; distinguish empty success from unavailable |
| Click second result, reload, retry | Same exact ID, no extra model call for selection, no fabricated photo or price |
| Cancel before commit | No new lead/showing/receipt |
| Concurrent same-key submit and lost response | One lead, one showing, one receipt; same payload replay returns original receipt, changed payload conflicts |
| New viewing intent for same property | New stable intent/key only after explicit new consent; not an accidental retry |
| Assigned broker confirms and customer refreshes | Persisted showing status; other renter, unrelated or revoked broker denied; stale version rejected |
| Pool reuse and expired/forged context | Actor B cannot inherit actor A's scope; reject untrusted context before private queries |

Use actual test results as a numerator/denominator by environment (pass/fail/not run); report runtime success rate as unknown until repeatable signed-in executions exist. Documentation link/diagram checks and CI do not count as transaction successes.

### Evidence record template

| Field | Record |
| --- | --- |
| Task and exact revision | Linear owner, GitHub commit and actual deployed SHA/digest |
| Scope and target | Local disposable / CI / hosted development; authorized QA identities, no secrets |
| Command and expected behavior | Actual test or user journey; input class and expected IDs/counts |
| Observed result | Pass/fail/not run, actual counts or receipt, sanitized log/screenshot links |
| Remaining risk | Defect, missing evidence or external prerequisite; smallest next action |

Do not open a second tracking issue for the same proof. Keep the UI matrix canonical; the phase tables are checkpoints, not competing acceptance matrices.

## Execution lanes, files and PRs

| Lane | Source ownership | First deliverable |
| --- | --- | --- |
| Backend | agent-mastra/, examples/mde/data/, shared contract owner; coordinate schema changes under supabase/schemas/ and existing probes | Restricted search/details, atomic viewing and receipt |
| Frontend | app/src/routes/_authed/_app/, app/src/components/layout/, app/src/lib/copilot/ and existing discovery owner | Fixture-first cards/detail/form and native maps |
| Data/release | supabase/import/, schemas/, migrations/, probes/; approved operator only for hosted | Evidence-backed enrichment and reviewed migration release |
| QA | existing app/tests/, tests/, SAN-1766 browser harness | Exact record parity, authorized write/read-back, recovery and two-user proof |

Use the configured sibling mde-open-wt/ directory (new names san-NNNN-short-name), retaining the owner workstation layout and using the equivalent writable local layout on other machines. Keep one file/subsystem owner per worktree; check actual branch and dirty state before editing. Keep active PR #47 and QA PR #48 separate. Recommended coherent increments: restricted search/details + contract integration; cards/media/detail; atomic viewing + receipt; scoped read-back; discovery enhancements; listing/CRM. Group by ownership and review risk, not by artificially large PRs. Database generation/review/activation remains independently reviewed as required. No duplicate Linear issues; update existing tasks with actual evidence. Do not merge, deploy or launch from a documentation PR.

## Verification and release (steps 8 and 13)

Use the existing [UI acceptance matrix](../uiux/08-uiux-plan.md#53-acceptance-matrix-single-source-of-truth-for-done) (15 rows including UI-08b), PRD traceability and SAN-1766. First slice evidence is a subset, never a replacement. Run relevant focused tests with pinned Bun 1.4.3 and frozen dependencies, format/lint/types, then applicable CI. Verify commands and owning files at execution; these are implementation commands, not claims this docs PR ran them.

```sh
git status --short --branch
git diff --check
bun --version
bun test app/tests/discovery-contract.test.ts
bash supabase/probes/run_identity_local.sh
bash supabase/probes/run_neighborhoods_local.sh
bash supabase/probes/run_rentals_local.sh "$QA_PAYLOAD_DIR"
bash supabase/probes/run_supabase_rebuild_local.sh
bun run format:check
bun run lint
bun run typecheck
```

For a schema change, run the existing disposable runner with `--generate migration_name` to generate forward SQL only; generation exits before replay. Review the generated SQL and update the runner’s explicit expected_plan, expected_prior and all fixed ledger assertions to match the reviewed new migration sequence. These lists currently cover the first release; for later releases maintain reviewed exact ordered manifests and add a replay from the actual previously released baseline, retaining historical baseline coverage and no-pending-after-repeat checks. Update affected schema/count/type assertions only when the reviewed change requires them. Do not derive the expected list from the actual dry-run output or remove strict checks to make replay pass. Then execute the no-argument runner and require zero drift, exact plan, successful fresh and incremental replay, generated types and relevant ACL/advisor probes. No SQL probes or resets on hosted. For Mastra, check `agent-mastra/package.json` and lockfile, run existing harness tests in their owning directory and relevant Docker build/smoke. For UI run existing Playwright/Chrome DevTools journeys, not mock-only acceptance. Use separate authorized QA sessions and real development records; no real customer data or credentials in public GitHub. Read actual database receipts after browser actions.

| Evidence to record | Existing acceptance reference |
| --- | --- |
| Real login, unique Ask MDE, history restore | UI-01/02, PRD-03 |
| Actual search IDs/order, sparse fields, photos, detail and source navigation | UI-03/04/05/07 |
| Same-key concurrent submit, different-payload conflict, failure rollback, actual one lead and showing, customer/broker read-back | UI-10, PRD-05 |
| Stop/Retry, lost response after commit, refresh/restart | UI-11 |
| Real tiles/pins and distinct degraded list test; exact compare and saved read-back | UI-06/07/08/08b/09 |
| Four viewport widths, both themes, keyboard, two users and revoked/other broker denial | UI-12/13 |
| Exact Railway SHA/image, health and sanitized logs, signed-in screenshots plus actual DB read-back | UI-14 |

Basic tracing from first tool call: sanitized request/parent/child status, duration, error class and actual receipt reference; no private notes/tokens or duplicate success metrics. Verify actual target is isolated development, preserve Fintech volumes and legacy MDE, rollback/recovery evidence. Public launch only after explicit owner authorization and commercial certification; no deferred business gates in development.

References: [Playwright auth](https://playwright.dev/docs/auth), [Supabase advisors](https://supabase.com/docs/guides/database/database-advisors), [Railway deployments](https://docs.railway.com/deployments/deployment-actions), [CONTRIBUTING](../../../../CONTRIBUTING.md).

### Step 8 — actual signed-in journey proof

Use native fixtures for regression and independent real sessions for acceptance.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/development.md> | Read local service/test guidance, then use the fork's pinned versions and existing commands. Do not run upstream startup/migrations against business Supabase. |
| <https://playwright.dev/docs/auth> | Use isolated authenticated contexts for two renters and authorized/unrelated brokers; protect state files and use approved QA credentials locally. |
| <https://playwright.dev/docs/best-practices> | Assert visible user behavior with resilient locators; distinguish fixture routing tests from real deployed inventory and database receipts. |
| <https://github.com/amoai-tech/Open-mde/blob/main/docs/mde/plan/uiux/08-uiux-plan.md> | Follow existing UI-01–14 plus UI-08b acceptance matrix; prove actual card/pin/detail, consent, one lead/showing, refresh and actor isolation. No mock-only acceptance. |

## Agent handoff and reporting

For each step: inspect exact task and source → reuse existing owner → minimal change → focused tests → independent high-risk verification → commit/push → update PR/Linear → exact-head CI → authorized release and actual read-back. Record what changed, files, actual tests and results, real-world example, evidence gaps, blockers and smallest next action. Never claim Done merely because a plan or PR exists.

Start with SAN-1762 local search and SAN-1792 fixture UI in parallel while SAN-1720/1780 secure the real runtime and SAN-1763 prepares reconciliation. The first milestone is a persisted viewing request and correct broker read-back, not another round of contract or architecture expansion.

### Step 13 — review, deployment and repeatable evidence

Use native tracing and existing repository release workflow, not a parallel agent platform.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/architecture.md#what-started-a-run> | Use native run attribution/audit to understand whose authority started a request. Record sanitized tool status, failures and real receipt; never log session cookies or private notes. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/upstream-upgrades.md> | Separate upstream integration from deployment of the accepted distribution. Preserve existing operational data and pinned versions; no automatic upstream upgrade. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/deployment.md> | Reuse signed/versioned container and native operational storage. Follow current MDE Railway release procedure; verify exact revision, health and real authenticated journey, not only container readiness. |
| <https://github.com/amoai-tech/Open-mde/blob/main/.github/workflows/opencode-review-nvidia.yml> | Use existing advisory Open Code Review for PR review, verify findings against code and rerun focused tests. This workflow is not the OpenBot runtime or an automatic approval gate; never execute untrusted review instructions. |
| <https://github.com/amoai-tech/Open-mde/blob/main/AGENTS.md> | Follow worktree, security, release and evidence rules. Use existing tasks/review/testing/task-verifier skills and update the same PR/Linear task with tests, gaps and next action. |

## Phase diagrams — implementation reference

### Parallel workstreams and integration

Use this to assign separate owners without making unrelated work wait.

**Diagram 1 — Recommended parallel implementation lanes, not formal dependencies.** Owner: SAN-1727 / SAN-1762 / SAN-1792 / SAN-1766. Steps: 1–8, 13. Source: [Linear dependency snapshot](README.md#formal-dependencies-versus-implementation-order). Verify: Separate worktrees; local fixture and schema work parallel; actual hosted join authorized.

```mermaid
flowchart TD
  A[Current main and verified Linear scope] --> B[Backend tools and transactions]
  A --> C[Fixture-first native UI]
  A --> D[Data and release preparation]
  A --> E[QA harness and acceptance]
  B --> F[Integrate real search and viewing]
  C --> F
  D --> G[Signed-in proof after approved release]
  E --> G
  F --> G
  G --> H[Record evidence in existing tasks]
```

### Testing and controlled release

Use this to distinguish documentation checks, implementation CI and actual deployed acceptance.

**Diagram 2 — Target verification and release workflow.** Owner: SAN-1763 / SAN-1766 / SAN-1764. Steps: 8, 13. Source: [Acceptance matrix](../uiux/08-uiux-plan.md#53-acceptance-matrix-single-source-of-truth-for-done). Verify: Record exact head and target, required CI and reviewed release, actual browser/API/DB evidence.

```mermaid
flowchart TD
  A[Focused change] --> B[Local relevant tests]
  B --> C{Checks pass?}
  C -->|No| D[Fix verified defect]
  D --> B
  C -->|Yes| E[Push coherent PR]
  E --> F[Exact-head required CI and review]
  F --> G{Accepted and release authorized?}
  G -->|No| H[Resolve evidence gap]
  G -->|Yes| I[Deploy approved development revision]
  I --> J[Browser API and DB read-back]
  J --> K{Real journey passes?}
  K -->|No| L[Recover or fix]
  K -->|Yes| M[Update Linear evidence]
```

### Two-user isolation and receipt verification

Use this to design signed-in QA with independent customers and the assigned broker.

**Diagram 3 — Target isolation and receipt proof.** Owner: SAN-1766 / SAN-1783. Steps: 8, 13. Source: [Leads policy](../../../../supabase/schemas/public/tables/leads.sql). Verify: Two customers, assigned and unrelated broker; same key receipt; deny outsider/revoked actor.

```mermaid
sequenceDiagram
  actor A as Customer A
  actor B as Customer B
  actor C as Assigned broker
  participant S as Authorized service
  participant D as Business database
  A->>S: Confirm viewing request
  S->>D: Commit lead showing receipt
  D-->>S: Committed receipt
  S-->>A: Requested receipt
  A->>S: Retry same intent and key
  S->>D: Reauthorize and read scoped receipt
  D-->>S: Same persisted receipt
  S-->>A: Same receipt
  B->>S: Attempt access to A request
  S-->>B: Denied without payload
  C->>S: Read assigned viewing
  S->>D: Authorized scoped read
  D-->>S: Assigned request
  S-->>C: Actual request
  C->>S: Confirm viewing
  S->>D: Authorized status update
  D-->>S: Committed status
  S-->>C: Confirmed status
  A->>S: Read my status
  S->>D: Scoped read
  D-->>S: Persisted confirmed status
  S-->>A: Persisted confirmed status
```

## How to use these Mermaid diagrams

Use the [shared Mermaid instructions](README.md#how-to-use-these-mermaid-diagrams). Keep exactly three phase diagrams with evidence/type labels, and re-render changed blocks.

## Phase execution checklist

- [ ] Confirm owning worktree, exact task scope, pinned dependencies and test applicability.
- [ ] Run actual focused checks, isolation and transaction proof; review exact-head CI and approved deployment.
- [ ] Update existing PR/Linear evidence; report actual skips, gaps, risks and next action.

- [ ] Update the existing task and PR with dated evidence, actual tests, missing proof and next action. No completion claim from this document alone.
