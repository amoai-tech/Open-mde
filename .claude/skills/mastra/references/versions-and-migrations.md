# Compatible Mastra upgrade

At reviewed Open-mde main, agent-mastra/bun.lock resolves Core 1.82.0, CLI 1.38.0, OpenAI SDK 4.0.109, Anthropic SDK 4.0.97; the manifest uses wildcards. The separate example resolves Core 0.10.15. These are checked-in resolutions, not installed or deployed proof. SAN-1741 owns the 1.86.0 target; do not update packages in a skill-only change.

Review release notes from the current version through target, peer dependencies and AG-UI receiver contract. Compare frozen baseline and compatible candidate in the native harness; pin the verified family, preserve Bun lockfiles, run tests/build/health/auth/native transport/Stop/retry, and document rollback. Do not force the legacy example to use v1 APIs. 1.83 expanded stream resumption; 1.84 improved recovery and introduced experimental storage v2; 1.86 adds native durable engine selection and durable experiments. These need compatibility proof, not automatic activation.

Official: [releases](https://github.com/mastra-ai/mastra/releases), [migration guidance](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/migration-guide.md).
