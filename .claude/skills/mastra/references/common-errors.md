# Failure diagnosis

Reproduce first error and identify the boundary: package exports/types, provider configuration, transport/run guidance, validation/authorization, retrieval, storage, stream or business commit. Use [embedded docs](embedded-docs.md) before modifying APIs. For unsupported model check actual registry/endpoint; for missing tool inspect tenant grant and registered tool map; for memory failures verify native ownership, user scope and persistence.

For Gemini tool-call errors, inspect [wire guidance](gemini.md). For duplicate or missing booking inspect receipt and transaction, not prose. After two or three equivalent failed attempts change approach; never bypass auth, rewrite the runtime, add arbitrary retries or invent success. Use existing focused tests and [testing gates](testing-gates.md).

Official: [common errors](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/common-errors.md).
