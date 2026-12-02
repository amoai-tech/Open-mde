# Version-matched API discovery

Inspect the owning package directory (agent-mastra or examples/mastra-bot), its manifest, bun.lock and installed node_modules. Do not inspect the root dependency tree and assume it describes either independent install. Use frozen installs only in the authorized worktree.

Look for installed package dist/docs/SKILL.md, references and assets/SOURCE_MAP.json when present. Follow the export to its installed declaration and implementation; confirm constructor, method, event and schema against a focused test. If embedded docs are absent, inspect installed exports/types and pinned source, then [remote docs](remote-docs.md). Never invent a signature or install latest to make an example compile.

## Read-only lookup from repository root

```bash
# Read only the dependency resolutions needed for the two independent packages.
for lock in agent-mastra/bun.lock examples/mastra-bot/bun.lock; do
  printf '%s\n' "$lock"
  grep -E '^    "(@mastra/core|mastra|@ai-sdk/openai|@ai-sdk/anthropic)": \[' "$lock" | cut -c1-140
done
# Check whether the managed package actually has embedded documentation.
test -d agent-mastra/node_modules/@mastra/core/dist/docs && \
  ls agent-mastra/node_modules/@mastra/core/dist/docs
```

For an export such as Agent, inspect its SOURCE_MAP entry if present and follow the actual declared type. If packages are missing, report lockfile-only evidence; consult the pinned release instead of pretending to have inspected installed APIs. Check native OpenBot support before adopting a framework example. Use the same process in the standalone directory when working on that example.

Official: [embedded documentation](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/embedded-docs.md).
