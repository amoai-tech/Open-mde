# MDE Supabase migration forensic review and repair plan

**Audit date:** December 7, 2026, Colombia (December 8 UTC during local correction generation). **Scope:** fresh business Supabase only, not native OpenBot PostgreSQL, legacy database or private workflow checkpoint migration ownership. **Status:** documentation and tested isolated diagnosis; no hosted change. Read [data index](../README.md), [existing implementation plan](../supabase-implementation-plan.md) and [database workflow](../../../../supabase/README.md) first. Linear owns live status.

## Executive summary

Keep the database. All 14 migration files replayed successfully in isolated PostgreSQL; 9 exist on main, 14 have receipts on hosted. The 5 historical missing files match 20 recorded SQL statements after whitespace/terminator normalization. The confirmed regression is the extra resolver grant given to the profile runtime, making the exact existing readiness check fail; removing that grant in a disposable database restored it. The dedicated resolver still worked. The shared profile-writer policy is wider than needed and the hosted advisor flags per-row current_setting evaluation. No evidence of anonymous/public profile access. A separate public POST route 404 remains. The five historical files are now preserved on an independent [recovery commit](https://github.com/amoai-tech/Open-mde/tree/1684e005efa11591498073e139948f6e851c24a5/supabase/migrations). This checkpoint is not mergeable on its own. The proposed forward correction remains uncommitted/not deployed; no workstation-only artifact is required. Full managed rebuild and real two-account proof are pending.

| Area | Current evidence |
| --- | --- |
| GitHub | [Inspected main](https://github.com/amoai-tech/Open-mde/tree/f690426c9ef9b0874ebaf479f77fc0af90681209) |
| Hosted migration ledger | 14 versions, five absent from main; recovery commit preserved all five |
| Supabase | [Development project](https://supabase.com/dashboard/project/gczueoawsjyockieqqqg), PostgreSQL 17.12 |
| Business records | 45 apartments, 500 image references, 14 neighborhoods, 6 profiles, 5 leads, 5 showings, 5 completed receipts |
| Advisors | Two warnings: profile_writer_select initplan and leaked password protection; no critical findings in the observed advisor response |
| Runtime | Native OpenBot and Mastra response/reload verified; profile /health 200, /ready 503 and same-origin POST 404 at last examination |

## Numbered reading order

| Document | Migration scope | Purpose |
| --- | --- | --- |
| [01 Security and roles](01-security-and-roles.md) | M01, M02, M08 | Default grants, guarded roles, reader/writer separation |
| [02 Core schema](02-core-schema.md) | M03 | Identity, RLS, business relationships and ERD |
| [03 Rental catalog](03-rental-catalog.md) | M04–M07 | Neighborhood import, reader grants, search version and schema parity |
| [04 Viewing transactions](04-viewing-transactions.md) | M09 | Actor token, idempotency, broker routing and atomic writes |
| [05 Profile resolver repair](05-profile-resolver-repair.md) | M10–M14 | Individual forensic failures, role separation and forward correction |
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
    N --> P["A: forward ACL correction"]
    P --> Q["B: required scoped owner and actor reads"]
    Q -.-> R["C: role guards if needed"]
```

M10–M14 already exist hosted, not on current main. A is the P0 readiness correction; B is required for the confirmed broad reads; C is conditional. Actual timestamps are allocated by the pinned CLI. Preserve historical statements.

## Ownership and execution order

```mermaid
flowchart TD
    A["SAN-1763 reconcile ledger and restore ACL"] --> B["SAN-1816 profile readiness and route"]
    C["SAN-1817 read-only rental adapter (parallel)"] --> E
    D["SAN-1780 trusted native actor"] --> E["Private viewing and history tools"]
    B --> E
    E --> F["SAN-1766 independent A/B journey"]
```

Source/read-only tool preparation can proceed alongside database repair; authenticated private transactions require verified identity and real profile mapping. Reuse current native runtime and SQL; no mandatory PR #78 merge, no destructive reset. No commercial eligibility or approval gates in prelaunch development; retain real authentication, authorization, lawful provenance, consent, RLS, idempotency and audit.

- [SAN-1763](https://linear.app/amo100/issue/SAN-1763): single protected migration writer and reconciliation (previous release marked Done; new discrepancy remains).
- [SAN-1816](https://linear.app/amo100/issue/SAN-1816): repair MDE Profile connection.
- [SAN-1817](https://linear.app/amo100/issue/SAN-1817): connect Mastra business tools.
- [SAN-1780](https://linear.app/amo100/issue/SAN-1780): verified actor transport.
- [SAN-1766](https://linear.app/amo100/issue/SAN-1766): independent real-customer proof.

## Evidence and limitations

Read-only Supabase migration list, stored statements, catalog roles/grants, advisor output, and aggregate counts; GitHub pinned source; actual Railway/private/public endpoint observations in previous audit; disposable PostgreSQL replay and actual Bun readiness regression. Context7, Firecrawl and official documentation support migration and RLS design. Source-level findings do not prove a customer exploit, current deployment commit correlation, actual signed media delivery, resolver credential or complete hosted transaction path. Do not publish secret values or personal records.
