# Version-matched API discovery

Inspect the owning package directory (agent-mastra or examples/mastra-bot), its manifest, bun.lock and installed node_modules. Do not inspect the root dependency tree and assume it describes either independent install. Use frozen installs only in the authorized worktree.

Look for installed package dist/docs/SKILL.md, references and assets/SOURCE_MAP.json when present. Follow the export to its installed declaration and implementation; confirm constructor, method, event and schema against a focused test. If embedded docs are absent, inspect installed exports/types and pinned source, then [remote docs](remote-docs.md). Never invent a signature or install latest to make an example compile.

Official: [embedded documentation](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/embedded-docs.md).
