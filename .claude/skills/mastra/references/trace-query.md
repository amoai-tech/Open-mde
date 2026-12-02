# Scoped trace and span queries

First verify the installed CLI exposes trace query/aggregate or span query/aggregate; pass an explicit authorized target. Never let a command default to Mastra hosted observability. Check the actual schema/field operators and pagination cursor contract. Use compact filtered results, not whole traces; redact secrets, messages and identifiers.

Example: isolate failed rental tool runs over a known interval and model, then inspect one relevant span. Distinguish counts of turns from counts of tool attempts. Preserve cursor as opaque. If unsupported, use existing Railway logs or telemetry read-only; do not install latest or upload logs.

Official: [trace queries](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/trace-query.md).
