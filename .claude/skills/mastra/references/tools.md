# Typed grounded business tools

Use installed createTool input/output types and stable tool-map keys. Resolve actor server-side, validate fields and authorization at the data owner. Return canonical IDs, currency/period, coordinates, source and known availability; keep unknowns null/explicit. No direct arbitrary SQL or generic privileged proxy.

Rentals: query canonical Supabase first; structured fallback for unavailable vectors, not auth denial. Public Exa/Firecrawl/Maps supplement with provenance. Viewing: validate selected listing and date, invoke the existing authorized transaction, return persisted receipt only. Missing binding must produce a truthful limitation. The tenant's viewing and bookings tools are empty at reviewed main; do not present plans as executed actions.

Test invalid schema, missing tool, wrong user, result IDs, empty vs failure, and same-key retries. See [structured output](structured-output.md), [idempotency](idempotency.md) and [Supabase](../../supabase/SKILL.md). Official: [tools](https://mastra.ai/docs/agents/tools).
