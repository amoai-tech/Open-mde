# Phase 5 — Maps and advanced discovery

[Rental plan index](README.md)

Steps 10 and 12. Extend discovery after the first transaction proof; adapter preparation can proceed independently.

## Verified capability inventory

| Capability | Status at 2 Dec, main 10307334 | Evidence |
| --- | --- | --- |
| Latitude/longitude | Observed hosted search | 31/45 coordinate pairs present; 14 missing. Coordinate presence alone does not establish precision |
| Native Map adapter | Proposed | SAN-1785, no rental-specific map found in inspected app paths; A2UI Map intentionally withheld in a2ui.ts |
| Map project and key | Unverified | No obvious dedicated Maps variable in inspected Railway service names; actual authorized provider project, Map ID, quotas, billing and deployment key must be verified |
| Bounds, nearby, routes, details | Proposed | SAN-1786–1789; no API success claimed |

### Implementation contracts and cost control

| Task | Input and provider | Behavior / acceptance |
| --- | --- | --- |
| SAN-1785 | Accepted canonical results, finite paired coordinates within [-90,90]/[-180,180] | Grounded Google tiles and markers, price label only with known price; select same RecordRef and revision. Unknown coordinates remain in list |
| SAN-1786 | Explicit user-selected visible bounds plus current filters | Validate coordinate range, west/east ordering including antimeridian policy, cap result limit; no automatic query for every camera event; reject superseded response |
| SAN-1787 | Grounded origin, category, bounded radius | Places Nearby Search; approved field mask, attributed result, unknown distance/status not fabricated |
| SAN-1788 | Verified origin/destination, supported travel mode and optional departure time | Routes API; provider duration and route geometry, no invented traffic/time |
| SAN-1789 | Verified place ID and necessary field mask | Place Details, source attribution and cost controls; no private MDE data sent unnecessarily |

Use an approved Maps project, Map ID and HTTP-referrer restricted browser key for Maps JS; restrict server-side Places/Routes credentials to necessary APIs and server authority, not browser-exposed secret keys. Do not prescribe a numeric quota, budget or cache duration until the owner verifies project settings and provider terms. Track request counts and billable SKU/field masks, rate-limit and debounce where appropriate, cache only as permitted, return a clear unavailable state on quota/provider failure. Prefer explicit map search. No new paid service or extension solely to draw existing coordinates. [Maps JS API key restrictions](https://developers.google.com/maps/api-security-best-practices), [Map IDs](https://developers.google.com/maps/documentation/javascript/map-ids/mapid-over), [Places field masks](https://developers.google.com/maps/documentation/places/web-service/choose-fields), [Routes](https://developers.google.com/maps/documentation/routes).

### Phase acceptance and commands

| Check | Expected |
| --- | --- |
| `bun test app/tests/discovery-contract.test.ts app/tests/detail-panel.test.tsx` | Discovery schema, coordinate validation and response ordering; native panel layout and interaction tests only. Actual map pin/card/detail sync and tiles require UI-07/08 browser proof |
| Proposed SAN-1785 browser test (UI-08) | Actual tiles, count of grounded markers, selected pin matches card and detail; missing coordinate record stays in list |
| Proposed UI-08b fallback test | Honest labelled list on provider failure; never counts as UI-08 |
| Proposed SAN-1786–1789 tests | Explicit bounded search, stale-response rejection, attributed nearby results, actual route and fields; quota failure and no unsupported provider claims |
| SAN-1797 mobile / SAN-1766 integration | List/map toggle preserves selection and camera; actual 390px screenshot and data read-back |

Actual provider configuration and live map rendering remain missing proof.

For SAN-1765, the new database did not have the vector extension in the 2 December read-only recheck. With 45 listings, retain the existing structured search as the baseline; do not add embeddings or HNSW to the first transaction. Later evaluate hard-filter correctness and retrieval recall against labelled rental queries; verify embedding model/dimensions and missing/stale embeddings. Begin with exact filtered similarity if needed, compare latency and recall before approximate indexing, and always retain the structured fallback. The [pgvector filtering guide](https://github.com/pgvector/pgvector#filtering) explains why approximate index post-filtering can return too few matches.

## Core and advanced maps

Step 10: SAN-1785 core real tiles, grounded pins, price labels, fit bounds, card/pin/detail synchronization; SAN-1797 mobile. Keep list records with unknown coordinates, label approximate accuracy, do not show zero/zero or invented pins. Map unavailable: honest location list (UI-08b), never counted as real map (UI-08).
Step 12: SAN-1786 explicit search visible bounds/selected area, SAN-1787 nearby supermarkets/gyms, SAN-1788 actual travel duration/routes, SAN-1789 Place Details, attribution, restricted keys and cost controls. Reuse legacy patterns after reading its AGENTS, adapt to native shell. Avoid separate map search state or auto-requery on every camera event. Verify authorized Maps project/Map ID/restricted browser key; no new paid resource without authorization.
References: [Advanced Markers](https://developers.google.com/maps/documentation/javascript/advanced-markers/start), [Nearby Search](https://developers.google.com/maps/documentation/places/web-service/nearby-search), [Routes](https://developers.google.com/maps/documentation/routes), [PostGIS](https://supabase.com/docs/guides/database/extensions/postgis).

### Step 10 — real native Google map

Keep one discovery dataset and map adapter.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/design-system.md> | Adapt native layout and theme around the map; do not replace the shell or enable an unsupported A2UI Map. |
| <https://developers.google.com/maps/documentation/javascript/advanced-markers/start> | Configure an approved restricted browser key and Map ID; use AdvancedMarkerElement with real valid coordinates. Verify actual tiles and synchronized RecordRef selection. |
| <https://github.com/amoai-tech/mdeai> | Inspect the existing legacy map behavior and normalization after reading its AGENTS; adapt only compatible pure mapping and tested interaction behavior. No legacy route/provider transplant. |

### Step 12 — advanced map tools, preferences and routines

Expand after first proof; prepare independent local tests earlier.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://developers.google.com/maps/documentation/places/web-service/nearby-search> | Use verified property origin, bounded radius and minimal required fields. Preserve provider attribution; never infer internal listing availability. |
| <https://developers.google.com/maps/documentation/routes> | Use real origins, destinations and requested travel mode; return provider route/duration or honest unavailable state. |
| <https://developers.google.com/maps/api-security-best-practices> | Restrict keys/API scope, measure quota and request costs, avoid automatic requests on every camera event. Validate actual settings before prescribing limits. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/architecture.md#personal-memory> | Reuse native personal memory only for user-scoped preferences; verify consent, corrections, removal and isolation. Memory is not canonical availability or a booking record. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/routines.md> | Adapt native owner-scoped opt-in routines for saved search alerts after core search works; verify owner authority, actual scoped inventory and notification controls. No separate scheduler unless needed and reviewed. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/automatic-learning.md> | If learning is later needed, verify assigned container, scope, approved published skill and actual skill usage; keep private customer conversations protected. Not a first-transaction dependency. |

## Phase diagrams — implementation reference

### Core map and selection sync

Use this to test real tiles, grounded pins and the separate degraded-list acceptance case.

**Diagram 1 — Target native Maps adapter and fallback.** Owner: SAN-1785 / SAN-1797. Steps: 10. Source: [Advanced Markers](https://developers.google.com/maps/documentation/javascript/advanced-markers/start). Verify: Real tiles and valid pins; separate UI-08b labelled fallback; missing coordinates retained.

```mermaid
flowchart TD
  A[Accepted discovery page] --> B[Keep all list records]
  A --> C[Select valid coordinate pairs]
  C --> D{Maps provider available?}
  D -->|Yes| E[Real tiles and grounded markers]
  D -->|No| F[Labelled location list]
  E --> G[Shared record selection]
  B --> G
  G --> H[Native detail panel]
  F --> H
```

### Search visible map area

Use this to avoid excessive camera-triggered queries and stale response overwrites.

**Diagram 2 — Target explicit visible-bounds query.** Owner: SAN-1786. Steps: 12. Source: [Discovery contract](../../../../app/src/lib/mde/discovery-contract.ts). Verify: Bounded user-triggered query with current filters; reject older issued responses.

```mermaid
sequenceDiagram
  actor U as Renter
  participant M as Native map
  participant S as Shared search
  participant R as Result state
  U->>M: Pan or zoom
  M-->>U: Offer search this area
  U->>M: Confirm visible bounds search
  M->>S: Valid bounds and current hard filters
  S-->>R: Validated page and request sequence
  alt Current response
    R-->>M: Updated grounded pins
    R-->>U: Matching cards
  else Stale response
    R->>R: Ignore older result
  end
```

### Advanced location intelligence

Use this to choose the correct provider and preserve provenance and cost controls.

**Diagram 3 — Target provider enrichment.** Owner: SAN-1787 / SAN-1788 / SAN-1789. Steps: 12. Source: [Places Nearby Search](https://developers.google.com/maps/documentation/places/web-service/nearby-search). Verify: Actual provider fields/attribution and routes; quota and unavailable state tests.

```mermaid
flowchart TD
  A[Selected grounded property] --> B{Customer intent}
  B -->|Nearby amenities| C[Places Nearby Search]
  B -->|Travel time| D[Routes API]
  B -->|Place information| E[Place Details]
  C --> F[Validate provider result]
  D --> F
  E --> F
  F --> G[Attribution and honest uncertainty]
  G --> H[Native cards map or directions]
  F -->|Unavailable| I[Explain missing result]
```

## How to use these Mermaid diagrams

Use the [shared Mermaid instructions](README.md#how-to-use-these-mermaid-diagrams). Keep exactly three phase diagrams with evidence/type labels, and re-render changed blocks.

## Phase execution checklist

- [ ] Inspect coordinate pairs and approved project/provider credentials; no paid resource without authorization.
- [ ] Build native grounded map plus explicit fallback; then bounded queries and enrichment.
- [ ] Prove real tiles, stable selection, provider failures, quotas and attribution.

- [ ] Update the existing task and PR with dated evidence, actual tests, missing proof and next action. No completion claim from this document alone.
