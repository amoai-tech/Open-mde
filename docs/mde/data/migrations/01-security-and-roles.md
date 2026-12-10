# Security baseline and role prerequisites

[Migration repair index](README.md) · [Data index](../README.md) · [SAN-1763](https://linear.app/amo100/issue/SAN-1763)

**Evidence:** December 7, 2026 (Colombia). Source main `f690426c9`; PostgreSQL 17.12; Supabase CLI 3.2.0. Observed findings and proposed repairs are distinguished below. No hosted changes are authorized by this document.

## M01 — `20261130205557_harden_data_api_default_permissions.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/supabase/migrations/20261130205557_harden_data_api_default_permissions.sql)

**Intent and effect:** Revokes default public-schema table/sequence/function grants from anon, authenticated and service_role for future objects created by postgres; revokes default PUBLIC function execution globally for that owner; revokes execution on the existing automatic-RLS event-trigger function. Requires the managed `rls_auto_enable()` platform function. Does not retroactively revoke every existing object or change defaults for other owners.

**Verdict:** Preserve. All fourteen migration versions replayed in plain isolated PostgreSQL with the existing local RLS shim. No new defect established in this file. Failure points: absent platform bootstrap; future objects owned by another role; extension functions need explicit grants, not blanket restoration. Do not use the local shim on hosted.

**Code and checks:** `supabase/probes/local_rls_bootstrap.sql`, `supabase/probes/security_defaults.sql` (requires a verified disposable vector-enabled setup; not a hosted test), `supabase/schemas/`, `supabase/README.md`. Inspect effective grants as well as default ACLs, automatic RLS event trigger and extension privileges. Verify unauthorized API roles cannot execute private functions. No new migration solely to silence a warning.

```mermaid
flowchart TD
    A["Managed RLS bootstrap"] --> B["Revoke future default grants"]
    B --> C["Explicit minimum privileges"]
    B -.-> D["Missing bootstrap or different owner: inspect"]
    C --> E["Later business schema"]
```


---

## M02 — `20261202041647_mde_business_roles.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/supabase/migrations/20261202041647_mde_business_roles.sql)

**Intent and effect:** Creates guarded NOLOGIN/NOINHERIT/NOBYPASSRLS profile runtime/writer, rental reader and business reader roles; rejects unsafe existing memberships/flags; grants postgres SET (not INHERIT) on profile writer; creates mde_private and temporarily permits CREATE for ownership transfer in M03. No customer login provisioned here.

**Verdict:** Preserve. A security prerequisite, not a standalone deployment. An interrupted two-file release could leave temporary CREATE; verify M03 transfer/revoke and no runtime access before activation. A migration operator cannot assume automatic owner privileges just because it can SET ROLE.

**Code and checks:** `supabase/schemas/_custom/business_roles.sql` (matches migration prefix), `supabase/schemas/mde_private/schema.sql`, `supabase/probes/run_identity_local.sh`, `supabase/probes/business_identity.sql`. Test hostile preexisting membership and role flags, final owner and schema CREATE denied. Never make writer a login.

```mermaid
flowchart TD
    A["Validate existing role flags"] --> B{"Safe membership?"}
    B -->|No| X["Abort transaction"]
    B -->|Yes| C["Restricted capabilities"]
    C --> D["Temporary schema CREATE"]
    D --> E["M03 transfers ownership and revokes CREATE"]
```


---

## M08 — `20261205180000_mde_business_runtime_roles.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/supabase/migrations/20261205180000_mde_business_runtime_roles.sql)

**Intent and effect:** Creates non-login business writer, token verifier and listing resolver plus separate business login; guards privileges, membership and ownership; grants explicit SET to rental reader; permits migration operator to SET restricted function-owner roles. Operator-controlled credential and LOGIN state are not reset on replay.

**Verdict:** Preserve. Required runtime boundary: exactly one direct mde_rental_reader membership with SET true, INHERIT false and ADMIN false, NOINHERIT/NOBYPASSRLS login, no direct table/column access and no schema CREATE. The prior hosted audit reported the restricted membership; verify the actual attributes, memberships and effective grants before connecting. This is not proof of connection credentials or all effective column/sequence/function privileges. Guarded role definitions are stronger than M14's existence-only check.

**Code and checks:** `supabase/schemas/_custom/business_runtime_roles.sql` (byte parity with historical file), `supabase/probes/run_viewing_local.sh`, `supabase/probes/rental_viewing.sql`. Verify reader transaction SET LOCAL ROLE, direct writer RPCs as login (not reader), rollback/pool release, inability to SET writer/verifier, and exact owner/ACL. Include hostile preexisting role and emergency NOLOGIN replay. No credential values in migrations.

```mermaid
flowchart TD
    A["Business login"] -->|SET LOCAL ROLE| B["Rental reader"]
    A -->|Private RPC only| C["Business writer function"]
    C --> D["Token verifier function"]
    C --> E["Listing broker resolver"]
    A -.-> F["Direct writer role and key access denied"]
```
