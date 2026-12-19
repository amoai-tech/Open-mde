# MDE AI — Product Requirements Document (PRD)

**Updated:** 2026-12-18 · **Revision:** expanded product specification · **Status:** proposed product baseline, prelaunch development · **Target:** the OpenBot version pinned in `examples/mde/Dockerfile` (v1.2.22 on 18 Dec 2026; hosted proof pending). See the [delivery plan review](platform/delivery-plan-review.md).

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

### Product principles and success measures

- Answer first: useful grounded results before optional reports or elaborate analysis. Explain why a result matches; distinguish a known mismatch from missing information.
- Browse without AI: deterministic search, details, accounts and business actions remain usable when the model fails.
- One workspace and one business record: native navigation, assistant and role context; every authorized write updates the same canonical data.
- Medellín first: use COP, explicit monthly/nightly price periods, America/Bogota date/time, clear local neighborhood names, and English/Spanish customer-facing copy. Preserve provider names and source-language facts; never silently translate legal or payment terms.
- Trust and accessibility: show provenance, unknowns, actual status and actionable errors; support keyboard, responsive web and both native themes.

Product outcome measures (proposed, not observed): discovery-to-detail rate, detail-to-request rate, completed viewing rate, paid-ticket checkout conversion, reservation response time, repeat use and business retention. Instrument privacy-minimized events with stable operation IDs and a defined denominator; never count suggested or failed actions as completed. Establish a baseline before choosing commercial targets.

### Business model hypotheses (not implementation commitments)

| Domain | Potential value / revenue | Validation before expanding |
| --- | --- | --- |
| Rentals | Broker CRM subscription or qualified lead service | Real lead quality, viewing completion, broker adoption |
| Events | Ticketing service fee | Paid-order conversion, reconciliation, refunds and organizer retention |
| Local venues | Partner subscription, supported reservation or qualified inquiry service | Partner response and completed requests |
| Private events | Qualified venue inquiries or booking commission | Accepted proposals and actual confirmed bookings |
| Reports / concierge | Premium planning or business analytics | Repeat usage and willingness to pay |
| Investment | Developer subscription or qualified inquiries | Sourced project data and qualified interest; no guaranteed return |

Do not introduce monetization gates, subscriptions, automatic charges, advertising spend or new payment flows just to validate these hypotheses. Stripe test ticketing is the initial payment slice; business pricing and public commercial terms require a separate owner decision.

## 2. Current baseline and decisions requiring reconciliation

Verified source baseline refreshed December 1, 2026 (Medellín time); not runtime certification. The original Fintech-derived tenant at v1.2.2 provided a synthetic chat and ten configured skills. PR #18 merged (v1.2.7); main now pins v1.2.22 (see `examples/mde/Dockerfile`). Verify the exact deployed revision, reseed, real sign-in and business workflows; a merged source upgrade is not hosted readiness.

| Decision / durable reference | Product implication |
| --- | --- |
| [Tenant README](../../examples/mde/README.md), [#1](https://github.com/amoai-tech/Open-mde/pull/1), [#18](https://github.com/amoai-tech/Open-mde/pull/18) | Retain tenant and native features; prove isolated upgrade/reseed/restore |
| [#3](https://github.com/amoai-tech/Open-mde/pull/3), [#7](https://github.com/amoai-tech/Open-mde/pull/7) | Treat superseded legacy-target migrations as reference only; follow the merged identity/database policy in #7 and verify integration |
| [#12](https://github.com/amoai-tech/Open-mde/pull/12), [#13](https://github.com/amoai-tech/Open-mde/pull/13), [#14](https://github.com/amoai-tech/Open-mde/pull/14) | Preserve security baseline and consolidated identity implementation; prove current membership and independent users |
| [#11](https://github.com/amoai-tech/Open-mde/pull/11), [#16](https://github.com/amoai-tech/Open-mde/pull/16), [#17](https://github.com/amoai-tech/Open-mde/pull/17) | Reuse dependency inventory, rental and neighborhood data contracts; reconcile IDs and media |
| [Mastra plan](mastra-plan.md) | Merged technical Mastra companion; verify installed harness and actor transport |
| [#5](https://github.com/amoai-tech/Open-mde/pull/5), [#8](https://github.com/amoai-tech/Open-mde/pull/8), [#15](https://github.com/amoai-tech/Open-mde/pull/15) | Reuse engineering guidance, testing and CI fixes; preserve upstream compatibility |

Live PR/issue statuses, exact-head evidence and dependency changes belong in Linear and the roadmap, not this stable requirements document. Reconcile historical Rentals proof against the accepted architecture and require current real signed-in acceptance in SAN-1721/1762/1727. A merged plan is not a completed feature; do not reopen or duplicate tasks based on status alone.

**Identity and database decision (target architecture; runtime proof pending):** PR #7 is now merged and current main [AGENTS.md](https://github.com/amoai-tech/Open-mde/blob/main/AGENTS.md) explicitly specifies native OpenBot Google/Better Auth, verified issuer + subject mapped to one stable profile UUID in the fresh MDE business Supabase, and separate native operational PostgreSQL. This agrees with [SAN-1757](https://linear.app/amo100/issue/SAN-1757), [SAN-1760](https://linear.app/amo100/issue/SAN-1760) and [SAN-1719](https://linear.app/amo100/issue/SAN-1719). This documentation branch incorporates the merged identity policy; check current main again before implementation. All fresh-Supabase ownership and native identity references below describe the agreed target, not a second active authority or verified runtime. Verify the actual session mapping, current membership, provisioning, migration and isolation under those tasks before activating private customer data. Preserve legacy MDE independently until explicitly authorized cutover; no email-only linking, parallel customer login or indiscriminate copying of private accounts.

### Upstream release value

| Release | Product implications |
| --- | --- |
| v1.2.3 | Progress and tool-stream reliability; test long-running actions |
| v1.2.4 | Image generation, request limits, queue/performance and audit improvements; verify provider access |
| v1.2.5 | Native Artifacts: documents, decks, sheets, dashboards, diagrams and sandboxed pages; versioning, export and sharing |
| v1.2.6 | Existing app session artifact access, permission errors, conversation scroll, abandoned waits; Cloud-specific account lifecycle corrections |
| v1.2.7 (historical) | Hosted Desktop sign-in recovery and refusal diagnostics; no additional migrations over v1.2.5 |

Historical (1 December 2026): the latest published tag was v1.2.7. The pinned version is set in `examples/mde/Dockerfile`, and the [upgrade plan](platform/openbot-upgrade-plan.md) covers newer tags. Do not use unreleased main as a release; its additional app OAuth scope and artifact-events socket changes are not v1.2.7 features. In particular, test Desktop revocation behavior rather than assuming the unreleased socket fix is present. No assumption that Cloud-specific fixes apply unchanged to self-hosted Railway.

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

### Role and permission matrix

A person can belong to multiple businesses only through verified current membership. The role and selected business are validated on every privileged read/write. No self-assignment of admin or business roles.

| Capability | Customer | Broker | Organizer | Venue partner | Super Admin |
| --- | --- | --- | --- | --- | --- |
| Discover, compare, save, request | Own | Own customer context | Own customer context | Own customer context | Own customer context |
| Personal chat, memory, files and reports | Own only | Own only | Own only | Own only | Own only; no blanket private-content access |
| Manage listings, photos, rental leads/showings | Own request status | Authorized business inventory and assigned leads | No | No | Authorized platform administration |
| Create events, manage tiers/orders/check-in | Own ticket/status | No | Authorized events | No unless separately authorized | Authorized platform administration |
| Manage venue profile, packages and requests | Own request status | No | No unless separately authorized | Authorized venue | Authorized platform administration |
| Metrics and exports | Own data | Scoped rental business | Scoped event business | Scoped venue business | Authorized marketplace aggregates |
| Roles, grants, integrations, bots and skills | Personal settings only | Personal settings only | Personal settings only | Personal settings only | Audited platform administration |

Business roles never imply access to another user's personal content or unrelated business records. Role revocation must stop future access, including cached views, tool runs, routines and report sharing. Native administrator controls are reused where available; MDE business-role grants remain canonical and server validated.

## 4. Scope and requirements

P0 = foundation and first Rentals proof. P1 = core marketplace development and launch-supporting features; exact launch scope is separately authorized. P2 = optional expansion. Native Artifacts infrastructure can progress independently after the upgrade and use fixture data until authorized real reads are proven. It is not a dependency for viewing or ticketing.

| Product area | Core requirement | Priority | Existing owner |
| --- | --- | --- | --- |
| Workspace | Native registration/login, onboarding, Ask MDE, history, settings, Stop/Retry, recovery | P0 | [SAN-1719](https://linear.app/amo100/issue/SAN-1719), SAN-1722, SAN-1743 |
| Shared discovery | Query/filter, ranked cards/list, source labels, map/detail sync, saves, error/empty states | P0 | SAN-1725, SAN-1768; SAN-1765 semantic ranking enhancement, not structured-search prerequisite |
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
| Memory and continuity | User-owned preferences, history, corrections and saved context | P1 | SAN-1743; native memory contract |
| Routines / goals / check-ins | Opt-in scheduled reports and alerts | P2 / Post-MVP | SAN-1736 (advanced; SAN-1735 dependency) |
| Channels / agent collaboration | Authorized native channels and specialist collaboration only when justified | P2 / Post-MVP candidate | SAN-1735; verify existing channel owner before work |
| Property investment | Actual units, comparisons, transparent calculation and inquiry; no sale checkout | P2 | [SAN-1739](https://linear.app/amo100/issue/SAN-1739) |

### MVP development slice and launch classification

The first engineering milestone is a fully working renter-to-broker journey, not a public release. It is intentionally smaller than the complete marketplace. Build each feature in development without commercial gates, using real persisted records and test-mode payments where applicable.

| Classification | Proposed scope and evidence |
| --- | --- |
| Launch Blocker (for proposed Rentals-first launch scope) | Pinned isolated workspace, one login, one Ask MDE, authorized business services, real Rentals discovery/detail/map/compare, viewing receipt, assigned broker CRM, minimal account/admin, data isolation, reliable rollback and browser/API/DB proof |
| Launch Supporting | Native reports, broader dashboards, saved-place UX, Explore and personalization; useful but do not block initial Rentals development |
| Core expansion (P1; launch classification depends on owner scope) | Events + Stripe test ticketing, restaurants and private-venue requests, organizer and partner operations; each requires its own real journey evidence |
| Post-MVP | Investment, advanced trips, specialist agent collaboration, native routines/goals/check-ins, WhatsApp or other new messaging channels; no separate scheduler or runtime |
| Complete | Only requirements with current accepted evidence for the target deployment; not assigned by this PRD |
| Removed/Obsolete | Legacy page-specific chatbots, duplicate UI/agent runtimes, obsolete legacy routes, commercial development gates and duplicated business services |

Map to existing MVP_MDE labels during roadmap review; no Linear label changes or public launch authorization are implied. Core expansion can proceed while independent foundation and QA work runs. Explicit launch certification is separate from development readiness.

### Native OpenBot capability matrix

Evidence refers to the checked baseline architecture/configuration, not a claim that every feature is active in MDE. Recheck against the reconciled deployment of the pinned version before assigning implementation.

| Capability | Reuse decision | MDE outcome / proof |
| --- | --- | --- |
| Workspace, sidebar, settings, onboarding | Reuse/configure | Branded workspace, single navigation and session |
| Chat, thread history, progress, Stop/Retry | Reuse | Resume a search after refresh/restart; safe interruption |
| Bots and skills | Configure | One stable Ask MDE and ten customer skills; reseed without duplicates |
| Apps, integrations and grants | Configure supported apps | Scoped Maps/search/business tools; revoke and audit |
| Intelligence memory/history | Reuse when entitled | Remember and correct a preference, no cross-user leakage |
| Channels | Reuse supported native channel model | Authorized personal conversations; external messaging is optional and consent-based |
| Computer/browser and files | Reuse only with proven isolation | User-specific research, no shared credential or workspace leakage; otherwise disabled |
| Routines, goals and check-ins | Reuse native, Post-MVP | Scheduled scoped broker report, pause/revoke; no second scheduler |
| Artifacts and native sharing | Configure v1.2.5+ | Versioned report, export and permission-scoped sharing |
| Image generation | Optional v1.2.4+ provider capability | Clearly labeled promotional concepts, never fabricated listing photos |
| Generative UI | Reuse supported OPENBOT_UI | Native typed cards/forms/tables/charts where supported |
| Maps and source navigation | Minimal domain adaptation | Actual record pin, safe source links, list fallback |
| Discovery, domain CRUD and transactions | Adapt proven business logic | Shared authorized service, not another agent/runtime |
| Operational dashboards | Adapt five reusable native templates | Deterministic first paint and optional AI explanations |

Native availability, provider entitlement, app grants, user isolation and the supported extension interface must be verified separately. No feature is enabled merely because a skill mentions it.

### Development policy (mandatory)

Build real development paths now. No commercial approval, ownership paperwork, broker certification, freshness, moderation, verification, publication or launch-ready flag may block development search, maps, details, viewing or bookings for canonical development records. An external-candidate provenance flag alone must not block discovery or a valid canonical transaction. Super Admin can create, import, activate, publish, update, unpublish and restore development records. Test grant/reject/revoke/restore without a commercial gating dependency. Truthful provenance, lawful media, authenticated actor/record authorization, membership, RLS, explicit transaction consent, payment integrity, audit and idempotency remain required. Development unpublish/status transitions must work; do not confuse lifecycle state with eligibility certification.

External public research may be displayed as labeled external results, not confirmed internal inventory. For external-only rentals, offer the original source; never expose an internal viewing action or create a lead/showing without a canonical MDE listing and actual authorized broker assignment. An imported external candidate that has a real canonical record, truthful provenance and correct assignment can use the MDE workflow regardless of commercial eligibility flags. For other bookings, require a canonical target and supported authorized transaction path; public research alone cannot confirm availability. These are transaction integrity requirements, not deferred business approval gates. Unknown price, availability and amenities remain unknown. No false owner verification or fabricated reservation.

Public-launch certification begins only on explicit owner authorization, including rights, business eligibility, publication, availability/freshness, safety, payments and removing or isolating development behavior. A live URL, successful deploy or production environment name does not authorize launch.

## 5. System architecture and technology

```mermaid
flowchart TD
  U["Customer or authorized business user"] --> O["Native OpenBot workspace"]
  O --> I["Target native login and verified actor mapping - SAN-1760 proof pending"]
  O --> H["OpenBot operations PostgreSQL and Intelligence history"]
  I --> A["One Ask MDE and ten skills"]
  I --> P["Manual discovery and operational pages"]
  A --> M["Native Mastra adapter / supported AG-UI transport"]
  M --> S["Shared authorized MDE business services"]
  P --> S
  S --> DB["Target fresh Supabase business data - SAN-1757 integration pending"]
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
| Frontend | Native OpenBot web app (React/Vite/TypeScript), existing router and query client, tenant configuration, native design system and supported generative UI; keep upstream examples unchanged |
| Identity | Agreed target per merged PR #7 / SAN-1757: native Google/Better Auth, stable issuer+subject mapping to one business profile; SAN-1760/1719 runtime verification pending; roles/memberships validated server-side |
| Orchestration | Native OpenBot managed Mastra harness, one concierge initially, typed tools, deterministic workflows; freeze supported package baseline and test candidates in isolation |
| Agent transport | Native managed adapter and documented AG-UI bridge; no second CopilotKit runtime; verify per-run actor context |
| Business DB | Agreed target per merged PR #7 / SAN-1757, integration pending: fresh Supabase PostgreSQL, CLI migrations, RLS, grants, RPC, Storage, pgvector; selective imports with reconciliation |
| Operational DB | Dedicated native OpenBot PostgreSQL and native migrations; separate from business Supabase |
| History / memory | Native OpenBot / CopilotKit Intelligence contract where configured and licensed; scoped preferences; separate Mastra checkpoints only where necessary |
| Geo and public research | Google Maps/Places/Routes, Exa, Firecrawl and supported search providers; official IDs/coordinates, attribution, field masks and quota controls |
| Payments | Stripe test mode initially, webhook signature verification, idempotent fulfillment; canonical money and entitlement records |
| Artifacts | OpenBot native tools (introduced in v1.2.5), dedicated private versioned bucket (S3/GCS/Azure supported), separate artifact origin and TLS |
| Deployment | Isolated Railway MDE workspace, private agent/business services; preserve Fintech reference volumes and legacy Vercel site |
| Testing / secrets | Existing Bun checks, Playwright real browser, Supabase DB tests, GitHub Actions, 1Password and server-side secret management |

The native backend is a released image, not editable backend source in this fork. Do not invent server routes, change generated specs to simulate an endpoint, or rely on legacy Vercel APIs. If required integration is absent, prove a supported extension or a narrow separate authenticated service and typed client. Keep the 12-month upstream API compatibility window and additive migration rules. The adapter's machine credential is not proof of a user's identity.

## 6. One assistant, ten skills, real workflows

Current skill slugs/titles come from [tenant skills.yaml](../../examples/mde/skills.yaml). They are configuration/instructions, not proof of granted business tools. Viewing and bookings currently declare empty tool lists. Tool names here are capabilities, not verified exported functions. See the merged [Mastra plan](mastra-plan.md); do not create a competing agent backlog.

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

### Workflow capabilities and recovery contracts

Use deterministic domain services for reads and writes; the concierge chooses from explicitly granted tools. A tool name below is a product capability, not an invented SDK method. Use a specialist only when measured routing, accuracy or cost warrants it.

| Operation | Inputs / checks | Authoritative output | Failure / retry |
| --- | --- | --- | --- |
| Search / compare | Filters, stable selected IDs, price period, provenance | Ranked real records, typed comparisons and unknowns | Structured fallback on vector/provider failure; no invented results |
| Request viewing | Listing, contact/time, consent, current actor and broker assignment | Atomic lead + showing receipt | Invalid date/record: explain; conflict: re-read; same intent: one result |
| Manage listing / event / venue | Verified business scope, validated fields and media | Updated record and current status | Field errors retain input; stale edit conflicts; audit |
| Purchase ticket | Event/tier, quantity, capacity, reviewed total, test checkout | Signed webhook creates paid order and exact tickets | Redirect stays pending until verified; replay and reconcile |
| Request reservation / proposal | Place, date/time, party, contact and consent | Assigned request with actual status | Unsupported provider: contact/source; no fake booking |
| Save trip or place | Verified owner, ordered stops/IDs | Durable collection or itinerary | Retry deduplicates; route failure does not erase saved stops |
| Read metrics / generate report | Scope, period, definitions and allowed fields | Deterministic aggregates; optional versioned artifact | Missing data labeled; artifact failure leaves operational data intact |
| Scheduled report (advanced) | Opt-in, schedule/timezone, current scope at execution | Private report/authorized delivery | No duplicate sends; revoke/pause stops future runs |

```mermaid
flowchart TD
  A["Ask MDE or manual action"] --> B["Resolve intent and verified actor"]
  B --> C{"Operation"}
  C --> D["Read / search"]
  C --> E["Review and authorize write"]
  C --> F["Read scoped metrics"]
  D --> G["Grounded results and sources"]
  E --> H["Canonical atomic service"]
  H --> I["Persisted receipt or typed failure"]
  F --> J["Deterministic metric response"]
  J --> K["Optional native Artifact"]
  G --> L["Native workspace"]
  I --> L
  J --> L
  K --> L
```

The manual action path is deterministic, not an instruction to call the model. Never generate a success receipt before persistence. For external irreversible actions show the actual target, cost and effect; explicit user consent is not a commercial approval gate.

### Personalization, memory and communication

| Feature | Core behavior | Example / privacy |
| --- | --- | --- |
| Conversation continuity | Native thread restoration and selected discovery context | Continue Laureles search after restart; do not replay a mutation |
| Preferences | User-owned explicit correction/removal and source/recency | Remember furnished apartments; a new unfurnished request overrides the old preference |
| Saved items | Canonical user-owned IDs and collections | Save apartment and café; refresh restores, retry does not duplicate |
| Notifications | Persisted in-app status first; optional authorized delivery | Viewing requested, ticket paid, partner replies; no unsolicited messaging |
| Channels (advanced) | Verify external connector and per-user binding, opt-in/out and delivery status | WhatsApp may notify a user of their own booking only after supported integration proof |
| Routines (advanced) | Native scheduling, timezone, scope check at runtime, pause/delete | Monday report from real prior-week metrics |

Separate transient chat context, long-lived preferences, canonical bookings and operational audit retention. Clearing a preference is not deletion of a paid order or required audit record. Expose actual supported memory correction/deletion behavior, do not promise blanket removal where retention or backups differ.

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

Desktop (1440px): native sidebar/navigation; main content area with conversation and result canvas, contextual detail/map panel where useful. Tablet (768px): collapse secondary panels into native navigation or sheets, preserve filters and selected record. Mobile web (390px): one main focus, list/map/detail navigation or sheet, sticky composer when applicable, no three compressed columns. Support keyboard and focus restoration, readable labels, light/dark semantic tokens, explicit loading/empty/error/denied and retry states. Follow [app guidelines](../app-guidelines.md) and [design system](../design-system.md), not copied legacy amber palette or obsolete CopilotKit v1 hooks.

Prefer native core/advanced components for supported text, tables, forms, cards and charts. The baseline native catalog may not support Map, Favicon, LinkCard or Citation; verify against the pinned renderer. Build a minimal supported map/source adapter only when required. Do not promise unsupported components or substitute a decorative map for real synchronized records. Cards and map pins must derive from the same result set, and detail opens the selected ID without another model inference. Manual filters, URL/navigation and chat refinements use one state contract.

### Proposed sitemap and page ownership

Logical destinations only; verify the native router and reuse shared workspace shell (SAN-1722), shared discovery (SAN-1725), templates (SAN-1723) and map/media (SAN-1768). No duplicate legacy Next.js routes. Native phone app is not a full marketplace clone; responsive web is the initial target.

| Navigation group | Pages / subpages | Access / scope |
| --- | --- | --- |
| Discover | Ask MDE Home, Rentals search/detail/compare, Events list/detail/checkout, Restaurants, Cafés, Nightlife, Private Venues, Explore; Investment (advanced) | Customer discovery and permitted public-source data |
| My Workspace | Bookings, tickets/wallet, saved places, trips/itinerary, native Artifacts, conversation history | Current user's records |
| Business | Broker CRM and listing editor; organizer event/ticket management; restaurant/venue profile and packages; respective analytics | Current authorized business membership |
| Super Admin | Users/roles, marketplace records, transaction exceptions, bots/skills, apps/integrations, audit and platform health | Verified admin; audited actions |
| Settings | Profile, preferences/memory, connections, channels, routines | Native settings and current grants; advanced features only when enabled |

### Discovery page requirements

All lists show actual result count, loading, empty, partial-source, unavailable and error states. Keep hard filters explicit; allow reset, refine, sort, selection and stable back navigation. Use source-aware trusted media, not generated property photos. When a record lacks coordinates, show it in the list without a fabricated pin.

| Page | Filters / ordering | Card and detail content | Primary actions |
| --- | --- | --- | --- |
| Rentals | Neighborhood, max/min COP, price period, beds/baths, furnishing, amenities, sort | Price, period, photos, location, amenities/unknowns, source, listing ID; compare selected records | Save, compare, request viewing or original listing |
| Events | Date window, category, venue, tier price, location | Start/end timezone, venue, images, tier/price and actual capacity/status | Save, select tier and quantity, checkout |
| Restaurants | Cuisine, location, price, atmosphere, known hours | Place name, address, source, menu if available, price/hours provenance | Directions, save, supported reservation |
| Cafés | Location, verified Wi-Fi/workspace attributes, hours | Source, address, photos, known amenities | Save, directions |
| Nightlife | Location, music/vibe, event/date, known hours | Venue/event distinction, source and known price/hours | Discover, directions, supported request |
| Private venues | Capacity, date, budget, facilities | Packages, known capacity, price basis, media/source | Request proposal / inquiry |
| Explore | Interest, area, distance where known | Place, description, location, source, known hours | Save, add to trip, directions |
| Investment (advanced) | Project type, location, price range | Actual project/unit, source/date, assumptions and unknowns | Compare, consultation/inquiry |
| Trips | Dates, interests, budget, travel preferences | Ordered stops, route, timings, conflicts and source | Save/edit/reorder, optional report, link existing bookings |

Illustrative Rentals desktop experience:

```text
Native sidebar | Search results and filter chips | Grounded map / selected detail
               | Cards, price and source          | Same selected listing ID
               | One Ask MDE composer            | No second inference for detail
```

Tablet and phone web show a single focused list/map/detail surface with safe back navigation; retain selection and composer state. Native configuration screens use PageShell/PageSection/PageRows/Item and semantic tokens; discovery canvases may need a justified layout variation. No custom color palette or duplicate primitive set. See [native layout skill](../../.claude/skills/openbot-screen-layout/SKILL.md).

### UI component requirements and fallback

These are product needs, not a promise that each named component is registered under that name. The checked [baseline renderer](../../app/src/lib/copilot/a2ui.ts) extends standardUI with explicit omissions, Code/Markdown/TextField overrides and Breakdown. Inspect the target catalog, props, writable fields and grants before use. Deterministic pages use native primitives and typed data; model-authored surfaces use only supported OPENBOT_UI or a narrowly granted domain component.

| UI need | Reuse strategy / example |
| --- | --- |
| Text, Markdown, status, progress | Native replies and supported primitives; explain match/unknown, show real execution state |
| Cards and trusted image groups | Supported cards/media; rental/event/place result; missing photo placeholder |
| Tables and charts | Supported catalog or native deterministic tables/charts; rental comparison, real sales |
| Form fields and action controls | Supported inputs and native form/action validation; date, party size, consent |
| Tabs, calendars, dialogs/sheets | Native deterministic navigation/controls; booking review and viewing calendar; verify model catalog separately |
| Map | SAN-1768 minimal grounded adapter; honest list fallback; no fake pin |
| Source links and citations | Safe explicit source display; do not globally enable Favicon/LinkCard/Citation omissions |
| Artifact viewer | Native v1.2.5+ library/viewer and export controls, verified permissions |

Model output cannot supply trusted identity, arbitrary navigation destinations, executable HTML or confirmation of a write. Validate action IDs and values server-side, handle stale surfaces, and preserve keyboard focus. Use shared filters and selection state across manual and AI surfaces.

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

### Dashboard page and action requirements

| Dashboard | Pages and deterministic controls | Metrics / optional AI actions |
| --- | --- | --- |
| Customer | Overview, saved items, bookings, wallet, trips, reports; open/cancel/change only when supported | Own request/ticket status; compare saved rentals or explain next step |
| Broker | Overview, listings, editor/media, lead inbox, viewing calendar, analytics; create/edit/publish development inventory, update assigned lead/showing | Listing counts by state, distinct leads, scheduled/completed viewings, response time; explain conversion or generate report |
| Organizer | Event list/editor, ticket tiers, inventory, orders, attendees, scanner/check-in, refunds, analytics | Orders, sold/remaining tickets, paid/refunded/net totals, valid distinct check-ins; event report |
| Partner | Profile, menus, packages, requests, status and analytics; edit own offerings, accept/decline supported requests | Requests by state, response time, confirmed requests; proposal or trend report |
| Super Admin | Users and roles, tenant/bot/skill/app/channel controls, all authorized business inventories, transaction exceptions, audit and health | Scoped counts, exceptions, failures, queue/health and marketplace aggregates; investigate anomalies |

Each dashboard has date/scope filters, definitions and updated-at time; loading/empty/error/denied states; pagination when needed; accessible table and export; query invalidation after actual writes. A failed AI explanation never hides the operational table.

### Super Admin functional requirements

Reuse native platform administration, adding only missing MDE business controls. Admin can create/import/activate/publish/update/unpublish/restore development inventory across rentals, events and venues; manage authorized user roles/memberships; configure bots, skills, apps, channels and integrations using native grants; inspect/retry supported failed operations with the same idempotent service; inspect sanitized audit and health. Separate record lifecycle from commercial eligibility. Explicit business-role changes and sensitive operations require verified admin, validated fields and audit, never model-supplied role authority. No blanket personal chat, credentials or report access. Admin dashboard must not depend on AI.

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

### Report Center product requirements

Use native Artifacts as the report center (not a second editor or analytics database). Users can open their own artifact library, create from current authorized records, edit permitted content, see version/date/source and data period, refresh explicitly, export, share privately and revoke. A report snapshot is labeled as such, and editing a report does not change a booking, price or ticket.

| Use case | Native artifact | Required source |
| --- | --- | --- |
| Compare apartments | Document / sheet | Canonical rental IDs, monthly costs, unknowns |
| Broker monthly report | Dashboard / sheet | Defined leads/viewings metrics and scope |
| Event sponsor proposal / recap | Deck / document | Actual event facts and authorized ticket metrics |
| Venue reservations | Dashboard / sheet | Actual request status and response metrics |
| Three-day travel guide | Sandboxed page / document | Sourced stops and itinerary; no invented bookings |
| Investment scenario (advanced) | Sheet / page | Explicit assumptions, no guaranteed returns |

Verify all six native artifact kinds against the pinned capability; the first slice proves document/dashboard/sheet/page, then deck/diagram with supported export. Report sharing is private by default. No new report editor, public link system, untrusted executable UI or alternative transaction path.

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

The following ownership table specifies the target architecture per merged PR #7 and SAN-1757, not currently proven deployment or permission to activate another identity source.

| Data family | Target canonical owner | Requirements |
| --- | --- | --- |
| Operational workspace, grants, artifact metadata | OpenBot PostgreSQL | Native migrations only, encrypted backups, version-compatible restore |
| Conversation and preferences | Supported native history/memory | User/thread binding, correction/delete, scoped access |
| Profiles, roles, memberships | Fresh business Supabase (target; SAN-1757/1760 integration proof pending) | Stable verified issuer+subject mapping, unique profile, revocation, no email-only linking |
| Rental inventory, leads, showings | Canonical business schema/RPCs | Real record links and provenance, atomic transaction, idempotency and assignment |
| Events, tiers, orders, tickets | Business Supabase + Stripe | Signed events, idempotent fulfillment, capacity integrity, reconciliation |
| Venues, reservations, packages | Business Supabase | Owned records, real requests/status and partner routing |
| Saved items, trips, stops | Business Supabase | User-owned canonical links, no duplicate saved items on retry |
| Artifact content and versions | Dedicated object store | Native ACL/version contract, separate host, backup and revocation |
| Agent checkpoints | Private Mastra persistence if needed (SAN-1740) | Minimal scoped workflow state; no duplicate transcript store |

Proposed contracts, not schema claims: inspect inventory/DDL, generated types, RLS, grants, constraints, indexes, storage and RPCs in SAN-1759/SAN-1761 before adding tables. Use Supabase CLI for business migrations, not OpenBot's migration runner. Reconcile IDs, source URLs and lawful media during selective import; validate counts, referential integrity and rollback on a disposable target. Never copy auth credentials or private records indiscriminately.

For each write: authenticate and authorize server-side → validate payload and current membership → resolve canonical record → verify consent as required → transaction/idempotency → commit/read receipt → invalidate correct UI scope → audit sanitized outcome. Transaction failure leaves no half-created lead, ticket or reservation. Retries do not create new records; concurrent conflicts return useful errors. Keep provider credentials and service keys out of browser/model/tool output.

## 11. Delivery sequence and dependencies

Linear owns live status, exact dependencies and implementation acceptance. These phases describe product order, not new issues or promised dates.

| Phase | Existing owner / dependency | Outcome |
| --- | --- | --- |
| A — Foundation | SAN-1716 / PR #18; SAN-1717; SAN-1758/1759; merged PR #7 policy / sync main | Pinned-version isolated boot/upgrade/restore, retained tenant, database inventory |
| B — Identity and agent | SAN-1760/1719/1761, reuse SAN-1741 (Done); SAN-1720 + SAN-1780/1719 → SAN-1742; SAN-1740 optional | One identity, separate stores, verified per-run actor and pinned managed Mastra; extra private checkpoints only when justified |
| C — Rentals proof | SAN-1762, SAN-1721, SAN-1722, SAN-1723, SAN-1725, SAN-1768, SAN-1727/1728/1769 | Complete renter-to-broker transaction and native manual/AI views using structured search first; SAN-1765 embeddings are not a prerequisite |
| D — Core expansion | SAN-1729/1731, SAN-1730/1732, SAN-1726, SAN-1770/1773 | Events payment/ticketing, local discovery/request and business operations |
| E — Shared value | SAN-1772/1723, SAN-1774, SAN-1743/1744/1745 | Role dashboards, reports, memory and saved/trips; artifact infrastructure can prepare in parallel after A |
| F — Expansion / certification | SAN-1739, SAN-1735/1736 (advanced), SAN-1765 for full SAN-1734 integration, relevant parity/QA tasks and explicit owner authorization | Optional investment, collaboration and routines; benchmark semantic ranking independently after structured search, preserve existing full-integration dependency; public-launch certification only when requested |

Mastra version choice (SAN-1803 update): current main pins Core 1.89.0 / CLI 1.43.0 in the native harness (see `agent-mastra/package.json`; Renovate PR #114 proposes 1.91.0); SAN-1741 is Done for the earlier Core 1.86.0 / CLI 1.40.2 package compatibility milestone. Core 1.82.0 is a historical comparison only. SAN-1720 verifies the actual managed build, native transport and fixture stream; SAN-1742 follows SAN-1720/1780/1719 for trusted specialist integration. Do not repeat the package experiment, force companion versions or duplicate runtimes. No mandatory intermediate-release installations assumed until pinned upgrade policy and restoration are verified. See the [current roadmap](roadmap.md) and [Mastra plan](mastra-plan.md).

## 12. Acceptance and release evidence

All criteria are requirements pending current exact-head implementation/runtime proof, not assertions of completion.

| ID | Test / measurable result |
| --- | --- |
| PRD-01 | Isolated fresh boot and migration from the verified deployed revision to the SAN-1825 target (verify pins in `package.json`, `backend-images.env` and `examples/mde/Dockerfile`; see the [upgrade plan](platform/openbot-upgrade-plan.md)), exact source/image recorded, backup restored; Fintech and legacy unchanged |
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
| PRD-12 | Real browser journeys at 1440px, 768px and 390px, keyboard and light/dark; Stop/Retry, interrupted workflow recovery, provider failure and no duplicate effects |
| PRD-13 (Post-MVP) | Scoped scheduled report uses same metric query and current membership at run time; no duplicates after retry, revoke/delete stops future execution |
| PRD-14 | Railway exact deployed commit, health/logs and browser/API/DB proof; rollback rehearsed on isolated copy, no destructive legacy changes |

### Additional measurable product acceptance

| Requirement | Pass evidence |
| --- | --- |
| PRD-15 | Manual navigation and AI refinements preserve filters, selected IDs and back state; no additional model call for deterministic detail; no unsupported component promised |
| PRD-16 | Each role's dashboard and permitted actions work without AI; cross-role switch clears cache; own ticket/lead/request is visible and outsiders denied |
| PRD-17 | Authorized user can correct a preference and delete a saved item; later search obeys explicit current intent; history restore does not replay writes |
| PRD-18 | Six artifact kinds verified by supported capability; export content, edit, stale conflict and private ACL validated on enabled target; unsupported features disclosed |
| PRD-19 | Source labels, missing data, COP units, timezone, English/Spanish copy, keyboard focus and 1440/768/390px layouts checked |
| PRD-20 | Analytics events reconcile to real business records; no duplicate success metrics; no sensitive chat/contact payload in telemetry |
| PRD-21 (Post-MVP) | Optional external channel or routine checks consent and current scope, handles opt-out/revoke, retries without duplicate delivery; core transactions independent |

### Proposed nonfunctional targets (baseline first)

Targets are planning hypotheses, not measured results or guarantees. Measure on a representative isolated Railway deployment with documented dataset size, region, network, concurrency, warm/cold state, model and provider. Record sample count, p50/p95 and failures; tune after baseline instead of weakening correctness.

| Metric | Proposed target / measurement |
| --- | --- |
| Dashboard initial usable data | p95 under 2s, authorized representative query; separate cold starts |
| Internal structured discovery | p95 under 1s for service query; measure dataset and filters |
| AI grounded discovery | p95 under 10s to first useful grounded result on benchmark; external provider latency separately; show progress and allow Stop |
| Known hard filters / mapped selection | 100% match on defined golden set; unknowns never presented as known matches |
| AI intent / skill routing | At least 95% on versioned labeled English/Spanish evaluation set; inspect failures |
| Duplicate side effects / unauthorized exposure | Zero in retry, concurrent and two-user negative suites; any confirmed violation is a defect |
| Core golden journeys | 100% pass for declared acceptance cases on exact release head |
| Accessibility | WCAG 2.2 AA target for responsive web; automated and manual keyboard/focus tests |
| Backup recovery | Proposed RPO at most 24h, RTO at most 60 min for isolated development recovery; validate actual service capabilities and set stricter payment reconciliation targets before live payments |
| AI cost and quotas | Record tokens/provider cost per successful task, tool-call count and quota errors; establish budget before choosing ceilings; never bypass auth or truncate required receipt |

Capture sanitized correlation IDs, provider failures, transaction status, latency, retrieval fallback, token costs and queue health. Alert operators on repeated failures; recovery must preserve user data and never silently duplicate writes. Monitoring and QA owners SAN-1766/1767; benchmark embeddings in SAN-1765.

Evidence for implementation: exact commit, PR and Linear owner, commands/output, environment and version, browser screenshots, sanitized DB receipts, negative tests and actual observed results. Run focused tests, repository format/lint/types, DB/RLS/grants/RPC tests, Docker build and runtime smoke, Playwright desktop/mobile and CI; use actual package scripts from checkout and existing [development guide](../development.md). Legacy `npm run floor` is only for legacy changes where applicable. A merged doc, passing CI or healthy URL does not prove the above business journeys. This documentation PR requires links, Markdown/Mermaid and consistency review, not live deployment.

## 13. Risks, decisions and exclusions

| Risk or open decision | Mitigation / owner |
| --- | --- |
| Identity/database integration or stale branch policy | Follow merged PR #7, sync main, and prove SAN-1757/1760/1719 before activation; no identity change by documentation alone |
| Draft upstream branch may remove MDE work | Reconcile #18 with current main, pinned manifest, generated files and isolated backup/restore |
| Unsupported map or actor extension | Verify native contract; minimal adapter, no imaginary APIs or generic privileged proxy |
| Provider or semantic search failure | Structured fallback, typed failures, sources, quota and regression evaluation |
| Report permission leakage or stale values | Private default, native ACL tests, metric definitions and explicit refresh, dedicated artifact origin |
| Storage versioning or revocation incompatibility | Provider probe, versioned backup, session/revoke tests (including unreleased vs released distinctions) |
| Duplicate transactions or payment errors | Atomic RPCs, idempotency, signed webhooks, retry and reconciliation tests |
| Overbuilding new agents or dashboard engines | Start with one assistant, shared tools, five templates and native reports |
| Legacy data import and launch confusion | Preserve legacy, authorized selective import, label development records, separate public-launch authorization |

Advanced/post-MVP candidates: deeper neighborhood intelligence, sponsor CRM and proposals, advanced analytics, automated marketing drafts, multichannel delivery, investment tools and more specialized agents. No autonomous external messaging, marketing spend, sale closing or unapproved migration is required for MVP.

### Decisions to resolve without duplicating work

| Decision | Existing owner / smallest next step |
| --- | --- |
| Identity mapping and fresh business DB integration | SAN-1757/1760/1719; merged PR #7 settles the target; sync main, confirm actual mapping and environment before activating private data |
| Native renderer, map and shell | SAN-1722/1723/1768; inspect pinned catalog, supported extension and generated/native client |
| Search quality and embedding lifecycle | SAN-1762/1765; canonical structured fallback, evaluate derived embeddings independently |
| Current first Rentals proof | SAN-1721/1762/1727/1728; reconcile earlier Done evidence against new runtime and actual records |
| Workflow checkpoints and recovery | SAN-1740; private storage, scoped resume and no duplicate transcript store |
| Feature launch classification, commercial pricing and targets | Owner review of existing MVP_MDE labels and measured baselines; no implicit public launch |
| Native Artifacts provider and optional channels/routines | SAN-1774/1735/1736; verify supported grants, versions, storage and isolation; independent from first viewing |

Do not create additional Linear issues for these existing responsibilities. Keep implementation dependencies in the roadmap and Linear. Historical proof or documentation changes do not by themselves satisfy any runtime acceptance criterion.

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

This file owns **what** MDE should deliver and acceptance outcomes. Keep the document set lean: the [central documentation index](README.md) links this PRD and the existing companions [user-experience.md](user-experience.md) (screens, journeys and wizards), [openbot-features.md](openbot-features.md) (native feature catalog, release requirements and reuse decisions), [plan.md](plan.md) (engineering implementation) and [roadmap.md](roadmap.md) (dependencies and milestones). The dedicated OpenBot catalog is the approved companion for platform capability details; do not create a duplicate features.md. Additional standalone mvp.md, sitemap.md, workflows.md, dashboard.md or design.md files are justified only if the existing documents outgrow maintainable scope. Reuse the existing engineering docs from PR #5 and Mastra plan from PR #19 rather than creating competing architecture/deployment/testing documents. A separate implementation plan owns **how** and a roadmap owns **when/order**; Linear owns live execution. Existing technical PRs remain authoritative for detailed contracts after review and merge. This PRD does not change code, database, runtime, secrets, provider configuration or launch authorization.
