# SAN-1759 — Rentals-first business dependency inventory

> Inventory guide relocated from `docs/mde-open/data/`. Machine-readable source snapshots remain at their original paths because existing tests import them. The evidence and migration decisions are unchanged. See the [data index](README.md).

Status: initial verified catalog and source inventory, not full dependency closure. Source: existing MDE Supabase public schema, read-only 2026-12-01; legacy code inspected at 74a33065a6836ed3d3d795022199aa4ea6c98f11. Target: separate new MDE business Supabase. Native OpenBot PostgreSQL and legacy MDE remain untouched.

The accompanying [machine-readable catalog](../../mde-open/data/san-1759-rentals-catalog.json) records the 15 captured business tables, column types/nullability, FK definitions, trigger function names, RLS status and index/policy counts. The additional phase-control dependency is listed separately with verified source and live catalog metadata because it was omitted from the original 15-table query. It is metadata only, not a migration or row export.

| Order | Table | Decision and dependency |
|---|---|---|
| 0 | rental_runtime_settings | Adapt a single operator-owned phase setting before any retained phase-dependent functions, policies or triggers. Seed singleton=true, phase=development in the same migration; never copy the legacy phase value. See phase contract below. |
| 1 | profiles | Adapt to one canonical UUID and verified native identity; PR #13. Explicit legacy ID mapping before imports. |
| 2 | user_roles | Adapt legacy auth.users references to canonical actor; separate platform and business roles. |
| 3 | partner_organizations | Reuse business fields; map native organization identity explicitly. |
| 4 | landlord_profiles | Adapt auth.users references; no property paperwork gate. |
| 5 | partners | Adapt profile, landlord and organization FKs; defer optional sponsor relationship after checking nullability and callers. |
| 6 | partner_members | Adapt partners/profiles FKs; resolve canonical membership authority. |
| 7 | neighborhoods | Reuse location IDs and geography with source provenance. |
| 8 | apartments | Adapt landlord and actor FKs; reconcile source_url/source_listing_id uniqueness here. Treat moderation_status/listing_workflow_status and verified as truthful status, never development discovery/viewing gates. Preserve ownership and integrity. |
| 9 | rental_listing_images | Reuse listing FK and lawful photo provenance; rights_status is provenance only during development, not a prerequisite. Adapt review guard to avoid publication demotion. Verify media bytes/ACL. |
| 10 | rental_listing_sources | Reuse crawl-source registry and source_key attribution; listing identifiers belong to apartments. |
| 11 | leads | Adapt apartment, profile, neighborhood, partner FKs; assess optional trips dependency before deferral; reconcile polymorphic listing_kind/listing_id (no FK) with apartment_id (FK). |
| 12 | showings | Adapt lead/apartment FKs; assess optional trips FK; atomic lead + showing workflow. |
| 13 | idempotency_keys | Adapt auth.users FK to canonical actor and operation scope; retry and payload conflict tests. |
| 14 | listing_embeddings | Reuse vector(768) contract only with matching model/version and source; apartment FK. |
| 15 | embedding_jobs | Adapt queue, lease/retry semantics; no duplicate embedding workers. |

Additional private provisioning receipts/issuer bindings are owned by SAN-1760; not a competing profile table. Full closure requires actual policies, grants, view dependencies, indexes, constraints and RPC bodies, not just counts.

## Confirmed legacy source callers

- [Rental hybrid search](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/lib/intelligence-rental-search.ts): calls listing search RPCs; inspect ranking, structured fallback, ownership and development-gate predicates.
- [Rental search tool](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/tools/search-rentals.ts), [viewing proposal](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/tools/show-viewing-proposal.ts), [broker workspace](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/tools/read-broker-workspace.ts): reuse validated domain contracts, not old UI/runtime or model-supplied identity. The persisted viewing writer is identified below; a proposal is not proof of booking.
- [Query embedding](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/lib/query-embedding.ts) and [embedding contract test](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/lib/__tests__/embedding-contract.test.ts): gemini-embedding-001, 768 dimensions, contract tag gemini-embedding-001:768:v1. Verify actual stored row model before reuse; otherwise regenerate.
- [PR #3 reference SQL](https://github.com/amoai-tech/Open-mde/blob/0ca563afa9db88fd4ed4e9d161ebaa34524862e2/supabase/migrations/20261129031604_san1718_atomic_hybrid_projection.sql): adapt proven filtering before candidate limits and ranked projection; do not replay historical migration.

## Live routine and storage inventory

Confirmed invoker routines: hybrid_search_listings, semantic_search_listings, claim_embedding_jobs, complete_embedding_job, fail_embedding_job, embedding_document_for_entity, lead_listing_owner_aligned, lead_partner_listing_aligned, rental_can_request_viewing. Confirmed definer routines include p1_broker_update_showing, admin_request_test_viewing, block_nonadmin_test_viewing, compute_lead_score, enqueue_embedding_job. Inspect full bodies, grants, dependencies and callers; admin test-only paths are not production customer APIs. The customer atomic lead/showing RPC is p1_schedule_tour_atomic; its actual caller and definition are recorded below.

Six legacy storage buckets observed: listing-photos (public), restaurant-photos (public), sponsor-assets (public), partner-assets (private), contracts (private), identity-docs (private). Rentals first requires listing media and associated access policies; do not import identity/contract files or add commercial rights verification gates. Keep lawful provenance and private access.

## Handoff and remaining work

1. SAN-1760: verify native actor transport, canonical UUID mapping and existing-account migration/recovery. No automatic email linking; don't create duplicate identities.
2. SAN-1761: confirm required FK closure including trips/sponsor, actual policy/grant/function bodies, index/trigger dependencies, data-type and source identifiers, audit and atomic transaction design. Prepare versioned migrations in dependency order.
3. Trace actual write paths, Edge Functions, cron, vector worker and Storage policy/source dependencies; complete module-level retain/adapt/archive decisions and regression coverage. Events, Restaurants, Trips follow their own tasks, not a Rentals prerequisite unless a required FK/caller proves otherwise.
4. Test on disposable new-project schema with synthetic fixtures; no hosted writes during inventory. Keep legacy runtime tables, chat/memory, full historical migration replay and old UI out of business schema.

This first inventory does not certify the full 144-table historical audit, all 41 Edge Functions, all policies or dependency closure. Do not mark SAN-1759 Done yet.

## Extended catalog and verified dependency decisions

Read-only database metadata snapshots under [san-1759/](../../mde-open/data/san-1759/): keys_defaults (15 tables, primary/unique/check constraints and defaults), policies (73), indexes (87), grants (329), trigger_defs (20 full definitions), storage_policies (21), routine_defs (16), gate_dependencies (4), viewing_rpc (4), views (1 information_schema-reported dependency), schedules (7 active jobs). These definitions are provenance, not executable migration instructions. Column required means NOT NULL, not necessarily required on insert. Preserve composite partner_members key (partner_id, profile_id) and verify idempotency key scope.

### Development predicates versus security
- enforce_apartment_initial_state: development already skips forced inactive/pending/draft; preserves non-self-verification and server actor attribution. Adapt actor attribution to trusted identity; never force development approval.
- apartments_material_edit_guard: returns immediately in development; commercial re-review/demotion belongs to explicit launch certification only. Preserve real ownership-transfer authorization separately.
- protect_apartment_provenance: rejects ordinary writers removing test/external provenance markers; retain truthful provenance and actor restrictions, without using those markers to gate discovery.
- rental_listing_images_review_guard calls demote_published_listing_for_review, which returns immediately during development. Keep image rights status truthful, never require approval in development. No automatic moderation demotion. Retain authorized image changes and listing FK.
- publish_verified_rental and rental_listing_is_public: adapt commercial predicates, preserve locked-row authorization, no self-issued verification or unauthorized writes. rental_development_active reads rental_runtime_settings; see the required phase contract below. Adapt or remove commercial predicates at their canonical owner instead of importing the legacy approval engine.

### Required phase-control dependency (SAN-1761)

The [legacy phase migration](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/supabase/migrations/20261016101500_san1502_development_rental_gates.sql) defines a singleton boolean primary key, phase constrained to development/launch, changed_at, RLS and a development seed. The captured gate_dependencies.json confirms that rental_development_active() reads this table: a missing table causes an error; a missing row returns false. Read-only legacy catalog verification on 1 December 2026 confirms three columns, singleton primary key/check, development/launch check, RLS enabled, zero policies, postgres owner and direct full grants to postgres and service_role (no PUBLIC/anon/authenticated grants). Do not inherit the broad service_role grant into the new schema.

Target: one server-controlled phase, not a new approval system. Before installing any retained phase-dependent caller, SAN-1761 must create and seed the singleton in the same reviewed business migration, enable RLS, revoke all table privileges from PUBLIC, anon, authenticated, service_role and ordinary application/runtime roles, and reserve phase mutation to the trusted migration/operator role. No client phase setter or generic privileged RPC. If a phase reader remains, prefer a private-schema, narrowly granted read-only function with fixed search_path and no mutation privilege; inspect effective role memberships and function ownership. Do not copy the legacy launch value, infer launch from environment variables, or silently continue if the seed is absent. Verify phase=development before enabling the development runtime. Only an explicitly authorized later launch change can switch phase.

Remove commercial re-review/demotion and launch-blocker branches from the new development implementation wherever unnecessary. Do not import the old approval system merely to bypass it. Preserve verified actor, ownership, membership, provenance, lawful media, audit and atomic writes. Keep private/test data isolation separate from commercial eligibility; no verification, moderation, publication, freshness or rights flag can block authorized development discovery or viewing.

Required dependency order: phase setting + seed + restricted grants → any retained phase reader → domain tables → dependent functions, policies and triggers (interleave role and FK dependencies as required). Review all references before deciding which callers to adapt/remove: enforce_apartment_initial_state, apartments_material_edit_guard, demote_published_listing_for_review, rental_listing_images_review_guard (indirect), publish_verified_rental, rental_listing_is_public, rental_can_request_viewing, p1_schedule_tour_atomic, block_nonadmin_test_viewing and apartments_authenticated_development_access. Do not expose admin-test functions as customer actions. The source predicate rental_listing_launch_blockers also needs an explicit adapt/exclude decision; it must not run a commercial launch check in development.

Acceptance for SAN-1761: clean disposable reset verifies exactly one development row; ordinary actors and application service roles cannot insert/update/delete/truncate phase state; missing seed prevents runtime activation; legitimate non-admin create/edit/search/viewing works without commercial approval, while unauthorized cross-owner writes are denied. No live migration is part of this inventory PR.

### Actual viewing transaction and search dependencies
- Legacy customer route src/app/api/leads/schedule-viewing/route.ts calls Edge Function chat-lead-capture; supabase/functions/chat-lead-capture/index.ts uses _shared/schedule-viewing-bridge.ts, which invokes p1_schedule_tour_atomic. Its live definition/signature is in viewing_rpc.json. Reuse the atomic transaction and idempotency contract, adapt actor and eligibility checks, and test lead + showing persistence, conflict/rollback and broker alignment. Do not use admin_request_test_viewing for customer actions.
- Existing worker supabase/functions/process-embedding-jobs/index.ts and _shared/embedding-worker.ts; retain claim/complete/fail leases and source model contract. mdeai_embedding_jobs_tick is the relevant schedule candidate; other observed jobs must be classified, not blindly copied.
- landlord_profiles_public view is an observed dependency; inspect definition and privileges before reuse. All information_schema view results are visibility-dependent; complete transitive graph still needed.
- Storage: 21 policy definitions captured, including listing-photos access; confirm actual path/object ownership, lawful provenance, signed URLs for private data, and byte checks before any import. Do not migrate unrelated private contract/identity objects.

### First independent migration
Neighborhoods has no outgoing FK; preserve UUID, unique slug, city/name indexes, nullable source-backed scores and range checks, and updated_at behavior. Public discovery can expose only approved public columns; do not expose arbitrary metadata. No customer/admin write grants until trusted actor authorization is implemented. Prepare this independently of profile migration as a focused SAN-1761 change.

Remaining before Done: transitive function/policy dependencies and complete caller classification, view definition and ACL, Edge/cron auth and retry ownership, import counts/checksums and identity reconciliation. Do not represent this inventory as migration-ready closure.

## Verified FK boundary and landlord view ACL (2026-12-01)

Read-only live legacy catalog confirms 26 outgoing foreign keys across the original 15 tables. Three references target optional business modules outside the slice; the remaining external authority is legacy auth.users. The pinned legacy application and RPC definitions were inspected separately.

| Source | Target | Target decision for Rentals-first |
|---|---|---|
| apartments.created_by / host_id / published_by / workflow_changed_by; landlord_profiles.user_id; user_roles.user_id / granted_by; idempotency_keys.user_id | auth.users | Map all eight references to canonical business actor UUIDs; verify required/null behavior and deletion semantics, do not copy auth.users. Preserve authorized historical attribution; no email matching. |
| leads.trip_id and showings.trip_id | trips.id | Both nullable, ON DELETE SET NULL. The actual viewing route, Edge bridge and atomic RPC forward trip_id; the RPC validates ownership. For a Rentals-only slice, explicitly reject non-null trip input and remove the unsupported optional path from the new contract; do not silently discard it or weaken the owner check. Restore the FK and ownership test when Trips is implemented. |
| partners.sponsor_organization_id | sponsor.organizations.id | Nullable, ON DELETE SET NULL; pinned grep in src and supabase/functions found generated database type references only. Defer sponsor-specific column/FK in new Rentals-first schema, preserve source linkage in authorized future import mapping; verify other callers before importing existing partner rows. |

The live view landlord_profiles_public is security_invoker=true and owned by postgres, but anon, authenticated and service_role each have eight direct privileges including INSERT, UPDATE and DELETE (see views.json). Grants are not proof of effective writes because underlying permissions and RLS still apply. Its definition filters verification_status to approved/pending and includes lead metrics and verification metadata. Pinned source grep found only generated type references under src and supabase/functions. Do not recreate this view by default. If a real target consumer needs a landlord summary, expose only necessary public fields through an invoker view or actor-scoped server read, grant SELECT only to the intended principal and prove effective underlying RLS; no commercial status filter in development. Do not copy the old ACL or expose private performance metrics without authorization.

### Import and rollout boundaries

- Import rehearsal must use disposable target fixtures first. For each retained table, compare source and target counts over the same explicitly authorized selection, deterministic canonical-ID mapping, required FK anti-joins and a reproducible digest of an agreed non-secret canonical projection ordered by stable key. Record exclusions and transformation version. Never export passwords, identity tokens, private documents or raw customer contacts into GitHub. No live row import has been attempted.
- Classify the seven captured cron jobs: embedding tick is a candidate for one target-owned worker; lead follow-up is deferred until the target messaging contract is verified; legacy Mastra anonymous regression/span retention, cron history retention and analytics snapshot remain legacy-only unless a target owner explicitly needs them; wait-list expiry belongs to Events. Do not duplicate schedules. Verify Edge auth, retry and lease ownership before activation.
- Remaining: transitive routine/policy/trigger dependencies, complete worker and Edge auth/caller classification, actual identity reconciliation and authorized import rehearsal. This is a bounded inventory increment, not target DDL or full migration certification.

## Transitive routine and Edge boundary — 2026-12-01

Live read-only catalog inspection adds eight previously omitted routine signatures (three in transitive_routines.json and five in policy_routines.json), including both test-actor overloads and private owner membership lookup. The 20 trigger definitions were checked against live pg_trigger. The eight additionally referenced business tables in excluded_dependency_columns.json are intentionally outside the Rentals-first slice, not required DDL to copy wholesale.

| Legacy dependency | Target decision and source of truth |
|---|---|
| is_authorized_test_actor overloads / rental_test_access / rental_test_listing_is_available | Replace with environment/actor-scoped fixture isolation; no commercial approval prerequisite for development discovery. Do not inherit a caller-supplied user-id privilege check. |
| rental_listing_launch_blockers / property_verifications / rental_freshness_log | Defer commercial certification logic; retain truthful provenance/availability and coordinate validity independently. Do not import these approval predicates into development. |
| partner_ids_for_user / partner_organization_ids_for_user / private.partner_owner_ids_for_user | Adapt from verified canonical profile and membership; preserve owner vs member and cross-partner denial. Do not trust native org membership alone or legacy auth.uid() without a verified actor mapping. |
| rental_enrichment_is_readable | Adapt to the same canonical visibility predicate as listing search; retain privacy/fixture isolation, no moderation/freshness/rights gate. |
| lead_listing_owner_aligned / development_projects | Retain apartment-specific partner/owner linkage; exclude development-project branch until its domain is implemented. Reject unsupported listing_kind explicitly. |
| embedding_document_for_entity / enqueue_embedding_job / complete_embedding_job | Adapt the apartment branch only; legacy routines reference events/restaurants and their vector tables. Retain document hash, lease token, stale result rejection, retry and idempotency. Do not import unrelated tables merely to compile legacy functions. |
| update_updated_at / touch_embedding_updated_at / update_updated_at_column / sync_apartment_location | Reuse or adapt actual trigger bodies; preserve timestamps and coordinate synchronization, verify extension schema on target. |
| lead/showing guards and role functions | Adapt immutable viewing identity, actor scope, ownership and atomicity; legacy admin fixture tools are not customer APIs. |

Edge inventory: 41 active deployed functions; only 11 named deployed functions have a source directory in the pinned legacy checkout. edge_functions.json records deployed version, gateway JWT setting, source-directory presence and initial migration decision for every function. Source-directory presence is not proof the deployed bytes match. Do not copy missing deployed source or secrets. For Rentals-first:
- chat-lead-capture calls getUserId(Authorization), allowRateDurable for anonymous requests, then the schedule-viewing bridge and p1_schedule_tour_atomic. Adapt to verified native actors and narrowly scoped atomic RPC; do not preserve a broad service-client or anonymous write fallback in the new authenticated journey. Rate-limit abusive requests separately.
- process-embedding-jobs uses verify_jwt=false, POST only, constant-time x-cron-secret comparison against EMBEDDING_CRON_SECRET, GOOGLE_GENERATIVE_AI_API_KEY, bounded batch, lease/claim/complete/fail and non-success HTTP outcomes on failed recording/configuration. Reuse the tested handler/batch contract; rotate target secrets and grant only needed queue operations. Keep one scheduler and verify retry/recovery.
- listing-create, listing-moderate, lead-from-form and p1-crm lack a directory at the pinned source. Treat deployed code recovery or verified replacement as explicit owning-workflow work. Do not assume these are safe to redeploy. Commercial moderation is not a development prerequisite.
- Other Edge Functions are explicitly deferred to their owning domain; verify each selected function's deployed/source equivalence, authentication and retry contract before activation.

This is the required dependency boundary for the initial Rentals design, not complete platform-wide migration closure. Target DDL, independent review, source recovery for selected missing Edge Functions, authorized legacy identity reconciliation, actual import digest rehearsal and all runtime security tests remain with their owning tasks. No hosted changes or import were made.

## Import mapping and historical ledger handoff

Read-only legacy source counts and migration ledger were refreshed. The new metadata files are:

- [source_counts.json](../../mde-open/data/san-1759/source_counts.json): aggregate counts for 15 core tables plus phase settings; no private records exported. Counts are not approved import selections.
- [legacy_applied_versions.json](../../mde-open/data/san-1759/legacy_applied_versions.json) and [legacy_coverage.json](../../mde-open/data/san-1759/legacy_coverage.json): all 260 applied migration versions match exactly one top-level file and Git blob at the pinned source revision. Archived files are excluded. Lexical table-name mentions identify candidate rental packages only; every migration still requires semantic review against its actual effects and the selected target migration. No blind replay.
- [import_map.json](../../mde-open/data/san-1759/import_map.json): dependency-ordered 16-table decisions, source-count baseline, explicit disposition for all 26 foreign keys, actor reconciliation, excluded trip/sponsor references, no replay of historical idempotency keys or job leases, and a canonical digest/anti-join contract. Import approval, actual selected counts, target digests and private identity mapping remain deliberately pending.

The target remains empty. Run each selected package against a disposable target before a private authorized import rehearsal. Do not copy the legacy phase value, bulk grant roles, infer email identity, or re-trigger customer transactions. This completes the first machine-readable import planning increment, not semantic coverage of all historical migrations or a real migration.

### Actual source reconciliation risks

[source_integrity_counts.json](../../mde-open/data/san-1759/source_integrity_counts.json) records aggregate source checks: 1,385 of 1,411 profile IDs lack a matching legacy Auth user; only 26 match by ID. These are not evidence of 1,411 login accounts. SAN-1760/SAN-1761 must distinguish customer identities from non-login business/contact records by verified provenance; neither email matching nor automatic promotion into login accounts is safe. One lead and one showing reference a trip; keep their relationship in reconciliation rather than importing a partial transaction. No partner has a non-null sponsor reference. Ten leads have no apartment; retain their actual intent and reconcile separately, not as fabricated rental viewings. Fourteen apartments lack a coordinate pair and six lack both external source identifiers; preserve these facts, do not invent pins or IDs, and do not use these observations as commercial discovery gates. All showings have a matching lead; all apartments have a landlord. Counts are a snapshot, not an import authorization.

From the repository root, run `bun install --frozen-lockfile` to install the test preload dependencies, then run `bun test tests/mde-rental-inventory.test.ts` to verify ledger/file correspondence, package candidate consistency, 16-table/26-FK closure and source-count agreement. This is metadata validation, not a database restore or real import.
