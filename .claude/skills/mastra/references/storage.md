# Private checkpoints

Keep native OpenBot PostgreSQL, fresh business Supabase, legacy read-only migration source and optional private Mastra checkpoints separate. Verify supported storage adapter and actual version before enabling it. Never let Mastra automatically initialize tables in either business database or replace the declarative migration ledger.

Use a private bounded pool, least-privilege credentials, backup/restore and version-compatible migrations. Check row ownership and retention; no raw sensitive conversation dumps in debug tables. Prove startup, two-user isolation, concurrent updates and restart recovery. SQL/RLS changes belong to [Supabase](../../supabase/SKILL.md).

Official: [storage](https://mastra.ai/docs/storage).
