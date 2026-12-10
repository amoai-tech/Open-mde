---
name: supabase
description: "Use for Supabase and PostgreSQL schema, SQL, migrations, Auth and native identity, RLS, grants, RPCs, indexes, pooling, pgvector, Storage, Realtime, Edge Functions, Cron, queues, CLI/MCP, logs and database failures. Supplement the primary execution owner; simple conceptual questions need no workflow."
---

# Supabase — MDE business data

Read [AGENTS](../../../AGENTS.md), [API/migration rules](../../../docs/api-and-migrations.md), [business database README](../../../supabase/README.md), tenant notes and the exact Linear task. Verify source revision, actual schema, installed versions, target and permission before acting. Consult [official changelog](https://supabase.com/changelog.md) for relevant changes and current docs.

## Non-negotiable boundaries

- Native OpenBot Google/Better Auth is the identity authority for the new application. Fresh MDE Supabase is its canonical business store. Legacy MDE stays operational independently and is read-only as a migration source; native PostgreSQL and optional private Mastra checkpoints remain separate. Never run native Drizzle migrations on a business database.
- Use verified server issuer + subject, current session and membership mapped to one stable profile. A service credential, model argument or editable metadata is not user authorization. Do not presume native identity is a Supabase JWT or that auth.uid() resolves the actor.
- Verify API exposure, explicit table/column/sequence/function grants, RLS and actual runtime roles separately. Deny unauthorized direct reads/writes; never fix permissions with a blanket service role or privileged proxy.
- Build real development workflows without commercial eligibility, listing-claim paperwork, verification, moderation, freshness, publication, photo-rights approval or booking approval gates. Preserve lawful provenance, authentication, actor/record ownership, membership, consent, isolation and audit. Public launch only by explicit owner authorization.
- Use canonical SQL/RPCs, atomic transactions, actor-scoped idempotency and persisted receipts. Same-key retry returns the committed outcome; payload conflict or partial failure must not silently duplicate data.
- Migrate incrementally: account for all historical migration effects by module, preserve applied versions and prior working modules, prove dependency closure, use one protected migration writer. Start with Rentals, structured retrieval and actual transactions; do not block core search on embeddings.
- Mandatory declarative workflow: edit `supabase/schemas/` first; use pinned Supabase CLI 3.2.0 and pg-delta, with the [business database workflow](../../../supabase/README.md) and existing isolated runner to generate `db schema declarative sync --no-apply --strict-coverage`. Never author business schema via direct database edits or db diff. Preserve applied migrations, frozen historical drafts, reviewed cluster-role/owner-order exceptions and generated types; keep DML in guarded seeds or reviewed migrations. Verify strict no-drift and actual grants before activation.
- Use actual query plans, role tests and measured workload before adding indexes or changing pooling. Test exact behavior after a fix; no invented performance, runtime or deployment claims.

## Load only relevant references

For work crossing native OpenBot, Railway, Mastra and business data, read the [architecture and Mermaid connection guide](references/architecture.md) first. For a focused SQL change, load only the relevant migration/security reference.

| Work | Reference |
| --- | --- |
| OpenBot/PostgreSQL/Railway/Supabase architecture, identity and data flows | [Architecture](references/architecture.md) |
| SQL, imports, dependencies, release | [Incremental migrations](references/incremental-migrations.md) |
| Identity, transactions, retries | [Identity and transactions](references/identity-and-transactions.md) |
| Grants, RLS, views, secrets | [Security and RLS](references/security-rls.md) |
| Query plans, indexes, pooling, locks | [PostgreSQL performance](references/postgres-performance.md) |
| Embeddings, ranking, fallback | [Vectors and search](references/vectors-and-search.md) |
| Storage, Edge, Cron, queues | [Storage and jobs](references/storage-and-jobs.md) |
| CLI, MCP, logs, testing | [Testing and debugging](references/testing-and-debugging.md) |

Use authorized project-scoped MCP for read-only inspection, GitHub/Linear for ownership and source, Context7/current docs for API contracts, Railway for runtime, 1Password for secrets and existing Playwright/DevTools for actual user journeys. Use only relevant tools; no private data in public research. Read the [independent verifier](../task-verifier/SKILL.md) for high-risk proof.

**Output:** target and source evidence → minimal change → actual allow/deny/retry/performance proof → remaining gaps and recovery.
