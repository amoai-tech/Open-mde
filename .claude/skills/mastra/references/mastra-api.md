# Safe CLI inspection

Use the installed CLI from the owning package. Inspect version/help before selecting an available command and explicitly pass --url for the intended authorized server. The managed native service defaults to port 4213, not generic Studio 4111; the standalone example serves AG-UI rather than the native Mastra API. Verify route and service authentication first. Some observability commands default to vendor endpoints: never omit target or upload traces.

Read-only list/schema inspection first; execution, tool calls and resume may mutate state, so require scope and isolated fixtures. Use approved secret references without printing tokens or putting them in shell history. Do not weaken the managed token middleware or install latest to gain a command. Optional per-process telemetry opt-out is not an application config change.

Official: [API CLI](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/mastra-api.md).
