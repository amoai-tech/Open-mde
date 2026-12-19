# MDE — Native Mastra agents, workflows and AI execution plan

> Status: proposed implementation architecture · original baseline 2026-12-01; version and delivery alignment 2026-12-04; code and Linear re-checked 2026-12-18 (see [verified audit](platform/data-and-agent-audit.md)) · prelaunch development.
> Owner: [SAN-1720 — Mastra 01 — Connect the existing native Mastra runtime to Ask MDE on Railway](https://linear.app/amo100/issue/SAN-1720). Linear records it Done (10 Dec); that is recorded completion, not an independent check of the deployed runtime.
> This is the shared technical design and capability map, not a second execution backlog. Existing Linear issues own implementation, acceptance evidence and sequencing.

## 1. Product goal and decisions

Build the new MDE application from a clean OpenBot-native foundation. One Ask MDE assistant helps people find housing, attend events, discover restaurants and local places, plan trips, compare investment opportunities and manage bookings. Business users manage their authorized records and ask for analytics.

Build new agent registration, tool contracts, integrations and workflows in the new repository. Selectively adapt proven domain logic, SQL contracts, validation and tests from legacy MDE; do not copy the old application, UI, transcript store or runtime. Do not require the existing Next.js/Vercel API. Keep old MDE operational until migration is authorized and proven.

| Decision | Recommended approach |
| --- | --- |
| Customer experience | One stable Ask MDE and ten native customer skills; native OpenBot UI and CopilotKit/AG-UI |
| AI execution | One private maintained Mastra server; one supervisor with an initial internal Rentals specialist; direct domain tools and deterministic workflows |
| Model routing | OpenBot model gateway and documented per-run routing; choose supported model/provider; no competing gateway |
| Authentication | Agreed target per merged PR #7 and current main AGENTS.md; SAN-1760/1719 runtime proof pending: native Google/Better Auth, trusted server session, verified issuer + subject mapped to one stable business profile UUID; no second customer login |
| Business data | Agreed target per merged PR #7 / SAN-1757; SAN-1760/1761 integration pending: fresh MDE business Supabase, SQL/RPC/RLS, pgvector where appropriate; one canonical query and transaction owner |
| Operations | Separate native OpenBot PostgreSQL; Intelligence owns threads/memory; only required private Mastra checkpoints |
| Reports | Native OpenBot Artifacts, not a custom document/dashboard/editor engine |
| Deployment | Railway isolated services, private networking, pinned builds, backups and verified recovery |

[PR #7](https://github.com/amoai-tech/Open-mde/pull/7) is merged. [Current main AGENTS.md](https://github.com/amoai-tech/Open-mde/blob/main/AGENTS.md) now establishes the target native Google/Better Auth and fresh business Supabase architecture; main incorporates that policy. Check current main before implementation and follow the existing Mastra skill's verified-actor requirement. The table and diagrams describe the agreed target, not a second active identity authority or proven deployment. SAN-1760/1719 must prove trusted identity mapping, membership and two-user isolation before private business data is activated; SAN-1761 owns the business schema. Preserve legacy MDE independently until authorized cutover, reconcile existing profile IDs and memberships through authorized selective import, and never link by email alone. SAN-1741 completed the selected Core 1.86.0 / CLI 1.40.2 package milestone; SAN-1803 (PR #57) subsequently pinned Core 1.87.0 / CLI 1.41.0; the current manifest pins Core 1.89.0 / CLI 1.43.0 / PG 1.40.1; SAN-1720 owns actual installed/deployed runtime, native fixture and provider regression proof; SAN-1780/1719 own trusted actor and login, and SAN-1742 owns specialist integration. Do not merge the superseded combined-database PR #3 architecture.

**Development rule:** no commercial eligibility, ownership-paperwork, moderation, freshness, approval, publication or booking gates during development. Retain lawful media, truthful provenance, authenticated actor/record ownership, membership, RLS, explicit consent for consequential actions, audit, constraints and idempotent atomic transactions. Public-launch certification is separate and requires explicit owner authorization.

## 2. Verified baseline and version strategy

| Item | Source finding | Decision |
| --- | --- | --- |
| MDE main | Main pins OpenBot **v1.2.22** (`examples/mde/Dockerfile`, `backend-images.env`); the tenant declares Ask MDE with `${MDE_ASK_MDE_AGENT_TYPE:-built-in}`, so the managed Mastra path is opt-in per environment | Complete native integration, do not claim connected business tools; confirm each environment's agent type |
| Target | The upstream candidate recorded in the [upgrade plan](platform/openbot-upgrade-plan.md) (current source pins in [tenant Dockerfile](../../examples/mde/Dockerfile), [package.json](../../package.json) and [backend-images.env](../../backend-images.env)), as one step through the existing updater under SAN-1825; deployment and authenticated target proof stay separate | Verify exact hosted revision; see the [upgrade plan](platform/openbot-upgrade-plan.md) |
| Harness | Upstream agent-mastra is native Mastra HTTP; default port 4213, health and capability discovery; no AG-UI route | Reuse maintained harness |
| Resolved packages | Previously inspected v1.2.2/v1.2.7 harness lockfiles: Core 1.82.0, CLI 1.38.0, OpenAI SDK 4.0.109, Anthropic SDK 4.0.97 | Historical comparison and rollback only |
| Run guidance | Framework guide describes @ag-ui/mastra 2.1.0+ receiver support; actual bridge version/runtime must be verified | Use native managed bridge, not second runtime |
| Selected runtime | Main manifest and lockfile: Core 1.89.0 / CLI 1.43.0 / PG 1.40.1 / `@ag-ui/mastra` 2.1.0; SAN-1741 package milestone Done. Latest on npm: Core 1.91.0 / PG 1.41.1 / CLI 1.44.1 (open PR #114; its one failing test is the stale model lock, which records Core 1.89.0) / `@ag-ui/mastra` 2.1.1 (arrives with OpenBot v1.2.25) | Verify actual hosted managed runtime; SAN-1742 (Todo) follows SAN-1780 (In Progress) and SAN-1719. Nothing in Core 1.91.0 is needed by MDE, so do not bump for its own sake. Source pin is not runtime evidence |
| Legacy main | mdeai package declares Core 1.84.0, CLI 1.40.0, @ag-ui/mastra 2.0.2 | Reference only, no in-place upgrade |

**Corrections from the 18 December re-check** (evidence in the [verified audit](platform/data-and-agent-audit.md)):

- **Registered today:** two read-only tools, `searchRentals` and `getRentalDetails` (`agent-mastra/src/mastra/mde-tools.ts`). Skills grant only `@research/search` and `@research/fetch`; `viewing` and `bookings` grant nothing. `mde_private.request_viewing` exists in SQL, but no tool calls it. See [registry](../../agent-mastra/src/mastra/mde-tools.ts), [skills](../../examples/mde/skills.yaml) and [RPC](../../supabase/schemas/mde_private/functions/request_viewing.sql); hosted parity pending. Every tool name in the table in section 4 other than these two is a proposal.
- **Retries belong to OpenBot** (v1.2.24: the Mastra Bot asks its model once). OpenBot re-runs a failed turn and marks a call cut off before its result as "check before doing again". Every write tool therefore needs an idempotency key, a request hash and a receipt read-back, as the checked-in `request_viewing` SQL implements. At READ COMMITTED the conflicting reservation waits and the subsequent SELECT sees the committed receipt. The existing disposable probe (`bash supabase/probes/run_viewing_local.sh`) passed on source 8a4ddb417: concurrent receipts matched, exactly one lead/showing/receipt persisted, changed payload was rejected and forced failure rolled back before a successful retry. Hosted parity remains pending.
- **Parallel calls:** since v1.2.23 at most ten tool calls of one run execute at once. The business pool is four connections per replica; excess calls wait up to the adapter’s five-second reservation timeout and may return UNAVAILABLE; measure wait, rejection and recovery before resizing.
- **Replicas:** dev runs two `mde-mastra` replicas in two regions. Workflow storage (off by default) must be one shared store, and the west replica pays a cross-country round trip to the us-east business pooler. Confirm the placement is intended.

Upstream v1.2.3–1.2.7 adds progress reminders after five silent tool steps, compatible streamed tool-call index repair, Gemini thought-signature handling on supported compatible routes, native Artifacts and platform recovery fixes. Reuse those exact implementations and regression tests. The harness loads OpenAI and Anthropic SDKs, not a native Gemini SDK. Test Gemini only when configured through a supported compatible route; retain embeddings as an independent choice. A ChatGPT-connected account is not a public commercial API entitlement; validate supported per-person connection, provider policy and isolation before offering it.

**Runtime verification:** Current main pins Core 1.89.0 and CLI 1.43.0; SAN-1741 package work is Done. Core 1.82.0 / CLI 1.38.0 are historical comparison references only; do not repeat the version experiment. Use the [official Core 1.89.0 tag](https://github.com/mastra-ai/mastra/tree/%40mastra/core%401.89.0) as the source/docs/test reference; a matching read-only local snapshot is optional. SAN-1720 verifies the actual managed image, native bridge and fixture stream on the selected package family; SAN-1780/1719 prove the actor, and SAN-1742 integrates the specialist. Resolve companion packages independently. Install frozen root and harness dependencies; run `bun test agent-mastra/src/mastra/index.test.ts` **from repository root**, because child probes resolve paths from that directory and root preloads need root dependencies. No fallback deployment without an explicit decision. Optional local Studio must preserve the managed API boundary; do not expose the managed token or introduce a second backend.

References: [upstream harness](https://github.com/CopilotKit/OpenBot/tree/v1.2.7/agent-mastra), [lockfile](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/agent-mastra/bun.lock), [release comparison](https://github.com/CopilotKit/OpenBot/compare/v1.2.2...v1.2.7), [framework integration](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/agent-frameworks.md#mastra), [Mastra 1.89.0 release](https://github.com/mastra-ai/mastra/releases/tag/%40mastra/core%401.89.0).

## 3. Target architecture and ownership

```mermaid
flowchart TD
 U["Customer or authorized business user"] --> O["OpenBot workspace and Ask MDE"]
 O --> A["Verified native session and current scope"]
 A --> B["Native OpenBot AG-UI Mastra bridge"]
 B --> M["Private Mastra HTTP server"]
 M --> C["One supervisor and typed domain tools"]
 C --> R["Read services and scoped metrics"]
 C --> W["Deterministic workflows and consent"]
 R --> S["Canonical Supabase SQL and RPCs"]
 W --> S
 S --> T["Actual records or persisted receipts"]
 T --> M
 M --> B
 B --> N["Native cards, forms, maps and optional Artifacts"]
 O --> P["OpenBot PostgreSQL metadata"]
 O --> I["Intelligence threads and memory"]
 W --> Q["Private checkpoints only as needed"]
 N --> V["Versioned artifact store if configured"]
```

Native OpenBot governs its own app tools, connections, renderers, report tools and conversation lifecycle. Mastra executes MDE-specific tools and workflows on trusted context; native grants alone are not business authorization. Validate both boundaries, including the managed-server token and separate verified user/organization/run assertion. Never trust model arguments or arbitrary forwarded client properties for identity. Recheck current membership and record permission at each sensitive operation and resume.

Only a narrow supported server adapter is acceptable if the published OpenBot server lacks a necessary hook. The released backend binary is not editable source in this checkout. Do not invent a route or patch a generated API spec to imply a runtime capability.

## 4. Agents and ten skills

Start with the stable Ask MDE supervisor and one internal Rentals specialist in SAN-1742. Use native `Agent.agents` where compatible, direct tools for simple requests, bounded delegation for complex work, and explicit child actor/grant verification. Add further specialists only when their domain tools and measured benefit justify them; no additional customer-facing bots.

| Existing skill | Capability and suggested tools (proposed names) | Real-world prompt | Output |
| --- | --- | --- | --- |
| rentals | searchRentals, getRentalDetails | Furnished 2-bedroom in Laureles under COP 3M | Grounded cards, map, filters |
| compare | compareRentals, estimateHousingCost | Compare the first three apartments, include utilities if known | Comparison table or private sheet |
| viewing | prepareViewing, submitViewing | Request a viewing for the second listing Tuesday | Explicit confirmation and one persisted receipt |
| events | searchEvents, getEventDetails, prepareCheckout | Find live music this weekend and buy two tickets | Actual events and secure checkout |
| restaurants | searchRestaurants, getVenueDetails | Find a rooftop restaurant for six | Real details and supported request |
| explore | searchPlaces, getPlaceDetails, computeRoute | Find walkable cafés near my hotel | Grounded map, source links and route |
| trip | buildItinerary, saveTrip | Plan a three-day Medellín visit under my budget | Editable saved trip; optional native guide |
| investment | searchProjects, compareProjects | Compare two projects and calculate scenarios | Sourced assumptions, no guaranteed returns |
| venues | searchVenuePackages, requestVenue | Find a venue for a 30-person dinner | Scoped packages and persisted request |
| bookings | listMyBookings, getBookingStatus, requestCancellation | Show my pending viewings and event tickets | Actual user-owned status, safe action |

Names are conceptual API contracts, not existing exported functions. Discover current native schemas before implementing. Business management uses role-scoped CRM/admin/organizer/partner tools only when authorized; a customer skill never grants privileged CRUD. Keep one assistant; no generic LLM SQL, booking or admin tool.

### Core agent contract

- Inputs: validated intent/filter DTOs, selected canonical IDs, locale, user consent where required; no model-supplied role/actor claims.
- Server RequestContext: verified subject mapping, permitted business scope, run/thread ownership, correlation key, scoped credentials obtained server-side. Runtime secrets never enter model-visible prompts or returned tool payloads.
- Outputs: typed records, source provenance, known/unknown facts, currency/units, stable IDs and authoritative timestamps. For discovery distinguish internal inventory vs external research; external sources do not establish internal availability.
- Failures: typed empty, unavailable, validation, unauthorized, timeout and conflict outcomes. No fallback on explicit denial. Do not say booked, paid or published until canonical committed receipt is read back.
- User interaction: native form/action and direct manual UI share the same service and transaction; user choice remains authoritative, no repeated confirmation after a committed action.

## 5. Core workflows (build in vertical slices)

Use a typed tool for a simple authorized read or atomic RPC. Use a Mastra workflow only for a meaningful ordered multi-step operation, suspension or recovery; it orchestrates business services rather than replacing them. Verify installed createStep/createWorkflow and cancellation APIs. All proposed workflow names require exact implementation design in the owning issue.

| Workflow | Steps and persisted outcome | Owner |
| --- | --- | --- |
| Rental discovery | Normalize constraints → bounded SQL/hybrid search → structured fallback on retrieval failure → validate results/pins → compare selected IDs | SAN-1762 / SAN-1727 |
| Viewing request | Validate selected listing → read real schedule/request options → explicit user consent → reauthorize → atomic lead + showing with idempotency → read receipt → renter/broker status | SAN-1762 / SAN-1721 |
| Event management | Authorized organizer draft → validated fields and real venue/location → canonical create/update/publish → read-back; no development commercial approval prerequisite | SAN-1729 |
| Event checkout | Read ticket inventory/price → server prepares checkout → user pays via Stripe TEST → verified webhook → atomic ticket fulfillment → QR/wallet and status | SAN-1731 |
| Restaurant/venue request | Real place/package → clarify party/date/time → user confirms → authorized persisted request → actual status, not invented reservation | SAN-1730 / SAN-1732 |
| Trip planning | Collect budget/dates → grounded places → route feasibility → user review → save canonical trip/stops → optional artifact snapshot | SAN-1745 |
| Investment comparison | Source prices/costs → label user-entered assumptions → deterministic calculation → comparison → authorized buyer inquiry | SAN-1739 |
| Business reports | Resolve current role → scoped canonical metric query → validate dataset and period → native artifact → explicitly reauthorized refresh creates new version | SAN-1762 / SAN-1774 |
| Business routines | Native user opt-in schedule → reauthorize creator → same read service → native report/text → one authorized delivery | SAN-1736 |

Stripe checkout, webhook verification, fulfillment, refunds and check-in remain deterministic services; a language model or generic workflow retry cannot authorize a payment or issue a ticket. Money, capacity and time zones are typed server values, not generated estimates. Cancellation before commit stops pending work; cancellation after commit does not undo a completed side effect. Read the receipt and use a separate authorized cancellation/refund flow.

```mermaid
sequenceDiagram
 participant U as Customer
 participant O as OpenBot
 participant M as Mastra
 participant S as Canonical service
 participant D as Supabase
 U->>O: Request viewing of selected listing
 O->>M: Trusted actor and selected ID
 M->>S: Validate allowed listing and proposal
 S->>D: Read canonical data
 D-->>S: Facts and current status
 S-->>M: Typed proposal
 M-->>O: Native confirmation form
 U->>O: Confirm exact request
 O->>M: Confirmed action and idempotency key
 M->>S: Reauthorize and submit
 S->>D: Atomic lead and showing RPC
 D-->>S: Persisted receipt or explicit failure
 S-->>M: Verified outcome
 M-->>O: Actual status, no duplicate
```

For multi-step durable jobs, store only necessary checkpoint IDs and state, not duplicate user transcripts. On resume revalidate actor, selected resources, operation state and consent validity; reuse idempotency key and reconcile committed receipts before any retry. Keep old MDE storage untouched.

## 6. Core platform capabilities and advanced opportunities

Core = required for safe real development journeys. Advanced = selective follow-up, not a blocker for core. Availability and API shape must be verified against the accepted package family.

| Capability | Tier | MDE example / implementation decision |
| --- | --- | --- |
| Agents, typed tools and schemas | Core | Search actual records; bounded result envelopes and server validation |
| Workflows, structured branching | Core | Viewing consent and atomic receipt; reuse canonical RPC |
| Trusted RequestContext | Core | Different brokers cannot access each other's leads |
| Streaming and native progress | Core | Multi-step neighborhood research; use upstream progress reminder |
| Tool-call/provider normalization | Core | Preserve streamed arguments and call IDs; reuse upstream repairs |
| Hybrid retrieval | Core | Structured exact price/bedroom filters with pgvector ranking where useful; deterministic fallback |
| Human confirmation | Core | Confirm viewing, booking, publication or purchase explicitly; not business certification |
| Native history and memory | Core | Restore conversation on refresh; no duplicate transcript engine |
| Security and processors | Core | Typed validation, untrusted source text as data, bounded tools and output redaction |
| Evaluations and traces | Core | Catch fabricated pins, wrong prices, cross-user leaks and duplicate receipts |
| Workflow checkpoints | Core where required | Safely resume interrupted multi-step workflow; no in-memory production claim |
| Resumable/durable agents | Advanced candidate | Long trip/investment research resumes after process failure; beta, storage and bridge proof required |
| Parallel independent reads | Advanced | Retrieve multiple neighborhoods/venue comparisons concurrently with limits; serialize dependent writes |
| Native Artifacts | Advanced shared feature | Apartment comparison PDF, broker dashboard, trip guide, spreadsheet and sandboxed calculator |
| Native routines | Advanced | Weekly scoped broker report, opt-in property watch, organizer goal/check-in |
| Internal specialist agents | Core first Rentals; later domains as needed | Bounded delegation and direct tools; no duplicate customer bots |
| Durable eval experiments | Advanced | Resume a large model comparison; compatible eval/experiment storage required |
| Custom metrics and Studio | Core diagnostics / advanced dashboards | Restricted developer trace and experiment view, native metrics API if compatible |
| Built-in MCP server | Advanced dev/admin only | Expose selected synthetic QA tools to authorized developer clients; no generic private data access |
| MCP background tasks | Experimental | Evaluate long-running research with verified client support and cancellation |
| Knowledge retrieval | Advanced | Sourced neighborhood FAQ and venue policies; separate scope, no source-of-truth replacement |
| Native image generation | Optional | Labeled illustrative event artwork; never pass generated images as real property/venue evidence |

Reuse native features first. Avoid a second AI gateway, scheduler, memory store, renderer, browser/computer subsystem, agent-builder UI, analytics engine or unrelated search service. Mastra Studio is a private developer tool, not a business dashboard; no public access, raw secrets or unnecessary customer transcripts.

## 7. Selective adaptation from legacy MDE

The old repository is a reference, not a dependency. The following source paths were inspected on legacy main; recheck exact revision and actual callers before porting. No blanket directory copy.

| Legacy source | Adapt | Replace or leave behind |
| --- | --- | --- |
| [src/mastra/index.ts](https://github.com/amoai-tech/mdeai/blob/main/src/mastra/index.ts) | Agent/tool/workflow registration inventory and tests | Old app-specific runtime registration |
| [src/mastra/agents/concierge.ts](https://github.com/amoai-tech/mdeai/blob/main/src/mastra/agents/concierge.ts) | Proven intent rules, validation, recommendation behavior and tool contracts | Next.js state assumptions, duplicate routing, old renderer hooks |
| [src/mastra/tools](https://github.com/amoai-tech/mdeai/tree/main/src/mastra/tools) | Search, comparison, venue, route and event domain functions after reviewing dependencies | Direct privileged access and UI-specific transport assumptions |
| [src/mastra/lib/storage.ts](https://github.com/amoai-tech/mdeai/blob/main/src/mastra/lib/storage.ts) | TLS, bounded pool and lifecycle lessons | Legacy schema initialization, in-memory production fallback, duplicated transcript storage |
| [viewing route](https://github.com/amoai-tech/mdeai/blob/main/src/app/api/leads/schedule-viewing/route.ts) | Validation, idempotency and RPC contract; inspect chat-lead-capture and p1_schedule_tour_atomic | Next.js handler and old deployed endpoint dependency |
| [Supabase](https://github.com/amoai-tech/mdeai/tree/main/supabase) | Selectively adapted SQL, RLS/RPC semantics and atomic workflows | Full migration replay, old credentials and live mutations |
| [legacy tests](https://github.com/amoai-tech/mdeai/tree/main/e2e) | Scenario fixtures, regression expectations and failure cases | Old UI selectors and obsolete infrastructure assumptions |

Port in this order: extract pure domain contract → implement against new canonical schema and actor → test old/new expected behavior using synthetic fixtures → connect native transport → real authenticated read/write proof. Retain source and license attribution where required. New code should not import from a legacy filesystem checkout or call the old API.

### Proposed code organization

Use maintained agent-mastra/src/mastra/index.ts and existing examples/mde tenant configuration as entry points. The following layout is a proposal; **the `mde/` folder does not exist yet.** The real files today are flat in `agent-mastra/src/mastra/`: `mde-tools.ts`, `rental-contract.ts`, `private-workflow-storage.ts`, `progress-reminder.ts`, `prompt-cache.ts`, `reasoning-carry.ts`, `tool-call-index.ts`, `gemini-signatures.ts`, and the database adapter is `examples/mde/rentals/db.ts` (SAN-1827 moves it to `agent-mastra/src/mastra/mde/rentals/db.ts`). Inspect actual paths and reuse existing modules before creating directories. Keep MDE-specific code cohesive and separate from upstream helpers, and include it in the supported build context.

```text
agent-mastra/src/mastra/
  index.ts                     # native entry; preserve upstream transport
  progress-reminder.ts         # upstream, unchanged where possible
  tool-call-index.ts           # upstream
  gemini-signatures.ts         # upstream
  mde/                        # proposed tenant-specific execution modules
    agents/concierge.ts
    context/verified-actor.ts
    contracts/                # typed inputs, results, receipts and errors
    tools/                    # domain tool registrations
    workflows/                # only required ordered workflows
    services/                 # shared canonical reads and writes
    metrics/                  # thin typed metric contract
    tests/                    # focused real contract and negative tests
examples/mde/                 # native tenant, skills, bot configuration
supabase/
  schemas/                    # desired business schema; edit declarations first
  migrations/                # active, immutable applied ledger and reviewed forward migrations
  probes/                     # isolated database tests and drift checks
docs/mde/mastra-plan.md       # this shared architecture guide
```

The owning implementation issue must choose exact file locations and keep one service owner for both manual API and Mastra tools. Do not duplicate the existing tenant or add a separate codebase just to follow this proposed tree.

**Business schema authoring:** follow [AGENTS.md](../../AGENTS.md) and the [Supabase workflow](../../supabase/README.md). For the fresh MDE business database, edit `supabase/schemas/` first. Use pinned Supabase CLI 3.2.0 with pg-delta. From the repository root, generate a pending migration with `bash supabase/probes/run_supabase_rebuild_local.sh --generate add_rental_feature` (replace the example migration name). This runner stages the active migration ledger and local platform overlay in a disposable workdir; its underlying CLI operation is `supabase db schema declarative sync -f <name> --no-apply --strict-coverage`. The raw command is background only: do not run it directly from the repository root or against a hosted database. Preserve the documented custom-role and ownership-order exceptions, run existing PostgreSQL probes and the local rebuild/drift check, and review new CLI-generated forward migrations in their own PR before hosted application. Merged PR #23 moved the initial generated pair into the active ledger; follow the [activation runbook](../../supabase/activation.md) and current Supabase README. Verify the actual hosted ledger, never replay applied versions, and keep the four historical drafts frozen. Never hand-edit applied migrations, author schema in Studio or use a hosted diff/QA bootstrap. Native OpenBot migrations and the legacy database remain separate.

## 8. Storage, security, reliability and observability

| Data | Owner |
| --- | --- |
| Sessions, users, native config and artifact metadata | OpenBot operational PostgreSQL |
| Conversation threads and supported memory | CopilotKit Intelligence |
| Business profiles, inventory, leads, tickets, trips and metrics | Fresh MDE business Supabase (agreed target; SAN-1757/1760/1761 integration proof pending) |
| Durable Mastra workflow/experiment state when necessary | Restricted private operational schema/database, independently versioned |
| Artifact content and versions | Dedicated versioned store, separate origin/TLS (SAN-1774) |
| Legacy records | Existing mdeai, unchanged until authorized migration |

No customer data in public research queries, logs, screenshots or developer docs. Service token authenticates service, not customer. Server validates user identity and current authorization for tools and resumed runs. Direct foreign IDs, role escalation, wrong thread, expired/replayed assertions and stale business membership fail closed. Native shared bot/organization/computer does not establish user isolation.

Keep one native trace/run correlation where supported. Use sanitized Mastra traces and compatible metrics, Railway logs and native OpenBot diagnostics. Track search latency, structured fallback rate, tool failures, provider 429s, token cost, safe retries, resumed runs and incorrect result count. No fabricated benchmarks; compare exact fixture and runtime. Metric dimensions are bounded and omit PII/secrets. Business counts are calculated from authorized canonical rows, not telemetry.

Treat cancellation, timeout and recovery as distinct: cancel stops pending work; timeout may have committed; reconcile receipt; transient read retry bounded/backoff; unauthorized and terminal missing resource do not retry. For long jobs, use native progress and reconnect before adding beta durability. A run completion signal is not proof of a payment/booking.

## 9. Implementation sequence and existing Linear owners

No new tasks are needed for this plan. Existing task status/dependency edges remain the source for execution; the diagram shows technical join points rather than proposed new blocking edges. Independent fixture, metric schema and storage research may proceed early.

| Phase | Existing owner | Deliverable and proof |
| --- | --- | --- |
| 1 | [SAN-1716](https://linear.app/amo100/issue/SAN-1716), [SAN-1758](https://linear.app/amo100/issue/SAN-1758), [SAN-1764](https://linear.app/amo100/issue/SAN-1764) | Reconciled v1.2.7, native DB backup/restore, isolated Railway runtime |
| 2 — Done (package milestone) | [SAN-1741](https://linear.app/amo100/issue/SAN-1741) | Reuse completed Core 1.86.0 / CLI 1.40.2 package evidence from SAN-1741; use the current SAN-1803 pins for runtime work. No repeated comparison. Actual runtime verification belongs to SAN-1720. |
| Parallel | [SAN-1740](https://linear.app/amo100/issue/SAN-1740) | Native history owner; optional private checkpoints only when required, not a deployment prerequisite |
| Parallel | [SAN-1760](https://linear.app/amo100/issue/SAN-1760), [SAN-1719](https://linear.app/amo100/issue/SAN-1719), [SAN-1761](https://linear.app/amo100/issue/SAN-1761), [SAN-1780](https://linear.app/amo100/issue/SAN-1780) | One verified actor, role isolation and clean canonical business schema before private business access |
| 3 | [SAN-1720](https://linear.app/amo100/issue/SAN-1720) | Verify actual private managed image, native transport, authenticated fixture tools and stream using the pinned packages; exact revision and failure evidence |
| 4 | [SAN-1742](https://linear.app/amo100/issue/SAN-1742) | Supervisor, Rentals specialist and typed native UI after SAN-1720, SAN-1780 and SAN-1719; independent fixtures can start early |
| 5 | [SAN-1762](https://linear.app/amo100/issue/SAN-1762), [SAN-1721](https://linear.app/amo100/issue/SAN-1721) | Actual Rentals tools and one atomic viewing, real browser/API/DB journey |
| 6 | [SAN-1727](https://linear.app/amo100/issue/SAN-1727), [SAN-1728](https://linear.app/amo100/issue/SAN-1728), SAN-1729/1730/1731/1732/1745/1739 | Extend business domains using same verified contracts |
| Throughout | [SAN-1766](https://linear.app/amo100/issue/SAN-1766), [SAN-1767](https://linear.app/amo100/issue/SAN-1767) | Shared QA/evals and observability throughout development, not after every feature |
| Later | [SAN-1774](https://linear.app/amo100/issue/SAN-1774), [SAN-1772](https://linear.app/amo100/issue/SAN-1772), SAN-1723/1743 | Native artifacts, optional personalized dashboards and reports; independent storage preparation |
| Later | [SAN-1735](https://linear.app/amo100/issue/SAN-1735), [SAN-1737](https://linear.app/amo100/issue/SAN-1737), [SAN-1736](https://linear.app/amo100/issue/SAN-1736) | Selective specialist collaboration, scoped connections and scheduled reports |

```mermaid
flowchart TD
 A["1. Accepted OpenBot release"] --> B["2. Core 1.86.0 milestone - SAN-1741 Done"]
 B --> C["3. Private native deployment: SAN-1720"]
 C --> E["4. Supervisor and Rentals specialist: SAN-1742"]
 D["Parallel: trusted identity and business schema"] --> E
 E --> F["5. Real Rentals and atomic viewing: SAN-1762"]
 F --> G["6. Events, restaurants, trips and investment"]
 F --> H["Later: native artifacts and metrics reports"]
 B -.-> I["QA and monitoring throughout"]
 F --> I
 G --> I
 H --> I
 A -.-> J["Optional: required private recovery checkpoints"]
 I --> K["Selective advanced features"]
```

## 10. Acceptance and real-world test matrix

All criteria are expected outcomes, **pending implementation proof**. Test exact accepted build, actual actors, sanitized logs, real API/DB receipts and independent high-risk verification. Do not declare completion from diagrams, generated mocks or build-only CI.

| Requirement | Named test / realistic prompt | Required proof |
| --- | --- | --- |
| RUN-01 | native-harness-baseline | SAN-1720: exact pinned build, health, authenticated capabilities and real model stream; unauthenticated call denied |
| RUN-02 | candidate-version-parity | SAN-1741 package milestone Done; retain historical comparison evidence. SAN-1720 verifies selected deployed image and regression behavior or records blocker; no repeated upgrade experiment. |
| AUTH-01 | two-actor-scope | Two unrelated users and two businesses, forged/expired context, foreign thread/tool, revocation and resumed denial |
| TOOL-01 | laureles-grounded-search | “Furnished 2-bedroom under COP 3M”; actual IDs, prices, pins, known/unknown amenities; fewer results honestly |
| TOOL-02 | semantic-fallback | Embedding provider failure uses structured query, preserves filters; explicit auth denial never falls back |
| TOOL-03 | mixed-domain-refinement | “Only balcony, compare the first three; now find events nearby”; preserves current selection and scopes |
| WF-01 | viewing-once | Confirm real selected listing; one lead/showing, correct broker, lost response/retry returns same receipt |
| WF-02 | cancel-and-resume | Interrupted or canceled run; no stale consent, duplicate writes or false completion; committed receipt preserved |
| WF-03 | stripe-test-ticket | Valid TEST payment/webhook replay results in one ticket, real QR/status, foreign denial |
| UI-01 | native-stream-progress | Long tools, split/missing tool-call index, actual OpenAI continuation and applicable Gemini case; Stop/Retry/reconnect; no duplicate messages |
| STORE-01 | restart-history | Native history after refresh/restart; required private checkpoint restore; legacy and native data untouched |
| EVAL-01 | real-mde-regression-dataset | Grounding/authorization/idempotency checks on representative prompts, baseline vs candidate, reproducible failures |
| OBS-01 | sanitized-trace-and-metrics | Correlate failed tool and real receipt, measure latency/cost/backoff, no private payloads |
| ART-01 | grounded-rental-report | If enabled, native artifact from actual authorized data, versioned refresh, export default-filter disclosure and foreign/version denial |
| QA-01 | manual-ai-parity | Desktop/390px actual user journeys, identical canonical records and actions, empty/error/failure recovery |

Use existing [testing skill](../../.claude/skills/testing/SKILL.md), [task-verifier skill](../../.claude/skills/task-verifier/SKILL.md), [1Password skill](../../.claude/skills/1password/SKILL.md) and actual normal QA login; never expose secrets or bypass sign-in. Run upstream focused regression tests, frozen install, lint/types, Docker build and authenticated smoke. Example commands from reconciled repository root (not executed by writing this plan):

```sh
bun install --frozen-lockfile &&
(
  cd agent-mastra &&
  bun install --frozen-lockfile
) && bun test agent-mastra/src/mastra/index.test.ts && docker build -f agent-mastra/Dockerfile -t "mde-mastra:$(git rev-parse --short=12 HEAD)" .
```

Record local image ID separately from deployed registry digest. Then use owning task's actual test commands and real journey, record exact revision/expected vs actual, failed/skipped checks and rollback. Do not run destructive migrations against hosted/legacy DB or use live payment accounts in QA.

## 11. References and delivery notes

| Reference | Use |
| --- | --- |
| [OpenBot upstream upgrade guide](../upstream-upgrades.md) | Reconcile source/image and preserve native compatibility |
| [API and migration rules](../api-and-migrations.md) | Versioned API/client compatibility, forward-only migrations and backup |
| [MDE business database workflow](../../supabase/README.md) | Mandatory declarative schema, pinned CLI, isolated generation, review, tests and drift checks |
| [Tenant configuration](../../examples/mde/README.md) | One stable assistant and ten skills |
| [Native Mastra skill](../../.claude/skills/mastra/SKILL.md) | Verify installed contracts and integration evidence |
| [Mastra workflows](https://mastra.ai/docs/workflows/overview) | Typed steps, suspend/resume and explicit control flow |
| [Mastra RequestContext](https://mastra.ai/docs/server/request-context) | Per-request data, not authentication or transcript storage |
| [Durable agents](https://mastra.ai/docs/harness/durable-agents) | Beta durable execution; persistence/recovery setup required |
| [Mastra blog](https://mastra.ai/blog) | Evaluate custom metrics, experiments, MCP and other announcements; verify pinned API/version |
| [OpenBot native dashboard renderer](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/app/src/components/artifacts/kinds/dashboard.tsx) | Snapshot presentation; local filters and explicit authorized refresh |
| [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) | Canonical per-actor access and negative tests |
| [Stripe webhooks](https://docs.stripe.com/webhooks) | Signed payment events and deterministic fulfillment |

This plan replaces legacy planning assumptions for the **new** architecture, not the existing mdeai application or Linear task acceptance criteria. Historical May roadmap described Next.js, Vercel, older CopilotKit and earlier MVP sequencing; use its domain scenarios as reference, not its technology/version or completion claims.

**Known blockers and next action:** Main pins OpenBot v1.2.22; SAN-1741 completed package compatibility for Core 1.86.0 / CLI 1.40.2. SAN-1803 (PR #57) previously pinned Core 1.87.0 / CLI 1.41.0; the current manifest pins Core 1.89.0 / CLI 1.43.0 / PG 1.40.1. Remaining evidence is the actual isolated hosted revision and native transport/provider regression (SAN-1720), verified actor bridge (SAN-1780/1719), specialist integration (SAN-1742) and real business-tool journey (SAN-1762). Run the planned v1.2.22→v1.2.25 upgrade through SAN-1825 (pin, CI and deployment evidence per the [upgrade plan](platform/openbot-upgrade-plan.md)), then verify the native runtime, prepare independent fixture/contracts in parallel, and implement one end-to-end Rentals slice. Native artifact infrastructure is optional; no invented availability, launch approval or completed transactions. Keep existing MDE, Fintech and hosted data intact.
