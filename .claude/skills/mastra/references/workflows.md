# Deterministic business workflows

Use workflows for bounded, explicit steps with validated inputs and outputs. Reuse canonical business transaction/RPC; orchestration must not independently create leads, bookings, payments or tickets. Prefer a single transaction over multiple writes when one business invariant spans records.

Planned rental viewing contract (SAN-1762; verify current binding and transaction before use): select canonical property -> validate trusted actor and request -> canonical transaction -> persisted lead/showing receipt -> present result. No commercial eligibility or owner approval gates in development. User consent for a consequential action and technical permissions are distinct.

For partial failure, record durable state and retry the same logical request. See [state](workflow-state.md), [resume](suspend-and-resume.md), [idempotency](idempotency.md). Official: [workflows](https://mastra.ai/docs/workflows/overview).

## Recovery acceptance example

Acceptance fixture for the planned transaction: a customer requests a viewing and the network fails after the database commits. The retry uses the same actor and operation key; read back the original receipt and verify one lead and one showing. If the first transaction never committed, retry can create the records once. Test simultaneous requests, a lost response and a restart with isolated fixtures; a completed workflow step or a model message is not sufficient.
