# MDE Supabase migration forensic review and repair plan

**Audit date:** December 7, 2026, Colombia (December 8 UTC during local correction generation). **Scope:** fresh business Supabase only, not native OpenBot PostgreSQL, legacy database or private workflow checkpoint migration ownership. **Status (December 9):** database repair released; this PR is documentation only. Original audit evidence is historical. Read [data index](../README.md), [existing implementation plan](../supabase-implementation-plan.md) and [database workflow](../../../../supabase/README.md) first. Linear owns live status.

## Executive summary

Keep the database. At the December 7 audit, 9 migration files existed on main and 14 had hosted receipts; all fourteen replayed in isolated PostgreSQL. The five missing historical files matched 20 recorded SQL statements. The extra runtime resolver grant caused readiness failure, and the shared writer policy was broader than necessary.

**December 9 release:** [PR #85](https://github.com/amoai-tech/Open-mde/pull/85) recovered M10–M14 and added M15 (correction A); [PR #86](https://github.com/amoai-tech/Open-mde/pull/86) added M16–M17 (correction B). Main contains all seventeen files. [PR #86 release evidence](https://github.com/amoai-tech/Open-mde/pull/86#issuecomment-7565637387) records 17/17 applied, zero pending, preserved checked records, scoped resolver/writer isolation and private Profile readiness 200. [SAN-1763](https://linear.app/amo100/issue/SAN-1763) is Done. Do not regenerate these migrations or reapply them to the already-migrated hosted target. Disposable local replay remains required via `bash supabase/probes/run_supabase_rebuild_local.sh` (no arguments). The public profile POST remains 404; [PR #87](https://github.com/amoai-tech/Open-mde/pull/87) prepares ingress and does not activate sync. Correction C is conditional only on a verified remaining unsafe role or replay invariant; no additional migration is presently identified.

| Area | Current or historical evidence |
| --- | --- |
| GitHub | [Audit revision](https://github.com/amoai-tech/Open-mde/tree/f690426c9ef9b0874ebaf479f77fc0af90681209); current main has 17 migration files |
| Hosted migration ledger | 14 at audit; 17/17 after December 9 release evidence |
| Supabase | [Development project](https://supabase.com/dashboard/project/gczueoawsjyockieqqqg), PostgreSQL 17 |
| Business records | Release evidence: 45 apartments, 500 image references, 14 neighborhoods, 7 profiles, 5 leads, 5 showings, 5 receipts preserved |
| Advisors | Historical initplan warning addressed by scoped policy correction; leaked-password protection warning remains reported |
| Runtime | Private Profile readiness 200 reported after release; public profile POST still 404; actual two-account journey pending |

## December 9 independent read-back

The current hosted migration ledger and GitHub main migration filenames were compared by version and name: **17/17 matched, zero missing and zero pending versions**. All 16 business tables (12 public and 4 mde_private) have RLS enabled. The six core private functions exist: search/details execute only for the rental reader among the inspected runtime roles; viewing/history execute only for the business login; ensure_profile only for profile runtime; resolve_profile_actor only for the dedicated resolver capability. The profile runtime has no resolver EXECUTE grant. Both lookup and provisioning owners have actor-scoped SELECT policies. Aggregate counts: 45 apartments, 7 profiles, 5 leads, 5 showings and 5 idempotency records. This is read-only ledger/catalog evidence, not fresh replay, full SQL-body parity or live customer acceptance.

The sole reported warning from the current security/performance/health checks is leaked-password protection disabled. The organization is on Free; [Supabase password security](https://supabase.com/docs/guides/auth/password-security) documents this feature as Pro and above. Review separately if password authentication is used; no paid upgrade or setting change is authorized by this PR.

The remaining application prerequisite is the [dedicated resolver credential and TLS setup](06-railway-and-agent-connections.md#3--san-1817-mastra-business-connection). The login role exists, but Railway's Mastra service does not yet have the resolver URL variable. Do not re-run migrations or substitute broader credentials.

## Numbered reading order

| Document | Migration scope | Purpose |
| --- | --- | --- |
| [01 Security and roles](01-security-and-roles.md) | M01, M02, M08 | Default grants, guarded roles, reader/writer separation |
| [02 Core schema](02-core-schema.md) | M03 | Identity, RLS, business relationships and ERD |
| [03 Rental catalog](03-rental-catalog.md) | M04–M07 | Neighborhood import, reader grants, search version and schema parity |
| [04 Viewing transactions](04-viewing-transactions.md) | M09 | Actor token, idempotency, broker routing and atomic writes |
| [05 Profile resolver repair](05-profile-resolver-repair.md) | M10–M17 | Historical findings and completed forward corrections |
| [06 Railway and agent connections](06-railway-and-agent-connections.md) | Runtime dependencies | Current topology, exact files, functions, variables and workflows |
| [07 Release and verification](07-release-and-verification.md) | All versions | Existing CI, declarative workflow, release steps and acceptance |

Each of the 14 historical migrations has an individual diagram, exact source link, actual effect, verdict, risks and test/file mapping. Grouping is by responsibility, not permission to reorder the historical ledger.

## Chronological dependencies

```mermaid
flowchart TD
    A["M01 defaults"] --> B["M02 roles"]
    B --> C["M03 core schema"]
    C --> D["M04 reference data"]
    D --> E["M05 reader column"]
    E --> F["M06 search return shape"]
    F --> G["M07 schema reconciliation"]
    G --> H["M08 business roles"]
    H --> I["M09 viewing transaction"]
    I --> J["M10 actor resolver"]
    J --> K["M11 broad read"]
    K --> L["M12 issuer scope"]
    L --> M["M13 consolidated policy"]
    M --> N["M14 resolver login"]
    N --> P["M15: correction A released"]
    P --> Q["M16–M17: correction B released"]
    Q -.-> R["C: further hardening only if defect proven"]
```

M10–M14 were recovered unchanged; M15–M17 are committed and reported applied. The A/B migration release is reported complete in #85/#86; separate hosted runtime acceptance is not certified by this document. C is conditional: investigate and add a separate reviewed correction only if an unsafe role or missing fail-closed invariant is demonstrated. Preserve applied history.

## Ownership and execution order

```mermaid
flowchart TD
    A["SAN-1763 ledger and ACL released"] --> B["SAN-1816 profile readiness and route"]
    C["SAN-1817 read-only rental adapter (parallel)"] --> E
    D["SAN-1780 trusted native actor"] --> E["Private viewing and history tools"]
    B --> E
    E --> F["SAN-1766 independent A/B journey"]
```

Source/read-only tool preparation can proceed alongside database repair; authenticated private transactions require verified identity and real profile mapping. Reuse current native runtime and SQL; no mandatory PR #78 merge, no destructive reset. No commercial eligibility or approval gates in prelaunch development; retain real authentication, authorization, lawful provenance, consent, RLS, idempotency and audit.

- [SAN-1763](https://linear.app/amo100/issue/SAN-1763): database reconciliation and release completed; use the [17-receipt verification section](../../../../supabase/activation.md#next-release-resolver-owner-isolation-pr-2-after-acl-correction) of the canonical activation runbook for read-back only, not its historical predecessor apply steps.
- [SAN-1816](https://linear.app/amo100/issue/SAN-1816): repair MDE Profile connection.
- [SAN-1817](https://linear.app/amo100/issue/SAN-1817): connect Mastra business tools.
- [SAN-1780](https://linear.app/amo100/issue/SAN-1780): verified actor transport.
- [SAN-1766](https://linear.app/amo100/issue/SAN-1766): independent real-customer proof.

## Evidence and limitations

Read-only Supabase migration list, stored statements, catalog roles/grants, advisor output, and aggregate counts; GitHub pinned source; actual Railway/private/public endpoint observations in the dated audit and linked release evidence; disposable PostgreSQL replay and actual Bun readiness regression. Context7, Firecrawl and official documentation support migration and RLS design. Source-level findings do not prove a customer exploit, current deployment commit correlation, actual signed media delivery, resolver credential or complete hosted transaction path. Do not publish secret values or personal records.
