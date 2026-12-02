# MDE AI — Real-World Product Experience

> Product experience specification · December 1, 2026 · Prelaunch development · Target OpenBot v1.2.7, not yet verified in MDE.

This is the practical companion to [prd.md](prd.md). The PRD defines product scope and acceptance; this document shows what a person sees, says, clicks and accomplishes. Implementation and dependency order belong to the technical plan, roadmap and existing [Linear tasks](https://linear.app/amo100/view/mde-open-773f4550cec9). Screen names, sample copy, wizard steps (except where explicitly sourced), and illustrative scenarios are proposed UX requirements, not claims that routes, tools or records already exist. Examples are fictional test scenarios, not live inventory.

## 1. The application in everyday life

MDE is a Medellín concierge, marketplace and business workspace. A person can discover a home, buy tickets, find a café, request a restaurant or venue booking, plan a trip, and organize the results in one workspace. A broker, organizer or partner can operate their own business from the same application. AI assists; manual pages remain useful without AI.

| Person | Real-world goal | Complete outcome |
| --- | --- | --- |
| New resident | Find a furnished apartment within budget | Compare actual listings, send one viewing request, track its status |
| Visitor | Find a rooftop restaurant and plan a weekend | Saved places, supported reservation request, editable itinerary |
| Event attendee | Buy two tickets for a salsa event | Stripe TEST payment, two valid tickets, wallet and check-in |
| Broker | List an apartment and manage new enquiries | One canonical listing, assigned lead and viewing, actual metrics |
| Organizer | Publish a jazz night and sell tickets | Real tiers/inventory, orders, attendees and reconciled sales |
| Restaurant / venue operator | Receive and respond to requests | Own venue profile, menu/packages and persisted response |
| Super Admin | Manage the marketplace and fix operational issues | Authorized CRUD, role management and auditable exceptions |

**Product rule:** search → compare → decide → act → persisted receipt → return. A chat answer alone is not a successful transaction. Use real development records and lawful media; no commercial verification, moderation, ownership, publication or booking approval flags may block development. Authentication, actor/record authorization, membership, RLS, explicit action consent, atomicity, audit and payment integrity are mandatory. Public-launch certification is separate and requires explicit owner authorization.

## 2. What the application looks like

### 2.1 Logical navigation and screen register

Reuse native OpenBot navigation, settings, conversation history, component primitives and artifact library. These are logical screen labels, not proposed literal URL paths or a second router.

| Area | Screens and primary controls | Owner / priority |
| --- | --- | --- |
| Welcome and sign-in | Native onboarding, sign-in, session recovery, optional preferences, continue | [SAN-1719](https://linear.app/amo100/issue/SAN-1719), P0 |
| Ask MDE Home | Composer, suggested prompts, recent conversations, recent own activity, resume | [SAN-1743](https://linear.app/amo100/issue/SAN-1743), P0 |
| Rentals | Search/filter, results, map, property detail, compare, viewing request | [SAN-1727](https://linear.app/amo100/issue/SAN-1727), P0 |
| Events | Browse, event details, tier/quantity selection, checkout, wallet | [SAN-1729](https://linear.app/amo100/issue/SAN-1729) / [SAN-1731](https://linear.app/amo100/issue/SAN-1731), P1 |
| Restaurants / Cafés / Nightlife | Discovery, filters, place detail, source, directions, supported reservation | [SAN-1730](https://linear.app/amo100/issue/SAN-1730) / [SAN-1732](https://linear.app/amo100/issue/SAN-1732), P1 |
| Private Venues | Capacity/package search, details, compare, proposal request | SAN-1730 / SAN-1732, P1 |
| Explore | Attractions, neighborhoods, places, save, directions | [SAN-1744](https://linear.app/amo100/issue/SAN-1744), P1 supporting |
| My MDE | Overview, bookings, tickets, saved items, profile and preferences | [SAN-1726](https://linear.app/amo100/issue/SAN-1726), P0/P1 |
| Trips | Trip list, itinerary timeline, stops/map, edit, export | [SAN-1745](https://linear.app/amo100/issue/SAN-1745), optional expansion |
| Reports | Native Artifacts library, viewer/editor, versions, export, private sharing | [SAN-1774](https://linear.app/amo100/issue/SAN-1774), P1 supporting |
| Broker workspace | Overview, listings, listing editor, leads, viewing calendar, analytics | [SAN-1728](https://linear.app/amo100/issue/SAN-1728) / [SAN-1769](https://linear.app/amo100/issue/SAN-1769), P0/P1 |
| Organizer workspace | Overview, events/editor, tiers, orders, attendees, scanner, analytics | [SAN-1770](https://linear.app/amo100/issue/SAN-1770), P1 |
| Restaurant / venue workspace | Overview, profile, menu/packages, requests, analytics | [SAN-1773](https://linear.app/amo100/issue/SAN-1773), P1 |
| Super Admin | Users/roles, records, transaction exceptions, bots/skills/apps/channels, audit/health | SAN-1726 / [SAN-1772](https://linear.app/amo100/issue/SAN-1772), P0/P1 |
| Investment | Projects/units, comparison, buyer enquiry, scoped developer CRM | [SAN-1739](https://linear.app/amo100/issue/SAN-1739), Post-MVP |
| Settings and automation | Native account, connections, memory, channels, routine schedule/history | Native settings; [SAN-1736](https://linear.app/amo100/issue/SAN-1736) advanced routines |

### 2.2 Shared shell and layout

Proposed desktop experience, not a fixed pixel layout or separate chat implementation:

```text
+----------------+---------------------------------+------------------------+
| MDE AI         | Rentals                         | Map / selected details |
| Ask MDE        | Filters: budget, beds, area     | Real selected record   |
| Discover       | Grounded cards + match reason   | Photos / amenities     |
| My MDE         | Compare / Save / View details   | Request viewing        |
| Business*      |                                 | Source and unknowns    |
| Settings       | Ask MDE: Refine my search...    |                        |
+----------------+---------------------------------+------------------------+
* Business navigation only for a verified authorized role.
```

At 1440px use native sidebar plus main content and contextual map/detail surface when useful. At 768px collapse secondary surfaces. At 390px use a single main focus, accessible list/map/detail navigation, native sheet where appropriate and one composer. Preserve selection, filters, back/forward and conversation context. No sideways page overflow, duplicate composers or invented map pins.

Native settings/admin configuration screens use PageShell, PageSection, PageRows and Item. Tables, editors and discovery canvases may justify a layout variation. Use native semantic tokens in light/dark, readable contrast, labels, keyboard focus, Escape and focus return. Responsive web is the first target; the native phone app is not a full marketplace clone.

### 2.3 Frontend behavior shared by every page

| State | User experience |
| --- | --- |
| Loading | Real progress or skeleton, no fake content; preserve prior safe results when refreshing |
| Results | Actual count, applied filters, matching records, source and selection |
| No matches | Explain active hard filters; offer explicit changes, never silently relax budget |
| Partial data | Label unknown amenities/price/hours; records without location stay in list |
| Provider unavailable | Preserve canonical results; clear warning and retry, never fake availability |
| Action pending | Disable duplicate submit for this intent, show actual processing state |
| Action failed | Keep input, clear useful error, retry with same idempotency intent or reconcile |
| Permission denied | No private payload; explain access is unavailable, no privileged fallback |
| Success | Show persisted receipt and next action; invalidate scoped views |
| Refresh / restart | Restore permitted history, selected state and committed records, never replay a write |

Shared owners: [SAN-1722](https://linear.app/amo100/issue/SAN-1722) shell, [SAN-1723](https://linear.app/amo100/issue/SAN-1723) templates, [SAN-1725](https://linear.app/amo100/issue/SAN-1725) discovery, [SAN-1768](https://linear.app/amo100/issue/SAN-1768) maps/media/navigation.

## 3. Ask MDE — one chatbot, ten skills

The customer sees one native assistant across discovery and their workspace. The ten configured customer skills below come from [skills.yaml](../../examples/mde/skills.yaml). They describe capabilities, not ten separately deployed agents. On the checked baseline, viewing and bookings declare empty tool grants; real business execution is not established by skill text.

| Skill | Example customer message | Expected UI / capability |
| --- | --- | --- |
| rentals | Find furnished two-bedroom apartments in Laureles under COP 3 million. | Grounded cards, filters, map/list, match reasons |
| compare | Compare the first and third apartments. | Table keyed by selected IDs, monthly costs, known/unknown amenities |
| viewing | Request a viewing of the second one on Tuesday at 3 PM. | Review date/contact/record, explicit submit, persisted request |
| events | What salsa events are happening this weekend? | Dated event cards, actual tier details, checkout option |
| restaurants | Find rooftop restaurants for six in El Poblado. | Grounded places, known hours, reservation request if supported |
| explore | Find quiet cafés and parks near Laureles. | Place cards, map, directions and save |
| trip | Plan a three-day trip with museums and local food. | Editable itinerary, grounded stops and routes |
| investment | Compare two new developments within my budget. | Sourced project comparison and explicit assumptions; advanced |
| venues | Find a private venue for 50 people. | Capacity/package results, inquiry review |
| bookings | Show my viewings and tickets. | Own records, actual status and permitted next actions |

### 3.1 Conversation interaction

- Answer first with the most useful grounded results; use concise explanations, source links, known costs and unknown fields.
- A follow-up such as “only with balconies” changes the shared query, not the user identity. “The third one” resolves against stable displayed record IDs; if ambiguous ask which result.
- Clicking a card, map pin, detail, tab or deterministic filter does not require another model inference.
- Native history, progress, Stop/Retry and restore are shared. A stopped run with an uncertain transaction outcome checks its receipt before offering retry; never assume stopping undid a committed action.
- English and Spanish are supported product goals; COP, price period, America/Bogota and original source facts remain explicit.
- Business capabilities are role-scoped tools in the same workspace. No separate customer assistant for each page and no automatic specialist proliferation.

### 3.2 Agent and tool responsibility

```mermaid
flowchart TD
  U["User in native workspace"] --> C["Ask MDE"]
  U --> P["Manual page / wizard"]
  C --> S["Select skill and granted capability"]
  S --> M["Native Mastra integration"]
  M --> B["Shared authorized business service"]
  P --> B
  B --> D["Canonical business data"]
  B --> X["Supported Maps / research / Stripe"]
  B --> R["Typed results or persisted receipt"]
  R --> V["Native UI / dashboard"]
  R --> A["Optional native report"]
```

| Logical capability | Execution responsibility | Output |
| --- | --- | --- |
| Intent routing and clarification | One initial concierge | Selected skill, missing inputs and current context |
| Discovery and comparison | Canonical retrieval, structured fallback and public research when needed | Stable IDs, facts, source type, coordinates where known |
| Viewing / reservation / event writes | Narrow authorized service or deterministic Mastra workflow when multi-step | Persisted receipt, status, typed errors |
| Ticket payment and fulfillment | Stripe signed webhook and canonical payment/ticket service | Reconciled payment and exactly purchased ticket count |
| Business metrics | One scoped deterministic metric contract | Period, definition, actual counts/sums, currency, timestamp |
| Reports | Native artifact capability over permitted read data | Versioned artifact, not a second write engine |
| Memory / scheduled tasks | Native supported history/memory and routines | User-owned preferences and opt-in reports |

Capability descriptions are not SDK method names. [SAN-1720](https://linear.app/amo100/issue/SAN-1720) and [SAN-1762](https://linear.app/amo100/issue/SAN-1762) own real integration and actor transport. Machine credentials never establish customer identity. Manual and AI operations share services. No arbitrary SQL, invented endpoints, broad service-role proxies or second CopilotKit runtime.

## 4. Customer journey — find and view an apartment (first vertical proof)

**Scenario:** a new resident wants a furnished 2BR in Laureles under COP 3M/month. Sample prices in this section are illustrative, not available listings.

| Step | Screen / user action | AI and UI behavior | Actual outcome |
| --- | --- | --- | --- |
| 1 | Sign in and open Ask MDE or Rentals | Native session, current user's context | One verified identity |
| 2 | Enter budget, bedrooms, furnishing, area or type the same request | Search canonical inventory first; normalize filters | Actual matching record IDs |
| 3 | See cards and map; click Apartment B | Same IDs in results/map/details; omit unknown coordinates | Selected real record |
| 4 | Ask “only with a balcony”; choose two to compare | Known facts and explicit unknowns, no fabricated balcony | Filtered results and comparison |
| 5 | Save an apartment | Deterministic authorized save | One user-owned saved link |
| 6 | Request a viewing | Review selected listing and date/time/contact | One atomic lead and showing |
| 7 | Open My Bookings | Status from persisted record | Requested status, not automatically confirmed |
| 8 | Broker opens Leads / Viewings | Current assigned business scope | Exactly one matching lead and showing |
| 9 | Broker responds using supported action | Both pages re-read canonical status | Customer sees actual updated outcome |

Example conversation (copy proposal):

**Customer:** Show furnished 2-bedroom apartments in Laureles under COP 3 million per month.

**Ask MDE:** Here are the matching apartments from the connected inventory. You can compare prices, view photos and see their locations. Balcony information is not available for every property.

**Customer:** Compare these two, then request a viewing for the second.

**Ask MDE:** Here is the comparison. Choose a preferred date and time for the selected apartment.

The user reviews and submits the request. Only after the canonical transaction succeeds: “Viewing requested. You can track the response in My Bookings.” Display the actual receipt reference, listing and requested time. For an external-only listing, show the original source link; an internal viewing requires a real canonical MDE listing and actual authorized broker assignment. An imported candidate with these facts may use the development workflow without commercial gates.

### Rental detail and comparison

Detail: source and photos, rent with period, neighborhood, bedroom/bath count, size, furnishings, amenities, known fees, location, availability evidence if known, save/compare/request or external link. Comparison: same units and price basis, unknown fees distinct from zero, meaningful trade-offs, no recommendation based on invented facts.

### Viewing wizard

| Step | Input / control | Validation |
| --- | --- | --- |
| 1. Selected property | Read-only summary, change selection | Actual canonical record, authorized broker assignment and permitted workflow |
| 2. Preferred visit | Date, time, timezone, optional note | Valid requested time; no fake slot availability |
| 3. Contact | Necessary contact details; reuse verified profile where supported | Validate required fields, keep private |
| 4. Review | Property, time, contact, action consent; Back / Submit | Re-resolve target and current actor |
| 5. Result | Receipt, status, My Bookings | One lead + showing, or recoverable error |

```mermaid
sequenceDiagram
  actor R as Renter
  participant W as Native UI
  participant S as Authorized service
  participant D as Canonical DB
  actor B as Assigned broker
  R->>W: Select and review viewing
  W->>S: Confirmed intent and request key
  S->>D: Atomic lead and showing
  D-->>S: Persisted receipt
  S-->>W: Requested status
  B->>S: Read assigned viewings
  S-->>B: Same request
```

Acceptance: actual hard filters, synchronized selection, no duplicate requests on double submit/timeout, no half-created lead, broker assignment correct, outsiders denied, history and status survive refresh. Owners: SAN-1727/1762/1728; SAN-1721 is historical vertical proof, not a substitute for target-runtime verification.

## 5. Broker journey — list a property and manage leads

**Scenario:** a broker creates a furnished apartment, uploads real photos, publishes in development, sees it in discovery and receives a renter's request.

The [SAN-1769 listing editor](https://linear.app/amo100/issue/SAN-1769) explicitly specifies Basics → Location → Pricing/Terms → Photos → Review with draft recovery and canonical publish. Use that flow, not another onboarding engine.

| Wizard step | Fields / controls | Success and recovery |
| --- | --- | --- |
| 1. Basics | Title, type, beds, baths, size, furnishing, amenities, description | Valid typed fields; draft can be resumed |
| 2. Location | Neighborhood, address, grounded coordinates/location selection | Correct known map pin; do not invent missing coordinates |
| 3. Pricing / Terms | COP amount, price period, known fees, terms | Validate amounts and units; optional unknowns labeled |
| 4. Photos | Upload, preview, reorder/remove, lawful source | Real storage reference; failed upload retry; no generated listing photos |
| 5. Review | Summary, edit sections, save draft or publish development listing | One canonical listing, updated detail/CRM, same ID on edit |

AI can draft a description from entered facts, identify missing information or suggest a title; the broker can edit it. It does not invent amenities, require ownership documents, or publish on behalf of an unauthorized actor. Use the same editor for create/edit. Persist drafts through supported canonical contract; failed final save must not create duplicate records or orphan media silently.

**CRM journey:** Overview → Listings → Leads → selected request → Viewings → update allowed status → Analytics. A broker sees only authorized inventory/assigned leads. Calendar entries correspond to actual showing records. The customer sees the same status from My MDE.

Example business prompt: “Show last month's leads that have not received a response, then create a viewing-conversion report.” Ask MDE reads scoped metrics and actual rows; the report is optional, and it never changes a lead stage without a separate authorized action.

## 6. Events and ticketing — organizer to attendee

### 6.1 Create an event (proposed wizard, SAN-1729)

| Step | Fields / controls | Actual outcome |
| --- | --- | --- |
| 1. Event basics | Name, category, description, media | Valid event draft |
| 2. Date and venue | Start/end, timezone, venue/address, capacity | Known time and location |
| 3. Ticket tiers | Name, price/COP, quantity, sales window where supported | Valid tiers and capacity |
| 4. Review and publish | Summary, edit, publish development record | Canonical event with real tiers |

AI may draft promotional copy from actual facts; generated concepts must be labeled, not passed off as actual event photos. A ticket capacity check is transaction integrity, not a commercial approval gate.

### 6.2 Attendee purchase journey (SAN-1731)

**Example:** “Find a salsa event this Saturday and buy two general admission tickets.”

| Step | Screen | User action and backend result |
| --- | --- | --- |
| 1 | Events discovery | Filter by date, category, location, budget; show actual event records |
| 2 | Event detail | Review venue, date, real tier and known availability |
| 3 | Ticket selection | Choose tier and quantity; service checks actual capacity |
| 4 | Order review | Show actual quantity, total, currency and disclosed fees; explicit proceed |
| 5 | Stripe TEST checkout | Secure provider flow; no card details in chat |
| 6 | Payment status | Return may be pending; signed webhook establishes paid result |
| 7 | My Tickets | Two valid tickets for quantity two, secure QR and actual order status |
| 8 | Organizer scanner | Authorized scan validates ticket; repeated scan handled safely |
| 9 | Organizer analytics | Paid/refunded orders, net/gross definitions, distinct check-ins reconcile |

```mermaid
flowchart LR
  O["Organizer publishes event"] --> E["Attendee selects tier"]
  E --> R["Review total and quantity"]
  R --> P["Stripe TEST checkout"]
  P --> W["Verified webhook"]
  W --> T["Paid order + tickets"]
  T --> Q["Customer wallet"]
  T --> A["Organizer orders / analytics"]
  Q --> C["Authorized check-in"]
```

Failure examples: cancelled checkout returns to review without issuing a paid ticket; delayed webhook shows pending; duplicate/out-of-order webhook is reconciled; sold-out conflict does not oversell; refund where supported updates entitlement and metrics from authoritative records. No redirect-as-proof. No live charges during this development slice.

Organizer workflow: Overview → My Events → Event detail → Orders → Attendees → Check-in → Analytics. SAN-1770 owns dashboard composition, not another payment service.

## 7. Local discovery, restaurants and private venues

**Scenario:** a visitor asks for a rooftop restaurant for six in El Poblado. The same discovery template also serves cafés, nightlife and private venues.

| Screen | Fields / content | Primary action |
| --- | --- | --- |
| Restaurants | Cuisine, budget, atmosphere, neighborhood, known hours, photos, sourced menu | Directions, save, request reservation if supported |
| Cafés | Location, known Wi-Fi/workspace attributes, hours, price where known | Save, directions |
| Nightlife | Music, vibe, location, event/date, known hours | Open place/event, supported request |
| Private venues | Event type, capacity, date, budget, facilities, actual packages | Compare, request proposal |
| Place detail | Address, source, known facts, trusted media, map, contact | Supported transaction or original source |

Search MDE inventory first, then grounded public research. A Google Places result or web page does not establish an available table. If a provider or authorized partner request path is missing, offer source/contact; do not create a fictitious reservation.

### Restaurant reservation wizard (proposed, SAN-1732)

| Step | Input | Result |
| --- | --- | --- |
| 1. Restaurant | Selected place and supported request path | Actual target |
| 2. Visit | Date, time, number of guests, optional preferences | Valid requested details |
| 3. Contact and review | Necessary contact, summary, consent | Explicit submit |
| 4. Request status | Actual receipt and next step | Persisted request, initially pending unless authoritative confirmation exists |

### Private venue inquiry wizard (proposed)

Select venue/package → enter event type/date/guest count → enter budget and requirements → review/contact/consent → submit once → track actual response. Example: “Find a venue for a 50-person corporate dinner under COP 5 million.” Show known capacity and price basis; no made-up quotation or guarantee of availability.

### Partner workflow

Operator signs in → opens own profile/menus/packages → updates a real offering → reviews incoming request → accepts/declines or replies through supported service → customer sees the recorded status. Ask MDE can draft a proposal from actual packages, never promise a booking or send an unsolicited message. Partner dashboard is [SAN-1773](https://linear.app/amo100/issue/SAN-1773), data/discovery SAN-1730, transactions SAN-1732.

## 8. Explore and trip planning

**Scenario:** “Plan three days in Medellín with art, cafés and local food, starting in Laureles.”

1. Explore shows actual places and source-backed details; customer saves selected places.
2. Trip wizard gathers dates, starting area, interests, budget and travel preferences; unknown hotel location may remain unspecified.
3. Ask MDE proposes days and stops using known hours and grounded route data. Mark conflicts and estimates; do not invent travel times.
4. User opens the itinerary editor, changes stop order, removes/adds places and optionally rechecks routes.
5. Save creates one owned trip and ordered stops. A failed route calculation does not erase the draft.
6. Link actual existing tickets/viewings/reservations by ID; suggested activities are not bookings.
7. Optionally create a private native artifact travel guide and export it.

```text
My trip: Medellin, 3 days
Day 1 | Morning stop -> Lunch -> Afternoon stop
Day 2 | Morning stop -> Afternoon stop
Day 3 | Morning stop -> Evening stop
Map / route: sourced stops only
Actions: Add stop | Reorder | Save | Create report
```

Illustrative layout, not fixed venue data. Owners SAN-1744 (Explore/saved places integration), SAN-1745 (optional trip/stop editor); shared routes/maps SAN-1768. No separate trip agent or booking engine.

## 9. Property investment (Post-MVP)

Buyer selects budget, area, property type and goals → compare actual project/unit records → examine sourced price/size/terms and explicitly labeled assumptions → request consultation → authorized developer sees the scoped enquiry in reused CRM capabilities. Optional sheet compares scenarios with user-editable inputs, not guaranteed returns. No sale checkout, mortgages, contracts or title transfer. Owner SAN-1739. Do not introduce a separate lead engine.

## 10. Five dashboard experiences

Dashboards are deterministic business pages, not generated AI mockups. A signed-in user sees real scoped data before asking AI. Shared metric definitions, data timestamp, period, currency and role scope come from the canonical service. All illustrative numbers below are sample fixtures, not measured MDE data.

| Dashboard | Primary page sections | Core buttons / actions | Ask MDE example |
| --- | --- | --- | --- |
| Customer | Upcoming bookings, tickets, saved listings/places, trips, recent reports | Open booking, save/remove, permitted cancel/change, open wallet | “What do I have planned this weekend?” |
| Broker | Listings, new/assigned leads, viewing calendar, conversion | New listing, edit, open lead, update allowed status, report | “Which inquiries need a response?” |
| Organizer | Events, paid orders, inventory, attendees, check-in, revenue | Create event, edit, open orders, scan, supported refund | “Compare sales and check-ins by event.” |
| Partner | Own venue, menus/packages, incoming requests, response time | Edit profile, add package, respond, proposal | “Summarize requests for next weekend.” |
| Super Admin | Users/roles, inventory, exceptions, bots/skills/apps, audit and health | Manage authorized records, grants, inspect/retry supported operations | “Show failed test payments needing reconciliation.” |

### Example broker Overview

```text
Broker workspace                         Period: This month
[Listings: 24] [Leads: 86] [Viewings: 32] [Conversion: 37.2%]
Lead / viewing trend         | Upcoming viewings
Assigned leads table        | Pending responses
Actions: New listing | Open calendar | Generate private report
Ask MDE: Which leads need attention?
```

Conversion example assumes 32 distinct leads with linked showings out of 86 distinct eligible cohort leads; actual metric must use the PRD's canonical definition. Scheduled showing count is not necessarily unique converted leads. Zero denominator is unavailable. Organizer net/gross/refunds reconcile with actual test payment records; check-ins are distinct valid scanned tickets, not ticket sales.

### Role-scoped dashboard controls

- Every business page has loading/empty/error/denied, scoped pagination/date filters and actual updated-at time; queries invalidate after committed actions.
- Switching an allowed business context clears scoped caches; revoked membership denies new reads, actions, reports and routines.
- A Super Admin may create/import/edit/activate/publish/unpublish/restore real development records and manage audited roles. No ownership paperwork or commercial eligibility gate. Platform admin does not automatically access personal chat, memory, private files or credentials.
- Every dashboard remains functional when AI fails. Use native templates and typed clients, not five separate analytics systems.

Owners: SAN-1726/1728/1770/1773 and [SAN-1772](https://linear.app/amo100/issue/SAN-1772); shared template SAN-1723, metric contract SAN-1762.

## 11. Native Artifacts, reports and advanced automation

### Report journey

Customer or business user requests a report → Ask MDE reads authorized canonical records → native artifact is generated → user opens/edits, exports, restores an older version or shares privately. Reports are snapshots unless explicitly refreshed; presentation edits never change business records.

| Artifact | Real-world use | Source |
| --- | --- | --- |
| Document | Rental comparison, venue proposal | Actual record IDs and facts |
| Sheet | Monthly apartment expenses or ticket analysis | Known costs and explicit assumptions |
| Dashboard | Broker funnel or organizer sales | Canonical metric contract |
| Deck | Event sponsorship proposal | Actual event facts and scoped metrics |
| Diagram | Trip plan or viewing workflow | Actual saved stops / supported workflow |
| Sandboxed page | Interactive trip guide or budget scenario | Permitted data and labeled estimates |

Reuse native v1.2.5+ Artifacts, subject to reconciled v1.2.7 capability and storage/ACL proof under SAN-1774. Export formats must be verified by artifact kind; private by default, no public links until authorized. No custom editor, reporting database or privileged sandbox access.

### Advanced routine journey (Post-MVP)

Broker asks for a Monday 9 AM report (America/Bogota) → reviews metrics, schedule and delivery scope → opts in → native routine retrieves current authorized data at each run → one private report or notification → user pauses/deletes or revokes. No second scheduler, duplicate delivery or critical transaction fulfillment through a routine. SAN-1736 follows SAN-1735. External messaging requires supported connector, opt-in and verified per-user binding; no unsolicited marketing.

## 12. Reusable wizard and generative UI patterns

Wizards are guided forms over shared services, not a second workflow engine. Use a single-step review for simple actions; multi-step forms only when needed. Chat may prefill the same fields from grounded context, but the user can edit and review actual values. Wizard field names, exact schema, route and state persistence must be verified by the implementation owner.

| Wizard | Steps | Canonical outcome / owner |
| --- | --- | --- |
| Onboarding | Native sign-in → optional preferences → workspace | One mapped identity; SAN-1719 |
| Viewing | Record → date/time → contact → review → receipt | One lead/showing; SAN-1727/1762 |
| Listing | Basics → Location → Pricing/Terms → Photos → Review | One draft/listing; SAN-1769 |
| Event | Basics → venue/date → tiers → review | One event and tiers; SAN-1729 |
| Ticket | Tier/quantity → total → Stripe TEST → status | Paid order and tickets; SAN-1731 |
| Restaurant | Place → visit → contact/review → receipt | Persisted request; SAN-1732 |
| Venue | Package → event needs → contact/review → receipt | Assigned inquiry; SAN-1732 |
| Trip | Dates/interests → suggested stops → edit → save | Owned trip and stops; SAN-1745 |
| Report | Scope/period → preview → create → export/share | Private versioned artifact; SAN-1774 |
| Routine (advanced) | Goal → schedule → authorized delivery → opt in | Native schedule; SAN-1736 |

Back, Next, Save draft where supported, field errors, Cancel and Review. Persist only necessary data. Resume authorized drafts, never replay a committed write. Disable duplicate submit, reconcile uncertain status, use canonical receipt. Permission errors never fall back to a privileged actor.

### UI components and implementation choice

| UI need | Native reuse / fallback |
| --- | --- |
| Text, status, progress, messages | Native chat, Markdown and progress; use actual status |
| Result cards, photos, comparison | Supported cards/media/tables; deterministic native list when needed |
| Charts and cost breakdown | Supported chart/table and baseline Breakdown where appropriate; actual aggregates |
| Filters and wizard fields | Native inputs/select/date/form controls; typed validated values |
| Details, tabs, calendar, dialogs/sheets | Native deterministic UI; verify AI catalog separately |
| Maps and sources | Minimal shared grounded adapter; safe explicit source links and honest list fallback |
| Reports | Native Artifacts viewer/editor/library/export |

The [checked baseline renderer](../../app/src/lib/copilot/a2ui.ts) extends standardUI, overrides Code/Markdown/TextField, adds Breakdown and explicitly omits Map/Favicon/LinkCard/Citation. Do not globally re-enable omissions or promise unsupported components; validate exact target catalog, props and grants. Model-generated UI is not authorization. Use native React/Vite/TypeScript, existing router and query client, native semantic tokens, AG-UI/Mastra and typed service contracts.

## 13. Real-world acceptance checklist

These are scenario-level tests expanding the PRD, not new Linear issues or a claim of runtime completion. Use two independent real test users and authorized businesses, seeded development records, lawful media, Stripe TEST and the actual target deployment. Record exact commit, screenshots, sanitized service/DB receipts and observed results.

| Journey | Success proof | Failure / security proof |
| --- | --- | --- |
| Sign-in / Ask MDE | Same identity, one assistant, ten skills, history after restart | Other user's thread/memory/files denied; revoke |
| Rental search and compare | Exact known hard filters; correct card/map/detail ID; no invented facts | Unknown coordinates omitted; vector/provider fallback |
| Viewing | One persisted lead/showing and correct broker sees it | Double submit, timeout, outsider and partial failure |
| Listing wizard | Draft resumes; edit/publish same record and real photo references | Unauthorized broker denied; failed upload and stale edit recover |
| Event / ticket | Published event, actual tiers, signed webhook, exact tickets, wallet/check-in | Duplicate/out-of-order webhook, capacity, cancellation, repeated scan |
| Restaurant / venue | Correct partner and persisted request/status | Unsupported source offers contact, not fake booking; retry dedup |
| Dashboards | Actual scoped rows and metric reconciliation before AI | Model unavailable, role switch, other business denied |
| Explore / trips | Real saved items/stops, reorder and restore | Missing routes labeled, no fake booking or cross-user access |
| Native artifacts | Private report, edit/export/version restore, current authorized facts | Stale edit conflict, revoked sharing, no business write |
| Advanced routine | One opt-in authorized delivery, pause/delete | Revoked membership, retries, no duplicate report/send |
| Responsive UI | 1440/768/390px, both themes, keyboard, back/selection and composer | No overflow, stale actionable state, misleading success |

Start with the Rentals journey end to end; develop other independent slices in parallel where supported. Preserve legacy MDE and Fintech volumes. The target identity/business database direction in [prd.md](prd.md#2-current-baseline-and-decisions-requiring-reconciliation) is now aligned with merged PR #7 and current main AGENTS.md; the actual integration, provisioning and two-user proof remain pending. Sync main before integration. This UX document does not change identity authority, activate private data or authorize public launch.

## 14. Sources and ownership

- [MDE PRD](prd.md): scope, data boundaries, acceptance and open decisions.
- [OpenBot feature catalog](openbot-features.md): native capability inventory, release requirements, reuse decisions and dashboard/Artifact limitations.
- [Tenant skills](../../examples/mde/skills.yaml), [tenant README](../../examples/mde/README.md), [native renderer](../../app/src/lib/copilot/a2ui.ts): checked baseline behavior and limitations.
- [App guidelines](../app-guidelines.md), [design system](../design-system.md), [screen layout skill](../../.claude/skills/openbot-screen-layout/SKILL.md): native UX rules.
- [Existing Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9): existing task ownership and live status; links in each section.
- [Mastra technical plan PR #19](https://github.com/amoai-tech/Open-mde/pull/19): agent/service technical contracts; [PR #18](https://github.com/amoai-tech/Open-mde/pull/18): upstream upgrade reconciliation.

Keep examples and screens here; keep architecture decisions in the PRD/technical documents, task status in Linear and execution order in the roadmap. Do not create competing services, agents, wizards or tasks.
