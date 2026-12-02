# Typed grounded business tools

Use installed createTool input/output types and stable tool-map keys. Resolve actor server-side, validate fields and authorization at the data owner. Return canonical IDs, currency/period, coordinates, source and known availability; keep unknowns null/explicit. No direct arbitrary SQL or generic privileged proxy.

Rentals: query canonical Supabase first; structured fallback for unavailable vectors, not auth denial. Public Exa/Firecrawl/Maps supplement with provenance. Viewing: validate selected listing and date, invoke the existing authorized transaction, return persisted receipt only. Follow [runtime tool selection](runtime-tool-selection.md): inspect the current tenant tool declarations, connected implementation and actor-specific grants. Report missing or unavailable authorized bindings truthfully; a configured tool or a plan is not an executed action. Require a persisted receipt.

Test invalid schema, missing tool, wrong user, result IDs, empty vs failure, and same-key retries. See [structured output](structured-output.md), [idempotency](idempotency.md) and [Supabase](../../supabase/SKILL.md). Official: [tools](https://mastra.ai/docs/agents/tools).
