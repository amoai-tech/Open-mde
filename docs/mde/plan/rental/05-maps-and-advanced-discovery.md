# Phase 5 — Maps and advanced discovery

[Rental plan index](README.md)

Steps 10 and 12. Extend discovery after the first transaction proof; adapter preparation can proceed independently.

## 6. Core and advanced maps

Step 10: SAN-1785 core real tiles, grounded pins, price labels, fit bounds, card/pin/detail synchronization; SAN-1797 mobile. Keep list records with unknown coordinates, label approximate accuracy, do not show zero/zero or invented pins. Map unavailable: honest location list (UI-08b), never counted as real map (UI-08).
Step 12: SAN-1786 explicit search visible bounds/selected area, SAN-1787 nearby supermarkets/gyms, SAN-1788 actual travel duration/routes, SAN-1789 Place Details, attribution, restricted keys and cost controls. Reuse legacy patterns after reading its AGENTS, adapt to native shell. Avoid separate map search state or auto-requery on every camera event. Verify authorized Maps project/Map ID/restricted browser key; no new paid resource without authorization.
References: [Advanced Markers](https://developers.google.com/maps/documentation/javascript/advanced-markers/start), [Nearby Search](https://developers.google.com/maps/documentation/places/web-service/nearby-search), [Routes](https://developers.google.com/maps/documentation/routes), [PostGIS](https://supabase.com/docs/guides/database/extensions/postgis).

## Phase diagrams — implementation reference

### Core map and selection sync

Use this to test real tiles, grounded pins and the separate degraded-list acceptance case.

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

1. Read the rendered diagrams in GitHub: arrows show order or dependencies; diamonds show decisions. Sequence diagrams read top to bottom; ER diagrams show logical relationships; state diagrams show allowed UI transitions.
2. To edit, open the Markdown source and copy only the diagram text inside the `mermaid` fence into the [Mermaid Live Editor](https://mermaid.live/) Code panel. Preview and correct it, then paste the updated definition back inside the same fence. Do not upload private records or credentials.
3. For implementation, compare the diagram with its owning Linear task, current code and phase requirements. Treat it as a target design unless actual evidence says otherwise. Update the diagram and corresponding text together; do not infer new formal dependencies.
4. Validate every changed block with a compatible Mermaid parser and preview it in GitHub or the editor. Syntax success is not proof of rendering or application behavior. Keep diagrams textual and version controlled; no new runtime dependency is needed.

Official references: [Mermaid introduction](https://mermaid.js.org/intro/), [getting started](https://mermaid.js.org/intro/getting-started.html), [syntax](https://mermaid.js.org/intro/syntax-reference), [flowcharts](https://mermaid.js.org/syntax/flowchart.html), [sequence diagrams](https://mermaid.js.org/syntax/sequenceDiagram.html), [ER diagrams](https://mermaid.js.org/syntax/entityRelationshipDiagram.html), [state diagrams](https://mermaid.js.org/syntax/stateDiagram.html).
