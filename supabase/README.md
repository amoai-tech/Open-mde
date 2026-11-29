# MDE business database migrations

This directory is the **Open-mde owner of new shared MDE business database migrations** starting with SAN-1718. It is not the embedded OpenBot PostgreSQL database or the new Mastra operational store. Both applications continue to use the existing canonical Supabase project, Auth, RLS and data. Do not copy customer data or create a second database.

## Historical cutover

The prior 260 migrations remain at the immutable legacy repository revision recorded in `legacy-history.json`. The file records filenames, Git blob hashes and the observed hosted migration ledger; all 260 version/name pairs matched exactly at transfer. The last historical version is 20261122193000. Historical SQL is referenced, not copied into this repo. Do not edit, renumber, replay, or repair applied history.

The first new migration, `20261129031604_san1718_atomic_hybrid_projection.sql`, was transferred byte-for-byte from [legacy PR #958](https://github.com/amoai-tech/mdeai/pull/958) to [Open-mde PR #3](https://github.com/amoai-tech/Open-mde/pull/3). Keep that version unchanged; close the old PR as superseded. The legacy application's migration history remains readable and its runtime/API compatibility remains mandatory.

New shared business SQL belongs here. Legacy maintenance must coordinate any necessary schema change here first; do not author or apply the same version in both repos. The existing legacy deployment workflow is not modified by this transfer. Do not run its migration push against the shared project after cutover; if another migration has appeared in the legacy repo or live ledger, stop and reconcile with the owner before releasing. No automatic migration runner is enabled.

## Release preparation (no database writes)

This is an incremental directory, **not a standalone Supabase CLI project**. No linked config, database credentials, or migration application script is included. Never run a reset/push/repair from the incomplete tree or point OpenBot's startup migrations here.

1. Fetch both repos and verify reviewed clean main revisions. Ensure the legacy main contains exactly the pinned migration files and bytes, and no competing migration PR is being released.
2. Obtain the target's ledger using an authorized **read-only** query: `select version, name from supabase_migrations.schema_migrations order by version;`. Save the JSON array privately outside the checkout. Verify the target is the canonical MDE business project, never Fintech or OpenBot storage.
3. Run `bun scripts/prepare-mde-business-migrations.ts <legacy-checkout> <ledger.json>` from the reviewed Open-mde checkout. It validates the historical Git blobs, rejects unknown, missing, renamed, duplicate or out-of-order ledger entries, rejects duplicate versions and untracked/dirty new migrations, and creates a private temporary complete migration tree with a minimal unlinked Supabase config. It does not contact or change the database. Inspect the exact pending list. If all versions are already recorded, do not reapply.
4. With the installed CLI version, explicitly select the canonical project and the staged directory using the supported `--workdir` and target flags. For CLI 3.2.0 the documented commands are `supabase --workdir <staging-directory> migration list --remote=<approved-project-ref>` and `supabase --workdir <staging-directory> db push --remote=<approved-project-ref> --dry-run --skip-vault`. Verify the dry-run equals the pending list, and recheck live history immediately before any authorized release. Never use include-all, seed, role, vault, reset or repair shortcuts. No raw credentials in shell history or logs.
5. Only after the reviewed migration is merged, target/ledger verified, backup and restore/recovery plan proven, and the owner authorizes the release, use the existing Supabase CLI migration mechanism on the staged tree. Serialize all shared-project migration releases. Supabase records the original version in its existing ledger. Verify it is recorded once, new authenticated RPCs work, anonymous/private access is denied, legacy calls remain compatible. Re-run the preparation check against the refreshed ledger: no pending work for an applied migration. Remove only the generated temporary staging directory.

This is a release-safety boundary, not a business approval gate. Local development and rollback-only tests continue without live mutation. If the ledger cannot be reconciled, do not manufacture migration rows. Use a reviewed forward correction when necessary.

## Tests

Run `bun test tests/mde-business-migrations.test.ts tests/mde-data.test.ts`. SQL regression: apply the migration and run `tests/database/san1718_atomic_hybrid_projection_test.sql` in a rollback-only transaction on an authorized local MDE Supabase database with pgTAP and the existing schema. Strip the test's outer BEGIN/ROLLBACK when wrapping it together with the migration in one transaction. Use `psql -X -v ON_ERROR_STOP=1`; treat any pgTAP "not ok" as failure. Repeat the pinned legacy SAN-1305 hybrid search regression from `supabase/tests/database/san1305_fts_hybrid_search_test.sql` at the historical revision. Never run these synthetic fixture tests on the live project.

See [Supabase migrations](https://supabase.com/docs/guides/deployment/database-migrations), [CLI reference](https://supabase.com/docs/reference/cli/introduction), and [OpenBot compatibility rules](../docs/api-and-migrations.md).
