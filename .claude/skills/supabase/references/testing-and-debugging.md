# Testing and debugging

## Tool selection

Read [official changelog](https://supabase.com/changelog.md), [CLI documentation](https://supabase.com/docs/reference/cli/introduction) and actual installed version; use docs MCP search or Context7 for precise API/version, official public docs as fallback. Use only tools relevant to the task.

| Tool | Use |
| --- | --- |
| Supabase MCP | Project-scoped read-only schema/ledger, logs, advisors, authorized SQL verification; no broad hosted mutation |
| GitHub / Linear | Actual migration history, exact owner/dependencies, PR and evidence |
| Context7 | Current SDK/version documentation; compare pinned types/source |
| Railway | Runtime connection limits, health/logs and actual recovery |
| [1Password](../../1password/SKILL.md) | Authorized credentials by metadata/reference, no values printed |
| Playwright / Chrome DevTools | Actual two-user login, UI/API/DB receipt, isolation and retry |

Use [MCP guide](https://supabase.com/docs/guides/ai-tools/mcp): verify endpoint, project scope, read-only/feature permissions and authorized login. A reachability/401 check is not project access. Inspect actual tool required scope; don't broaden credentials to resolve a permission error. Do not overwrite existing config or install plugins by default.

## CLI and test loop

- Confirm target and pinned CLI version (currently 3.2.0), inspect command help. Use disposable local development; never hosted reset, ledger repair or auto-confirm remote writes. Follow the mandatory declarative workflow in the business README: edit schemas first, use the existing staged runner for no-apply strict-coverage generation; no direct schema authoring, db diff, live export or handwritten replacement of generated migrations.
- Start with [monitoring/debugging docs](https://supabase.com/docs/guides/monitoring-and-debugging), actual first error/code/log, scope and reproduction. Check authentication, effective grants, policy/filter, schema cache, type/extension, connection pool, lock and timeout. An empty result can be valid or denial, not proof of either; verify as intended actor. After two or three unsuccessful equivalent attempts reconsider rather than loop or bypass security.
- Reuse [business README](../../../../supabase/README.md) and existing probes: run_identity_local.sh, run_neighborhoods_local.sh and run_supabase_rebuild_local.sh under supabase/probes/. Follow [incremental migration reset prerequisites](incremental-migrations.md): local-only RLS bootstrap and platform shadow overlay before baseline replay, strict no-drift, isolated database reset, scoped probes/seed, generated types and advisors. The pending generated package has documented database-only CLI reset proof from merged PR #17; rerun for the exact changed package. Do not equate plain PostgreSQL probes with CLI reset or database-only reset with complete Supabase services, previous-version upgrade, restore or live native actor proof. Record remaining gaps under SAN-1761/SAN-1763. No hosted mutation or customer records for skill evaluations.
- Use [testing skill](../../testing/SKILL.md) and [task-verifier](../../task-verifier/SKILL.md) for real authenticated proof. Capture command, exact revision, target class, test actor aliases, actual results, read-back and failure/recovery. Distinguish mocked/local/CI/hosted evidence and skipped tests. Never claim completed from a plan, green CI or healthy URL alone.

Reference: [local/hosted commands](https://supabase.com/docs/guides/local-development/local-and-hosted-projects), [CLI v3 changes](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3), [database testing](https://supabase.com/docs/guides/database/testing).
