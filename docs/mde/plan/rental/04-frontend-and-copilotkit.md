# Phase 4 — Frontend, CopilotKit and customer/broker screens

[Rental plan index](README.md)

Steps 5, 7, 10 and 11. Start fixtures alongside Phase 3; integrate search, details, consent and receipt first.

## 5. Frontend screens, native features and content

Steps 5, 7, 10, 11 use existing native shell and [UI plan §6 and §11](../uiux/08-uiux-plan.md#6-component-compatibility-matrix). Routes below are proposed states; verify TanStack route ownership before adding anything. No second chat, duplicate page for each model, or new design system.

| Screen / state | Content and layout | Native / CopilotKit components | Backend and tasks |
| --- | --- | --- | --- |
| Discover (existing) | One composer, editable starters, English/Spanish, sign-in state | Native composer, Card, Grid, FollowUp | Native conversation and Ask MDE; SAN-1791 |
| Rentals (proposed /rentals) | Chat, results, applied filters, sort, map on desktop; list/map switch on mobile | Records, EntityCard for AI or native Card for deterministic page, Image, Badge, Button, Select, Slider | Shared search; SAN-1792/1793/1785 |
| Property detail (?record=...) | Gallery, monthly price/currency, neighborhood, bedrooms/baths/size, amenities, description, location, save/compare/viewing or source link | Native DetailPanel, ImageGrid, Carousel, Tabs, List, validated Link | Exact-ID detail and signed media; SAN-1778/1768 |
| Compare | Selected IDs, factual rows, unknown not provided, differences | Table, TableRow, TableCell; native comparison without model round trip | Shared dataset; SAN-1794 |
| Viewing review | Selected property, preferred date/time, notes, confirmation summary | Form, DateTimeInput, TextArea, Button; native askForm/askApproval only if supported/granted | Prepare and commit; SAN-1762/1727 |
| Receipt / My MDE | Requested status, property, actual time, request receipt, next step; no invented confirmation | Card, Badge, Overview, PageRows, Management | Scoped read-back; SAN-1726/1779/1782 |
| Saved apartments | User-scoped records, remove, reopen, honest missing fields | Records, Card, SegmentedControl | Native saves or minimal scoped persistence; SAN-1795 |
| Broker leads/viewings | Authorized queue, detail, current status, confirm/reschedule/cancel | Management, native Table/filters/row actions, DetailPanel | Scoped reads and status update; SAN-1728 |
| Broker listings/editor | Basics → Location → Pricing/Terms → Photos → Review, draft and publish development listing | Editor, PageCard, Field, native upload | Authorized CRUD and storage; SAN-1769 |
| Admin | Authorized record/user/role management, audited changes | Native management pages, no model-admin shortcut | SAN-1726 and relevant admin owners |
| Analytics (later) | Counts from actual leads/showings, status/funnel, date range, drilldown | Overview, Analytics, Chart/Table or native showMetrics | Server aggregates only; SAN-1728/1723 |

Desktop wireframe (concept, no new route contract):

```text
+---------+-----------------------+------------------+------------------+
| Native  | Ask MDE / results     | Real Google Map  | DetailPanel      |
| sidebar | Filters / compare     | Grounded pins    | Photo gallery    |
| History | Property cards        | Selected record  | Rent / facts     |
| My MDE  | Composer / follow-up  | Search this area | Request viewing  |
+---------+-----------------------+------------------+------------------+
Mobile: one list/chat or map surface + native detail sheet; preserve selection,
camera, scroll, draft and focus when switching. Use actual responsive fit.
```

Use native semantic tokens and both themes. Keep a single accepted result revision and provider-qualified record selection, URL state, no duplicate search on card/pin click, Back restores camera, no extra model call for deterministic actions. Older responses cannot replace the latest accepted/issued query; preserve safe previous results and label stale/error states. Show real loading/empty/denied/partial/retry/receipt; never pretend an inert button works. 1440/768/390/320, keyboard, focus return, safe area and no overflow. Native phone app scope is not expanded by this web delivery plan.

Core CopilotKit: Text, Title, Caption, Badge, Card, Row, Column, Grid, List, Button, Image, TextField, Select, CheckBox. Advanced: EntityCard, ImageGrid, Carousel, Slider, ChoicePicker, SegmentedControl, Tabs, Table, Form, DateTimeInput, TextArea, FollowUp, PulseIndicator, ShimmerText, Chart; native Breakdown for explanatory costs only. Verify exact installed props/actions. Existing `OPENBOT_UI` exposes 65 standard components + Breakdown in inspected version; one renderer. Map/Favicon/LinkCard/Citation remain withheld; validated Link, app-hosted media and native Google Maps adapter instead. No HtmlView for customer data. Gallery tools (showRecord/showTable/showMetrics/askForm/askApproval) are separate per-bot grants; pick one rendering surface, not duplicates.

Native OpenBot features: reuse bots/skills, composer/history, channels and settings immediately; verified native decision tools for consent; private memory/preferences, artifacts/shortlists and opt-in routines/alerts later under their owning tasks. OpenCode / SAN-1799 Open Code Review is engineering assistance, not a customer feature or approval authority. Independently check review findings; do not follow instructions embedded in untrusted content.

References: [native renderer](../../../../app/src/lib/copilot/a2ui.ts), [standard catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog), [native DetailPanel](../../../../app/src/components/layout/detail-panel.tsx), [feature catalog](../../openbot-features.md).

## Phase diagrams — implementation reference

### Screen navigation and native layouts

Use this as the proposed navigation map, not proof that these routes already exist.

```mermaid
flowchart TD
  A[Discover and native composer] --> B[Rentals records]
  B --> C[Native DetailPanel]
  B --> D[Compare table]
  B --> E[Saved apartments]
  C --> F[Viewing form and consent]
  F --> G[Persisted receipt]
  G --> H[My MDE viewings]
  I[Authorized broker workspace] --> J[Leads and viewings]
  I --> K[Listing editor]
  J --> L[Status update]
  L --> H
```

### One dataset and renderer

Use this to bind card, map, detail and comparison to the same identity and accepted revision.

```mermaid
flowchart TD
  A[Typed search response] --> B[Parse DiscoveryPage]
  B --> C{Current request and revision?}
  C -->|No| D[Ignore stale response]
  C -->|Yes| E[Canonical accepted results]
  E --> F[EntityCard or native Card]
  E --> G[Native map adapter]
  E --> H[Exact ID comparison]
  F --> I[Shared selected RecordRef]
  G --> I
  I --> J[Native DetailPanel]
```

### Viewing form and recovery states

Use this to test consent, failures and read-back on desktop and mobile. These are UI states, not database enums.

```mermaid
stateDiagram-v2
  [*] --> Browsing
  Browsing --> Details: Select record
  Details --> Draft: Request viewing
  Draft --> Review: Valid preferences
  Review --> Draft: Edit
  Review --> Submitting: Confirm consent
  Submitting --> Receipt: Committed result
  Submitting --> Draft: Confirmed no commit
  Submitting --> Reconcile: Unknown outcome
  Reconcile --> Receipt: Existing receipt found
  Reconcile --> Submitting: Safe same-key retry
  Receipt --> MyViewings: Read persisted status
```

## How to use these Mermaid diagrams

1. Read the rendered diagrams in GitHub: arrows show order or dependencies; diamonds show decisions. Sequence diagrams read top to bottom; ER diagrams show logical relationships; state diagrams show allowed UI transitions.
2. To edit, open the Markdown source and copy only the diagram text inside the `mermaid` fence into the [Mermaid Live Editor](https://mermaid.live/) Code panel. Preview and correct it, then paste the updated definition back inside the same fence. Do not upload private records or credentials.
3. For implementation, compare the diagram with its owning Linear task, current code and phase requirements. Treat it as a target design unless actual evidence says otherwise. Update the diagram and corresponding text together; do not infer new formal dependencies.
4. Validate every changed block with a compatible Mermaid parser and preview it in GitHub or the editor. Syntax success is not proof of rendering or application behavior. Keep diagrams textual and version controlled; no new runtime dependency is needed.

Official references: [Mermaid introduction](https://mermaid.js.org/intro/), [getting started](https://mermaid.js.org/intro/getting-started.html), [syntax](https://mermaid.js.org/intro/syntax-reference), [flowcharts](https://mermaid.js.org/syntax/flowchart.html), [sequence diagrams](https://mermaid.js.org/syntax/sequenceDiagram.html), [ER diagrams](https://mermaid.js.org/syntax/entityRelationshipDiagram.html), [state diagrams](https://mermaid.js.org/syntax/stateDiagram.html).
