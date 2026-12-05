# Activate the first MDE business schema in development

Owner: SAN-1761 / SAN-1763. This is schema-only activation, not public launch,
data import, a native OpenBot migration or a runtime credential grant.

## Exact release package

Use Supabase CLI 3.2.0, PostgreSQL 17, and the declarative files in
`supabase/schemas/`. The two reviewed migrations from PR #17 have been moved
byte-for-byte into `supabase/migrations/`. The existing applied baseline must
not be edited, renumbered or replayed. The role prerequisite creates four
NOLOGIN, NOINHERIT, NOBYPASSRLS roles and a restricted schema. The generated
second migration creates 12 public and three private tables, functions,
indexes and policies; transfers the profile function to its restricted
owner; and revokes the temporary schema CREATE permission. No runtime login
or issuer binding is provisioned. Release the two files together and in
order; if the second fails, stop and investigate the actual ledger/ACL state.

## Technical release checks

1. Confirm the reviewed activation PR and exact main revision. Compare the
   migrated files to PR #17 merge 1393ba51; retain their original timestamps.
   Run the existing three disposable runners. The Supabase runner now verifies
   baseline-only reset, exact pending CLI dry-run, incremental migration up,
   exact ledger, repeated dry-run with no pending files, clean reset, RLS/seed,
   generated types, advisors and declarative zero drift.
2. Verify target through the authenticated Supabase management API: project
   `gczueoawsjyockieqqqg` (mdeai open). Read-only catalog: zero public tables,
   no preexisting mde capability roles, original security ledger only,
   no existing private business schema. Compare Auth/Storage counts. Never
   select the legacy project or OpenBot operational DATABASE_URL.
3. Obtain a verified backup of this actual target and restore it on separate
   disposable infrastructure; compare the ledger, user schema/data, security
   defaults and relevant managed configuration. The local synthetic restore
   is useful regression evidence but not a managed hosted backup. Record
   backup artifact/access controls, restoration evidence, recovery owner and
   plan. Never restore over the hosted target to test recovery. Do not create
   paid infrastructure without explicit cost authorization.
4. Use a single authorized release operator with an authenticated CLI and
   approved secret-store credentials. For IPv4-only workstations use the
   **session** pooler from the exact target's Dashboard Connect panel, not a
   guessed hostname or transaction-pooling DSN. Validate the ref in the
   direct hostname or pooler username and require TLS with verified server
   certificate. Do not reuse runtime credentials or log connection strings.
   For the verified IPv4 session-pooler path, set `PGPASSWORD` from the
   local secret store for the duration of the release command only, and use a
   password-free URI containing the project-specific username and verified
   TLS options. Download the Supabase root CA from the target Database
   Settings / SSL Configuration. Use `sslmode=verify-full` and
   `sslrootcert` pointing to that trusted CA. Do not print the connection
   secret or disable verification. Keep CLI 3.2.0 and explicit target on
   every remote command. Obtain
   independent security/release review before applying.

## CLI commands (approved release operator only)

Use a clean checkout of the reviewed activation PR after merge. Choose one
connection path below and use the same explicit target for preflight, apply
and readback. CLI 3.2.0 accepts `--remote=<ref|branch|url>` on both
`migration list` and `db push`; use `--remote="$POOLER_URI"` for a
database URI, not `--db-url` or an implicit linked target.

### Direct connection (IPv6)

```bash
supabase --version
supabase migration list --remote=gczueoawsjyockieqqqg
supabase db push --remote=gczueoawsjyockieqqqg --dry-run --skip-vault
```

### Session pooler (IPv4)

Use this path on the IPv4-only release workstation. Set `POOLER_URI` to the
verified, password-free URI from the exact target's Connect panel, with
`sslmode=verify-full` and the trusted Supabase CA path. The username must
contain the target project ref, the port must be 5432, and the database must
be postgres. The following example uses the verified pooler hostname; replace
the certificate path with the absolute, URL-encoded path to the downloaded
CA. Supply `PGPASSWORD` securely from the secret store before executing
these commands; never include it in the URI, shell history or logs.

```bash
POOLER_URI='postgresql://postgres.gczueoawsjyockieqqqg@aws-2-us-east-1.pooler.supabase.com:5432/postgres?sslmode=verify-full&sslrootcert=/absolute/path/to/supabase-prod-ca-2021.crt'
supabase --version
supabase migration list --remote="$POOLER_URI"
supabase db push --remote="$POOLER_URI" --dry-run --skip-vault
```

Confirm the dry-run lists exactly
`20261202041647_mde_business_roles.sql` and
`20261202041853_mde_core_schema.sql`, in that order. Stop on any missing,
extra or reordered migration. Recheck the remote ledger and backup
immediately before the sole release writer applies. Run only the block
matching the verified preflight connection path.

Direct connection:

```bash
supabase db push --remote=gczueoawsjyockieqqqg --skip-vault
supabase migration list --remote=gczueoawsjyockieqqqg
supabase db push --remote=gczueoawsjyockieqqqg --dry-run --skip-vault
```

Session pooler (reuse the same verified URI and protected environment):

```bash
supabase db push --remote="$POOLER_URI" --skip-vault
supabase migration list --remote="$POOLER_URI"
supabase db push --remote="$POOLER_URI" --dry-run --skip-vault
unset PGPASSWORD
```

Verify the final ledger contains the original baseline and both new
versions, and the repeat dry-run reports no pending migrations.

Use the CLI confirmation, not blanket --yes. Do not use --include-all,
--include-roles, --include-seed, migration repair, remote reset, direct
SQL-editor DDL or a separate MCP migration writer. If connectivity or
authorization is unavailable, stop; never skip the checks or create a
replacement ledger timestamp. Keep legacy migrations and Railway volumes
untouched. No direct access for application users until SAN-1760 verifies
trusted actor isolation.

## Readback and recovery

Use read-only catalog queries, not synthetic write probes on hosted. Expect
the original baseline and exactly two new ledger receipts, 12 public
business tables with RLS and three private support tables with RLS, expected
constraints/indexes/ACLs, restricted function owner and no lingering CREATE
permission, no runtime login, no imported records. Compare catalog
fingerprints against disposable rehearsal and run hosted security/performance
advisors. Confirm legacy ledger unchanged. For isolated hosted development
activation, a verifier independent of the release operator must check and
record the authorized target, exact revision, ledger, catalog/ACL readback,
and advisor evidence before activation is declared complete. On failure,
record exact applied versions, error and ACL state; stop further deployment,
retain the backup and use a reviewed forward repair or approved recovery. Never blindly
rerun, delete ledger receipts, drop business objects or restore live without
a verified recovery plan.

## SAN-1761 runtime login, profile separation and revocation

The SAN-1761 package adds `20261205180000_mde_business_runtime_roles.sql` and
`20261205232029_add_viewing_transaction.sql` after the existing ledger. It
creates `mde_business_writer` (NOLOGIN, NOINHERIT, NOBYPASSRLS) and
`mde_business_login` (LOGIN, NOINHERIT, NOBYPASSRLS) with **no password**. No
runtime login is provisioned by a migration and no credential belongs in Git.

### Two separate credentials

| Credential | May do | Must not do |
| --- | --- | --- |
| `mde_profile_login` (existing profile runtime) | execute `mde_private.ensure_profile` only | touch business tables, call viewing functions |
| `mde_business_login` (new business runtime) | `SET` the two reader roles; execute `mde_private.request_viewing` | `SET mde_business_writer`; read tables directly; execute profile functions |

Never reuse one DSN for both services, never grant the writer role to a login,
and never store either password in a migration, compose file, log or shell
history. `run_viewing_local.sh` asserts the login attributes and that it holds
exactly the two reader memberships.

### Provisioning

1. Set the password through an interactive `\password` prompt or an approved
   secret-store step that does not write the literal into a logged statement.
2. Store it in 1Password and inject it into the private Mastra service as
   `MDE_BUSINESS_DATABASE_URL`; nothing else uses it.
3. Verify with read-only catalog queries: `rolcanlogin`, `not rolinherit`,
   `not rolbypassrls`, exactly `mde_rental_reader` and `mde_business_reader`
   memberships with `SET TRUE`, and **no** `mde_business_writer` membership.
4. Verify the writer is owned by no login and can only be reached through the
   definer function (`has_function_privilege` checks).

### Revocation

`ALTER ROLE ... NOLOGIN` prevents new connections but does **not** terminate
sessions that already exist. The complete procedure is:

```sql
alter role mde_business_login nologin;
select pg_terminate_backend(pid)
from pg_stat_activity
where usename = 'mde_business_login' and pid <> pg_backend_pid();
-- rotate or clear the password, then remove the Railway variable and redeploy.
```

Verify afterwards: a new connection is refused, the terminated session's next
query fails, `pg_stat_activity` has no row for the login, and committed
business rows are unchanged. Re-enabling requires a new password, a reviewed
change and the same attribute checks.

`bash supabase/probes/run_viewing_local.sh` exercises NOLOGIN, termination and
the zero-session assertion on the disposable database.

This section supersedes the earlier "exactly two new ledger receipts" count
for the SAN-1761 package: the hosted target must first reconcile the missing
`20261202202718` receipt under SAN-1763, then add these two versions.

References: [Supabase database migrations](https://supabase.com/docs/guides/deployment/database-migrations),
[declarative schemas](https://supabase.com/docs/guides/local-development/declarative-database-schemas),
[database backups](https://supabase.com/docs/guides/platform/backups),
[CLI migration creation guidance](https://supabase.com/docs/guides/ai-tools/ai-prompts/database-create-migration).
