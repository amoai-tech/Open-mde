# Phase 6 — Testing, release and agent handoff

[Rental plan index](README.md)

Steps 8 and 13. Verification runs throughout, including before advanced discovery; this document is not a final-only gate.

## 7. Execution lanes, files and PRs

| Lane | Source ownership | First deliverable |
| --- | --- | --- |
| Backend | agent-mastra/, examples/mde/data/, shared contract owner; coordinate schema changes under supabase/schemas/ and existing probes | Restricted search/details, atomic viewing and receipt |
| Frontend | app/src/routes/_authed/_app/, app/src/components/layout/, app/src/lib/copilot/ and existing discovery owner | Fixture-first cards/detail/form and native maps |
| Data/release | supabase/import/, schemas/, migrations/, probes/; approved operator only for hosted | Evidence-backed enrichment and reviewed migration release |
| QA | existing app/tests/, tests/, SAN-1766 browser harness | Exact record parity, authorized write/read-back, recovery and two-user proof |

Use separate worktrees under /home/sk/mde-open-wt/ with one file/subsystem owner; check actual branch and dirty state before editing. Keep active PR #47 and QA PR #48 separate. Recommended coherent increments: restricted search/details + contract integration; cards/media/detail; atomic viewing + receipt; scoped read-back; discovery enhancements; listing/CRM. Group by ownership and review risk, not by artificially large PRs. Database generation/review/activation remains independently reviewed as required. No duplicate Linear issues; update existing tasks with actual evidence. Do not merge, deploy or launch from a documentation PR.

## 8. Verification and release (steps 8 and 13)

Use the existing [UI acceptance matrix](../uiux/08-uiux-plan.md#53-acceptance-matrix-single-source-of-truth-for-done) (15 rows including UI-08b), PRD traceability and SAN-1766. First slice evidence is a subset, never a replacement. Run relevant focused tests with pinned Bun 1.4.3 and frozen dependencies, format/lint/types, then applicable CI. Verify commands and owning files at execution; these are implementation commands, not claims this docs PR ran them.

```sh
git status --short --branch
git diff --check
bun --version
bun test app/tests/discovery-contract.test.ts
bash supabase/probes/run_identity_local.sh
bash supabase/probes/run_neighborhoods_local.sh
bash supabase/probes/run_rentals_local.sh
bash supabase/probes/run_supabase_rebuild_local.sh
bun run format:check
bun run lint
bun run typecheck
```

For a schema change, use the existing disposable runner's `--generate <name>` option before replay; no SQL probes or resets on hosted. For Mastra, check `agent-mastra/package.json` and lockfile, run existing harness tests in their owning directory and relevant Docker build/smoke. For UI run existing Playwright/Chrome DevTools journeys, not mock-only acceptance. Use separate authorized QA sessions and real development records; no real customer data or credentials in public GitHub. Read actual database receipts after browser actions.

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

## 9. Agent handoff and reporting

For each step: inspect exact task and source → reuse existing owner → minimal change → focused tests → independent high-risk verification → commit/push → update PR/Linear → exact-head CI → authorized release and actual read-back. Record what changed, files, actual tests and results, real-world example, evidence gaps, blockers and smallest next action. Never claim Done merely because a plan or PR exists.

Start with SAN-1762 local search and SAN-1792 fixture UI in parallel while SAN-1720/1780 secure the real runtime and SAN-1763 prepares reconciliation. The first milestone is a persisted viewing request and correct broker read-back, not another round of contract or architecture expansion.
