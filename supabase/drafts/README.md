# Draft business migrations

SAN-1761 first independent package: neighborhoods. Reuses the actual legacy table's UUID, unique slug, city/name indexes, nullable bounded scores and timestamps. No foreign keys to unfinished identity or partner tables. Public discovery gets only id, slug, name and city; scores and arbitrary metadata remain private. No customer, service-role or admin write grants until canonical server actor policies are implemented. No invented scores or real imports.

The SQL was generated with Supabase CLI and deliberately moved outside active migration discovery for review. After dependency review, move it to migrations in a reviewed activation change; don't copy the draft to a hosted project manually. No hosted changes in this PR.

Source: SAN-1759 PR #16, legacy catalog and schema audit. Run `bash supabase/probes/run_neighborhoods_local.sh` against the pinned disposable PostgreSQL image. It applies the QA RLS bootstrap, active security migration, exact draft, and rollback probe. This is PostgreSQL QA with simulated API roles, not full Supabase/PostgREST or deployed admin proof.

Remaining: review actual legacy callers for private score/metadata needs and adapt typed projections; generate database types after final schema; full clean Supabase rebuild and advisors before activation. Shared roles/memberships, apartments/media, lead/showing RPC and vector search are later focused packages.
