# Reference data and structured rental search

[Migration repair index](README.md) · [Data index](../README.md) · [SAN-1763](https://linear.app/amo100/issue/SAN-1763)

**Evidence:** December 7, 2026 (Colombia). Source main `f690426c9`; PostgreSQL 17.12; Supabase CLI 3.2.0. Observed findings and proposed repairs are distinguished below. No hosted changes are authorized by this document.

## M04 — `20261202071232_import_legacy_neighborhoods.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/supabase/migrations/20261202071232_import_legacy_neighborhoods.sql)

**Intent and effect:** DML-only guarded import of 13 source neighborhood records, preserving UUIDs, slugs, timestamps and metadata; locks the table, rejects conflicting rows and verifies matched count. The current database has 14 neighborhoods; the extra pending-location record is distinct from this 13-row historical snapshot.

**Verdict:** Preserve. Historical scores and metadata are not independently verified neighborhood facts. Reimporting or overwriting existing references could break links or lose updates. Do not treat the 14th record as corrupt. Use a new guarded DML migration for an actual correction, not the original file.

**Code and checks:** `supabase/probes/neighborhoods.sql`, `run_neighborhoods_local.sh`, `run_supabase_rebuild_local.sh`; historical snapshot digest `f9126b05b352a4594c8a2d20c075aec7` on the exact original 13-row fixture (UTC, slug order); repeat import and conflicting slug/ID negative test. Compare live references read-only; no blind reimport.

```mermaid
flowchart TD
    A["13 source reference rows"] --> B["Lock and compare ID or slug"]
    B --> C{"Conflict?"}
    C -->|Yes| X["Abort without overwrite"]
    C -->|No| D["Insert missing rows"]
    D --> E["Verify all 13 snapshot rows match after import"]
```


---

## M05 — `20261202144000_grant_rental_reader_updated_at.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/supabase/migrations/20261202144000_grant_rental_reader_updated_at.sql)

**Intent and effect:** Grants SELECT on apartments.updated_at to mde_rental_reader, a dependency of the result version added in M06.

**Verdict:** Correct narrow grant. Without this grant the invoker function in M06 can fail under the real reader role even if administrator tests pass. Do not expand to full table privileges.

**Code and checks:** `supabase/schemas/public/tables/apartments.sql`, `supabase/probes/rental_catalog.sql`. Verify actual reader role has the new column permission and cannot read restricted columns or modify rows. Pair contract changes with role-specific tests.

```mermaid
flowchart TD
    A["Rental reader"] --> B["SELECT updated_at only"]
    B --> C["M06 returns real record version"]
    A -.-> D["Unapproved columns or writes denied"]
```


---

## M06 — `20261202144500_search_rentals_updated_at_and_unknown_neighborhood.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/supabase/migrations/20261202144500_search_rentals_updated_at_and_unknown_neighborhood.sql)

**Intent and effect:** Drops/recreates the exact private search signature because RETURNS TABLE adds updated_at; returns NULL for the placeholder neighborhood, orders deterministically, validates limit (1–50), currency/price/bedrooms/slug, joins real listings and ordered image paths. Restores explicit EXECUTE ACL. SECURITY INVOKER preserves reader scope.

**Verdict:** Keep current behavior. DROP/CREATE can break a dependency or simultaneous old caller; before future return-shape changes inventory callers and prefer a parallel versioned function. Treat unknown as unknown. Without a max price the currency argument prioritizes currency rather than filters it; clarify UI/tool semantics and test. Media paths are not signed image URLs.

**Code and checks:** `supabase/schemas/mde_private/functions/search_rentals.sql`, `supabase/probes/rental_catalog.sql`, `supabase/types/database.types.ts`. Real restricted search plus empty/invalid cases and exact IDs; the canonical function maps the placeholder neighborhood to NULL and returns updated_at (source-level behavior). Add explicit fixture assertions for those two fields when verifying this contract end to end; no fabricated fields. Avoid adding publication gates or a vector dependency.

```mermaid
flowchart TD
    A["Validated search filters"] --> B["Invoker joins listings and areas"]
    B --> C["Bounded sorted records"]
    B --> D["Placeholder area becomes null"]
    C --> E["Exact listing ID and updated_at"]
    D --> E
    A -.-> X["Invalid input: SQLSTATE 22023"]
```


---

## M07 — `20261202202718_reconcile_rental_search_schema.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/supabase/migrations/20261202202718_reconcile_rental_search_schema.sql)

**Intent and effect:** Generated CREATE OR REPLACE aligns the function with declarative source after M06; same signature/return columns, query and default invoker behavior. Sets check_function_bodies off for generation order; that is not proof of executable behavior.

**Verdict:** Preserve. No new functionality needed. Regression risk is declaration/ACL mismatch or stale generated types, not the existence of this repair. Do not squash it out of applied history.

**Code and checks:** `supabase/schemas/mde_private/functions/search_rentals.sql`, `supabase/probes/run_supabase_rebuild_local.sh`, `supabase/types/database.types.ts`. Compare body, identity arguments, result type, ACL, invoker flags, empty search_path; run real reader execution and strict no-drift.

```mermaid
flowchart TD
    A["M06 applied function"] --> B["Reconcile desired declaration"]
    B --> C["CREATE OR REPLACE same contract"]
    C --> D["Reader execution test"]
    C --> E["Strict drift and types comparison"]
```
