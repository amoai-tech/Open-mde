# Golden cases and real model tests

Separate developer skill routing/planning, deterministic scorer/unit tests, actual model captures and end-to-end business proof. Reuse repository skill evaluator and SAN-1766 QA. Select fixed English/Spanish golden cases and near misses; run clean baseline/candidate same model, context and read-only synthetic tool results. Record tool selection, IDs, price/date/amenity grounding, unknowns, response and elapsed time. Grade objectively and report partial/blocked.

Legacy MDE faithfulness and grounding coverage scorers are useful design sources, not proof of all correctness or installed Open-mde tests. Verify scorer coverage and record unsupported facts separately. No real booking/payment/outbound messaging in model comparison. Use authorized disposable persisted transactions for separate workflow proof.

Official: [evals](https://mastra.ai/docs/evals/overview).
