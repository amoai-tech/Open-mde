# Core business schema and integrity

[Migration repair index](README.md) · [Data index](../README.md) · [SAN-1763](https://linear.app/amo100/issue/SAN-1763)

**Evidence:** December 7, 2026 (Colombia). Source main `f690426c9`; PostgreSQL 17.12; Supabase CLI 3.2.0. Observed findings and proposed repairs are distinguished below. No hosted changes are authorized by this document.

## M03 — `20261202041853_mde_core_schema.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/supabase/migrations/20261202041853_mde_core_schema.sql)

**Intent and effect:** Establishes 12 public business tables and three private identity/audit tables, constraints, indexes, RLS policies and functions. Profile identity is unique by issuer + subject; email is not identity. Profiles and leads are referenced by UUID. ensure_profile is a restricted SECURITY DEFINER with empty search_path and issuer binding by session_user; inserts or returns the same profile, refreshes updated_at, and writes audit. The temporary schema CREATE granted in M02 is revoked. Role auditing prevents silent removal of history. Structured rental search is the original contract, refined in M05–M07.

**Verdict:** Retain canonical records and schema. No duplicate identity system. Profile name/email update on subsequent login is not implemented by the upsert (only updated_at changes); decide separately whether changes should synchronize and with which authorization, not a P0 fix. Managed PostgreSQL ownership transfer ordering was documented in the repository; retain reviewed ordering. Native identity/profile is not a Supabase Auth UID. Do not import legacy runtime tables or infer that RLS alone authorizes a user.

**Code and checks:** `supabase/schemas/public/tables/`, `supabase/schemas/mde_private/tables/`, `supabase/schemas/mde_private/functions/ensure_profile.sql`, `business_actor_id.sql`, `audit_user_role.sql`, `prevent_role_history_removal.sql`, `supabase/types/database.types.ts`. Existing identity, neighborhoods, business and RLS probes; test issuer collision, duplicate, role revoke, cross-user denial and FK constraints. Fix later identity policy drift in M10–M14, not by rewriting M03.

```mermaid
flowchart TD
    A["Verified issuer and subject"] --> B["ensure_profile"]
    B --> C[("profiles unique identity")]
    B --> D[("profile audit")]
    C --> E[("user roles and memberships")]
    F[("apartments and neighborhoods")] --> G[("leads and showings")]
    C --> G
    H["RLS and constraints"] --> C
    H --> G
```


## Selected ERD (business tables and supporting private profile audit)

The arrows reflect actual FK/uniqueness constraints; roles and audit records use profile IDs. Native OpenBot subject is a logical mapping, not a cross-database FK. Composite FKs enforce listing/landlord and lead/apartment coherence. A lead has at most one showing; a receipt is keyed by actor, operation and request key.

```mermaid
erDiagram
    PROFILES ||--o{ USER_ROLES : has
    PROFILES ||--o{ PROFILE_PROVISION_AUDIT : audited
    NEIGHBORHOODS ||--o{ APARTMENTS : contains
    LANDLORD_PROFILES ||--o{ APARTMENTS : manages
    APARTMENTS ||--o{ RENTAL_LISTING_IMAGES : references
    APARTMENTS ||--o{ LEADS : concerns
    PROFILES ||--o{ LEADS : requests
    PROFILES ||--o{ IDEMPOTENCY_KEYS : owns
    IDEMPOTENCY_KEYS ||--o| LEADS : reserves
    LEADS ||--o| SHOWINGS : schedules
    PROFILES {
        uuid id PK
        text identity_issuer
        text identity_subject
    }
    APARTMENTS {
        uuid id PK
        uuid landlord_id FK
        uuid neighborhood_id FK
    }
    LEADS {
        uuid id PK
        uuid user_id FK
        uuid apartment_id FK
    }
    SHOWINGS {
        uuid id PK
        uuid lead_id FK
        uuid apartment_id
    }
    IDEMPOTENCY_KEYS {
        uuid actor_id PK,FK
        text operation PK
        text key PK
    }
```

The private `actor_token_keys` table arrives in M09. Four `mastra_private` checkpoint tables are a separately owned operational concern; not part of these 14 business migrations.
