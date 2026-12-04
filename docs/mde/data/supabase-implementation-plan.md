# MDE OpenBot — Supabase implementation plan

**Audit date:** December 4, 2026, America/Bogota. **Status:** implementation guide committed and indexed in [PR #49](https://github.com/amoai-tech/Open-mde/pull/49); not merged or public-launch authorization. **Existing owner:** [SAN-1757 — New Supabase epic](https://linear.app/amo100/issue/SAN-1757), with domain implementation in its existing children and product epics. Repository location: `docs/mde/data/supabase-implementation-plan.md`, already linked from the [database documentation index](README.md) in PR #49. No new Linear epic or competing schema source.

## 1. Executive decision

Keep the fresh business database and incrementally migrate only the necessary MDE domain features. Reuse native OpenBot for accounts, sessions, organizations, conversations, bots, skills, apps, routines and governed tools. Mastra executes typed domain operations; Supabase is the canonical business record store. Do not copy legacy runtime tables, entire migration history, approval predicates or unrelated modules. Build real transactions now; only explicit owner authorization initiates public-launch certification. Preserve security, user consent, truthful provenance, lawful media, RLS, record authorization and transaction integrity throughout.

Current source: [Open-mde main inspected at 54547162](https://github.com/amoai-tech/Open-mde/tree/545471621d825a2786ab4a2c224cb4656d94147a); [legacy MDE main inspected at 75419a3e](https://github.com/amoai-tech/mdeai/tree/75419a3e6b88176dbc7dd1d32a14e87ad43f431f). GitHub source is not deployed-image evidence. Native OpenBot v1.2.7 is the source reference; verify actual Railway digest and runtime separately. Supabase CLI 3.2.0 / pg-delta remains the repository-pinned migration workflow. The owner workstation was offline at audit; the audit was read-only, and no local worktree, generated migration, runtime test or hosted write was performed. The guide and index were subsequently committed through GitHub in PR #49. This guide supplements the [existing database architecture](https://github.com/amoai-tech/Open-mde/blob/main/docs/mde/data/database-architecture.md), [legacy migration inventory](https://github.com/amoai-tech/Open-mde/blob/main/docs/mde/data/supabase-migration.md) and [canonical database workflow](https://github.com/amoai-tech/Open-mde/blob/main/supabase/README.md). Refresh all dated evidence before execution.

### Diagram 1 — Target ownership architecture

Owner: SAN-1758/1760/1761/1720/1780. Use to ensure only one owner per store; not proof of deployed connections.

```mermaid
flowchart TD
  U[Customer or business] --> O[Native OpenBot workspace]
  O --> A[Verified native session]
  O --> P[(Native operational PostgreSQL)]
  O --> I[CopilotKit Intelligence threads and memory]
  A --> M[Managed Mastra and trusted actor]
  A --> S[Shared authorized business service]
  M --> S
  S --> R[Restricted SQL roles and RPCs]
  R --> D[(New MDE Supabase)]
  S --> B[Private business media resolver]
  B --> D
  L[(Legacy MDE Supabase)] -.->|Reviewed selective import| D
  T[Declarative schemas and CLI ledger] --> D
```

## 2. Current live database audit

Source: project-scoped Supabase MCP read-only catalog and aggregate queries on December 4. No personal rows, secrets, raw images or customer contact values exported. Counts are exact where stated; catalog estimates are not substitutes for exact counts.

| Metric | Legacy MDE (medellin) | New MDE (mdeai open) |
| --- | --- | --- |
| Dashboard | https://supabase.com/dashboard/project/zkwcbyxiwklihegjhuql | https://supabase.com/dashboard/project/gczueoawsjyockieqqqg |
| PostgreSQL | 17.6.1.063 | 17.12.0.002 |
| Database size, bytes | 107,367,571 | 14,816,947 |
| Public tables | 144 | 12 |
| Public RLS enabled | 143/144 (exception: extension spatial_ref_sys) | 12/12 |
| Other application tables | 60 across 9 inspected non-public schemas | 3 in mde_private; all RLS enabled |
| Migration receipts | 260; latest 20261122193000 | 6; latest 20261202194604 |
| Auth users | 26 | 7 (not proof of native identity mapping) |
| Storage buckets | 6 | 1 private listing-photos |
| Active Edge Functions | 41 | 0 |
| Active cron jobs | 7 | Not separately verified; pg_cron absent |
| Installed extensions | vector 0.8.0, PostGIS 3.3.7, pg_trgm, pg_cron, pg_net, citext, hypopg, index_advisor plus platform extensions | plpgsql, pg_stat_statements, uuid-ossp, pgcrypto, supabase_vault; no vector/PostGIS/pg_trgm |

Legacy additional application schemas: hermes 5, marketing 12, mde_maintenance 2, openclaw 4, outreach 6, paperclip 5, postiz 5, sponsor 10, vote 11 (60 total). Managed auth/storage and extension schemas are excluded from business table counts. Legacy 36 public tables have FORCE RLS (Mastra storage). Do not assume FORCE RLS is necessary on all new tables; verify actual execution role and ownership.

### Domain inventory (exact counts for selected records)

| Domain/table | Legacy | New | Decision |
| --- | ---: | ---: | --- |
| apartments | 45 | 45 | Already imported; retain IDs, recheck field/owner parity, no blind reimport |
| neighborhoods | 13 | 14 | 13 source + explicit pending-location record; return unknown as null |
| rental_listing_images | 500 | 500 | Keep private association, verify actual bytes and signing |
| profiles | 1411 | 3 | Selective verified issuer/subject mapping; 26 legacy profiles match auth.users, 1385 do not |
| partners / partner_members | 14 / 8 | 19 / 19 (catalog estimates) | Reconcile source/target identity and roles, do not assume equal records |
| leads / showings | 19 / 8 | 0 / 0 | Build real new workflow first; historical records need explicit migration policy |
| events / event_venues | 51 / 7 (venue estimate) | Absent | Selectively adapt event discovery + organizer ownership |
| event_tickets / event_orders / event_attendees | 6 / 50 / 55 | Absent | Adapt safe inventory/order/attendee model, never replay historic payments |
| event_order_refunds / payments | 4 / 3 | Absent | Reconcile provider IDs and relationships; test mode only during development QA |
| restaurants / venue_anchors | 44 / 30 | Absent | Selective canonical place/venue data, keep provenance |
| bookings / venue_booking_requests | 7 / 1 | Absent | Build authorized request workflow; no fabricated confirmation |
| trips / trip_items / tourist_destinations | 2 / 4 / 23 | Absent | Selectively adapt saved itinerary model |
| saved_places | 0 | Absent | Implement minimal scoped save only when native equivalent is not sufficient |
| listing/event/restaurant embeddings | 45 / 51 / 44 | Absent | Regenerate against canonical text, model and content hash; vector(768) observed in old tables |

Legacy storage: `listing-photos` public (506 objects), `partner-assets` private (36 objects), `identity-docs` private (0), `contracts` private (0), `sponsor-assets` public (0), `restaurant-photos` public (0). New listing-photos private (500 objects). These are metadata counts; object content, rights and signed URL delivery are not proven. New 45 apartments, 500 photo rows and 14 neighborhoods are exact current counts. Matching counts do not prove row equality.

### Security findings and risks

- New project: advisors completed security/performance/health; leaked-password protection disabled warning. Assess actual Supabase Auth usage and entitlement; native Google/Better Auth is the selected customer authority. Do not introduce a second login to silence an advisor.
- Legacy: critical advisor finding on `public.spatial_ref_sys` (extension-managed table); inspect exposed API/grants and extension requirements separately. 16 anonymous and 56 authenticated SECURITY DEFINER execution warnings (overlapping categories, not 72 unique vulnerabilities); verify exact signatures/callers, actor checks and intended public behavior before changing grants. Three apartment policy initialization-plan performance findings; measure and correct in legacy owner if relevant. Other advisor items were not fully enumerated in this review. Do not apply blanket legacy changes or copy its ACLs.
- New inspected capability-role memberships show postgres only as direct member of the four capabilities; no dedicated non-admin runtime login demonstrated. Inspect NOLOGIN/NOINHERIT/NOBYPASSRLS attributes and effective grants, then test real restricted login. Administrative SQL reads are not runtime authorization proof.
- New private functions observed: business_actor_id(), prevent_role_history_removal(), audit_user_role(), ensure_profile(p_issuer text,p_subject text,p_email text,p_name text), search_rentals(p_neighborhood_slug text,p_max_monthly numeric,p_currency text,p_min_bedrooms integer,p_furnished boolean,p_limit integer). ensure_profile is definer; search is invoker. No atomic viewing writer in this catalog. Do not infer absence of every possible service implementation; inspect current source before adding one.
- Existing core profile has email, but no proven assigned-broker contact read path. Verify scoped contact requirements, reuse private service or implement minimum consented contact projection; do not grant broad profile access.

## 3. Existing schema and MVP ownership

The declarations under `supabase/schemas/` own actual columns, constraints, indexes, policies and function definitions. Do not create another schema design from a conceptual diagram.

| Existing public table | Core responsibility | Missing proof or next operation |
| --- | --- | --- |
| profiles | Canonical verified native identity | Real two-user sync and scoped contact read |
| user_roles | Application role grants | Grant/revoke/restore and denial under actual runtime |
| landlord_profiles | Listing owner/agent relationship | Authorized write/assignment, real broker scope |
| partners | Business identity | Real authorized management and membership lifecycle |
| partner_members | Business membership | Cross-business and revoked member denial |
| neighborhoods | Canonical location references | Accurate location label and unknown handling |
| apartments | Canonical rental record | Exact-ID details, authorized edit/publish, search proof |
| rental_listing_sources | Truthful provenance | Preserve original source references; authorized updates |
| rental_listing_images | Ordered private object references | Bounded gallery, signing, upload lifecycle |
| leads | Customer request and assigned agent | Narrow authorized create and status transitions |
| showings | Unique lead-linked viewing | Atomic create, requested/confirmed/completed/cancelled |
| idempotency_keys | Actor-scoped receipts | Stable key/hash conflict, safe retry, read-back |

Private tables: profile_issuers, profile_provision_audit, user_role_events. Keep their restricted ownership and audit protections. The new tables all have RLS enabled, but landlord_profiles and rental_listing_sources have no policies in inspected catalog; this is not itself a bug if no intended direct access exists. Verify grants and intended service operations rather than add broad policies.

### Diagram 2 — Existing logical relationships (selected edges)

Owner: SAN-1760/1761/1762. Not a complete ERD; exact composite FK and uniqueness definitions are in SQL. Reuse existing [canonical Rentals ERD](https://github.com/amoai-tech/Open-mde/blob/main/docs/mde/data/supabase-migration.md#identity-rental-crm-and-partners).

```mermaid
erDiagram
  PROFILES ||--o{ USER_ROLES : receives
  PROFILES ||--o| LANDLORD_PROFILES : represents
  PROFILES ||--o{ PARTNER_MEMBERS : joins
  PARTNERS ||--o{ PARTNER_MEMBERS : contains
  LANDLORD_PROFILES ||--o{ APARTMENTS : manages
  NEIGHBORHOODS ||--o{ APARTMENTS : locates
  APARTMENTS ||--o{ RENTAL_LISTING_IMAGES : has
  APARTMENTS ||--o{ LEADS : receives
  PROFILES ||--o{ LEADS : requests
  LANDLORD_PROFILES ||--o{ LEADS : assigned_agent
  PARTNERS o|--o{ LEADS : optional_scope
  LEADS ||--o| SHOWINGS : links
  PROFILES ||--o{ IDEMPOTENCY_KEYS : owns
  IDEMPOTENCY_KEYS ||--o| LEADS : guards
```

Critical exact relationships: leads(apartment_id,landlord_id) → apartments(id,landlord_id); leads(landlord_id,assigned_agent_id) → landlord_profiles(id,user_id); leads(partner_id,landlord_id) → partners(id,landlord_profile_id); leads(user_id,request_operation,idempotency_key) → idempotency_keys(actor_id,operation,key); showings(lead_id,apartment_id) → leads(id,apartment_id). Inspect actual current declarations before modifying. Do not invent agency delegation or weaken FK to create a request. The stable intent key is 1–200 nonblank characters, independent of server-calculated lowercase 64-character SHA-256 request_hash. Composite PK prevents same-actor operation/key duplicates.

## 4. Linear task tracker — current status and action

Source: saved MDE Open Linear view and direct issue reads (Dec 4). Titles/status are snapshots. Formal edges are recorded only where verified; recommended engineering order is not a change to dependencies.

| Task | Current status | Existing responsibility / next proof |
| --- | --- | --- |
| [SAN-1757](https://linear.app/amo100/issue/SAN-1757) — EPIC · New Supabase — Build OpenBot Native PostgreSQL and Migrate Essential MDE Features | Done | Foundation tracker, not complete MVP. Keep status unchanged unless owner decides; reference active children. |
| [SAN-1758](https://linear.app/amo100/issue/SAN-1758) — New Supabase 01 — Run OpenBot on isolated native PostgreSQL | Done | Native store separate, verify current image persistence/restart/restore |
| [SAN-1759](https://linear.app/amo100/issue/SAN-1759) — New Supabase 02 — Inventory MDE dependencies and design a clean business schema | Done | Existing catalog and manifest; reuse for later domains and refresh before import |
| [SAN-1760](https://linear.app/amo100/issue/SAN-1760) — New Supabase 03 — One MDE login for customers, brokers and businesses | Done | Implementation evidence exists; hosted actor isolation not certified |
| [SAN-1761](https://linear.app/amo100/issue/SAN-1761) — New Supabase 04 — Build the database for rentals, photos, customers and viewings | In Progress | Missing narrow transaction/data operations and security proof |
| [SAN-1762](https://linear.app/amo100/issue/SAN-1762) — Mastra 05 — Find real Supabase apartments and request viewings in Ask MDE | In Progress | Restricted search/details, consent and atomic request |
| [SAN-1763](https://linear.app/amo100/issue/SAN-1763) — New Supabase 06 — Test and safely release the new MDE database without disrupting the existing app | In Progress | Ledger reconciliation, reviewed release, actual target backup/restore and read-back |
| [SAN-1777](https://linear.app/amo100/issue/SAN-1777) — MDE Open — Bring existing apartments, neighborhoods and real photos into the new MDE | Done | Fixed source snapshot, not ongoing enrichment |
| [SAN-1780](https://linear.app/amo100/issue/SAN-1780) — MCP 01 — Verify Ask MDE knows which customer is signed in | In Progress | Trusted actor handoff, forged identity denial |
| [SAN-1765](https://linear.app/amo100/issue/SAN-1765) — Mastra 06 — Find relevant rentals, events and places with accurate AI search | Backlog | Structured-first vector/hybrid ranking after core proof |
| [SAN-1766](https://linear.app/amo100/issue/SAN-1766) — Mastra 07 — Test real Ask MDE searches, viewings and customer privacy | In Progress | Actual signed-in search, receipt, broker/customer and outsider tests |
| [SAN-1781](https://linear.app/amo100/issue/SAN-1781), [SAN-1782](https://linear.app/amo100/issue/SAN-1782), [SAN-1783](https://linear.app/amo100/issue/SAN-1783), [SAN-1784](https://linear.app/amo100/issue/SAN-1784) | Todo | Scoped viewing reads, integration, two-user denial and handoff |
| [SAN-1779](https://linear.app/amo100/issue/SAN-1779) — MDE Open — Let customers securely ask AI for their apartment viewings | Todo | Integrate real actor-scoped read-back |
| [SAN-1769](https://linear.app/amo100/issue/SAN-1769) — MDE Open — Create, edit, upload photos and publish real rental listings | Backlog | Authorized listing updates and enrichment, not snapshot reimport |
| [SAN-1727](https://linear.app/amo100/issue/SAN-1727) — MDE Open 12 — Rentals Discovery and Viewing System | In Progress | Complete customer rental journey |
| [SAN-1728](https://linear.app/amo100/issue/SAN-1728) — MDE Open 13 — OpenBot Rental CRM | Backlog | Broker scope, management and reports |
| [SAN-1729](https://linear.app/amo100/issue/SAN-1729), [SAN-1731](https://linear.app/amo100/issue/SAN-1731), [SAN-1770](https://linear.app/amo100/issue/SAN-1770) | Backlog | Event discovery/organizer, Stripe/ticketing, organizer analytics |
| [SAN-1730](https://linear.app/amo100/issue/SAN-1730), [SAN-1732](https://linear.app/amo100/issue/SAN-1732), [SAN-1773](https://linear.app/amo100/issue/SAN-1773) | Backlog | Local discovery, venue bookings and partner workspace |
| [SAN-1745](https://linear.app/amo100/issue/SAN-1745) | Backlog | Multi-day trips and itineraries |
| [SAN-1737](https://linear.app/amo100/issue/SAN-1737) | Backlog | Native connections and personalized memory |
| [SAN-1718](https://linear.app/amo100/issue/SAN-1718), [SAN-1750](https://linear.app/amo100/issue/SAN-1750) | Canceled | Superseded architecture/proof scope; do not reopen or duplicate |

Verified direct blockers: 1760 ← 1758/1759; 1761 ← 1759/1760; 1762 ← 1742/1720/1760/1761; 1763 ← 1734/1762/1761; 1765 ← 1761. No direct blockers recorded for 1757/1758/1759/1777/1780. Independent local work can begin while upstream acceptance remains open. Do not change formal edges without owner direction. Before implementation read full task and related PRs.

## 5. CORE — foundation and release safety (P0)

### Step C1 — Confirm existing owners and exact target

Owners SAN-1758/1759/1761/1763. Read AGENTS, tasks and supabase skills; inspect actual main/active PRs, clean owning worktree, pinned CLI, schema files, hosted ledger and Railway configuration names. Use native operational PostgreSQL independently; new MDE business project only for business SQL, legacy read-only as migration source. Do not publish private data or credentials. Verify actual runtime image, not source pin alone.

References and use:
- https://github.com/CopilotKit/OpenBot/tree/main/docs — discover native capabilities, then compare with source pin.
- https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/architecture.md — preserve native security and storage boundaries; no separate chat database.
- https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/api-and-migrations.md — keep native schema/API backward compatible; native migrations never target business Supabase.
- https://github.com/amoai-tech/Open-mde/blob/main/AGENTS.md — apply fork rules and owner priorities.
- https://github.com/amoai-tech/Open-mde/tree/main/.claude/skills/supabase — inspect relevant specialized references rather than load every skill.

### Step C2 — Reconcile and test migration ledger

Owner SAN-1763 with SAN-1761/1725. Six hosted receipts still observed on Dec 4; seven migration files on inspected main. Prior normalized SQL comparison from Dec 2 does not establish full parity. Keep exact original statements and metadata; do not rerun a historical migration or mark it applied without reviewed reconciliation evidence.

| Main version | Hosted receipt | Status |
| --- | --- | --- |
| 20261130205557 | Same | Security baseline |
| 20261202041647 | Same | Capability roles |
| 20261202041853 | Same | Core schema |
| 20261202071232 | Same | Neighborhood import |
| 20261202144000 | 20261202194604 | Prior normalized SQL equivalence; different receipt |
| 20261202144500 | 20261202194111 | Prior normalized SQL equivalence; different receipt |
| 20261202202718 | Absent | Generated reconcile still pending; do not mark applied based on similar body |

1. Read actual ledger statements and compare schemas/functions/ACLs/ownership and platform prerequisites. Document exact alias correspondence, actual differences and chosen reconciliation approach. Preserve applied files.
2. Make desired changes in declarations first. Maintain cluster-role DDL and function owner ordering exceptions documented in repo. Do not use hosted SQL editor, live diff or native Drizzle.
3. Use CLI 3.2.0 and existing disposable runner `bash supabase/probes/run_supabase_rebuild_local.sh --generate migration_name` only when declarations change. Review generated SQL. Generation exits before replay: maintain reviewed exact `expected_plan`, `expected_prior` and ledger assertions in runner; test actual predecessor and original baseline, no pending after repeat. Do not derive expected values from actual plan output.
4. Run existing local probes, type comparison, drift and advisors. Require independently verified release package. Only the authorized release operator may apply to the explicit new target after actual backup and separate restore, exact plan and TLS verification. This hosted release requirement does not block unrelated local development.

References and use:
- https://supabase.com/changelog.md — check breaking changes; Dec 1 storage versioning is public alpha, not automatic backup strategy or dependency.
- https://supabase.com/docs/guides/local-development/declarative-database-schemas — use desired state, generation and review with pinned CLI rather than current docs' unverified flags.
- https://github.com/amoai-tech/Open-mde/blob/main/supabase/README.md — canonical workflow, custom roles and type generation.
- https://supabase.com/docs/reference/cli/supabase-migration-repair — understand that ledger repair changes metadata; it does not apply SQL or prove parity.
- https://github.com/amoai-tech/Open-mde/blob/main/supabase/activation.md — use release protocol, refresh historical first-release assumptions for current target.

### Diagram 3 — Safe migration flow

Owner SAN-1763. Actual implementation begins with the current ledger; no blind apply.

```mermaid
flowchart TD
  A[Inspect actual target ledger and catalog] --> B[Compare declarations and reviewed migrations]
  B --> C{New schema change required?}
  C -->|Yes| D[Edit declarations and generate in disposable DB]
  C -->|No| E[Review ledger reconciliation]
  D --> F[Review SQL and exact replay expectations]
  E --> F
  F --> G[Fresh and incremental replay and ACL tests]
  G --> H{All applicable checks pass?}
  H -->|No| B
  H -->|Yes| I[Independent review and backup restore proof]
  I --> J[Authorized explicit target dry run]
  J --> K[Reviewed activation and read back]
```

### Step C3 — One native identity, restricted database roles and API exposure

Owners SAN-1760/1719/1780/1720. Reuse `examples/mde/data/` and native session verification; verified issuer and subject map to one stable profile. Native session is not a Supabase JWT. A shared service token is not customer identity. No email-only linking, client-editable authorization metadata or duplicate customer login. Inspect actual issuer binding and dedicated non-admin runtime login. Use transaction-local server-authorized actor context only through a restricted role. Validate actual session and membership, scope every business query/child tool and clear context across pooled connections. Verify exact Data API exposure, role/schema/table/column/function grants separately from RLS. Keep private functions unexposed; do not enable generic service-role table access. Prefer invoker; narrowly scoped reviewed definer only when genuinely required with restricted owner, explicit grants and fixed search_path. Add writer capabilities only for actual domain needs. Prove allow/deny under actual login including revoked role, wrong actor, expired session and cross-user isolation. Audit admin grant/revoke/restore while no commercial verification prerequisite is imposed.

References and use:
- https://github.com/amoai-tech/Open-mde/blob/main/examples/mde/data/runtime.md — approved restricted profile runtime configuration and TLS.
- https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/agent-frameworks.md#mastra — trusted transport and per-run guidance; verify installed adapter and do not infer user identity from guidance.
- https://supabase.com/docs/guides/database/postgres/row-level-security — explicit policies with actor scope; both USING and WITH CHECK where applicable. Adapt to native actor rather than blindly use auth.uid().
- https://supabase.com/docs/guides/api/securing-your-api — review explicit Data API grants and exposed schemas.
- https://supabase.com/docs/guides/database/connecting-to-postgres — choose appropriate direct/session/transaction pooler and driver behavior; use approved TLS, connection limits and transaction-local role handling. No guessed connection string.

### Diagram 4 — Trusted identity and scoped access

```mermaid
sequenceDiagram
  actor U as Native user
  participant O as OpenBot
  participant P as Profile service
  participant S as Authorized business service
  participant D as Supabase
  U->>O: Sign in
  O-->>U: Native session
  U->>P: Profile request with session
  P->>O: Verify native session and membership
  O-->>P: Native person
  P->>D: Restricted ensure_profile
  D-->>P: Stable profile UUID
  P-->>U: Profile reference only
  U->>O: Search or request viewing
  O->>S: Verified actor via trusted server path
  S->>D: Scoped role and transaction context
  D-->>S: Authorized result
  S-->>O: Validated response or safe denial
```

### Step C4 — Storage and selective inventory maintenance

Owners SAN-1768/1769; SAN-1777 source snapshot. Keep existing private listing-photos; sign only associated authorized objects, cap image projection to current contract, verify size/type constraints and object lifecycle. Avoid arbitrary URL proxy or raw paths in browser. Original importer accepts exact 45-apartment/500-image snapshot and rejects changed rows. For verified corrections use separately reviewed scoped update by canonical ID and expected version; preserve ownership/provenance, reject conflicts, audit changes, test repeat no-op. Do not modify the fixed importer. Prior gaps (Dec 2) 21 apartments without photo references, 20 unknown neighborhood, 14 missing coordinate pairs; refresh counts before enrichment. Missing information is not a development gate.

References: https://supabase.com/docs/guides/storage/security/access-control — private scoped object access; https://supabase.com/docs/reference/javascript/storage-from-createsignedurl — short-lived signed delivery; https://github.com/amoai-tech/Open-mde/blob/main/supabase/import/render_rental_import.py — preserve fixed snapshot digest and guard; https://github.com/amoai-tech/Open-mde/blob/main/supabase/schemas/public/tables/rental_listing_images.sql — use actual association/order constraints.

## 6. MVP — real business features (P0/P1)

MVP sequence is recommended development delivery order, not public-launch certification. Rental first, then events/tickets, local bookings and trips. Work independently on fixtures and proposed schemas where dependencies permit. Keep one canonical SQL/service owner for both manual UI and Mastra tools.

### Step M1 — Rental discovery and exact detail

Owners SAN-1762/1725/1792/1778. Reuse existing private search_rentals and shared discovery contract. Test actual restricted runtime: hard filters for area, budget/currency, bedrooms and furnishing; exact ordered IDs against independent SQL; no fabricated total, price, location, freshness or availability. Preserve microsecond timestamp precision before mapping. Search returns all image paths ordered by sort_order,id; current mapper limit is 50 paths / 20 resolved media, so bound projection (or reuse equivalent current shared behavior) without dropping the rental. Regression: 51 images with tied sort orders retain same rental IDs and first 50 ordered paths. Unknown locations remain list records. Do not require vectors or Maps before real search.

References: https://github.com/amoai-tech/Open-mde/blob/main/supabase/schemas/mde_private/functions/search_rentals.sql — use existing RPC signature/ordering; https://github.com/amoai-tech/Open-mde/blob/main/app/src/lib/mde/discovery-contract.ts — parse actual DTO/selection/revision; https://mastra.ai/docs/agents/tools — match pinned tool API, keep actor server-only; https://github.com/CopilotKit/OpenBot/blob/v1.2.7/examples/fintech/skills.yaml — adapt skill declarations, verify actual tool grants (names alone grant nothing).

### Step M2 — Atomic viewing, customer receipt and broker read-back

Owners SAN-1761/1762/1779/1781/1782/1783/1728. Define proposed narrow service operations getRentalDetails, prepareViewing, requestViewing, getViewingReceipt, getMyViewings, getBrokerLeads, updateViewingStatus. These names are design, not existing RPC claims. Use actual table constraints and authorized role; prepare is read-only, verified-profile contact prefill with validated missing fallback, consent bound to normalized intent. Stable idempotency key remains independent of canonical server-side SHA-256 digest; serialize same key under unique actor/operation/key, compare digest, create one lead and one showing and complete receipt in one transaction. Reauthorize before replay. Confirmed rollback leaves nothing; lost commit acknowledgement is unknown, reconcile same key, never generate a new key on retry. Requested preferred time is not confirmed availability. Broker status update is authorized with expected state/version; customer reads persisted outcome. Scope contact only to authorized parties. No paper-based ownership/verification gate.

References: https://supabase.com/docs/guides/database/functions — explicit narrow RPC grants; https://www.postgresql.org/docs/current/tutorial-transactions.html — atomicity; https://www.postgresql.org/docs/current/sql-insert.html — unique conflict semantics and concurrency; https://github.com/amoai-tech/Open-mde/blob/main/supabase/schemas/public/tables/idempotency_keys.sql — actual constraints; https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/approvals.md — use native consent if supported, never interpret card as commit.

### Diagram 5 — Rental transaction and retry

```mermaid
flowchart TD
  A[Verified actor and confirmed intent] --> B[Stable key and canonical request hash]
  B --> C[Begin transaction and serialize key]
  C --> D{Existing key?}
  D -->|Same hash completed| E[Reauthorize and return stored receipt]
  D -->|Different hash| F[Rollback and reject conflict]
  D -->|New| G[Resolve canonical assigned agent]
  G --> H[Insert one lead and one showing]
  H --> I[Complete receipt in transaction]
  I --> J{Commit outcome}
  J -->|Committed| K[Requested receipt]
  J -->|Confirmed abort| L[Rollback all writes]
  J -->|Unknown| M[Reconcile same key under current authority]
  M --> C
  K --> N[Assigned broker response and customer read back]
```

### Step M3 — Events, organizer, payments and ticketing

Owners SAN-1729/1731/1770 (schema work coordinated SAN-1761, release SAN-1763). Legacy actual candidates: events, event_venues, event_tickets, event_orders, event_attendees, event_check_ins, event_order_refunds, payments. Inspect real constraints and callers in old repo and SQL, choose minimal new declarations. Adapt `publish_event_tx`, `compute_ticket_total`, `ticket_checkout_create_pending` (overloads), `ticket_payment_finalize`, `ticket_payment_refund_v2`, `ticket_validate_consume_audited` only after reviewing privilege/role and provider logic; no copy of legacy approval FK or broad definer functions. Use integer minor units and currency, capacity reservation with locking, unique provider IDs and webhook event idempotency, provider signature validation, durable status, one ticket/attendee per purchased unit, replay-safe QR consumption, authorized organizer scope. Keep payments and orders one clear owner relationship; legacy has cyclic nullable FKs, confirm actual migration design rather than import cycle. Legacy historic orders/refunds/payment IDs are reconciliation evidence, never checkout replay. Do not charge live cards in QA; use Stripe test mode and verified test webhook. Provider/transaction compensation for external payment success versus DB failure must be tested. No new live payout resource without authorization. Publish development events through authorized actual workflow, not a launch approval gate.

References: https://github.com/amoai-tech/mdeai/tree/main/supabase — inspect old migrations and Edge Functions (`ticket-checkout`, `ticket-payment-webhook`, `ticket-validate`); https://docs.stripe.com/webhooks — signature/raw-body/event handling; https://docs.stripe.com/api/idempotent_requests — stable provider request key; https://docs.stripe.com/testing — test mode; https://supabase.com/docs/guides/functions — use Edge Functions only if needed by the existing server/webhook architecture. Verify current official Stripe docs at implementation.

### Diagram 6 — Proposed ticketing sequence

```mermaid
sequenceDiagram
  actor C as Customer
  participant S as Authorized MDE service
  participant D as Business Supabase
  participant P as Stripe test mode
  C->>S: Checkout selected ticket
  S->>D: Reserve capacity and pending order
  D-->>S: Persisted order
  S->>P: Create checkout with stable key
  P-->>C: Checkout
  P->>S: Signed payment webhook
  S->>D: Idempotent finalize order and tickets
  D-->>S: Committed receipt
  C->>S: Read ticket and QR
  S-->>C: Persisted ticket
  Note over S,D: Authorized scanner consumes QR once
```

### Step M4 — Restaurants, venues and real bookings

Owners SAN-1730/1732/1773. Legacy restaurants 44, venue_anchors 30, venue_booking_requests 1, bookings 7; adapt provider-qualified place/source mapping and actual partner scope. Keep canonical identity and factual fields separate from external provider availability. Design minimal restaurant/venue and booking-request declarations, validated party size/time/contact, assigned authorized partner, state transition, idempotency and actual receipt. Generic bookings table with polymorphic resource_id needs explicit integrity strategy; do not copy unvalidated polymorphic relations. External restaurants with no supported booking action use trusted original source or enquiry; never claim confirmed booking. Native Maps provider details are supplementary and not authoritative internal status.

References: https://github.com/amoai-tech/mdeai/tree/main/supabase — inspect legacy `restaurant_create_for_partner`, `restaurant_assign_partner`, booking state constraints and callers; https://developers.google.com/maps/documentation/places/web-service/overview — grounded place IDs, limited fields and attribution; https://supabase.com/docs/guides/database/postgres/row-level-security — scoped customer/partner reads and writes.

### Step M5 — Saved records, trips and shared business actions

Owners SAN-1795 (saved), SAN-1745 (trips), SAN-1726 (business actions), SAN-1728/1769/1770/1773 (management). Inspect native capabilities before adding persistent structures. Legacy trips/trip_items/saved_places are candidates, not ready-to-copy contracts. Use canonical user ID and provider-qualified record ref, unique save key, scoped remove/read, stable itinerary item positions and actual timezone, optional source link. For trip edits serialize ordering where necessary and use expected version. Keep trip content from being mistaken for actual booked reservation. Deterministic CRUD via same authorized service and native components; admin records and business membership are audited, not model-editable.

References: https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/how-openbot-works.md — reuse native primitives before adding storage; https://github.com/amoai-tech/mdeai/tree/main/supabase — inspect `insert_trip_item_for_user`, ordering and timezone validators; https://github.com/amoai-tech/Open-mde/blob/main/docs/mde/plan/uiux/08-uiux-plan.md — reuse actual workspace templates and acceptance matrix.

## 7. ADVANCED — add only for measured product needs (P1/P2)

| Capability | Reuse / adapt | Existing owner and success |
| --- | --- | --- |
| pgvector and hybrid search | Old vector(768) across three embedding tables plus query cache/HNSW views observed; verify exact model, content hash and dimensions. Regenerate canonical text vectors if incompatible. Structured filters always hard constraints. | SAN-1765; measured quality, hard budget parity and provider-outage fallback |
| Full text / pg_trgm | Add only for actual text relevance, spelling and measured query cost; no duplicate search service | SAN-1765; benchmark against baseline |
| PostGIS | Use existing paired coordinates first; bounds query can be simple SQL. Adopt spatial indexes only if measured need | SAN-1785/1786/1787/1788; exact coords and provider route proof |
| Realtime | Native Intelligence for chat/history. Business status updates via scoped refetch first, scoped Realtime only when needed | Domain owners; same persisted result, outsider cannot subscribe |
| Edge Functions | Old 41 functions include ticket checkout/webhook/validation, embedding jobs, listing create and directions; adapt only required logic and use existing server first | SAN-1731/1762/1765; verified auth, signature and deterministic retries |
| Cron and queues | Old 7 jobs; native OpenBot routines for user alerts. Add durable outbox/queue only for required business delivery/reconciliation | SAN-1767 and domain owners; idempotent retry, lease/recovery, metrics |
| Analytics | SQL aggregates for actual leads, showings, orders, refunds and conversion; native management/report UI | SAN-1728/1770/1773; exact scoped count parity |
| Memory | Native personal memory and opt-in routines; no copying old Mastra messages, threads or user preference tables by default | SAN-1737; user correction/removal and isolation |
| Investment | Legacy development_projects/unit_types/sources may be evaluated later; preserve source evidence, distinguish estimate from fact | Existing investment skill owner; verify Linear task before coding |
| Recovery/performance | pg_stat_statements, real plans, query timeouts, connection budgets and sanitized monitoring | SAN-1763/1767; actual workload and recovery evidence |

References: https://supabase.com/docs/guides/ai/vector-columns — verify dimension/model; https://supabase.com/docs/guides/database/extensions/postgis — evaluate spatial indexes after measured need; https://supabase.com/docs/guides/realtime — scope subscriptions, not authoritative writes; https://supabase.com/docs/guides/cron — only necessary business jobs; https://supabase.com/docs/guides/queues — evaluate durable business jobs rather than create separate scheduler; https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/routines.md — reuse owner-scoped opt-in routines. Check current docs and pinned versions at implementation. Do not install extensions or create paid resources based on the plan alone.

### Diagram 7 — Structured-first semantic search

```mermaid
flowchart TD
  A[Customer request] --> B[Validated hard filters]
  B --> C[Canonical structured search]
  C --> D{Semantic ranking available and useful?}
  D -->|No| E[Return structured matches]
  D -->|Yes| F[Rank only eligible matching records]
  F --> G{Ranking succeeds?}
  G -->|No| E
  G -->|Yes| H[Return ranked matching records]
  E --> I[Native grounded UI]
  H --> I
```

## 8. Legacy migration decisions — retain, adapt, regenerate, leave independent

Do not copy all 260 historical migration files or use a full production dump as the new desired schema. Existing SAN-1759 evidence already covers rental source dependencies; use its [inventory](https://github.com/amoai-tech/Open-mde/blob/main/docs/mde/data/san-1759-rentals-inventory.md) and [catalog artifacts](https://github.com/amoai-tech/Open-mde/tree/main/docs/mde/data/san-1759) first. Review old AGENTS at https://github.com/amoai-tech/mdeai/blob/main/AGENTS.md before any old-repo work. Maintain current old app independently and read-only for migration analysis.

| Disposition | Data / logic | Reason |
| --- | --- | --- |
| Retain/reconcile | Imported apartments, neighborhoods, source IDs, image references | Already present; compare stable identities and lawful evidence |
| Selectively adapt | Profiles, roles, partners/members, rental lead/showing rules | Native identity differs; no email matching or blind auth-user copying |
| Selectively adapt | Events, venues, tickets, orders, payments/refunds, restaurant requests, trips and saves | Necessary product domains; inspect exact relationships and service code |
| Regenerate | Embeddings, query caches, Places caches, search signals | Derived data; avoid stale model/dimension and provider terms problems |
| Adapt only when necessary | Email/outbox/webhook logic and scheduled jobs | Prevent duplicate sends/payments, verify actual callers; native routines for user scheduling |
| Leave legacy independent | 36 Mastra public storage tables, chat logs, openclaw/marketing/paperclip/postiz/outreach modules | OpenBot/Intelligence own new platform primitives; unrelated functionality not initial scope |
| Explicit later decision | Sponsor/vote/hermes, investment extras, approval/verification history | Not first MVP; verify dependency and business owner. Do not copy blocking predicates or silently remove necessary FK. |
| Never migrate directly | Credentials, token values, auth password hashes, webhook secrets, private historical chat or unapproved private contacts | Data minimization and authorized identity/security |

Previously documented risks: duplicate legacy leads listing_id/apartment_id with null differences; cyclic order/payment FK; partners references sponsor organizations; verify these current constraints and actual caller usage before designing target. Dec 4 current exact profile/auth mismatch confirms identity risk. Do not drop or modify legacy tables to simplify target.

### Diagram 8 — Selective migration routing

```mermaid
flowchart TD
  A[Legacy read only catalog and callers] --> B{Required for current domain?}
  B -->|No| C[Leave in legacy]
  B -->|Yes| D{Canonical or derived data?}
  D -->|Derived| E[Regenerate from verified canonical data]
  D -->|Canonical| F[Map stable IDs and authorize source scope]
  F --> G[Validate dependency closure and staged import]
  G --> H[Disposable reconcile and retry tests]
  H --> I[Reviewed target import or update]
  E --> I
  I --> J[Read back exact counts IDs and relations]
```

## 9. Execution order and independent work lanes

| Order | Deliverable | Owner / priority | Acceptance |
| --- | --- | --- | --- |
| 1 | Source/ledger review and identity/runtime preparation | SAN-1761/1763/1780/1720 P0 | Exact current target, migration plan, real scoped login and actor |
| 2 | Restricted structured search and exact detail, fixture UI in parallel | SAN-1762/1725/1792 P0 | Actual returned ID parity and safe image/media behavior |
| 3 | Atomic viewing and receipt in disposable DB | SAN-1761/1762 P0 | One lead/showing/receipt; concurrency, rollback, changed hash conflict |
| 4 | Scoped read-back and broker response; authorized hosted integration | SAN-1779/1781/1782/1783/1763/1766 P0 | Two users, correct broker and outsider denial, real persisted journey |
| 5 | Full rental listing editor, CRM, filters/maps/saves | SAN-1769/1728/1785/1793/1794/1795 P1 | Real records, authorized updates and native UI matrix |
| 6 | Events and ticketing, then restaurants/venues and trips | SAN-1729/1731/1730/1732/1745 P1 | Each new domain has independent migration, transaction and signed-in proof |
| 7 | Semantic ranking, measured spatial queries, routines, analytics | SAN-1765/1737/1767 and domain owners P2 | Actual measured benefit and no loss of correctness |

Do not delay local search/transaction/UI fixture work for hosted backup, Maps, payment or vector features. Required protected release and formal task dependencies remain in force. Prove one domain vertical slice before expanding every table.

### Diagram 9 — Core → MVP → advanced delivery

```mermaid
flowchart TD
  A[Read source and current Linear scope] --> B[CORE identity and restricted runtime]
  A --> C[CORE schema reconciliation and release preparation]
  A --> D[Local structured search and fixture UI]
  D --> E[Local atomic viewing and receipt]
  B --> F[Authorized hosted integration]
  C --> F
  E --> F
  F --> G[MVP signed in customer and broker proof]
  G --> H[Complete rentals and CRM]
  H --> I[Events and ticketing]
  H --> J[Restaurants venues and trips]
  I --> K[Advanced measured features]
  J --> K
```

## 10. Verification commands and acceptance evidence

Run from a clean owning worktree with Bun 1.4.3 and Supabase CLI 3.2.0, existing frozen dependencies, Docker and required tools. Verify actual current commands in repo before execution. All SQL probes are disposable-local, never hosted. For schema generation update reviewed plan/ledger expectations as described in C2. Types write only deliberately. These commands are proposed execution steps, not tests run during this review.

```bash
git status --short --branch
bun --version
supabase --version
bash supabase/probes/run_identity_local.sh
bash supabase/probes/run_neighborhoods_local.sh
bash supabase/probes/run_supabase_rebuild_local.sh
bun test app/tests/discovery-contract.test.ts
```

Optional exact original rental fixture only (private approved directory, not enriched payload):

```bash
bash supabase/probes/run_rentals_local.sh "$QA_PAYLOAD_DIR"
```

For a later schema change: use the C2 generate/review/replay sequence; do not run `--generate` and immediately expect the fixed first-release runner to pass without reviewed expectations. Use exact-head CI and actual authenticated browser, API, SQL read-back. New transaction tests belong to owning implementation tasks, not this docs-only plan.

| Test | Required result |
| --- | --- |
| Native login and profile | Two real authorized sessions map to distinct stable profiles; repeat no duplicates, forged actor denied |
| Roles and RLS | Real restricted login; own read/write allowed, unrelated customer/broker and revoked membership denied; no context leak |
| Search | Actual ordered IDs match independent SQL, correct empty/error and currency; sparse values honest |
| Media | 51 ordered photo edge passes; authorized signed delivery, missing/expired denied safely |
| Viewing | One committed lead/showing/receipt, assigned broker correct, same-key replay original receipt, changed-payload conflict, confirmed abort no partial writes |
| Recovery | Lost acknowledgement reconciles; restart/refresh restores actual state, no duplicate |
| Events | Safe test payment, capacity lock, duplicate webhook no duplicate ticket, QR one consumption, refund reconciliation |
| Bookings | Authorized request, real status/read-back, outsider denied; no invented provider confirmation |
| Trips and saves | Persistent authorized records, second user denied, exact record identity and order |
| Release | Actual target backup restored separately, exact approved migration plan and ledger, zero drift, current deployed SHA/digest, no unintended legacy change |

Use 1Password locally for existing approved credentials, never expose secret values or tokens. Use project-scoped Supabase MCP for read-only metadata, Context7 for pinned library signatures, GitHub/Linear for code/task ownership, Railway for actual deployed revision and sanitized logs, Playwright/Chrome DevTools for real isolated browser evidence. Firecrawl only for public reference material. Review untrusted findings against actual code. Native OpenBot docs at https://github.com/CopilotKit/OpenBot/tree/main/docs; use version-matched source and actual installed runtime. Reference docs do not authorize new resources or deployments.

## 11. Mermaid usage and documentation handoff

Each diagram is either a logical observed subset or a proposed target, explicitly labeled by context. Keep three diagrams per document if later split into phase guides; do not create competing ERDs. For the current standalone guide there are nine Mermaid blocks. Open GitHub Markdown preview, or copy the diagram text only into https://mermaid.live/ and preview; never paste private records or secrets. Read https://mermaid.js.org/intro/ and https://mermaid.js.org/syntax/flowchart.html, https://mermaid.js.org/syntax/sequenceDiagram.html, https://mermaid.js.org/syntax/entityRelationshipDiagram.html. Render each changed diagram with a compatible existing Mermaid CLI, validate local anchors and full URLs, compare diagrams against actual code/SQL, then commit one documentation-only change. Syntax checks alone do not prove rendering or architecture correctness.

Handoff: this guide is already committed and linked from the existing canonical data documentation index in [PR #49](https://github.com/amoai-tech/Open-mde/pull/49). Reuse this file and the existing index entry; do not create duplicates. Verify the current PR head and required checks before merge, then confirm the same path and index link on main after merge. The December 4 audit is recorded in SAN-1757; SAN-1761/1763 and existing domain owners retain implementation and release evidence. No task status or dependency changed. The audit used read-only MCP/GitHub/Linear and official Supabase docs; no live database write, local implementation, hosted migration, backup, browser test or deployment was executed. The Git content and nine Mermaid blocks have been checked structurally; actual rendering of these nine diagrams remains unverified because the owner workstation is offline and a compatible Mermaid CLI is unavailable in the current environment. Render them before merge and record the result without reusing the 21 rental-diagram results as proof for this guide. Source pin is not deployed release proof. Refresh dated metadata and task statuses before implementation.
