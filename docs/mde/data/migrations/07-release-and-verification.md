# Migration repair workflow, CI and acceptance

[Migration repair index](README.md) · [Data index](../README.md) · [SAN-1763](https://linear.app/amo100/issue/SAN-1763)

**Evidence:** December 7, 2026 (Colombia). Source main `f690426c9`; PostgreSQL 17.12; Supabase CLI 3.2.0. December 9 release update: SAN-1763 is Done; this guide records the completed repair and remaining application work. No hosted changes are authorized by this document.

## 1 — Completed release, one canonical runbook

[SAN-1763](https://linear.app/amo100/issue/SAN-1763) owns the database release. The executable authority remains [database workflow](../../../../supabase/README.md) and [activation runbook](../../../../supabase/activation.md). The latter describes the historical 14-to-15 and 15-to-17 release stages, not instructions to apply already-recorded migrations again.

**1.1** At the December 7 audit, main had 9 files and hosted had 14 receipts. [PR #85](https://github.com/amoai-tech/Open-mde/pull/85) recovered the exact five historical files from [recovery commit 1684e005e](https://github.com/amoai-tech/Open-mde/tree/1684e005efa11591498073e139948f6e851c24a5/supabase/migrations) and merged correction A. [PR #86](https://github.com/amoai-tech/Open-mde/pull/86) merged correction B. Main contains 17 migration files; [PR #86 release evidence](https://github.com/amoai-tech/Open-mde/pull/86#issuecomment-7565637387) records 17/17 hosted receipts, zero pending, unchanged checked records and readiness 200. Do not recover, regenerate, reset, repair or replay valid applied migrations.

**1.2** For any subsequent release, inspect the actual target/ledger and follow the canonical runbook. Unexpected versions, statement drift or role state require investigation, not blind repair. Use the existing protected operator and preserved backup/restore evidence. No hosted SQL is authorized by this document.

## 2 — Verify the three committed corrections

**2.1** The three canonical forward files are:
- `20261208051203_restrict_profile_runtime_resolver.sql` — M15 / A.
- `20261208073613_actor_resolver_owner_role.sql` — M16 / B prerequisite.
- `20261208073713_isolate_actor_resolver_owner.sql` — M17 / B owner/policy isolation.

Compare committed declarations, recorded receipt versions, actual role permissions and the release evidence. The existing `supabase/probes/run_supabase_rebuild_local.sh` already checks the 17-version ledger, predecessor upgrades, strict drift and generated types. Do not run migration generation to reproduce these files.

**2.2** Existing local-only probes remain available for targeted regression:
```sh
bash supabase/probes/run_identity_local.sh
bash supabase/probes/run_neighborhoods_local.sh
bash supabase/probes/run_viewing_local.sh
bash supabase/probes/run_supabase_rebuild_local.sh
```
Use the pinned CLI and isolated targets; never point these scripts at hosted. PR #85/#86 recorded managed rebuild/upgrade and ACL evidence. Re-run only the relevant checks for new work; preserve required CI.

**2.3** [A/B/C corrective sequence](05-profile-resolver-repair.md#correct-one-behavior-at-a-time): A and B are released. C requires a separately verified unsafe role, excess grant or fail-closed replay defect; do not invent a new migration to complete the historical plan. The remaining leaked-password protection warning relates to Supabase Auth, not the native OpenBot login. December 9 read-back confirms the organization is on Free; [Supabase password security](https://supabase.com/docs/guides/auth/password-security) requires Pro or above for this feature. Review separately; no paid upgrade or hosted Auth setting change in this docs PR.

## 3 — Integrate existing GitHub Actions, not another deployment pipeline

Actual existing job: `.github/workflows/ci.yml` → `mde-identity-postgres` (name MDE identity PostgreSQL) runs identity, viewing, import safety, neighborhoods and declarative rebuild/types/advisors with pinned CLI 3.2.0. Aggregate `verify` requires its result when relevant. `scripts/ci-changes.ts` watches `supabase/**`, `examples/mde/data/**`, profile tests and relevant manifests; `scripts/ci-changes.test.ts` tests routing. Reuse this job; database corrections must trigger it. Docs-only PR does not need full DB CI, and a correctly skipped job is not migration proof.

- Extend existing SQL probes and runner rather than create redundant workflows. Preserve the existing exact historical ledger and previous-version upgrade proofs; update them only for a reviewed ledger change; if introducing new adapter/test paths, update change classification and regression tests as necessary so relevant SQL and native Mastra Docker checks run.
- Keep protected aggregate verification and existing stop-on-failure. No auto-push to hosted on every PR, no credentials in public jobs, no disabling checks to make CI green.
- Native Mastra runtime uses existing `.github/workflows/ci.yml` job `mde-mastra-docker` and `scripts/mde-mastra-docker-smoke.sh` / storage smoke; tenant image workflow `.github/workflows/mde-tenant.yml` remains native build owner. Confirmed gap: current `scripts/ci-changes.ts:264–293` includes agent-mastra/** and examples/mde/data/** but neither rule explicitly matches proposed examples/mde/rentals/** or tests/mde-rentals-*.test.ts. In SAN-1817 add these paths to applicable existing Docker/database jobs and unit-test the classifier. Do not change workflow YAML in this documentation PR.
- Release after independent review through existing activation runbook, one protected operator, verified backup/restore capability and exact target; compare the actual live ledger to the specific approved predecessor, confirm dry run proposes only reviewed new forward migration(s). Use read-only SQL inspection and approved secure credential handling. Apply and read back one correction at a time; abort on unexpected plan or data/ACL mismatch. Do not apply seed fixtures. No paid infrastructure without authorization.
- After release verify actual Railway /ready and role-scoped DB connectivity, then profile route and real native browser proof. If failure, use reviewed forward reversal/rollback appropriate to the observed state, not deletion of history or restore over live as a test.

```mermaid
flowchart TD
    A["Immutable applied history and desired declarations"] --> B["Generate one reviewed forward migration"]
    B --> C["Disposable PostgreSQL role regression"]
    C --> D["Managed Supabase shadow and strict drift"]
    D --> E["Existing mde-identity-postgres CI"]
    E --> F{"Independent verification passed?"}
    F -->|No| X["Correct source and retest"]
    X --> B
    F -->|Yes| G["One protected development release"]
    G --> H["Ledger and grants read-back"]
    H --> I["Railway private readiness"]
    I --> J["Profile route and native Ask MDE journey"]
```

## 4 — Release evidence and remaining acceptance

| Requirement | Expected evidence | Status after December 9 release |
| --- | --- | --- |
| REL-01 historical identity | Nine main + five verified hosted files; preserve exact SQL, no replay on hosted | 20/20 recorded SQL statements compared in the earlier audit; five migration files recovered in #85; final release reported 17/17 receipts |
| REL-02 profile readiness | Same actual readiness function fails with extra grant, passes without it; real private /ready 200 after release | Private readiness 200 reported after #85/#86 |
| REL-03 separation | Provisioner cannot resolve arbitrary subject; resolver cannot provision/read table; owner cannot write other actor; public denied | Hosted isolation and permissions reported passed; C conditional on new verified defect |
| REL-04 rebuild | Exact upgrade from 14, clean replay, strict no drift, types match, advisors inspected | Managed rebuild/upgrade, strict drift and types recorded in #85/#86 |
| REL-05 immutable data | Preserve profiles, listings, media refs, leads/showings/receipts; no duplicate or unauthorized records | Before/after checked counts preserved in #86 release evidence |
| REL-06 customer journey | Two genuine sessions, search, detail, explicit consent, one transaction, history isolation, refresh/retry | Pending SAN-1816/1817/1766 |

## 5 — Production-ready checklist and decision points

Use this checklist for implementation and hosted acceptance, not as new commercial eligibility gates. Documentation approval does not certify production. Public launch still requires explicit owner authorization.

- [x] SAN-1763: five historical files recovered; M15–M17 committed in #85/#86 and independently verified by migration version/name (17/17; zero missing/pending).
- [x] SAN-1763: recorded release evidence reports permission isolation, private readiness 200 and preserved checked data. This documentation PR did not independently repeat those hosted runtime tests.
- [x] SAN-1763: managed rebuild, types, drift, backup/restore and CI release evidence recorded in #85/#86.
- [ ] Conditional C only if a new unsafe role, ACL or fail-closed replay defect is verified. Leaked-password protection review remains separate.
- [ ] SAN-1816: verify private mde-profile uses the existing restricted session-pooler URL, trusted CA, verify-full, bounded pool (four connections), exact issuer and organization, one replica until shared limiter. Verify /ready 200; anonymous valid POST 401, real authorized POST 200, wrong origin denied, unrelated routes unchanged. After the route works, build VITE_MDE_PROFILE_SYNC=1 only for isolated QA. Enable it for shared users only after both genuine QA accounts pass the isolated end-to-end proof in [06 §2.3](06-railway-and-agent-connections.md#2--san-1816-customer-identity-through-mde-profile).
- [ ] SAN-1817: provision the missing dedicated resolver credential and mandatory URL/CA per [06 §3](06-railway-and-agent-connections.md#3--san-1817-mastra-business-connection), then verify separate business and resolver logins, TLS, exact permitted RPCs and native managed-agent token; confirm actual bundled AG-UI version and signed actor transport (SAN-1780), no duplicate receiver. Register only typed business tools; exact SQL listing IDs and prices match normal Ask MDE results; no model-controlled actor/token.
- [ ] SAN-1766: independent real customer A/B evidence, no cross-user leaks, explicit consent, one lead/showing/receipt, idempotent retry, rollback, correct broker, mobile and refresh. Correlate actual deployed SHA and tool trace with DB read-back; no secret or customer PII in reports.
- [ ] Public-launch-only: production target separation, verified restore/rollback, monitoring/alerts, capacity and security review, lawful data/media and owner authorization. Not prerequisites for development feature work.

**Efficient split:** The A/B migration release is reported complete in #85/#86; do not repeat it. Continue PR #87 profile routing and SAN-1817 read-only rental tools in parallel; private write/history tools need verified identity. Reuse existing QA. Do not repeat database repair or native runtime installation.

## 6 — Official sources and how to use them

- [Supabase declarative schemas](https://supabase.com/docs/guides/local-development/declarative-database-schemas) and [database migrations](https://supabase.com/docs/guides/local-development/database-migrations): MODEL existing schema-first runner, not live schema generation; confirm pinned version with [CLI v3.2.0](https://github.com/supabase/cli/tree/v3.2.0). Verify no drift and planned migration sequence.
- [CLI migration repair reference](https://github.com/supabase/cli/blob/v3.2.0/apps/cli/docs/supabase/migration/repair.md): REFERENCE ONLY; repair mutates history rather than reverting SQL. It is not needed for these correctly recorded five files.
- [PostgreSQL 17 CREATE FUNCTION](https://www.postgresql.org/docs/17/sql-createfunction.html), [SET ROLE](https://www.postgresql.org/docs/17/sql-set-role.html), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security): MODEL safe restricted owner, explicit grants, actor-specific predicates and initplan optimization; verify actual role tests.
- [Supabase deployment migrations](https://supabase.com/docs/guides/deployment/database-migrations): MODEL protected release and migration consistency. Adapt to existing runbook and exact CLI; no direct hosted SQL edits or CI auto-apply.

The repository's own [database workflow](../../../../supabase/README.md) and [activation runbook](../../../../supabase/activation.md) remain the executable authority. This guide records the completed release, not a competing operational script.
