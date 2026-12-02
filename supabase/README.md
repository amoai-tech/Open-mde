# MDE business database

This migration ledger is exclusively for the new MDE Supabase business project (`gczueoawsjyockieqqqg`), not the legacy MDE project or native OpenBot PostgreSQL. Never use OpenBot `DATABASE_URL` for these migrations. Use the server-only `MDE_SUPABASE_DATABASE_URL` for business SQL. No credentials belong in Git.

## Security baseline

`20261130205557_harden_data_api_default_permissions.sql` is the exact SQL already recorded in the hosted migration ledger. Do not rerun or renumber it on that target. It revokes default grants for objects created by `postgres` and revokes execution of the automatic RLS event-trigger function. It does not change Supabase-managed owner defaults, remove existing grants on unrelated objects, or add tenant-specific policies. The global function default applies to future functions created by `postgres` in all schemas; explicitly grant required execution on business RPCs. For each extension installation or upgrade, check the actual extension schema and function owners, grant only the required function signatures and schema usage to intended roles if missing, and run a caller-role test. Never restore blanket PUBLIC execution. For pgvector in `extensions`, verify `cosine_distance(extensions.vector, extensions.vector)` and the `<->` operator as `authenticated`; grant the required function signatures only if the test or ACL inspection shows missing privileges.

Prerequisite for a fresh Supabase environment: enable automatic RLS for new public tables in the dashboard and verify `ensure_rls` is enabled and calls `public.rls_auto_enable()` before applying this historical migration. Local environments need an equivalent tested bootstrap; the disposable CLI reset is tested for the reviewed business package. Do not silently skip this prerequisite or edit the applied migration. Explicitly enable RLS in each business table migration and grant only required operations. Use one business migration writer (`postgres`) unless defaults for another owner are independently configured and tested.

## Verification

Run the existing disposable database probes described below. The standalone
`probes/security_defaults.sql` requires pgvector and is reserved for a separately
verified disposable database with the platform bootstrap. It is not a hosted
health check. Do not execute SQL probes against either hosted business database,
native OpenBot or real customer data. Use read-only hosted ledger and advisor
inspection instead.

Next: tenant identity, membership and per-table RLS under SAN-1760/SAN-1761. Zero advisor findings on an empty database does not establish tenant isolation.

## Declarative schema workflow (mandatory)

`schemas/` is the desired state of the fresh MDE business schema. It follows the
Supabase CLI's per-object export layout. Use the pinned CLI 3.2.0 and pg-delta
enabled in config.toml. Keep the existing UUID identity and record keys,
private roles, function ownership and per-role ACLs. Native OpenBot and legacy
MDE migrations remain separate. Use lowercase SQL for new hand-authored
definitions; the CLI's generated SQL casing is intentional.

- Edit the schema files first; never use Studio, SQL editor or psql to author
  changes to the real database. Do not use live database diff to generate migrations.
- Data changes go in guarded seeds or explicitly reviewed versioned migrations.
  Future unsupported objects belong in `schemas/_custom/` plus a prerequisite
  versioned migration when needed.
- Existing four hand-written SQL drafts are frozen historical reference only;
  do not edit or activate them. The two generated migrations from PR #17 now reside in `migrations/` with
  unchanged filenames and SQL, after the existing security baseline. This PR
  prepares schema-only activation; merging it does not itself run hosted SQL.
- Generate with the official command, from a **disposable staged workdir**:
  `supabase db schema declarative sync -f <name> --no-apply --strict-coverage`.
  The existing runner provides the local platform shadow overlay and active
  migration ledger. It can stage a new migration for review:

  ```sh
  bash supabase/probes/run_supabase_rebuild_local.sh --generate add_rental_feature
  ```

  Review the new file; run the three tests below before committing. This command
  does not apply migrations or contact hosted. It writes the CLI-generated file
  to the active ledger for review. Never bypass review by running a hosted push.
- Do not export the linked or legacy database into this tree. The local-only
  `rls_auto_enable` function and event trigger used to simulate the managed
  security baseline live under `probes/declarative-platform/`, not the business
  schema or release ledger. The existing runner stages them only in its temp
  shadow. Never include the QA bootstrap in a release.
- For undeployed corrections, regenerate the pending change from the intended
  baseline. For deployed changes edit declarations and generate a new forward
  migration; never rewrite applied migration files.

### Verified CLI limitations (3.2.0)

The Supabase database-scope pg-delta exporter omitted the four cluster-global
capability roles; direct CREATE ROLE declarations are rejected. Preserve the
guarded, NOLOGIN/NOINHERIT/NOBYPASSRLS role definitions in
`schemas/_custom/business_roles.sql` and the corresponding CLI-named
prerequisite migration. This is a documented cluster-DDL exception. The
prerequisite creates the private schema and grants temporary CREATE to the
restricted function owner; the generated migration revokes it. Release the
pair together under the reviewed activation procedure, not independently.

The generated schema migration originally failed twice on managed PostgreSQL:
the owner change preceded both temporary schema CREATE and function ACL edits.
The committed CLI-generated SQL has one explicitly documented ordering
correction: move ensure_profile's OWNER TO after its function ACL statements,
before revoking the writer's temporary schema CREATE. No final privilege was
added or removed. The desired schema still has the restricted owner, and the
local managed reset, exact-role tests and strict no-drift sync prove that
state. Do not generalize this into hand-writing migrations or granting
runtime schema CREATE. Re-evaluate the workaround when upgrading the pinned CLI.

### Tests and drift check

```sh
bash supabase/probes/run_identity_local.sh
bash supabase/probes/run_neighborhoods_local.sh
bash supabase/probes/run_supabase_rebuild_local.sh
```

The two pinned PostgreSQL probes now execute the active generated package
(including the real concurrent identity test). The existing local Supabase
runner stages the same package, requires no changes from strict declarative
sync, starts an unlinked disposable PostgreSQL stack, rehearses the baseline-to-current incremental upgrade, resets it, runs identity,
neighborhoods, business and scoped RLS/seed checks, compares regenerated
TypeScript types and fails on advisor warnings/errors. Regenerate types only
deliberately with `MDE_WRITE_TYPES=1 bash supabase/probes/run_supabase_rebuild_local.sh`.
No real records or durable hosted data are touched. CI uses the same runner
with the pinned official CLI setup action.

Before schema-only activation, complete independent review, target/ledger
verification, backup and separate restoration and the reviewed release under
SAN-1761/SAN-1763. No runtime login, issuer binding, customer import or seed is
part of this release; SAN-1760 proves native actor isolation before runtime grants.
Do not push seeds or use the legacy/native DB. See [activation runbook](activation.md).

Official references: [Declarative schemas](https://supabase.com/docs/guides/local-development/declarative-database-schemas),
[Supabase CLI](https://github.com/supabase/cli),
[CLI setup action](https://github.com/supabase/setup-cli),
[RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
