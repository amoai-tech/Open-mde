# MDE business database

This migration ledger is exclusively for the new MDE Supabase business project (`gczueoawsjyockieqqqg`), not the legacy MDE project or native OpenBot PostgreSQL. Never use OpenBot `DATABASE_URL` for these migrations. Use the server-only `MDE_SUPABASE_DATABASE_URL` for business SQL. No credentials belong in Git.

## Security baseline

`20261130205557_harden_data_api_default_permissions.sql` is the exact SQL already recorded in the hosted migration ledger. Do not rerun or renumber it on that target. It revokes default grants for objects created by `postgres` and revokes execution of the automatic RLS event-trigger function. It does not change Supabase-managed owner defaults, remove existing grants on unrelated objects, or add tenant-specific policies. The global function default applies to future functions created by `postgres` in all schemas; explicitly grant required execution on business RPCs. For each extension installation or upgrade, check the actual extension schema and function owners, grant only the required function signatures and schema usage to intended roles if missing, and run a caller-role test. Never restore blanket PUBLIC execution. For pgvector in `extensions`, verify `cosine_distance(extensions.vector, extensions.vector)` and the `<->` operator as `authenticated`; grant the required function signatures only if the test or ACL inspection shows missing privileges.

Prerequisite for a fresh Supabase environment: enable automatic RLS for new public tables in the dashboard and verify `ensure_rls` is enabled and calls `public.rls_auto_enable()` before applying this historical migration. Local environments need an equivalent tested bootstrap; a clean CLI reset is not yet certified. Do not silently skip this prerequisite or edit the applied migration. Explicitly enable RLS in each business table migration and grant only required operations. Use one business migration writer (`postgres`) unless defaults for another owner are independently configured and tested.

## Verification

From the repository root, run `psql -X -v ON_ERROR_STOP=1 -f supabase/probes/security_defaults.sql` with the explicitly verified dedicated business connection already configured in libpq. The probe is intentionally outside the pgTAP directory used by `supabase test db`. It requires pgvector to be available in the target, in the `extensions` schema if already installed. This rollback-only probe checks new table RLS and denies automatic table, sequence and function permissions for API roles. It also tests authenticated pgvector distance calls, installing pgvector inside the transaction only if absent. It creates no durable data. Check the Supabase security advisor afterwards. Do not run the probe against native OpenBot or legacy MDE databases.

Next: tenant identity, membership and per-table RLS under SAN-1760/SAN-1761. Zero advisor findings on an empty database does not establish tenant isolation.

## Draft business SQL

Files under `supabase/drafts/` are deliberately excluded from CLI migration discovery. Copy a draft into a separate disposable QA project only for testing. Move it into the active migration directory in a reviewed change once the actual native identity transport and restricted runtime are proven. Never copy QA bootstrap or drafts into a linked hosted project for testing.
