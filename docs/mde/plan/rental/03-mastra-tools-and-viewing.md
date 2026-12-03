# Phase 3 — Mastra rental tools and viewing workflow

[Rental plan index](README.md)

Steps 4–7. Implement search first; integrate viewing after authorized database and UI paths are available.

### Steps 4–7 — backend contract and transactions

Use the managed `agent-mastra/src/mastra/index.ts` owner, its locked dependencies and native OpenBot adapter. Keep supervisor and one Rentals specialist rather than agents per screen. Proposed names below are interfaces, not confirmed implemented RPCs. First find equivalent code; share deterministic service operations between AI and manual UI. Do not import a browser-only module into an incompatible container; arrange a single supported shared contract with package/build verification, not copied DTOs.

| Tool / operation | Input and output | Owner |
| --- | --- | --- |
| searchRentals | Typed area/budget/currency/minimum bedrooms/furnished/limit; parameterized existing search_rentals; validated DiscoveryPage, known returned count and honest total semantics | SAN-1762 |
| getRentalDetails | Exact provider-qualified rental ID; current full details and bounded photo references; no scanning first 50 search results for arbitrary ID | SAN-1762 |
| resolveRentalPhotos | Authorized listing + associated object paths → short-lived signed URLs; no raw arbitrary path from model | SAN-1768 |
| prepareViewing | Selected MDE listing, preferred finite future date/time in America/Bogota, bounded notes → review/consent summary; no write | SAN-1762 |
| requestViewing | Confirmed server-bound intent + stable key → committed receipt, requested status | SAN-1762 |
| getViewingReceipt | Actor-scoped key → actual persisted outcome; no duplicate on lost response | SAN-1762 |
| getMyViewings / getBrokerLeads | Trusted actor context → scoped rows; no model-supplied actor | SAN-1779/1782, SAN-1728 |
| updateViewingStatus | Existing showing ID, expected version, allowed transition/time → persisted status | SAN-1728 |
| compareRentals / saveRental | Exact selected IDs; deterministic factual compare and user-scoped save | SAN-1794/1795 |
| getNearbyPlaces / getTravelTimes | Grounded coordinates/place IDs, requested radius or origin/destination/mode; attributed provider results | SAN-1787/1788 |

Search is a simple typed tool; use workflows for multi-step actions where suspend/resume is supported by the pinned adapter. Verify installed `createTool` signature and context; deny missing actor, distinguish invalid/empty/denied/unavailable, and don't fall back externally on denial. Use [discovery contract](../../../../app/src/lib/mde/discovery-contract.ts) for row parsing, stable provider/kind/ID, optional version, generation/sequence, byte limits, unknowns and safe actions. The live RPC now returns updated_at; the UI plan's earlier no-version snapshot is historical. Preserve timestamp precision and parse actual driver values. Currency is a hard budget filter when a budget exists; do not imply currency-only filtering without verifying/implementing that behavior. Never advertise actions that have no supported binding.

Viewing transaction: reauthorize current customer and record; resolve current landlord/assigned agent and optional partner from authoritative relationships; verify the confirmed intent and normalized payload hash. Insert/reserve idempotency row under unique actor/operation/key, lock or otherwise serialize same-key concurrent operations; on same payload replay return existing receipt, different payload reject conflict. Create one lead and one showing and complete receipt in a single transaction; roll back all on failure. No separate commit for idempotency reservation. A requested time is not verified availability. Stop before commit cancels only if confirmed uncommitted; Stop/Retry after possible commit reconciles with same key first. Broker actions check current authorization and expected state; use actual statuses. Reschedule updates scheduled_at, not an invented rescheduled status. Keep protected notes out of generic summaries. External listings have source navigation, not fake internal viewing success.

```mermaid
sequenceDiagram
  actor C as Customer
  participant O as Native OpenBot
  participant M as Authorized Mastra or manual service
  participant D as Supabase
  actor B as Broker
  C->>O: Search and select apartment
  O->>M: Verified request context and typed filters
  M->>D: Restricted search and detail
  D-->>M: Actual records
  M-->>O: Validated results
  C->>O: Confirm preferred viewing time
  O->>M: Confirmed intent and stable key
  M->>D: Atomic lead showing and receipt
  D-->>M: Committed requested status
  M-->>O: Persisted receipt
  B->>M: Read assigned request
  M->>D: Scoped read and authorized response
  D-->>M: Actual updated status
  C->>O: Read my viewing status
  O->>M: Scoped read
  M-->>O: Persisted status
```

References: [Mastra pinned source](https://github.com/mastra-ai/mastra/tree/%40mastra/core%401.86.0), [tools](https://mastra.ai/docs/agents/tools), [workflows](https://mastra.ai/docs/workflows/overview), [database functions](https://supabase.com/docs/guides/database/functions), [transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html), [INSERT conflicts](https://www.postgresql.org/docs/current/sql-insert.html).
