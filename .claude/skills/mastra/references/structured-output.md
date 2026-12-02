# Tool results and native UI

Use validated typed tool results, not parsed assistant prose, to render native cards/tables/maps. Preserve stable IDs and tool/action names through AG-UI; distinguish tool data from model summaries. Verify current renderer/catalog rather than importing legacy React, unsupported components or a second runtime.

Example: apartment card, marker and details must share the exact same listing ID and COP/month price. Unknown balcony stays unknown. An empty result needs a truthful empty state; malformed payload needs a safe error. Test multiple records, duplicate titles, mobile 390px, Stop and refresh. UI owner: [CopilotKit](../../copilotkit/SKILL.md).

Official: [structured output](https://mastra.ai/docs/agents/structured-output).
