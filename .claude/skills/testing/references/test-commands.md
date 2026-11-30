# Test commands and browser proof

Inspect [package.json](../../../../package.json), [CONTRIBUTING](../../../../CONTRIBUTING.md) and [CI](../../../../.github/workflows/ci.yml) first. Current root commands:

```sh
bun install --frozen-lockfile
bun test <focused-test-path>
bun run format:check
bun run lint
bun run typecheck
bun run test:ci
```

Use the workflow's pinned Bun and browser image, not arbitrary installed versions. Read test help before using flags. Smoke tests are opt-in; inspect [development guide](../../../../docs/development.md) and actual fixture contract before running `bun run test:smoke`. Use private authorized QA, never production writes as smoke.

For real browser tests, use existing fixtures or Playwright/Chrome DevTools with an isolated profile. Capture only allowed redacted evidence; verify desktop and 390px, keyboard access, refresh, loading/error, network response and durable state where applicable. Do not rely on sleeps instead of observable conditions. Do not silently skip a required suite.
