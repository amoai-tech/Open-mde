# Failure diagnosis

Reproduce first error and identify the boundary: package exports/types, provider configuration, transport/run guidance, validation/authorization, retrieval, storage, stream or business commit. Use [embedded docs](embedded-docs.md) before modifying APIs. For unsupported model check actual registry/endpoint; for missing tool inspect tenant grant and registered tool map; for memory failures verify native ownership, user scope and persistence.

For Gemini tool-call errors, inspect [wire guidance](gemini.md). For duplicate or missing booking inspect receipt and transaction, not prose. After two or three equivalent failed attempts change approach; never bypass auth, rewrite the runtime, add arbitrary retries or invent success. Use existing focused tests and [testing gates](testing-gates.md).

## Diagnose at the owner

| Symptom | First check | Decisive evidence |
| --- | --- | --- |
| Missing export/type | Owning lockfile and installed exports | Compile against actual type, not newest docs |
| Unsupported model | Shared provider registry and loaded SDK | Startup rejection or authorized round trip |
| Tool never selected | Current skill declarations and registered grants | Actual tool choice and permission test |
| Gemini continuation rejected | Signature and tool index handlers | Matching call/result sequence in synthetic fixture |
| Health passes, chat fails | Native receiver auth/guidance | Authenticated run, not just health |
| Viewing response lost | Canonical operation receipt | Exactly one persisted lead/showing |

Official: [common errors](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/common-errors.md).
