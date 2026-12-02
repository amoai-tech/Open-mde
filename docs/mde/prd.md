# MDE AI — Product Requirements Document (PRD)

**Updated:** 2026-12-01 · **Status:** proposed product baseline, prelaunch development · **Target:** OpenBot v1.2.7 (not deployed or reconciled yet)

**Product:** Medellín AI concierge, marketplace and business operating workspace.  
**Execution:** [MDE Open Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9) · [Open-mde PRs](https://github.com/amoai-tech/Open-mde/pulls)

## 1. Product vision

One place to discover Medellín, make decisions, take real actions and manage the outcome. Customers can ask for a furnished apartment, compare options on a map, request a viewing, buy an event ticket, find a restaurant, plan a trip and reopen their reports. Brokers, organizers, partners and Super Admin use the same platform to manage authorized records and understand performance.

**North star:** intent → grounded discovery → decision → authorized transaction → persisted receipt → return.

OpenBot is the application foundation, not an extra chatbot attached to the old marketplace. Build the new application independently; reuse proven business logic, not the legacy UI/runtime. One Ask MDE assistant, native workspace, ten shared skills, one canonical business service per operation, and native Artifacts where useful. A customer must also be able to browse or manage records without asking AI.

### Goals and non-goals

| Goal | Observable result |
| --- | --- |
| Useful discovery | Real records, meaningful filters, accurate maps, source links and comparisons |
| Transaction reliability | One requested viewing, paid ticket or venue request, correctly routed and recoverable |
| Continuity | History, saved items, bookings and reports survive refresh and restart |
| Business productivity | Deterministic operational dashboards, AI explanations, reports and routines |
| Reuse | Native features first, minimal domain adapters, no duplicate AI/payment/search engines |

Non-goals for the initial slice: replacing the legacy site in place, autonomous marketing blasts, speculative investment guarantees, a separate AI assistant per page, custom artifact editor, global marketplace, general-purpose privileged database access, a second agent runtime or unapproved public launch.

## 2. Current baseline and decisions requiring reconciliation

Evidence snapshot from GitHub main, PR metadata/files, Linear and upstream release history on 2026-12-01. This is not runtime certification.

| Source | Finding | Product implication |
| --- | --- | --- |
| [Tenant README](../../examples/mde/README.md) / merged [#1](https://github.com/amoai-tech/Open-mde/pull/1) | Branded Fintech-derived tenant pins v1.2.2; one built-in Ask MDE; ten configured skills; synthetic chat proof only | Native foundation exists, business workflows not proven |
| [#18](https://github.com/amoai-tech/Open-mde/pull/18) | Open draft, title/branch target v1.2.5; raw upstream branch diverges from MDE main | Reuse existing PR; reconcile to v1.2.7, preserve tenant and CI, do not merge as-is |
| [#3](https://github.com/amoai-tech/Open-mde/pull/3) / [#7](https://github.com/amoai-tech/Open-mde/pull/7) | #3 marked reference-only/superseded; #7 proposes fresh business Supabase and native runtime | Selectively adapt tested contracts; never deploy #3's legacy-target migrations |
| [#12](https://github.com/amoai-tech/Open-mde/pull/12), [#13](https://github.com/amoai-tech/Open-mde/pull/13), [#14](https://github.com/amoai-tech/Open-mde/pull/14) | #12 merged security baseline; #13 open identity implementation, #14 closed as consolidation; full hosted integration unproven | Complete stable identity binding, current membership and two-real-user proof |
| [#11](https://github.com/amoai-tech/Open-mde/pull/11), [#16](https://github.com/amoai-tech/Open-mde/pull/16), [#17](https://github.com/amoai-tech/Open-mde/pull/17) | Open database documentation, rental inventory and neighborhood foundation | Use dependency inventory and existing schemas; reconcile imported IDs and media |
| [#19](https://github.com/amoai-tech/Open-mde/pull/19) | Open Mastra architecture plan, documentation only | Technical companion; verify harness and actor transport before claiming execution |
| [#5](https://github.com/amoai-tech/Open-mde/pull/5), [#8](https://github.com/amoai-tech/Open-mde/pull/8) | Open engineering/development docs | Reuse deployment, testing and architecture guidance; remove conflicting descriptions when merged |
| [#15](https://github.com/amoai-tech/Open-mde/pull/15) | Open CI reliability fix | Keep API compatibility and security tests enabled |
| [#2](https://github.com/amoai-tech/Open-mde/pull/2), [#4](https://github.com/amoai-tech/Open-mde/pull/4), [#6](https://github.com/amoai-tech/Open-mde/pull/6), [#9](https://github.com/amoai-tech/Open-mde/pull/9), [#10](https://github.com/amoai-tech/Open-mde/pull/10) | Merged CI, setup, developer skills, tooling and task documentation | Preserve existing developer workflow |

**Decision conflict:** main AGENTS.md and tenant notes still describe reusing existing Supabase Auth/business data. The newer verified Linear [SAN-1757](https://linear.app/amo100/issue/SAN-1757), [SAN-1760](https://linear.app/amo100/issue/SAN-1760), [SAN-1719](https://linear.app/amo100/issue/SAN-1719) and PRs #7/#19 specify native Google/Better Auth and a fresh business Supabase project, with stable issuer+subject mapping. This PRD adopts that newer direction as the **proposed target**, not a claim that main implements it. Reconcile authoritative repo instructions, supported auth contract, provisioning and migration approvals in those existing tasks before activating customer data. Preserve legacy application and records; do not silently change identity authority or copy private accounts. The fresh project's current provisioning and live runtime were not checked in this docs review.

### Upstream release value

| Release | Product implications |
| --- | --- |
| v1.2.3 | Progress and tool-stream reliability; test long-running actions |
| v1.2.4 | Image generation, request limits, queue/performance and audit improvements; verify provider access |
| v1.2.5 | Native Artifacts: documents, decks, sheets, dashboards, diagrams and sandboxed pages; versioning, export and sharing |
| v1.2.6 | Existing app session artifact access, permission errors, conversation scroll, abandoned waits; Cloud-specific account lifecycle corrections |
| v1.2.7 | Hosted Desktop sign-in recovery and refusal diagnostics; no additional migrations over v1.2.5 |

Latest published tag verified: v1.2.7, December 1, 2026. Do not use unreleased main as a release; its additional app OAuth scope and artifact-events socket changes are not v1.2.7 features. In particular, test Desktop revocation behavior rather than assuming the unreleased socket fix is present. No assumption that Cloud-specific fixes apply unchanged to self-hosted Railway.

## 3. Users and jobs

| User | Job to be done | Example |
| --- | --- | --- |
| Renter / resident | Find a home matching budget and needs | Furnished 2BR in Laureles under COP 3M |
| Tourist / digital nomad | Explore restaurants, cafés, events and trips | Quiet café with Wi-Fi near my hotel; three-day plan |
| Attendee | Discover and purchase a ticket | Two salsa tickets, then open QR wallet |
| Broker / property manager | Manage inventory, leads and viewings | Show today's requests and monthly conversion |
| Organizer | Publish and operate events | Create a jazz night; check sales, attendance, refunds |
| Restaurant / venue partner | Manage profiles, offerings and requests | Review Saturday dinner requests and private-event proposals |
| Investor / developer | Compare actual projects and inquiries | Compare two developments with sourced assumptions |
| Super Admin | Manage marketplace and platform operations | Create/import/update development listings, inspect failed transactions and role access |

Role switches never change the authenticated person. A business role applies only to its current authorized membership and records. Platform admin powers are not exposed through customer skill grants.

## 4. Scope and requirements

P0 = foundation and first Rentals proof. P1 = core marketplace development and launch-supporting features; exact launch scope is separately authorized. P2 = optional expansion. Native Artifacts infrastructure can progress independently after the upgrade and use fixture data until authorized real reads are proven. It is not a dependency for viewing or ticketing.

| Product area | Core requirement | Priority | Existing owner |
| --- | --- | --- | --- |
| Workspace | Native registration/login, onboarding, Ask MDE, history, settings, Stop/Retry, recovery | P0 | [SAN-1719](https://linear.app/amo100/issue/SAN-1719), SAN-1743 |
| Shared discovery | Query/filter, ranked cards/list, source labels, map/detail sync, saves, error/empty states | P0 | SAN-1725, SAN-1768 |
| Rentals | Budget, bedrooms, furnishing, neighborhood, amenities; compare; details; atomic viewing request | P0 | SAN-1721, [SAN-1727](https://linear.app/amo100/issue/SAN-1727), SAN-1762 |
| Rental CRM | Listings create/edit/photos/publish, leads, viewing calendar/status, scoped analytics | P0/P1 | [SAN-1728](https://linear.app/amo100/issue/SAN-1728), SAN-1769 |
| Events | Browse/date/filter, detail, organizer create/publish, real ticket tiers and inventory | P1 | [SAN-1729](https://linear.app/amo100/issue/SAN-1729) |
| Ticketing | Test checkout, signed webhook, wallet/QR, check-in, refunds and reconciliation | P1 | [SAN-1731](https://linear.app/amo100/issue/SAN-1731) |
| Local discovery | Restaurants, cafés, nightlife, attractions, neighborhoods and venue packages | P1 | [SAN-1730](https://linear.app/amo100/issue/SAN-1730), SAN-1768 |
| Reservation / venue request | Date/party/time, persisted request, partner routing, actual status; provider confirmation only when supported | P1 | [SAN-1732](https://linear.app/amo100/issue/SAN-1732) |
| Accounts / Super Admin | User bookings, profile, role-scoped CRUD and audit; administer development records | P0/P1 | SAN-1726, SAN-1760 |
| Dashboard templates | Five role-scoped operational views, shared metrics, deterministic first paint | P0/P1 | [SAN-1772](https://linear.app/amo100/issue/SAN-1772), SAN-1723 |
| Artifacts | Native reports, editing, version history, export, private sharing | P1 supporting | [SAN-1774](https://linear.app/amo100/issue/SAN-1774) |
| Saved places / trips | Collections, editable trip timeline, grounded routes and linked bookings | P1/P2 | SAN-1744, [SAN-1745](https://linear.app/amo100/issue/SAN-1745) |
| Memory / routines | User-owned preferences, scoped scheduled reports and reminders | P1/P2 | SAN-1743, SAN-1736 |
| Property investment | Actual units, comparisons, transparent calculation and inquiry; no sale checkout | P2 | [SAN-1739](https://linear.app/amo100/issue/SAN-1739) |

### Development policy (mandatory)

Build real development paths now. No commercial approval, ownership paperwork, broker certification, freshness, moderation, verification, external-candidate, publication or launch-ready flag may block development search, maps, details, viewing or bookings. Super Admin can create, import, activate, publish, update, unpublish and restore development records. Test grant/reject/revoke/restore without a commercial gating dependency. Truthful provenance, lawful media, authenticated actor/record authorization, membership, RLS, explicit transaction consent, payment integrity, audit and idempotency remain required. Development unpublish/status transitions must work; do not confuse lifecycle state with eligibility certification.

External public research may be displayed as labeled external results, not confirmed internal inventory. Offer original source for external-only rentals; an imported canonical development record can use the real MDE workflow with correct provenance and assignment. Unknown price, availability and amenities remain unknown. No false owner verification or fabricated reservation.

Public-launch certification begins only on explicit owner authorization, including rights, business eligibility, publication, availability/freshness, safety, payments and removing or isolating development behavior. A live URL, successful deploy or production environment name does not authorize launch.

## 5. System architecture and technology

```mermaid
flowchart TD
  U["Customer or authorized business user"] --> O["Native OpenBot workspace"]
  O --> I["Verified native login and business actor mapping"]
  O --> H["OpenBot operations PostgreSQL and Intelligence history"]
  I --> A["One Ask MDE and ten skills"]
  I --> P["Manual discovery and operational pages"]
  A --> M["Native Mastra adapter / supported AG-UI transport"]
  M --> S["Shared authorized MDE business services"]
  P --> S
  S --> DB["Fresh Supabase business data, RLS, RPC and pgvector"]
  S --> G["Maps / Places and public research"]
  S --> T["Stripe test checkout and verified webhooks"]
  S --> R["Typed results, scoped metrics and receipts"]
  R --> O
  R --> F["Native Artifacts (optional)"]
  F --> V["Private versioned object store and separate TLS host"]
  L["Existing MDE on Vercel"] -.->|Authorized selective import only| DB
```

| Layer | Technology and ownership |
| --- | --- |
| Frontend | Native OpenBot web app, React/TypeScript, tenant configuration, native design system and supported generative UI; keep upstream examples unchanged |
| Identity | Target native Google/Better Auth, stable issuer+subject mapping to one business profile; canonical roles/memberships verified server-side |
| Orchestration | Native OpenBot managed Mastra harness, one concierge initially, typed tools, deterministic workflows; freeze supported package baseline and test candidates in isolation |
| Agent transport | Native managed adapter and documented AG-UI bridge; no second CopilotKit runtime; verify per-run actor context |
| Business DB | Fresh Supabase PostgreSQL, CLI migrations, RLS, grants, RPC, Storage, pgvector; selective imports with reconciliation |
| Operational DB | Dedicated native OpenBot PostgreSQL and native migrations; separate from business Supabase |
| History / memory | Native OpenBot / CopilotKit Intelligence contract where configured and licensed; scoped preferences; separate Mastra checkpoints only where necessary |
| Geo and public research | Google Maps/Places/Routes, Exa, Firecrawl and supported search providers; official IDs/coordinates, attribution, field masks and quota controls |
| Payments | Stripe test mode initially, webhook signature verification, idempotent fulfillment; canonical money and entitlement records |
| Artifacts | OpenBot v1.2.7 native tools, dedicated private versioned bucket (S3/GCS/Azure supported), separate artifact origin and TLS |
| Deployment | Isolated Railway MDE workspace, private agent/business services; preserve Fintech reference volumes and legacy Vercel site |
| Testing / secrets | Existing Bun checks, Playwright real browser, Supabase DB tests, GitHub Actions, 1Password and server-side secret management |

The native backend is a released image, not editable backend source in this fork. Do not invent server routes, change generated specs to simulate an endpoint, or rely on legacy Vercel APIs. If required integration is absent, prove a supported extension or a narrow separate authenticated service and typed client. Keep the 12-month upstream API compatibility window and additive migration rules. The adapter's machine credential is not proof of a user's identity.

## 6. One assistant, ten skills, real workflows

Current skill slugs/titles come from [tenant skills.yaml](../../examples/mde/skills.yaml). They are configuration/instructions, not proof of granted business tools. Viewing and bookings currently declare empty tool lists. Tool names here are capabilities, not verified exported functions. See [PR #19](https://github.com/amoai-tech/Open-mde/pull/19) for the technical Mastra plan; do not create a competing agent backlog.

| Skill | Authorized capability | User-facing result |
| --- | --- | --- |
| rentals — Find Apartments | Scoped rental search and details | Real cards and map |
| compare — Compare Properties | Compare selected IDs and known cost/amenities | Table; optional report |
| viewing — Schedule a Viewing | Validate selection/date, consent, atomic lead + showing | Persisted request and status |
| events — Discover Events | Search, event details, prepare checkout | Actual event and ticket tier |
| restaurants — Find Restaurants | Venue search, detail, supported reservation request | Grounded result and request status |
| explore — Explore Medellín | Places, neighborhoods, attractions, routes | Sourced local discovery |
| trip — Plan a Trip | Grounded stop planning, save/update itinerary | Editable saved trip |
| investment — Property Investment | Actual projects, assumptions, inquiry | Comparison; no guaranteed returns |
| venues — Find Venues | Capacity, packages, venue inquiry | Real offers and routed request |
| bookings — My Bookings | Own bookings, tickets, appointment status and authorized changes | User-scoped receipt/history |

One initial concierge uses domain tools. Extract a specialist only if evaluations show better selection, cost or reliability. Business tools are separate role-scoped capabilities within the same workspace, not public skills. Manual pages and AI call identical services. Model-supplied identity, arbitrary SQL, broad service-role proxies and model-generated success receipts are prohibited.

### Search and action contracts

- Search inventory first. Apply requested hard filters deterministically; normalize COP amounts, price period and neighborhood; use structured fallback when semantic retrieval fails or misses valid records. Public research supplements a shortfall; never send private data or use external research to confirm internal availability.
- Return stable record IDs, source type/URL, known facts, units, coordinates when sourced, timestamps, unknown fields and supported actions. No invented geo, prices, photos, reviews, ratings or opening hours.
- Validate tool inputs and current actor scope. Use narrow reads or atomic RPCs for simple tasks; workflows only when multi-step execution/recovery is useful.
- Action receipt includes canonical ID/status, timestamp and reference to originating record. Confirmation follows authoritative persistence, not an optimistic LLM message. Retry safely using idempotency keys and reauthorize on resume. No fallback bypass after a permission denial.

## 7. Frontend experience and information architecture

These are proposed logical destinations, not claims that these exact URLs exist. Map to native OpenBot routing, workspace and extensions before adding routes. Preserve a single assistant composer and thread across discovery; business area context changes without cross-role leakage.

| Area | Main surfaces | Essential UI and actions |
| --- | --- | --- |
| Home / Ask MDE | Workspace, conversation history, suggested prompts | Ask, browse, progress, stop/retry, save, restore history |
| Explore | Shared discovery list/map/details | Filters, cards, select pin/card, sources, directions, save |
| Rentals | Rental search, detail and comparison | Price period, beds/baths, furnishings, amenities, photos, neighborhood, request viewing / original listing |
| Events | Event list/detail, checkout handoff, wallet | Date/category/tier, quantity, source, secure checkout, ticket/QR |
| Restaurants / cafés / nightlife | Local list/map, place detail | Cuisine/vibe/hours if known, price, photos, directions and supported request |
| Private venues | Packages and detail | Capacity, facilities, dates, inquiry and status |
| Trips / saved | Collections, itinerary and map | Create/edit/reorder stops, budget, conflicts, confirmed-booking links |
| My bookings | Viewings, reservations, ticket wallet | Actual status, change/cancel where supported |
| Artifacts / My reports | Native library and side viewer | Open, edit, version, export, share, revoke |
| Business | Broker, organizer, partner, Super Admin views | Deterministic tables, CRUD, metrics, scoped AI actions |
| Account | Native identity and preferences/settings | Current role, memory control, revoke/logout |

Desktop: native sidebar/navigation; main content area with conversation and result canvas, contextual detail/map panel where useful. Mobile (390px): one main focus, list/map/detail navigation or sheet, sticky composer when applicable, no three compressed columns. Support keyboard and focus restoration, readable labels, light/dark semantic tokens, explicit loading/empty/error/denied and retry states. Follow [app guidelines](../app-guidelines.md) and [design system](../design-system.md), not copied legacy amber palette or obsolete CopilotKit v1 hooks.

Prefer native core/advanced components for supported text, tables, forms, cards and charts. The baseline native catalog may not support Map, Favicon, LinkCard or Citation; verify against the pinned renderer. Build a minimal supported map/source adapter only when required. Do not promise unsupported components or substitute a decorative map for real synchronized records. Cards and map pins must derive from the same result set, and detail opens the selected ID without another model inference. Manual filters, URL/navigation and chat refinements use one state contract.

## 8. Five operational dashboards and native AI reports

Operational pages are **live deterministic views**, useful even when the model is unavailable. Artifacts are persistent, versioned report snapshots or explicitly refreshed views, not canonical business records. Both consume one authorized metric contract (SAN-1762). Reuse five templates, shared components and query invalidation, not five separate analytics services.

| Dashboard | Operational content | Example AI report | Owner |
| --- | --- | --- | --- |
| Customer | Saved listings, requests, tickets, trips, booking history | Compare three apartments and export cost sheet | SAN-1726 / SAN-1743 |
| Broker | Listings, leads by stage, viewing calendar, response times, conversion | Monthly lead-to-viewing funnel by neighborhood | SAN-1728 |
| Organizer | Events, tier inventory, orders, paid/refunded totals, attendance, check-in | Post-event attendance and net-sales report | SAN-1770 |
| Partner | Venue profile, menu/packages, requests, status and performance | Reservation trend and private-event proposal | SAN-1773 |
| Super Admin | Users/roles, inventory, transaction exceptions, marketplace metrics, platform health | Cross-market report with authorized aggregates | SAN-1726 / SAN-1772 |

Metrics contract: metric key, exact definition, owner scope, date window, time zone (America/Bogota), currency/units, count/sum grain, data timestamp, source query and version. Example: viewing conversion = distinct leads with a linked showing in the defined cohort / distinct leads in that cohort; show zero denominator as unavailable, not 0% by default. Ticket gross/net/refunds/fees must reconcile to authoritative Stripe and business records; attendance is distinct checked-in valid tickets, not tickets sold. Distinguish actual and test transactions. Enforce the same definitions across tables, charts, reports and routines. Clear scoped cache on logout/role change; requery on mutations; explicit refresh creates a new report version. No AI-invented metric or implicit public sharing of business data.

### Artifacts (SAN-1774)

| Kind | MDE application | Native export expected from v1.2.5+ |
| --- | --- | --- |
| Document | Rental comparison or concierge guide | PDF, Word, Markdown |
| Sheet | Apartment cost comparison / sales analysis | Excel, CSV |
| Dashboard | Broker conversions or organizer sales | PDF, image |
| Deck | Partner proposal or event report | PowerPoint, PDF, images |
| Diagram | Itinerary / business workflow | SVG, image, PDF |
| Sandboxed page | Interactive housing cost scenario or trip guide | HTML, PDF, image |

Dedicated storage must support actual versioning and stale-write rejection, tested by native startup probe. Configure separate artifact credentials, `ARTIFACTS_STORE`, `ARTIFACTS_BUCKET`, provider settings and `ARTIFACTS_PUBLIC_HOST`; test private access, DNS/TLS, separate origin, safe caching and package registry access for compiled pages. No version-expiration lifecycle rule unless explicitly reconciled with native retention policy and backups. Never assume generic S3-compatible storage supports all required semantics. Start with private audience, disable public links/outside invitations until authorized and tested; prevent app cookies or secrets reaching sandboxed pages. Page access to connected apps or model/data requires native consent and scoped authorization. Version restoration creates a new version; stale edits conflict, not overwrite. Verify private sharing, revocation, existing sessions, exported content and backup/restore. Native report output must not be a second booking or data write path.

## 9. Real-world user journeys

### A. First vertical proof: rent a home

```mermaid
sequenceDiagram
  actor R as Renter
  participant U as Native workspace
  participant M as Mastra / shared service
  participant D as Business Supabase
  actor B as Assigned broker
  R->>U: Furnished 2BR in Laureles under COP 3M
  U->>M: Verified actor and filters
  M->>D: Canonical scoped rental search
  D-->>M: Real matching records
  M-->>U: Typed cards, map data and sources
  R->>U: Compare and request selected viewing
  U->>M: Confirmed request and idempotency key
  M->>D: Atomic lead and showing
  D-->>M: Persisted receipt
  M-->>U: Actual request status
  B->>D: Scoped CRM read through authorized service
  D-->>B: Assigned lead and viewing
```

Acceptance: exact selected listing ID, budget/period, no invented data, map/card synchronization, one durable lead plus showing, correct assigned broker, unrelated user denied, refresh and retry preserve one outcome. If only an external source is found, show original listing and do not manufacture an internal viewing.

### B. Events and ticketing

Organizer creates/publishes a real development event with venue, dates, tier prices and capacity → attendee discovers the event → selects tier/quantity → Stripe TEST checkout → verified webhook transaction → exactly-once ticket/wallet delivery → authorized check-in → organizer sees reconciled totals. A redirect is not paid proof. Test duplicate/out-of-order webhooks, capacity conflict, cancellation/refund where supported and repeated scan.

### C. Local discovery and venue requests

Customer asks for a rooftop restaurant for six Saturday → MDE inventory plus grounded places → cards, details, actual source and map → choose place and time → consent → persist supported reservation request → partner reads assigned request → customer sees actual pending/confirmed/declined status. If no booking provider or partner path exists, offer truthful source/contact rather than fake availability.

### D. Trip, reports and repeat use

Tourist asks for a three-day Medellín plan → grounded stops and routes → review schedule/budget → save canonical trip → optionally create a private artifact guide → reopen after refresh → edit and export → share only with authorized viewer. A confirmed ticket or viewing is linked from its business record; speculative suggestions never become bookings.

### E. Business operations and account isolation

Broker logs in → listings, lead inbox and viewing schedule load without AI → updates own listing and sees fresh query data → asks for monthly conversion report → scoped metrics generate native dashboard → save/export/share privately. Super Admin can manage development records and permissions; ordinary broker cannot access another broker's records or grant admin. User B cannot open A's chat, report, file, memory or computer session.

## 10. Backend, data and workflow reliability

| Data family | Canonical owner | Requirements |
| --- | --- | --- |
| Operational workspace, grants, artifact metadata | OpenBot PostgreSQL | Native migrations only, encrypted backups, version-compatible restore |
| Conversation and preferences | Supported native history/memory | User/thread binding, correction/delete, scoped access |
| Profiles, roles, memberships | New business Supabase | Stable verified issuer+subject mapping, unique profile, revocation, no email-only linking |
| Rental inventory, leads, showings | Canonical business schema/RPCs | Real record links and provenance, atomic transaction, idempotency and assignment |
| Events, tiers, orders, tickets | Business Supabase + Stripe | Signed events, idempotent fulfillment, capacity integrity, reconciliation |
| Venues, reservations, packages | Business Supabase | Owned records, real requests/status and partner routing |
| Saved items, trips, stops | Business Supabase | User-owned canonical links, no duplicate saved items on retry |
| Artifact content and versions | Dedicated object store | Native ACL/version contract, separate host, backup and revocation |
| Agent checkpoints | Private Mastra persistence if needed | Minimal scoped workflow state; no duplicate transcript store |

Proposed contracts, not schema claims: inspect inventory/DDL, generated types, RLS, grants, constraints, indexes, storage and RPCs in SAN-1759/SAN-1761 before adding tables. Use Supabase CLI for business migrations, not OpenBot's migration runner. Reconcile IDs, source URLs and lawful media during selective import; validate counts, referential integrity and rollback on a disposable target. Never copy auth credentials or private records indiscriminately.

For each write: authenticate and authorize server-side → validate payload and current membership → resolve canonical record → verify consent as required → transaction/idempotency → commit/read receipt → invalidate correct UI scope → audit sanitized outcome. Transaction failure leaves no half-created lead, ticket or reservation. Retries do not create new records; concurrent conflicts return useful errors. Keep provider credentials and service keys out of browser/model/tool output.

## 11. Delivery sequence and dependencies

Linear owns live status, exact dependencies and implementation acceptance. These phases describe product order, not new issues or promised dates.

| Phase | Existing owner / dependency | Outcome |
| --- | --- | --- |
| A — Foundation | SAN-1716 / PR #18; SAN-1717; SAN-1758/1759; PR #7 policy reconciliation | v1.2.7 isolated boot/upgrade/restore, retained tenant, database inventory |
| B — Identity and agent | SAN-1760 / #13, SAN-1719, SAN-1761, SAN-1741, SAN-1742, SAN-1720 / #19 | One identity, separate stores, verified per-run actor, compatible Mastra |
| C — Rentals proof | SAN-1762, SAN-1721, SAN-1725, SAN-1768, SAN-1727/1728/1769 | Complete renter-to-broker transaction and native manual/AI views |
| D — Core expansion | SAN-1729/1731, SAN-1730/1732, SAN-1726, SAN-1770/1773 | Events payment/ticketing, local discovery/request and business operations |
| E — Shared value | SAN-1772/1723, SAN-1774, SAN-1743/1744/1745, SAN-1736 | Role dashboards, reports, memory, saved/trips and routines; artifact infrastructure can prepare in parallel after A |
| F — Expansion / certification | SAN-1739, relevant parity/QA tasks and explicit owner authorization | Optional investment; public-launch certification only when requested |

Mastra version choice: PR #19 reports upstream v1.2.7 harness resolves Core 1.82.0, while SAN-1741 targets clean 1.86 runtime. Use pinned baseline as control, then verify candidate with actual compatible dependencies, actor propagation and regression tests before adoption. Do not force version upgrades or duplicate runtimes. No mandatory intermediate-release installations assumed until pinned upgrade policy and restoration are verified.

## 12. Acceptance and release evidence

All criteria are requirements pending current exact-head implementation/runtime proof, not assertions of completion.

| ID | Test / measurable result |
| --- | --- |
| PRD-01 | Isolated v1.2.7 fresh boot and migration from v1.2.2, exact source/image recorded, backup restored; Fintech and legacy unchanged |
| PRD-02 | Tenant reseed creates exactly one Ask MDE and ten shared customer skills, without duplicate bots/skills |
| PRD-03 | Two independent real users sign in, switch allowed business context, refresh/restart; unauthorized role/access and revoked sessions denied |
| PRD-04 | Furnished 2BR Laureles under COP 3M query returns only matching known canonical results; budget refinement, map and selected detail agree; external/unknown truth preserved |
| PRD-05 | Manual and AI viewing requests share canonical atomic service; repeated same intent/idempotency token persists one lead and one showing; correct broker sees it, outsiders cannot |
| PRD-06 | Authorized Super Admin creates, imports, activates, publishes, updates, unpublishes/restores development records without commercial gates; unrelated users denied |
| PRD-07 | Real Stripe TEST flow and duplicate webhook produce one paid order and exact purchased ticket count; wallet, scanner and dashboard reconcile |
| PRD-08 | Local discovery provenance and map pins match result data; one supported request persists and is visible to the correct partner; no fake confirmed booking |
| PRD-09 | Five dashboards load from scoped canonical data without AI, reconcile metrics, refresh after mutation and show empty/denial states |
| PRD-10 | Native artifacts create at least document/dashboard/sheet/page from authorized data; verify exports, version restore, conflict, private sharing, revocation and unrelated-user denial |
| PRD-11 | Saved items, trip stops, history and memory survive restart; isolated access and user correction/deletion tested |
| PRD-12 | Real browser journeys at desktop and 390px, keyboard and light/dark; Stop/Retry, interrupted workflow recovery, provider failure and no duplicate effects |
| PRD-13 | Scoped scheduled report uses same metric query and current membership at run time; no duplicates after retry, revoke/delete stops future execution |
| PRD-14 | Railway exact deployed commit, health/logs and browser/API/DB proof; rollback rehearsed on isolated copy, no destructive legacy changes |

Evidence for implementation: exact commit, PR and Linear owner, commands/output, environment and version, browser screenshots, sanitized DB receipts, negative tests and actual observed results. Run focused tests, repository format/lint/types, DB/RLS/grants/RPC tests, Docker build and runtime smoke, Playwright desktop/mobile and CI; use actual package scripts from checkout and existing [development guide](../development.md). Legacy `npm run floor` is only for legacy changes where applicable. A merged doc, passing CI or healthy URL does not prove the above business journeys. This documentation PR requires links, Markdown/Mermaid and consistency review, not live deployment.

## 13. Risks, decisions and exclusions

| Risk or open decision | Mitigation / owner |
| --- | --- |
| Conflicting identity and existing-vs-fresh Supabase rules | Reconcile PR #7 and SAN-1757/1760/1719 before activation; no identity change by documentation alone |
| Draft upstream branch may remove MDE work | Reconcile #18 with current main, pinned manifest, generated files and isolated backup/restore |
| Unsupported map or actor extension | Verify native contract; minimal adapter, no imaginary APIs or generic privileged proxy |
| Provider or semantic search failure | Structured fallback, typed failures, sources, quota and regression evaluation |
| Report permission leakage or stale values | Private default, native ACL tests, metric definitions and explicit refresh, dedicated artifact origin |
| Storage versioning or revocation incompatibility | Provider probe, versioned backup, session/revoke tests (including unreleased vs released distinctions) |
| Duplicate transactions or payment errors | Atomic RPCs, idempotency, signed webhooks, retry and reconciliation tests |
| Overbuilding new agents or dashboard engines | Start with one assistant, shared tools, five templates and native reports |
| Legacy data import and launch confusion | Preserve legacy, authorized selective import, label development records, separate public-launch authorization |

Advanced/post-MVP candidates: deeper neighborhood intelligence, sponsor CRM and proposals, advanced analytics, automated marketing drafts, multichannel delivery, investment tools and more specialized agents. No autonomous external messaging, marketing spend, sale closing or unapproved migration is required for MVP.

## 14. References and document ownership

**Product source materials:** historical MDE PRDs for real estate, events, venues, maps, trips, AI dashboard, design, sitemap and MVP supplied by the owner. Reused product journeys and data boundaries, not their old CopilotKit v1 runtime, dated readiness scores, frozen launch gates, obsolete routes or duplicated agent orchestration. Recent owner-supplied v1.2.7 upgrade/dashboard notes informed artifact/report scope; checked selected decisions against live GitHub and Linear.

**Repository guidance:** [AGENTS.md](../../AGENTS.md), [tenant README](../../examples/mde/README.md), [native configuration](../configuration.md), [API and migrations](../api-and-migrations.md), [app guidelines](../app-guidelines.md), [design system](../design-system.md), [upstream upgrades](../upstream-upgrades.md), [development](../development.md), [developer skills](../../.claude/skills/INDEX.md).

**Official references (implementation contracts to verify against pinned versions):**

| Reference | Use |
| --- | --- |
| [OpenBot v1.2.7](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.7) / [tagged changelog](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/CHANGELOG.md) | Pin exact release, review migration and feature boundaries |
| [Release comparison](https://github.com/CopilotKit/OpenBot/compare/v1.2.2...v1.2.7) / [release policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/release-policy.json) | Audit upgrade compatibility and rollback requirements |
| [Deployment](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/deployment.md) / [configuration](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/configuration.md) | Native tenant, artifact storage and secure host configuration |
| [Agent frameworks](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/agent-frameworks.md) / [Mastra harness](https://github.com/CopilotKit/OpenBot/tree/v1.2.7/agent-mastra) | Confirm adapter, supported transport and package lock |
| [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) / [CLI migrations](https://supabase.com/docs/guides/deployment/database-migrations) | Canonical DB access, isolation and migration tests |
| [Google Places](https://developers.google.com/maps/documentation/places/web-service/overview) | Sourced places, field masks and attribution |
| [Stripe webhooks](https://docs.stripe.com/webhooks) | Signature validation, idempotency and fulfillment |
| [S3 Versioning](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html) | Verify object history and provider semantics |
| [Playwright](https://playwright.dev/docs/intro) | Real browser and negative-path acceptance |

This file owns **what** MDE should deliver and acceptance outcomes. A separate implementation plan owns **how** and a roadmap owns **when/order**; Linear owns live execution. Existing technical PRs remain authoritative for detailed contracts after review and merge. This PRD does not change code, database, runtime, secrets, provider configuration or launch authorization.
