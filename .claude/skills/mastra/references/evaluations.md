# Golden cases and real model tests

Separate developer skill routing/planning, deterministic scorer/unit tests, actual model captures and end-to-end business proof. Reuse repository skill evaluator and SAN-1766 QA. Select fixed English/Spanish golden cases and near misses; run clean baseline/candidate same model, context and read-only synthetic tool results. Record tool selection, IDs, price/date/amenity grounding, unknowns, response and elapsed time. Grade objectively and report partial/blocked.

Legacy MDE faithfulness and grounding coverage scorers are useful design sources, not proof of all correctness or installed Open-mde tests. Verify scorer coverage and record unsupported facts separately. No real booking/payment/outbound messaging in model comparison. Use authorized disposable persisted transactions for separate workflow proof.

## Evaluate evidence rather than claims

Use the existing optional runner from the repository root with a clean absolute checkout and case IDs, e.g. `bun scripts/run-mde-skill-evals.ts --engine=claude /path/to/clean/checkout mastra-native-vs-example mastra-version-upgrade mastra-missing-tool`. Repeat with Codex only after its isolation preflight. Match model, prompt hash and inputs across baseline/candidate; record success, partial, blocked and timeout separately. Inspect actual tool results, not a statement that the files were read. The runner reports selected-source evidence for the three verification cases and available token counts; arbitrary shell completion is not proof of file access. Independent grading still checks returned facts and safety. No paid evaluation becomes a CI gate.

Official: [evals](https://mastra.ai/docs/evals/overview).
