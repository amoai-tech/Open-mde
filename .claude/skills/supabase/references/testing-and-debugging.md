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

- Confirm target and version, inspect command help (especially CLI v3 differences). Use disposable local development; never run hosted reset, change a ledger or auto-confirm remote writes. Existing imperative migrations/drafts and README govern workflow. For a new hand-authored migration check migration new; for a local schema-diff workflow inspect supported commands. Never use remote schema pull blindly to generate a new target ledger.
- Start with [monitoring/debugging docs](https://supabase.com/docs/guides/monitoring-and-debugging), actual first error/code/log, scope and reproduction. Check authentication, effective grants, policy/filter, schema cache, type/extension, connection pool, lock and timeout. An empty result can be valid or denial, not proof of either; verify as intended actor. After two or three unsuccessful equivalent attempts reconsider rather than loop or bypass security.
- Reuse [business README](../../../../supabase/README.md) commands and existing probes/tests under supabase/. Run fast disposable PostgreSQL checks, then full isolated local Supabase CLI rebuild/upgrade, pgTAP, generated types and advisors as applicable. Follow the [incremental migration reset prerequisites](incremental-migrations.md): verify the local-only RLS bootstrap and enabled ensure_rls trigger before baseline replay. Full CLI reset is not yet certified; record the gap under SAN-1761/SAN-1763 until proven. Do not equate disposable PostgreSQL checks with full Supabase reset evidence. Use explicit target, exact package and verified flags. Tests must not touch real customer records. No hosted mutation for a skill evaluation.
- Use [testing skill](../../testing/SKILL.md) and [task-verifier](../../task-verifier/SKILL.md) for real authenticated proof. Capture command, exact revision, target class, test actor aliases, actual results, read-back and failure/recovery. Distinguish mocked/local/CI/hosted evidence and skipped tests. Never claim completed from a plan, green CI or healthy URL alone.

Reference: [local/hosted commands](https://supabase.com/docs/guides/local-development/local-and-hosted-projects), [CLI v3 changes](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3), [database testing](https://supabase.com/docs/guides/database/testing).
