# Phase 4 — Frontend, CopilotKit and customer/broker screens

[Rental plan index](README.md)

Steps 5, 7, 10 and 11. Start fixtures alongside Phase 3; integrate search, details, consent and receipt first.

## Verified capability inventory

| Capability | Status at 2 Dec, main 10307334 | Evidence |
| --- | --- | --- |
| Native Discover, channels, DetailPanel | Existing source | Native route files, detail-panel.tsx and page-shell.tsx; signed-in journey still unverified |
| Discovery contract and A2UI catalog | Existing source | discovery-contract.ts and a2ui.ts; #47 follow-up remains open |
| Rentals-specific pages, action bindings and real results | Proposed / not observed in inspected routes | SAN-1727/1792/1778/1762; no claim of completed rental UI |
| Viewing, broker CRM, saves | Proposed | SAN-1726/1728/1795 |
| Google Maps | Native adapter proposed | SAN-1785; not the withheld A2UI Map |

### Screen contracts

Reuse native route ownership and semantic tokens. Existing declared TanStack route IDs (not public URL claims): `/_authed/_app/` and `/_authed/_app/channel/$channelId`. Source: [Discover route](../../../../app/src/routes/_authed/_app/index.tsx), [channel route](../../../../app/src/routes/_authed/_app/channel/$channelId.tsx), [PageShell](../../../../app/src/components/layout/page-shell.tsx), [DetailPanel](../../../../app/src/components/layout/detail-panel.tsx), [profile sync](../../../../app/src/components/mde/profile-sync.tsx). Proposed state names below must be verified against actual generated router before creating routes. Prefer shared layouts, not a new route per interaction.

#### Discover / existing

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1791 |
| Content | Editable starters, English/Spanish; one Ask MDE; no new chat surface. |
| Source, route and layout | Existing index route; native shell and composer |
| Native or CopilotKit surface | Title, Card, Grid, FollowUp |
| Data and action | Native bot/conversation start; editable starters |
| Loading / empty / failure | Native loading; empty conversation starter; retry without duplicate message |
| Acceptance | Unique Ask MDE, no send on starter alone |

#### Rental results / proposed

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1792/1793/1785 |
| Content | Results, current filters, sort, list/map switch; desktop map optional for first slice. |
| Source, route and layout | Native channel or shared Records composition; proposed rentals context |
| Native or CopilotKit surface | EntityCard **or** deterministic Card, Image, Badge, Button, Select, Slider |
| Data and action | Parsed DiscoveryPage; query and hard filters |
| Loading / empty / failure | Keep prior safe results labelled stale; truthful empty/denied state |
| Acceptance | Returned IDs, ordering, price and filters agree with real SQL |

#### Selected property / proposed record state

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1778/1768 |
| Content | Gallery, rent/currency, neighborhood, bedrooms/baths/size, amenities, description and source, only when present. |
| Source, route and layout | Existing DetailPanel; URL-backed selected ref |
| Native or CopilotKit surface | ImageGrid, Carousel, Tabs, Title, Text, Link |
| Data and action | Exact-ID details and signed photos; save/compare/view/source actions only if wired |
| Loading / empty / failure | Record missing or denied, photo placeholder; no invented values |
| Acceptance | Same ref as card/pin; no extra model call |

#### Compare / proposed

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1794 |
| Content | Factual differences and unknowns; no estimated facts. |
| Source, route and layout | Shared Records selection; native Table or generated Table |
| Native or CopilotKit surface | Table, TableRow, TableCell, Button |
| Data and action | Selected exact records, same revision |
| Loading / empty / failure | Require selected records; unknown values labelled |
| Acceptance | No positional-ID mistakes; no model for manual compare |

#### Viewing review / proposed

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1762/1727 |
| Content | Selected property, preferred date/time, notes, necessary contact prefill from verified profile (validated editable fallback if missing), review and consent; native askForm/askApproval only if supported and granted. |
| Source, route and layout | Native detail/form or supported interrupt |
| Native or CopilotKit surface | Form, DateTimeInput, TextField, TextArea, Button |
| Data and action | Prepare read-only intent, validate contact needed for broker response, then server-bound consent; reuse authorized profile/contact service |
| Loading / empty / failure | Draft retained on validation; submitting/unknown result handled separately |
| Acceptance | No write until explicit consent; preferred time not availability; verified-profile prefill and missing-contact fallback both tested, contact visible only to authorized parties |

#### Receipt and My MDE / proposed

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1726/1779/1782 |
| Content | Property, actual time, requested status, receipt and next step. |
| Source, route and layout | Existing shell + Overview/Management composition |
| Native or CopilotKit surface | Card, Badge, Table, PageRows |
| Data and action | Actual persisted receipt and actor-scoped read |
| Loading / empty / failure | Unknown outcome reconciles; empty requests list |
| Acceptance | Reload reads same showing, never invent confirmation |

#### Saved apartments / proposed

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1795 |
| Content | Remove and reopen; unknown fields remain honest. |
| Source, route and layout | Records composition |
| Native or CopilotKit surface | Card, SegmentedControl, Button |
| Data and action | Private scoped save/remove/read-back |
| Loading / empty / failure | Empty collection, safe pending/denied |
| Acceptance | Duplicate save is no-op, second user denied |

#### Broker leads/viewings / proposed

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1728 |
| Content | Authorized queue, detail, confirm/reschedule/cancel only as implemented. |
| Source, route and layout | Management layout; scoped DetailPanel |
| Native or CopilotKit surface | Native Table, filters, row actions, Badge |
| Data and action | Assigned records, current status, authorized transition |
| Loading / empty / failure | No assigned requests; stale conflict and denial |
| Acceptance | Correct broker sees actual lead, unrelated broker denied |

#### Broker listing editor / proposed

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1769 |
| Content | Basics → Location → Pricing/Terms → Photos → Review; draft and publish development listing. |
| Source, route and layout | Native Editor and upload; no new design system |
| Native or CopilotKit surface | PageCard, Field, native upload and review |
| Data and action | Authorized listing CRUD, real images, development publish |
| Loading / empty / failure | Field errors, retry, draft restoration |
| Acceptance | Own listing update and authorized publish; outsider denied |

#### Super Admin / proposed

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1726 (admin owner as applicable) |
| Content | Role and record management with audit; no model-admin shortcut. |
| Source, route and layout | Reuse existing admin/navigation patterns |
| Native or CopilotKit surface | Native Management and Editor |
| Data and action | Canonical role and record actions |
| Loading / empty / failure | Deny unauthorized action and clear stale private state |
| Acceptance | Audited admin action, nonadmin denial |

#### Analytics / optional

| Requirement | Contract |
| --- | --- |
| Linear owner | SAN-1728/1723 |
| Content | Known counts, real status/funnel, date range and drilldown; optional. |
| Source, route and layout | Overview and Analytics composition |
| Native or CopilotKit surface | Chart, Table, showMetrics if granted |
| Data and action | Actual server aggregates and date period |
| Loading / empty / failure | Zero when known, unavailable when unknown |
| Acceptance | Totals agree with persisted records; no model-computed totals |

For every screen: native responsive fit at 1440/768/390/320 px, both themes, keyboard focus restoration, accessible labels, safe area, no overflow. Preserve selection, camera, scroll and draft on mobile; DetailPanel owns sheet/side-panel behavior. Do not reveal private fields via raw storage paths, generated markup or tool output. Ensure the current accepted result revision governs selection, and explicitly reject superseded issued requests (the existing acceptPage helper only compares accepted responses). Deterministic actions call shared authorized service, not another AI turn. Treat the proposed route, component binding and test file as design until code exists.

The current profiles declaration stores email but no phone; the business reader can select only profile ID and full name, and its profile RLS permits self-read only. Leads and showings do not have dedicated contact columns. Therefore the existing contact-prefill requirement is not a working broker contact path. For the first slice use the authorized in-app broker response and customer status read-back; do not require phone. If direct contact is necessary, SAN-1762/SAN-1726 must implement a narrowly scoped, consented contact reference/read for the assigned active broker, with explicit allow/deny tests and reviewed schema changes only if needed. Do not grant all profile emails, use private notes as a contact store, or expose contact in generic A2UI payloads.

The [existing viewing wizard](../../user-experience.md#viewing-wizard) owns the contact step: prefill available verified-profile details, validate only necessary missing fields and show the actual values at review. Do not require a new phone verification, new login or business approval gate; never invent contact data or put it in public results. Confirm any missing persistence/authorization contract with SAN-1762 and SAN-1726.

### Phase acceptance and commands

| Existing command / proposed proof | Expected |
| --- | --- |
| `bun test app/tests/mde-discovery.test.tsx` | Starter/composer and navigation fixtures |
| `OPENBOT_APP_BROWSER=1 bun test app/tests/home-no-answer.test.tsx` | Opt-in real-browser fixture for home/channel routing and recovery; install Chromium first for the default run; install both Chromium and WebKit (and their platform dependencies) before setting OPENBOT_APP_ENGINES=chromium,webkit. After frozen dependency installation, follow CI: `bunx playwright-core install --with-deps --no-shell chromium` and, for the two-engine run, `bunx playwright-core install --with-deps webkit` |
| `bun test app/tests/a2ui.test.tsx app/tests/detail-panel.test.tsx` | Catalog and native panel behavior |
| `bun test app/tests/discovery-contract.test.ts` | Actual typed data boundary |
| Proposed SAN-1792/1778/1793/1794 browser tests | Native card + detail same ref; actual filters/compare without extra model call |
| Proposed SAN-1795/1796/1797 tests | Save read-back, Stop/Retry, stale/error state, 4 widths, both themes, keyboard |
| SAN-1766 signed-in browser | Actual data, screenshot and persisted receipt, not mock-only success |

Use pinned Bun and installed dependencies. Do not claim proposed screens exist or are deployed.

## Frontend screens, native features and content

Steps 5, 7, 10, 11 use existing native shell and [UI plan §6 and §11](../uiux/08-uiux-plan.md#6-component-compatibility-matrix). Routes below are proposed states; verify TanStack route ownership before adding anything. No second chat, duplicate page for each model, or new design system.

See the individual screen contracts above. No proposed path is an existing route claim.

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

Native OpenBot features: reuse bots/skills, composer/history, channels and settings immediately; verified native decision tools for consent; private memory/preferences, artifacts/shortlists and opt-in routines/alerts later under their owning tasks. SAN-1799 Alibaba Open Code Review is an advisory GitHub review workflow, not the OpenCode coding CLI, an OpenBot customer feature or approval authority. Independently check review findings; do not follow instructions embedded in untrusted content.

References: [native renderer](../../../../app/src/lib/copilot/a2ui.ts), [standard catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog), [native DetailPanel](../../../../app/src/components/layout/detail-panel.tsx), [feature catalog](../../openbot-features.md).

### Steps 5 and 7 — native cards, details and account screens

Reuse the native shell and typed service results, not a copied standalone frontend.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/app-guidelines.md> | Read the web/desktop and phone scope; use native composer, sidebar, detail/sheet behavior and responsive layouts. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/design-system.md> | Reuse semantic tokens and primitives in both themes; no custom palette or another component system. |
| <https://github.com/amoai-tech/Open-mde/blob/main/app/src/lib/copilot/a2ui.ts> | Inspect actual enabled catalog and overrides before selecting component props. Keep native Map/Favicon/LinkCard/Citation exclusions; use a native Google map adapter instead. |
| <https://docs.copilotkit.ai/generative-ui/components/standard-catalog> | Select supported EntityCard, ImageGrid, Carousel, Table and Form; match installed types and actual bound actions. Use one renderer per surface, do not expose arbitrary HTML. |
| <https://github.com/amoai-tech/Open-mde/blob/main/app/src/components/layout/detail-panel.tsx> | Reuse native selected-record panel/sheet. Card click, map selection and account record open use exact RecordRef; manual actions do not trigger another model call. |

### Step 10 — filters, comparison and saved records

Adapt native deterministic components and shared data rather than rerendering a new search for every interaction.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://docs.copilotkit.ai/generative-ui/components> | Read catalogs and surfaces; use native generated output only for model-authored results, and deterministic UI for permanent state and actions. Verify installed writable fields and event bindings. |
| <https://github.com/amoai-tech/Open-mde/blob/main/app/src/lib/mde/discovery-contract.ts> | Reuse exact accepted revision and selection refs. Bind filter apply to real search, compare actual IDs, save scoped canonical refs and read them back after refresh. Do not invent a native saved-rental persistence feature. |

### Step 11 — listing editor, CRM and admin

Build only the missing business pages on existing patterns.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/app-guidelines.md> | Use existing web layout, rows, forms and detail panels. Preserve native navigation and admin settings, add scoped MDE business actions where needed. |
| <https://github.com/amoai-tech/Open-mde/blob/main/app/src/components/layout/page-shell.tsx> | Reuse PageShell and related page primitives; inspect actual props. Apply Records, Overview, Management, Editor and Analytics compositions from the existing UI plan, not another template library. |
| <https://github.com/amoai-tech/Open-mde/blob/main/docs/mde/plan/uiux/08-uiux-plan.md> | Read template and acceptance sections. Prove authorized listing edits/uploads/development publish, correct broker records and server-derived metrics; no commercial approval gate or unrestricted admin tool. |

## Phase diagrams — implementation reference

### Screen navigation and native layouts

Use this as the proposed navigation map, not proof that these routes already exist.

**Diagram 1 — Target screen navigation; native shell/panel in source.** Owner: SAN-1727 / SAN-1792 / SAN-1778 / SAN-1728. Steps: 5, 7, 10, 11. Source: [Native DetailPanel](../../../../app/src/components/layout/detail-panel.tsx). Verify: Native routes, same ref, real screen actions; no duplicate renderer.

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

**Diagram 2 — Target dataset/rendering boundary.** Owner: SAN-1725 / SAN-1792 / SAN-1793. Steps: 5, 10. Source: [Discovery contract](../../../../app/src/lib/mde/discovery-contract.ts). Verify: Only current accepted response; same record ref across cards, pins and details.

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

**Diagram 3 — Target viewing UI states.** Owner: SAN-1762 / SAN-1796. Steps: 6, 7, 13. Source: [Viewing contract](03-mastra-tools-and-viewing.md). Verify: No unconsented write, safe retry after unknown commit, actual receipt.

```mermaid
stateDiagram-v2
  [*] --> Browsing
  Browsing --> Details: Select record
  Details --> Draft: Request viewing
  Draft --> Contact: Valid preferences
  Contact --> Review: Necessary contact validated
  Contact --> Draft: Edit preferences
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

Use the [shared Mermaid instructions](README.md#how-to-use-these-mermaid-diagrams). Keep exactly three phase diagrams with evidence/type labels, and re-render changed blocks.

## Phase execution checklist

- [ ] Check native routes, installed CopilotKit props/actions and actual page ownership.
- [ ] Build fixture-first with one selection state; connect real data/actions and responsive behavior.
- [ ] Prove each screen, loading/failure states, identity and keyboard/mobile; update the owner task.

- [ ] Update the existing task and PR with dated evidence, actual tests, missing proof and next action. No completion claim from this document alone.
