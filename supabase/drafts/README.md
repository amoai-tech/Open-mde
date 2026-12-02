# Draft business migrations

SAN-1761 first independent package: neighborhoods. Reuses the actual legacy table's UUID, unique slug, city/name indexes, nullable bounded scores and timestamps. No foreign keys to unfinished identity or partner tables. Public discovery gets only id, slug, name and city; scores and arbitrary metadata remain private. No customer, service-role or admin write grants until canonical server actor policies are implemented. No invented scores or real imports.

The SQL was generated with Supabase CLI and deliberately moved outside active migration discovery for review. After dependency review, move it to migrations in a reviewed activation change; don't copy the draft to a hosted project manually. No hosted changes in this PR.

Source: SAN-1759 PR #16, legacy catalog and schema audit. Run `bash supabase/probes/run_neighborhoods_local.sh` against the pinned disposable PostgreSQL image. It applies the QA RLS bootstrap, active security migration, exact draft, and rollback probe. This is PostgreSQL QA with simulated API roles, not full Supabase/PostgREST or deployed admin proof.

Remaining: review actual legacy callers for private score/metadata needs and adapt typed projections; generate database types after final schema; full clean Supabase rebuild and advisors before activation. Shared roles/memberships, apartments/media, lead/showing RPC and vector search are later focused packages.

## Minimal Rentals discovery catalog

The second draft adds landlord_profiles, rental_listing_sources, apartments and rental_listing_images. Together with the canonical profiles draft (PR #13) and neighborhoods, these form the first six-table discovery slice. Apartments reference the canonical neighborhood and landlord; landlords reference the canonical profile. Only selected, discovery-intended development records enter the catalog. There are no commercial eligibility flags or required external-source IDs. Missing furnishing, price, currency and coordinates stay unknown. A private NOLOGIN rental reader receives only selected discovery columns and one security-invoker structured search function, not owner IDs, credentials, private profiles, customer writes or service-role access. The actual runtime must use a dedicated restricted login; native Mastra actor transport and registration are not enabled in this draft.

Run both packages with the same disposable PostgreSQL 17 runner:

```sh
bash supabase/probes/run_neighborhoods_local.sh
bash supabase/probes/run_neighborhoods_local.sh /path/to/the/canonical/identity/draft.sql
```

The combined invocation requires the reviewed PR #13 identity migration, not a copied alternate identity definition. The SQL probe seeds eight labeled synthetic apartments in one transaction, exercises filters before limit (including exact COP 3M, unknown data, different currency and wrong area/bedroom exclusions), deterministic order, ordered image paths, empty result, coordinate pairing, source uniqueness and landlord FK. It tests the restricted role, anonymous/authenticated denial, no owner/profile leakage, no ability to provision profiles or write listings; all fixtures roll back. The expected result is two apartments. Do not represent synthetic rows or image paths as live listings.

No hosted migration is installed by this draft. Once identity and activation are verified, move the reviewed drafts to the versioned migration ledger in dependency order, provision the narrowly scoped reader login, seed labeled development fixtures, and use the single structured search through the existing Mastra adapter. Roles, partners/membership, leads/showings, atomic idempotent viewing writes and embeddings belong to subsequent focused increments. No legacy import or public launch.
