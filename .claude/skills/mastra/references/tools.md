# Typed grounded business tools

Use installed createTool input/output types and stable tool-map keys. Resolve actor server-side, validate fields and authorization at the data owner. Return canonical IDs, currency/period, coordinates, source and known availability; keep unknowns null/explicit. No direct arbitrary SQL or generic privileged proxy.

Rentals: query canonical Supabase first; structured fallback for unavailable vectors, not auth denial. Public Exa/Firecrawl/Maps supplement with provenance. Viewing: validate selected listing and date; invoke an authorized atomic viewing transaction only after its actual binding and implementation are verified. SAN-1762 owns the planned capability. If the binding or actor-authorized implementation is absent or unverified, report that limitation; never invent a receipt. Follow [runtime tool selection](runtime-tool-selection.md): inspect the current tenant tool declarations, connected implementation and actor-specific grants. Report missing or unavailable authorized bindings truthfully; a configured tool or a plan is not an executed action. Require a persisted receipt.

Test invalid schema, missing tool, wrong user, result IDs, empty vs failure, and same-key retries. See [structured output](structured-output.md), [idempotency](idempotency.md) and [Supabase](../../supabase/SKILL.md). Official: [tools](https://mastra.ai/docs/agents/tools).

## Example contract, not an installed tool

For apartment search, validate neighborhood, maximum COP/month and bedroom count; return listing IDs, price/currency/period and sourced coordinates. Unknown balcony or availability stays unknown. For viewing, accept listing ID and requested slot plus a stable operation key; get actor from verified server context, not model input. A canonical transaction returns the existing or newly persisted lead/showing receipt. Exercise missing grant, wrong actor, invalid slot, and a repeated key; no new Mastra registration or SQL is implied by this example.

Reusable implementation checklist (adapt to installed createTool types and existing owners; do not create a second registry):

1. Define the input schema and bounded typed result/error contract.
2. Resolve trusted actor from server context, recheck grant and record ownership.
3. Delegate to the canonical data owner; use actor-scoped operation key for writes.
4. Return actual rows or a persisted receipt, not an invented success.
5. Test invalid input, unavailable binding, authorization denial, committed retry, and the native UI result.
