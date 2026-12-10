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

## SAN-1763: fourteen-receipt reconciliation

The five versions dated 20261207160000 through 20261207164000 were already
applied on hosted development; their exact SQL is preserved in Git. The
new forward migration `20261208051203_restrict_profile_runtime_resolver.sql`
revokes the obsolete resolver EXECUTE from mde_profile_runtime, replaces
the resolver body so it sets and clears transaction-local actor issuer/subject
around the lookup, and restores the actor-scoped SELECT predicate while keeping
the scalar current_setting wrappers. The broad native-issuer disjunct is
removed. Separating the shared owner remains a subsequent slice. The
explicit SET LOCAL ROLE / RESET ROLE around the generated revoke is a
reviewed owner-order exception for the managed migration operator (SET,
not INHERIT). Do not edit the historical files or weaken profile readiness.

Historical role prerequisites (never rewrite the applied SQL): M02 establishes
the operator's SET membership in mde_profile_writer; M10 transfers the resolver
to that owner after temporary schema CREATE; M14 assumes the owner to grant
EXECUTE, then grants the resolver capability using the operator's ADMIN
authority on the resolver role (normally its creator). The managed predecessor
upgrade and the fresh replay exercise these dependencies. A different operator
must prove the same privileges before any release. See PostgreSQL 17
[ALTER FUNCTION](https://www.postgresql.org/docs/17/sql-alterfunction.html)
and [role membership](https://www.postgresql.org/docs/17/role-membership.html).
The temporary broader M11–M13 predicates and M10 grant are historical defects;
they are never replayed on a live target. The remaining shared-owner separation
is intentionally addressed in the subsequent security slice, not by editing
the historical files or adding a second role to the provisioner. The broad
native-issuer read is removed by this correction.

The runner rehearses the exact fourteen-version predecessor, asserts only
the correction is pending, applies it in disposable managed PostgreSQL
and checks the separated capabilities and repeat dry run. The existing
Bun integration test reintroduces the erroneous grant, proves both
readiness and provisioning fail closed, removes it and proves readiness
recovers. Follow [the activation runbook](activation.md) for hosted release.
No new runtime credentials, profile route, actor transport or launch
certification are included in this slice.

## SAN-1763: resolver owner isolation (second slice)

After the fifteen-receipt ACL repair, apply the reviewed role prerequisite
`20261208073613_actor_resolver_owner_role.sql` and generated delta
`20261208073713_isolate_actor_resolver_owner.sql` in order. pg-delta must see
the restricted owner and operator SET membership in the source history;
the first file is the exact canonical cluster-role declaration, not a second
deployment mechanism. The second moves the existing resolver function to
the dedicated NOLOGIN/NOBYPASSRLS owner. It grants SELECT only on id, issuer
and subject, limits that owner to the native issuer and the transaction-local
subject, and restores the
provisioner's actor-specific SELECT policy (already actor-scoped at the
fifteen-receipt predecessor; this migration recreates it). The resolver's caller and
signature are unchanged. No runtime login is created, enabled or rotated.

The managed operator has SET rather than inherited ownership of the old
writer. The delta first asserts the expected existing function owner and
operator SET privilege, then transfers ownership using explicit
temporary SET membership and schema CREATE within the transaction; both
are removed before commit. Never grant that owner to either runtime login.
The fifteen-to-seventeen rehearsal checks the actor-scoped predecessor and
runs `profile_resolver_acl.sql` after the upgrade. It verifies two same-issuer
profiles and a wrong-issuer profile, denied direct access, no unscoped
resolver-owner reads and no actor scope left after resolution. The ACL probe
checks provisioning permissions but does not call `ensure_profile`. The
separate `business_identity.sql` provisioning probe runs after the full
migration chain in the clean reset, not before and after this upgrade.
Both migrations belong to the same reviewed slice. Do not use a hosted
reset, replay previous history or activate profile sync as part of this
release. See [activation](activation.md) for the ordered release checks.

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
The original applied SQL comment mentions seeded descriptions; only scores
and metadata are present. The applied migration file is preserved byte for
byte; clarify historical wording here, never edit the applied SQL.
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

The table lock is `SHARE ROW EXCLUSIVE` and covers only the 13-row insert.
Before releasing, confirm no writer holds `public.neighborhoods` and give the
release session bounded `lock_timeout` and `statement_timeout` before
executing the migration statement; verify the settings apply to the actual
migration connection. Never wait indefinitely behind an unrelated writer. This applies to a fresh environment; the development target
already has the migration, so its SQL is not rewritten.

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
This is a separate, authorization-sensitive operator action, not part of
`supabase db push`. Review its role, membership and audit behavior explicitly.
The development target already contains a provisional owner and imported
inventory. Do not rerun bootstrap or create a second profile to reconcile
it. Use an audited native identity cutover preserving the existing profile
UUID and rental relationships under SAN-1760 after real login verification.

### SAN-1777: import the 45 rentals and 500 photo references

This repository is public. Never commit actual apartment descriptions, original
owner references, source URLs, storage paths, or photo bytes. Keep the reviewed
payload directory in protected operator storage (directory 0700, files 0600)
with `apartments.json`, `images.json`, `rental_photos.csv` and the original
reconciliation evidence. The renderer and staging tool pin exact SHA-256
digests. Changed inputs require explicit review and new digests.

One central MDE development owner manages all 45 rentals; the original
landlord/source history stays in restricted evidence. The import requires
the exact verified native issuer, subject, email, provisioning receipt,
agency partner, owner membership and non-revoked owner grant. It refuses
different existing rental ownership or changed rows. Twenty unmatched
location labels use an explicit pending-location reference, not an invented
barrio. The 14 missing coordinate pairs remain null. Preserve both suspected
duplicate rentals until the owner confirms they are the same property.

Use the reviewed release and verified TLS target, backup and separate restore
in [activation.md](activation.md). Provision the real native identity and run
the owner bootstrap first. From a protected shell (no tracing or saved
credential commands), set the connection/identity variables through the
approved operator mechanism. Verify the target against the runbook before
running any SQL. Never pass the legacy database URL as the target.

```bash
set -o pipefail
# PAYLOAD_DIR is the restricted reviewed payload directory.
# Environment: LEGACY_SUPABASE_URL, LEGACY_SERVICE_ROLE_KEY,
# TARGET_SUPABASE_URL, TARGET_SERVICE_ROLE_KEY (injected securely).
python3 supabase/import/stage_rental_photos.py --manifest "$PAYLOAD_DIR/rental_photos.csv"
python3 supabase/import/stage_rental_photos.py --manifest "$PAYLOAD_DIR/rental_photos.csv" --apply --create-bucket

python3 supabase/import/render_rental_import.py apartments "$PAYLOAD_DIR/apartments.json" |
  psql -X "$TARGET_DATABASE_URL" -v owner_issuer="$OWNER_ISSUER" -v owner_subject="$OWNER_SUBJECT" -v owner_email="$OWNER_EMAIL"
python3 supabase/import/render_rental_import.py images "$PAYLOAD_DIR/images.json" |
  psql -X "$TARGET_DATABASE_URL" -v owner_issuer="$OWNER_ISSUER" -v owner_subject="$OWNER_SUBJECT" -v owner_email="$OWNER_EMAIL"
```

Do not save or print rendered SQL. Protect database logs as sensitive data.
Stage photos before inserting photo references: storage and SQL are separate
transactions. The tool validates exact source/target projects and private
bucket status, rejects conflicting bytes instead of overwriting, verifies
every staged object via SHA-256 readback, and never deletes any object. The
SQL guard verifies storage catalog presence, not actual byte integrity;
both steps are necessary. Photo serving/signed URLs remain SAN-1769.

Expected: 45 apartments, one owner, 25 canonical locations and 20 pending,
13 canonical neighborhoods + one pending reference, 7 sources, 500 ordered
photo references for 24 apartments, 21 without normalized photos, 14 without
coordinates. Duplicate provider search page URLs are removed from listing URL
fields but retained in the restricted source evidence. No legacy leads,
showings, roles or credentials are copied.

```bash
python3 supabase/probes/test_rental_import_safety.py
bash supabase/probes/run_rentals_local.sh "$PAYLOAD_DIR"
```

The first command is suitable for public CI using synthetic inputs and mocked
storage requests. The second requires the protected real payload and runs
against disposable PostgreSQL with a synthetic native owner and simulated
storage metadata. It is not a hosted import or proof of application photo
serving. Keep real payloads out of CI logs and public artifacts.
