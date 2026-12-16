# Activate the MDE business schema in development

Owner: SAN-1761 / SAN-1763. This is schema-only activation, not public launch,
data import, a native OpenBot migration or a runtime credential grant.

**Release 1 (SAN-1763 ACL reconciliation, already released):** the
fourteen-receipt predecessor ends at
`20261207164000_add_actor_resolver_login.sql`. Recover those five historical
files verbatim; do not apply them again or repair valid history receipts.
The only expected pending file for this slice is
`20261208051203_restrict_profile_runtime_resolver.sql`.
For this stage only, use a separate clean release worktree under
`/home/sk/mde-open-wt/` pinned to the merged PR #85 commit
[`b1905696e3d54ba20ef44e902a1b9d04bb75a382`](https://github.com/amoai-tech/Open-mde/commit/b1905696e3d54ba20ef44e902a1b9d04bb75a382).
Its migration directory contains exactly fifteen files, ending with
`20261208051203`; neither owner-isolation migration is present. Verify
these paths before any remote command. Do not use the seventeen-file
checkout for the first-stage dry run or zero-pending check.

For a target already at fifteen receipts, verify this predecessor against
that same pinned release checkout (zero pending) and skip the first-stage
apply. Never replay a valid receipt. All six-/nine-receipt instructions
below are historical evidence, not a release plan for the current target.

Before release, use the verified session-pooler URI and existing protected
operator procedure below. Compare all fourteen versions and stored SQL to
the reviewed files, inspect actual effective grants, and require a dry run
listing only the one corrective file. Review the existing backup/recovery
evidence and independent verifier result. After applying the reviewed file,
require exactly fifteen receipts, no pending migrations, unchanged business
record counts (account for legitimate concurrent writes), profile runtime
EXECUTE only on ensure_profile, and resolver capability EXECUTE only on
resolve_profile_actor. Confirm the corrective function is the plpgsql body
that sets and clears the actor settings transaction-locally, and the profile
SELECT policy has no native-issuer disjunct. Verify private profile readiness on Railway with its
actual restricted connection. Do not enable profile sync or change routing
here; SAN-1816 owns the separate public route. Do not run disposable SQL
probes against hosted. A merge does not authorize or perform activation.

## Next release: resolver owner isolation (PR 2, after ACL correction)

Complete or verify Release 1 using its pinned fifteen-file checkout above.
Only after the fifteen-receipt and zero-pending checks pass there, switch
to the clean reviewed PR #86 merge revision, containing exactly the
seventeen migration files. Use the same verified target and operator.
Require the reviewed fifteen-receipt predecessor through
`20261208051203` before applying the next two files in order. Confirm a
dry run lists only `20261208073613_actor_resolver_owner_role.sql` and
`20261208073713_isolate_actor_resolver_owner.sql`. The first establishes
a restricted owner, the second changes the function owner and policies.
Require the existing resolver owner to be mde_profile_writer and the managed
operator to have SET privilege; do not assume superuser access.
If the second fails, preserve the first receipt; diagnose and retry only
the pending migration after review. Do not revert or rewrite applied
history. Verify seventeen receipts, zero pending migrations, the resolver
owner's three-column read-only grant and absence of runtime membership
or schema CREATE. Verify the profile writer's SELECT/INSERT/UPDATE
remain actor-scoped, the resolver owner can see only the native issuer and
current transaction-local subject, resolver output is unchanged, and
provisioning readiness succeeds.
No secrets, customer records or runtime configuration should change.
Retain existing recovery and independent verification requirements.

## Exact release package

Historical baseline (already applied): use Supabase CLI 3.2.0, PostgreSQL 17, and the declarative files in
`supabase/schemas/`. The two reviewed migrations from PR #17 have been moved
byte-for-byte into `supabase/migrations/`. The existing applied baseline must
not be edited, renumbered or replayed. The role prerequisite creates four
NOLOGIN, NOINHERIT, NOBYPASSRLS roles and a restricted schema. The generated
second migration creates 12 public and three private tables, functions,
indexes and policies; transfers the profile function to its restricted
owner; and revokes the temporary schema CREATE permission. No runtime login
or issuer binding is provisioned. The original release applied those two files together and in order. Do not
reapply them to the current target.

## Technical release checks

1. Confirm the reviewed activation PR and exact main revision. Compare the
   migrated files to PR #17 merge 1393ba51; retain their original timestamps.
   Run the existing three disposable runners. The Supabase runner now verifies
   baseline-only reset, exact pending CLI dry-run, incremental migration up,
   exact ledger, repeated dry-run with no pending files, clean reset, RLS/seed,
   generated types, advisors and declarative zero drift.
2. Verify target through the authenticated Supabase management API: project
   `gczueoawsjyockieqqqg` (mdeai open). For the historical initial release,
   the target was empty. For the applicable SAN-1763 stage, require the exact
   predecessor and checkout specified above and check existing business tables,
   roles, Auth/Storage counts and actual schema. Never select the legacy
   project or OpenBot operational DATABASE_URL.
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

Use the clean, stage-specific reviewed checkout specified above. For
SAN-1763 use the verified session-pooler URI throughout preflight,
apply and readback. The history-repair sequence and direct-connection
example below are historical only. CLI 3.2.0 accepts
`--remote=<ref|branch|url>` on both
`migration list` and `db push`; use `--remote="$POOLER_URI"` for a
database URI, not `--db-url` or an implicit linked target.

### Direct connection (IPv6; historical reference only)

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

### Historical SAN-1763 ledger reconciliation (already completed; do not rerun)

The initial activation required the two original business-role/core-schema
files. That activation has already happened. Do not replay those files.

Starting ledger verified on 2026-12-06 (UTC):

- 20261130205557
- 20261202041647
- 20261202041853
- 20261202071232
- 20261202194111
- 20261202194604

Two historical receipts have different timestamps from their canonical files:

| Hosted receipt | Canonical file version | Evidence |
| --- | --- | --- |
| 20261202194604 | 20261202144000 | Stored SQL matches repository SQL after removing comments/normalizing whitespace; updated_at grant present |
| 20261202194111 | 20261202144500 | Stored SQL matches repository SQL after removing comments/normalizing whitespace |
| absent | 20261202202718 | Function definition matches after normalization, owner/ACL/security unchanged; apply normally rather than mark applied without executing |

This exception is limited to the two exact aliases, not blanket history
repair. Keep applied migration files immutable. Before any hosted change,
verify current main and exact file contents, check the six-receipt baseline and the two alias statements
against the reviewed mapping, recheck the full catalog and take a fresh
verified backup. Preserve original receipts (including statements), roles,
data and recovery instructions in restricted storage outside Git. Compare
Storage object recovery coverage separately: a SQL dump restores metadata,
not image bytes. Confirm authorized release operator and independent
verification; stop if any baseline, backup or permission differs. Do not
run simultaneous release writers.

Rehearse the following CLI 3.2.0 sequence on the isolated restored database
first, with an explicitly verified clone URI and disposable credentials.
After review and authorization, use the verified hosted session-pooler
`POOLER_URI` and locally injected `PGPASSWORD` for the same sequence.
Do not log secrets or enable shell tracing. The commands below are for the
authorized hosted operator only after those prerequisites; do not use
`--yes` to bypass hosted confirmation.

Run the read-only preflight separately:

```bash
supabase migration list --remote="$POOLER_URI"
```

A successful list command does not validate its contents. Stop unless the
operator has compared the remote versions with all six starting receipts
above and verified the alias statements. Only then run the repair chain:

```bash
supabase migration repair 20261202144000 20261202144500 --status applied --remote="$POOLER_URI" &&
supabase migration repair 20261202194111 20261202194604 --status reverted --remote="$POOLER_URI" &&
supabase migration list --remote="$POOLER_URI" &&
supabase db push --remote="$POOLER_URI" --dry-run --skip-vault
```

After history repair, require exactly six canonical receipts (the first
four above, then 20261202144000 and 20261202144500). The only pending files,
in order, must be:

- `20261202202718_reconcile_rental_search_schema.sql`
- `20261205180000_mde_business_runtime_roles.sql`
- `20261206003353_add_viewing_transaction.sql`

Apply the first of these normally so the generated function definition and
receipt agree with Git. Stop on any missing, extra or reordered migration.
Record canonical receipts first. Removing aliases first would leave four
receipts if interrupted, making previously executed SQL appear pending.
Adding canonical receipts first leaves eight receipts if interrupted; CLI
3.2.0 rejects an ordinary push dry run because the two alias receipts have
no matching local files. The chained commands stop on a nonzero exit.
If the first repair fails or is declined, do not attempt the second.
If the second fails after the first succeeds, stop, retain both canonical
receipts and inspect the exact ledger against the preserved original
receipts. After independent verification of the eight-receipt state and
the original alias statements, resume only the reviewed alias removal.
For any other state, use an independently reviewed forward correction or
recovery plan. Never replay historical SQL, bypass the mismatch with
--include-all, blindly repeat the full sequence, or allow another writer.

#### Actual restored-target rehearsal (2026-12-06 UTC)

At main revision `212332a759d6b487cbbdf75099e0f55587713aee`, a local
PostgreSQL 17.12 restore of the actual development target was made from
a custom-format dump (1,148,251 bytes, checksum verified) and global roles
backup (passwords excluded). The backup and raw logs remain in restricted
local operator storage, not Git. The restore used a disposable Supabase
PostgreSQL image and reconstructed managed role grants, event-trigger
ownership and database owner/ACL locally; any temporary local superuser
permission was removed before applying migrations. The CLI rehearsal used
an isolated internal Docker network with no published ports and a disposable
password. The initial rehearsal used the reverse repair order; review
identified its unsafe interruption window. A fresh restored-target rehearsal with CLI
3.2.0 verified the corrected canonical-first order: a deliberately failed
first repair skipped alias removal via shell chaining and preserved all six
original receipts. With eight receipts after adding canonical versions,
the ordinary push dry run failed on both unmatched aliases and left the
ledger unchanged. Removing aliases then produced the exact three-file dry
run; normal apply and repeat dry run passed. No hosted database mutation
was performed.

Readback: nine canonical receipts; 45 apartments, three profiles and 500
Storage metadata rows preserved; 12 public and four private RLS tables;
six required functions; exactly one non-inherited rental-reader membership
for the business login; no direct profile or signing-key read; two matching
furnished Laureles rentals and one detail result. Earlier restore-only
probe denied an invalid actor token. This is rehearsal evidence, not hosted
activation, Storage bytes backup, a full authenticated booking journey or
independent acceptance. Refresh the evidence before hosted activation.

Official versioned CLI reference:
[Supabase CLI 3.2.0 migration repair](https://github.com/supabase/cli/blob/v3.2.0/apps/cli/docs/supabase/migration/repair.md).

### Apply the exact reviewed pending files

Do not switch connection paths. Recheck the backup, canonical six-receipt
ledger and exact three-file dry-run immediately before applying.

Session pooler (reuse the same verified URI and protected environment):

```bash
release_status=0
supabase db push --remote="$POOLER_URI" --skip-vault &&
supabase migration list --remote="$POOLER_URI" &&
supabase db push --remote="$POOLER_URI" --dry-run --skip-vault ||
  release_status=$?
unset PGPASSWORD
(exit "$release_status")
```

The chain preserves a nonzero status and clears `PGPASSWORD` on success
or ordinary command failure. A nonzero result means stop and investigate.
If the procedure is interrupted, close the protected release shell or
clear its credential before continuing.
Verify the final ledger contains exactly nine canonical receipts: the six
reconciled versions, the normally applied reconciliation migration and the
two runtime package migrations. The repeat dry-run must report no pending
migrations. The runtime login is created passwordless by the package;
it must not appear with a password or with a private table grant.

Use the CLI confirmation, not blanket --yes. Do not use --include-all,
--include-roles, --include-seed, any migration repair outside the reviewed
SAN-1763 exception above, remote reset, direct SQL-editor DDL or a separate
MCP migration writer. If connectivity or authorization is unavailable, stop; never skip the checks or create a
replacement ledger timestamp. Keep legacy migrations and Railway volumes
untouched. No direct access for application users until SAN-1760 verifies
trusted actor isolation.

## Readback and recovery

Use read-only catalog queries, not synthetic write probes on hosted. For the
original release expect the baseline and two new ledger receipts, no runtime
login and no imported records. For the current SAN-1763/SAN-1761 package
expect nine canonical receipts, the passwordless `mde_business_login` with exactly one `mde_rental_reader`
membership, no direct table grant, the actor-token key table with no login
access, 12 public business tables with RLS and four private support tables
with RLS (including `actor_token_keys`), expected constraints/indexes/ACLs,
restricted function owners (writer, token verifier and listing resolver),
resolver-only column grants and RLS policies, and no lingering CREATE
permission. Use the resolver readback below. Compare catalog
fingerprints against disposable rehearsal and run hosted security/performance
advisors. Confirm legacy ledger unchanged. For isolated hosted development
activation, a verifier independent of the release operator must check and
record the authorized target, exact revision, ledger, catalog/ACL readback,
and advisor evidence before activation is declared complete. On failure,
record exact applied versions, error and ACL state; stop further deployment,
retain the backup and use a reviewed forward repair or approved recovery. Never blindly
rerun, delete ledger receipts, drop business objects or restore live without
a verified recovery plan.

## SAN-1761 runtime login, actor token and revocation

The SAN-1761 package adds `20261205180000_mde_business_runtime_roles.sql` and
`20261206003353_add_viewing_transaction.sql` after the existing ledger. It
creates `mde_business_writer`, `mde_token_verifier` and
`mde_listing_resolver` (all NOLOGIN, NOINHERIT, NOBYPASSRLS) and `mde_business_login` (LOGIN, NOINHERIT, NOBYPASSRLS) with **no
password**. No runtime login is provisioned by a migration and no credential
belongs in Git.

### Restricted roles and two database credentials

| Role | May do | Must not do |
| --- | --- | --- |
| `mde_profile_login` (existing profile runtime) | execute `mde_private.ensure_profile` only | touch business tables, call viewing functions |
| `mde_business_login` (new business runtime) | `SET mde_rental_reader` for public inventory; execute `request_viewing` and `list_my_viewings` with an actor token | `SET` any private reader or the writer; read private tables directly; execute profile functions |
| `mde_business_writer` (transaction owner) | own and run viewing functions; execute the verifier and resolver | log in; read the signing secret, `user_roles` or other role assignments; assume the resolver |
| `mde_listing_resolver` (lookup owner) | own `resolve_listing_broker(uuid)`; read the apartment/landlord join columns and the active-role columns needed for assignment | log in; write business data; read signing keys; retain schema CREATE |
| `mde_token_verifier` (key owner) | own and run `verify_actor_token`; read only the signing secret | log in; be a member of a runtime login or the writer; own business tables |

The login has exactly **one** membership (`mde_rental_reader`, `SET`, no
`ADMIN`), no table grants, no object ownership and no password on first creation.
Reapplying role DDL preserves existing LOGIN/NOLOGIN and credentials; only the
authorized operator re-enables a revoked login after rotating its credential. The writer is
not settable by the login. The token verifier and listing resolver are also
not settable by the login. `run_viewing_local.sh` asserts this boundary.

### Listing resolver permissions

The private SECURITY DEFINER function
`mde_private.resolve_listing_broker(uuid)` runs as `mde_listing_resolver`, not
as the migration superuser. Its empty search path and apartment-ID predicate
restrict the lookup to one listing and its assigned broker. The resolver has
USAGE on `mde_private`, no lingering CREATE, no inherited role memberships,
and only postgres may hold membership in it (SET TRUE, INHERIT FALSE).
Its SELECT policies are `apartments_listing_resolver` on `public.apartments`,
`landlord_profiles_listing_resolver` on `public.landlord_profiles`, and
`user_roles_listing_resolver` on `public.user_roles`; all are FOR SELECT TO
the resolver with USING (true). Its column SELECT grants are exactly eight:
apartments(id, landlord_id), landlord_profiles(id, user_id), and
user_roles(expires_at, revoked_at, role, user_id). The writer can execute the
resolver, but neither PUBLIC nor the runtime login can execute it directly.
The writer cannot assume the resolver role and has no `user_roles` grant.

For hosted readback, run these read-only queries and compare the results to
the reviewed disposable rehearsal (no signing keys or passwords are read):

```sql
select rolname, rolcanlogin, rolinherit, rolbypassrls, rolsuper,
       rolcreatedb, rolcreaterole, rolreplication
from pg_roles where rolname = 'mde_listing_resolver';
select member.rolname as member, m.set_option, m.inherit_option
from pg_auth_members m join pg_roles member on member.oid = m.member
where m.roleid = 'mde_listing_resolver'::regrole;
select pg_has_role('mde_business_login', 'mde_listing_resolver', 'MEMBER') as login_member,
       pg_has_role('mde_business_writer', 'mde_listing_resolver', 'MEMBER') as writer_member,
       has_schema_privilege('mde_listing_resolver', 'mde_private', 'USAGE') as schema_usage,
       has_schema_privilege('mde_listing_resolver', 'mde_private', 'CREATE') as schema_create;
select proowner::regrole as owner, prosecdef, proconfig,
       has_function_privilege('mde_business_writer', oid, 'EXECUTE') as writer_execute,
       has_function_privilege('mde_business_login', oid, 'EXECUTE') as login_execute,
       exists (select 1 from aclexplode(coalesce(proacl, acldefault('f', proowner))) a
               where a.grantee = 0 and a.privilege_type = 'EXECUTE') as public_execute
from pg_proc where oid = 'mde_private.resolve_listing_broker(uuid)'::regprocedure;
select table_name, column_name, privilege_type
from information_schema.column_privileges
where grantee = 'mde_listing_resolver' and table_schema = 'public'
order by table_name, column_name;
select tablename, policyname, roles, cmd, qual
from pg_policies where schemaname = 'public'
  and 'mde_listing_resolver' = any(roles) order by tablename;
```

Expect one non-login, non-inheriting, non-privileged role; only postgres
as its member; both login_member and writer_member false; schema_usage true
and schema_create false. The resolver must own the definer function with
an empty search path; writer_execute true, login_execute and public_execute
false. Expect exactly eight SELECT column grants (apartments 2,
landlord_profiles 2, user_roles 4) and three SELECT policies
(apartments, landlord_profiles, user_roles) as listed above. Verify the
resolver has no membership in other roles and no table-wide or write grants,
and that the writer has no `user_roles` column SELECT.

### Actor token

The database no longer trusts a caller-set UUID. A trusted service verifies the
native session, mints a short-lived token, and the database verifies it:

```
token   = hex(payload_json) + "." + hex(hmac_sha256(data=hex_payload_json, key=secret))
payload = {sub: profile_id, aud: "mde-mastra", iss: "mde-profile", iat: epoch, exp: epoch}
```

- `mde_private.verify_actor_token` is `SECURITY DEFINER`, owned by the non-login
  `mde_token_verifier`, with an empty search path. It checks the HMAC,
  `aud`, `iss`, `iat`/`exp` and the 60-second maximum lifetime, then returns
  `sub`; `mde_business_writer` is the only runtime caller with EXECUTE, and the
  owning `mde_token_verifier` also has it. A missing key raises `MDE06`
  (an operational fault), not `28000`.
- The HMAC key lives in `mde_private.actor_token_keys` and in the trusted service
  as `MDE_ACTOR_TOKEN_KEY`. Only `mde_token_verifier` has SELECT on the `secret`
  column and a matching RLS policy; the business writer and runtime logins are
  denied. `postgres`, the migration owner, can `SET ROLE mde_token_verifier` by
  design. The same 32–256 character secret must be provisioned in both places;
  never commit it.
- pgcrypto's argument order is `hmac(data, key, type)`; the verifier passes
  `data=hex_payload` and `key=secret`. The notation above is key/message, not
  SQL argument order. The verifier bounds the token at 4096 characters, requires a 64-character hex
  signature decoding to exactly 32 bytes, and compares all 32 bytes with a
  fixed-length XOR fold (no early exit). `iat`/`exp` use `clock_timestamp()`; an
  `exp - iat` above 60 seconds, an `iat` more than 5 seconds ahead (bounded clock skew), or an expired `exp` is rejected.
- `request_viewing` hashes with `pg_catalog.sha256(bytea)`; no
  `extensions.sha256` or pgcrypto dependency is used for the payload hash.
- `request_viewing` and `list_my_viewings` take the token, verify it, and set
  the actor scope themselves. A forged, expired or missing token is `28000`;
  a caller-set `mde.business_actor_id` cannot grant access to a private table.
- Keep `exp - iat` at 60 seconds or less and mint per operation so a revoked
  native session cannot mint another token; previously issued tokens expire
  within their bounded lifetime. A far-future `exp` is rejected.

### Provisioning

1. If previously disabled, rotate the credential and explicitly restore LOGIN
   only when authorized. Set the login password through an interactive `\password` prompt or an
   approved secret-store step that does not write the literal into a logged
   statement.
2. Store it in 1Password and inject it into the private Mastra service as
   `MDE_BUSINESS_DATABASE_URL`; nothing else uses it.
3. Insert the actor-token secret into the single `primary` row of
   `mde_private.actor_token_keys` and set the same value as
   `MDE_ACTOR_TOKEN_KEY` on the service; do not log either. Rotation updates
   that row and the service key together; the table rejects any other `id`, so
   there is no ambiguous second key.
4. Verify with read-only catalog queries: `rolcanlogin`, `not rolinherit`,
   `not rolbypassrls`, a provisioned password, exactly one `mde_rental_reader` membership
   with `SET TRUE` and no `ADMIN`, no table grants, and no `mde_business_writer`
   or `mde_token_verifier` or `mde_listing_resolver` membership. Confirm the writer owns
   `request_viewing`/`list_my_viewings`, `mde_token_verifier` owns
   `verify_actor_token`, and the writer has EXECUTE on the verifier but no SELECT
   on `actor_token_keys`. Confirm `mde_listing_resolver` owns
   `resolve_listing_broker(uuid)` and passes every resolver readback check above.

### Revocation

`ALTER ROLE ... NOLOGIN` prevents new connections but does **not** terminate
sessions that already exist. The complete procedure is:

```sql
alter role mde_business_login nologin;
select pg_terminate_backend(pid)
from pg_stat_activity
where usename = 'mde_business_login' and pid <> pg_backend_pid();
-- clear or rotate the password, remove MDE_BUSINESS_DATABASE_URL and
-- MDE_ACTOR_TOKEN_KEY from the service, then redeploy.
```

Verify afterwards: a new connection is refused, the terminated session's next
query fails, `pg_stat_activity` has no row for the login, and committed business
rows are unchanged. A token minted before revocation remains valid until its
`exp` (at most 60 seconds); the service stops minting after revocation, so calls
after that grace window fail. Immediate invalidation needs a native-session
check before every mint, not only a short TTL.

`bash supabase/probes/run_viewing_local.sh` exercises NOLOGIN, termination, the
zero-session assertion, forged/expired tokens and token-scoped reads on the
disposable database.

The current SAN-1763 release reconciles two historical timestamp aliases,
then applies `20261202202718` normally followed by the two SAN-1761 runtime
migrations, for nine canonical receipts total. Credential provisioning is
a separate reviewed operator step. See the SAN-1763 reconciliation procedure
above for the exact preflight, rehearsal, and recovery boundaries.

References: [Supabase database migrations](https://supabase.com/docs/guides/deployment/database-migrations),
[declarative schemas](https://supabase.com/docs/guides/local-development/declarative-database-schemas),
[database backups](https://supabase.com/docs/guides/platform/backups),
[CLI migration creation guidance](https://supabase.com/docs/guides/ai-tools/ai-prompts/database-create-migration).
