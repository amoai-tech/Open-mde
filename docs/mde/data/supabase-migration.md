# Legacy Supabase audit and improved migration design

**Migration repair companion (December 7 audit; December 9 release update):** [Forensic ledger review, corrective plan and integration workflows](migrations/README.md). The dated evidence below remains historical; the companion records the historical 14-receipt audit, the completed 17-migration release and remaining application integration.

**Reported read-only catalog observations: 2026-11-29.** Source: existing MDE Supabase; target: new mdeai open Supabase. Related [SAN-1759](https://linear.app/amo100/issue/SAN-1759), [SAN-1760](https://linear.app/amo100/issue/SAN-1760), [SAN-1761](https://linear.app/amo100/issue/SAN-1761), [SAN-1765](https://linear.app/amo100/issue/SAN-1765). This is a historical candidate migration inventory, not authorization to import records or an applied schema. For the current Rentals dependency manifest and source reconciliation, use the merged [SAN-1759 inventory](san-1759-rentals-inventory.md); this table is not a new implementation backlog.

## 1. Reported source and target observations

These historical figures are reported observations, not independently reproducible evidence in this repository: the original full-catalog query output is not retained. The December 1 SAN-1759 snapshots cover only the Rentals slice and do not substantiate these database-wide totals. The new-project figures below describe November 29, not its current hosted state.

| Metric | Legacy | New |
| --- | ---: | ---: |
| PostgreSQL | 17.6 | 17.12 |
| Public tables | 144 | 0 |
| Public indexes | 565 | 0 |
| Public policies | 407 | 0 |
| Public non-internal triggers | 100 | 0 |
| Legacy Mastra public tables | 36 | 0 |
| Legacy migration ledger | 260 | Not checked |
| Legacy active Edge Functions | 41 | Not checked |
| Active legacy cron jobs | 7 | Not checked |
| Legacy storage buckets | 6 | Not checked |
| vector extension | Installed | Not installed |

Additional legacy application schemas (not included in public count): hermes 5, marketing 12, mde_maintenance 2, openclaw 4, outreach 6, paperclip 5, postiz 5, sponsor 10, vote 11. Do not clone entire schemas; audit actual callers. A verified cross-schema FK from partners to sponsor.organizations requires an explicit retain/adapt decision. Managed auth/storage schemas are separate from these counts.

Reported selected row counts: apartments 45; rental_listing_images 500; leads 19; showings 8; events 51; event_orders 50; event_tickets 6; event_attendees 55; event_order_refunds 4; payments 3; restaurants 44; venue_anchors 30; venue_booking_requests 1; partners 14; partner_members 8; trips 2; trip_items 4; tourist_destinations 23; listing/event/restaurant embeddings 45/51/44. Counts do not establish data validity, production status, rights or authorization to import.

## 2. Migration routing

```mermaid
flowchart TD
    L[(Legacy Supabase read only)] --> M[Catalog and caller manifest]
    M --> A[Reuse business entities and valid relationships]
    M --> B[Adapt identity permissions and transactions]
    M --> C[Regenerate vectors caches and job state]
    M --> D[Archive old runtime and history]
    M --> E[Investigate unrelated schemas and unknown callers]
    A --> N[(Fresh business Supabase)]
    B --> N
    C --> N
    D --> O[Legacy app remains independent]
    E --> F[Domain scope decision]
    F -->|Required| A
    F -->|Not required| O
```

## 3. Verified risks and corrections

| Finding | Evidence | Proposed correction |
| --- | --- | --- |
| Identity mismatch | 1,411 profiles; 26 Auth users; 26 matching IDs and 1,385 unmatched | Classify unmatched profiles; do not assume they are accounts, delete them or auto-create logins. Use trusted issuer+subject mapping and explicit import policy. |
| Duplicate rental references | leads has listing_id and apartment_id; nine differ including null differences; zero conflicting non-null IDs; zero showing-to-lead apartment mismatches | One canonical listing FK for listing-specific leads; preserve general enquiries and legacy mapping. Resolve missing values rather than invent IDs. |
| Cyclic payments dependency | event_orders.payment_id and payments.event_order_id are both nullable FKs; zero mismatch on checked linked orders | Prefer one owning payment-to-order relationship after validating payment attempt/refund semantics and booking references; preserve provider event/intent IDs. |
| Cross-schema dependency | partners references sponsor.organizations, partner_organizations, landlord_profiles and profiles | Keep only required partner relations; deliberately map optional sponsor link instead of replaying sponsor schema wholesale. |
| Legacy search and vectors | Three vector(768) columns and 140 rows; six semantic/hybrid functions are invoker | Regenerate from canonical documents with model/version/hash; keep structured fallback. Benchmark exact search first, then HNSW if warranted. |
| Privileged functions | ticket checkout/finalize/refund/validate and admin viewing functions include SECURITY DEFINER variants; ticket checkout has both invoker and definer overloads | Inspect signatures, grants, callers, search_path and actor checks; prefer invoker where feasible, least privilege and idempotent atomic operations. |
| Business approval gates | legacy event approval FK and rental test/verification/runtime tables exist | Keep useful history and authorized admin actions; remove only commercial blocking predicates in the new business baseline; never edit legacy, retain auth and audit. |

## 4. Legacy relationship diagrams (observed FK edges, selected subset)

Flowcharts deliberately omit cardinalities because uniqueness/nullability are not verified for every FK. Arrows go from referencing child to referenced parent. Not all relationships are shown.

```mermaid
flowchart LR
    apartments --> landlord_profiles
    apartments --> auth_users[auth.users]
    landlord_profiles --> auth_users
    rental_listing_images --> apartments
    listing_embeddings --> apartments
    leads --> apartments
    leads --> profiles
    leads --> partners
    leads --> neighborhoods
    leads --> trips
    showings --> leads
    showings --> apartments
    showings --> trips
    partners --> profiles
    partners --> landlord_profiles
    partners --> partner_organizations
    partners --> sponsor_orgs[sponsor.organizations]
    partner_members --> profiles
    partner_members --> partners
```

```mermaid
flowchart LR
    event_orders --> events
    event_orders --> event_tickets
    event_orders --> event_promo_codes
    event_orders --> auth_users[auth.users]
    event_orders --> payments
    payments --> event_orders
    event_orders --> trips
    event_tickets --> events
    event_attendees --> event_orders
    event_attendees --> event_tickets
    event_attendees --> events
    event_order_refunds --> event_orders
    event_check_ins --> event_attendees
    event_check_ins --> events
    events --> event_venues
    events --> profiles
    events --> approval_requests
    event_embeddings --> events
```

## 5. Target logical ERDs — Rentals schema reference and other proposals

Use existing names where possible to reduce adapter changes; naming and cardinalities below are design proposals. Keep Supabase business data distinct from Railway native PostgreSQL and private Mastra storage. One trusted actor identity; no cross-database FKs.

### Identity, rental CRM and partners

The 12-table design from merged [PR #17](https://github.com/amoai-tech/Open-mde/pull/17) (declarative package reviewed at 78131de4). The reviewed migration pair is active in hosted Supabase as of December 2, 2026; see the [activation status](database-architecture.md#4-rentals-business-schema--one-reference). Hosted identity, permission and workflow proof remain separate work; the ERD does not certify the full package. This is the single Rentals diagram; SQL is authoritative. The other module diagrams below remain logical proposals.

```mermaid
erDiagram
    PROFILE ||--o{ USER_ROLE : holds
    PROFILE ||--o| LANDLORD_PROFILE : represents
    PROFILE ||--o{ PARTNER : owns
    PROFILE ||--o{ PARTNER_MEMBER : joins
    PARTNER ||--o{ PARTNER_MEMBER : contains
    LANDLORD_PROFILE o|--o| PARTNER : affiliates
    LANDLORD_PROFILE ||--o{ APARTMENT : manages
    NEIGHBORHOOD ||--o{ APARTMENT : locates
    RENTAL_LISTING_SOURCE o|--o{ APARTMENT : supplies
    APARTMENT ||--o{ RENTAL_LISTING_IMAGE : includes
    APARTMENT ||--o{ LEAD : receives
    PROFILE ||--o{ LEAD : requests
    PROFILE ||--o{ LEAD : assigned_agent
    PARTNER o|--o{ LEAD : affiliates
    PROFILE ||--o{ IDEMPOTENCY_KEY : owns
    IDEMPOTENCY_KEY ||--o| LEAD : deduplicates
    LEAD ||--o| SHOWING : schedules
    APARTMENT ||--o{ SHOWING : hosts
```

Each entity denotes its plural SQL table (PROFILE = profiles, USER_ROLE = user_roles, etc.). The 12 public tables include user_roles, partners and partner_members; native issuer/subject is stored on profiles, not a separate actor_identity. Private issuer bindings, provisioning receipts and role audit are separate internal support tables. One landlord profile per owner/broker; a partner may optionally link to that landlord and must match its profile. Each listing requires a neighborhood and landlord, not commercial approval or a partner. Each viewing lead requires its authenticated customer, listing, corresponding landlord and assigned agent; the optional partner must correspond to that landlord. Composite FKs prevent wrong-owner and wrong-apartment links. General legacy inquiries with missing IDs need an explicit mapping/adaptation, not invented IDs. Role assignments are global capabilities, not blanket business access: partner membership and record ownership scope individual actions. The current read policies cover own records and assigned active broker; future agency staff delegation and admin mutation RPCs still need explicit authorization and tests.

One actor-scoped request key (actor_id, operation, key), canonical request hash, one lead and at most one showing in the schema. The future SAN-1762 workflow must atomically claim and finalize the receipt with the lead/showing, reject changed-payload replay and return the persisted result on identical retry. No direct API writes. No inferred booking confirmation. Listing embeddings and partner locations are later modules, not part of the first 12 tables.

Mermaid notation: `||--o{` means each child requires one parent; `o|--o{` means a child may have zero or one parent, and either parent can have many children. Optional parent edges in later conceptual ERDs do not limit the parent to one child. Confirm their nullability from actual domain migrations before implementation.

### Events, ticketing and payments

```mermaid
erDiagram
    PROFILE ||--o{ EVENT : organizes
    EVENT_VENUE o|--o{ EVENT : hosts
    EVENT ||--o{ TICKET_TIER : offers
    EVENT ||--o{ EVENT_ORDER : receives
    PROFILE o|--o{ EVENT_ORDER : buys
    TICKET_TIER ||--o{ EVENT_ORDER : selects
    EVENT_ORDER ||--o{ PAYMENT_ATTEMPT : tracks
    EVENT_ORDER ||--o{ ISSUED_TICKET : issues
    ISSUED_TICKET ||--o{ CHECK_IN : records
    PAYMENT_ATTEMPT ||--o{ REFUND : reverses
    EVENT ||--o{ EVENT_EMBEDDING : indexes
```

Proposed distinction: legacy event_tickets stores ticket definitions referenced by orders/attendees; verify exact semantics and adapt before naming tier/issued-ticket entities. Keep one canonical relationship for payment attempts; unique provider event/intent identifiers scoped by provider/account/mode; verify order currency, amount, refunds, webhook signature and transaction idempotency. No charge or ticket issuance based only on model output or browser return. Reconcile legacy test/live financial records separately, never re-charge on import.

### Restaurants, venues, trips and saved places

```mermaid
erDiagram
    PARTNER o|--o{ RESTAURANT : manages
    RESTAURANT ||--o{ RESTAURANT_MENU_ITEM : lists
    RESTAURANT ||--o{ RESTAURANT_EMBEDDING : indexes
    PARTNER_LOCATION ||--o{ VENUE_EVENT_OFFERING : offers
    PARTNER_LOCATION ||--o{ VENUE_EVENT_PACKAGE : bundles
    RESTAURANT o|--o{ VENUE_BOOKING_REQUEST : receives
    VENUE_ANCHOR o|--o{ VENUE_BOOKING_REQUEST : receives
    PROFILE o|--o{ VENUE_BOOKING_REQUEST : requests
    PROFILE ||--o{ TRIP : plans
    TRIP ||--o{ TRIP_ITEM : contains
    PROFILE ||--o{ COLLECTION : organizes
    COLLECTION o|--o{ SAVED_PLACE : groups
    PROFILE ||--o{ SAVED_PLACE : saves
    TRIP o|--o{ SAVED_PLACE : includes
```

Venue requests must resolve a grounded target and distinguish enquiry from confirmed reservation. Preserve source evidence; do not add duplicate places or reservation engines.

## 6. Search and processing architecture

```mermaid
flowchart TD
    C[Canonical business row change] --> Q[Deduplicated embedding job]
    Q --> W[Scoped worker]
    W --> D[Versioned normalized document]
    D --> M[Embedding model]
    M --> V[(Domain vector table)]
    U[Ask MDE or manual search] --> F[Structured SQL filters]
    F --> H[Hybrid rank when vectors available]
    V --> H
    H --> R[Canonical result IDs and truthful cards]
    F -->|Vector unavailable| R
    W -->|Retryable error| Q
```

Use one shared worker and domain-specific FK-backed vectors, not multiple search engines or unvalidated polymorphic IDs. Current vector dimension 768 is verified; model/version compatibility needs source review. Store content hash and model version; update canonical price immediately. Use B-tree indexes for actual filter/FK patterns, GIN where full-text is useful, vector index only after measured recall/latency; compare query plans and RLS access patterns. Retain exact search as baseline for the small dataset.

## 7. Edge functions, jobs and storage

41 deployed active functions are inventory, not 41 required migrations. Candidate reuse: listing-create, lead-from-form, chat-lead-capture, p1-crm, process-embedding-jobs, ticket-checkout, ticket-payment-webhook, ticket-validate, google-directions, event-staff-link-generator, whatsapp-webhook, outbox-dispatch. Inspect source and callers; verify server authentication for functions with gateway JWT verification disabled (that flag alone is not proof of insecurity). Consolidate manual/AI paths. Sponsor/vote/OpenClaw/Postiz functions are out of first Rentals scope; review before later import. Moderation/approval functions may retain explicit admin actions without blocking development.

Active cron jobs: chat-lead-followup-check, mastra_anonymous_regression_check, mastra_span_retention, mde_cron_history_retention, mdeai_analytics_daily_snapshot, mdeai_embedding_jobs_tick, wait_list_expire_holds. Recreate only jobs owned by the new system, with new credentials and idempotency; never duplicate legacy side effects. Do not copy old job backlog.

| Bucket | Legacy visibility | Target decision |
| --- | --- | --- |
| listing-photos | Public | Select approved-for-import media or labeled development fixtures; validate object paths and source provenance |
| restaurant-photos | Public | Same, at restaurant phase |
| partner-assets | Private | Scoped business access, signed URLs |
| contracts | Private | Explicit retention/import scope only |
| identity-docs | Private | Do not import by default; no development document prerequisite |
| sponsor-assets | Public | Defer to sponsor scope |

Storage metadata alone does not copy object bytes; reconcile object count/checksum, ACLs and references separately. Do not expose private documents or reuse old signed URLs.

## 8. Security and execution

- Identity: native OpenBot Google/Better Auth is selected by merged PR #7; SAN-1760 must prove the trusted transport and server-side role/membership checks. Do not assume old JWT or native OpenBot session is a valid fresh-project Supabase JWT. No email-only mapping.
- Data API: explicit grants and RLS on exposed tables, owner/partner predicates, USING and WITH CHECK, security-invoker views, minimal callable RPC privileges. Keep internal queues, receipts and privileged functions private where supported. New public key is not a permission grant. Secret/service-role keys bypass RLS; no direct privileged business table access or generic proxy. Use scoped roles and verified actor-bound SQL/RPCs, including internal ownership checks.
- Migration: declarative desired state under supabase/schemas/ and pg-delta CLI-generated migrations (PR #17 merged; reviewed pair activated after PR #23); local reset/seed, existing probes and eventual pgTAP coverage, generated types, target-ref guard, separate native and business migration ledgers. Preserve the applied security baseline and documented cluster-role/ownership exceptions. CLI v3 is local by default; inspect command help and explicitly target intended hosted project only when authorized.
- Import: select authorized data with source ID mapping and dependency closure, use labeled development fixtures first; compare counts/checksums, FK integrity, retry and rollback. No writes to legacy and no public cutover without owner authorization.
- Do not drop/replay native extensions on either business database. Keep native OpenBot and Mastra workflow storage private and independently owned.

## 9. Public table candidate inventory

The 144 public table names reported from the historical catalog are classified provisionally. Counts by candidate category: P1 26; Rebuild 18; P0 24; Redesign 9; P2 29; Archive 36; Exclude 2. Priority is sequencing, not permission to copy. Review actual FK closure, columns, views, RLS, routines, grants and code callers before any migration; empty tables may still be required. No rows or secret values included.

| Legacy table | Stage | Candidate decision |
| --- | --- | --- |
| `admin_event_state_audit` | P1 | Adapt events, ticketing and payments |
| `ai_runs` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `analytics_events_daily` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `apartments` | P0 | Reuse rental domain, verify provenance and identifiers |
| `app_runtime_config` | Redesign | Preserve provenance and audit as needed; remove business gates during development |
| `approval_decisions` | Redesign | Preserve provenance and audit as needed; remove business gates during development |
| `approval_requests` | Redesign | Preserve provenance and audit as needed; remove business gates during development |
| `bookings` | P1 | Adapt events, ticketing and payments |
| `budget_tracking` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `collections` | P2 | Adapt trips and discovery |
| `commission_claims` | P2 | Review investment, CRM and partner features |
| `conflict_resolutions` | Redesign | Preserve provenance and audit as needed; remove business gates during development |
| `delivery_receipts` | P0 | Rebuild technical transaction safeguards |
| `developer_lead_registration_stage_events` | P2 | Review investment, CRM and partner features |
| `developer_lead_registrations` | P2 | Review investment, CRM and partner features |
| `development_project_sources` | P2 | Review investment, CRM and partner features |
| `development_projects` | P2 | Review investment, CRM and partner features |
| `development_unit_types` | P2 | Review investment, CRM and partner features |
| `email_outbox` | P2 | Review channel and communication delivery |
| `embedding_jobs` | P0 | Rebuild derived search and operational queues |
| `event_attendee_profiles` | P1 | Adapt events, ticketing and payments |
| `event_attendees` | P1 | Adapt events, ticketing and payments |
| `event_check_ins` | P1 | Adapt events, ticketing and payments |
| `event_embeddings` | P0 | Rebuild derived search and operational queues |
| `event_grounding` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `event_interest_subscriptions` | P1 | Adapt events, ticketing and payments |
| `event_media_assets` | P1 | Adapt events, ticketing and payments |
| `event_order_refunds` | P1 | Adapt events, ticketing and payments |
| `event_orders` | P1 | Adapt events, ticketing and payments |
| `event_promo_codes` | P1 | Adapt events, ticketing and payments |
| `event_signals` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `event_sponsor_placements` | P2 | Review event management and sponsorship |
| `event_sponsors` | P2 | Review event management and sponsorship |
| `event_stakeholders` | P2 | Review event management and sponsorship |
| `event_taxes_and_fees` | P1 | Adapt events, ticketing and payments |
| `event_ticket_taxes_and_fees` | P1 | Adapt events, ticketing and payments |
| `event_tickets` | P1 | Adapt events, ticketing and payments |
| `event_vendors` | P2 | Review event management and sponsorship |
| `event_venues` | P1 | Adapt events, ticketing and payments |
| `event_wait_list` | P1 | Adapt events, ticketing and payments |
| `events` | P1 | Adapt events, ticketing and payments |
| `grounding_failures` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `grounding_quota_log` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `idempotency_keys` | P0 | Rebuild technical transaction safeguards |
| `landlord_inbox` | P2 | Review investment, CRM and partner features |
| `landlord_inbox_events` | P2 | Review investment, CRM and partner features |
| `landlord_profiles` | P0 | Adapt identity and broker membership |
| `leads` | P0 | Reuse rental domain, verify provenance and identifiers |
| `listing_embeddings` | P0 | Rebuild derived search and operational queues |
| `mastra_agent_versions` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_agents` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_ai_spans` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_background_tasks` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_channel_config` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_channel_installations` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_dataset_items` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_dataset_versions` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_datasets` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_experiment_results` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_experiments` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_mcp_client_versions` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_mcp_clients` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_mcp_server_versions` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_mcp_servers` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_memory_run_fences` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_messages` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_observational_memory` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_prompt_block_versions` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_prompt_blocks` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_resources` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_schedule_triggers` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_schedules` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_scorer_definition_versions` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_scorer_definitions` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_scorers` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_skill_blobs` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_skill_versions` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_skills` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_threads` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_workflow_run_entries` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_workflow_run_owners` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_workflow_runs` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_workflow_snapshot` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_workspace_versions` | Archive | Legacy runtime; retain in old system; no default clone |
| `mastra_workspaces` | Archive | Legacy runtime; retain in old system; no default clone |
| `neighborhood_profiles` | P0 | Reuse rental domain, verify provenance and identifiers |
| `neighborhoods` | P0 | Reuse rental domain, verify provenance and identifiers |
| `notifications` | P2 | Review channel and communication delivery |
| `outbox` | P0 | Rebuild technical transaction safeguards |
| `partner_assets` | P2 | Review investment, CRM and partner features |
| `partner_commission_agreements` | P2 | Review investment, CRM and partner features |
| `partner_drafts` | P2 | Review investment, CRM and partner features |
| `partner_locations` | P0 | Adapt identity and broker membership |
| `partner_members` | P0 | Adapt identity and broker membership |
| `partner_organizations` | P0 | Adapt identity and broker membership |
| `partner_services` | P2 | Review investment, CRM and partner features |
| `partners` | P0 | Adapt identity and broker membership |
| `payments` | P1 | Adapt events, ticketing and payments |
| `place_details_cache` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `places_search_cache` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `proactive_suggestions` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `profiles` | P0 | Adapt identity and broker membership |
| `property_verifications` | Redesign | Preserve provenance and audit as needed; remove business gates during development |
| `query_embedding_cache` | P0 | Rebuild derived search and operational queues |
| `rate_limit_hits` | P0 | Rebuild technical transaction safeguards |
| `rental_applications` | P2 | Review investment, CRM and partner features |
| `rental_freshness_log` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `rental_grounding` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `rental_listing_images` | P0 | Reuse rental domain, verify provenance and identifiers |
| `rental_listing_sources` | P0 | Reuse rental domain, verify provenance and identifiers |
| `rental_runtime_settings` | Redesign | Preserve provenance and audit as needed; remove business gates during development |
| `rental_search_sessions` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `rental_signals` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `rental_test_access` | Redesign | Preserve provenance and audit as needed; remove business gates during development |
| `rental_test_events` | Redesign | Preserve provenance and audit as needed; remove business gates during development |
| `restaurant_embeddings` | P0 | Rebuild derived search and operational queues |
| `restaurant_menu_items` | P1 | Adapt restaurant and venue functionality |
| `restaurant_partner_assignment_audit` | P1 | Adapt restaurant and venue functionality |
| `restaurants` | P1 | Adapt restaurant and venue functionality |
| `revenue_ledger` | P1 | Adapt events, ticketing and payments |
| `saved_places` | P2 | Adapt trips and discovery |
| `search_grounding_quota_log` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `search_logs` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `showings` | P0 | Reuse rental domain, verify provenance and identifiers |
| `signal_generation_logs` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `spatial_ref_sys` | Exclude | Extension-owned data or unrelated voting scope |
| `suppression_list` | P0 | Rebuild technical transaction safeguards |
| `tourist_destinations` | P2 | Adapt trips and discovery |
| `trip_items` | P2 | Adapt trips and discovery |
| `trips` | P2 | Adapt trips and discovery |
| `user_preferences` | P2 | Adapt trips and discovery |
| `user_roles` | P0 | Adapt identity and broker membership |
| `venue_anchors` | P1 | Adapt restaurant and venue functionality |
| `venue_booking_requests` | P1 | Adapt restaurant and venue functionality |
| `venue_event_offerings` | P1 | Adapt restaurant and venue functionality |
| `venue_event_packages` | P1 | Adapt restaurant and venue functionality |
| `venue_signals` | Rebuild | Derived data, caches, telemetry and monitoring; do not copy backlog by default |
| `venue_source_evidence` | P1 | Adapt restaurant and venue functionality |
| `verification_requests` | Redesign | Preserve provenance and audit as needed; remove business gates during development |
| `vote_consumed_nonces` | Exclude | Extension-owned data or unrelated voting scope |
| `wa_outbox` | P2 | Review channel and communication delivery |
| `whatsapp_conversations` | P2 | Review channel and communication delivery |
| `whatsapp_messages` | P2 | Review channel and communication delivery |
| `whatsapp_subscriptions` | P2 | Review channel and communication delivery |

## 10. Documentation and verification references

- [Supabase migrations](https://supabase.com/docs/guides/deployment/database-migrations) — Firecrawl retrieved guide updated Nov 2, 2026.
- [Supabase CLI v3 changes](https://supabase.com/changelog/supabase-cli-v3) — changelog reviewed using Firecrawl.
- [Secure Data API](https://supabase.com/docs/guides/api/securing-your-api) and [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) — Context7 Supabase documentation, explicit grants and invoker views.
- [HNSW indexes](https://supabase.com/docs/guides/ai/vector-indexes/hnsw-indexes) — Supabase docs MCP; choose matching operator and benchmark.
- [Hybrid search](https://supabase.com/docs/guides/ai/hybrid-search), [Storage access](https://supabase.com/docs/guides/storage/security/access-control), [Mermaid ER](https://mermaid.js.org/syntax/entityRelationshipDiagram.html).
- [Native architecture and database boundaries](database-architecture.md), [legacy source repository](https://github.com/amoai-tech/mdeai).

**Remaining:** Full source/caller and function/trigger dependency closure, remaining domain schema activation, live privilege testing, identity mapping validation and imported-row reconciliation. See SAN-1759 for the merged inventory and merged PR #17 for the schema design and disposable tests; see the architecture guide for the December 2 migration status. This audit is not implementation completion. No database writes or private record exports.
