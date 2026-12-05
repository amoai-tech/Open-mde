# MDE AI — Dependency-Ordered Development Roadmap

> Dependency graph: December 1, 2026, Medellín time (original 93-edge audit). Status table retains its December 1 refresh; PR queue and selected blockers refreshed after PR #20 merged on December 2, 2026 (Medellín time). Recheck live relations before execution. Source: [MDE Open Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9), direct issue relations and [Open-mde PRs](https://github.com/amoai-tech/Open-mde/pulls).
> Companion to [PRD](prd.md), [User Experience](user-experience.md), [OpenBot Features](openbot-features.md) and [Implementation Plan](plan.md). This is a dated execution guide, not a second backlog or a live dashboard. Refresh status and relations before assigning a task.

## 1. Executive decision

**Current execution checkpoint — December 4, 2026 (after PR #49 merge).** The [live Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9) contains 77 issues: 9 Done, 16 In Progress, 1 In Review, 21 Todo, 28 Backlog, 2 Canceled. All 77 direct issue relations were inspected: 90 direct blocking edges, all endpoints inside the view, no directed cycle. 35 of 66 unfinished issues have no unfinished direct predecessor (including coordination epics); 31 have at least one unfinished predecessor. 53 issues are unassigned, including 12 unfinished Urgent issues. These are tracker observations, not readiness or scheduling guarantees. SAN-1799 is a separate engineering-review task outside this view. The original 50-row register, diagram and topology in sections 3–7 remain historical reference, not current execution order.

| Current finding | Decision / owner |
| --- | --- |
| PR #49 merged documentation only; current read-only business DB: 45 apartments, zero leads/showings/receipts, five private functions including search_rentals but no viewing-commit RPC | SAN-1727 and SAN-1721 restored to In Progress; SAN-1762/1761 own actual operations and SAN-1766 acceptance. Do not reopen proven import SAN-1777. |
| Supabase and customer-discovery epic closure was premature | SAN-1757 and SAN-1798 restored to In Progress; preserve prior source/fixture evidence and use actual child acceptance, not a readiness percentage. |
| SAN-1727 now blocked only by SAN-1721; SAN-1725 and SAN-1726 are integration links; SAN-1726 no longer has SAN-1723 as a formal predecessor | Follow current [Rentals implementation plan](plan/rental/README.md) and exact Linear relations. Shared contract and account read-back are still required where applicable. |
| SAN-1763 final release depends on full marketplace SAN-1734 (13 direct predecessors) | Prepare local migrations, ACL tests and reviewed development packages now. Safe target-specific activation under the existing release workflow does not wait for full marketplace completion or public-launch certification; final release acceptance retains its formal edges. |
| Main pins Mastra Core 1.86.0 / CLI 1.40.2, SAN-1741 Done; actual rental adapter/runtime unproven | SAN-1720/1780/1742/1719 integrate trusted actor and native tools; do not repeat version selection or introduce a second runtime. |
| Open PR #47 owns known contract edge fixes; PR #51 owns QA target/identity validation | Integrate these existing owners; do not duplicate their changes. PR #3 belongs to canceled SAN-1718 and is explicitly reference-only; do not merge it. PR #53 is an explicit do-not-merge review canary. |
| 12 unfinished Urgent issues have no assignee | Assign database/identity, shared contract/UI and QA lanes through existing issues; no new task or artificial dependency. |

**Use now:** [Rental execution guide](plan/rental/README.md), [Supabase implementation plan](data/supabase-implementation-plan.md), [Mastra implementation plan](mastra-plan.md), and current Linear. Keep the previous historical graph and PR queue only for provenance.

Build a real Rentals walking skeleton first, then reuse the native platform and canonical services for Events, local discovery, dashboards and optional expansion. The technical critical path is the intersection of the supported OpenBot upgrade, isolated native database, clean business schema, secure actor mapping, native Mastra and shared discovery/UI. We cannot calculate a time-based critical path without estimates, team capacity or verified implementation durations; the ordering below is dependency-based.

**Start now in parallel:** reuse merged PR #18, SAN-1758 operational DB and SAN-1759 inventory evidence; complete trusted identity and Rentals schema/service packages, evaluate the native Mastra harness, prepare authenticated QA and native workspace templates. Product and engineering docs may merge independently after review. No commercial development gates; security, actual actor/record authorization, consent, atomicity, idempotency, truthful provenance and lawful media remain mandatory. External-only listings open the source; real internal viewing requires a canonical listing and actual authorized broker assignment.

### Verified tracker snapshot

50 issues in the refreshed view (including coordinating epics, reference task and canceled work); 93 direct blocking relations in the original dependency snapshot. All direct dependency references resolve inside that snapshot; the graph has no directed cycle. Relations were originally retrieved individually, not inferred from titles or related-to links. Refreshed all statuses and rechecked selected critical-path relations (SAN-1716/1758/1759/1760/1762/1734); the full 93-edge graph is dated, not a newly queried graph. No status or relation was modified.

| Tracker status | Count |
| --- | ---: |
| Backlog | 31 |
| Canceled | 2 |
| Done | 4 |
| In Progress | 9 |
| Todo | 4 |
| Total | 50 |

The 50-row graph and counts above are the December 1 snapshot; a December 2 observation had 52 issues. The later December 4 checkpoint at the top of this section supersedes both. Preserve historical implementation evidence without treating historical status or dependencies as current. See the live Linear view for scheduling.

## 2. Historical December 2 blockers and highest-value actions

| Priority | Evidence / blocker | Owner and smallest action |
| --- | --- | --- |
| 1 | PR #18 merged; main Dockerfile verified v1.2.7. Prior isolated upgrade/restore reported; Railway development service reports the exact merged #20 revision and /health returns status ok; hosted authenticated journeys remain unproven | SAN-1716: reuse merged upgrade, finish remaining fresh boot/reseed, actual isolation and runtime proof; do not repeat raw upstream reconciliation |
| 2 | SAN-1758 marked Done; native operational DB is a prerequisite for identity | Reuse recorded proof; verify persistence/recovery on accepted v1.2.7 target where required. Never use Fintech or business DB for native migrations |
| 3 | PR #16 merged; SAN-1759 Done. Historical PR body records remaining dependency-closure/caller/ACL/import work | Reuse inventory; reconcile outstanding evidence under owning migration packages SAN-1761/1763, account for all 260 historical versions incrementally; no duplicate inventory task |
| 4 | PR #13 merged, SAN-1760 In Progress. Native session API/disposable DB proof reported; same-origin trusted integration and second genuine QA account unproven. Read-only hosted check confirms the schema exists but profiles are empty; PR #27 owns private runtime profile integration | SAN-1760: establish supported authenticated actor binding and two real sessions; verify current role, stable UUID, repeat and denial. No generic privileged proxy or public draft provisioning |
| 5 | PRs #17 and #23 merged: declarative 12-table Rentals foundation and generated pair in active migrations; four historical drafts frozen. Read-only hosted check confirms all three expected migration versions, 12 public tables with RLS enabled, and zero profiles/apartments/leads/showings | SAN-1761/1763: reuse [declarations](../../supabase/schemas/), [workflow](../../supabase/README.md) and [activation runbook](../../supabase/activation.md). Do not replay applied versions; backup/restore and authorized actor/import/transaction evidence remain separate |
| 6 | SAN-1741/1740/1742 Todo; SAN-1720 marked Done, merged [Mastra plan](mastra-plan.md) is technical design only | Test native frozen harness (reported Core 1.82) and isolated compatible 1.86 candidate; actual trusted per-run actor/bridge and private storage decision |
| 7 | SAN-1762 In Progress; prior Rentals Done does not prove real target workflow | Start contract/fixture work now; connect real structured reads and one atomic lead/showing after schema/identity/runtime join; repeat SAN-1721 proof |
| 8 | SAN-1766 QA is Backlog with no hard prerequisite, SAN-1722 shell has historically Done tenant dependency | Prepare existing Bun/Playwright fixtures, shared shell and responsive UI now; use real actors for final proof, no mocked success claims |

Runtime observations are attributed to the corresponding PR descriptions unless stated otherwise. Earlier read-only SQL confirmed zero public tables. Post-merge December 2 read-only catalog now confirms 12 public tables, RLS enabled on all 12, three expected migration versions and zero profiles/apartments/leads/showings. Railway development exact #20 merge revision reports SUCCESS; home and /health return HTTP 200 and health status ok. Production Railway project is empty. No authenticated business journey was executed. Source pin, PR state and selected Linear dependencies were directly queried. [Official v1.2.7 policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/release-policy.json) permits v1.2.2 direct upgrade with 13 intervening native migrations and backup-restore recovery; rollbackCompatible=false. Do not downgrade a migrated DB.

## 3. Parallel workstreams and technical join points

Historical conceptual diagram from December 1–2; arrows are not the December 4 formal dependency graph. In particular, SAN-1720 precedes SAN-1742 in current Linear, and SAN-1725 is independent of SAN-1768. Execute the current Rental and Supabase guides linked in section 1.

```mermaid
flowchart TD
  A["1716: reconcile v1.2.7"] --> N["1764: isolated MDE runtime"]
  B["1758: native DB proof"] --> D["1760: trusted actor"]
  C["1759: inventory"] --> D
  C --> E["1761: business schema"]
  D --> E
  D --> F["1719: real login"]
  H["1741: harness candidate"] --> I["1740: storage decision"]
  B --> I
  I --> J["1742: native adapter"]
  H --> J
  F --> J
  J --> K["1720: native Mastra"]
  F --> K
  E --> L["1762: shared real services"]
  D --> L
  K --> L
  T["1717: historical tenant; reseed on target"] --> F
  T --> U["1722: shell"]
  U --> V["1723: templates"]
  V --> W["1768: maps"]
  W --> X["1725: discovery"]
  L --> X
  V --> Y["1726: accounts/actions"]
  E --> Y
  F --> Y
  L --> R["1721: first Rentals proof again"]
  V --> R
  W --> R
  R --> S["1727: customer Rentals"]
  X --> S
  Y --> S
  X --> Z["1769: listing editor"]
  Y --> Z
  Z --> CRM["1728: broker CRM"]
  X --> CRM
  Y --> CRM
  X --> EV["1729/1731/1770: events"]
  Y --> EV
  X --> LOC["1730/1732/1773: local"]
  Y --> LOC
  A --> ART["1774: optional Artifact storage"]
  E --> EMB["1765: embeddings"]
  N --> MON["1767: monitoring"]
  QA["1766: QA fixtures and evaluations"] --> PROOF["1734: hosted integrated proof"]
  S --> PROOF
  CRM --> PROOF
  EV --> PROOF
  LOC --> PROOF
  EMB --> PROOF
  MON --> PROOF
  N --> PROOF
  L --> HOME["1743: discovery home"]
  HOME --> PROOF
  PROOF --> CUT["1763: separately authorized cutover"]
```

Diagram is a readable subset of the verified graph with grouped domain chains; the full direct relations are in section 5. Native deployment must also honor tenant regression and actual isolated database prerequisites even when tracker links are related-only. Artifacts are optional and not on the first Rentals path. SAN-1765 is required for full hosted integration by the current relation to SAN-1734, not for initial structured search or SAN-1721.

| Lane | Start/preparation now | Join before claiming completion |
| --- | --- | --- |
| Platform | SAN-1716 / #18, SAN-1758; review #5; SAN-1746 tooling | Accepted image/source, migration and tenant restore; isolated SAN-1764 |
| Business data | SAN-1759 / #16; independent reference draft #17 | SAN-1760 actor, SAN-1761 Rentals schema; actual grants/RLS/RPC tests |
| Agents | SAN-1741 version experiment; #19 review; SAN-1740 storage prep | SAN-1742 trusted adapter and SAN-1720 real managed run |
| Frontend | SAN-1722 shell, SAN-1723 fixtures, SAN-1768 adapter research | Native templates and exact catalog; shared SAN-1725/1726 real queries/actions |
| QA | SAN-1766 fixtures, prompts and evaluation matrix; SAN-1767 monitoring design | Actual authenticated target, two unrelated users, runtime receipts and scoped logs |
| Reports | SAN-1774 provider/storage research; dashboard templates | Accepted upgrade; canonical metrics before report; separate origin and ACL proof |
| Domains | Events/local/trip schema and fixture preparation, design review | Shared service and template contracts; no parallel duplicate writers |

Use distinct worktree ownership for native upgrade, database, harness and frontend. Do not edit the same generated API files or SQL ledger in independent branches without coordination. Use accepted prerequisites, reconcile changes before integration, retain upstream examples and existing Fintech/legacy deployment. The plan's proposed Core 1.86 evaluation is not an instruction to upgrade all packages or introduce a second runtime.

## 4. Milestones and measurable completion criteria

Milestones define technical evidence, not commercial approval gates or dates. Scope categories follow the PRD: first Rentals is proposed MVP launch blocker; P1 core expansion scope remains owner decision; advanced capabilities can be deferred. All milestone completion is pending current target proof, even when a task has historical Done status.

| Milestone | Required existing tasks / join | Real-world success / exit evidence |
| --- | --- | --- |
| M0 — Native foundation | 1716, 1758, 1717; 1764 for hosted target | v1.2.7 exact source/image; isolated fresh boot and v1.2.2 upgrade to native schema head, backup restored, exactly one Ask MDE and ten skills; Fintech and legacy unchanged (PRD-01/02/14) |
| M1 — Secure actor and business data | 1759, 1760, 1761, 1719 | First module manifest and actual canonical fixture records; two native Google QA identities map to distinct stable profiles; authorized real reads/writes, current role, forged/expired/foreign denial and revoke; no second login (PRD-03) |
| M2 — Native agent and shared UI | 1741, 1740, 1742, 1720; 1722, 1723, 1768 | Frozen harness or proven candidate, real supported multi-tool stream with verified actor; native history/Stop/Retry; reusable shell/templates and grounded map/list fallback; 1440/768/390px, both themes and keyboard (PRD-12/19) |
| M3 — Rentals walking skeleton | 1762, 1721 (revalidate), 1725, 1726; then 1727, 1769, 1728 | Furnished 2BR Laureles under COP 3M query returns known matching IDs; same manual/AI results and card/map/detail; one viewing creates exactly one lead and showing, correct broker and renter status, duplicate/concurrent/outsider tests; editor publishes same canonical record with lawful media, admin CRUD actual (PRD-04/05/06/15/16) |
| M4 — Events and local operations | 1729/1731/1770, 1730/1732/1773; shared 1726 | Stripe TEST signed webhook creates one paid order and exact purchased tickets; replay/capacity/check-in/refund reconciliation; actual venue request routes to correct partner and status; external-only sources do not fake availability (PRD-07/08) |
| M5 — Discovery home, dashboards and supporting reports | 1743, 1771, 1772; role pages 1726/1728/1770/1773, metrics 1762; 1774 optional | Five live deterministic dashboards from authorized records before AI, scoped cache and exact counts; if Artifacts enabled, six kinds, real export/filter scope, versions and revocation. No second analytics DB (PRD-09/10/16/18/20) |
| M6 — Hosted development proof | 1764, 1765, 1766, 1767, 1734 (direct predecessors in section 5) | Real exact-head Railway health/readiness, signed-in browser/API/DB receipts for required journeys, latency/cost baseline, restart/recovery and cross-user denial; no production customer mutations (PRD-12/14/19/20) |
| M7 — Optional expansion | 1744, 1745, 1737, 1739, 1733, 1735/1736/1738 as selected | Owned saved places/trips and memory correction; investment assumptions only; opt-in channels/routines current scope and no duplicate delivery. Advanced experiments stay off until needed (PRD-11/13/17/21) |
| M8 — Separately authorized public cutover | 1763 after its recorded predecessors, plus explicit owner launch decision | Reconcile migration coverage, single-writer transition, backup and recovery of new writes/payment events, approved launch scope and business certification. Preserve legacy until authorized. Not required to build or test development features. |

M5 optional reports and M7 do not block SAN-1734 by inferred product preference. The actual SAN-1734 relations require the specific existing core journeys, monitoring, QA, embeddings, home and deployment; see section 5. Preserve optional scope and explicit owner decisions rather than silently broadening hosted or public launch acceptance. The PRD/plan map the full 21 criteria; do not treat every optional criterion as an MVP gate.

## 5. Complete Linear execution register

Historical 50-row register, not the current 77-issue view. The December 4 checkpoint and live Linear supersede this table.

The following 50 rows preserve issue titles and refreshed statuses with direct blocked-by relations from the original dependency snapshot. Groups are practical workstreams, not strict serial dependency waves. Direct dependencies govern integration/completion, independent preparation may start earlier. Related-to edges are deliberately excluded. None means no direct blocking relation returned, not zero technical prerequisites.

### A — Immediate foundation and support

| Linear task (exact title at review) | Status | Direct blocked by | Deliverable / decision |
| --- | --- | --- | --- |
| [SAN-1716](https://linear.app/amo100/issue/SAN-1716) · MDE Open 01 — Set Up and Run the New MDE AI Workspace Using OpenBot | In Progress | None | Upgrade, pin and restore v1.2.7 |
| [SAN-1758](https://linear.app/amo100/issue/SAN-1758) · New Supabase 01 — Run OpenBot on isolated native PostgreSQL | Done | None | Dedicated native PostgreSQL and recovery |
| [SAN-1759](https://linear.app/amo100/issue/SAN-1759) · New Supabase 02 — Inventory MDE dependencies and design a clean business schema | Done | None | 260-version coverage and dependency manifest |
| [SAN-1741](https://linear.app/amo100/issue/SAN-1741) · MDE OpenBot Mastra — Install a Clean Mastra 1.86 Runtime Using the Native Harness | Todo | None | Native baseline versus compatible 1.86 candidate |
| [SAN-1746](https://linear.app/amo100/issue/SAN-1746) · MDE OpenBot — Share one lean developer skill library across Claude Code and Codex | In Progress | None | Shared developer skills and CI |
| [SAN-1766](https://linear.app/amo100/issue/SAN-1766) · MDE Open — Build reusable authenticated QA and real AI agent evaluations | Backlog | None | Shared authenticated QA/evals |
| [SAN-1757](https://linear.app/amo100/issue/SAN-1757) · EPIC · New Supabase — Build OpenBot Native PostgreSQL and Migrate Essential MDE Features | In Progress | None | Coordination: clean incremental business migration |

### B — Identity, native runtime and parallel shared UI

| Linear task (exact title at review) | Status | Direct blocked by | Deliverable / decision |
| --- | --- | --- | --- |
| [SAN-1717](https://linear.app/amo100/issue/SAN-1717) · MDE Open 02 — Create the Branded MDE Workspace with One Ask MDE Assistant | Done | SAN-1716 | Historical tenant regression; one Ask MDE, ten skills |
| [SAN-1760](https://linear.app/amo100/issue/SAN-1760) · New Supabase 03 — Unify customer identity, roles and database security | In Progress | SAN-1758, SAN-1759 | Verified issuer+subject mapping and isolation |
| [SAN-1761](https://linear.app/amo100/issue/SAN-1761) · New Supabase 04 — Migrate essential MDE business modules, data and integrations | In Progress | SAN-1759, SAN-1760 | Reference, identity and Rentals business schema |
| [SAN-1719](https://linear.app/amo100/issue/SAN-1719) · MDE Open 04 — Let Customers and Businesses Use One MDE Login Securely | In Progress | SAN-1760, SAN-1717 | Native real login and business profile scope |
| [SAN-1740](https://linear.app/amo100/issue/SAN-1740) · MDE OpenBot Mastra — Connect New Storage Safely Without Losing Existing Chats | Todo | SAN-1758, SAN-1741 | Private checkpoint/storage decision |
| [SAN-1742](https://linear.app/amo100/issue/SAN-1742) · MDE OpenBot Mastra — Adapt Existing Concierge Tools and Interactive UI to the New Runtime | Todo | SAN-1740, SAN-1741, SAN-1719 | Trusted native adapter and typed UI |
| [SAN-1720](https://linear.app/amo100/issue/SAN-1720) · MDE Open 05 — Build the New Mastra Backend for Ask MDE in OpenBot | In Progress | SAN-1742, SAN-1719, SAN-1717 | Native managed Mastra integration |
| [SAN-1722](https://linear.app/amo100/issue/SAN-1722) · MDE Open 07 — Adapt One Shared OpenBot Workspace Shell, Composer and Responsive Details Panel | Backlog | SAN-1717 | Native shell and responsive details |
| [SAN-1723](https://linear.app/amo100/issue/SAN-1723) · MDE Open 08 — Establish Five Reusable Official CopilotKit Workspace Templates and Typed Actions | Backlog | SAN-1722 | Five reusable templates and typed actions |
| [SAN-1768](https://linear.app/amo100/issue/SAN-1768) · MDE Open — Reuse grounded maps, trusted media and navigation across discovery | Backlog | SAN-1723 | Grounded shared map/media adapter |
| [SAN-1764](https://linear.app/amo100/issue/SAN-1764) · MDE Open — Deploy the actual MDE tenant on Railway for isolated development | Todo | SAN-1716, SAN-1717 | Isolated actual MDE Railway deployment |
| [SAN-1767](https://linear.app/amo100/issue/SAN-1767) · MDE Open — Monitor agent runs, workflow failures, search health and provider costs | Backlog | SAN-1764 | Sanitized runtime monitoring |
| [SAN-1765](https://linear.app/amo100/issue/SAN-1765) · MDE Open — Rebuild fresh embeddings and keep hybrid search accurate | Backlog | SAN-1761 | Fresh embeddings and fallback |
| [SAN-1774](https://linear.app/amo100/issue/SAN-1774) · Enable Native OpenBot Artifacts, Reports and Sharing | Backlog | SAN-1716 | Optional native Artifacts, ACL and exports |

### C — First real Rentals slice and shared discovery

| Linear task (exact title at review) | Status | Direct blocked by | Deliverable / decision |
| --- | --- | --- | --- |
| [SAN-1762](https://linear.app/amo100/issue/SAN-1762) · New Supabase 05 — Connect Mastra and native OpenBot skills to real business workflows | In Progress | SAN-1720, SAN-1760, SAN-1761 | Shared real business services and metrics |
| [SAN-1721](https://linear.app/amo100/issue/SAN-1721) · MDE Open 06 — Prove the New OpenBot Application With a Complete Rentals Journey | Done | SAN-1768, SAN-1723, SAN-1762, SAN-1719, SAN-1720 | Historical first Rentals proof; revalidate |
| [SAN-1725](https://linear.app/amo100/issue/SAN-1725) · MDE Open 10 — Shared AI Marketplace Discovery | Backlog | SAN-1768, SAN-1762, SAN-1723 | Shared filters and selected IDs |
| [SAN-1726](https://linear.app/amo100/issue/SAN-1726) · MDE Open 11 — Unified Business Actions and Customer Accounts | Backlog | SAN-1761, SAN-1723, SAN-1719 | Account, shared actions and admin scope |
| [SAN-1743](https://linear.app/amo100/issue/SAN-1743) · MDE Open 25 — Build the Main Ask MDE Chat and Discovery Home | Backlog | SAN-1762, SAN-1722, SAN-1720, SAN-1719, SAN-1717 | Ask MDE home and continuity |
| [SAN-1727](https://linear.app/amo100/issue/SAN-1727) · MDE Open 12 — Rentals Discovery and Viewing System | Backlog | SAN-1721, SAN-1725, SAN-1726 | Full customer Rentals flow |
| [SAN-1769](https://linear.app/amo100/issue/SAN-1769) · MDE Open — Create, edit, upload photos and publish real rental listings | Backlog | SAN-1726, SAN-1725 | Real listing editor and media |
| [SAN-1728](https://linear.app/amo100/issue/SAN-1728) · MDE Open 13 — OpenBot Rental CRM | Backlog | SAN-1769, SAN-1726, SAN-1725 | Broker CRM and actual assigned requests |
| [SAN-1771](https://linear.app/amo100/issue/SAN-1771) · EPIC · MDE OpenBot Discovery Pages — Find, compare, explore and book | In Progress | None | Coordination: discovery pages and journeys |

### D — Events, local discovery and business dashboards

| Linear task (exact title at review) | Status | Direct blocked by | Deliverable / decision |
| --- | --- | --- | --- |
| [SAN-1729](https://linear.app/amo100/issue/SAN-1729) · MDE Open 14 — Event Discovery and Organizer Workspace | Backlog | SAN-1726, SAN-1725 | Event discovery and editor |
| [SAN-1731](https://linear.app/amo100/issue/SAN-1731) · MDE Open 15 — Stripe Payments and Ticketing | Backlog | SAN-1729 | Stripe TEST, wallet and fulfillment |
| [SAN-1770](https://linear.app/amo100/issue/SAN-1770) · MDE Open — Build the native Organizer Command Center and real ticket analytics | Backlog | SAN-1729, SAN-1731 | Organizer operations and reconciled analytics |
| [SAN-1730](https://linear.app/amo100/issue/SAN-1730) · MDE Open 16 — Restaurant, Café, Nightlife and Venue Discovery | Backlog | SAN-1725, SAN-1726 | Local place and venue discovery |
| [SAN-1732](https://linear.app/amo100/issue/SAN-1732) · MDE Open 17 — Restaurant and Private Venue Bookings | Backlog | SAN-1726, SAN-1730 | Canonical local requests and status |
| [SAN-1773](https://linear.app/amo100/issue/SAN-1773) · MDE OpenBot Dashboard — Restaurant and venue partner workspace | Backlog | SAN-1730, SAN-1732, SAN-1726 | Partner workspace and requests |
| [SAN-1772](https://linear.app/amo100/issue/SAN-1772) · EPIC · MDE OpenBot Dashboard Pages — Customer, broker, organizer, partner and admin | Backlog | None | Coordination: five operational dashboards |
| [SAN-1744](https://linear.app/amo100/issue/SAN-1744) · MDE Open 26 — Discover Attractions, Landmarks and Things to Do in Medellín | Backlog | SAN-1725, SAN-1719 | Explore grounded places |

### E — Hosted development verification and separate release

| Linear task (exact title at review) | Status | Direct blocked by | Deliverable / decision |
| --- | --- | --- | --- |
| [SAN-1734](https://linear.app/amo100/issue/SAN-1734) · MDE Open 23 — Complete MDE Marketplace Integration and Railway Verification | Backlog | SAN-1773, SAN-1770, SAN-1767, SAN-1766, SAN-1765, SAN-1743, SAN-1732, SAN-1764, SAN-1727, SAN-1729, SAN-1731, SAN-1730, SAN-1728 | Hosted integrated marketplace proof |
| [SAN-1763](https://linear.app/amo100/issue/SAN-1763) · New Supabase 06 — Release new Supabase safely and cut over Open-mde | Backlog | SAN-1734, SAN-1762, SAN-1761 | Authorized cutover and reconciliation |

### F — Optional expansion and advanced capabilities

| Linear task (exact title at review) | Status | Direct blocked by | Deliverable / decision |
| --- | --- | --- | --- |
| [SAN-1745](https://linear.app/amo100/issue/SAN-1745) · MDE Open 27 — Plan and Save Multi-Day Trips and Itineraries | Backlog | SAN-1725, SAN-1744 | Optional trip and ordered stops |
| [SAN-1739](https://linear.app/amo100/issue/SAN-1739) · MDE Open 24 — Property Investment, Buyer Enquiries and Developer CRM | Backlog | SAN-1726, SAN-1728, SAN-1725 | Investment comparisons and enquiries |
| [SAN-1733](https://linear.app/amo100/issue/SAN-1733) · MDE Open 18 — WhatsApp and Multichannel Concierge | Backlog | SAN-1727, SAN-1732, SAN-1731 | Optional authorized external messaging |
| [SAN-1735](https://linear.app/amo100/issue/SAN-1735) · MDE Open 19 — MDE Bots, Skills and Agent Collaboration | Backlog | SAN-1734 | Optional agent collaboration |
| [SAN-1736](https://linear.app/amo100/issue/SAN-1736) · MDE Open 20 — Business Routines, Goals and Check-Ins | Backlog | SAN-1735 | Opt-in native routines |
| [SAN-1737](https://linear.app/amo100/issue/SAN-1737) · MDE Open 21 — OpenBot Connections and Personalized Memory | Backlog | SAN-1735 | Scoped personalization/connections |
| [SAN-1738](https://linear.app/amo100/issue/SAN-1738) · MDE Open 22 — LangGraph Research Assistant | Backlog | SAN-1735 | Optional LangGraph research experiment |

### Reference or canceled — not execution dependencies

| Linear task (exact title at review) | Status | Direct blocked by | Deliverable / decision |
| --- | --- | --- | --- |
| [SAN-1724](https://linear.app/amo100/issue/SAN-1724) · MDE Open 09 — Deploy the OpenBot Fintech Example on Railway | Backlog | SAN-1716 | Fintech reference only, not new MDE |
| [SAN-1718](https://linear.app/amo100/issue/SAN-1718) · MDE Open 03 — Connect Existing MDE Supabase Data Without Changing the Database | Canceled | None | Canceled: old existing-database approach |
| [SAN-1750](https://linear.app/amo100/issue/SAN-1750) · Open-mde Supabase 03 — Prove clean rebuild, RLS, RPCs, indexes and transactions | Canceled | None | Canceled: obsolete migration plan |

## 6. Dependency audit and topological order

Historical 93-edge graph analysis, retained for provenance. Do not schedule from these waves; use the December 4 90-edge audit and current direct Linear relations.

A topological sort of all 50 issues and 93 edges yields 13 waves without a cycle. Every direct predecessor appears in an earlier wave. These are graph layers, not calendar sprints, priorities, estimates or a promise to execute optional/canceled issues. Done issues remain in their graph position to reveal historical status inconsistencies. Epic rows coordinate work; do not schedule them as duplicate implementation tasks.

| Dependency layer | Tasks (SAN keys) |
| ---: | --- |
| 1 | SAN-1716, SAN-1718 (canceled), SAN-1741, SAN-1746, SAN-1750 (canceled), SAN-1757, SAN-1758, SAN-1759, SAN-1766, SAN-1771, SAN-1772 |
| 2 | SAN-1717 (historical Done), SAN-1724, SAN-1740, SAN-1760, SAN-1774 |
| 3 | SAN-1719, SAN-1722, SAN-1761, SAN-1764 |
| 4 | SAN-1723, SAN-1742, SAN-1765, SAN-1767 |
| 5 | SAN-1720, SAN-1726, SAN-1768 |
| 6 | SAN-1762 |
| 7 | SAN-1721 (historical Done), SAN-1725, SAN-1743 |
| 8 | SAN-1727, SAN-1729, SAN-1730, SAN-1744, SAN-1769 |
| 9 | SAN-1728, SAN-1731, SAN-1732, SAN-1745 |
| 10 | SAN-1733, SAN-1739, SAN-1770, SAN-1773 |
| 11 | SAN-1734 |
| 12 | SAN-1735, SAN-1763 |
| 13 | SAN-1736, SAN-1737, SAN-1738 |

### Status versus actual readiness

Using refreshed statuses and the original dependency snapshot, these 9 unfinished issues have no unfinished direct predecessor: SAN-1716, SAN-1741, SAN-1746, SAN-1766, SAN-1757, SAN-1760, SAN-1722, SAN-1771, SAN-1772. This mechanically includes coordinating epics and tasks relying on a historical Done item. It does not establish the runtime prerequisites or authorize a public launch. Prefer priority order in section 2 and actual join points in section 3.

| Finding | Correction / recommendation (no tracker edits made) |
| --- | --- |
| SAN-1717 Done while SAN-1716 In Progress | Keep historical branded-tenant proof; rerun seed/reseed on upgraded target. Do not reopen automatically. |
| SAN-1721 Done despite SAN-1768/1723/1762/1719/1720 unfinished | Preserve historic proof; repeat exact target walking skeleton before using it as prerequisite for full Rentals. SAN-1721 is independent proof of the shared service, not a dependency on completing SAN-1727 UI; avoid creating a cycle. |
| SAN-1725 has no hard edge from SAN-1765 | Correct for structured fallback; keep embedding generation independent. Current full hosted SAN-1734 does require SAN-1765. |
| SAN-1764 has no hard edge from SAN-1758 | Actual persistent native DB and backup are technical deployment requirements per plan. Verify in owning tasks; do not add relation without authorization. |
| SAN-1774 blocked only by SAN-1716 | Correct for independent storage setup. Business reports still need scoped metric/read contract, not another mandatory Rentals dependency. |
| SAN-1771/1772/1757 have no blocking relations | Coordination epics, not additional runtime services. Child ownership and existing acceptance are authoritative. |
| SAN-1724 Fintech reference | Preserve reference; not the actual MDE deployment. SAN-1764 owns new tenant. |
| SAN-1718 and SAN-1750 canceled | Superseded by fresh business architecture. Do not reopen or merge obsolete combined-database design to satisfy an old link. |
| SAN-1735 blocks 1736/1737/1738 after 1734 | Respect current advanced ordering. Native core history/saves are not a reason to require the advanced collaboration/memory epic for first Rentals. |
| PR #18 upgrade | Merged v1.2.7 source confirmed on main; historical v1.2.5 draft no longer actionable. Verify actual deployed image and remaining acceptance. |

## 7. GitHub PR execution queue

All 28 PRs accounted for in the December 2 post-merge inspection, before this documentation correction. Status is a dated observation, not approval; recheck current head, review threads, rules and CI before merging. Do not rely on earlier-head workflow results.

| PR | Actual state | Recommended action and dependency |
| --- | --- | --- |
| [#27](https://github.com/amoai-tech/Open-mde/pull/27) | Open, native profile runtime | Review private integration and prove two native sessions and revocation before enablement. |
| [#28](https://github.com/amoai-tech/Open-mde/pull/28) | Open, visual-by-default follow-up | Reuse native components and verify ordinary-language signed-in journeys; no invented results/actions. |
| [#26](https://github.com/amoai-tech/Open-mde/pull/26) | Open, Mastra developer skill | Reuse existing skill ownership; verify against pinned runtime. |
| [#15](https://github.com/amoai-tech/Open-mde/pull/15) | Open; recheck current head | Reconcile latest main; verify download-resilience change still necessary. Fix only valid CI issues; no removal of required coverage. |
| [#5](https://github.com/amoai-tech/Open-mde/pull/5) | Open; recheck current head | Review four engineering guides and links. Can merge as docs without claiming upgrade. |
| [#11](https://github.com/amoai-tech/Open-mde/pull/11) | Open; recheck current head | Reconcile with merged #7/#17/#24 and target canonical docs/mde/data/ before merge; integrate data index without overwriting existing entries. |
| [#8](https://github.com/amoai-tech/Open-mde/pull/8) | Open; recheck current head | Reconcile with merged developer skills and existing docs; keep unique useful guidance, not competing execution plans. |
| [#3](https://github.com/amoai-tech/Open-mde/pull/3) | Open historical legacy-target PR | Do not merge as current architecture. Preserve useful reference/contracts and recommend closing as superseded after owner review; no closure performed. |
| [#14](https://github.com/amoai-tech/Open-mde/pull/14) | Closed, not merged | Consolidated identity work belongs to #13; retain history. |

### Merged foundation — reuse, do not rebuild

| PR | Delivered source change | Remaining proof |
| --- | --- | --- |
| [#1](https://github.com/amoai-tech/Open-mde/pull/1) | MDE tenant package | Accepted upgrade reseed and real journey |
| [#2](https://github.com/amoai-tech/Open-mde/pull/2) | Scoped CI and full certification availability | Verify applicable required checks at exact head |
| [#4](https://github.com/amoai-tech/Open-mde/pull/4) | Developer setup guide/tests | Reuse existing commands |
| [#6](https://github.com/amoai-tech/Open-mde/pull/6) | Shared coding-agent skills | Use current skill and tests |
| [#7](https://github.com/amoai-tech/Open-mde/pull/7) | Native identity/fresh business DB policy correction | Synchronize older branches; actual trusted runtime pending |
| [#9](https://github.com/amoai-tech/Open-mde/pull/9) | Ponytail/Graphify developer tooling | Optional aids, not business runtime |
| [#10](https://github.com/amoai-tech/Open-mde/pull/10) | Linear task plan template | Reuse exact task owners and evidence |
| [#12](https://github.com/amoai-tech/Open-mde/pull/12) | Supabase security baseline | Real schema/RLS/grants/RPC and two-actor integration |
| [#13](https://github.com/amoai-tech/Open-mde/pull/13) | Identity mapping/provisioning draft and tests | Supported native same-origin trusted entry, two genuine QA accounts, actual scoped profiles and hosted denial; SAN-1760 remains In Progress |
| [#16](https://github.com/amoai-tech/Open-mde/pull/16) | Rentals inventory and dependency snapshots; SAN-1759 Done | Reconcile remaining package-specific dependencies, import and schema under existing migration owners |
| [#18](https://github.com/amoai-tech/Open-mde/pull/18) | Integrated native v1.2.7 upgrade, verified main pin | Development exact #20 revision and HTTP health verified; fresh boot/reseed, two-user authentication and live journey remain separate |
| [#21](https://github.com/amoai-tech/Open-mde/pull/21) | Manual upstream-upgrade workflow registration; no automatic upgrade | Verify registration/dispatch behavior; reuse existing workflow, no duplicate upgrade PR |
| [#17](https://github.com/amoai-tech/Open-mde/pull/17) | Declarative 12-table Rentals schema | Reuse desired state and the active ledger after #23; never activate the frozen four drafts |
| [#19](https://github.com/amoai-tech/Open-mde/pull/19) | Native [Mastra plan](mastra-plan.md) | SAN-1720/1742 reuse contract; actual agent wiring and authorized journey proof separate |
| [#22](https://github.com/amoai-tech/Open-mde/pull/22) | Updated [Supabase skill](../../.claude/skills/supabase/SKILL.md) | SAN-1746 reuse declarative migration, RLS and testing guidance |
| [#24](https://github.com/amoai-tech/Open-mde/pull/24) | [Central documentation index](README.md), relocated guides and safe generator | Merged links and inventory checks passed; reuse the canonical paths |
| [#20](https://github.com/amoai-tech/Open-mde/pull/20) | Product requirements, experience, native feature catalog, engineering plan and roadmap | Merged documentation; actual journeys remain with domain owners |
| [#23](https://github.com/amoai-tech/Open-mde/pull/23) | Promoted two generated migrations into active ledger | Hosted three-version ledger and 12 RLS-enabled public tables verified; actual trusted runtime and data/transaction proof pending; follow activation runbook for future changes |
| [#25](https://github.com/amoai-tech/Open-mde/pull/25) | Native visual-response instructions and fixture tests | SAN-1776 / #28 live renderer and authorized action proof pending |

Do not require documentation PRs to merge before independent implementation can begin. Coordinate shared changes to native code, generated contracts and database packages, verify each PR's scope and review status. PR mergeable=true only indicates no reported merge conflict, not approved or safe to merge.

## 8. Definition of done and delivery reporting

Use [plan.md](plan.md#11-test-strategy-and-acceptance-traceability) for acceptance mapping, [user-experience.md](user-experience.md#13-real-world-acceptance-checklist) for scenarios and [PR #5](https://github.com/amoai-tech/Open-mde/pull/5) for engineering procedures. Reuse SAN-1766 and SAN-1767 throughout; do not wait until the end to add tests and monitoring.

For each implementation task record:

- Exact verified Linear title, dependencies, owner, PR head, changed files and reuse decision. Read current main AGENTS.md and appropriate skill; inspect existing worktree and dirty state, preserve concurrent changes.
- Focused tests, applicable format/lint/types, DB/RLS/RPC, Docker build, runtime smoke, Playwright desktop/tablet/mobile and CI. State pass/fail/skip with reason. Documentation-only work does not imply runtime test execution.
- Real authorized journey evidence: actual record IDs in sanitized receipts, expected vs observed behavior, browser screenshots, DB readback, negative actor case, retry/restart/restore where applicable. Never expose credentials or private customer data.
- For high-risk actor, payment, migration or storage changes, independent review and recovery proof. No generic privileged fallback, no fake success from optimistic UI or an agent completion signal.
- After merge verify accepted main and, only for authorized deployments, exact Railway image/commit, logs/health and real business proof. Keep legacy Vercel and Fintech untouched. Delete worktree only when clean, merged and preserved.

**Definition of a completed milestone:** all required scope outcomes observed on the applicable target with named acceptance tests, required exact-head CI/review and documented failure/recovery behavior. Done in Linear, docs merged, synthetic test and healthy URL are different evidence levels. Update existing issue and PR with remaining gaps, not duplicate issues or competing plans.

## 9. References and maintenance

| Source | Use |
| --- | --- |
| [Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9) | Current exact issues/status/dependencies; regenerate snapshot when sequencing changes |
| [SAN-1757](https://linear.app/amo100/issue/SAN-1757) | Incremental native/business database roadmap and 260-version coverage |
| [Open-mde PRs](https://github.com/amoai-tech/Open-mde/pulls) | Current head, review and merge/CI evidence |
| [PRD](prd.md) | Scope, priorities and acceptance criteria |
| [User experience](user-experience.md) | Actual journeys and wizard/dashboard behavior |
| [OpenBot features](openbot-features.md) | Supported capability and release requirements |
| [Engineering plan](plan.md) | How to implement, source paths and tests |
| [PR #5](https://github.com/amoai-tech/Open-mde/pull/5) and [Mastra plan](mastra-plan.md) | Engineering procedures and native Mastra contract |
| [Main AGENTS.md](https://github.com/amoai-tech/Open-mde/blob/main/AGENTS.md), [task skill](../../.claude/skills/tasks/SKILL.md), [Linear skill](../../.claude/skills/linear-task/SKILL.md) | Native-first development, worktrees and evidence |
| [OpenBot v1.2.7 release](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.7), [release policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/release-policy.json) | Pinned upgrade and recovery |

This snapshot deliberately makes no estimated delivery dates or numerical readiness claims. The original dependency snapshot was checked via Linear issue relations; statuses, selected critical-path edges, PR states and native main source pin were refreshed. December 2 recheck: fresh business DB read-only catalog and development HTTP health verified; no authenticated application journey tested. No issues, relations, PR merges, database settings or deployments were changed. Keep the roadmap concise and update the existing execution owners when evidence changes; use Linear for live status rather than manually maintaining another backlog.
