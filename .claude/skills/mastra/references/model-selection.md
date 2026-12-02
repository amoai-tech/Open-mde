# Supported model registry

Read shared/model-providers.json, the owning harness manifest/lockfile, installed SDK and current configuration. The managed harness loads OpenAI and Anthropic SDK modules; other provider labels do not prove support. MDE tenant model.yaml is configuration, not proof of live model access. Verify provider/model identifiers against the actual supported registry and authorized endpoint; do not execute an unreviewed downloaded registry script or reveal credentials.

Mastra's router uses provider/model strings when that router is selected; the native harness builds SDK model objects instead. Preserve the verified path. Test startup rejects unsupported providers, actual requested model and a tool round trip before relying on a new provider.

Official: [model directory](https://mastra.ai/models), [model selection](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/model-selection.md).
