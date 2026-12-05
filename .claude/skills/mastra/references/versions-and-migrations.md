# Compatible Mastra upgrade

Read the [managed manifest](../../../../agent-mastra/package.json) and [managed lockfile](../../../../agent-mastra/bun.lock) for resolved Core, CLI and provider SDK versions. Separately read the [example manifest](../../../../examples/mastra-bot/package.json) and [example lockfile](../../../../examples/mastra-bot/bun.lock) for its own versions. Inspect actual package entries, not just manifest ranges; compare the installed package exports/types in the owning directory and deployed image/revision when relevant. Report the observed versions with the source revision; do not copy a historical baseline into guidance or treat a lockfile as installed/deployed proof. SAN-1803 owns reviewed upgrade automation; verify its current target in Linear. Do not update packages in a skill-only change.

Review release notes from the current version through target, peer dependencies and AG-UI receiver contract. Compare frozen baseline and compatible candidate in the native harness; pin the verified family, preserve Bun lockfiles, run tests/build/health/auth/native transport/Stop/retry, and document rollback. Do not force the standalone example to use APIs from the managed package family. 1.83 expanded stream resumption; 1.84 improved recovery and introduced experimental storage v2; 1.86 adds native durable engine selection and durable experiments. These need compatibility proof, not automatic activation.

## Selected MDE runtime and local Studio

SAN-1803 selects Core 1.87.0 and CLI 1.41.0 for the reviewed candidate; hosted versions must be verified separately. Use the pinned source snapshot named in the main skill and verify the actual resolved lockfile and built bundle. From the clean implementation worktree root, install both owning dependency sets, then run the harness from the root (its child probes use root-relative imports):

```bash
bun install --frozen-lockfile
(cd agent-mastra && bun install --frozen-lockfile)
bun test agent-mastra/src/mastra/index.test.ts
docker build -f agent-mastra/Dockerfile -t mde-mastra:1.87.0 .
(cd agent-mastra && bun install --frozen-lockfile && bunx --no-install mastra build --dir src/mastra --studio)
```

The Studio command explicitly installs the frozen harness dependencies first; `--no-install` prevents an implicit CLI download. Studio output is generated under `agent-mastra/.mastra/output/studio`. Do not commit, lint or include it in Docker build context. The CLI supports serving built Studio assets via `MASTRA_STUDIO_PATH`; the managed middleware also guards the UI and API. Do not remove it or put a service token into Studio headers/browser storage. Use a disposable loopback synthetic fixture with a GET-only local proxy for UI discovery; a future shared developer access path must be independently authorized, route-scoped, and prove API denial. See [Studio deployment](https://mastra.ai/docs/studio/deployment), [auth](https://mastra.ai/docs/studio/auth) and [observability](https://mastra.ai/docs/studio/observability). Build success and UI discovery do not prove observability storage, live provider access, native OpenBot transport or real customer authorization. The 1.41.0 CLI can resolve a newer compatible server/deployer through declared ranges; inspect the owning lock, generated bundle and optional peers before adding MCP/Studio features. No unrelated version override without a demonstrated reason.

Official: [releases](https://github.com/mastra-ai/mastra/releases), [migration guidance](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/migration-guide.md).
