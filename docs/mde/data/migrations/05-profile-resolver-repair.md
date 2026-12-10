# Five applied identity migrations — forensic findings and corrective sequence

[Migration repair index](README.md) · [Data index](../README.md) · [SAN-1763](https://linear.app/amo100/issue/SAN-1763)

**Evidence:** December 7, 2026 (Colombia). Source main `f690426c9`; PostgreSQL 17.12; Supabase CLI 3.2.0. The M10–M14 forensic findings below are historical; the December 9 release update follows. No hosted changes are authorized by this document.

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

**Correction C (conditional):** If preflight demonstrates an unsafe role or missing fail-closed invariant, add targeted validation consistent with M08 in a separate reviewed change. Do not silently alter existing LOGIN state or password; test hostile role and memberships in disposable database. Keep one credential for lookup and avoid using provisioning credentials. Schema shadow requires cluster role definitions before grants.

```mermaid
flowchart TD
    A["Dedicated resolver login"] -->|SET LOCAL ROLE| B["Resolver capability"]
    B --> C["Resolve profile actor only"]
    D["Old profile runtime"] -.->|Obsolete grant remains| C
    C --> E["Shared writer owner"]
    F["Existing-role validation absent"] -.-> A
```


## Correct one behavior at a time

The December 7 audit recorded 20/20 matching statements and successful disposable replay of all fourteen historical versions. [Recovery commit 1684e005e](https://github.com/amoai-tech/Open-mde/tree/1684e005efa11591498073e139948f6e851c24a5/supabase/migrations) preserved the exact five files; PR #85 merged them unchanged. The December 9 release evidence records all 17 migrations applied. The historical correction specification is retained for diagnosis, not execution. See [release workflow](07-release-and-verification.md).

### A — Restore readiness (completed)

[PR #85](https://github.com/amoai-tech/Open-mde/pull/85) recovered M10–M14, reconciled declarations and added [M15](https://github.com/amoai-tech/Open-mde/blob/main/supabase/migrations/20261208051203_restrict_profile_runtime_resolver.sql). It revoked the obsolete resolver EXECUTE permission from the profile runtime and restored actor-scoped reads; the dedicated resolver retained its lookup capability. The earlier disposable regression reproduced the readiness failure and then verified the correction. Private readiness 200 is now reported in the December 9 release evidence; public POST routing remains a separate task. Do not regenerate or replay M15.

### B — Separate function ownership and restore actor-scoped reads (completed)

[PR #86](https://github.com/amoai-tech/Open-mde/pull/86) added [M16](https://github.com/amoai-tech/Open-mde/blob/main/supabase/migrations/20261208073613_actor_resolver_owner_role.sql) and [M17](https://github.com/amoai-tech/Open-mde/blob/main/supabase/migrations/20261208073713_isolate_actor_resolver_owner.sql). The dedicated NOLOGIN/NOBYPASSRLS resolver owner is declared in `supabase/schemas/_custom/actor_resolver_owner.sql`; the existing resolver capability/login are declared separately in `actor_resolver_roles.sql`. The migration transfers function ownership, grants only the three lookup columns, constrains issuer and transaction-local subject, and restores writer isolation. Source declarations are in `supabase/schemas/mde_private/functions/resolve_profile_actor.sql` and `supabase/schemas/public/tables/profiles.sql`. [PR #86 release evidence](https://github.com/amoai-tech/Open-mde/pull/86#issuecomment-7565637387) reports hosted permission and cross-customer isolation checks passed. Do not add another owner or repeat either migration.

### C — Harden role preflight and release checks (P0 if unsafe role found; otherwise P1)

Existing declarations guard exact resolver membership and the dedicated owner's restricted attributes. Review the remaining login/capability invariants against M08 and the actual catalog only when evidence warrants it. C is **not a mandatory new migration or release prerequisite** for the completed repair. If a concrete unsafe role, excess membership/ACL or fail-closed replay defect is found, fix it with a separate reviewed forward change, preserving emergency-disabled LOGIN state and passwords. If not, record the check and move on to SAN-1816/SAN-1817.

```mermaid
flowchart TD
    A["M10–M14 recovered unchanged"] --> B["M15: readiness correction released"]
    B --> D["M16–M17: owner isolation released"]
    D --> G["17 receipts and scoped permissions reported"]
    G --> H["Profile routing and rental tools"]
    G -.-> Q{"New role defect verified?"}
    Q -->|Yes| F["Separate reviewed C correction"]
    Q -->|No| H
```
