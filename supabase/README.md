# MDE business database

This migration ledger is exclusively for the new MDE Supabase business project (`gczueoawsjyockieqqqg`), not the legacy MDE project or native OpenBot PostgreSQL. Never use OpenBot `DATABASE_URL` for these migrations. Use the server-only `MDE_SUPABASE_DATABASE_URL` for business SQL. No credentials belong in Git.

## Security baseline

`20261130205557_harden_data_api_default_permissions.sql` is the exact SQL already recorded in the hosted migration ledger. Do not rerun or renumber it on that target. It revokes default grants for objects created by `postgres` and revokes execution of the automatic RLS event-trigger function. It does not change Supabase-managed owner defaults, remove existing grants on unrelated objects, or add tenant-specific policies. The global function default applies to future functions created by `postgres` in all schemas; explicitly grant required execution on business RPCs.

Prerequisite for a fresh Supabase environment: enable automatic RLS for new public tables in the dashboard and verify `ensure_rls` is enabled and calls `public.rls_auto_enable()` before applying this historical migration. Local environments need an equivalent tested bootstrap; a clean CLI reset is not yet certified. Do not silently skip this prerequisite or edit the applied migration. Explicitly enable RLS in each business table migration and grant only required operations. Use one business migration writer (`postgres`) unless defaults for another owner are independently configured and tested.

## Verification

Run `tests/database/security_defaults.sql` with `psql -X -v ON_ERROR_STOP=1 -f ...` using the explicitly verified dedicated business connection. This rollback-only probe checks new table RLS and denies automatic table, sequence and function permissions for API roles. It creates no durable data. Check the Supabase security advisor afterwards. Do not run the probe against native OpenBot or legacy MDE databases.

Next: tenant identity, membership and per-table RLS under SAN-1760/SAN-1761. Zero advisor findings on an empty database does not establish tenant isolation.
