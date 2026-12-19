# 01 — Discovery pages: delivery roadmap

> **Stage:** prelaunch development · **Baseline:** 7 December 2026, main `f690426c9`; versions, PR states and task statuses re-checked 18 December in the [verified audit](../platform/data-and-agent-audit.md). **Status:** implementation plan, not delivery evidence.
>
> [Feature index](README.md) · [Master roadmap](../roadmap.md) · [Customer experience](../user-experience.md) · [Shared UI acceptance](uiux/08-uiux-plan.md) · [SAN-1771 Discovery](https://linear.app/amo100/issue/SAN-1771) · [SAN-1798 Master tracker](https://linear.app/amo100/issue/SAN-1798)

## Table of contents

1. [Goal, current truth and blockers](#1-goal-current-truth-and-blockers)
2. [Fast execution plan — five customer milestones](#2-fast-execution-plan--five-customer-milestones)
3. [Shared three-panel experience](#3-shared-three-panel-experience)
4. [Discover home](#4-discover-home)
5. [Rentals](#5-rentals)
6. [Events and ticketing](#6-events-and-ticketing)
7. [Restaurants, cafés and nightlife](#7-restaurants-cafés-and-nightlife)
8. [Explore attractions](#8-explore-attractions)
9. [Trips and saved places](#9-trips-and-saved-places)
10. [Native components and features](#10-native-components-and-features)
11. [Frontend and backend setup](#11-frontend-and-backend-setup)
12. [Agents, workflows and data](#12-agents-workflows-and-data)
13. [Testing and acceptance](#13-testing-and-acceptance)
14. [Reference and reuse guide](#14-reference-and-reuse-guide)

## 1. Goal, current truth and blockers

**Goal:** Ask MDE finds real apartments, events, restaurants and attractions, then lets customers refine, compare, open details, save or complete a supported transaction. Build one shared discovery system; prove Rentals first and reuse it. Trips combine existing records.

**First useful release:** a signed-in customer asks “Find furnished two-bedroom apartments in Laureles under COP 3M,” sees actual Supabase-backed cards with real authorized photos or an honest placeholder, opens the exact property, and refreshes without another search. No need to finish every map, booking or advanced feature first.

| Priority | Current evidence / next action |
| --- | --- |
| P0 | [PR #78](https://github.com/amoai-tech/Open-mde/pull/78) open with merge conflicts; prior unchanged-head checks failed. SAN-1811 coordinates repairs; SAN-1762 owns real rental tools. |
| P0 | [PR #47](https://github.com/amoai-tech/Open-mde/pull/47) open and mergeable; SAN-1725 owns the shared contract and actual-shaped fixture. |
| P0 | Native Mastra discovery/streaming previously worked; normal Ask MDE tool-to-card journey remains unproved. SAN-1780/1742/1810 verify actor, minimum direct-tool handoff and configured model. |
| P0 | Prior read-only database audit: 45 apartments, 500 photo metadata rows, 24 listings with photos, 21 without; actual image bytes/delivery unverified. Largest legacy gallery: 76 photo records (cleanup case, not a supported gallery size). SAN-1768 resolves trusted covers. |
| P1 | [PR #40](https://github.com/amoai-tech/Open-mde/pull/40) localization conflicts/Codacy and [PR #51](https://github.com/amoai-tech/Open-mde/pull/51) QA findings at last audit. SAN-1791/1766 repair existing PRs. |
| P1 | SAN-1727 recorded Done although SAN-1721 full rental proof remains open. Reconcile with evidence, not another implementation. |

**Reuse what exists:** main `f690426c9`; main pins OpenBot v1.2.22 (SAN-1823; the deployed Railway version remains unverified; reconcile SAN-1809); CopilotKit React Core 1.92.0, AG-UI Core 1.0.5, Mastra Core 1.89.0/CLI 1.43.0/pg 1.40.1 (from `app/package.json` and `agent-mastra/package.json`, 18 Dec). Native composer, DetailPanel, A2UI and shared contract exist. Earlier installed-package audit counted 69 standard components, 65 retained plus Breakdown when enabled. No new provider, agent, UI library or upgrade for discovery.

**Scope:** structured SQL search first; pgvector optional (not installed in prior hosted audit). Canonical business data is separate from OpenBot operational PostgreSQL. Event/venue/ticket/favorite/trip tables were not observed in the prior hosted audit; verify before domain migrations. Existing database includes apartments, neighborhoods, rental_listing_images, rental_listing_sources, leads, showings, profiles, partners, partner_members, landlord_profiles, user_roles and idempotency_keys. PR states rechecked for this rewrite; historical runtime/database evidence is not a fresh live test.

**Development rules:** no commercial eligibility, verification paperwork, publication, moderation or booking approval gates. Keep authentication, actor/record authorization, lawful provenance, RLS, explicit action consent, capacity, atomicity and idempotency. Public launch is separate and requires explicit owner authorization. Linear owns the live 65-task inventory, statuses and 15 UI acceptance requirements; this document is the execution guide, not another tracker.

## 2. Fast execution plan — five customer milestones

Do not execute 65 tasks in a single queue. Keep [SAN-1798](https://linear.app/amo100/issue/SAN-1798) as the complete six-stage/21-package tracker; use these five delivery milestones to decide what to build next. The milestone numbers are not new Linear stages or formal blockers.

| Milestone | Customer outcome | Existing epic groups |
| --- | --- | --- |
| M1 — First visual Rentals (P0) | Real search, cards, photos, details and refresh | 1B + 2A/2B/2C + 3A + 5B |
| M2 — Shared discovery (P0) | One responsive three-panel page, filters, compare, maps and favorites | 2B–2F + 5A |
| M3 — Actual viewing (P0) | One consented viewing request, receipt and private history | 2F + 3B/3C + 5B |
| M4 — All four pages (P0) | Real Events, Restaurants and Explore; supported ticket/reservation/save actions | 4A–4C + 5A/5B |
| M5 — Advanced concierge | Trips, memory, artifacts, routines and measured search improvements | 6A–6D |

### 2.1 Start M1 now — four parallel workstreams

| Stream / owner tasks | Implementation order and handoff |
| --- | --- |
| A — Real backend: [SAN-1811](https://linear.app/amo100/issue/SAN-1811), [SAN-1780](https://linear.app/amo100/issue/SAN-1780), [SAN-1742](https://linear.app/amo100/issue/SAN-1742), [SAN-1762](https://linear.app/amo100/issue/SAN-1762) | Coordinate existing #78 worktree; verify actual provider SAN-1810 and canonical actor SAN-1719/1780. Prove normal Ask MDE reaches managed Mastra, minimum direct-tool handoff then real read-only search/details. Confirm deployed RPCs/grants SAN-1763. Resolve conflicts/reviews/CI once. Keep unfinished writes fail-closed; do not bypass authorization. |
| B — Contract: [SAN-1725](https://linear.app/amo100/issue/SAN-1725) | Finish #47; publish one validated actual-backend-shaped fixture to A/C/D. Preserve composite identity, price/period, nullable facts, coordinates/precision, source, allowed actions, revision, bounded photo preview and retained gallery count (0–20). Test duplicate titles, stale results, 0/20/21 photos and legacy 76-record normalization before parsing, plus actual tool envelope. No second DTO. |
| C — Visual UI: [SAN-1792](https://linear.app/amo100/issue/SAN-1792), [SAN-1768](https://linear.app/amo100/issue/SAN-1768), [SAN-1778](https://linear.app/amo100/issue/SAN-1778) | Use B fixture immediately. Reuse existing native renderer/Records pattern (SAN-1723); adapt stale card worktree selectively after sync. Implement one card renderer and authorized cover resolver in parallel; join native DetailPanel/three panels and existing home context SAN-1743. Full gallery/map not needed for first proof. |
| D — QA: [SAN-1766](https://linear.app/amo100/issue/SAN-1766) | Reuse #51 and browser harness now; prepare authorized account, actual target and second independent customer. Test A/B/C outputs as they land. One evidence set; no second QA framework. |

**Exact implementation references in order:** [Mastra entry](../../../agent-mastra/src/mastra/index.ts) and [#78 files](https://github.com/amoai-tech/Open-mde/pull/78/files) → inspect actual routing and tool schemas; [shared contract](../../../app/src/lib/mde/discovery-contract.ts) → adapt existing validation in #47; [transcript](../../../app/src/components/channels/chat-transcript.tsx), [catalog](../../../app/src/lib/copilot/a2ui.ts), [DetailPanel](../../../app/src/components/layout/detail-panel.tsx) → reuse native UI; [private Storage guidance](https://supabase.com/docs/guides/storage/security/access-control) → authorize exact media references; [browser harness](../../../scripts/mde-qa-browser.mjs) → verify actual signed-in journey. Existing worktrees `san-1762-rental-tools` and `san-1762-rental-cards` are reuse candidates under `/home/sk/mde-open-wt/`; verify current branch ownership and changes before editing; use the [live Linear roadmap](https://linear.app/amo100/view/mde-open-773f4550cec9) and [GitHub PRs](https://github.com/amoai-tech/Open-mde/pulls) for ownership; follow AGENTS.md for shared-task collaboration without reservations. One writer per overlapping write-set and one integration owner per primary PR; independent agents may contribute to the same task/PR in separate worktrees.

**M1 success:** normal signed-in search calls actual rental tool; card facts match SQL; authorized real cover decodes, no-photo listing remains discoverable; selected details match exact ID; refresh restores result without a new model call; desktop/390px and scoped denial pass. Show the owner the real product. A fixture or green CI alone is not acceptance.

```mermaid
flowchart TD
  A[2.1 A: Real rental reads] --> J[Join actual typed result]
  B[2.1 B: Shared fixture and contract] --> A
  B --> C[2.1 C: Cards and trusted media]
  C --> J
  J --> V[Native details and first live visual proof]
  D[2.1 D: Authenticated QA] --> V
  V --> M[2.2 Shared controls]
  V --> T[2.3 Actual viewing]
  V --> R[2.4 Other domains]
  M --> Q[Full customer MVP acceptance]
  T --> Q
  R --> Q
  Q --> X[2.5 Advanced concierge]
```

### 2.2 M2 — finish shared discovery

Example: change the maximum rent to COP 2.5M, compare two matches, select a map pin, and save the selected apartment without asking the model again.

| Order | Existing tasks | Output |
| --- | --- | --- |
| 2.2a | [SAN-1743](https://linear.app/amo100/issue/SAN-1743), [SAN-1791](https://linear.app/amo100/issue/SAN-1791) | Finish native homepage/context and existing EN/ES starters; join actual results from M1. |
| 2.2b | [SAN-1793](https://linear.app/amo100/issue/SAN-1793), [SAN-1794](https://linear.app/amo100/issue/SAN-1794) | One filter/sort handler and exact selected-record comparison. |
| 2.2c | [SAN-1789](https://linear.app/amo100/issue/SAN-1789), [SAN-1785](https://linear.app/amo100/issue/SAN-1785) | Shared Places client and one Google Maps adapter; card/pin/detail sync. |
| 2.2d | [SAN-1726](https://linear.app/amo100/issue/SAN-1726), [SAN-1805](https://linear.app/amo100/issue/SAN-1805), [SAN-1795](https://linear.app/amo100/issue/SAN-1795) | Minimum authorized account/action contract then needed schema and persisted favorites. No duplicate wishlist. |
| 2.2e | [SAN-1740](https://linear.app/amo100/issue/SAN-1740), [SAN-1796](https://linear.app/amo100/issue/SAN-1796), [SAN-1797](https://linear.app/amo100/issue/SAN-1797), [SAN-1767](https://linear.app/amo100/issue/SAN-1767) | Native history, recovery, responsive UI and diagnostics. Start during M1, verify continuously. |

Use [standard catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog), [Maps markers](https://developers.google.com/maps/documentation/javascript/advanced-markers/add-marker) and the existing shared contract; implement controls against actual backend state. Independent controls can run concurrently after contract handoff. M3 can begin once its required action/actor path is ready; it need not wait for every map enhancement.

### 2.3 M3 — actual rental viewing

Example: select a real listing, choose a time, confirm once, see the saved requested status; the correct broker sees the same showing.

[SAN-1726](https://linear.app/amo100/issue/SAN-1726) supplies the common action contract; [SAN-1779](https://linear.app/amo100/issue/SAN-1779) coordinates existing children (not another implementation). [SAN-1781](https://linear.app/amo100/issue/SAN-1781) scoped own-viewings read → [SAN-1782](https://linear.app/amo100/issue/SAN-1782) consented transaction adapter → [SAN-1783](https://linear.app/amo100/issue/SAN-1783) two-user denial → [SAN-1784](https://linear.app/amo100/issue/SAN-1784) architecture handoff. [SAN-1721](https://linear.app/amo100/issue/SAN-1721) proves the complete vertical with SAN-1766; reconcile [SAN-1727](https://linear.app/amo100/issue/SAN-1727) status. Use existing SQL/RPCs and [rental plan](rental/README.md); no second transaction engine. Same-key retry must produce one lead/showing, not another appointment. Requested is not confirmed.

### 2.4 M4 — reuse on Events, Restaurants and Explore

Prepare domain schemas/data in parallel while M1 runs. Before writing non-rental domain data, each owner must add reviewed schema, column grants and actor/record-scoped RLS for its tables, adapting the existing [leads](../../../supabase/schemas/public/tables/leads.sql) and [showings](../../../supabase/schemas/public/tables/showings.sql) policies to actual event, venue, ticket, favorite or trip ownership. Revoke direct access from anon, authenticated and service_role as in those templates; test customer A/B reads and cross-actor writes with the [business RLS probe](../../../supabase/probes/business_rls.sql). Keep authorized public discovery readable while private records stay scoped. Reuse proven cards, media, filter/map state, account/action contract and layout; only implement domain-specific queries, facts and transactions.

- [SAN-1729](https://linear.app/amo100/issue/SAN-1729) → [SAN-1731](https://linear.app/amo100/issue/SAN-1731): real event/tier → Stripe TEST checkout → signed webhook → ticket.
- [SAN-1730](https://linear.app/amo100/issue/SAN-1730) → [SAN-1732](https://linear.app/amo100/issue/SAN-1732): actual venue → supported reservation request → persisted status.
- [SAN-1744](https://linear.app/amo100/issue/SAN-1744): grounded attraction → same place details/map → scoped save.

Full customer MVP = M1–M4 and the existing 15 UI acceptance requirements; SAN-1766 records evidence, SAN-1798 tracks acceptance. [SAN-1734](https://linear.app/amo100/issue/SAN-1734) is the broader marketplace handoff with business dashboard dependencies, not a reason to postpone customer-only proof.

### 2.5 M5 — advanced, only after core proof

Use existing owners: SAN-1775/1804 external research and enrichment, SAN-1806/1765 measured pgvector ranking, SAN-1786–1788 advanced maps, SAN-1745 trips, SAN-1735 native skills/collaboration, SAN-1737 memory, SAN-1774 artifacts, SAN-1736 routines, SAN-1739 investment. One optional experimental named Surface belongs to SAN-1778. Follow existing formal dependencies; no new issues or optional features blocking M1–M4.

**Efficiency rules:** reuse → configure → adapt → minimal build. Give agents one workstream and one shared contract, not the entire tracker. Focused regression tests before full required CI; never remove checks. Keep the exact deployed revision and evidence in Linear. No duplicate provider, agent, media proxy, map or state store.

## 3. Shared three-panel experience

Keep native global navigation outside the three panels. Reuse OpenBot layout and theme.

| Panel | Core MVP | Advanced |
| --- | --- | --- |
| 1 — Ask MDE (left) | One native composer, active skill, short answer, suggested refinement, history, loading/Stop/Retry | Voice/dictation if supported, memory, progress checklist for multi-step research |
| 2 — Results (center) | Page title, native filters, result count, sourced image cards, sorting, pagination, compare/save when connected | Restricted contextual surface for recommendation summary; editable comparison, artifact export |
| 3 — Map / selected details (right) | Real Google map when ready, selected record, photo cover, facts/source, supported action; list-only fallback if map unavailable | Gallery, nearby amenities, real travel times, itinerary, scoped contextual explanation |

```text
Global OpenBot navigation | Discover: Rentals | Events | Food & Nightlife | Explore
+----------------------+-----------------------------+--------------------------+
| 1 ASK MDE            | 2 RESULTS                   | 3 MAP / DETAILS          |
| Existing conversation| Filters [Budget] [Area]     | Real map / List fallback |
| Short answer         | [Photo] Name / price        | Pin = exact RecordRef    |
| Refine question      | [Photo] Name / price        | Selected record details  |
| Native tool activity | Compare / save if connected | Gallery / source / action|
| One composer         | Next page / honest empty    | Back preserves selection |
+----------------------+-----------------------------+--------------------------+
```

**Responsive:** desktop uses three logical areas. At tablet width collapse the conversation or detail panel into native navigation. At 390/320px, use List | Map toggle, native DetailPanel sheet, and a single reachable Ask MDE composer. No three squeezed columns, horizontal page overflow or second modal. Back/refresh restores the relevant selection and last accepted results; camera restoration only when a real map exists.

```mermaid
flowchart LR
  U[Customer] --> H[Native Discover shell]
  H --> A[Panel 1: Ask MDE]
  A --> M[Existing Mastra agent]
  M --> D[Validated DiscoveryPage]
  D --> R[Panel 2: Results]
  R --> S[Shared selection]
  S --> P[Panel 3: Map and DetailPanel]
  P --> X[Authorized action or original source]
  R --> A
```

Typed records drive one deterministic renderer. A2UI handles flexible explanations, not primary records. Use Column as chat root; keep native Gallery grants separate.

## 4. Discover home

**Owner:** [SAN-1743](https://linear.app/amo100/issue/SAN-1743), [SAN-1791](https://linear.app/amo100/issue/SAN-1791). Existing home route: [index.tsx](../../../app/src/routes/_authed/_app/index.tsx); [starter and bot routing](../../../app/src/lib/mde-discovery.ts). Six editable starters already exist; don't rebuild them. The MDE discovery heading, description, placeholder and starter labels/questions use the browser language (Colombian Spanish for Spanish locales, English otherwise); the native workspace and routing controls retain their existing language. Choosing a topic edits the current draft and does not send.

| Panel | Content and action |
| --- | --- |
| Ask MDE | Greeting, editable prompt, EN/ES, history and available skill commands |
| Results | Domain entry tiles: Rentals, Events, Restaurants, Nightlife, Explore, Trips; real saved/recent records only when supported |
| Context | Selected category guidance, recent saved places if authorized; no map request until user has a grounded result |

```text
[Ask MDE + editable prompt] | [Rentals] [Events] [Food] [Explore] | [Category guide / recent]
```

Journey: open Discover → select/edit starter (no auto-submit) → send once → route to caller-visible Ask MDE → show typed domain results. Core components: Card, Grid, Title, Text, Button, native composer. Advanced: FollowUp suggestions, preference memory and named recommendation surface only after proof. Reuse native thread creation and same-key recovery; no extra bot.

## 5. Rentals

**Owners:** [SAN-1727](https://linear.app/amo100/issue/SAN-1727), [SAN-1762](https://linear.app/amo100/issue/SAN-1762), [SAN-1782](https://linear.app/amo100/issue/SAN-1782), [SAN-1721](https://linear.app/amo100/issue/SAN-1721). Detailed [rentals plan](rental/README.md). Prompt: “Find furnished 2-bedroom apartments in Laureles under COP 3M.”

| Panel | MVP content | Advanced |
| --- | --- | --- |
| Ask MDE | Budget, duration, neighborhood, bedrooms, furnishing; explain matches and unknowns | Remember preferences; research commute and nearby amenities |
| Results | Actual ordered photos or placeholder, price/currency/period, area, beds/baths, size, known amenities, source, details; exact filter/sort/compare/save | Swipe gallery, semantic relevance after hard constraints, external typed leads |
| Map/details | Grounded pin with precision, cover/gallery, price/facts, original source or actual request viewing | Nearby schools/cafés/gyms, actual travel time, private shortlist artifact, opt-in rental alert |

```text
[Ask: Laureles under 3M] | [Area] [Price] [Beds] [Furnished] | [Google map / details]
[Refine / compare]       | [Photo] Rental A · monthly rent   | [Selected photo / amenities]
[One composer]           | [Photo] Rental B · monthly rent   | [Request viewing / source]
```

MVP components: EntityCard-style native Card, Image, Badge, Button, Link, Select, Slider, CheckBox, Table, DateTimeInput/Form only for connected actions. Advanced: Carousel/ImageGrid, Breakdown for known move-in costs, FollowUp, restricted contextual summary.

**Frontend → backend:** shared DiscoveryResult/RecordRef and native filters; existing private `search_rentals` RPC and scoped rental tool adapter under #78. Inspect actual `searchRentals`, `getRentalDetails`, `requestViewing`, `listMyViewings` schemas in [PR #78](https://github.com/amoai-tech/Open-mde/pull/78/files) before relying on names. Use stored exact listing identity, private ordered photo references, leads/showings and idempotency. No fabricated balcony, availability or exact pin. External result opens validated source, not a fictional internal viewing.

```mermaid
flowchart LR
  Q[Rental query] --> S[Scoped SQL search]
  S --> C[Cards and photo cover]
  C --> D[Exact details]
  D --> V[Review viewing request]
  V --> A[Explicit customer consent]
  A --> T[Atomic lead and showing]
  T --> R[Requested receipt and read-back]
```

Acceptance: real SQL matches, correct card photo and price, filter changes reflect actual result, requested receipt is not confirmed appointment, broker/customer read-back and same-key retry produces one transaction. First release may omit map/actions until their owners connect them; full rental journey requires actual action.

## 6. Events and ticketing

**Owners:** [SAN-1729](https://linear.app/amo100/issue/SAN-1729), [SAN-1731](https://linear.app/amo100/issue/SAN-1731); [event plan](events/README.md). Prompt: “Find salsa concerts this weekend under COP 100,000.”

| Panel | MVP content | Advanced |
| --- | --- | --- |
| Ask MDE | Date, category, neighborhood, budget and group size; short reasons | Personal music interests; weekly digest |
| Results | Real poster, title, venue, date/time in local timezone, actual tier/price or unknown, source, filters, save | Calendar-style date selection, tier comparison, related events |
| Map/details | Venue pin, event description, organizer/source, real ticket tiers, quantity, review and checkout | Calendar connection, native ticket wallet links and shared event plans |

```text
[Ask: salsa this weekend] | [Date] [Music] [Price]          | [Venue map / event]
[Refine date or location] | [Poster] Event A · date · COP   | [Actual tier and quantity]
[One composer]            | [Poster] Event B · source       | [Review / checkout / receipt]
```

Core components: Card/EntityCard, Image, List, Badge, Button, Select, DateTimeInput; advanced Table, Tabs, Form, actual server receipt display. Reuse one event record contract; no second renderer. Event/venue/tier/checkout/order/ticket tables and tool names are planned, not present in inspected hosted schema. Domain owner audits legacy implementation, generates reviewed fresh schema, then exposes actual validated tools. Keep Stripe TEST authoritative amounts, inventory/capacity check, webhook signature and idempotent ticket issuance; no model-created QR or success before persisted payment.

```mermaid
flowchart LR
  Q[Find events] --> E[Actual event and tier]
  E --> C[Shared cards and venue]
  C --> V[Review server quote]
  V --> P[Stripe TEST checkout]
  P --> W[Verified webhook]
  W --> T[One persisted ticket]
```

Acceptance: real event and local date, correct tier and total, canceled/failed checkout honest, signed webhook and exactly one ticket/QR; customer reads own ticket and organizer scope remains separate.

## 7. Restaurants, cafés and nightlife

**Owners:** [SAN-1730](https://linear.app/amo100/issue/SAN-1730), [SAN-1732](https://linear.app/amo100/issue/SAN-1732); [venues plan](venues/README.md). Prompt: “Find romantic Italian restaurants in El Poblado for two.”

| Panel | MVP content | Advanced |
| --- | --- | --- |
| Ask MDE | Cuisine, budget, neighborhood, atmosphere, dietary needs, date/party size if requesting | Remember cuisines and atmosphere; context-aware follow-ups |
| Results | Correct restaurant/place photo, name, cuisine, area, known hours, price level/rating with source; filter and compare | Related nightlife, cafés, menus/packages, nearby attractions |
| Map/details | Actual location, hours with source, known contact/menu, supported request or external link | Routes, group dining itinerary, opt-in reminders |

```text
[Ask: Italian for two] | [Cuisine] [Area] [Price]        | [Place map / venue]
[Refine ambience]     | [Photo] Restaurant A · cuisine  | [Hours / menu / source]
[One composer]        | [Photo] Restaurant B · rating   | [Request table / official link]
```

Core components: EntityCard-style Card, Grid/List, Image, Label, Badge, Link, Button. Advanced: Tabs, Carousel, Table, DateTimeInput/Form and party size selector only when request workflow exists. Use canonical venue data first, then Google Places using field masks and required attribution. Public hours, rating or a search response never prove table availability. Domain schema and reservation/request tool are proposed under the owning tasks; use verified existing venue/request workflow, no new provider or generic booking engine.

```mermaid
flowchart TD
  Q[Find restaurants] --> R[Canonical venues plus Places]
  R --> D[Exact venue details]
  D --> C{Supported request}
  C -->|Yes| V[Date time party size and consent]
  V --> P[Persist request status]
  C -->|No| L[Validated source or contact]
```

Acceptance: accurate place/source, photo attribution, known hours, no booking promise for external-only venue; one scoped request on retry, read-back of requested/confirmed/declined status from actual owner.

## 8. Explore attractions

**Owner:** [SAN-1744](https://linear.app/amo100/issue/SAN-1744); [trips plan](trips/README.md). Prompt: “Find museums and viewpoints near Laureles.”

| Panel | MVP content | Advanced |
| --- | --- | --- |
| Ask MDE | Interests, area, accessible transport, distance if known | Tailored local experiences and multi-stop suggestions |
| Results | Grounded place cards, photos, category, location, known hours/cost, reason, source; save | Theme filters, nearby recommendations, grouping by area |
| Map/details | Real place pin, attribution, source, save and supported itinerary handoff | Actual route/duration, editable day plan, share artifact |

```text
[Ask: museums nearby] | [Category] [Area] [Distance]     | [Place map / details]
[Refine interests]   | [Photo] Attraction A · known info| [Location / opening hours]
[One composer]       | [Photo] Attraction B · source    | [Save / add to trip]
```

Core: EntityCard-style Card, Image, List, Badge, Link, Button. Advanced: Tabs, Carousel, Table, FollowUp. Use stable provider place IDs and source-backed details through SAN-1789 shared Places client. No fake attraction database, exact pin, travel time or opening hours. Save uses existing authorized favorites owner; place details require compliant data storage/attribution.

```mermaid
flowchart LR
  Q[Explore query] --> P[Grounded place search]
  P --> C[Cards and map]
  C --> D[Place details]
  D --> S[Save favorite]
  S --> I[Optional itinerary]
```

Acceptance: same place across card, map, details and save; no invented facts; missing coordinates stay list-only; saved record reloads under its own customer.

## 9. Trips and saved places

**Owners:** [SAN-1745](https://linear.app/amo100/issue/SAN-1745), [SAN-1795](https://linear.app/amo100/issue/SAN-1795), [SAN-1788](https://linear.app/amo100/issue/SAN-1788), [SAN-1774](https://linear.app/amo100/issue/SAN-1774). Advanced after first discovery slices, not a blocker. Prompt: “Plan a three-day trip with museums, restaurants and a salsa night.”

```text
[Ask MDE trip preferences] | [Day 1 | Day 2 | Day 3]       | [Actual route / stop details]
[Change day 2]             | [Ordered saved stops]         | [Known travel duration]
[One composer]             | [Budget Breakdown / save]     | [Share private artifact]
```

Reuse Tabs, List, Card, Image, Form, Breakdown, Table and actual Routes API. Keep day order and revision in authorized canonical trip data; editing one day preserves the rest. Native artifact is an optional dated export, not trip persistence or booking. Unknown costs are not zero; itinerary is a proposal, not a reservation. Verify save/reorder/reopen and sharing permissions.

## 10. Native components and features

### 10.1 Core and advanced CopilotKit

[Official standard catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog) · [Pinned catalog integration](../../../app/src/lib/copilot/a2ui.ts) · [Existing native guidance](../../../app/src/lib/copilot/a2ui-guidance.ts).

| Category | Core | Advanced and intended owner |
| --- | --- | --- |
| Layout | Column, Row, Box, Grid/GridItem, Card, Divider, Spacer | Tabs, Flow, Popover as appropriate (SAN-1778) |
| Content | Title, Text, Caption, Label, Markdown, Icon, Badge, List/ListItem, Link | Table (SAN-1794), Chart and native Breakdown for sourced estimates (SAN-1745/1739) |
| Media | Image, EntityCard anatomy | Carousel/CarouselItem/CarouselMediaItem, ImageGrid (SAN-1768); Video only trusted content if useful |
| Inputs | Button, Pressable, Select, CheckBox, Slider | ChoicePicker, RadioGroup, SegmentedControl, TextField/TextArea, Form, DateTimeInput (SAN-1793/1782/1731/1732) |
| Feedback | Native tool activity, pending/empty/error | FollowUp, native PlanTool, retry and reconnect (SAN-1796) |

Verify pinned props and renderer types. Overrides: Code, Markdown, Table, TableCell, TextField; custom Breakdown. Keep Map (maplibre) and Favicon/LinkCard/Citation (privacy) excluded. Use source Link and Google Maps; no HtmlView for ordinary records. Separate Gallery grants: inspect [gallery-registry.ts](../../../app/src/lib/copilot/gallery-registry.ts) and [provider.tsx](../../../app/src/lib/copilot/provider.tsx). No grant implied by component registration.

### 10.2 Surfaces — core chat, advanced named page target

[Surfaces documentation](https://docs.copilotkit.ai/generative-ui/components/surfaces) · [pinned example](https://github.com/CopilotKit/CopilotKit/blob/v1.88.0/showcase/shell-docs/src/content/docs/generative-ui/components/surfaces.mdx). Context7 returned the 1.88.0 React example and prior installed SDK probe confirmed exports `GenerativeUISurface`, `useGenerativeUIState`, `useGenerativeUIFunction`. Current app source does not use these hooks; existing guidance targets chat. Experimental, not an MVP dependency.

SAN-1778: after core shared workspace works, test **one** proposed target named `discovery-insight` in Panel 3. Reuse same provider/catalog; restrict to Column, Text, List, Badge, Link only if actual installed types support them, fallback to deterministic facts. Give concise context for current domain and selected ref, validate model writes and reject stale run/route/thread results. Keep results, filters, map and booking outside model-owned UI. Test disabled capability, unmount, target replacement/deletion and account switch; use a second target only if measured benefit. Keep current chat renderer and no duplicate surface. Web mobile first; verify native mobile separately.

### 10.3 OpenBot feature adoption

| Capability | MVP / advanced | MDE use and owning task |
| --- | --- | --- |
| Workspace, native conversation, composer, history, skills, AG-UI | Core | One customer bot, six starters and ten skills; SAN-1743/1720/1740 |
| Native apps/MCP, tool grants, gallery, Playground | Core | Configure actual allowed tools, test visual examples; SAN-1723/1775 |
| Native PlanTool, progress, Stop/Retry, activity | Core | Honest search status, no retry duplicates; SAN-1796/1767 |
| Native consent and interrupt | Core | Explicitly review actual viewing/reservation/checkout; SAN-1726/1782 |
| Identity, admin access and scoped roles | Core | Verified actor and role, no second auth; SAN-1719/1780 |
| Native memory and connections | Advanced | Correct/remove private preferences, calendar if connected; SAN-1737 |
| Saved records | Core after baseline | Canonical favorites, not conversational memory; SAN-1795/1805 |
| Artifacts, versioning, sharing, exports | Advanced | Private comparison/shortlist/itinerary; SAN-1774; prove storage, scope and isolated origin |
| Routines, goals, check-ins, notifications | Advanced | Daily rental matches, Friday event digest, reminder; opt-in under SAN-1736 |
| Native file attachments and send-file | Advanced | Review brochures or share itinerary; verify file scopes, not listing media; SAN-1774 |
| Voice/dictation, channels and groups | Advanced | EN/ES concierge and shared planning if entitled; existing channel/connection owners |
| Computer, browser, skill learning, handoff | Advanced | Authorized external research or complicated concierge; SAN-1775/1742; never shared session as identity boundary |
| Native image generation | Optional | Original poster concept, labelled illustration; never fake property/venue photos; SAN-1729 |

### 10.4 Recent releases — reuse, not reinstall

This table stops at 1.2.12 and does not summarise 1.2.13 to 1.2.22. The pinned version is set in [`examples/mde/Dockerfile`](../../../examples/mde/Dockerfile) (v1.2.22 on 18 Dec 2026). For 1.2.23 to 1.2.25 (connection pools, retries owned by OpenBot, auto-approval, external pictures) use the [release comparison in the audit](../platform/data-and-agent-audit.md#5-mastra-and-openbot-releases) and the [upgrade plan](../platform/openbot-upgrade-plan.md).

| Official release | Use / verification |
| --- | --- |
| [1.2.8](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.8) | Plan/checklist and Playground; test native progress only for real multi-step work. |
| [1.2.9](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.9) | Native UI guidance for connected agents; verify initial and tool-result continuation, stock AG-UI compatibility. |
| [1.2.10](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.10) | Native activity/audit; trace errors and receipts without private data in logs. |
| [1.2.11](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.11) | Incremental replay; test refresh and thread switching. |
| [1.2.12](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.12) | Make this an artifact, queue, join-run state, reconnect events, timezone, multipart attachments and clickable tables. Verify native behavior in current development. Built-in/LangGraph automatic retries do not establish Mastra retries; lastTurnInitiator spec-only, not required. |

## 11. Frontend and backend setup

### 11.1 Frontend — reuse existing files

| Existing source | Change owner / expected use |
| --- | --- |
| [Discover route](../../../app/src/routes/_authed/_app/index.tsx), [channel route](../../../app/src/routes/_authed/_app/channel/$channelId.tsx) | SAN-1743/1778: preserve navigation and composer; domain routes are proposed, inspect router before introducing one shared domain route family. |
| [PageShell](../../../app/src/components/layout/page-shell.tsx), [PageParts](../../../app/src/components/layout/page-parts.tsx), [DetailPanel](../../../app/src/components/layout/detail-panel.tsx) | SAN-1778: native layout, URL-backed selection and mobile sheet. |
| [Discovery contract](../../../app/src/lib/mde/discovery-contract.ts) | SAN-1725: parse actual typed payload, provider + kind + recordId, revision, price/period, unknowns and source. |
| [Discovery entry helpers](../../../app/src/lib/mde-discovery.ts) | SAN-1743: current starter/bot selection, not yet the shared page state implementation. Adapt minimally. |
| [Transcript](../../../app/src/components/channels/chat-transcript.tsx), [provider](../../../app/src/lib/copilot/provider.tsx), [catalog](../../../app/src/lib/copilot/a2ui.ts) | SAN-1792: one controlled result presentation; existing declarative renderer for flexible answers. Adapt proven card worktree after syncing, not blind merge. |
| [Native card](../../../app/src/components/ui/card.tsx), [theme/design](../../design-system.md) | SAN-1792/1768: cover, facts, buttons, accessible fallback; no additional library or invented tokens. |
| [Tests](../../../app/tests/) | SAN-1766/1797: existing discovery-contract, mde-discovery and detail-panel tests; extend real behavior, not duplicate fixture suites. |

Reuse React/Vite/TanStack and native data access. One accepted revision, composite identity and filter state; manual and AI actions share a validated handler. Reject stale responses, label loading/error/empty/stale, reconcile selection and preserve last good results. Manual browsing works when AI fails. No new state library, selection table or provider.

### 11.2 Backend — existing native architecture

| Layer | Technology and responsibility |
| --- | --- |
| Runtime | OpenBot on Railway; native conversations, grants, tools and AG-UI translation. Separate native operational PostgreSQL; no migrations against business DB. |
| Agent | Existing `agent-mastra` managed harness; Mastra 1.89.0; actual tools and workflows, not a new API gateway. |
| Business data | Fresh MDE Supabase Postgres; scoped SQL/RPCs and RLS exist for rentals. Non-rental domain tables, grants and policies are planned under their owners, not available for writes yet. |
| Retrieval | SQL hard filters first; pgvector/hybrid ranking later under SAN-1765/1806, only with measured benefit and matching embedding model/dimension. |
| Place data | Google Maps JavaScript, Places, Routes through existing owning tasks; bounded calls, accurate source and attribution. |
| Research | Granted Exa/Firecrawl supplementary research; no private customer data or invented internal inventory. |
| Payments | Stripe TEST checkout, signed webhook and idempotent ticket issuance are planned under SAN-1731; server-authoritative quote and exactly-once logical fulfillment must be proved. |

No schema changes in this document. Current database lacks the vector extension and non-rental modules; domain owners add only needed declarations in [supabase/schemas](../../../supabase/schemas/) with pinned CLI and pg-delta workflow in [supabase/README.md](../../../supabase/README.md). Generate reviewed migration in disposable local environment, test grants/RLS/constraints, preserve applied migrations and promote through dedicated activation PR. No direct hosted DDL. Native Google/Better Auth verified issuer + subject maps to one canonical profile; don't presume native identity is a Supabase JWT. No client service-role key, unscoped proxy or model-provided actor trust.

## 12. Agents, workflows and data

### 12.1 One Ask MDE and existing skills

[agents.yaml](../../../examples/mde/agents.yaml) · [skills.yaml](../../../examples/mde/skills.yaml) · [managed Mastra entry](../../../agent-mastra/src/mastra/index.ts). Skills describe behavior; tool grants and runtime binding must be proved. Current tenant skills advertise Exa/Firecrawl research for most domains; viewing/bookings tool lists are empty. A skill description alone cannot prove a transaction.

| Existing skill | Responsibility | Actual dependency |
| --- | --- | --- |
| rentals, compare, viewing | Search, exact details/compare, request viewing | SAN-1762/1782/1725/1794 |
| events | Discover events and ticket choices | SAN-1729/1731 |
| restaurants, venues | Grounded venues and supported requests | SAN-1730/1732 |
| explore | Attractions and place details | SAN-1744/1789 |
| trip | Compose saved itinerary | SAN-1745/1788 |
| investment | Sourced investment comparisons | SAN-1739, optional |
| bookings | Read own receipts/status | SAN-1726 and domain transaction owners |

Direct domain tools first. SAN-1742's minimum verified direct-tool handoff formally precedes SAN-1762; complex specialist delegation is optional. No new customer-facing agent. Validate actual inputs/outputs and request context using installed Mastra types. Current Context7 Mastra results are current docs rather than indexed 1.87.0; the [Core 1.87.0 tag](https://github.com/mastra-ai/mastra/tree/%40mastra/core%401.87.0) and local lockfile/types remain authoritative.

### 12.2 Shared search and action sequence

```mermaid
sequenceDiagram
  participant U as Customer
  participant O as Native OpenBot
  participant M as Managed Mastra
  participant S as Supabase or trusted provider
  U->>O: Search / refine
  O->>M: Verified scoped request
  M->>S: Structured query
  S-->>M: Actual records
  M-->>O: Typed result
  O-->>U: Cards and details
  U->>O: Select exact record
  O-->>U: Render details without model call
  U->>O: Confirm supported action
  O->>M: Authorized action
  M->>S: Atomic write with idempotency
  S-->>M: Persisted receipt
  M-->>O: Actual status
  O-->>U: Receipt and read-back
```

**Media:** Owner requirement: maximum 20 photos per rental listing in total, not per page. Cards show up to 5; AI recommendation previews up to 3; details show up to 20 with lazy image loading. The existing contract caps imagePaths at 50 and media at 20; SAN-1725 must enforce the rental-specific limit across representations without widening or unnecessarily changing other domain contracts. SAN-1768/1762 normalize oversized legacy results before parsing: deduplicate and select up to 20 trusted photos in stable cover/display order; report retained gallery count, not raw legacy count, to customers. The 76-record case is a cleanup regression fixture, not a pagination requirement. SAN-1769/1777 and the existing database owner SAN-1761 enforce the same maximum for upload/import and concurrent writes at the server/database boundary; reject an over-limit new write clearly, preserve original legacy files until reviewed cleanup, and never hide a rental because it has no photos. No new gallery pagination metadata or workflow is needed for this limit. Keep stable IDs, private paths server-side where possible, authorized photo resolution, no expiring bearer links in durable chat and an honest placeholder. Validate external destinations; do not fetch arbitrary URLs or copy restricted Places media.

**Search:** normalize filters once and verify SQL parity. The [checked-in SQL](../../../supabase/schemas/mde_private/functions/search_rentals.sql) (hosted parity pending) for `search_rentals` filters on neighbourhood, a minimum number of bedrooms and furnished, each only when it is given; the currency and price filter apply together and only when a maximum is given. Results are ordered by requested-currency match first (so with no budget, listings in the requested currency lead), then currency, price and ID. Preserve these semantics in any ranked version. So "quiet" or "near cafés" cannot be honoured yet: "quiet" needs a labelled text or vector match (or sourced neighbourhood notes, SAN-1815), and "near cafés" is a Places lookup on the shortlist (SAN-1787). With about 45 listings, rank by exact distance after the SQL filters; add an index only after measuring. See the [audit, section 6](../platform/data-and-agent-audit.md#6-search-and-pgvector-filter-first-rank-second). Keep unknown values unknown. Vector search is optional reranking under hard filter and authorization constraints, not a second inventory or authorization boundary. External leads have provider/kind identity and original source, not internal bookings.

**Writes:** action handler validates session, actor, record, inputs, authorization, capacity where applicable and explicit consent. One idempotency key tied to actor/action/payload, conflict if changed; actual transaction and receipt read-back. Native approvals may express genuine user consent, never commercial development gates. Do not auto-submit from model-generated UI, routines or retry. Preserve cancellation/unknown outcome, reconcile receipt before reissuing.

## 13. Testing and acceptance

Use existing [UI acceptance matrix](uiux/08-uiux-plan.md) as the single ledger (UI-01–14 plus UI-08b); [SAN-1766](https://linear.app/amo100/issue/SAN-1766) owns hosted proof. UI-08 requires real Google Maps tiles and grounded markers; UI-08b is the honest list fallback and never counts as UI-08 success. Do not treat this checklist as a competing status ledger.

- [ ] Real native Ask MDE request produces typed records and one visual presentation; no extra model call for selection; stock AG-UI agent parity.
- [ ] Real authorized photo decodes (`naturalWidth > 0`), missing photo placeholder, maximum 20-photo rental gallery, 5-card/3-AI previews, 21st-photo write denied and legacy 76-record input normalized before parse, no leaked tokens/unsafe URLs.
- [ ] Manual and AI filters share latest result; stable ordering and selected ref in cards/details/map/compare; wrong/late data rejected.
- [ ] Actual map tiles, grounded pins and precision; fallback explicitly not a map. Back/refresh preserves state; no invented routes.
- [ ] Native composer/history, Stop/Retry, queued follow-up and reconnect/replay work; no duplicate card or business write.
- [ ] 1440/768/390/320px, Chrome and Safari/WebKit, light/dark, EN/ES, keyboard/focus/alt and no page overflow.
- [ ] Actual authorized rental viewing and read-back, event TEST payment/ticket, restaurant request, attraction save; negative/failure and same-key retry.
- [ ] Two genuine independent customers: private records, files, memory, history, tools and computer sessions isolated; unauthorized actions denied. Shared public development catalog can be common.
- [ ] CI, reviewed migrations if needed, exact development SHA/digest, actual route/tool/receipt proof and screenshots; no production/Fintech volume changes.
- [ ] Optional surface, artifact or routine accepted only with own capability, permission, replay and failure tests; never delays core slice.

Run focused existing Bun tests, lint/typecheck and the native browser harness; verify actual commands in package scripts. Use disposable database probes for schema changes; don't rerun all costly workflows unnecessarily for docs-only changes. No public launch without explicit owner authorization.

## 14. Reference and reuse guide

Use official docs and pinned source. Read [AGENTS](../../../AGENTS.md), [app guidelines](../../app-guidelines.md), [design system](../../design-system.md), [API/migrations](../../api-and-migrations.md) and [skill index](../../../.claude/skills/INDEX.md). Load implement, copilotkit, openbot-screen-layout, openbot-data-access, mastra, supabase, testing, task-verifier and Railway as applicable; coordinate one worktree per task, preserve existing owners/PRs.

| Source | What to reuse or model → destination → verification |
| --- | --- |
| https://github.com/CopilotKit/OpenBot/tree/v1.2.12 | REUSE native workspace, agent configuration, provider and grants → examples/mde and app existing owners → actual deployed capability and stock AG-UI proof. |
| https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.12 | REFERENCE release behavior → SAN-1809/1796/1774 → real runtime/recovery/artifact tests. |
| https://docs.copilotkit.ai/generative-ui/components/standard-catalog | MODEL native component anatomy → existing a2ui.ts and card renderer → pinned catalog and real visual test. |
| https://docs.copilotkit.ai/generative-ui/components/surfaces | ADAPT one allowlisted experimental target → SAN-1778 workspace → fallback, route/actor changes, no duplicate UI. |
| https://docs.copilotkit.ai/concepts/generative-ui-overview | MODEL controlled vs declarative choice → SAN-1792 → actual typed result renders once. |
| https://github.com/mastra-ai/mastra/tree/%40mastra/core%401.87.0 | REFERENCE pinned tools, agents and workflows → existing managed harness, no new runtime → verified input/output, request context, continuation and action receipt. |
| https://supabase.com/docs/guides/database/postgres/row-level-security | MODEL least privilege and policies → owning declarative schema → role/actor allow-deny probes. |
| https://supabase.com/docs/guides/storage/security/access-control | MODEL private media → SAN-1768 → exact authorized bytes, denial and expiry. |
| https://supabase.com/docs/guides/ai/hybrid-search | MODEL optional hybrid ranking → SAN-1765/1806 → hard constraint recall and measured relevance before adoption. |
| https://developers.google.com/maps/documentation/javascript/advanced-markers/add-marker | MODEL one map adapter → SAN-1785 → real tiles/pins and selection. |
| https://developers.google.com/maps/documentation/places/web-service/place-photos | MODEL trusted place media and attribution → SAN-1789/1768 → correct photo and compliant delivery. |
| https://developers.google.com/maps/documentation/places/web-service/policies | REFERENCE data and caching rules → shared Places client → attribution and bounded calls. |
| https://docs.stripe.com/webhooks | MODEL signed payment event → SAN-1731 planned checkout → duplicate delivery yields one ticket. |
| https://playwright.dev/docs/best-practices | MODEL visible-state assertions → existing browser suites → actual desktop/mobile and negative proof. |

Research: GitHub source and Linear trackers; Firecrawl official catalog, surfaces and release; CopilotKit Docs; Context7 pinned CopilotKit and current Mastra docs (version limitation noted); read-only Supabase schema/count/extension inspection. No application code, hosted data, runtime or task status changed by this plan. Keep detailed feature plans and live task status in their existing owners.
