# Scoped trace and span queries

First verify the installed CLI exposes trace query/aggregate or span query/aggregate; pass an explicit authorized target. Never let a command default to Mastra hosted observability. Check the actual schema/field operators and pagination cursor contract. Use compact filtered results, not whole traces; redact secrets, messages and identifiers.

Example: isolate failed rental tool runs over a known interval and model, then inspect one relevant span. Distinguish counts of turns from counts of tool attempts. Preserve cursor as opaque. If unsupported, use existing Railway logs or telemetry read-only; do not install latest or upload logs.

## Investigation recipe

For a failed viewing, select the exact environment, time window and tool from existing correlation evidence. If the installed CLI exposes trace query/aggregate and span query/aggregate, inspect its help and supported schema with the explicit authorized URL. Aggregate failed attempts by model/tool only if supported; retrieve one sanitized failed span, then reconcile the operation receipt. Do not treat a successful trace as proof of a committed business action. Fall back to existing Railway logs when the capability is absent.

Official: [trace queries](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/trace-query.md).
