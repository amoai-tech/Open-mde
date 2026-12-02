# Decisive runtime proof

First run the existing tests for the affected owner. From repo root: bun run check:skills; bun test scripts/check-mde-skills.test.ts scripts/run-mde-skill-evals.test.ts; bun test tests/mde-package.test.ts. For harness changes install frozen dependencies in agent-mastra, then run the focused test from the repository root (its probes resolve ./agent-mastra paths):

```bash
(cd agent-mastra && bun install --frozen-lockfile)
bun test agent-mastra/src/mastra/index.test.ts
```

Build agent-mastra/Dockerfile from root. Verify current commands and CI policy.

These tests prove metadata, tenant package and receiver behavior as tested, not live customer workflows. Real proof: authenticated Ask MDE -> canonical tool -> typed result -> native UI -> persisted receipt -> read-back after refresh/restart. Include two users, unauthorized direct call, concurrent retry, provider failure and desktop/390px as applicable. Run independent verifier for high-risk work; record skipped/blocked checks.

See [testing](../../testing/SKILL.md), [task verifier](../../task-verifier/SKILL.md).
