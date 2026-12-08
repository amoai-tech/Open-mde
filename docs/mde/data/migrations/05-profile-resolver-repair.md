# Five applied identity migrations — forensic findings and corrective sequence

[Migration repair index](README.md) · [Data index](../README.md) · [SAN-1763](https://linear.app/amo100/issue/SAN-1763)

**Evidence:** December 7, 2026 (Colombia). Source main `f690426c9`; PostgreSQL 17.12; Supabase CLI 3.2.0. Observed findings and proposed repairs are distinguished below. No hosted changes are authorized by this document.

## M10 — `20261207160000_add_actor_profile_resolver.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/1684e005efa11591498073e139948f6e851c24a5/supabase/migrations/20261207160000_add_actor_profile_resolver.sql)

**Intent and effect:** Adds SECURITY DEFINER resolve_profile_actor(text) returning only the UUID for the supplied subject under hard-coded mde-native-development issuer. Owner mde_profile_writer; PUBLIC denied; temporarily grants owner schema CREATE and revokes it after transfer. Grants EXECUTE to mde_profile_runtime.

**Confirmed defect (P0):** profile runtime is deliberately allowed exactly ensure_profile by `examples/mde/data/provision.ts` assertProfilePermissions. Extra resolver permission makes real readiness check fail. Hosted /ready was 503; local actual check failed after replay and passed after removing that grant. Synthetic profile runtime could resolve another subject via the additional callable function. This is excess capability, not proof an untrusted customer reached it.

**Correction A:** Revoke only obsolete runtime EXECUTE while preserving dedicated resolver capability (M14). Update declaration first, generate forward migration, execute as function owner via SET LOCAL ROLE under reviewed managed-operator ordering; no changes to original applied file. See correction sequence below.

```mermaid
flowchart TD
    A["mde_profile_runtime expects one RPC"] --> B["M10 grants resolve_profile_actor"]
    B --> C["Two callable RPCs"]
    C --> D["Readiness rejects extra privilege"]
    D --> E["HTTP 503"]
    B --> F["Shared definer owner"]
```


---

## M11 — `20261207161000_grant_profile_resolver_read.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/1684e005efa11591498073e139948f6e851c24a5/supabase/migrations/20261207161000_grant_profile_resolver_read.sql)

**Intent and effect:** Grants SELECT on id, identity_issuer and identity_subject to mde_profile_writer (these columns already occur in original core declaration). Adds a second permissive SELECT policy using true, enabling lookup across all profiles available to this internal owner.

**Finding:** Broad internal read scope and overlapping policies were unnecessary for a resolver; M12 and M13 supersede this policy. Existing profile writer is NOLOGIN, so do not describe this as direct anonymous or customer access. Revoke only newly unnecessary access, not columns needed for upsert.

**Correction B:** Restore original actor-scoped writer policy and give dedicated non-login lookup owner only needed columns; use a tested issuer/subject predicate. Preserve all applied files.

```mermaid
flowchart TD
    A["Resolver uses profile writer"] --> B["Column grant"]
    A --> C["Second policy USING true"]
    C --> D["Internal owner sees all rows"]
    D --> E["M12 narrows policy"]
```


---

## M12 — `20261207162000_scope_profile_resolver_policy.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/1684e005efa11591498073e139948f6e851c24a5/supabase/migrations/20261207162000_scope_profile_resolver_policy.sql)

**Intent and effect:** Replaces second policy with identity_issuer = mde-native-development. Limits lookup to native issuer, not to one subject for the internal owner.

**Finding:** Partial improvement; still two permissive SELECT policies, which PostgreSQL ORs. M13 replaces both. Hard-coded deployment issuer is acceptable only for this single development authority; future environment portability requires explicit trusted binding, not caller-provided issuer.

**Correction B:** Separate owner and issuer mapping; maintain actor-specific provisioning. Test same subject under different issuer and missing subject.

```mermaid
flowchart TD
    A["Broad second SELECT policy"] --> B["Filter to native issuer"]
    B --> C["All native subjects visible to writer"]
    C --> D["M13 consolidates OR policies"]
```


---

## M13 — `20261207163000_consolidate_profile_writer_select.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/1684e005efa11591498073e139948f6e851c24a5/supabase/migrations/20261207163000_consolidate_profile_writer_select.sql)

**Intent and effect:** Drops original and secondary SELECT policies; creates one policy with actor-specific predicate OR native issuer. Removes multiple permissive policy warning but retains broad native-issuer visibility. Removes original scalar SELECT wrappers around current_setting.

**Confirmed findings:** Live profile_writer_select has RLS initplan performance warning; disposable probe without actor context showed two synthetic native profiles visible to writer. Original INSERT/UPDATE policies still actor-scoped. This is wider internal read scope, not proven external exposure.

**Correction B:** Restore original actor-specific SELECT policy (including scalar SELECT wrappers); give resolver its own least-privileged definer owner and lookup policy. Test actual upsert and lookup; do not simply remove the OR before providing resolver policy, or lookups become NULL. If a new owner role is required, coordinate role declaration + prerequisite DDL using repository's cluster-role exception.

```mermaid
flowchart TD
    A["Actor-specific policy"] --> C["Combined OR policy"]
    B["Issuer-wide policy"] --> C
    C --> D["Writer can read all native subjects"]
    C --> E["Per-row current_setting warning"]
    D --> F["Separate owners and restore scoped policy"]
```


---

## M14 — `20261207164000_add_actor_resolver_login.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/1684e005efa11591498073e139948f6e851c24a5/supabase/migrations/20261207164000_add_actor_resolver_login.sql)

**Intent and effect:** Creates NOLOGIN mde_actor_resolver capability and NOINHERIT LOGIN mde_actor_resolver_login if absent; grants private schema USAGE and resolver EXECUTE; grants SET (not INHERIT) membership. Temporarily switches to profile writer for function grant. Does not remove M10 grant or change shared owner.

**Confirmed direction and gap:** Hosted resolver login has exactly the dedicated SET membership in catalog; capability can call lookup and cannot provision/read profile table directly. Login needs SET LOCAL ROLE; calling as bare login should fail. M14 checks existence but not hostile preexisting attributes, membership, ownership or direct grants, unlike M02/M08. Current observed flags are restricted; unsafe preexisting role is a migration replay risk, not a verified hosted compromise. Credential/pool connection and actual Mastra caller still unproven.

**Correction C:** Add explicit fail-closed role validation consistent with M08. Do not silently alter existing LOGIN state or password; test hostile role and memberships in disposable database. Keep one credential for lookup and avoid using provisioning credentials. Schema shadow requires cluster role definitions before grants.

```mermaid
flowchart TD
    A["Dedicated resolver login"] -->|SET LOCAL ROLE| B["Resolver capability"]
    B --> C["Resolve profile actor only"]
    D["Old profile runtime"] -.->|Obsolete grant remains| C
    C --> E["Shared writer owner"]
    F["Existing-role validation absent"] -.-> A
```


## Correct one behavior at a time

The earlier SAN-1763 audit recorded that the 20 hosted SQL statements for M10–M14 matched the original PR #78 files, now preserved byte-for-byte in an independent recovery commit after restoring terminators and normalizing blank lines/trailing whitespace, and that all fourteen files replayed successfully in disposable PostgreSQL. This documentation PR attributes those results to that audit; it does not repeat the comparison or replay. The current main ledger has nine files; the five exact versions must be restored to Git, not re-executed on hosted. See [release workflow](07-release-and-verification.md).

### A — Restore readiness first (P0)

All five historical files are now independently preserved in [recovery commit 1684e005e](https://github.com/amoai-tech/Open-mde/tree/1684e005efa11591498073e139948f6e851c24a5/supabase/migrations) on the existing SAN-1763 implementation branch. This is a **history-only checkpoint, not a mergeable schema repair**. The corrective SQL below is the portable specification. Generate the reviewed delta from the recovered history and corrected declarations with the existing strict runner; reuse a local candidate only if it matches, otherwise regenerate. No workstation-only file or timestamp is a dependency.

```sql
-- Apply through the reviewed migration runner, in a transaction.
SET LOCAL ROLE mde_profile_writer;
REVOKE EXECUTE ON FUNCTION mde_private.resolve_profile_actor(text)
FROM mde_profile_runtime;
RESET ROLE;
```

The managed postgres role has SET, not inherited ownership, on mde_profile_writer. A generated REVOKE ALL is equivalent only for this exact function privilege; inspect the diff and preserve the dedicated resolver grant. Confirm SET LOCAL ROLE executes inside the same transaction as the revoke and test the actual non-superuser migration operator, including reset on success and rollback on failure. At source main, [provision.ts lines 54–102](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/examples/mde/data/provision.ts#L54-L102) enumerates effective routine grants at lines 87–91 and throws at lines 100–102. Live recheck on December 8 UTC: runtime has ensure_profile AND resolve_profile_actor; dedicated resolver has resolve_profile_actor only; anon/authenticated have neither; operator SET=true, INHERIT/USAGE=false. The actual readiness function failed before targeted revocation and passed afterward in isolated PostgreSQL; dedicated resolver still worked. This does **not** prove hosted /ready or the separate public route.

### B — Separate function ownership and restore actor-scoped writer reads (P0 security hardening, independent slice)

Proposed destination: `supabase/schemas/mde_private/functions/resolve_profile_actor.sql`, separate owner declaration if needed, `supabase/schemas/public/tables/profiles.sql`, `supabase/schemas/_custom/actor_resolver_roles.sql`, `supabase/schemas/mde_private/schema.sql`. Add a non-login resolver owner (not the caller capability), explicit minimum SELECT on the three mapping columns, issuer-constrained lookup policy; keep profile writer's original actor-specific SELECT/INSERT/UPDATE. Use trusted deployment issuer binding; no arbitrary caller issuer. Review whether an additional owner is necessary versus an equally narrow existing trusted implementation. No broad table grant or BYPASSRLS. Owner may SELECT only what its fixed lookup needs; caller receives one UUID and cannot query table. Validate exact function owner, empty search_path, parameter bounds, denied direct access and wrong issuer. Keep current profile UUIDs. Generate next migration only after A passes, then prove existing provisioning and lookup under actual caller roles.

### C — Harden role preflight and release checks (P0 if unsafe role found; otherwise P1)

Mirror the existing role safety rules from M08, using a guarded cluster-role prerequisite only where required. Validate NOINHERIT/NOSUPERUSER/NOBYPASSRLS/no CREATE/ADMIN/ownership/direct access, exact SET membership, and no privilege leak through PUBLIC. Preserve emergency-disabled LOGIN and passwords. Compare role declarations, actual ACLs and generated migration in CI. Keep one protected migration writer. Measure RLS warning improvement after B; no extra redundant SQL if corrected by B.

```mermaid
flowchart TD
    A["Recover exact five historical versions"] --> B["A: revoke obsolete permission"]
    B --> C{"Readiness and resolver pass?"}
    C -->|Yes| D["B: separate owner and scoped policy"]
    D --> E{"Identity and provisioning pass?"}
    E -->|Yes| F["C: validate role invariants"]
    F --> G["Strict drift, types, advisors and role tests"]
    C -->|No| X["Stop and diagnose"]
    E -->|No| X
    G --> H["Reviewed forward-only release"]
```
