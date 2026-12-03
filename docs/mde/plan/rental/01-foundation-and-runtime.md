# Phase 1 — Foundation and secure runtime

[Rental plan index](README.md)

Steps 1 and 3. Prepare local work and identity integration in parallel with Phase 2.

### Step 1 — repository and native reuse

Read [AGENTS](../../../../AGENTS.md), [skills index](../../../../.claude/skills/INDEX.md), [API/migration rules](../../../api-and-migrations.md), [app guidelines](../../../app-guidelines.md), [design system](../../../design-system.md), [tenant README](../../../../examples/mde/README.md). Check local status, worktrees, open PRs and current Linear relations. Use tasks as execution owner, with implement, supabase, mastra, copilotkit, testing, task-verifier, railway and 1password as relevant. Use Remote Desktop Commander for local checkout, GitHub/Linear for task ownership, Supabase MCP for read-only live evidence, Context7 for library contracts, Firecrawl for current public official docs only. Never send credentials, private listing data or customer records to public research providers. Use [upstream OpenBot](https://github.com/CopilotKit/OpenBot) pinned release and existing legacy MDE patterns, not a second runtime.

### Step 3 — runtime and trusted identity

Native Google/Better Auth session → verified issuer and subject → canonical profile UUID → server-authenticated native agent transport → scoped DB operation. Validate organization/membership and roles from trusted sources. No email-only linking, model actor argument, client service key, second login or admin fallback. Reuse `examples/mde/data/` profile service and its reviewed runtime configuration; inspect actual readiness and existing ingress before deployment. Reuse existing Railway OpenBot and Mastra services, pinned native adapter, shared model gateway and stable Ask MDE. A service token is not a customer identity. Dedicated non-admin runtime connection with only necessary capability membership; verify real login, SET LOCAL ROLE and transaction-local actor context (where supported), pooled connections do not retain another actor. No secret values in docs, chat or logs; use approved 1Password locally. Verify revocation and outsider denial before private access.
References: [native frameworks](../../../agent-frameworks.md), [profile runtime](../../../../examples/mde/data/runtime.md), [Postgres roles](https://supabase.com/docs/guides/database/postgres/roles), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Mastra request context](https://mastra.ai/docs/server/request-context).
