# Phase 2 — Supabase schema, migration and storage

[Rental plan index](README.md)

Steps 2, 5 and 9. Reconcile migrations and prepare scoped database capabilities; inventory enrichment is independent.

## Verified capability inventory

| Capability | Status | Evidence, 2 Dec 2026 |
| --- | --- | --- |
| Public business schema | Observed | 12 tables, 103 columns, 46 primary/unique/FK constraints, RLS enabled on all 12 |
| Rental search | Observed via admin connection | 45 rows, 0 missing versions, 20 NULL neighborhood labels, 14 missing coordinate pairs, 24 with photo references |
| Private media | Observed configuration | listing-photos private, no bucket MIME or size limit; 500 references |
| Viewing writes | Missing in inspected private function catalog | 0 leads/showings/idempotency rows; no request function found |
| Dedicated restricted login | Unverified | No direct non-admin member found in inspected capability roles |
| Saved places / audit additions | Proposed only | Find existing equivalent first |
| PostGIS / pgvector | Optional; pgvector absent in read-only 2 Dec recheck | 45 apartments; structured SQL first. Do not add until measured requirement |

### Current migration receipts

| Repository canonical version | Hosted version | Disposition |
| --- | --- | --- |
| 20261130205557 | Same | Existing |
| 20261202041647 | Same | Existing |
| 20261202041853 | Same | Existing |
| 20261202071232 | Same | Existing |
| 20261202144000 | 20261202194604 | Prior comparison normalized SQL equivalent; do not replay |
| 20261202144500 | 20261202194111 | Prior comparison normalized SQL equivalent; do not replay |
| 20261202202718 | Absent | Reviewed generated reconcile pending |

Current ledger re-read confirms six hosted receipts versus seven main files. Earlier normalized statement comparison is dated evidence, not byte equality or complete schema parity. No hosted repair performed.

### Exact existing search RPC and planned write interfaces

Existing `mde_private.search_rentals(p_neighborhood_slug text DEFAULT NULL, p_max_monthly numeric DEFAULT NULL, p_currency text DEFAULT 'COP', p_min_bedrooms integer DEFAULT NULL, p_furnished boolean DEFAULT NULL, p_limit integer DEFAULT 20)`. STABLE, SECURITY INVOKER (default), empty search_path. Returns table: `id uuid, title text, description text, neighborhood text, city text, bedrooms integer, bathrooms numeric, size_sqm numeric, furnished boolean, price_monthly numeric, currency text, amenities text[], pet_friendly boolean, latitude numeric, longitude numeric, source_url text, image_paths text[], updated_at timestamptz`. Limit 1–50; validates slug, three uppercase currency letters, finite nonnegative budget, nonnegative bedrooms; invalid parameters raise SQLSTATE 22023. Currency filter applies only with budget, otherwise currency preference affects ordering. Ordered by currency match, currency, monthly price, ID. Image paths are not URLs. No count or offset is returned. Source: [declaration](../../../../supabase/schemas/mde_private/functions/search_rentals.sql).

Existing `business_actor_id() returns uuid` reads transaction context; `ensure_profile(p_issuer text,p_subject text,p_email text,p_name text) returns uuid` is the restricted identity operation, not rental access. The other inspected private functions audit roles and prevent role-history removal. No dedicated viewing write/details/receipt/status RPC was found in that catalog; check existing server operations before introducing the following proposed interfaces.

| Proposed server/RPC operation | Typed arguments / result (design, not deployed SQL) |
| --- | --- |
| get_rental_details | apartment_id uuid → one bounded detail DTO or not found; authorize exact ID |
| request_viewing | apartment_id uuid, scheduled_at timestamptz, optional bounded renter_notes text, stable key text, server-verified consent binding (including necessary contact reference if used) → receipt with lead_id/showing_id/status/scheduled_at; trusted actor and normalized hash derived server-side |
| get_viewing_receipt | operation text, key text → actor-scoped persisted receipt or absent; distinguish denied/unavailable |
| get_my_viewings / get_broker_leads | bounded pagination/filter → authorized rows, no client actor argument |
| update_viewing_status | showing_id uuid, expected version, target allowed transition, optional scheduled_at/notes → committed updated row; state conflict is not success |

Prefer narrowly authorized service/SQL operations, not speculative public REST endpoints. Decide final SQL signatures in existing owning tasks; no generic service-role fallback. For a viewing write, lock or serialize the actor/operation/key, compare hash, validate current authority even on replay, and commit lead, showing and receipt together. Confirmed rollback leaves none. A lost commit acknowledgement is an unknown outcome; recover using the same actor/operation/key, not a new write key. The existing request_hash constraint requires a lowercase 64-character hex digest: calculate SHA-256 server-side over a canonical, versioned normalized request (including consented contact reference where applicable). The separate key column accepts 1–200 characters and must not be blank after trimming. Use a stable client intent key independent of the payload hash; retain it across retries and reject changed payloads under that same key. Generate a new key only for a genuinely new consented intent. Preserve the original committed receipt on replay; current status is a separate scoped read. Do not expose private request hashes or contact in generic payloads. Storage: keep private; validate object path ownership before signing; restrict upload/update/delete according to actual record ownership, MIME/size, and use a recoverable object/reference lifecycle (DB transaction alone cannot atomically delete a Storage object). Missing media remains a placeholder.

### Hosted catalog reference — exact public fields and key constraints

Read-only snapshot from 2 December 2026, compared with the declaration filenames and column/key identifiers at main `10307334`. This is a field and key inventory, not a full expression-level drift or effective-role audit. The linked SQL owns defaults, CHECK constraints, indexes, triggers, RLS and grants. Refresh catalog and regenerate in the approved process before changing schema. A dash in Default means no declared default.

#### apartments — [apartments.sql](../../../../supabase/schemas/public/tables/apartments.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `title` | `text` | No | — |
| `description` | `text` | Yes | — |
| `neighborhood_id` | `uuid` | No | — |
| `landlord_id` | `uuid` | No | — |
| `created_by` | `uuid` | Yes | — |
| `bedrooms` | `integer` | Yes | — |
| `bathrooms` | `numeric(4,1)` | Yes | — |
| `size_sqm` | `numeric(10,2)` | Yes | — |
| `furnished` | `boolean` | Yes | — |
| `price_monthly` | `numeric(12,2)` | Yes | — |
| `currency` | `text` | Yes | — |
| `amenities` | `text[]` | Yes | — |
| `pet_friendly` | `boolean` | Yes | — |
| `latitude` | `numeric(10,7)` | Yes | — |
| `longitude` | `numeric(10,7)` | Yes | — |
| `source_key` | `text` | Yes | — |
| `source_listing_id` | `text` | Yes | — |
| `source_url` | `text` | Yes | — |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `apartments_created_by_fkey`: `FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL`.
- `apartments_id_landlord_unique`: `UNIQUE (id, landlord_id)`.
- `apartments_landlord_id_fkey`: `FOREIGN KEY (landlord_id) REFERENCES landlord_profiles(id) ON DELETE RESTRICT`.
- `apartments_neighborhood_id_fkey`: `FOREIGN KEY (neighborhood_id) REFERENCES neighborhoods(id) ON DELETE RESTRICT`.
- `apartments_pkey`: `PRIMARY KEY (id)`.
- `apartments_source_key_fkey`: `FOREIGN KEY (source_key) REFERENCES rental_listing_sources(source_key) ON DELETE RESTRICT`.
- `apartments_source_key_source_listing_id_key`: `UNIQUE (source_key, source_listing_id)`.
- `apartments_source_url_key`: `UNIQUE (source_url)`.

#### idempotency_keys — [idempotency_keys.sql](../../../../supabase/schemas/public/tables/idempotency_keys.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `actor_id` | `uuid` | No | — |
| `operation` | `text` | No | — |
| `key` | `text` | No | — |
| `request_hash` | `text` | No | — |
| `response` | `jsonb` | Yes | — |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `completed_at` | `timestamp with time zone` | Yes | — |

**Primary, unique and foreign keys:**

- `idempotency_keys_actor_id_fkey`: `FOREIGN KEY (actor_id) REFERENCES profiles(id) ON DELETE RESTRICT`.
- `idempotency_keys_pkey`: `PRIMARY KEY (actor_id, operation, key)`.

#### landlord_profiles — [landlord_profiles.sql](../../../../supabase/schemas/public/tables/landlord_profiles.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `uuid` | No | — |
| `kind` | `text` | No | — |
| `display_name` | `text` | No | — |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `landlord_profiles_id_user_unique`: `UNIQUE (id, user_id)`.
- `landlord_profiles_pkey`: `PRIMARY KEY (id)`.
- `landlord_profiles_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE RESTRICT`.
- `landlord_profiles_user_id_key`: `UNIQUE (user_id)`.

#### leads — [leads.sql](../../../../supabase/schemas/public/tables/leads.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `uuid` | No | — |
| `apartment_id` | `uuid` | No | — |
| `landlord_id` | `uuid` | No | — |
| `assigned_agent_id` | `uuid` | No | — |
| `partner_id` | `uuid` | Yes | — |
| `source` | `text` | No | `'ask_mde'::text` |
| `status` | `text` | No | `'new'::text` |
| `request_operation` | `text` | No | `'request_viewing'::text` |
| `idempotency_key` | `text` | No | — |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `leads_apartment_id_landlord_id_fkey`: `FOREIGN KEY (apartment_id, landlord_id) REFERENCES apartments(id, landlord_id) ON DELETE RESTRICT`.
- `leads_id_apartment_id_key`: `UNIQUE (id, apartment_id)`.
- `leads_landlord_id_assigned_agent_id_fkey`: `FOREIGN KEY (landlord_id, assigned_agent_id) REFERENCES landlord_profiles(id, user_id) ON DELETE RESTRICT`.
- `leads_partner_id_landlord_id_fkey`: `FOREIGN KEY (partner_id, landlord_id) REFERENCES partners(id, landlord_profile_id) ON DELETE RESTRICT`.
- `leads_pkey`: `PRIMARY KEY (id)`.
- `leads_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE RESTRICT`.
- `leads_user_id_request_operation_idempotency_key_fkey`: `FOREIGN KEY (user_id, request_operation, idempotency_key) REFERENCES idempotency_keys(actor_id, operation, key) ON DELETE RESTRICT`.
- `leads_user_id_request_operation_idempotency_key_key`: `UNIQUE (user_id, request_operation, idempotency_key)`.

#### neighborhoods — [neighborhoods.sql](../../../../supabase/schemas/public/tables/neighborhoods.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `slug` | `text` | No | — |
| `name` | `text` | No | — |
| `city` | `text` | No | `'Medellín'::text` |
| `safety_score` | `numeric(4,1)` | Yes | — |
| `walkability_score` | `numeric(4,1)` | Yes | — |
| `nomad_score` | `numeric(4,1)` | Yes | — |
| `metadata` | `jsonb` | No | `'{}'::jsonb` |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `neighborhoods_pkey`: `PRIMARY KEY (id)`.
- `neighborhoods_slug_key`: `UNIQUE (slug)`.

#### partner_members — [partner_members.sql](../../../../supabase/schemas/public/tables/partner_members.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `partner_id` | `uuid` | No | — |
| `profile_id` | `uuid` | No | — |
| `role` | `text` | No | — |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `partner_members_partner_id_fkey`: `FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT`.
- `partner_members_pkey`: `PRIMARY KEY (partner_id, profile_id)`.
- `partner_members_profile_id_fkey`: `FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE RESTRICT`.

#### partners — [partners.sql](../../../../supabase/schemas/public/tables/partners.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `profile_id` | `uuid` | No | — |
| `landlord_profile_id` | `uuid` | Yes | — |
| `type` | `text` | No | — |
| `display_name` | `text` | No | — |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `partners_id_landlord_profile_id_key`: `UNIQUE (id, landlord_profile_id)`.
- `partners_landlord_profile_id_key`: `UNIQUE (landlord_profile_id)`.
- `partners_landlord_profile_id_profile_id_fkey`: `FOREIGN KEY (landlord_profile_id, profile_id) REFERENCES landlord_profiles(id, user_id) ON DELETE RESTRICT`.
- `partners_pkey`: `PRIMARY KEY (id)`.
- `partners_profile_id_fkey`: `FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE RESTRICT`.

#### profiles — [profiles.sql](../../../../supabase/schemas/public/tables/profiles.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `identity_issuer` | `text` | No | — |
| `identity_subject` | `text` | No | — |
| `email` | `text` | No | — |
| `full_name` | `text` | Yes | — |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `profiles_identity_issuer_identity_subject_key`: `UNIQUE (identity_issuer, identity_subject)`.
- `profiles_pkey`: `PRIMARY KEY (id)`.

#### rental_listing_images — [rental_listing_images.sql](../../../../supabase/schemas/public/tables/rental_listing_images.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `listing_id` | `uuid` | No | — |
| `storage_path` | `text` | No | — |
| `source_url` | `text` | Yes | — |
| `sort_order` | `integer` | No | `0` |
| `created_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `rental_listing_images_listing_id_fkey`: `FOREIGN KEY (listing_id) REFERENCES apartments(id) ON DELETE CASCADE`.
- `rental_listing_images_listing_id_storage_path_key`: `UNIQUE (listing_id, storage_path)`.
- `rental_listing_images_pkey`: `PRIMARY KEY (id)`.

#### rental_listing_sources — [rental_listing_sources.sql](../../../../supabase/schemas/public/tables/rental_listing_sources.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `source_key` | `text` | No | — |
| `base_url` | `text` | Yes | — |
| `created_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `rental_listing_sources_pkey`: `PRIMARY KEY (id)`.
- `rental_listing_sources_source_key_key`: `UNIQUE (source_key)`.

#### showings — [showings.sql](../../../../supabase/schemas/public/tables/showings.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `lead_id` | `uuid` | No | — |
| `apartment_id` | `uuid` | No | — |
| `scheduled_at` | `timestamp with time zone` | No | — |
| `status` | `text` | No | `'requested'::text` |
| `renter_notes` | `text` | Yes | — |
| `host_notes` | `text` | Yes | — |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `showings_lead_id_apartment_id_fkey`: `FOREIGN KEY (lead_id, apartment_id) REFERENCES leads(id, apartment_id) ON DELETE RESTRICT`.
- `showings_lead_id_key`: `UNIQUE (lead_id)`.
- `showings_pkey`: `PRIMARY KEY (id)`.

#### user_roles — [user_roles.sql](../../../../supabase/schemas/public/tables/user_roles.sql)

| Column | PostgreSQL type | Nullable | Default |
| --- | --- | --- | --- |
| `id` | `uuid` | No | `gen_random_uuid()` |
| `user_id` | `uuid` | No | — |
| `role` | `text` | No | — |
| `granted_by` | `uuid` | Yes | — |
| `granted_at` | `timestamp with time zone` | No | `now()` |
| `expires_at` | `timestamp with time zone` | Yes | — |
| `revoked_at` | `timestamp with time zone` | Yes | — |
| `created_at` | `timestamp with time zone` | No | `now()` |
| `updated_at` | `timestamp with time zone` | No | `now()` |

**Primary, unique and foreign keys:**

- `user_roles_granted_by_fkey`: `FOREIGN KEY (granted_by) REFERENCES profiles(id) ON DELETE RESTRICT`.
- `user_roles_pkey`: `PRIMARY KEY (id)`.
- `user_roles_user_id_fkey`: `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE RESTRICT`.
- `user_roles_user_id_role_key`: `UNIQUE (user_id, role)`.

### Observed column grants (role × table × operation)

Only directly observed column privileges for the seven inspected application/API roles are listed, grouped by table and operation. This is not an effective permission calculation: membership, function execution, table ACLs, RLS, and server authority must also pass. A missing row is not a reason to grant it.

| Role | Table | Operation | Granted columns |
| --- | --- | --- | --- |
| `mde_rental_reader` | `apartments` | SELECT | `amenities`, `bathrooms`, `bedrooms`, `currency`, `description`, `furnished`, `id`, `latitude`, `longitude`, `neighborhood_id`, `pet_friendly`, `price_monthly`, `size_sqm`, `source_url`, `title`, `updated_at` |
| `mde_business_reader` | `idempotency_keys` | SELECT | `actor_id`, `completed_at`, `created_at`, `key`, `operation`, `response` |
| `mde_business_reader` | `leads` | SELECT | `apartment_id`, `assigned_agent_id`, `created_at`, `id`, `partner_id`, `status`, `updated_at`, `user_id` |
| `anon` | `neighborhoods` | SELECT | `city`, `id`, `name`, `slug` |
| `authenticated` | `neighborhoods` | SELECT | `city`, `id`, `name`, `slug` |
| `mde_rental_reader` | `neighborhoods` | SELECT | `city`, `id`, `name`, `slug` |
| `mde_business_reader` | `partner_members` | SELECT | `partner_id`, `profile_id`, `role` |
| `mde_business_reader` | `partners` | SELECT | `display_name`, `id`, `landlord_profile_id`, `profile_id`, `type` |
| `mde_business_reader` | `profiles` | SELECT | `full_name`, `id` |
| `mde_profile_writer` | `profiles` | INSERT | `email`, `full_name`, `identity_issuer`, `identity_subject` |
| `mde_profile_writer` | `profiles` | SELECT | `id`, `identity_issuer`, `identity_subject`, `updated_at` |
| `mde_profile_writer` | `profiles` | UPDATE | `updated_at` |
| `mde_rental_reader` | `rental_listing_images` | SELECT | `id`, `listing_id`, `sort_order`, `storage_path` |
| `mde_business_reader` | `showings` | SELECT | `apartment_id`, `created_at`, `id`, `lead_id`, `scheduled_at`, `status`, `updated_at` |
| `mde_business_reader` | `user_roles` | SELECT | `expires_at`, `revoked_at`, `role`, `user_id` |

Existing business reader policies on leads restrict SELECT to the requesting actor or the assigned agent with a current broker/owner role. Showing SELECT is scoped through the linked lead; granted showing fields do not include renter_notes or host_notes. Idempotency receipt access is actor-scoped. Public/API read of neighborhoods is limited to the four observed columns. No direct application write path for lead/showing is proven. Never expose private receipt response or protected notes to a generic model payload; sanitize at the authorized service. See the linked table policies and [business role declarations](../../../../supabase/schemas/_custom/business_roles.sql).

### Phase acceptance and commands

| Existing command or proposed test | Expected |
| --- | --- |
| `bash supabase/probes/run_neighborhoods_local.sh` | Neighborhood constraints, restricted fields and rollback |
| `bash supabase/probes/run_supabase_rebuild_local.sh` | CLI 3.2.0, fresh and incremental replay, drift zero, generated types |
| `bash supabase/probes/run_rentals_local.sh "$QA_PAYLOAD_DIR"` | Fixed original SAN-1777 snapshot only: reviewed apartments.json (45 rows), images.json (500 rows), rental_photos.csv; exact SHA-256 digests in render_rental_import.py and fixed probe counts; repeat import and restricted search |
| Proposed separate enrichment acceptance (Step 9 / SAN-1769, coordinate with SAN-1777 source owner) | Baseline and reviewed patch compared by stable IDs; changed fields only, preserved ownership/provenance, expected photo/coordinate changes, repeat no-op, conflict rollback, restricted search parity |
| Proposed SAN-1762 atomic-write test | Real constrained actor, exactly one lead/showing/receipt, concurrent same-key replay, changed-payload conflict and rollback |
| Proposed SAN-1768 media test | Correct listing association, no arbitrary signing, expiry, unauthorized access and missing placeholder |

All probe commands are disposable-local only. The rental probe requires the original reviewed private payload directory, not enriched JSON. The renderer rejects a different digest or row count and the SQL rejects changed existing rows; do not relax these safeguards or change the original fixture to test enrichment. Do not commit or expose private payloads. Hosted parity and restricted runtime writes remain unverified.

### Step 2 — migration and security reconciliation

Compare actual hosted statements, full catalog, grants, RLS and ledger with `supabase/schemas/` and `supabase/migrations/`. Use the migration receipt table above; semantic comparison is not full schema parity.

Preserve historical SQL and original receipt evidence. Review a reconciliation procedure with the release owner; do not blindly repair metadata, drop/recreate search or mark the generated reconciliation applied. For new operations, edit declarations first; generate with pinned CLI 3.2.0 and pg-delta in existing disposable runner. Review forward SQL and update the existing rebuild runner’s explicitly reviewed migration-plan and ledger expectations for the new release before fresh/reset and incremental replay; include a replay from the actual prior release, restricted-role probes, generated types and zero drift. See Phase 6 for the exact replay procedure. Actual hosted release uses exact target/TLS, backup and separate restore, reviewed package, dry-run and one protected writer. No direct hosted DDL or migration repair through MCP. Read [activation procedure](../../../../supabase/activation.md), [declarative workflow](https://supabase.com/docs/guides/local-development/declarative-database-schemas) and [migration repair](https://supabase.com/docs/reference/cli/supabase-migration-repair).

### Step 2 — database references and migration workflow

Follow the MDE declarative release workflow, not an upstream example command against hosted business data.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/api-and-migrations.md> | Preserve released API compatibility and nonbreaking migrations. Apply the principle to MDE; native OpenBot migration machinery is for its own operational database only. |
| <https://supabase.com/docs/guides/local-development/declarative-database-schemas> | Read object declarations and generation guidance. Adapt to the pinned CLI 3.2.0/pg-delta runner; never run a remote pull/reset just because a new documentation example shows it. |
| <https://github.com/amoai-tech/Open-mde/blob/main/supabase/README.md> | Follow declarations-first generation, disposable replay and strict drift checks; inspect schema and probes rather than rewrite historical SQL. |
| <https://github.com/amoai-tech/Open-mde/blob/main/supabase/activation.md> | Compare ledger and exact SQL, prepare reviewed activation, required backup/restore evidence and dry run. No hosted DDL through MCP or blind migration repair. |
| <https://supabase.com/docs/guides/database/postgres/row-level-security> | Verify role-by-role permissions and actual scoped access. Preserve RLS and column grants, not broad API access or service-role fallback. |

## Supabase schema, data and storage work

Keep all existing tables. [Declarations](../../../../supabase/schemas/) and [probes](../../../../supabase/probes/) are authoritative.

Use the exact hosted field/key inventory and operation matrix above. The table declarations are the source of truth for implementation.

Existing lead FK ties assigned_agent_id to landlord profile user; no invented delegation or relaxed constraint. If separate broker delegation is needed, design a minimal reviewed migration with SAN-1761. Lead statuses: new, contacted, qualified, converted, closed, cancelled. Showing statuses: requested, confirmed, completed, cancelled. Existing business reader is read-only; add only narrow write capability with explicit grants/policies and reviewed authorization design. Prefer SECURITY INVOKER where suitable; never broaden roles or bypass RLS to resolve a failure. A new non-login owner role/privileged function requires explicit review and exact grants. Verify real role execution, not just metadata. Keep existing private identity/audit tables unchanged unless an actual requirement demonstrates a gap.

Proposed additions only after checking reuse: private user-scoped saved places (SAN-1795), showing status history if no reusable audit mechanism (SAN-1728), alert criteria only if native routines cannot store it. No new database, second auth, unnecessary Edge Functions, extensions or speculative indexes. PostGIS only when bounds queries require it; pgvector/full text later for semantic matching with hard filters and structured fallback. Existing pg_stat_statements supports measured performance.

### Step 5 media and step 9 inventory

Keep private listing-photos bucket. Verify listing-to-object association server-side, signed URLs with short TTL, trusted image hosts, expired-URL refresh and missing-media placeholder. Only add necessary storage policies; restrict uploads by record ownership, type and size, handle object/reference lifecycle. No public bucket, generic service-role bypass or arbitrary URL proxy. Validate source navigation/redirects and SSRF boundaries. Use [storage policies](https://supabase.com/docs/guides/storage/security/access-control), [signed URLs](https://supabase.com/docs/reference/javascript/storage-from-createsignedurl), [upload limits](https://supabase.com/docs/guides/storage/uploads/file-limits), [SSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

Recheck counts before source enrichment. Prior audit: 21 without photos, 20 unknown neighborhood, 17 unknown furnished, 14 without coordinates, 23 without original URL, one unknown bedroom count and one unknown price. The original SAN-1777 importer is a fixed snapshot, not an enrichment/upsert mechanism. Reuse an authorized listing-update service if available; otherwise implement a separately reviewed scoped update procedure under the existing listing-management owner SAN-1769, coordinating provenance with SAN-1777. Prepare a private field-level patch keyed by canonical apartment ID and expected version, with verified source evidence. Validate allowed fields and actual current ownership, preserve source identity and all unrelated values, validate coordinate pairs, and apply changes transactionally with audit evidence and conflict rejection. For new media, verify lawful source and association, private object existence and safe reference lifecycle before committing references. Test in a disposable DB against the original snapshot: compare exact IDs/ownership/source before and after, expected field and photo changes, repeat no-op, stale version and invalid/unauthorized patch rejection, failure rollback, restricted search read-back. Review the actual target and update package before authorized development activation. Never weaken the original importer, invent facts or change ownership to make a record complete. Preserve all valid records. A lack of photos, coordinates, commercial verification or publication flag is not a development search gate.

### Step 5 — trusted media and native rendering

Pair the media service with Phase 4 cards and detail UI.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://supabase.com/docs/guides/storage/security/access-control> | Use private storage access controls; validate authorized listing/object association and upload scope. |
| <https://supabase.com/docs/reference/javascript/storage-from-createsignedurl> | Sign only associated objects through an authorized server resolver; refresh expiry, never sign arbitrary user/model paths. |
| <https://github.com/amoai-tech/Open-mde/blob/main/supabase/schemas/public/tables/rental_listing_images.sql> | Reuse listing_id, storage_path and sort_order. Prove missing/expired images and denied arbitrary object access; no public bucket. |
| <https://docs.copilotkit.ai/generative-ui/components/standard-catalog> | Use the installed Image, EntityCard and Carousel contract with trusted media. Do not render raw storage paths or arbitrary external images. |

### Step 9 — inventory and public research

Keep missing fields unknown and do not block development discovery.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/amoai-tech/Open-mde/tree/main/supabase> | Inspect the source tables and fixed-snapshot import; use Supabase MCP for read-only inventory and schema evidence. Rehearse the original snapshot separately; use the scoped update procedure above for enrichment, preserve source identity and report before/after coverage. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/web-research.md> | Reuse governed research search/fetch tools for original public listing facts; the skill's role is independent of provider. Enable only approved grants; no private records or proof of internal availability from public research. |
| <https://github.com/CopilotKit/OpenBot/tree/v1.2.7/examples/fintech> | Adapt source-backed research guidance, not its financial knowledge or example data. Retain lawful source attribution and missing-photo placeholders. |

## Phase diagrams — implementation reference

### Business schema — existing relationships

Observed logical FK relationships; composite FK columns and UNIQUE constraints are enumerated in the catalog above. Optional FK cardinality follows nullability, including unique landlord_profiles.user_id and partners.landlord_profile_id. This diagram is not a migration specification.

**Diagram 1 — Observed FK cardinalities (logical ER, not complete SQL).** Owner: SAN-1761 / SAN-1762. Steps: 2, 6. Source: [Hosted key inventory](#hosted-catalog-reference--exact-public-fields-and-key-constraints). Verify: Every edge matches a declared FK and uniqueness; composite constraints retained.

```mermaid
erDiagram
  PROFILES ||--o{ USER_ROLES : receives
  PROFILES ||--o| LANDLORD_PROFILES : represents
  PROFILES ||--o{ PARTNER_MEMBERS : joins
  PARTNERS ||--o{ PARTNER_MEMBERS : contains
  PROFILES ||--o{ PARTNERS : owns
  LANDLORD_PROFILES o|--o| PARTNERS : optional_partner
  PROFILES o|--o{ APARTMENTS : created_by
  LANDLORD_PROFILES ||--o{ APARTMENTS : manages
  NEIGHBORHOODS ||--o{ APARTMENTS : locates
  RENTAL_LISTING_SOURCES o|--o{ APARTMENTS : supplies
  APARTMENTS ||--o{ RENTAL_LISTING_IMAGES : has
  PROFILES ||--o{ LEADS : requests
  APARTMENTS ||--o{ LEADS : receives
  LANDLORD_PROFILES ||--o{ LEADS : assigned_agent
  PARTNERS o|--o{ LEADS : optional_scope
  PROFILES o|--o{ USER_ROLES : granted_by
  LEADS ||--o| SHOWINGS : links
  PROFILES ||--o{ IDEMPOTENCY_KEYS : owns
  IDEMPOTENCY_KEYS ||--o| LEADS : guards
```

The lead edges are composite foreign keys, not independent single-column links: leads (apartment_id, landlord_id) → apartments (id, landlord_id); leads (landlord_id, assigned_agent_id) → landlord_profiles (id, user_id); leads (partner_id, landlord_id) → partners (id, landlord_profile_id); and leads (user_id, request_operation, idempotency_key) → idempotency_keys (actor_id, operation, key). Showings also reference leads by (lead_id, apartment_id). Mermaid shows cardinalities only; use [leads.sql](../../../../supabase/schemas/public/tables/leads.sql) and [showings.sql](../../../../supabase/schemas/public/tables/showings.sql) for exact constraints.

### Declarative migration and activation

Use this to distinguish local development from the protected hosted release; a ledger mismatch is not permission to replay SQL.

**Diagram 2 — Target protected migration/reconciliation procedure.** Owner: SAN-1763 / SAN-1725. Steps: 2, 8. Source: [Activation procedure](../../../../supabase/activation.md). Verify: Compare exact receipts and catalog, disposable replay, approved release and hosted read-back.

```mermaid
flowchart TD
  A[Compare hosted ledger and catalog] --> B[Inspect declarations]
  B --> C{Schema correction needed?}
  C -->|Yes| D[Generate forward SQL in disposable DB]
  C -->|No| E[Review ledger reconciliation]
  D --> F[Replay and check drift and ACL]
  E --> F
  F --> G{Verified package?}
  G -->|No| B
  G -->|Yes| H[Review release and backup restore evidence]
  H --> I[Authorized target dry run]
  I --> J[Apply reviewed release only]
  J --> K[Verify hosted catalog and receipts]
```

### Private photo delivery

Use this to test that missing images remain searchable and arbitrary object paths cannot be signed.

**Diagram 3 — Target private photo delivery.** Owner: SAN-1768. Steps: 5. Source: [Image table declaration](../../../../supabase/schemas/public/tables/rental_listing_images.sql). Verify: Association validation, signed URLs, denial and placeholder on missing media.

```mermaid
sequenceDiagram
  actor U as Customer
  participant S as Authorized media resolver
  participant D as Rental image records
  participant B as Private storage
  U->>S: Request selected property photos
  S->>D: Validate listing association and scope
  alt Authorized photo exists
    S->>B: Sign associated object with short TTL
    B-->>S: Signed URL
    S-->>U: Trusted image
  else Photo missing or inaccessible
    S-->>U: Honest placeholder or denied response
  end
```

## How to use these Mermaid diagrams

Use the [shared Mermaid instructions](README.md#how-to-use-these-mermaid-diagrams). Keep exactly three phase diagrams with evidence/type labels, and re-render changed blocks.

## Phase execution checklist

- [ ] Compare exact catalog, source declarations and ledger; isolate development and keep historical receipts.
- [ ] Implement missing narrow operations in disposable DB; prove replay, ACL, atomic rollback and media association.
- [ ] Prepare protected release only with reviewed package; record real parity and read-back.

- [ ] Update the existing task and PR with dated evidence, actual tests, missing proof and next action. No completion claim from this document alone.
