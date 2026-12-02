# Safe CLI inspection

Use the installed CLI from the owning package. Inspect version/help before selecting an available command and explicitly pass --url for the intended authorized server. The managed native service defaults to port 4213, not generic Studio 4111; the standalone example serves AG-UI rather than the native Mastra API. Verify route and service authentication first. Some observability commands default to vendor endpoints: never omit target or upload traces.

Read-only list/schema inspection first; execution, tool calls and resume may mutate state, so require scope and isolated fixtures. Use approved secret references without printing tokens or putting them in shell history. Do not weaken the managed token middleware or install latest to gain a command. Optional per-process telemetry opt-out is not an application config change.

## Safe command discovery

After confirming dependencies exist in the managed directory, run the local binary's help from repository root:

```bash
test -x agent-mastra/node_modules/.bin/mastra
agent-mastra/node_modules/.bin/mastra --version
agent-mastra/node_modules/.bin/mastra --help
```

Only if the installed help exposes the API command, inspect its help and target-specific subcommand schema before calling it. Use the configured private endpoint and supported authentication; never guess CLI syntax, pass secrets on the command line or use a default hosted target. When unavailable, use the existing native receiver tests and authorized runtime logs.

Official: [API CLI](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/mastra-api.md).
