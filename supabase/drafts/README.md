# MDE core business database — 12 tables

This Rentals-first schema reuses the identity foundation merged in PR #13 and the
actual legacy inventory in PR #16. All four SQL files remain in drafts, outside
the active Supabase migration ledger. No historical replay, commercial approval
gates, real imports, or separate authentication system.

| Migration | Tables |
| --- | --- |
| 20261130221355_mde_business_identity.sql (unchanged from PR #13) | profiles |
| 20261201215427_mde_neighborhoods.sql | neighborhoods |
| 20261202024838_mde_rental_catalog.sql | landlord_profiles, apartments, rental_listing_images, rental_listing_sources |
| 20261202032750_mde_rental_business.sql | user_roles, partners, partner_members, leads, showings, idempotency_keys |

The two private identity support tables remain internal, not extra public business tables.

## Discovery

One private security-invoker search function returns actual catalog columns and
ordered image paths. Filters apply before ordering and limit; unknown data does
not satisfy explicit filters, and different currencies are not compared as COP.
Invalid arguments raise SQLSTATE 22023 instead of returning a false empty result.
No verification, freshness, publication or commercial eligibility predicate.
Coordinates are paired, external IDs are unique per source and owner links are
required. Location names are readable; scores and metadata are private.

## Accounts, businesses and viewing data

One canonical profile per native issuer and subject. The legacy role key
`user` means customer; broker, owner and organizer are additional business roles,
not automatic platform administrators. Roles and partner memberships are unique.
The first rental path assigns leads directly to the listing's broker/owner.
An optional partner must correspond to that landlord; staff delegation and
tenant-scoped authorization are separate reviewed workflow work. A lead references
the actor's request key, apartment and correct owner; a showing must reference the
same apartment as its lead. One viewing request has one lead and one showing.
Status defaults to requested, not confirmed. Request keys are unique by actor,
operation and key; a hash supports changed-payload detection. The future workflow
must reserve, create and finalize in one transaction and return the persisted
receipt on retry. This schema does not yet implement that runtime RPC, concurrent
request replay, role grant API, storage bucket or signed image URLs.

All 12 tables have RLS. The six new private business tables grant no access to
anon, authenticated, service_role, profile or catalog runtime roles. No client can
self-elevate or write leads directly. Native actor transport and scoped policies/
RPCs must be verified before granting runtime write capabilities. This is a
security boundary, not a commercial gate. Never use a generic privileged proxy.

## Reproducible database tests

From the repo root:

```sh
bash supabase/probes/run_neighborhoods_local.sh
```

The runner uses pinned disposable PostgreSQL 17, simulated Supabase API roles,
the QA-only auto-RLS bootstrap and the already-applied security baseline, then
the four exact draft SQL files in dependency order. No hosted credentials. An
optional first argument specifies the canonical identity SQL path for isolated
testing. No synthetic records survive. The existing required MDE identity
PostgreSQL CI job now also runs this complete schema probe.

Proof: exactly 12 public tables; all RLS enabled; 8 synthetic rentals give 2
matching furnished Laureles results within COP 3M (inclusive); ordered images;
empty/invalid search distinction; source and coordinate constraints; role
uniqueness and denied self-elevation; cross-owner, cross-partner, cross-actor
receipt and mismatched showing rejection; duplicate lead/showing/request
constraints; atomic rollback on forced failure. The fixture uses the migration
owner for writes: this is schema integrity, not proof of a deployed
authenticated viewing workflow.

## Activation and next actions

The only target is the fresh MDE business Supabase project, not the native
OpenBot DB or legacy MDE. After review, prove supported native actor integration,
independent security review, full Supabase reset, generated database types,
advisors, backup and restore. Move the reviewed SQL into the versioned migration
ledger in dependency order in a reviewed activation change. Never apply the QA
bootstrap to hosted. Connect the existing Mastra structured search and scoped
viewing workflow under SAN-1762. Reuse the same tables; embeddings and further
marketplace modules are separate. No public launch or real listing import.
