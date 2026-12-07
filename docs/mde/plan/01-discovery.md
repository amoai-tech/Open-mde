# 01 — Discovery pages: native OpenBot roadmap

> **Stage:** prelaunch development · **Baseline:** 7 December 2026, main `f690426c9`. **Status:** implementation plan, not delivery evidence.
>
> [Feature index](README.md) · [Master roadmap](../roadmap.md) · [Customer experience](../user-experience.md) · [Shared UI acceptance](uiux/08-uiux-plan.md) · [SAN-1771 Discovery](https://linear.app/amo100/issue/SAN-1771) · [SAN-1798 Master tracker](https://linear.app/amo100/issue/SAN-1798)

## Table of contents

1. [Goal and current truth](#1-goal-and-current-truth)
2. [Shared three-panel experience](#2-shared-three-panel-experience)
3. [Discover home](#3-discover-home)
4. [Rentals](#4-rentals)
5. [Events and ticketing](#5-events-and-ticketing)
6. [Restaurants, cafés and nightlife](#6-restaurants-cafés-and-nightlife)
7. [Explore attractions](#7-explore-attractions)
8. [Trips and saved places](#8-trips-and-saved-places)
9. [Native components and features](#9-native-components-and-features)
10. [Frontend and backend setup](#10-frontend-and-backend-setup)
11. [Agents, workflows and data](#11-agents-workflows-and-data)
12. [Ordered implementation roadmap](#12-ordered-implementation-roadmap)
13. [Testing and acceptance](#13-testing-and-acceptance)
14. [Reference and reuse guide](#14-reference-and-reuse-guide)

## 1. Goal and current truth

One Ask MDE helps a customer **find → refine → compare → explore → save or book** real apartments, events, restaurants and attractions in Medellín. Deliver the first rental vertical; reuse it for the other three. Trips combine those same records rather than create another catalog. Do not require a model call for normal browsing, selection, filters, maps or details. Use AI when it adds value.

| Evidence | Verified or remaining work |
| --- | --- |
| Repository | Main at `f690426c9` (PR #80 merged). Native Discover/composer, DetailPanel, A2UI and shared discovery contract exist. No dedicated customer domain routes were observed in the inspected source. |
| OpenBot | v1.2.12 released December 6; MDE upgrade PR #77 merged, deployment evidence recorded under SAN-1809. Reuse; verify exact live revision and grants rather than upgrade again. |
| SDK | `@copilotkit/react-core` 1.88.0, `@ag-ui/core` 1.0.2; 69 installed standard components, 65 retained plus native Breakdown in catalog when enabled (previous installed-package audit). |
| Mastra | Core 1.87.0, CLI 1.41.0, pg 1.39.0 pinned in agent-mastra/package.json. Direct native discovery and streaming previously proved; actual default customer tool-to-card run remains unproven. |
| Business database | Read-only hosted check: 45 apartments, 500 rental_listing_images records, 24 listings with photo records, 21 without. No vector extension installed. Actual media delivery is not proven. |
| Schema | Current hosted public tables include apartments, neighborhoods, rental_listing_images, rental_listing_sources, leads, showings, profiles, partners, partner_members, landlord_profiles, user_roles and idempotency_keys. No event, venue catalog, ticket, favorite or trip tables observed; verify again before migrations. |
| Blockers | [#78](https://github.com/amoai-tech/Open-mde/pull/78) previously verified open/conflicting; [#47](https://github.com/amoai-tech/Open-mde/pull/47) open shared-contract work; [#51](https://github.com/amoai-tech/Open-mde/pull/51) hosted QA open. Real visual search, photo decoding, customer isolation and persisted transaction still need proof. |
| Documentation | Older native feature/adoption snapshots reference v1.2.7; use the pinned current source and [v1.2.12 release](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.12), not an obsolete upgrade instruction. |

**MVP definition:** all four domain pages share the native experience, real data, truthful source links, optional missing-photo fallback, exact selection, filters, maps where supported, and real supported transactions. A first visual rental slice can ship to development without waiting for Maps, other domains, advanced UI or new schema modules. Keep public-launch certification separate. No commercial approval, eligibility, ownership-paperwork, publication or freshness gate during development; preserve lawful provenance, authentication, actor authorization, RLS, consent, capacity, atomicity and idempotency.

Linear owns live status and dependencies. Do not duplicate the 62-task tracker or the 15-row UI acceptance ledger here. This document defines the page content and handoffs; existing tasks own execution.

## 2. Shared three-panel experience

Global OpenBot navigation stays outside the three content panels. A full-width discovery workspace is justified by side-by-side chat, results and map/detail; retain native tokens and layout conventions.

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

One deterministic result renderer consumes structured data. The existing A2UI chat catalog is for flexible explanations, comparisons or small interactive answers, not for inventing primary records. Avoid a Card wrapping a whole chat surface: existing OpenBot guidance starts it with Column. Keep the Gallery grant path distinct from the standard A2UI catalog.

## 3. Discover home

**Owner:** [SAN-1743](https://linear.app/amo100/issue/SAN-1743), [SAN-1791](https://linear.app/amo100/issue/SAN-1791). Existing home route: [index.tsx](../../../app/src/routes/_authed/_app/index.tsx); [starter and bot routing](../../../app/src/lib/mde-discovery.ts). Six editable starters already exist; don't rebuild them.

| Panel | Content and action |
| --- | --- |
| Ask MDE | Greeting, editable prompt, EN/ES, history and available skill commands |
| Results | Domain entry tiles: Rentals, Events, Restaurants, Nightlife, Explore, Trips; real saved/recent records only when supported |
| Context | Selected category guidance, recent saved places if authorized; no map request until user has a grounded result |

```text
[Ask MDE + editable prompt] | [Rentals] [Events] [Food] [Explore] | [Category guide / recent]
```

Journey: open Discover → select/edit starter (no auto-submit) → send once → route to caller-visible Ask MDE → show typed domain results. Core components: Card, Grid, Title, Text, Button, native composer. Advanced: FollowUp suggestions, preference memory and named recommendation surface only after proof. Reuse native thread creation and same-key recovery; no extra bot.

## 4. Rentals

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

## 5. Events and ticketing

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

## 6. Restaurants, cafés and nightlife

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

## 7. Explore attractions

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

## 8. Trips and saved places

**Owners:** [SAN-1745](https://linear.app/amo100/issue/SAN-1745), [SAN-1795](https://linear.app/amo100/issue/SAN-1795), [SAN-1788](https://linear.app/amo100/issue/SAN-1788), [SAN-1774](https://linear.app/amo100/issue/SAN-1774). Advanced after first discovery slices, not a blocker. Prompt: “Plan a three-day trip with museums, restaurants and a salsa night.”

```text
[Ask MDE trip preferences] | [Day 1 | Day 2 | Day 3]       | [Actual route / stop details]
[Change day 2]             | [Ordered saved stops]         | [Known travel duration]
[One composer]             | [Budget Breakdown / save]     | [Share private artifact]
```

Reuse Tabs, List, Card, Image, Form, Breakdown, Table and actual Routes API. Keep day order and revision in authorized canonical trip data; editing one day preserves the rest. Native artifact is an optional dated export, not trip persistence or booking. Unknown costs are not zero; itinerary is a proposal, not a reservation. Verify save/reorder/reopen and sharing permissions.

## 9. Native components and features

### 9.1 Core and advanced CopilotKit

[Official standard catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog) · [Pinned catalog integration](../../../app/src/lib/copilot/a2ui.ts) · [Existing native guidance](../../../app/src/lib/copilot/a2ui-guidance.ts).

| Category | Core | Advanced and intended owner |
| --- | --- | --- |
| Layout | Column, Row, Box, Grid/GridItem, Card, Divider, Spacer | Tabs, Flow, Popover as appropriate (SAN-1778) |
| Content | Title, Text, Caption, Label, Markdown, Icon, Badge, List/ListItem, Link | Table (SAN-1794), Chart and native Breakdown for sourced estimates (SAN-1745/1739) |
| Media | Image, EntityCard anatomy | Carousel/CarouselItem/CarouselMediaItem, ImageGrid (SAN-1768); Video only trusted content if useful |
| Inputs | Button, Pressable, Select, CheckBox, Slider | ChoicePicker, RadioGroup, SegmentedControl, TextField/TextArea, Form, DateTimeInput (SAN-1793/1782/1731/1732) |
| Feedback | Native tool activity, pending/empty/error | FollowUp, native PlanTool, retry and reconnect (SAN-1796) |

Check actual catalog names, props and renderer types before use. The existing catalog overrides Code, Markdown, Table, TableCell and TextField and adds Breakdown. It intentionally excludes Map (maplibre dependency) and Favicon, LinkCard, Citation (external icon privacy). Keep exclusions; use source Link and native Google Maps adapter. Do not enable HtmlView/sandboxed HTML for ordinary records. Native gallery components are separately published/granted; inspect [gallery-registry.ts](../../../app/src/lib/copilot/gallery-registry.ts) and [provider.tsx](../../../app/src/lib/copilot/provider.tsx). No grant implied by component registration.

### 9.2 Surfaces — core chat, advanced named page target

[Surfaces documentation](https://docs.copilotkit.ai/generative-ui/components/surfaces) · [pinned example](https://github.com/CopilotKit/CopilotKit/blob/v1.88.0/showcase/shell-docs/src/content/docs/generative-ui/components/surfaces.mdx). Context7 returned the 1.88.0 React example and prior installed SDK probe confirmed exports `GenerativeUISurface`, `useGenerativeUIState`, `useGenerativeUIFunction`. Current app source does not use these hooks; existing guidance targets chat. Experimental, not an MVP dependency.

SAN-1778: after core shared workspace works, test **one** proposed target named `discovery-insight` in Panel 3. Reuse same provider/catalog; restrict to Column, Text, List, Badge, Link only if actual installed types support them, fallback to deterministic facts. Give concise context for current domain and selected ref, validate model writes and reject stale run/route/thread results. Keep results, filters, map and booking outside model-owned UI. Test disabled capability, unmount, target replacement/deletion and account switch; use a second target only if measured benefit. Keep current chat renderer and no duplicate surface. Web mobile first; verify native mobile separately.

### 9.3 OpenBot feature adoption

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

### 9.4 Recent releases — reuse, not reinstall

| Official release | Use / verification |
| --- | --- |
| [1.2.8](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.8) | Plan/checklist and Playground; test native progress only for real multi-step work. |
| [1.2.9](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.9) | Native UI guidance for connected agents; verify initial and tool-result continuation, stock AG-UI compatibility. |
| [1.2.10](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.10) | Native activity/audit; trace errors and receipts without private data in logs. |
| [1.2.11](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.11) | Incremental replay; test refresh and thread switching. |
| [1.2.12](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.12) | Make this an artifact, queue, join-run state, reconnect events, timezone, multipart attachments and clickable tables. Verify native behavior in current development. Built-in/LangGraph automatic retries do not establish Mastra retries; lastTurnInitiator spec-only, not required. |

## 10. Frontend and backend setup

### 10.1 Frontend — reuse existing files

| Existing source | Change owner / expected use |
| --- | --- |
| [Discover route](../../../app/src/routes/_authed/_app/index.tsx), [channel route](../../../app/src/routes/_authed/_app/channel/$channelId.tsx) | SAN-1743/1778: preserve navigation and composer; domain routes are proposed, inspect router before introducing one shared domain route family. |
| [PageShell](../../../app/src/components/layout/page-shell.tsx), [PageParts](../../../app/src/components/layout/page-parts.tsx), [DetailPanel](../../../app/src/components/layout/detail-panel.tsx) | SAN-1778: native layout, URL-backed selection and mobile sheet. |
| [Discovery contract](../../../app/src/lib/mde/discovery-contract.ts) | SAN-1725: parse actual typed payload, provider + kind + recordId, revision, price/period, unknowns and source. |
| [Discovery entry helpers](../../../app/src/lib/mde-discovery.ts) | SAN-1743: current starter/bot selection, not yet the shared page state implementation. Adapt minimally. |
| [Transcript](../../../app/src/components/channels/chat-transcript.tsx), [provider](../../../app/src/lib/copilot/provider.tsx), [catalog](../../../app/src/lib/copilot/a2ui.ts) | SAN-1792: one controlled result presentation; existing declarative renderer for flexible answers. Adapt proven card worktree after syncing, not blind merge. |
| [Native card](../../../app/src/components/ui/card.tsx), [theme/design](../../design-system.md) | SAN-1792/1768: cover, facts, buttons, accessible fallback; no additional library or invented tokens. |
| [Tests](../../../app/tests/) | SAN-1766/1797: existing discovery-contract, mde-discovery and detail-panel tests; extend real behavior, not duplicate fixture suites. |

Use React/Vite/TanStack Router and native query/access patterns. One accepted query/page revision, exact composite identity and filter state; manual and AI intent converge on same validated handler. Selection and display are local/navigation state, not a new DB table. On query change reject stale results, distinguish loading/error/empty/stale, keep last good results labelled, reset or reconcile missing selected record. Authenticated manual navigation must work even if AI fails. No global state library or second CopilotKit provider unless demonstrated need.

### 10.2 Backend — existing native architecture

| Layer | Technology and responsibility |
| --- | --- |
| Runtime | OpenBot on Railway; native conversations, grants, tools and AG-UI translation. Separate native operational PostgreSQL; no migrations against business DB. |
| Agent | Existing `agent-mastra` managed harness; Mastra 1.87.0; actual tools and workflows, not a new API gateway. |
| Business data | Fresh MDE Supabase Postgres, canonical profiles and records, reviewed declarative schema, scoped SQL/RPCs, private Storage. |
| Retrieval | SQL hard filters first; pgvector/hybrid ranking later under SAN-1765/1806, only with measured benefit and matching embedding model/dimension. |
| Place data | Google Maps JavaScript, Places, Routes through existing owning tasks; bounded calls, accurate source and attribution. |
| Research | Granted Exa/Firecrawl supplementary research; no private customer data or invented internal inventory. |
| Payments | Existing Stripe TEST path under SAN-1731; server-authoritative quote, signed webhook, exactly-once logical fulfillment. |

No schema changes in this document. Current database lacks the vector extension and non-rental modules; domain owners add only needed declarations in [supabase/schemas](../../../supabase/schemas/) with pinned CLI and pg-delta workflow in [supabase/README.md](../../../supabase/README.md). Generate reviewed migration in disposable local environment, test grants/RLS/constraints, preserve applied migrations and promote through dedicated activation PR. No direct hosted DDL. Native Google/Better Auth verified issuer + subject maps to one canonical profile; don't presume native identity is a Supabase JWT. No client service-role key, unscoped proxy or model-provided actor trust.

## 11. Agents, workflows and data

### 11.1 One Ask MDE and existing skills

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

Direct domain tools first; optional bounded specialist delegation SAN-1742 only for complex work. No new customer-facing agent. Validate actual inputs/outputs and request context using installed Mastra types. Current Context7 Mastra results are current docs rather than indexed 1.87.0; the [Core 1.87.0 tag](https://github.com/mastra-ai/mastra/tree/%40mastra/core%401.87.0) and local lockfile/types remain authoritative.

### 11.2 Shared search and action sequence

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

**Media:** contract currently caps imagePaths at 50 and media at 20; prior audit max 76. SAN-1725/1768 hand off stable IDs/count and bounded preview; private paths remain server-side where possible. Resolve exact photo after authorization, no expiring bearer links in durable chat, show honest placeholder, gallery lazy/paged. Validate external destinations; do not fetch arbitrary URLs or copy restricted Places media.

**Search:** normalize filters once and verify SQL parity. Keep unknown values unknown. Vector search is optional reranking under hard filter and authorization constraints, not a second inventory or authorization boundary. External leads have provider/kind identity and original source, not internal bookings.

**Writes:** action handler validates session, actor, record, inputs, authorization, capacity where applicable and explicit consent. One idempotency key tied to actor/action/payload, conflict if changed; actual transaction and receipt read-back. Native approvals may express genuine user consent, never commercial development gates. Do not auto-submit from model-generated UI, routines or retry. Preserve cancellation/unknown outcome, reconcile receipt before reissuing.

## 12. Ordered implementation roadmap

These are handoffs, not new Linear issues. Keep existing dependencies and owners; parallelize work that does not require an upstream result. The two epics own progress counts and live status.

| Stage | Existing tasks | Output consumed by next stage |
| --- | --- | --- |
| 1. Foundation | [SAN-1719](https://linear.app/amo100/issue/SAN-1719), [SAN-1780](https://linear.app/amo100/issue/SAN-1780), [SAN-1720](https://linear.app/amo100/issue/SAN-1720), [SAN-1809](https://linear.app/amo100/issue/SAN-1809) | Verified actor, native runtime, pinned capability baseline. |
| 2. Real data contract | [SAN-1725](https://linear.app/amo100/issue/SAN-1725), [SAN-1762](https://linear.app/amo100/issue/SAN-1762), [SAN-1811](https://linear.app/amo100/issue/SAN-1811) | Resolve #47/#78, one actual wire fixture and bounded media count. |
| 3. Parallel core UI | [SAN-1792](https://linear.app/amo100/issue/SAN-1792), [SAN-1768](https://linear.app/amo100/issue/SAN-1768), [SAN-1778](https://linear.app/amo100/issue/SAN-1778), [SAN-1743](https://linear.app/amo100/issue/SAN-1743) | One renderer, real cover, three-panel selection, one native composer. Start fixture work now. |
| 4. First visual proof | [SAN-1766](https://linear.app/amo100/issue/SAN-1766), [SAN-1797](https://linear.app/amo100/issue/SAN-1797) | Actual signed-in rental query → card → photo/details → refresh, desktop and mobile. |
| 5. Core discovery & rental transaction | [SAN-1793](https://linear.app/amo100/issue/SAN-1793), [SAN-1794](https://linear.app/amo100/issue/SAN-1794), [SAN-1785](https://linear.app/amo100/issue/SAN-1785), [SAN-1789](https://linear.app/amo100/issue/SAN-1789), [SAN-1795](https://linear.app/amo100/issue/SAN-1795), [SAN-1782](https://linear.app/amo100/issue/SAN-1782), [SAN-1783](https://linear.app/amo100/issue/SAN-1783), [SAN-1721](https://linear.app/amo100/issue/SAN-1721) | Real filters, compare, map, favorite and consented viewing receipt. Existing identity, action and recovery owners join. |
| 6. Reuse four domains | [SAN-1729](https://linear.app/amo100/issue/SAN-1729) → [SAN-1731](https://linear.app/amo100/issue/SAN-1731); [SAN-1730](https://linear.app/amo100/issue/SAN-1730) → [SAN-1732](https://linear.app/amo100/issue/SAN-1732); [SAN-1744](https://linear.app/amo100/issue/SAN-1744) | Event and venue schema/tools, actual Stripe TEST ticket, actual reservation, grounded attractions. Domain data prep may start in parallel. |
| 7. Advanced | [SAN-1775](https://linear.app/amo100/issue/SAN-1775), [SAN-1765](https://linear.app/amo100/issue/SAN-1765), [SAN-1786](https://linear.app/amo100/issue/SAN-1786)–[SAN-1788](https://linear.app/amo100/issue/SAN-1788), [SAN-1745](https://linear.app/amo100/issue/SAN-1745), [SAN-1737](https://linear.app/amo100/issue/SAN-1737), [SAN-1774](https://linear.app/amo100/issue/SAN-1774), [SAN-1736](https://linear.app/amo100/issue/SAN-1736) | External leads, measured ranking, map enhancements, trips, memory, artifacts, proactive alerts; one experimental surface under SAN-1778. |
| 8. Verify full MVP | [SAN-1798](https://linear.app/amo100/issue/SAN-1798), [SAN-1766](https://linear.app/amo100/issue/SAN-1766), [SAN-1734](https://linear.app/amo100/issue/SAN-1734) | Existing 15 acceptance requirements, domain receipts, isolated users, exact development deployment. Advanced features not required unless explicitly scoped. |

```mermaid
flowchart TD
  A[1 Native identity and runtime] --> B[2 Actual typed contract]
  B --> C[3 Native cards]
  B --> D[3 Trusted media]
  C --> E[3 Shared workspace]
  D --> E
  E --> F[4 Real rental visual proof]
  F --> G[5 Full rental and map actions]
  F --> H[6 Events Restaurants Explore reuse]
  G --> I[8 MVP acceptance]
  H --> I
  F --> J[7 Optional advanced capabilities]
```

### 12.1 Minimal execution steps

1.1 Read current Linear issue, existing PR, AGENTS, relevant native skills and task ownership. Verify source SHA, package lockfile, worktree, current Railway environment and actual canonical schema. No business gates.

1.2 SAN-1725/1762: publish actual wire fixture from existing tool result. Correct aliases, price periods, missing values, media count and stale result handling. Verify #47/#78 owners, no duplicate DTO.

2.1 SAN-1792 + SAN-1768: in parallel build one controlled native renderer and scoped cover resolution; reuse existing tested work. Initial screen requests covers only. Test 0 and 76 images, valid record identity and actual decoded cover.

2.2 SAN-1778 + SAN-1743: compose native three panels, one composer, selection/back/refresh and fallback. Add manual filters/compare/map/save as owners are ready. Keep simple query and selection possible with AI off.

3.1 SAN-1766: prove first real rental visual slice on development, use actual account and source, screenshot desktop/390px. Then request actual viewing with consent under SAN-1782 and verify one persisted receipt and second customer denial. No action can be simulated as success.

3.2 Domain owners implement Events/Restaurants/Explore with same contract and layout. Add schema only where required, verified data sources, real supported actions and truthful external fallback. Parallelize domain preparation; do not copy Rental cards.

4.1 After core proof, evaluate one named surface, measured hybrid search, trip editor, native memory/artifact/routine features using their existing tasks. No new task required unless existing owners prove a genuine scope gap.

## 13. Testing and acceptance

Use existing [UI acceptance matrix](uiux/08-uiux-plan.md) as the single ledger (UI-01–14 plus UI-08b); [SAN-1766](https://linear.app/amo100/issue/SAN-1766) owns hosted proof. Do not treat this checklist as a competing status ledger.

- [ ] Real native Ask MDE request produces typed records and one visual presentation; no extra model call for selection; stock AG-UI agent parity.
- [ ] Real authorized photo decodes (`naturalWidth > 0`), missing photo placeholder, bounded 76-photo gallery, no leaked tokens/unsafe URLs.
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

Use official docs as reference, not blindly copied code. Read [AGENTS](../../../AGENTS.md), [app guidelines](../../app-guidelines.md), [design system](../../design-system.md), [API/migrations](../../api-and-migrations.md) and [skill index](../../../.claude/skills/INDEX.md). Load implement, copilotkit, openbot-screen-layout, openbot-data-access, mastra, supabase, testing, task-verifier and Railway as applicable; coordinate one worktree per task, preserve existing claims/PRs.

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
| https://docs.stripe.com/webhooks | MODEL signed payment event → SAN-1731 existing checkout → duplicate delivery yields one ticket. |
| https://playwright.dev/docs/best-practices | MODEL visible-state assertions → existing browser suites → actual desktop/mobile and negative proof. |

Research: GitHub source and Linear trackers; Firecrawl official catalog, surfaces and release; CopilotKit Docs; Context7 pinned CopilotKit and current Mastra docs (version limitation noted); read-only Supabase schema/count/extension inspection. No application code, hosted data, runtime or task status changed by this plan. Keep detailed feature plans and live task status in their existing owners.
