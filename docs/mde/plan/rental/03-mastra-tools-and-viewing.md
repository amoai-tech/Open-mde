# Phase 3 — Mastra rental tools and viewing workflow

[Rental plan index](README.md)

Steps 4–7. Implement search first; integrate viewing after authorized database and UI paths are available.

## Verified capability inventory

| Capability | Status at 2 Dec, main 10307334 | Evidence |
| --- | --- | --- |
| Mastra harness | Existing generic openbot Agent | `agent-mastra/src/mastra/index.ts`; no Rentals specialist registered there |
| Search RPC | Observed, admin SQL only | Phase 2 exact RPC and live metadata |
| Discovery contract | Existing source at merged #45 | `app/src/lib/mde/discovery-contract.ts`; #47 edge fixes still open at audit |
| Rental tool / workflow | Proposed | SAN-1762/1742; no observed native authenticated execution |
| Customer read-back | Proposed / unverified | SAN-1779/1781/1782, isolation SAN-1783 |

### Exact adapter contract versus proposed service methods

Reuse actual `SearchRentalRowSchema`, `searchRentalToResult(row, {recordVersion?,media?})`, `parseDiscoveryResult`, `parseDiscoveryPage` and `acceptPage(accepted,next)`. The row parser expects numeric values as number/string or null, image_paths as text[], and optional updated_at string for old RPC compatibility. At the server adapter boundary preserve PostgreSQL timestamptz precision before parsing: configure the actual driver to return updated_at as a full-precision ISO-8601 string with timezone, or project it as UTC ISO text with six fractional digits in the parameterized query. Do not convert a driver Date back to a string and claim microseconds were recovered; Date has only millisecond precision. Prove two database versions within one millisecond remain distinct, equivalent offsets normalize consistently, and the actual row passes SearchRentalRowSchema. If normalization still differs for equivalent representations, coordinate the fix with SAN-1725 rather than duplicate it here. Never substitute a fetch timestamp. The strict page currently requires searchGeneration, requestSeq, resultRevision, results (max 100), total (integer at least results.length), appliedFilters, stale and asOf; UTF-8 byte cap 1,000,000. Search RPC caps 50 and has no total; choose a truthful count contract with SAN-1725 (returned count labelled as such, or exact count via a reviewed query); never imply all results were counted. `acceptPage` compares accepted generation/sequence only: caller must also reject a response superseded by the latest issued request. The current search RPC aggregates every image path ordered by sort_order, id; at the inspected mapper revision DiscoveryResultSchema accepts at most 50 nonblank imagePaths and 20 media entries. Before mapping, project at most the first 50 valid ordered paths (and at most 20 resolved media entries); keep the listing, do not delete image records, and provide bounded detail/gallery access if more photos are needed. Reuse the shared bounded mapper if SAN-1725 has landed equivalent behavior at the implementation head. Test a listing with 51 valid ordered images, including tied sort orders: identical rental IDs/order and total semantics versus SQL, first 50 paths in exact source order, no page rejection, max 20 rendered media, and no raw private path in browser payloads. Resolve private paths on server before any browser media binding. The existing result action enum is details/compare/save/source; viewing CTA is a typed detail/service action, not an invented enum value.

All following names are proposed adapters on the shared service, not registered tool IDs. Use pinned Mastra signatures and actual managed adapter context. Error envelope design: INVALID_INPUT (SQL 22023), UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, CONFLICT (stale version or changed hash), UNAVAILABLE, OUTCOME_UNKNOWN. Empty search is a successful empty page; no external fallback on denied access. Errors should not reveal SQL, secrets or private records.

| Operation / owner | Input → output | Execution and proof |
| --- | --- | --- |
| searchRentals / SAN-1762 | optional area slug, maxMonthly finite >=0, currency /^[A-Z]{3}$/, minBedrooms integer >=0, furnished boolean, limit 1..50 → parsed page | Model may interpret query; SQL/tool deterministic. Ordered ID parity and malformed input rejection |
| getRentalDetails / SAN-1762 | exact MDE rental RecordRef, optional expected version → detail DTO or NOT_FOUND/CONFLICT | Deterministic, no model call on click. Same ID and version; no first-page scan |
| resolveRentalPhotos / SAN-1768 | authorized canonical rental ref → ordered signed media or explicit unavailable | Deterministic server; no model-selected object path, unauthorized signing denied |
| prepareViewing / SAN-1762 | selected MDE rental, preferred future ISO offset time, bounded notes, necessary validated contact or authorized profile reference → server-bound review intent | Read-only validation; prefill from verified profile, validate fallback where needed, America/Bogota display, no availability claim or write |
| requestViewing / SAN-1762 | server-bound confirmed intent + stable key → committed receipt with lead/showing IDs and requested state | Deterministic transaction; same key replay, changed hash conflict, no duplicate |
| getViewingReceipt / SAN-1762 | actor-scoped operation/key → existing receipt or absent | Deterministic read, timeout is not proof of absence; reconcile uncertain outcome |
| getMyViewings / SAN-1781/1782 | bounded filter/page → user's actual requests | Scoped deterministic read, outsider denied by policy |
| getBrokerLeads / SAN-1728 | bounded filter/page → assigned authorized rows | Deterministic, revoked broker denied |
| updateViewingStatus / SAN-1728 | showing ref, expected version, supported transition, optional revised time/notes → persisted status | Deterministic; consent where consequential; stale state conflict, reschedule same row |
| compareRentals / SAN-1794 | selected exact refs → factual rows | Deterministic table; model may explain, no fabricated values |
| saveRental / SAN-1795 | exact ref → private saved record/receipt | Scoped idempotent deterministic write |
| getNearbyPlaces / getTravelTimes / SAN-1787/1788 | grounded origin + requested category/radius or destination/mode → attributed provider results | Deterministic provider call, AI may summarize; no invented time |

On same-key replay, verify current actor and scope before returning sensitive receipt; serialize races using existing PK and FKs, handle in-flight conflicts safely, finish transaction or rollback before responding. If commit response is lost, use receipt read-back and same-key retry only when safe. The model never supplies actor, business membership, trusted consent or receipt status. Confirmed appointment requires a persisted authorized broker action. Verify that workflow suspend/resume is actually supported; a simple search does not need a workflow.

### Phase acceptance and commands

| Existing command / required new test | Expected |
| --- | --- |
| `bun test app/tests/discovery-contract.test.ts` | Runtime validation, stable identity, ordering, sparse fields and malformed payload handling |
| `cd agent-mastra && bun test src/mastra/index.test.ts src/mastra/delegation.test.ts` | Native harness regression |
| Proposed SAN-1762 tool integration | Actual restricted SQL → parsed page, eight scenario parity with fresh DB evidence; exact-ID details and 51-image ordered projection regression |
| Proposed SAN-1762 transaction and recovery | Concurrent replay, different input, rollback, uncertain response, customer/broker read-back |
| SAN-1766/1783 signed-in integration | Two users, assigned and unrelated broker, actual receipts and denied private access |

No local tool or transaction implementation is claimed by this document.

### Steps 4–7 — backend contract and transactions

Use the managed `agent-mastra/src/mastra/index.ts` owner, its locked dependencies and native OpenBot adapter. Start with the existing managed openbot agent and scoped typed rental tools. Register the one internal Rentals specialist and prove bounded delegation as required by SAN-1742 using the pinned native routing contract. A specialist hop is not required for simple direct tool calls or local first-transaction preparation; do not register agents per screen or waive the existing acceptance/dependency requirements. Proposed names below are interfaces, not confirmed implemented RPCs. First find equivalent code; share deterministic service operations between AI and manual UI. Do not import a browser-only module into an incompatible container; arrange a single supported shared contract with package/build verification, not copied DTOs.

Use the proposed adapter table above; keep source registration and runtime proof distinct.

Search is a simple typed tool; use workflows for multi-step actions where suspend/resume is supported by the pinned adapter. Verify installed `createTool` signature and context; deny missing actor, distinguish invalid/empty/denied/unavailable, and don't fall back externally on denial. Use [discovery contract](../../../../app/src/lib/mde/discovery-contract.ts) for row parsing, stable provider/kind/ID, optional version, generation/sequence, byte limits, unknowns and safe actions. The live RPC now returns updated_at; the UI plan's earlier no-version snapshot is historical. Preserve timestamp precision and parse actual driver values. Currency is a hard budget filter when a budget exists; do not imply currency-only filtering without verifying/implementing that behavior. Never advertise actions that have no supported binding.

Viewing transaction: reauthorize current customer and record; resolve current landlord/assigned agent and optional partner from authoritative relationships; verify the confirmed intent and normalized payload hash, including any consented contact change or resolved contact reference where relevant. Keep contact data private; reuse the approved profile/contact service and document any missing authorized persistence with SAN-1762/1726, not a new identity or generic receipt field. Insert/reserve idempotency row under unique actor/operation/key, lock or otherwise serialize same-key concurrent operations; on same payload replay return existing receipt, different payload reject conflict. Create one lead and one showing and complete receipt in a single transaction; roll back all on a confirmed abort; an ambiguous commit is reconciled, not assumed rolled back. No separate commit for idempotency reservation. A requested time is not verified availability. Stop before commit cancels only if confirmed uncommitted; Stop/Retry after possible commit reconciles with same key first. Broker actions check current authorization and expected state; use actual statuses. Reschedule updates scheduled_at, not an invented rescheduled status. Keep protected notes out of generic summaries. External listings have source navigation, not fake internal viewing success.

References: [Mastra pinned source](https://github.com/mastra-ai/mastra/tree/%40mastra/core%401.87.0), [tools](https://mastra.ai/docs/agents/tools), [workflows](https://mastra.ai/docs/workflows/overview), [database functions](https://supabase.com/docs/guides/database/functions), [transactions](https://www.postgresql.org/docs/current/tutorial-transactions.html), [INSERT conflicts](https://www.postgresql.org/docs/current/sql-insert.html).

### Step 4 — real rental search and skill binding

Use a simple typed search tool and exact-ID detail; avoid a second search engine.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/architecture.md#which-tools-a-run-is-offered> | Read native skill matching and grant intersection. A skill can narrow offered tools but cannot grant access; verify actual authorized tool discovery and invocation. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/examples/fintech/skills.yaml> | Adapt the slug/instructions/tools convention to existing rentals/compare/viewing skills. Use actual registered tool refs; don't assume a Mastra method name is a native app tool grant. |
| <https://github.com/amoai-tech/Open-mde/blob/main/examples/mde/skills.yaml> | Existing rentals has public search/fetch refs; viewing has no declared tools in the inspected file. Add only supported integration bindings with SAN-1762/1742; do not confuse public search with canonical MDE inventory. |
| <https://mastra.ai/docs/agents/tools> | Match createTool and actual installed context signature with Context7/types; define validated inputs/outputs and server-only authority. No workflow for a single search. |
| <https://github.com/amoai-tech/Open-mde/blob/main/supabase/schemas/mde_private/functions/search_rentals.sql> | Reuse parameterized existing RPC, hard filters, full precision version and real ordered IDs; compare restricted tool output with SQL. |
| <https://github.com/amoai-tech/Open-mde/blob/main/app/src/lib/mde/discovery-contract.ts> | Reuse row parsing/RecordRef/page validation through a compatible shared boundary. Verify exact-ID details, unknowns, safe media and stale results. |

### Step 6 — consent, atomic viewing and recovery

The viewing operation is a proposed backend capability, not a native booking engine.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/approvals.md> | Read native human-control cards and policy; use supported per-action consent where available. Do not disable native security controls or add commercial eligibility gates. A card alone is not a database commit. |
| <https://mastra.ai/docs/workflows/overview> | Use a workflow only for multi-stage review/commit/recovery if pinned adapter supports it; validate suspend/resume and server-bound consent. Otherwise reuse deterministic prepare/commit operations. |
| <https://supabase.com/docs/guides/database/functions> | Design a narrow authorized operation with explicit privileges. Use existing FK and idempotency constraints; no generic SQL exposure. |
| <https://www.postgresql.org/docs/current/tutorial-transactions.html> | Keep reservation of idempotency key, lead, showing and receipt in one transaction. Test same-key concurrency, changed input, confirmed rollback and uncertain commit. |
| <https://github.com/amoai-tech/Open-mde/blob/main/supabase/schemas/public/tables/idempotency_keys.sql> | Reuse existing actor/operation/key and stored response. Reauthorize on replay and reconcile with the same key before retry; actual persisted requested status only. |

### Step 7 — customer and broker read-back

One backend owner for both AI and manual actions.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/architecture.md#security-boundaries> | Use native user and organization authority; do not treat a shared assistant or computer as user isolation. Scope read-back and tools to the verified actor. |
| <https://github.com/amoai-tech/Open-mde/blob/main/supabase/schemas/public/tables/leads.sql> | Use actual FK assignment and customer/broker policy; verify active role and membership where required. Do not invent delegated agents. |
| <https://github.com/amoai-tech/Open-mde/blob/main/supabase/schemas/public/tables/showings.sql> | Reuse status constraints and expected version, keep private notes scoped. Reschedule updates the existing row; test actual customer and assigned broker read-back and outsider/revoked actor denial. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/app-guidelines.md> | Use native account/management layout for persisted status. A conversation summary is not the canonical receipt. |

## Phase diagrams — implementation reference

### Customer request and broker read-back

**Diagram 1 — Target request and read-back sequence.** Owner: SAN-1762 / SAN-1727 / SAN-1728. Steps: 4–8. Source: [Phase 2 RPC and key contract](02-supabase-schema-and-storage.md). Verify: Real restricted search, explicit consent, exactly one committed receipt and authorized broker read-back.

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
  O-->>C: Requested receipt
  B->>O: Read assigned request
  O->>M: Verified broker context
  M->>D: Scoped read
  D-->>M: Assigned request
  M-->>O: Authorized request
  O-->>B: Assigned request
  B->>O: Authorized status action
  O->>M: Verified context and expected state
  M->>D: Authorized status update
  D-->>M: Actual updated status
  M-->>O: Persisted status
  O-->>B: Persisted status
  C->>O: Read my viewing status
  O->>M: Scoped read
  M-->>O: Persisted status
```

### Tool selection and search contract

This is the SAN-1742 target specialist topology. Direct simple calls may use the same typed tools without a specialist hop; the first transaction can be developed independently, while full SAN-1742 acceptance still requires registered specialist and verified bounded delegation.

**Diagram 2 — Target tool registration and shared deterministic service.** Owner: SAN-1742 / SAN-1762. Steps: 4–7. Source: [Discovery contract](../../../../app/src/lib/mde/discovery-contract.ts). Verify: Verify pinned adapter context and actual parsed results; no unsupported tools claimed.

```mermaid
flowchart TD
  A[Ask MDE supervisor] --> B[Rentals specialist]
  B --> C[searchRentals]
  B --> D[getRentalDetails]
  B --> E[prepareViewing and requestViewing]
  B --> F[getViewingReceipt]
  C --> G[Restricted search RPC]
  G --> H[Parse row and discovery page]
  D --> H
  H --> I[Grounded UI result]
  E --> J[Authorized atomic operation]
  F --> K[Scoped receipt read]
```

### Atomic viewing and safe retry

Use this to implement concurrency, conflict and lost-response tests. All writes are in one transaction.

**Diagram 3 — Target transactional idempotency and recovery.** Owner: SAN-1762 / SAN-1766. Steps: 6, 8. Source: [Idempotency declaration](../../../../supabase/schemas/public/tables/idempotency_keys.sql). Verify: Concurrent replay, hash conflict, rollback, unknown outcome, reauthorization on retry.

```mermaid
flowchart TD
  A[Confirmed intent] --> V{Current trusted actor and scope?}
  V -->|No| X[Deny without private payload]
  V -->|Yes| B[Normalize request hash]
  B --> C[Begin transaction and serialize key]
  C --> D{Existing key?}
  D -->|Same hash and completed| E[Close transaction and return scoped receipt]
  D -->|In flight| W[Wait or return safe retry state]
  D -->|Different hash| F[Rollback and reject conflict]
  D -->|New key| G[Resolve authorized assignment]
  G --> H[Insert lead and showing]
  H --> I[Complete receipt]
  I --> J{Commit succeeds?}
  J -->|Yes| K[Return requested status]
  J -->|Proven uncommitted| L[Rollback all writes]
  J -->|Unknown outcome| N[Reconcile using same key]
  K --> M{Response lost?}
  M -->|Yes| N[Reconcile using same key]
  N --> V
  M -->|No| O[Display persisted receipt]
```

## How to use these Mermaid diagrams

Use the [shared Mermaid instructions](README.md#how-to-use-these-mermaid-diagrams). Keep exactly three phase diagrams with evidence/type labels, and re-render changed blocks.

## Phase execution checklist

- [ ] Inspect actual adapter and contract, reuse typed row parsing and deterministic service.
- [ ] Implement local restricted search/details, then atomic consented viewing and scoped read-back.
- [ ] Run relevant tests, reauthorization, concurrent retries, and record real results.

- [ ] Update the existing task and PR with dated evidence, actual tests, missing proof and next action. No completion claim from this document alone.

## SAN-1782 status: viewing tools built, not yet exposed

`requestViewing` and `listMyViewings` exist in `agent-mastra/src/mastra/mde-tools.ts` with typed contracts in `rental-contract.ts` and the adapter calls in `examples/mde/rentals/db.ts` (`mde_private.request_viewing`, `list_my_viewings`, `resolve_profile_actor`; no migration). They are **not registered** for customers: `PRIVATE_VIEWING_TOOLS_ENABLED` stays `false`, and turning it on without a `ViewingAuthority` throws at import. The authority answers from trusted server state only (the verified run's customer and the recorded decision on one proposal digest), so it lands with SAN-1780. Status is always `requested`; a lost response is `OUTCOME_UNKNOWN`, read back with `listMyViewings` or retried with the same `requestKey`. Disposable proof: `bash supabase/probes/run_viewing_adapter_local.sh` (and the existing `run_viewing_local.sh` for the SQL).

Approval/resume requirements still pending with SAN-1780 (not implemented in SAN-1782):

- Resolve the customer only from the verified native run; never from tool input, model text or a client flag. `listMyViewings` needs only the read authority.
- The native approval card must show the exact normalized proposal (listing id, requested instant with its offset, note) and the server must record the customer's decision against that run, customer and `viewingProposalDigest`, which includes the request key. A card alone is not a database commit.
- On resume or retry, re-check the recorded decision for the exact digest on the same verified run. A changed listing, instant, note or key is a new proposal and requires new consent; the server-side authority must reject it otherwise.
- Keep a recorded approval replayable for same-customer/same-digest retries until it expires, so a lost response can be reconciled with `listMyViewings` or retried with the same `requestKey` without a second write. A changed payload under an already-used key must still conflict.
- Wire the authority and approval transport into `selectViewingTools` and verify the pinned Mastra tool approval suspend/resume contract before enabling `PRIVATE_VIEWING_TOOLS_ENABLED`. Do not expose the tools and do not add a second identity or consent store.
