---
name: supabase
description: "Use when working on Supabase Auth, PostgreSQL schema, RLS, grants, RPCs, pgvector, storage, shared identity, cross-user isolation or database-specific failures."
---

# Supabase — canonical identity and business data

Read [API/migration rules](../../../docs/api-and-migrations.md), [tenant notes](../../../examples/mde/README.md), the exact Linear task and existing MDE schema/contracts. Verify live read-only state when authorized. Do not assume schema or provider version.

- Fresh MDE business Supabase owns the new workspace business records. Existing MDE stays operational and untouched until authorized cutover. Native OpenBot Google/Better Auth maps verified issuer and subject to one business profile UUID; do not add a second authentication system. Keep native OpenBot operational DB and Mastra storage separate.
- Validate trusted issuer, subject, expiry and server-side role/membership. A service key or shared Bot is not actor authorization; never use client-editable roles or leak server secrets.
- For each exposed table/function verify RLS, table grants and explicit EXECUTE privilege. Test intended direct allow/deny calls; use least privilege and controlled definer functions only when justified.
- Reuse canonical RPCs and structured search fallback. Keep truthful source/availability. Remove only deferred commercial prerequisites (e.g. listing-claim paperwork, broker certification or publication approval) at the canonical owner. Actor/record ownership authorization, membership, RLS and cross-user isolation are security predicates, never business gates; preserve them. A broker without property paperwork can create an authorized development listing, but cannot edit another broker's private record. Prove own create/update allowed without paperwork and another broker's direct update/delete denied, with stored state unchanged.
- For writes, use atomic transactions, constraints/unique keys, idempotency and audited authorization. Test duplicate clicks, retries, concurrency and partial failures.
- Mandatory declarative workflow: edit SQL under `supabase/schemas/`, enable pg-delta, and generate with the pinned Supabase CLI `db schema declarative sync --no-apply --strict-coverage`. Read [business database workflow](../../../supabase/README.md) for the isolated QA staging and explicit cluster-role/owner-order exceptions. Never use `db diff` or direct database changes to author business schema. Leave applied migration files immutable. Keep DML in guarded seeds or reviewed versioned migrations; use forward migrations for deployed changes. Use compatible expand/migrate/contract, inspect callers, prove restore before destructive changes, verify actual grants, generated types and zero unexpected drift.
- Inspect current official [Supabase docs](https://supabase.com/docs) and installed client; avoid stale legacy paths or invented SQL. Use authorized QA, not real customer records for destructive tests.

See [identity and transaction proof](references/identity-and-transactions.md). Independent [task-verifier](../task-verifier/SKILL.md) for S4.

**Output:** schema/auth evidence → change → allowed/denied/retry proof → migration/rollback gap.
