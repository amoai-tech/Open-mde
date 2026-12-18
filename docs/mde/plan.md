# MDE AI — Practical Engineering Implementation Plan

> Prelaunch development · December 1, 2026 · Companion to [PRD](prd.md), [Product Experience](user-experience.md) and [OpenBot Feature Catalog](openbot-features.md).
> Review 18 Dec 2026: see the [delivery plan review](platform/delivery-plan-review.md) for a shorter critical path and process changes. Version facts in this file were corrected; the live values are in the Dockerfile and manifest.
> Status: proposed implementation integration plan, not a deployment or completion report. Linear owns exact task dependencies, status and implementation acceptance.

## 1. Goal and implementation strategy

Deliver one working MDE application for customers and businesses using the native OpenBot platform. Start with a real rental discovery → viewing request → broker response journey, then reuse the verified foundations for Events, restaurants, venues, Explore, trips and reports.

The product documents describe requirements, screen behavior and native feature choices. This document maps those requirements to engineering boundaries, implementation slices, existing owners, source locations and proof. It does not replace the four engineering guides in [PR #5](https://github.com/amoai-tech/Open-mde/pull/5), the merged [Mastra plan](mastra-plan.md), the [SAN-1757 migration roadmap](https://linear.app/amo100/issue/SAN-1757) or the individual Linear task plans. The engineering guides remain in PR #5; the Mastra plan is now canonical under docs/mde/. Verify accepted paths before relying on pending guides.

**Delivery rule:** verify → reuse → configure → minimally adapt → implement only missing domain behavior → test actual records → commit and hand off. Prepare independent work early. Do not invent business prerequisites that stop development.

| Product requirement | Engineering approach | Avoid |
| --- | --- | --- |
| One Ask MDE | Native tenant, chat, ten skills, managed Mastra | A chatbot per page or another AG-UI runtime |
| Shared manual and AI actions | One authorized domain service and typed action contract | Duplicate lead, search, payment or booking writers |
| Discovery pages | Native shell/templates, shared filters, selected IDs and grounded map adapter | Copying legacy Next.js pages or Playground renderer |
| Business dashboards | Native deterministic pages with scoped queries and real actions | AI-generated snapshots as operational source of truth |
| Reports and mini-apps | Native Artifacts when configured and verified | Custom editor, versioning, sharing or analytics store |
| Identity and business data | Native Google/Better Auth, one verified mapping, fresh canonical business Supabase | Parallel identity authority, duplicate accounts, generic privileged proxy |
| Workflow recovery | Native progress, durable receipts and only necessary private checkpoints | Second memory/transcript/scheduler engine |

Keep commercial approval, verification, title/broker paperwork, photo-rights approval, moderation, freshness, publication and launch-ready gates out of development. Use truthful provenance and lawful media. Real canonical records, actor authorization, correct assignment, current membership, RLS, explicit action consent, atomicity, idempotency, audit and payment integrity are not commercial gates. External-only results link to the original source; only a real canonical MDE listing with an actual authorized broker assignment may create an internal lead/showing. Imported canonical candidates remain usable without deferred commercial gates. Public-launch certification and cutover require explicit owner authorization.

## 2. Verified baseline and decisions before implementation

| Item | Verified source finding / decision | Owner and next proof |
| --- | --- | --- |
| OpenBot source | The version and image digest are in `examples/mde/Dockerfile` (the earlier direct upgrade is merged [PR #18](https://github.com/amoai-tech/Open-mde/pull/18)); deployed version not independently verified | SAN-1825 runs the next upgrade step ([upgrade plan](platform/openbot-upgrade-plan.md)); hosted runtime and authenticated acceptance remain open |
| Identity | [PR #7](https://github.com/amoai-tech/Open-mde/pull/7) merged; current main AGENTS.md specifies native identity and fresh business Supabase | SAN-1760/1719; actual mapping and isolation pending; synchronize stale branches |
| Native tenant | Existing examples/mde config and ten skills; SAN-1717 Done in Linear | Verify seed/reseed and real user context on upgraded target |
| Mastra | Main pins Core 1.89.0 / CLI 1.43.0 (current manifest); SAN-1741 package work Done; upstream Core 1.82.0 is historical comparison | SAN-1720 verifies actual private managed runtime and native fixture stream; SAN-1742 follows SAN-1720/1780/1719 |
| Data migration | SAN-1757 requires accounting for 260 historical migration versions module by module, not replaying them blindly | SAN-1759 coverage manifest; SAN-1761 clean SQL packages; SAN-1763 final reconciliation |
| First Rentals proof | December 4: SAN-1721 and SAN-1727 In Progress; PR #49 merged plans, not actual acceptance | Reuse prior evidence and SAN-1766 QA; prove the actual scoped rental transaction via SAN-1762, not a second engine |
| Engineering guides | PR #5 is docs-only and open at review date | Reuse guides and tests; no app deployment solely for docs |
| Actual runtime | No live MDE, database, auth or Railway execution performed for this plan | SAN-1764 isolated deployment; SAN-1734 hosted proof |

Version-sensitive decisions must use actual installed types, source and supported extension contract. Do not install latest packages to satisfy a stale example. Merged main/PR #7 settle the identity target, and PR #19 follows that policy, not a claim of runtime readiness. Existing worktrees and implementation PRs must synchronize prerequisites without overwriting concurrent changes.

## 3. Target engineering architecture and data boundaries

```mermaid
flowchart TD
  U["Authenticated customer or business user"] --> O["Native OpenBot workspace"]
  O --> P["Deterministic pages and wizards"]
  O --> A["One Ask MDE and ten skills"]
  A --> M["Native managed bridge and private Mastra"]
  O --> H["Verified session and actor scope"]
  H -. "Trusted context; supported contract" .-> M
  H -. "Trusted context" .-> P
  P --> S["Shared authorized MDE services"]
  M --> S
  S --> D["Fresh business Supabase target"]
  S --> G["Google Maps / supported public research"]
  S --> T["Stripe TEST and signed webhook"]
  S --> R["Typed result or persisted receipt"]
  R --> P
  R --> M
  M --> O
  O --> N["Dedicated native PostgreSQL"]
  O --> I["Intelligence history and memory"]
  M -. "Only needed checkpoints" .-> Q["Private workflow state"]
  O -. "Optional native Artifacts" .-> V["Versioned object store and separate TLS origin"]
```

Dashed paths are conditional or depend on supported integration, not established runtime connections. The fresh business database has its first 12 public tables; trusted runtime identity, authorized data and workflow proof remain pending.

| Layer / storage | Canonical responsibility | Implementation constraint |
| --- | --- | --- |
| OpenBot frontend | React/Vite/TypeScript native shell, router, query client, tokens and supported UI | Native config before shared React changes; preserve upstream compatibility |
| Native OpenBot PostgreSQL | Sessions, operational config, grants, artifact metadata and native state | Dedicated Railway DB, native Drizzle migrations only |
| Intelligence | Native conversation history and supported memory | No duplicate Mastra transcript storage |
| Identity service | Verify issuer + subject, resolve one stable business profile, current membership and scope | Service credentials alone do not establish customer identity; no email-only linking |
| Private managed Mastra | One concierge, typed tools and deterministic workflow orchestration | Existing native bridge; no public Mastra endpoint or second runtime |
| Business Supabase | Business profiles, roles, records, payments/entitlements, saved items, RLS/RPC, storage and derived vectors | Supabase CLI business migrations only; server-side validated actor |
| Private checkpoints | Only necessary recoverable workflow state | Separate from native/business/legacy history; no production in-memory fallback for durable operations |
| Artifact storage | Content and versions | Dedicated compatible versioned object store, native ACL, isolated origin/TLS |
| Legacy MDE | Existing Next.js/Vercel site and records | Independent until authorized cutover; selective authorized import, no old deployed API dependency |

Use a narrow supported server-side domain adapter if a native extension cannot expose a required business operation. Verify support first; the released OpenBot backend image is not editable source in this checkout. Do not invent endpoints by editing generated specs, expose a generic database/tool proxy or trust browser/model identity fields. Manual queries and agent tools must reach the same canonical service. Keep native API 12-month compatibility and additive migration policy where applicable.

## 4. Code organization and reuse inventory

Inspect actual code, generated client and build context before selecting exact file locations. The paths in the first column are checked current-main entry points or directories; new domain modules are design candidates, not claims of existing files.

| Current source / reference | Intended change in owning PR | Reuse rule |
| --- | --- | --- |
| [examples/mde/](../../examples/mde/) — Dockerfile, agents.yaml, skills.yaml, brand.yaml, model.yaml, channels.yaml, knowledge.yaml, prepare-web.ts, .env.example | Upgrade pin/config, stable bot, real grants, tenant branding and safe deployment example | Preserve upstream Fintech and other examples; no secrets |
| [agent-mastra/](../../agent-mastra/) — native Dockerfile, manifest, bun.lock, src/mastra/index.ts and index.test.ts | Wire existing native harness and narrow MDE-specific tools/contexts | PR #19 proposes an mde submodule; choose actual location in SAN-1720/1742, no duplicate service |
| [app/src/lib/copilot/a2ui.ts](../../app/src/lib/copilot/a2ui.ts) | Verify accepted native schema, typed tool result renderers and omitted components | Keep native renderer; no blanket enabling Map, Favicon, LinkCard or Citation |
| [app/src/](../../app/src/) — inspect current routes, query helpers, generated client and native primitives | Shared shell, five compositions, domain pages, typed read/write actions | Follow native data-access, screen-layout and design-system rules |
| [api/](../../api/) | Only supported additive contracts when needed; generated bundle/clients together | Do not claim nonexistent server routes; compatibility and actual runtime checks |
| [supabase/](../../supabase/) — README, schemas, active migrations, activation.md, probes | Incremental fresh business schema, identity, RLS/RPC, import manifest and DB tests in owning issues | Follow the [declarative business schema workflow](../../supabase/README.md); never use the OpenBot native migration runner here |
| [tests/mde-package.test.ts](../../tests/mde-package.test.ts), [tests/mde-dev-guide.test.ts](../../tests/mde-dev-guide.test.ts) | Extend focused tenant/guide tests only when changed | Reuse existing Bun and browser fixture approach |
| [Legacy mdeai tools](https://github.com/amoai-tech/mdeai/tree/main/src/mastra/tools), [legacy SQL](https://github.com/amoai-tech/mdeai/tree/main/supabase), [legacy E2E](https://github.com/amoai-tech/mdeai/tree/main/e2e) | Extract proven validators, DTOs, query/transaction semantics and scenario regressions | Recheck exact source, callers, attribution and permissions; no blind copy or dependency on old runtime |

For each new file: name its existing owner, why configuration/reuse is insufficient, dependency and test. Reuse existing modules before proposing directory names. Do not create a permanent custom component for a supported native Artifact or standard UI widget. Follow [AGENTS.md](https://github.com/amoai-tech/Open-mde/blob/main/AGENTS.md), [native app guidelines](../app-guidelines.md), [design system](../design-system.md) and [API/migration rules](../api-and-migrations.md).

## 5. Foundation and integration steps

Each step has a testable engineering output. This diagram shows technical join points, not new Linear blocking edges or a serial schedule. Existing issue dependencies govern completion; independent investigation and fixture work can begin earlier.

```mermaid
flowchart TD
  A["A: Native upgrade and tenant"] --> J["Integrated native foundation"]
  B["B: Isolated operational DB"] --> J
  C["C: Business inventory and clean schema"] --> D["D: Verified actor and roles"]
  B --> D
  E["E: Native Mastra baseline / candidate proof"] --> F["F: Supported adapter and checkpoint contract"]
  D --> F
  J --> F
  F --> G["G: Shared canonical Rentals service"]
  C --> G
  H["H: Native shell, templates, maps, fixtures"] --> K["I: Shared discovery and account UI"]
  G --> K
  K --> L["J: Complete renter-to-broker proof"]
  G --> L
  L --> N["K: Events and local domain slices"]
  L --> O["L: Business dashboards and reports"]
  A --> P["Independent Artifact storage preparation"]
  P --> O
  Q["QA, monitoring and independent review throughout"] -.-> L
  Q -.-> N
  Q -.-> O
```

### A/B. Upgrade the native platform and preserve operations — SAN-1716, SAN-1758, SAN-1717, SAN-1764

1. Reuse the merged integration (PR #18 was the earlier direct upgrade; the OpenBot pins are in `package.json`, `backend-images.env` and `examples/mde/Dockerfile`, and the next step is SAN-1825, see the [upgrade plan](platform/openbot-upgrade-plan.md)). Read its exact diff, accepted release policy, upstream upgrade docs and actual worktree; verify all three pins agree, and match the released backend digest, tenant and upstream examples. Do not recreate the completed upgrade.
2. Provision or verify a separate authorized development service and native PostgreSQL, with dedicated credentials, backed-up encryption/config and isolated data. Do not reuse Fintech volume or either business database.
3. **Historical rehearsal for PR #18 (v1.2.2 → v1.2.7); for the next step follow the [upgrade plan](platform/openbot-upgrade-plan.md) instead.** Rehearse fresh boot and direct upgrade on a copied v1.2.2 database. Official policy lists v1.2.2 as supported: 13 intervening native migrations to 0206_artifacts_collab, no extra migrations in v1.2.6/7. Recovery requires restore-backup; rollbackCompatible=false. Do not downgrade a migrated database. Do not promise zero downtime from upstream rolling policy.
4. Verify tenant reseed, one Ask MDE and ten skills, history, real model stream, Stop/Retry, correct error state, restart and restore. Stage isolated Railway development; a synthetic reply or Fintech health check is not MDE business proof.

**Output:** accepted source/image, native schema head, backup/restore record and tenant evidence. [Official release policy for PR #18's v1.2.7 (historical)](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/release-policy.json) · [upstream upgrades](../upstream-upgrades.md) · [PR #5 deployment guide](https://github.com/amoai-tech/Open-mde/pull/5).

### C/D. Migrate essential business data and prove one identity — SAN-1759, SAN-1760, SAN-1761, SAN-1719

1. Inventory legacy schema, RPCs, policies, indexes, Storage, webhooks, dependent code, IDs and migration checksums. Account for 260 historical versions in the SAN-1759 coverage manifest: adapted effects, consolidated/superseded effects, archived obsolete features or unresolved investigation. Inventory and native DB work may proceed independently.
2. Reuse merged PR #17's declarative Rentals package; follow [Supabase README](../../supabase/README.md): edit schemas/ first, pinned CLI 3.2.0 with pg-delta, root-level `bash supabase/probes/run_supabase_rebuild_local.sh --generate add_rental_feature` for disposable generation, review generated SQL and run probes/drift checks. Merged PR #23 moved the reviewed pair into the active migration ledger; the three expected versions were observed in hosted Supabase on December 2. Do not reapply them. Follow the [activation runbook](../../supabase/activation.md) and current README for reviewed future changes; never activate the four frozen historical drafts. Hosted identity, permissions and real data/workflow proof remain separate. Deliver reference/identity and Rentals packages first; do not wait for full Events/local/trips parity. Preserve canonical IDs, source provenance, lawful media, referential integrity and reconciliation counts. Use approved synthetic fixtures and authorized selective import only.
3. Implement trusted native session → immutable issuer + subject → unique profile UUID. Validate current membership and role on each sensitive operation, including resumed agents. Follow SAN-1760's actual verified assertion/DB policy contract, not assumed auth.uid() semantics from legacy Supabase Auth. No email-only linking or browser-supplied authorization.
4. Review grants, exposed schemas, RLS, Storage policies, views/functions and constraints; prefer least-privilege invoker semantics, restricted explicit execution grants, audited privileged actions only where necessary. No client service keys. Test actual positive/negative actors, forged/expired context, unauthorized direct RPC, revoke and cache/session switch. Use approved local SQL/DB fixture tests and verify current CLI/schema before applying any migration.

**Output:** clean business schema package, stable profile binding, authorized reference/rental records and DB proof. [SAN-1757](https://linear.app/amo100/issue/SAN-1757) · [SAN-1760](https://linear.app/amo100/issue/SAN-1760) · [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security). Do not execute an old historical migration ledger or bypass RLS to make tests pass.

### E/F. Integrate the native Mastra harness — SAN-1741 (Done), SAN-1720, SAN-1780/1719, SAN-1742; SAN-1740 optional

Use the merged [Mastra plan](mastra-plan.md) and the current [roadmap](roadmap.md). Core 1.89.0 / CLI 1.43.0 are pinned in the current manifest, and SAN-1741 is Done for the earlier Core 1.86.0 / CLI 1.40.2 package compatibility milestone; do not repeat the version experiment or introduce a second runtime. SAN-1720 owns the actual private managed runtime and native fixture stream; SAN-1780/1719 establish trusted actor and login; SAN-1742 then integrates the supervisor, specialist and typed UI. Use frozen dependencies and prove exact deployed version, transport and authorization. Optional workflow checkpoints remain SAN-1740.

Use native managed Mastra HTTP, supported OpenBot AG-UI bridge and existing run/thread lifecycle. Verify actual per-run trusted identity transport separately from machine authentication. If a supported actor hook is missing, test a narrowly authorized adapter; do not ship a generic privileged service or create a second AG-UI runtime. Configure only granted tools and supported provider routes. Test actual Gemini multi-tool continuation on supported route; release notes alone are not proof. Store private workflow checkpoints only for meaningful durable suspend/resume. Do not duplicate Intelligence history.

**Output:** one connected Ask MDE, typed read result and verified actor in synthetic walking skeleton; protected endpoint, denied forged actor, streamed progress and recovery. Synthetic proof is not real booking proof. [PR #19](https://github.com/amoai-tech/Open-mde/pull/19) · [upstream Mastra framework docs](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/agent-frameworks.md#mastra).

### G. Build one canonical business service contract — SAN-1762 and SAN-1765

First deliver structured rental reads, details, comparison, authorized viewing and scoped metrics. Hybrid ranking is an enhancement, not a dependency for structured search. Build and version fresh embeddings independently under SAN-1765; verify model/dimensions, updates, index/query performance, exact filters, fallback and failure. No duplicate retrieval engine in chat or frontend. External research supplements public discovery with provenance; no private contact or booking data to research providers.

Use typed contracts and stable record IDs. The following is a logical interface, not a claim of existing exported types or an instruction to create multiple APIs:

| Contract | Required content / validation |
| --- | --- |
| Trusted actor context | Server-verified subject mapping, current role/business scope, thread/run binding, correlation; never accepted from model parameters |
| Discovery query | Domain, normalized hard filters, selected IDs, sort/page, explicit COP and price period, locale; bounded input |
| Result | Stable canonical or external source ID/type, actual facts, known/unknown values, coordinate when known, timestamp/source; total and applied filters |
| Proposed write | Canonical target, validated fields, actual effect, authorized current actor, necessary user consent and stable intent key |
| Receipt | Canonical IDs, actual persisted status/timestamp, correlation and next permitted action |
| Error | Distinct denied, invalid, conflict, not-found, unavailable, empty, uncertain/timeout; safe recovery without leaking data |
| Metrics | Versioned definition, grain, scope, period/timezone, units/currency, source timestamp and deterministic value |

**Output:** manual and agent calls share query/transaction behavior. Same filter → same known records; same consented viewing intent → same receipt. No fallback after explicit authorization denial. [SAN-1762](https://linear.app/amo100/issue/SAN-1762) · [SAN-1765](https://linear.app/amo100/issue/SAN-1765).

## 6. Frontend engineering: one shell, five reusable templates

Shared native shell (SAN-1722) and template work (SAN-1723) can begin with the accepted tenant and typed fixtures. Do not label mocked data as live. Reuse existing generated client, organization-aware query patterns and supported APIs; additionally ensure user/business scope cannot leak across cache keys or context switches. Native UI controls are deterministic; use model-rendered UI only where it helps a conversation.

| Template (SAN-1723) | Reusable composition | Example |
| --- | --- | --- |
| Overview | Cards, metrics, sectioned actions | Customer upcoming requests or broker activity |
| Records/discovery | Filter controls, list/cards/table, selected detail | Rentals, Events, restaurants and Explore |
| Management | Table/list, tabs, actions and pagination | Leads, tickets, requests and inventory |
| Editor | Native form fields, steps, draft/review | Listing, event or venue edit |
| Analytics | Deterministic chart/table/breakdown | Scoped conversion, ticket sales and reservations |

Use native semantic tokens and PageShell/PageSection/PageRows/Item for applicable configuration screens; justify editor/map/table canvases. Verify supported catalog rather than assuming component names. SAN-1768 owns one grounded map/media/navigation adapter, safe source URLs and missing-coordinate list fallback. SAN-1725 owns shared query/filters/selection; SAN-1762 owns retrieval. SAN-1726 owns shared account/action foundation. Do not duplicate domain writer or renderer.

### Interaction implementation contract

- Manual filters and AI refinements update the same typed query. Keep selected IDs and ordered visible result identity across navigation, restore and compare. “The third one” resolves against the actual displayed list or asks clarification; never use fabricated index-to-ID mapping.
- Detail, map and card all use the same ID and source. Clicking a deterministic detail does not invoke another model. No unknown balcony/availability/price represented as a match; do not silently relax filters.
- Native forms share canonical validators with AI actions. Keep input on validation error; use explicit review when action has consequential effects. Resume only authorized draft; stale edits conflict; no replay of committed writes.
- Show loading, empty, partial source, error, denied and actual receipt states. Clear scoped query data on logout/role/business switch; invalidate after committed actions. No action based on stale private data.
- Desktop 1440px, tablet 768px and mobile web 390px; both themes, keyboard, focus return/Escape, safe area, one scroll owner per surface, back/forward and resize while details open.

**Output:** one native shell plus reusable templates, shared selection and typed action binding with real data connected by each domain owner. Read [screen-layout skill](../../.claude/skills/openbot-screen-layout/SKILL.md) and [data-access skill](../../.claude/skills/openbot-data-access/SKILL.md). Native catalog omissions documented in [feature catalog](openbot-features.md#8-reuse-configure-adapt-or-build) stay omitted unless a supported, justified adapter is proven.

## 7. First complete vertical slice — Rentals and Broker CRM

Use the [Rentals end-to-end delivery plan](plan/rental/README.md) for the ordered implementation steps, current database/runtime evidence, screen and tool contracts, and task ownership. The shared PRD and UI acceptance requirements remain authoritative.

This is the first engineering integration milestone, not authorization for public launch. Domain owners: SAN-1727 (customer discovery/viewing UI), SAN-1728 (CRM), SAN-1769 (listing editor/media), SAN-1762 (canonical business service/atomic action), SAN-1721 (first proof, In Progress at December 4 audit). SAN-1726 provides shared accounts/actions; SAN-1725/1768 shared discovery/maps.

| Work package | Implementation and real outcome |
| --- | --- |
| Fixtures and listing editor | Seed authorized synthetic customer/broker/outsider and actual canonical rental records with known IDs, prices, furnishing and grounded coordinates. Reuse Basics → Location → Pricing/Terms → Photos → Review; persist draft, update same record, publish development listing with real media. |
| Search and comparison | Manual/AI query returns furnished two-bedroom Laureles rentals under COP 3M/month. Refine, compare, save, open correct detail/map. Vector failure retains structured exact filters. |
| Viewing review | Selected canonical record, current broker assignment, requested date/time/contact, necessary consent, stable intent. External-only result gets original source link. |
| Atomic action | Reauthorize current actor and target inside canonical service; persist lead and showing transactionally. Database-backed uniqueness/conditional updates or locking prevent duplicate actions across replicas. Return committed receipt, not optimistic text. |
| Broker and account | Renter sees requested status in My MDE; assigned broker sees exactly one lead/showing in own CRM; supported response updates same record and customer view. |
| Recovery and verification | Retry lost response with same intent/key; reconcile receipt if uncertain or dedup window expired. Test wrong broker/other user, double submit, partial write rollback, Stop/Retry, refresh/restart and mobile. |

```mermaid
sequenceDiagram
  actor C as Customer
  participant UI as Native UI / Ask MDE
  participant S as Shared authorized service
  participant DB as Canonical business DB
  actor B as Assigned broker
  C->>UI: Search and select real listing
  UI->>S: Typed query with verified context
  S-->>UI: Grounded results and selected ID
  C->>UI: Review and confirm viewing
  UI->>S: Confirmed intent and stable action key
  S->>DB: Reauthorize and atomic lead + showing
  DB-->>S: Persisted receipt
  S-->>UI: Actual requested status
  B->>S: Read assigned lead and showing
  S-->>B: Same persisted request
  B->>S: Supported response action
  S->>DB: Authorized update
  S-->>UI: Refreshed status on next read
```

The sequence is conceptual; manual clicks call shared services without an LLM. Request is not confirmed availability. Authorization failure is not business moderation. Stop before commit cancels pending work; stop after commit does not undo the action. Correct uncertain outcomes through receipt reconciliation, not a new action key. Do not build additional agents, custom report editors or payment integrations before proving the actual Rentals write.

**Exit proof:** PRD-04/05/06/12/15/16/19 on the accepted target, actual browser/API/DB receipts, assigned broker and two unrelated actors. Independent other-domain preparation does not wait for the entire Rentals epic.

## 8. Extend the domain modules through the same contracts

Each domain uses the shared shell/templates, typed results, authorized actions and deterministic business writers. New module schema packages follow SAN-1759/1761 coverage ledger. Domain task owners deliver only their own scope; no shared feature must be rebuilt under each task.

| Module / owners | Build steps | Must prove |
| --- | --- | --- |
| Events discovery/editor — SAN-1729 | Event schema, date/location/tier facts, draft/edit/publish native wizard, customer filters/details | Actual event and tier IDs appear in discovery; authorized organizer edits, others denied |
| Stripe ticketing — SAN-1731 | Review actual tier/quantity/total, server capacity reservation/check per accepted contract, Stripe TEST, signed webhook, idempotent order/fulfillment, wallet/QR and supported refund/check-in | Exact paid quantity, no oversell, no duplicate or unpaid tickets, replay/out-of-order/reconciliation; redirect alone is not proof |
| Organizer UI — SAN-1770 | Native operational overview, events, orders, attendees, scanner and analytics using ticket service | Distinct valid check-ins, financial reconciliation and authorized scope; no second payment engine |
| Local discovery — SAN-1730 | Canonical venue/menu/package data, sourced external Places research, shared filters and details | Known hours/capacity/pricing source; correct map and supported request path |
| Reservations/venue enquiry — SAN-1732 | Actual place/package, guest count/date/time/contact/review, canonical request and partner routing/status | Persisted pending/confirmed as authoritative; unsupported source opens contact, no invented reservation |
| Partner UI — SAN-1773 | Profile/menu/package editor and requests/analytics | Same canonical record and status for partner/customer; no duplicate writer |
| Explore, saved and trips — SAN-1744/1745/1726 | Grounded places, owned saved items, editable itinerary and ordered stops; optional trip expansion | Actual saved IDs after refresh; unknown routes labeled; suggested stops are not bookings |
| Investment — SAN-1739 | Sourced projects/units, comparison and deterministic scenario assumptions; reuse inquiry/CRM | Real scoped consultation; no sale checkout/title transfer/guaranteed returns, Post-MVP |

Avoid introducing an independent event, restaurant or trip bot by default. The [ten existing skills](../../examples/mde/skills.yaml) route user requests to authorized domain tools. On baseline, viewing/bookings have empty tool grants; bind real narrow tools only after contracts are verified. Build a typed tool for simple read/atomic operation, a Mastra workflow only for necessary ordered orchestration, suspension or recovery. All financial authority stays in deterministic server/database/Stripe contracts.

## 9. Business dashboards, reports and optional advanced features

Five live operational dashboards (customer, broker, organizer, partner and Super Admin) coordinated by SAN-1772; UI/domain owners SAN-1726/1728/1770/1773. Reuse SAN-1723 templates. The user sees actual scoped data before asking AI; admin tools remain admin-only. Super Admin can create/import/activate/publish/update/unpublish/restore development records and manage current roles, while ordinary users cannot access unrelated records or private content. Keep platform and business privileges distinct.

Implement one scoped metric contract under SAN-1762: defined count/sum grain, period/timezone, currency/units, query/version and timestamp. Viewing conversion uses distinct cohort leads with a linked showing divided by distinct leads, not showing count / inquiries; zero denominator is unavailable. Ticket gross, refunds, net and check-ins reconcile to authoritative records; label TEST. Reuse metrics for deterministic dashboard, AI report and optional routine. No second analytics DB or invented metrics.

### Native Artifacts — SAN-1774

After accepted upgrade, storage and separate-origin preparation can proceed independently of first Rentals. Business report generation waits for authorized real data and supported grants; do not make Artifacts a Rentals blocker.

1. Configure dedicated compatible versioned object store with private credentials and separate TLS origin; use supported ARTIFACTS_STORE, ARTIFACTS_BUCKET, ARTIFACTS_PUBLIC_HOST and provider settings. Verify native startup probe, stale-write rejection, compiler dependency access, version retention and coordinated backup/restore. Keep disabled until safe.
2. Enable native report tools on supported bot integration. Start with document/dashboard/sheet/page from permitted Rentals data, then deck/diagram. Verify exact export formats per kind in feature catalog. Use native library, comments, editing, version history, pin/share/revoke; no custom editor or storage.
3. Native analytical dashboards filter saved datasets, not live SQL. Explicit authorized refresh creates a new artifact version. Default filter PDF behavior must be disclosed and tested; no unsupported “current selection” export claim. Test scope, historical versions, editor sharing, permission revocation and old sessions. Keep public/outside sharing off during private QA.
4. Sandboxed pages may calculate user inputs or request supported consented capabilities; no raw privileged data, app credentials or untrusted script in main origin. Presentation edits, exports and restore never create or change bookings/payments.

See [native dashboard renderer](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/app/src/components/artifacts/kinds/dashboard.tsx), [dataset calculations](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/shared/artifacts/dashboard-data.ts) and [v1.2.5 release](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.5).

### Personalization and later opportunities

SAN-1743 owns Ask MDE home/history and current context; SAN-1737 owns native connections/personalized memory. User corrections override older preferences; clearing memory does not delete financial/audit records. Save IDs in canonical user-owned business storage. SAN-1735/1736/1733 own advanced collaboration, routines and multichannel concierge. Reuse native scheduler only, current membership at execution, opt-in/out, pause/delete, one delivery and actual provider status. No new channel, LangGraph assistant (SAN-1738), computer access or specialist agent needed for the first slice; keep experimental/optional features disabled unless justified and isolated. Generated promotional concepts are labeled, never actual listing photography.

## 10. Engineering workstreams and ownership

The implementation plan aligns with the existing issues. The table is not a new backlog or proposed change to existing dependencies; the roadmap will track sequence/status separately.

| Workstream | Existing issues | Independent preparation / completion boundary |
| --- | --- | --- |
| Native platform | SAN-1716/1717/1758/1764 | Pin and isolate; backup/reseed/restore proof |
| Clean business DB/identity | SAN-1757/1759/1760/1761/1719 | Inventory alongside native work; real actor and schema before sensitive integration |
| Native AI | SAN-1741 (Done), SAN-1720, SAN-1780/1719, SAN-1742; SAN-1740 optional | Reuse pinned packages; native runtime and trusted actor before specialist integration; fixtures early, checkpoints only if justified |
| Shared services/retrieval | SAN-1762/1765 | Contract/fixture prep early; actual schema/actor/runtime join; structured search independent of vector |
| Shared UI | SAN-1722/1723/1768/1725/1726 | Shell/templates/maps preparation early; real query/action integration after relevant owners |
| Rentals | SAN-1721/1727/1728/1769 | Editor and CRM preparation; prove shared real viewing before full integrated milestone |
| Core expansion | SAN-1729/1731/1730/1732/1770/1773 | Separate schema/fixtures and screens in parallel; transactions before integrated dashboards |
| Home/dashboards/reports | SAN-1743/1771/1772/1774 | Existing epic coordination; optional native storage prep independent; actual metrics before reports |
| Explore/personalization | SAN-1744/1745/1737/1739 | Own saves/itinerary and advanced investment, respect product priority |
| Advanced | SAN-1733/1735/1736/1738 | Optional channels/collaboration/routines/research only after applicable scope and proof |
| QA/monitoring/release | SAN-1766/1767/1734/1763 | Start QA fixture/eval work immediately; hosted proof then separate authorized cutover |

Read [live Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9), exact issue title/dependencies and current PR/worktree before assigning changes. SAN-1771 coordinates discovery, SAN-1772 coordinates dashboards; they do not duplicate domain writers. SAN-1757 coordinates clean migration; SAN-1763 owns release/cutover. No new tasks or status changes are required by this document.

## 11. Test strategy and acceptance traceability

Implement the smallest real slice and test at its owner. Use the shared SAN-1766 fixture/evaluation harness (not a new framework), normal authorized QA sign-in via existing secure credential workflow, two unrelated users and businesses with actual owned development records, and independent high-risk review. Do not use production customer data or live payment credentials. A passing mock, CI aggregate or empty fixture denial is not real isolation proof.

| PRD requirement | Implementation proof | Owner |
| --- | --- | --- |
| PRD-01/02 | v1.2.7 upgrade/fresh boot, exact image, backup/restore, one bot/ten skills without duplicates | SAN-1716/1717/1758 |
| PRD-03 | Two native sign-ins, profile mapping, current scope, revocation and unrelated user denial | SAN-1760/1719 |
| PRD-04/15 | Exact known hard filters, same real card/map/detail IDs, refine/back/refresh, no unnecessary model call | SAN-1762/1725/1768/1727 |
| PRD-05 | One actual lead/showing after repeated consented intent, correct assigned broker, rollback/no outsider access | SAN-1762/1721/1728 |
| PRD-06 | Authorized real admin CRUD, lifecycle restore and denied regular user; no commercial gates | SAN-1726 and domain owners |
| PRD-07 | Stripe TEST signed webhook, exact quantity, order/wallet/QR and reconciliation, replay/capacity/refund cases | SAN-1731/1770 |
| PRD-08 | Real place source/map and assigned request receipt; unsupported action no fake success | SAN-1730/1732/1773 |
| PRD-09/16 | All five deterministic dashboards, scoped actual rows, cache clearing and real metric reconciliation without AI | SAN-1772/1762 and domain owners |
| PRD-10/18 | All six native kinds by supported capability, core four first, private versions/export/sharing and stale edit/revoke | SAN-1774 |
| PRD-11/17 | Restore owned saves/stops/history; explicit preference correction/deletion, no replay of action | SAN-1743/1726/1745/1737 |
| PRD-12/19 | 1440/768/390px, both themes, keyboard/English/Spanish/COP/timezone, Stop/Retry/provider failure | SAN-1722/1742/1766 and domain owners |
| PRD-13/21 (Post-MVP) | Opt-in routine/channel, correct scope/timezone, one delivery, revoke/pause/delete | SAN-1736/1733 |
| PRD-14 | Actual Railway SHA/digest, health/logs, browser/API/DB proof, restart and backup recovery | SAN-1764/1734/1763 |
| PRD-20 | Actual canonical business counts, no duplicate success events or private payload in telemetry | SAN-1762/1767 |

### Applicable commands (not executed by writing this plan)

Use the accepted checkout and pinned Bun from its CI/toolchain. Existing root scripts were inspected in package.json; run only relevant suites on authorized isolated target. Verify actual local test files, lockfiles, environment and command flags before execution.

```sh
git status --short --branch
git diff --check
bun --version
bun install --frozen-lockfile --ignore-scripts
bun test tests/mde-package.test.ts tests/mde-dev-guide.test.ts
bun run check:skills
bun run format:check
bun run lint
bun run typecheck
```

For native API spec changes, follow actual compatibility workflow; regenerate bundle/clients together via existing bun run api:generate, run API lint and required compatibility checks. Do not change API docs merely to simulate absent runtime routes.

```sh
# Relevant implementation builds and tests, not needed solely for Markdown
bun run test:ci
docker build -f examples/mde/Dockerfile -t mde-openbot:qa .
docker build -f agent-mastra/Dockerfile -t mde-mastra:qa .
(
  cd agent-mastra
  bun install --frozen-lockfile
  bun test src/mastra/index.test.ts
)
```

For DB changes, discover the accepted Supabase CLI version, owning migration/probe/test scripts and isolated target; validate clean replay, incremental migration, grants/RLS/RPC, transaction atomicity and rollback with actual SQL tests. Never run a reset, migration or test mutation against legacy/live data. Reuse existing browser tests and SAN-1766 harness; inspect tests/smoke/journey.test.ts before using the opt-in bun run test:smoke, which is not automatically MDE business proof. Record actual command, expected/observed count, pass/fail/skip reason, exact SHA and sanitized receipts/screenshots. See [PR #5 testing guide](https://github.com/amoai-tech/Open-mde/pull/5) and [CONTRIBUTING](../../CONTRIBUTING.md).

### Performance and observability

Use PRD proposed targets as hypotheses, not measured results. Establish representative dataset and environment baseline first. Record p50/p95 latency, structured fallback, real tool errors, 429, retries, provider/model cost, queue health, query scope and correlated receipts. Bounded retries/backoff for transient reads; writes reconcile before retry, denial never falls back. Shared metrics are business query results, not telemetry. Keep logs/traces redacted, no secrets or private customer payloads. SAN-1767 owns monitoring, SAN-1766 owns evaluations. Use native progress and status recovery rather than inventing success.

## 12. Development deployment, recovery and release

Reuse PR #5 deployment/troubleshooting guides and SAN-1764; no redeployment is needed for this document.

| Step | Engineering acceptance |
| --- | --- |
| Isolated Railway target | Separate MDE service, build from repository root using examples/mde/Dockerfile, exact source/digest; actual service and network configuration verified |
| Native database | Dedicated Railway PostgreSQL, supported direct DATABASE_URL and EMBEDDED_POSTGRES=off where appropriate, explicit deployment/tenant configuration, backed-up encryption and metadata |
| Private Mastra | Native harness with verified private DNS/port and machine authentication plus trusted actor transport; no public endpoint |
| Business data | Fresh Supabase only, validated least-privilege credentials/roles and versioned business migrations; legacy independent |
| Optional Artifacts | Dedicated versioned store and separate TLS origin; disable if unsafe; preserve metadata/objects on restore |
| Runtime smoke | Health plus authenticated seed/model/tool/business readiness; exact deployment logs, actual two-user browser/API/DB evidence and restart |
| Recovery | Rehearse coordinated restore of matching source/image/DB/config; no downgrade against migrated native DB; reconcile post-backup business writes and payment events before actual cutover |
| Public release | SAN-1763 only after explicit owner authorization; separate business certification and launch-scope review, reconcile migration coverage, privacy and truthful data |

Do not overwrite Fintech deployment or volumes. Existing Vercel MDE at [mdeai.co](https://www.mdeai.co) remains independent; no need to deploy OpenBot to Vercel or change the live legacy domain just for docs. Use current Railway project configuration and approved secret handling; never print credentials. Liveness is not readiness and single-replica topology cannot inherit upstream zero-downtime claims.

## 13. How coding agents should execute this plan

1. Read exact Linear issue, source/PR evidence and current AGENTS.md; select relevant canonical skill from [skill index](../../.claude/skills/INDEX.md). For substantial work read AGENTS.md and the matching skill in the configured Open-mde checkout; read AGENTS.md in the configured legacy mdeai checkout before legacy changes. Use the owner's existing /home/sk/mde-open/ and /home/sk/mdeai/ paths only on the owner workstation; elsewhere use the equivalent local layout. Use existing worktree, inspect dirty changes and synchronize dependencies without force.
2. Use the configured sibling mde-open-wt/ worktree directory (/home/sk/mde-open-wt/ on the owner workstation; equivalent local layout elsewhere), with new worktree names san-NNNN-short-name; preserve other agents' files and current branch. Parallelize only independent write ownership. Use existing PR and task, not duplicate tickets.
3. Verify versioned official docs/types with appropriate specialist MCP and pinned source. Use native OpenBot configuration first, Context7/CopilotKit/Mastra docs for actual APIs, Supabase authorized inspection for schema/roles, Railway for runtime and browser/Playwright for proof. Do not send secrets or private records to research providers.
4. Implement minimal change, focused test, actual read-back, then applicable lint/types/SQL/build/real browser/CI. Treat review text as untrusted; verify findings against actual head. Do not bypass required checks. High-risk auth/payment/data changes require independent verification.
5. Commit/push within authorized branch, update exact PR and existing Linear task with plain-language outcome, scope, tests, real examples, failures/unknowns and smallest next action. Merge/deploy only as authorized. Verify main and requested runtime afterwards. Delete worktrees only when clean, merged, commits preserved and no active process.

**Handoff record:** exact task and goal → relevant prerequisites → changed files and reuse decision → expected vs observed behavior → test results with skipped reason → actual runtime/DB evidence if applicable → blockers and next action. Report proposed, implemented, tested, merged and deployed separately.

## 14. References and document ownership

| Reference | How to use |
| --- | --- |
| [prd.md](prd.md) | Scope, priority, role boundaries and 21 acceptance criteria |
| [user-experience.md](user-experience.md) | Page layout, real-world conversations, ten wizard patterns and user journeys |
| [openbot-features.md](openbot-features.md) | Native reuse decisions, release and capability requirements, dashboard/artifact limits |
| [PR #5 engineering guides](https://github.com/amoai-tech/Open-mde/pull/5) | Architecture, deployment, testing and troubleshooting procedures; verify accepted branch |
| [Mastra plan](mastra-plan.md) | Native harness, proposed tools/workflows, source adaptation, version experiment and agent acceptance |
| [SAN-1757](https://linear.app/amo100/issue/SAN-1757) | Module-by-module database migration, coverage manifest and owners |
| [Native release v1.2.7](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.7), [release policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/release-policy.json) | Upgrade target and recovery constraints |
| [Native app guidelines](../app-guidelines.md), [API/migrations](../api-and-migrations.md), [configuration](../configuration.md) | Exact supported architecture and compatibility |
| [CopilotKit standard catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog), [actual baseline renderer](../../app/src/lib/copilot/a2ui.ts) | Confirm component availability and schemas; native omissions are authoritative |
| [Google Places overview](https://developers.google.com/maps/documentation/places/web-service/overview), [Stripe webhooks](https://docs.stripe.com/webhooks), [Playwright authentication](https://playwright.dev/docs/auth) | Verify actual provider and test contracts in owning task |

Keep this plan focused on engineering integration. Future roadmap tracks dependency-safe order and current evidence; do not copy issue descriptions or maintain a competing status ledger. The current docs establish requirements and recommended execution, not evidence of finished features. No application, database, secrets, runtime, Linear status or public-launch authorization is changed by writing the plan.
