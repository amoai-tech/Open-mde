# Migration repair workflow, CI and acceptance

[Migration repair index](README.md) · [Data index](../README.md) · [SAN-1763](https://linear.app/amo100/issue/SAN-1763)

**Evidence:** December 7, 2026 (Colombia). Source main `f690426c9`; PostgreSQL 17.12; Supabase CLI 3.2.0. Observed findings and proposed repairs are distinguished below. No hosted changes are authorized by this document.

## 1 — One protected owner, no reset

[SAN-1763](https://linear.app/amo100/issue/SAN-1763) is the existing database-release owner. It was marked Done for the earlier nine-migration release; later drift is a distinct reconciliation requirement, not a claim the prior release failed. Coordinate reopening or explicit follow-up ownership in Linear; no duplicate epic. [SAN-1816](https://linear.app/amo100/issue/SAN-1816) and [SAN-1817](https://linear.app/amo100/issue/SAN-1817) own the application changes. Read AGENTS.md, docs/api-and-migrations.md, .claude/skills/{supabase,linear-task,tasks,testing,task-verifier,railway,1password}/SKILL.md. Use GitHub, Supabase and Railway MCP for evidence, Desktop Commander for local commands, pinned CLI, Context7/Firecrawl for official docs, Playwright for real users.

**1.1** Read-only ledger preflight: main nine files, hosted fourteen receipts. Recover exact five original files from inspected historical commit `b53e5f929` only (not unrelated code). All 20 hosted recorded statements matched corresponding files after blank-line/trailing-whitespace normalization and statement terminators; exact file bytes preserved from Git. Recheck all fourteen ledger versions and recorded statement content before release. Do not delete ledger, renumber, edit applied files, reset hosted, blindly pull/diff live or reapply. If historical equivalence no longer holds, stop and investigate.

**1.2** Preserve existing worktrees; the candidate branch san-1763/reconcile-actor-acl is uncommitted at last inspection; reuse it if still safe. Source files to reconcile:
- `supabase/migrations/`: five historical SQL files plus separately generated forward correction A.
- `supabase/schemas/mde_private/functions/resolve_profile_actor.sql`, `supabase/schemas/public/tables/profiles.sql`, `supabase/schemas/mde_private/schema.sql`.
- Proposed `supabase/schemas/_custom/actor_resolver_roles.sql` to supply cluster-global shadow prerequisites and reviewed role validations, not a second role-migration runner.
- `supabase/types/database.types.ts`: regenerate after exact rebuild; no manual type guess.
- `supabase/probes/run_supabase_rebuild_local.sh`: explicit pending-plan and receipt expectations currently stop at nine versions; extend to exact reviewed list including restored files and new correction. Preserve strict coverage, exact role declarations, full reset, upgrade and repeat dry-run. Add predecessor-at-14 upgrade test for only the corrective migration. Test no orphaned grants, role states, and hostile inputs.
- `supabase/probes/business_identity.sql` and `tests/mde-profile-postgres.integration.test.ts`: add actual before/after permission regression and restricted resolver tests; use existing runners. Add a focused probe file only if needed.
- `supabase/README.md` and `supabase/activation.md`: update current exact ledger, target and release procedure. Prior six-/nine-receipt instructions are historical, not commands for populated target.

## 2 — Generate and verify one correction

**2.1** Use pinned Supabase CLI 3.2.0 with pg-delta. Edit declarations first, then existing disposable runner: `bash supabase/probes/run_supabase_rebuild_local.sh --generate restrict_profile_runtime_resolver`. Previous generation produced `20261208043148_restrict_profile_runtime_resolver.sql` in isolated worktree; reuse after inspection rather than duplicate. Exact current generation issues encountered: default Docker network address pools exhausted; temporary isolated network with a verified nonoverlapping subnet fixed it; missing resolver role in shadow; raw cluster membership GRANT rejected by database scope. Existing guarded _custom pattern using DO/EXECUTE for cluster roles enabled generation; review role validations and declaration parity. Do not prune unrelated networks or change daemon configuration. CLI-generated REVOKE needed explicit SET LOCAL ROLE function-owner ordering; managed postgres has SET not INHERIT; candidate adjustment is pending independent managed-role verification. Do not disable strict coverage.

**2.2** Reuse existing local-only probes:
```sh
bash supabase/probes/run_identity_local.sh
bash supabase/probes/run_neighborhoods_local.sh
bash supabase/probes/run_viewing_local.sh
bash supabase/probes/run_supabase_rebuild_local.sh
```
Run `run_rentals_local.sh` where appropriate. Use `MDE_WRITE_TYPES=1` only deliberately with existing runner to regenerate types and then rerun without it. Check version, exact current dependency locks, available test ports and isolated targets; commands must never touch hosted or other stacks. No credentials in output. Compare normalized declarations, exact grant/owner state, generated types and strict no drift. All 14 files replayed in plain PostgreSQL; actual readiness check failed before and passed after isolated revocation. Full managed Supabase rebuild, managed operator ACL transition, generated types, advisors and independent verifier are outstanding. No claim of complete delivery.

**2.3** Follow [A/B/C corrective sequence](05-profile-resolver-repair.md#correct-one-behavior-at-a-time). Corrected role grants are a new forward migration, not a change to M10–M14. Do not bundle new rental/event/vector schemas. Only add B/C migrations if needed after exact verification. Account for RLS initplan warning with scoped policy restoration. Leaked password protection warning relates to Supabase Auth; inspect actual usage and entitlement separately (native OpenBot is customer authority). Do not enable a second login or require this unrelated warning to build Rentals.

## 3 — Integrate existing GitHub Actions, not another deployment pipeline

Actual existing job: `.github/workflows/ci.yml` → `mde-identity-postgres` (name MDE identity PostgreSQL) runs identity, viewing, import safety, neighborhoods and declarative rebuild/types/advisors with pinned CLI 3.2.0. Aggregate `verify` requires its result when relevant. `scripts/ci-changes.ts` watches `supabase/**`, `examples/mde/data/**`, profile tests and relevant manifests; `scripts/ci-changes.test.ts` tests routing. Reuse this job; database corrections must trigger it. Docs-only PR does not need full DB CI, and a correctly skipped job is not migration proof.

- Extend existing SQL probes and runner rather than create redundant workflows. Add exact expected historical ledger and previous-version upgrade proof; if introducing new adapter/test paths, update change classification and regression tests as necessary so relevant SQL and native Mastra Docker checks run.
- Keep protected aggregate verification and existing stop-on-failure. No auto-push to hosted on every PR, no credentials in public jobs, no disabling checks to make CI green.
- Native Mastra runtime uses existing `.github/workflows/ci.yml` job `mde-mastra-docker` and `scripts/mde-mastra-docker-smoke.sh` / storage smoke; tenant image workflow `.github/workflows/mde-tenant.yml` remains native build owner. Verify change routing for new `examples/mde/rentals/**` and agent tool files.
- Release after independent review through existing activation runbook, one protected operator, verified backup/restore capability and exact target; compare live ledger to expected pre-release 14, confirm dry run proposes only reviewed new forward migration(s). Use read-only SQL inspection and approved secure credential handling. Apply and read back one correction at a time; abort on unexpected plan or data/ACL mismatch. Do not apply seed fixtures. No paid infrastructure without authorization.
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

## 4 — Acceptance evidence (expected, not all completed)

| Requirement | Expected evidence | Status at audit |
| --- | --- | --- |
| REL-01 historical identity | Nine main + five verified hosted files; preserve exact SQL, no replay on hosted | 20/20 statement comparison and local replay passed; merge pending |
| REL-02 profile readiness | Same actual readiness function fails with extra grant, passes without it; real private /ready 200 after release | Isolated regression passed; hosted pending |
| REL-03 separation | Provisioner cannot resolve arbitrary subject; resolver cannot provision/read table; owner cannot write other actor; public denied | Catalog + focused synthetic evidence, B/C pending |
| REL-04 rebuild | Exact upgrade from 14, clean replay, strict no drift, types match, advisors inspected | Pending managed runner |
| REL-05 immutable data | Preserve profiles, listings, media refs, leads/showings/receipts; no duplicate or unauthorized records | Read-only counts verified; post-change pending |
| REL-06 customer journey | Two genuine sessions, search, detail, explicit consent, one transaction, history isolation, refresh/retry | Pending SAN-1816/1817/1766 |

## 5 — Official sources and how to use them

- [Supabase declarative schemas](https://supabase.com/docs/guides/local-development/declarative-database-schemas) and [database migrations](https://supabase.com/docs/guides/local-development/database-migrations): MODEL existing schema-first runner, not live schema generation; confirm pinned version with [CLI v3.2.0](https://github.com/supabase/cli/tree/v3.2.0). Verify no drift and planned migration sequence.
- [CLI migration repair reference](https://github.com/supabase/cli/blob/v3.2.0/apps/cli/docs/supabase/migration/repair.md): REFERENCE ONLY; repair mutates history rather than reverting SQL. It is not needed for these correctly recorded five files.
- [PostgreSQL 17 CREATE FUNCTION](https://www.postgresql.org/docs/17/sql-createfunction.html), [SET ROLE](https://www.postgresql.org/docs/17/sql-set-role.html), [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security): MODEL safe restricted owner, explicit grants, actor-specific predicates and initplan optimization; verify actual role tests.
- [Supabase deployment migrations](https://supabase.com/docs/guides/deployment/database-migrations): MODEL protected release and migration consistency. Adapt to existing runbook and exact CLI; no direct hosted SQL edits or CI auto-apply.

The repository's own [database workflow](../../../../supabase/README.md) and [activation runbook](../../../../supabase/activation.md) remain the executable authority. This plan documents their necessary updates, not a competing operational script.
