# SAN-1759 — Rentals-first business dependency inventory

Status: initial verified catalog and source inventory, not full dependency closure. Source: existing MDE Supabase public schema, read-only 2026-12-01; legacy code inspected at 74a33065a6836ed3d3d795022199aa4ea6c98f11. Target: separate new MDE business Supabase. Native OpenBot PostgreSQL and legacy MDE remain untouched.

The accompanying [machine-readable catalog](san-1759-rentals-catalog.json) records the 15 proposed tables, column types/nullability, FK definitions, trigger function names, RLS status and index/policy counts. It is metadata only, not a migration or row export.

| Order | Table | Decision and dependency |
|---|---|---|
| 1 | profiles | Adapt to one canonical UUID and verified native identity; PR #13. Explicit legacy ID mapping before imports. |
| 2 | user_roles | Adapt legacy auth.users references to canonical actor; separate platform and business roles. |
| 3 | partner_organizations | Reuse business fields; map native organization identity explicitly. |
| 4 | landlord_profiles | Adapt auth.users references; no property paperwork gate. |
| 5 | partners | Adapt profile, landlord and organization FKs; defer optional sponsor relationship after checking nullability and callers. |
| 6 | partner_members | Adapt partners/profiles FKs; resolve canonical membership authority. |
| 7 | neighborhoods | Reuse location IDs and geography with source provenance. |
| 8 | apartments | Adapt landlord and actor FKs, remove only commercial approval predicates; preserve ownership and integrity. |
| 9 | rental_listing_images | Reuse listing FK and lawful photo provenance; verify media bytes/ACL. |
| 10 | rental_listing_sources | Reuse source attribution; resolve existing listing identifier representation and duplication before constraints. |
| 11 | leads | Adapt apartment, profile, neighborhood, partner FKs; assess optional trips dependency before deferral. |
| 12 | showings | Adapt lead/apartment FKs; assess optional trips FK; atomic lead + showing workflow. |
| 13 | idempotency_keys | Adapt auth.users FK to canonical actor and operation scope; retry and payload conflict tests. |
| 14 | listing_embeddings | Reuse vector(768) contract only with matching model/version and source; apartment FK. |
| 15 | embedding_jobs | Adapt queue, lease/retry semantics; no duplicate embedding workers. |

Additional private provisioning receipts/issuer bindings are owned by SAN-1760; not a competing profile table. Full closure requires actual policies, grants, view dependencies, indexes, constraints and RPC bodies, not just counts.

## Confirmed legacy source callers

- [Rental hybrid search](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/lib/intelligence-rental-search.ts): calls listing search RPCs; inspect ranking, structured fallback, ownership and development-gate predicates.
- [Rental search tool](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/tools/search-rentals.ts), [viewing proposal](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/tools/show-viewing-proposal.ts), [broker workspace](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/tools/read-broker-workspace.ts): reuse validated domain contracts, not old UI/runtime or model-supplied identity. Trace the actual persisted viewing writer separately; proposal is not proof of booking.
- [Query embedding](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/lib/query-embedding.ts) and [embedding contract test](https://github.com/amoai-tech/mdeai/blob/74a33065a6836ed3d3d795022199aa4ea6c98f11/src/mastra/lib/__tests__/embedding-contract.test.ts): gemini-embedding-001, 768 dimensions, contract tag gemini-embedding-001:768:v1. Verify actual stored row model before reuse; otherwise regenerate.
- [PR #3 reference SQL](https://github.com/amoai-tech/Open-mde/blob/0ca563afa9db88fd4ed4e9d161ebaa34524862e2/supabase/migrations/20261129031604_san1718_atomic_hybrid_projection.sql): adapt proven filtering before candidate limits and ranked projection; do not replay historical migration.

## Live routine and storage inventory

Confirmed invoker routines: hybrid_search_listings, semantic_search_listings, claim_embedding_jobs, complete_embedding_job, fail_embedding_job, embedding_document_for_entity, lead_listing_owner_aligned, lead_partner_listing_aligned, rental_can_request_viewing. Confirmed definer routines include p1_broker_update_showing, admin_request_test_viewing, block_nonadmin_test_viewing, compute_lead_score, enqueue_embedding_job. Inspect full bodies, grants, dependencies and callers; admin test-only paths are not production customer APIs. No atomic customer lead/showing RPC asserted yet.

Six legacy storage buckets observed: listing-photos (public), restaurant-photos (public), sponsor-assets (public), partner-assets (private), contracts (private), identity-docs (private). Rentals first requires listing media and associated access policies; do not import identity/contract files or add commercial rights verification gates. Keep lawful provenance and private access.

## Handoff and remaining work

1. SAN-1760: verify native actor transport, canonical UUID mapping and existing-account migration/recovery. No automatic email linking; don't create duplicate identities.
2. SAN-1761: confirm required FK closure including trips/sponsor, actual policy/grant/function bodies, index/trigger dependencies, data-type and source identifiers, audit and atomic transaction design. Prepare versioned migrations in dependency order.
3. Trace actual write paths, Edge Functions, cron, vector worker and Storage policy/source dependencies; complete module-level retain/adapt/archive decisions and regression coverage. Events, Restaurants, Trips follow their own tasks, not a Rentals prerequisite unless a required FK/caller proves otherwise.
4. Test on disposable new-project schema with synthetic fixtures; no hosted writes during inventory. Keep legacy runtime tables, chat/memory, full historical migration replay and old UI out of business schema.

This first inventory does not certify the full 144-table historical audit, all 41 Edge Functions, all policies or dependency closure. Do not mark SAN-1759 Done yet.
