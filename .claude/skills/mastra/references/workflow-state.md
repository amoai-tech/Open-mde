# State and receipts

Persist workflow/run identity, actor, operation key and step/checkpoint only when required, using private storage; do not replicate business truth or native conversation history. Validate state schema and compatible evolution. Reauthorize each continuation and compare the canonical persisted receipt before advancing a step.

Example: a timeout after viewing commit is not a failed booking; look up the existing actor-scoped receipt and return it. A timeout before commit must be safely retryable. Test stale run ID, mismatched actor, invalid transition, concurrent resume and restart. Do not infer committed state from stream text.

Official: [workflow state](https://mastra.ai/docs/workflows/workflow-state).
