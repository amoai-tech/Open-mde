# 02 — Supabase schema and storage

[Events index](README.md) · [Feature index](../README.md)

Owner: [SAN-1729](https://linear.app/amo100/issue/SAN-1729) (event schema), [SAN-1731](https://linear.app/amo100/issue/SAN-1731) (payment/ticket schema). Proposed implementation; verify actual source before edits.

## Steps

**2.1** Inspect [schema source](../../../../supabase/schemas/), [data audit](../../data/README.md) and event migration files in the [legacy amoai-tech/mdeai repository](https://github.com/amoai-tech/mdeai), including [`supabase/migrations/20260503011925_event_phase1.sql`](https://github.com/amoai-tech/mdeai/blob/75419a3e6b88176dbc7dd1d32a14e87ad43f431f/supabase/migrations/20260503011925_event_phase1.sql) (reference only; do not recreate this legacy migration path in Open-mde). Inventory dependencies on profiles, partners, membership, venue, media and legacy payments; do not blindly replay legacy SQL.

**2.2** Define the minimum proposed model: event and venue reference; organizer membership; ticket tier with currency, server price and capacity; order and line items; payment event dedupe; ticket per purchased unit; validated check-in and refund records. Names are conceptual until actual contracts are reconciled. Use integer minor units with explicit currency, event timezone, foreign keys and unique operation/payment/ticket constraints. Preserve price snapshot on order and atomic capacity reservations/release.

**2.3** Use the [declarative schema workflow](../../../../supabase/README.md) and [activation runbook](../../../../supabase/activation.md). Review generated delta, grants, actor-scoped RLS and storage access; test isolated staging, rollback/reconciliation, concurrent purchases and foreign-user denial. Independent verifier for money/schema authorization before hosted activation. No hosted changes from this documentation.

References: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) — scope each exposed table; [database tests](https://supabase.com/docs/guides/database/testing) — validate positive and negative cases. Output: reviewed schema and test evidence, not just diagrams.
