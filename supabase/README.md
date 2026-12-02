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

## SAN-1777: import legacy neighborhoods

The data-only migration `20261202071232_import_legacy_neighborhoods.sql`
contains the 13 reference records read from legacy on December 2, 2026.
All UUIDs, canonical slugs, names, cities, scores, timestamps and metadata
are retained. Source slugs already meet the target constraint; no alias or
location inference was required. Astorga's unusually low historical scores
are retained without rescaling; scores and metadata remain private under the
existing ACL. Do not use them as independently validated safety estimates.
The 28 previously unmatched apartment location labels remain a separate
catalog reconciliation step. This is not a QA seed and does not modify
the declarative schema, roles, customer accounts or other tables.

The migration locks the reference table against concurrent writes, fails
atomically on changed or conflicting IDs/slugs, preserves unrelated rows,
and replays identical records without updating timestamps. The existing
neighborhoods runner checks the complete source digest, repeats the import,
preserves an unrelated fixture and tests both ID and slug conflict rollback.
The Supabase rebuild runner additionally tests the upgrade from the deployed
core version, clean reset, no schema drift and unchanged generated types.

For controlled development release, follow [activation.md](activation.md)
for verified TLS/target, actual current backup and separate restore, review
and one protected writer. **The old activation pair is already installed**;
the only expected pending file is the neighborhood import above. Use a
clean merged checkout, recheck source digest and target state (0 reference
rows before the first import), and run the documented session-pooler
migration list and dry-run. Stop on unexpected versions or source changes.
Apply only the reviewed new migration, then repeat dry-run and verify four
expected migration receipts and 13 source rows with exact UUID/slug and
digest parity. Read-only verification query:

```sql
set timezone = 'UTC';
select count(*), md5(jsonb_agg(to_jsonb(n) order by slug)::text)
from public.neighborhoods n;
```

Expected: 13 and f9126b05b352a4594c8a2d20c075aec7 for the initial import.
If the target contains other legitimate records, compare the selected
source UUIDs separately; never delete unrelated rows. Confirm no change to
legacy and no broadened grants. Preserve committed data on rollback; if
correction is necessary, use a reviewed forward migration. Do not re-run
old migrations, restore over live, or activate runtime credentials as part
of this reference-data import.

### SAN-1777: central MDE development owner

The project owner authorized one MDE business operator for all 45 imported
development rentals. Preserve each original source and landlord reference in
the restricted import manifest; do not migrate nine landlord accounts or
legacy role grants. This is not an assertion of property title.

After SAN-1760 is deployed and the real MDE Google login is verified, the
existing profile provisioning endpoint must return the canonical profile.
Use the independently verified native issuer and subject (not an email-only
match) and the authorized account email. The reviewed operator-only
`supabase/import/bootstrap_mde_owner.sql` uses the existing audited postgres
maintenance grant path to create the landlord, agency partner, owner
membership and owner role atomically. It refuses conflicting ownership,
missing provisioning receipts and revoked/time-limited role grants. No
super_admin role is granted. Replaying identical input is safe.

Run only through the protected operator connection to the verified target,
after the reviewed release and backup/restore procedure in activation.md.
Pass `owner_issuer`, `owner_subject`, and `owner_email` as psql variables;
never put real identity subjects or credentials in Git or logs. Do not run
this script through a browser, agent, or profile runtime role. The local
neighborhoods probe tests the bootstrap with synthetic identities only.
This does not import apartments or activate the live profile service.

### SAN-1777: import the 45 rentals and their photos

The selected inventory is imported by reviewed, repeatable operator DML
scripts rather than schema migrations. Both depend on state that a clean
schema rebuild must not invent: the one verified MDE owner profile and real
photo bytes in Storage.

| File | Purpose |
| --- | --- |
| `import/import_legacy_rentals.sql` | 7 listing sources, one explicit `location-pending-verification` row, and the 45 apartments mapped to the one MDE AI agency landlord |
| `import/rental_photos.csv` | byte manifest: source bucket/key, target path, size and SHA-256 for all 500 photo references |
| `import/stage_rental_photos.py` | verifies each source hash, then uploads to the private `listing-photos` bucket and reads each object back |
| `import/import_legacy_rental_images.sql` | 500 ordered photo references; aborts before writing when any referenced object is missing |
| `import/rentals_manifest.json` | sanitized counts, digests, alias/source rules and reconciliation decisions |

Run order on the verified target, after the reviewed release and
backup/restore steps in [activation.md](activation.md):

```bash
# 1. One verified native MDE login, then the reviewed owner bootstrap.
psql "$TARGET_DATABASE_URL" -v owner_issuer=... -v owner_subject=... \
  -v owner_email=... -f supabase/import/bootstrap_mde_owner.sql

# 2. Stage the 500 photo objects (idempotent; creates the private bucket).
LEGACY_SUPABASE_URL=... LEGACY_SERVICE_ROLE_KEY=... \
TARGET_SUPABASE_URL=... TARGET_SERVICE_ROLE_KEY=... \
  python3 supabase/import/stage_rental_photos.py --apply --create-bucket

# 3. Import apartments, then photo references.
psql "$TARGET_DATABASE_URL" -f supabase/import/import_legacy_rentals.sql
psql "$TARGET_DATABASE_URL" -f supabase/import/import_legacy_rental_images.sql
```

Both SQL files lock their tables, insert only reviewed IDs, compare every
existing row with the snapshot, and abort the whole transaction on any
conflict. Identical replays change nothing. The photo script and the image
import form two steps on purpose: Storage and SQL are not one transaction, so
bytes are staged first and references are committed only after the guard
finds every object.

Expected readback: 45 apartments (25 in canonical neighborhoods, 20 in the
explicit pending-location row), 7 source rows, 500 ordered photo references
across 24 apartments, 14 apartments with no coordinates, zero duplicate
listing URLs. Fourteen apartments have no coordinates and 21 have no photos;
both remain searchable and are reported rather than guessed.

The private `listing-photos` bucket is created for staging only. Application
read policies and signed-URL behaviour belong to the photo publishing task
(SAN-1769); this import does not grant public or browser access.

Rehearse on disposable PostgreSQL with a synthetic native owner:

```bash
bash supabase/probes/run_rentals_local.sh
```

It proves the owner guard, 45/500 counts, the one owner for all 45, the
pending-location row, duplicate-URL retention, replay without duplicates,
changed-row rollback, refusal to commit photo references without bytes, and
canonical `mde_private.search_rentals` results.
