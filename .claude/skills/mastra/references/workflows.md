# Deterministic business workflows

Use workflows for bounded, explicit steps with validated inputs and outputs. Reuse canonical business transaction/RPC; orchestration must not independently create leads, bookings, payments or tickets. Prefer a single transaction over multiple writes when one business invariant spans records.

Rental viewing: select canonical property -> validate trusted actor and request -> canonical transaction -> persisted lead/showing receipt -> present result. No commercial eligibility or owner approval gates in development. User consent for a consequential action and technical permissions are distinct.

For partial failure, record durable state and retry the same logical request. See [state](workflow-state.md), [resume](suspend-and-resume.md), [idempotency](idempotency.md). Official: [workflows](https://mastra.ai/docs/workflows/overview).
