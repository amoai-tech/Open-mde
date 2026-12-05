# MDE AI — Dependency-Ordered Development Roadmap

> Dependency and status audit: December 4, 2026 (Medellín), against the live MDE Open Linear view and merged main at `f6f2fa8e`. Direct `blockedBy` relations were retrieved individually for all 77 issues. Status snapshot is after the four evidence-based status corrections. Linear remains authoritative; recheck current relations and actual runtime proof before assigning or completing work.
> Companion to [PRD](prd.md), [User Experience](user-experience.md), [OpenBot Features](openbot-features.md) and [Implementation Plan](plan.md). This is a dated execution guide, not a second backlog or a live dashboard. Refresh status and relations before assigning a task.

## 1. Executive decision

Build a real Rentals walking skeleton first, then reuse the native platform and canonical services for Events, local discovery, dashboards and optional expansion. The technical critical path is the intersection of the supported OpenBot upgrade, isolated native database, clean business schema, secure actor mapping, native Mastra and shared discovery/UI. We cannot calculate a time-based critical path without estimates, team capacity or verified implementation durations; the ordering below is dependency-based.

**Start now in parallel:** reuse merged PR #18, SAN-1758 operational DB and SAN-1759 inventory evidence; complete trusted identity and Rentals schema/service packages, evaluate the native Mastra harness, prepare authenticated QA and native workspace templates. Product and engineering docs may merge independently after review. No commercial development gates; security, actual actor/record authorization, consent, atomicity, idempotency, truthful provenance and lawful media remain mandatory. External-only listings open the source; real internal viewing requires a canonical listing and actual authorized broker assignment.

### Verified tracker snapshot

77 issues in the live view; 90 direct blocking relationships; zero directed cycles or references outside this snapshot. 53 issues had no assigned owner at the original audit (including reference/canceled/coordination rows). A later December 4 Linear recheck found 49 unassigned, including nine unfinished Urgent issues; verify current ownership before assigning work. Counts are bookkeeping, not a readiness percentage. [SAN-1799 — Alibaba Open Code Review](https://linear.app/amo100/issue/SAN-1799) was separately queried on December 4: In Review, no direct blocking relations, and **outside the saved MDE Open view**. It is an engineering review reference, excluded from the 77-task counts, 90-edge graph and ten layers; it does not gate Rentals.

| Tracker status | Count |
| --- | ---: |
| Backlog | 28 |
| Canceled | 2 |
| Done | 9 |
| In Progress | 16 |
| In Review | 1 |
| Todo | 21 |
| Total | 77 |

**Correction:** PR #49 merged documentation, not the Rentals or database workflows. SAN-1727 and SAN-1721 are In Progress; SAN-1757 and SAN-1798 are In Progress as delivery epics. Historical completion evidence remains in each issue. SAN-1741 (Mastra package compatibility), SAN-1758 (isolated storage foundation), SAN-1759 (inventory), SAN-1760 (identity implementation), SAN-1777 (inventory import), and other implementation-only Done records must not be interpreted as current end-to-end certification. SAN-1717's older Done evidence remains valid for its branded-tenant scope; verify it on the accepted SAN-1716 target.

## 2. Current blockers and highest-value actions

| Priority | Evidence / failure point | Existing owner and smallest action |
| --- | --- | --- |
| P0 | Current main locks Mastra Core 1.87.0 / CLI 1.41.0 (SAN-1803); SAN-1741 Done. A source pin or healthy service cannot prove actual authenticated agent transport. | SAN-1720 + SAN-1780 + SAN-1719: verify native runtime, trusted actor binding, one session/profile and cross-user denial. SAN-1742 follows runtime/identity proof; independent fixture work may begin now. |
| P0 | Fresh business database recheck: 45 apartments; zero leads, showings and receipts; no private viewing RPC. | SAN-1761 + SAN-1762: extend canonical schema/operations, prove authorized search/detail, atomic viewing, idempotency and rollback locally; integrate real hosted authority. |
| P0 | Six hosted migration receipts versus seven source files; historical version mismatches require exact SQL reconciliation, not a blind push. | SAN-1763 coordinates reviewed module-level reconciliation/activation with SAN-1761. Local/disposable preparation and rehearsal may proceed now. Isolated hosted development activation requires its own reviewed migration/activation PR, explicit target authorization and independent verification under the [existing activation runbook](../../supabase/activation.md); a merge alone is not authorization to push. Final SAN-1763 acceptance retains all three formal predecessors. No hosted DDL from MCP. |
| P0 | PR #45 shared discovery contract merged; the main mapper still copies unbounded photo paths. PR #47 contains focused bounded-array/timestamp normalization corrections. | SAN-1725: finish existing PR #47 and verify actual result parsing, stable versions and ordering; do not create another DTO or parallel patch. SAN-1768 owns authorized media resolution. |
| P0 | SAN-1721/1727 actual signed-in search-to-viewing, one receipt, assigned broker and customer read-back not yet demonstrated. | SAN-1766 owns shared authenticated QA; SAN-1721 owns first independent vertical proof; SAN-1727 integrates the full rental feature. Keep their acceptance and fixture work distinct. |
| P1 | UI cards/map/details, scoped accounts and recovery still need actual supported component and real data proof. | SAN-1792/1778/1785/1726/1796/1797: native fixtures in parallel, integrate returned identities/records without duplicating the shell or renderer. |
| P1 | Open PR #3 is the superseded combined/legacy business-data direction; its Linear owner SAN-1718 is canceled. | Do not merge it as current architecture. Preserve historical commits; close separately after checking useful work was retained. |

Read-only live database metadata was checked; no hosted write, migration, signed-in browser acceptance, deployment or backup was run in this audit. Earlier Railway/CI/source evidence is dated and must be revalidated on the actual implementation target. The owner workstation was unavailable; documentation corrections are through a reviewable GitHub branch. Do not make the review of this documentation a development gate.

## 3. Parallel workstreams and technical join points

```mermaid
flowchart TD
  N1716["SAN-1716: Native version and isolation"]
  N1717["SAN-1717: MDE tenant"]
  N1719["SAN-1719: One native login"]
  N1720["SAN-1720: Managed runtime"]
  N1721["SAN-1721: First Rentals proof"]
  N1722["SAN-1722: Native shell"]
  N1723["SAN-1723: Templates"]
  N1725["SAN-1725: Shared contract"]
  N1726["SAN-1726: Accounts and actions"]
  N1727["SAN-1727: Full Rentals"]
  N1734["SAN-1734: Marketplace proof"]
  N1741["SAN-1741: Pinned Mastra"]
  N1742["SAN-1742: Specialist and native UI"]
  N1758["SAN-1758: Native storage"]
  N1759["SAN-1759: Legacy inventory"]
  N1760["SAN-1760: Identity mapping"]
  N1761["SAN-1761: Business schema"]
  N1762["SAN-1762: Rental tools and atomic viewing"]
  N1763["SAN-1763: Final release and reconciliation"]
  N1764["SAN-1764: Isolated deployment"]
  N1766["SAN-1766: QA"]
  N1768["SAN-1768: Trusted media"]
  N1780["SAN-1780: Trusted actor"]
  N1716 --> N1717
  N1760 --> N1719
  N1717 --> N1719
  N1741 --> N1720
  N1717 --> N1720
  N1768 --> N1721
  N1723 --> N1721
  N1762 --> N1721
  N1719 --> N1721
  N1720 --> N1721
  N1717 --> N1722
  N1722 --> N1723
  N1761 --> N1726
  N1719 --> N1726
  N1721 --> N1727
  N1766 --> N1734
  N1764 --> N1734
  N1727 --> N1734
  N1780 --> N1742
  N1720 --> N1742
  N1719 --> N1742
  N1758 --> N1760
  N1759 --> N1760
  N1759 --> N1761
  N1760 --> N1761
  N1742 --> N1762
  N1720 --> N1762
  N1760 --> N1762
  N1761 --> N1762
  N1734 --> N1763
  N1762 --> N1763
  N1761 --> N1763
  N1716 --> N1764
  N1717 --> N1764
```

Diagram shows only direct current blocking edges between the displayed issues, not every edge in the full register (§5). Independent preparation of contracts, fixtures, maps, monitoring, optional workflow storage and domain modules can start earlier. SAN-1720 precedes SAN-1742; SAN-1780 and SAN-1719 also join SAN-1742. SAN-1725/1726 are integration dependencies for complete customer behavior, not formal start blockers of SAN-1727. SAN-1765 remains a formal prerequisite of the full SAN-1734 milestone, not the first Rentals slice; use measured structured-first retrieval and the existing deferral criteria rather than require embeddings for development.

| Lane | Start/preparation now | Join before claiming completion |
| --- | --- | --- |
| Platform | SAN-1716 / #18, SAN-1758; review #5; SAN-1746 tooling | Accepted image/source, migration and tenant restore; isolated SAN-1764 |
| Business data | SAN-1759 / #16; independent reference draft #17 | SAN-1760 actor, SAN-1761 Rentals schema; actual grants/RLS/RPC tests |
| Agents | Reuse SAN-1741 pinned package result; SAN-1720 runtime, SAN-1780 trusted actor, optional SAN-1740 recovery work | SAN-1742 specialist integration after SAN-1720/1780/1719, then SAN-1762 real domain tools |
| Frontend | SAN-1722 shell, SAN-1723 fixtures, SAN-1768 adapter research | Native templates and exact catalog; shared SAN-1725/1726 real queries/actions |
| QA | SAN-1766 fixtures, prompts and evaluation matrix; SAN-1767 monitoring design | Actual authenticated target, two unrelated users, runtime receipts and scoped logs |
| Reports | SAN-1774 provider/storage research; dashboard templates | Accepted upgrade; canonical metrics before report; separate origin and ACL proof |
| Domains | Events/local/trip schema and fixture preparation, design review | Shared service and template contracts; no parallel duplicate writers |

Use distinct worktree ownership for native upgrade, database, harness and frontend. Do not edit the same generated API files or SQL ledger in independent branches without coordination. Use accepted prerequisites, reconcile changes before integration, retain upstream examples and existing Fintech/legacy deployment. Core 1.87.0 / CLI 1.41.0 are now pinned in main (SAN-1803). Verify the actual deployed family and native bridge, not another upgrade or runtime.

## 4. Milestones and measurable completion criteria

Milestones define technical evidence, not commercial approval gates or dates. Scope categories follow the PRD: first Rentals is proposed MVP launch blocker; P1 core expansion scope remains owner decision; advanced capabilities can be deferred. All milestone completion is pending current target proof, even when a task has historical Done status.

| Milestone | Required existing tasks / join | Real-world success / exit evidence |
| --- | --- | --- |
| M0 — Native foundation | 1716, 1758, 1717; 1764 for hosted target | v1.2.7 exact source/image; isolated fresh boot and v1.2.2 upgrade to native schema head, backup restored, exactly one Ask MDE and ten skills; Fintech and legacy unchanged (PRD-01/02/14) |
| M1 — Secure actor and business data | 1759, 1760, 1761, 1719 | First module manifest and actual canonical fixture records; two native Google QA identities map to distinct stable profiles; authorized real reads/writes, current role, forged/expired/foreign denial and revoke; no second login (PRD-03) |
| M2 — Native agent and shared UI | Reuse SAN-1741 (Done); SAN-1720, SAN-1780/1719 → SAN-1742; SAN-1722 → SAN-1723; SAN-1768 in parallel; SAN-1740 optional | Pinned Core 1.87.0 / CLI 1.41.0 (SAN-1803), actual supported multi-tool stream with verified actor; native history/Stop/Retry; reusable shell/templates and grounded map/list fallback; 1440/768/390px, both themes and keyboard (PRD-12/19). Private workflow checkpoints only if needed; not a prerequisite. |
| M3 — Rentals walking skeleton | 1762, 1721 (revalidate), 1725, 1726; then 1727, 1769, 1728 | Furnished 2BR Laureles under COP 3M query returns known matching IDs; same manual/AI results and card/map/detail; one viewing creates exactly one lead and showing, correct broker and renter status, duplicate/concurrent/outsider tests; editor publishes same canonical record with lawful media, admin CRUD actual (PRD-04/05/06/15/16) |
| M4 — Events and local operations | 1729/1731/1770, 1730/1732/1773; shared 1726 | Stripe TEST signed webhook creates one paid order and exact purchased tickets; replay/capacity/check-in/refund reconciliation; actual venue request routes to correct partner and status; external-only sources do not fake availability (PRD-07/08) |
| M5 — Discovery home, dashboards and supporting reports | 1743, 1771, 1772; role pages 1726/1728/1770/1773, metrics 1762; 1774 optional | Five live deterministic dashboards from authorized records before AI, scoped cache and exact counts; if Artifacts enabled, six kinds, real export/filter scope, versions and revocation. No second analytics DB (PRD-09/10/16/18/20) |
| M6 — Hosted development proof | 1764, 1765, 1766, 1767, 1734 (direct predecessors in section 5) | Real exact-head Railway health/readiness, signed-in browser/API/DB receipts for required journeys, latency/cost baseline, restart/recovery and cross-user denial; no production customer mutations (PRD-12/14/19/20) |
| M7 — Optional expansion | 1744, 1745, 1737, 1739, 1733, 1735/1736/1738 as selected | Owned saved places/trips and memory correction; investment assumptions only; opt-in channels/routines current scope and no duplicate delivery. Advanced experiments stay off until needed (PRD-11/13/17/21) |
| M8 — Separately authorized public cutover | 1763 after its recorded predecessors, plus explicit owner launch decision | Reconcile migration coverage, single-writer transition, backup and recovery of new writes/payment events, approved launch scope and business certification. Preserve legacy until authorized. Not required to build or test development features. |

M5 optional reports and M7 do not block SAN-1734 by inferred product preference. The actual SAN-1734 relations require the specific existing core journeys, monitoring, QA, embeddings, home and deployment; see section 5. Preserve optional scope and explicit owner decisions rather than silently broadening hosted or public launch acceptance. The PRD/plan map the full 21 criteria; do not treat every optional criterion as an MVP gate.

## 5. Complete Linear execution register

December 4 snapshot of all 77 issues in the saved MDE Open view, after the four status corrections. The separately queried SAN-1799 tooling issue is outside this view (see §1). Exact titles and status from Linear. Only direct `blockedBy` relationships are shown. None means no direct blocker returned, not permission to skip technical prerequisites. Coordination epics are not extra implementation tasks; canceled/reference rows retain history.

| Linear task (exact title at review) | Status | Direct blocked by | Deliverable / decision |
| --- | --- | --- | --- |
| [SAN-1716](https://linear.app/amo100/issue/SAN-1716) · MDE Open 01 — Set Up and Run the New MDE AI Workspace Using OpenBot | In Progress | None | Upgrade, pin and restore v1.2.7 |
| [SAN-1717](https://linear.app/amo100/issue/SAN-1717) · MDE Open 02 — Create the Branded MDE Workspace with One Ask MDE Assistant | Done | SAN-1716 | Historical tenant regression; one Ask MDE, ten skills |
| [SAN-1718](https://linear.app/amo100/issue/SAN-1718) · MDE Open 03 — Connect Existing MDE Supabase Data Without Changing the Database | Canceled | None | Canceled: old existing-database approach |
| [SAN-1719](https://linear.app/amo100/issue/SAN-1719) · MDE Open 04 — Let Customers and Businesses Use One MDE Login Securely | In Progress | SAN-1760, SAN-1717 | Native real login and business profile scope |
| [SAN-1720](https://linear.app/amo100/issue/SAN-1720) · Mastra 01 — Deploy the official Mastra 1.86.0 supervisor on Railway | In Progress | SAN-1741, SAN-1717 | Authenticated private native managed runtime |
| [SAN-1721](https://linear.app/amo100/issue/SAN-1721) · MDE Open 06 — Prove the New OpenBot Application With a Complete Rentals Journey | In Progress | SAN-1768, SAN-1723, SAN-1762, SAN-1719, SAN-1720 | Current-target independent Rentals proof |
| [SAN-1722](https://linear.app/amo100/issue/SAN-1722) · MDE Open 07 — Verify and adapt the existing native workspace, composer and responsive panel | Done | SAN-1717 | Native shell and responsive details |
| [SAN-1723](https://linear.app/amo100/issue/SAN-1723) · MDE Open 08 — Establish Five Reusable Official CopilotKit Workspace Templates and Typed Actions | Backlog | SAN-1722 | Five reusable templates and typed actions |
| [SAN-1724](https://linear.app/amo100/issue/SAN-1724) · MDE Open 09 — Deploy the OpenBot Fintech Example on Railway | Backlog | SAN-1716 | Fintech reference only, not new MDE |
| [SAN-1725](https://linear.app/amo100/issue/SAN-1725) · MDE Open 10 — Shared discovery contract: validated records, ordering and selection | In Progress | None | Shared discovery contract; existing #47 edge fixes |
| [SAN-1726](https://linear.app/amo100/issue/SAN-1726) · MDE Open 11 — Unified Business Actions and Customer Accounts | Backlog | SAN-1761, SAN-1719 | Account, shared actions and admin scope |
| [SAN-1727](https://linear.app/amo100/issue/SAN-1727) · MDE Open 12 — Rentals Discovery and Viewing System | In Progress | SAN-1721 | Full Rentals delivery; plan merged, runtime pending |
| [SAN-1728](https://linear.app/amo100/issue/SAN-1728) · MDE Open 13 — OpenBot Rental CRM | Backlog | SAN-1769, SAN-1726, SAN-1725 | Broker CRM and actual assigned requests |
| [SAN-1729](https://linear.app/amo100/issue/SAN-1729) · MDE Open 14 — Event Discovery and Organizer Workspace | Backlog | SAN-1726, SAN-1725 | Event discovery and editor |
| [SAN-1730](https://linear.app/amo100/issue/SAN-1730) · MDE Open 16 — Restaurant, Café, Nightlife and Venue Discovery | Backlog | SAN-1725, SAN-1726 | Local place and venue discovery |
| [SAN-1731](https://linear.app/amo100/issue/SAN-1731) · MDE Open 15 — Stripe Payments and Ticketing | Backlog | SAN-1729 | Stripe TEST, wallet and fulfillment |
| [SAN-1732](https://linear.app/amo100/issue/SAN-1732) · MDE Open 17 — Restaurant and Private Venue Bookings | Backlog | SAN-1726, SAN-1730 | Canonical local requests and status |
| [SAN-1733](https://linear.app/amo100/issue/SAN-1733) · MDE Open 18 — WhatsApp and Multichannel Concierge | Backlog | SAN-1727, SAN-1732, SAN-1731 | Optional authorized external messaging |
| [SAN-1734](https://linear.app/amo100/issue/SAN-1734) · MDE Open 23 — Complete MDE Marketplace Integration and Railway Verification | Backlog | SAN-1773, SAN-1770, SAN-1767, SAN-1766, SAN-1765, SAN-1743, SAN-1732, SAN-1764, SAN-1727, SAN-1729, SAN-1731, SAN-1730, SAN-1728 | Hosted integrated marketplace proof |
| [SAN-1735](https://linear.app/amo100/issue/SAN-1735) · MDE Open 19 — MDE Bots, Skills and Agent Collaboration | Backlog | SAN-1734 | Optional agent collaboration |
| [SAN-1736](https://linear.app/amo100/issue/SAN-1736) · MDE Open 20 — Business Routines, Goals and Check-Ins | Backlog | SAN-1735 | Opt-in native routines |
| [SAN-1737](https://linear.app/amo100/issue/SAN-1737) · MDE Open 21 — OpenBot Connections and Personalized Memory | Backlog | SAN-1735 | Scoped personalization/connections |
| [SAN-1738](https://linear.app/amo100/issue/SAN-1738) · MDE Open 22 — LangGraph Research Assistant | Backlog | SAN-1735 | Optional LangGraph research experiment |
| [SAN-1739](https://linear.app/amo100/issue/SAN-1739) · MDE Open 24 — Property Investment, Buyer Enquiries and Developer CRM | Backlog | SAN-1726, SAN-1728, SAN-1725 | Investment comparisons and enquiries |
| [SAN-1740](https://linear.app/amo100/issue/SAN-1740) · Mastra 03 — Keep chats and interrupted AI workflows recoverable | Todo | SAN-1758 | Private checkpoint/storage decision |
| [SAN-1741](https://linear.app/amo100/issue/SAN-1741) · Mastra 02 — Install and verify Mastra Core 1.86.0 | Done | None | Pinned Core 1.86.0 / CLI 1.40.2 compatibility |
| [SAN-1742](https://linear.app/amo100/issue/SAN-1742) · Mastra 04 — Connect one Ask MDE supervisor to specialist agents and native UI | Todo | SAN-1780, SAN-1720, SAN-1719 | Supervisor and Rentals specialist after runtime/actor |
| [SAN-1743](https://linear.app/amo100/issue/SAN-1743) · MDE Open 25 — Build the Main Ask MDE Chat and Discovery Home | In Progress | SAN-1762, SAN-1722, SAN-1720, SAN-1719, SAN-1717 | Ask MDE home and continuity |
| [SAN-1744](https://linear.app/amo100/issue/SAN-1744) · MDE Open 26 — Discover Attractions, Landmarks and Things to Do in Medellín | Backlog | SAN-1725, SAN-1719 | Explore grounded places |
| [SAN-1745](https://linear.app/amo100/issue/SAN-1745) · MDE Open 27 — Plan and Save Multi-Day Trips and Itineraries | Backlog | SAN-1725, SAN-1744 | Optional trip and ordered stops |
| [SAN-1746](https://linear.app/amo100/issue/SAN-1746) · MDE OpenBot — Share one lean developer skill library across Claude Code and Codex | In Review | None | Shared developer skills and CI |
| [SAN-1750](https://linear.app/amo100/issue/SAN-1750) · Open-mde Supabase 03 — Prove clean rebuild, RLS, RPCs, indexes and transactions | Canceled | None | Canceled: obsolete migration plan |
| [SAN-1757](https://linear.app/amo100/issue/SAN-1757) · EPIC · New Supabase — Build OpenBot Native PostgreSQL and Migrate Essential MDE Features | In Progress | None | Incremental native/business database roadmap and 260-version coverage |
| [SAN-1758](https://linear.app/amo100/issue/SAN-1758) · New Supabase 01 — Run OpenBot on isolated native PostgreSQL | Done | None | Dedicated native PostgreSQL and recovery |
| [SAN-1759](https://linear.app/amo100/issue/SAN-1759) · New Supabase 02 — Inventory MDE dependencies and design a clean business schema | Done | None | 260-version coverage and dependency manifest |
| [SAN-1760](https://linear.app/amo100/issue/SAN-1760) · New Supabase 03 — One MDE login for customers, brokers and businesses | Done | SAN-1758, SAN-1759 | Native profile mapping; hosted actor proof separate |
| [SAN-1761](https://linear.app/amo100/issue/SAN-1761) · New Supabase 04 — Build the database for rentals, photos, customers and viewings | In Progress | SAN-1759, SAN-1760 | Reference, identity and Rentals business schema |
| [SAN-1762](https://linear.app/amo100/issue/SAN-1762) · Mastra 05 — Find real Supabase apartments and request viewings in Ask MDE | In Progress | SAN-1742, SAN-1720, SAN-1760, SAN-1761 | Canonical real rental search and atomic viewing |
| [SAN-1763](https://linear.app/amo100/issue/SAN-1763) · New Supabase 06 — Test and safely release the new MDE database without disrupting the existing app | In Progress | SAN-1734, SAN-1762, SAN-1761 | Reviewed incremental development activation and final release |
| [SAN-1764](https://linear.app/amo100/issue/SAN-1764) · MDE Open — Deploy the actual MDE tenant on Railway for isolated development | Todo | SAN-1716, SAN-1717 | Isolated actual MDE Railway deployment |
| [SAN-1765](https://linear.app/amo100/issue/SAN-1765) · Mastra 06 — Find relevant rentals, events and places with accurate AI search | Backlog | SAN-1761 | Fresh embeddings and fallback |
| [SAN-1766](https://linear.app/amo100/issue/SAN-1766) · Mastra 07 — Test real Ask MDE searches, viewings and customer privacy | In Progress | None | Shared authenticated real-world QA |
| [SAN-1767](https://linear.app/amo100/issue/SAN-1767) · Mastra 08 — Detect AI errors, failed bookings and rising usage costs | Backlog | None | Sanitized runtime monitoring |
| [SAN-1768](https://linear.app/amo100/issue/SAN-1768) · MDE Open — Show trusted search photos and safe links across discovery | Backlog | None | Trusted photo and source-link resolver |
| [SAN-1769](https://linear.app/amo100/issue/SAN-1769) · MDE Open — Create, edit, upload photos and publish real rental listings | Backlog | SAN-1726, SAN-1725 | Real listing editor and media |
| [SAN-1770](https://linear.app/amo100/issue/SAN-1770) · MDE Open — Build the native Organizer Command Center and real ticket analytics | Backlog | SAN-1729, SAN-1731 | Organizer operations and reconciled analytics |
| [SAN-1771](https://linear.app/amo100/issue/SAN-1771) · EPIC · MDE OpenBot Discovery Pages — Find, compare, explore and book | Backlog | None | Coordination: discovery pages and journeys |
| [SAN-1772](https://linear.app/amo100/issue/SAN-1772) · EPIC · MDE OpenBot Dashboard Pages — Customer, broker, organizer, partner and admin | Backlog | None | Coordination: five operational dashboards |
| [SAN-1773](https://linear.app/amo100/issue/SAN-1773) · MDE OpenBot Dashboard — Restaurant and venue partner workspace | Backlog | SAN-1730, SAN-1732, SAN-1726 | Partner workspace and requests |
| [SAN-1774](https://linear.app/amo100/issue/SAN-1774) · Enable Native OpenBot Artifacts, Reports and Sharing | Backlog | SAN-1716 | Optional native Artifacts, ACL and exports |
| [SAN-1775](https://linear.app/amo100/issue/SAN-1775) · MDE Open — Search 16 Medellín rental websites and show real apartment listings in Ask MDE | Todo | None | External rental research, no internal availability inference |
| [SAN-1776](https://linear.app/amo100/issue/SAN-1776) · MDE Open — Turn Ask MDE text replies into interactive CopilotKit cards, comparisons and itineraries | Done | None | Native interactive responses; live tool proof separate |
| [SAN-1777](https://linear.app/amo100/issue/SAN-1777) · MDE Open — Bring existing apartments, neighborhoods and real photos into the new MDE | Done | None | Imported inventory; enrichment separate |
| [SAN-1778](https://linear.app/amo100/issue/SAN-1778) · MDE Open — Show chat, map and property details side by side in one discovery workspace | Todo | None | Native selection and detail panel |
| [SAN-1779](https://linear.app/amo100/issue/SAN-1779) · MDE Open — Let customers securely ask AI for their apartment viewings | Todo | None | Own read-only viewing contract/handoff |
| [SAN-1780](https://linear.app/amo100/issue/SAN-1780) · MCP 01 — Verify Ask MDE knows which customer is signed in | In Progress | None | Prove trusted customer identity |
| [SAN-1781](https://linear.app/amo100/issue/SAN-1781) · MCP 02 — Retrieve only the customer's own apartment viewings from Supabase | Todo | None | Scoped customer viewing query |
| [SAN-1782](https://linear.app/amo100/issue/SAN-1782) · MCP 03 — Connect Ask MDE to real customer apartment viewing records | Todo | SAN-1760, SAN-1761, SAN-1781, SAN-1780 | Connect verified identity to viewing read |
| [SAN-1783](https://linear.app/amo100/issue/SAN-1783) · MCP 04 — Prove two customers cannot see each other's viewing records | Todo | SAN-1782 | Two-user denial and isolation |
| [SAN-1784](https://linear.app/amo100/issue/SAN-1784) · MCP 05 — Select the simplest verified approach and hand off to Rentals | Todo | SAN-1783 | Verify chosen integration and handoff |
| [SAN-1785](https://linear.app/amo100/issue/SAN-1785) · MDE Open — Show real interactive maps for apartments, restaurants, events and trips in Ask MDE | Todo | None | Real interactive map adapter |
| [SAN-1786](https://linear.app/amo100/issue/SAN-1786) · MDE Open Maps — Search the visible map area and answer questions about the selected place | Todo | None | Map-area and selected-place search |
| [SAN-1787](https://linear.app/amo100/issue/SAN-1787) · MDE Open Maps — Find nearby cafés, gyms, supermarkets and restaurants around a real property | Todo | None | Nearby discovery |
| [SAN-1788](https://linear.app/amo100/issue/SAN-1788) · MDE Open Maps — Show real travel times, directions and daily trip routes | Todo | None | Travel times and routes |
| [SAN-1789](https://linear.app/amo100/issue/SAN-1789) · MDE Open Maps — Show reliable Google Place Details, source attribution and control API costs | Todo | None | Place Details and cost control |
| [SAN-1790](https://linear.app/amo100/issue/SAN-1790) · MDE Open UI — Simplify customer navigation and keep business tools in the right workspace | Done | None | Navigation and role-scoped workspace |
| [SAN-1791](https://linear.app/amo100/issue/SAN-1791) · MDE Open UI — Add a customer discovery homepage with useful Ask MDE starter questions | In Progress | None | Locale and native discovery entry |
| [SAN-1792](https://linear.app/amo100/issue/SAN-1792) · MDE Open UI — Standardize native discovery cards for rentals, restaurants and events | Todo | None | Native discovery cards |
| [SAN-1793](https://linear.app/amo100/issue/SAN-1793) · MDE Open UI — Refine discovery results using interactive filters and sorting | Todo | None | Filters and ordering |
| [SAN-1794](https://linear.app/amo100/issue/SAN-1794) · MDE Open UI — Select multiple discovery results and compare them side by side | Todo | None | Exact-ID comparison |
| [SAN-1795](https://linear.app/amo100/issue/SAN-1795) · MDE Open UI — Save favorite apartments and places in personal collections | Todo | None | Scoped favorites |
| [SAN-1796](https://linear.app/amo100/issue/SAN-1796) · MDE Open UI — Show honest search progress and recover from failed AI requests | Todo | None | Progress and recovery |
| [SAN-1797](https://linear.app/amo100/issue/SAN-1797) · MDE Open UI — Make map, card and detail browsing easy on mobile | Todo | None | Mobile/accessibility |
| [SAN-1798](https://linear.app/amo100/issue/SAN-1798) · EPIC · MDE Open UI — Customer discovery (find, compare, book) | In Progress | None | Coordinate customer discovery and real acceptance |
| [SAN-1800](https://linear.app/amo100/issue/SAN-1800) · EPIC · MDE OpenBot Mastra — Progress Tracker | In Progress | None | Mastra execution progress |
| [SAN-1801](https://linear.app/amo100/issue/SAN-1801) · EPIC · MDE Open UI — Business workspaces (broker, organizer, partner, admin) | Backlog | None | Coordinate business workspaces |
| [SAN-1802](https://linear.app/amo100/issue/SAN-1802) · EPIC · MDE Open UI — Mobile, recovery and accessibility | Backlog | None | Coordinate mobile, recovery and accessibility |

## 6. Dependency audit and topological order

All 77 in-view issues and 90 direct blocking relationships were checked. The out-of-view SAN-1799 review tooling reference is not a graph node. Every referenced predecessor exists in the view; zero cycles. The 10 layers below are graph order, not sprints, priorities or estimates. Independent fixture/preparation work may begin before completion dependencies. Do not schedule canceled tasks or duplicate epic work.

| Dependency layer | Tasks (SAN keys) |
| ---: | --- |
| 1 | SAN-1716, SAN-1718, SAN-1725, SAN-1741, SAN-1746, SAN-1750, SAN-1757, SAN-1758, SAN-1759, SAN-1766, SAN-1767, SAN-1768, SAN-1771, SAN-1772, SAN-1775, SAN-1776, SAN-1777, SAN-1778, SAN-1779, SAN-1780, SAN-1781, SAN-1785, SAN-1786, SAN-1787, SAN-1788, SAN-1789, SAN-1790, SAN-1791, SAN-1792, SAN-1793, SAN-1794, SAN-1795, SAN-1796, SAN-1797, SAN-1798, SAN-1800, SAN-1801, SAN-1802 |
| 2 | SAN-1717, SAN-1724, SAN-1740, SAN-1760, SAN-1774 |
| 3 | SAN-1719, SAN-1720, SAN-1722, SAN-1761, SAN-1764 |
| 4 | SAN-1723, SAN-1726, SAN-1742, SAN-1744, SAN-1765, SAN-1782 |
| 5 | SAN-1729, SAN-1730, SAN-1745, SAN-1762, SAN-1769, SAN-1783 |
| 6 | SAN-1721, SAN-1728, SAN-1731, SAN-1732, SAN-1743, SAN-1784 |
| 7 | SAN-1727, SAN-1739, SAN-1770, SAN-1773 |
| 8 | SAN-1733, SAN-1734 |
| 9 | SAN-1735, SAN-1763 |
| 10 | SAN-1736, SAN-1737, SAN-1738 |

### Status versus actual readiness

| Finding | Correction / recommendation |
| --- | --- |
| SAN-1727 and SAN-1721 were Done without current accepted vertical proof | Both returned to In Progress; preserve PR #49 planning evidence and historical tests. Close only after actual scoped search/viewing, receipt, broker/customer read-back and denial/retry tests. |
| SAN-1757 and SAN-1798 were Done although implementation children remain | Both returned to In Progress; reuse completed planning/foundation work. |
| SAN-1717 Done while SAN-1716 remains In Progress | Historical branded-tenant implementation evidence is preserved. Recheck exact image and reseed on accepted target. |
| SAN-1720 / SAN-1742 were reversed in the earlier roadmap diagram | Native runtime precedes specialist integration. SAN-1780 and SAN-1719 also join SAN-1742. |
| SAN-1726 and SAN-1727 had stale hard dependencies in documentation | Actual direct edges: SAN-1726 ← SAN-1761/1719; SAN-1727 ← SAN-1721. SAN-1721 itself retains SAN-1768/1723/1762/1719/1720 as direct predecessors, so those remain transitive prerequisites of SAN-1727. Template/contract/account integration still matters for feature acceptance. No Linear edge was changed. |
| SAN-1763 is formally downstream of full SAN-1734 | Final integrated release retains SAN-1734, SAN-1762 and SAN-1761 as direct predecessors. Prepare and rehearse locally now; any isolated hosted development activation requires its own reviewed migration/activation PR, target authorization and independent verification as specified in §2. Do not make all domains a prerequisite to local Rentals. |
| SAN-1765 blocks full SAN-1734, not initial Rentals | Keep structured SQL first, benchmark semantic ranking, defer when no measurable benefit; any change to final milestone scope belongs to its owner. |
| SAN-1718/SAN-1750 canceled; open PR #3 is historical | Do not revive obsolete combined-database implementation. Retain commits and inspect before closure. |
| No-assignee records | Assign active technical owners to immediate runtime, identity, transaction, media/UI and QA lanes; do not count coordinating/canceled issues as required staffing. |

Use live Linear before each integration. No dependency, assignment or priority was changed during this correction.

## 7. GitHub PR execution queue

**Historical December 2 snapshot below**, retained for evidence; not an actionable current PR list. December 4: #49 merged documentation; #27 merged profile-provisioning implementation; #47 remains the open discovery-contract edge-fix owner; #51 owns the QA identity response work; #3 remains open but superseded. At the December 4 audit, PR #53 was a DO NOT MERGE review canary, not an implementation PR. Use the [live open PR list](https://github.com/amoai-tech/Open-mde/pulls) and current exact-head CI/reviews for decisions. Do not reopen or duplicate a merged PR.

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

This December 4 snapshot records a complete 77-issue/90-edge direct-dependency audit, four evidence-based Linear status corrections and targeted stale-description fixes. Original December 2 PR and runtime observations are retained only as dated history. No schema, credentials, business records, runtime deployment, dependency relations or assignments changed; no E2E claim. Refresh evidence when tasks actually execute rather than maintain a second live backlog.
