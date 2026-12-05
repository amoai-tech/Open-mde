# MDE Rentals — end-to-end delivery plan

Owner: [SAN-1727 — Rentals Discovery and Viewing System](https://linear.app/amo100/issue/SAN-1727).
Integration proof: [SAN-1721](https://linear.app/amo100/issue/SAN-1721) and [SAN-1766](https://linear.app/amo100/issue/SAN-1766).
Status: development implementation guide, not completed features or public-launch approval.
Baseline: 2 December 2026, main `10307334`; refresh live evidence before implementation.

This is the Rentals-specific execution companion to [engineering plan §7](../../plan.md#7-first-complete-vertical-slice--rentals-and-broker-crm),
[UI plan](../uiux/08-uiux-plan.md), [Mastra plan](../../mastra-plan.md) and
[business database workflow](../../../../supabase/README.md). Those documents own their shared contracts and acceptance IDs; Linear owns live task status and dependencies. Do not create duplicate epics or another component catalog.

## Accuracy controls and current delivery baseline

Audit: 2 December 2026 (America/Bogota), GitHub main `10307334`, plan PR #49 before this correction at `3fd68db0`. Read-only hosted Supabase catalog and Railway configuration names rechecked. PR #47 and #48 are still open at this inspection; use current head before editing. No new runtime or transaction tests were run by this documentation change.

| Status | Meaning |
| --- | --- |
| Existing (source) | Code or schema inspected; does not mean deployed or accepted |
| Observed (hosted) | Read-only metadata or actual read at the dated target; not signed-in E2E |
| Unverified | Requires decisive execution evidence |
| Proposed / missing | Target interface, not existing route or RPC |
| Optional | Only build when justified |

### Formal dependencies versus implementation order

Selected direct `blockedBy` edges and status refreshed on 4 December after PR #49 merged. For the complete current snapshot see [roadmap](../../roadmap.md); earlier live-catalog evidence below remains dated December 2.

| Task | Status | Direct blockedBy |
| --- | --- | --- |
| SAN-1727 | In Progress | SAN-1721 |
| SAN-1721 | In Progress | SAN-1768, SAN-1723, SAN-1762, SAN-1719, SAN-1720 |
| SAN-1725 | In Progress | None |
| SAN-1720 | In Progress | SAN-1741, SAN-1717 |
| SAN-1719 | In Progress | SAN-1760, SAN-1717 |
| SAN-1760 | Done | SAN-1758, SAN-1759 |
| SAN-1761 | In Progress | SAN-1759, SAN-1760 |
| SAN-1780 | In Progress | None |
| SAN-1742 | Todo | SAN-1780, SAN-1720, SAN-1719 |
| SAN-1762 | In Progress | SAN-1742, SAN-1720, SAN-1760, SAN-1761 |
| SAN-1763 | In Progress | SAN-1734, SAN-1762, SAN-1761 |
| SAN-1792 / 1768 / 1778 | Todo / Backlog / Todo | None for each |
| SAN-1723 | Backlog | SAN-1722 |
| SAN-1726 | Backlog | SAN-1761, SAN-1719 |
| SAN-1781 / 1779 | Todo / Todo | None for each |
| SAN-1782 | Todo | SAN-1760, SAN-1761, SAN-1781, SAN-1780 |
| SAN-1783 | Todo | SAN-1782 |
| SAN-1766 | In Progress | None |
| SAN-1728 | Backlog | SAN-1769, SAN-1726, SAN-1725 |
| SAN-1769 | Backlog | SAN-1726, SAN-1725 |
| SAN-1764 | Todo | SAN-1716, SAN-1717 |
| SAN-1777 | Done | None |
| SAN-1785–1789 / 1793–1797 | Todo | None for each |
| SAN-1765 | Backlog | SAN-1761 |
| SAN-1737 | Backlog | SAN-1735 |
| SAN-1767 | Backlog | None |
| SAN-1791 | In Progress | None |
| SAN-1799 (separate tooling reference; outside saved MDE Open view) | In Review | None |

**Important:** SAN-1725 is related to SAN-1762/1792/1778, not a direct blocker of those issues. SAN-1763 is formally downstream of SAN-1762; its reconciliation preparation can proceed independently now, but release proof is separate. SAN-1721 and SAN-1727 were returned to In Progress because current-target transaction acceptance remains unproven. SAN-1725/1726 are integration requirements, not direct formal blockers of SAN-1727. Its sole direct predecessor SAN-1721 retains all five direct blockers listed above (transitive prerequisites of SAN-1727). SAN-1726 retains SAN-1761/1719 as its own direct blockers; SAN-1723 is a reusable template owner, not a formal blocker of SAN-1726. SAN-1777 imported inventory; its optional enrichment is not a reason to reopen or block search. SAN-1728 full CRM is downstream of listing management; minimal assigned-broker read-back belongs to the first transaction integration. Keep formal edges unchanged; do not add commercial development gates. See the [live Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9).

### Execution lanes and joins

1. Now: verify identity/runtime and prepare migration reconciliation; simultaneously implement the rental tool against the existing contract and disposable fixtures, and build native cards/detail fixtures. Neither map credentials nor unrelated business work blocks these lanes.
2. Integrate restricted real search, exact detail and authorized media; prove deterministic selection.
3. Develop atomic viewing locally with scoped customer/broker read-back. At the hosted join, require the approved database release and real trusted actor. No privileged fallback.
4. Prove signed-in search-to-viewing, one receipt and correct broker response. Then expand maps, filters, comparison, saved records, full CRM and listing management. Mobile/recovery/basic tracing and QA run from the beginning.

### Smallest working integration (implementation recommendation)

Keep all 13 steps and existing Linear acceptance criteria, including one internal Rentals specialist and bounded delegation under SAN-1742. Develop the deterministic rental tools and first transaction through the existing authorized managed agent without waiting on a delegation hop. This is an incremental implementation path, not a substitute for SAN-1742 acceptance or a change to formal Linear dependencies. Native tenant skill instructions do not register backend tools. Use deterministic shared search, exact detail, prepare/commit and scoped read-back for both chat and manual controls; simple requests need no specialist hop. Do not delay local first-transaction development for a general workflow engine, Maps, pgvector, OpenMuse or OpenDots. OpenMuse and OpenDots are optional reference projects, not dependencies of this web rental slice. Verify actual protocol/version compatibility before any later adoption.

For every phase use the same evidence pattern: problem → dated evidence → reuse → missing change → execution → focused tests → actual success criteria. Record the exact SHA, target, test command/result, missing proof and next action in the existing task. No Done claim based on diagrams or CI alone.

## 1. Outcome and delivery sequence

A signed-in customer asks for furnished apartments in Laureles with at least two bedrooms for COP 3 million or less. Ask MDE searches real MDE inventory, shows matching cards, opens the selected apartment, collects a preferred viewing time and obtains consent. One committed lead and showing reach the correct authorized broker. The customer can read back the request and the broker can respond. Missing photos or coordinates do not prevent discovery.

First vertical slice: search → card → details → request → receipt → broker read-back.
Then complete maps, filters, comparison, saves, mobile/recovery and listing management. Independent fixture/UI work can run concurrently; the full UI acceptance matrix remains mandatory for completion claims.

These are engineering joins, not new formal Linear blockers. Do not wait on Maps keys, inventory enrichment, unrelated dashboard features or launch certification to develop the first transaction. Actual private reads/writes require verified server authority; hosted activation requires the existing release procedure.

## 2. Verified baseline and corrections

| Surface | Evidence from 2 Dec | Required next action |
| --- | --- | --- |
| Native shell | Ask MDE built-in; ten skills configured; native composer/history/DetailPanel | Preserve bot identity; connect actual managed adapter |
| Mastra | 2 Dec: Core 1.86.0, CLI 1.40.2; existing generic agent. 5 Dec update: Core 1.87.0, CLI 1.41.0 (SAN-1803 / PR #57); see [manifest](../../../../agent-mastra/package.json) and [lockfile](../../../../agent-mastra/bun.lock) for current pins. | Verify installed/deployed version and native tool authority; no new service |
| Railway development | OpenBot successful deployment at 10307334; Mastra at 76d547c3; both healthcheck /health | Names-only check found no managed-agent token on Mastra, no dedicated rental DB connection, no separate profile service; health is not private tool proof |
| Contract | PR #45 merged; #47 open at inspection | Reuse actual parsed DTO; do not redo edge fixes in unrelated work |
| Database | 12 public business tables, RLS enabled; 45 apartments, 14 neighborhood records, 500 image references | Extend only proven missing operations |
| Rental search | Eight admin-connection SQL scenarios matched ordered canonical IDs | Prove actual restricted runtime and row parsing, not merely administrative search |
| Media | 24/45 apartments have references; all 500 references matched storage objects at audit | Authorized signing; missing-photo placeholder; no arbitrary external URLs |
| Location | 20 unknown neighborhoods returned NULL, 14 apartments lacked coordinates | Preserve nulls and actual coordinate precision |
| Transactions | 0 leads, showings and idempotency receipts at audit; no atomic viewing function in inspected private schema | Implement narrow authorized atomic operation using existing constraints |
| Migration history | First four versions agree; two equivalent SQL statements have different hosted versions; generated reconcile has no hosted receipt | Review exact SQL/ledger and follow protected release; no blind replay or historical rewrite |
| QA | PR #48 open at inspection; no signed-in end-to-end proof from this audit | Use existing QA harness and authorized separate identities |

The example Laureles search returned two apartments at COP 2.4M each, neither with photo references. Counts are dated observations, not permanent test fixtures. Eight scenarios covered all inventory (45), Laureles furnished 2+ bedrooms (2), equivalent El Poblado (0), tiny budget (0), explicitly unfurnished Laureles (0), 3+ bedrooms (19), USD <=1000 (1), unknown area (0). No private listing contents are copied here. See evidence comments on [SAN-1762](https://linear.app/amo100/issue/SAN-1762), [SAN-1763](https://linear.app/amo100/issue/SAN-1763), [SAN-1720](https://linear.app/amo100/issue/SAN-1720). The December 4 read-only recheck still found 45 apartments, zero leads/showings/receipts and no private viewing RPC. SAN-1721 is In Progress for current signed-in acceptance.

## 3. Numbered implementation steps and task ownership

Use the official OpenBot documentation at <https://github.com/CopilotKit/OpenBot/tree/main/docs> to discover available native capabilities, then compare against the pinned source reference: <https://github.com/CopilotKit/OpenBot/tree/v1.2.7/docs>. Verify the actual Railway image digest, revision and installed runtime/adapter versions separately; a source tag is not a deployed version receipt. The phase-specific links in the numbered steps below contain full URLs, instructions for what to read, what to reuse or adapt, and what to test. Prefer the installed source and local AGENTS.md when current upstream documentation differs. Reuse native OpenBot before adding custom code; do not copy upstream examples, install new dependencies or change runtime policy solely because a reference shows another configuration.

| Step | Existing task(s) | Execute and prove |
| --- | --- | --- |
| 1 | [SAN-1727](https://linear.app/amo100/issue/SAN-1727) | Inspect latest main, open PRs, exact issue scope/relations, clean owning worktree and pinned versions; read required skills. Reuse existing schemas and service owners. [References and adaptation](01-foundation-and-runtime.md#step-1--openbot-reference-and-adaptation). |
| 2 | [SAN-1763](https://linear.app/amo100/issue/SAN-1763), [SAN-1725](https://linear.app/amo100/issue/SAN-1725) | Reconcile actual hosted ledger, generated declarations and ACLs; disposable replay, zero drift, reviewed activation. Preserve applied SQL. [References and adaptation](02-supabase-schema-and-storage.md#step-2--database-references-and-migration-workflow). |
| 3 | [SAN-1719](https://linear.app/amo100/issue/SAN-1719), [SAN-1760](https://linear.app/amo100/issue/SAN-1760), [SAN-1780](https://linear.app/amo100/issue/SAN-1780), [SAN-1720](https://linear.app/amo100/issue/SAN-1720), [SAN-1742](https://linear.app/amo100/issue/SAN-1742), [SAN-1764](https://linear.app/amo100/issue/SAN-1764) | Prove native session/profile, authenticated native Mastra transport, restricted runtime and stable bot/tool grants. Harmless typed test and forged actor denial. [References and adaptation](01-foundation-and-runtime.md#step-3--openbot-runtime-and-trusted-agent-integration). |
| 4 | [SAN-1762](https://linear.app/amo100/issue/SAN-1762) | Actual restricted search and exact-ID details. Parse real rows with contract; no fabricated total or version. [References and adaptation](03-mastra-tools-and-viewing.md#step-4--real-rental-search-and-skill-binding). |
| 5 | [SAN-1768](https://linear.app/amo100/issue/SAN-1768), [SAN-1792](https://linear.app/amo100/issue/SAN-1792), [SAN-1778](https://linear.app/amo100/issue/SAN-1778) | Scoped media resolver, native cards and detail selection; parallel fixtures from step 1; integrate real returned IDs and photos. [References and adaptation](02-supabase-schema-and-storage.md#step-5--trusted-media-and-native-rendering) · [Native cards and details](04-frontend-and-copilotkit.md#steps-5-and-7--native-cards-details-and-account-screens). |
| 6 | SAN-1762, SAN-1727 | Prepare viewing, capture consent, atomic commit and receipt recovery; concurrency and rollback tests. [References and adaptation](03-mastra-tools-and-viewing.md#step-6--consent-atomic-viewing-and-recovery). |
| 7 | [SAN-1726](https://linear.app/amo100/issue/SAN-1726), [SAN-1779](https://linear.app/amo100/issue/SAN-1779), [SAN-1782](https://linear.app/amo100/issue/SAN-1782), [SAN-1728](https://linear.app/amo100/issue/SAN-1728), [SAN-1781](https://linear.app/amo100/issue/SAN-1781) | Scoped customer requests, assigned broker queue, valid status transitions. Minimal read-back before full CRM. [References and adaptation](03-mastra-tools-and-viewing.md#step-7--customer-and-broker-read-back) · [Native account screens](04-frontend-and-copilotkit.md#steps-5-and-7--native-cards-details-and-account-screens). |
| 8 | [SAN-1766](https://linear.app/amo100/issue/SAN-1766), SAN-1721, [SAN-1783](https://linear.app/amo100/issue/SAN-1783) | Real signed-in search-to-viewing proof including two renters and unrelated broker denial. [References and adaptation](06-testing-release-and-agent-handoff.md#step-8--actual-signed-in-journey-proof). |
| 9 | [SAN-1777](https://linear.app/amo100/issue/SAN-1777) (fixed source snapshot), [SAN-1769](https://linear.app/amo100/issue/SAN-1769) (scoped listing updates) | Improve actual inventory through separately reviewed scoped updates; retain the original fixed-snapshot import regression. Independent parallel lane; no development gate. [References and adaptation](02-supabase-schema-and-storage.md#step-9--inventory-and-public-research). |
| 10 | [SAN-1785](https://linear.app/amo100/issue/SAN-1785), [SAN-1793](https://linear.app/amo100/issue/SAN-1793), [SAN-1794](https://linear.app/amo100/issue/SAN-1794), [SAN-1795](https://linear.app/amo100/issue/SAN-1795) | Native map, filters, comparison, favorites; full UI matrix not replaced by first transaction proof. [References and adaptation](04-frontend-and-copilotkit.md#step-10--filters-comparison-and-saved-records) · [Native Google map](05-maps-and-advanced-discovery.md#step-10--real-native-google-map). |
| 11 | [SAN-1769](https://linear.app/amo100/issue/SAN-1769), SAN-1728, [SAN-1723](https://linear.app/amo100/issue/SAN-1723) | Listing editor, CRM management and reusable templates. Real authorized create/update/upload/publish in development. [References and adaptation](04-frontend-and-copilotkit.md#step-11--listing-editor-crm-and-admin). |
| 12 | [SAN-1786](https://linear.app/amo100/issue/SAN-1786), [SAN-1787](https://linear.app/amo100/issue/SAN-1787), [SAN-1788](https://linear.app/amo100/issue/SAN-1788), [SAN-1789](https://linear.app/amo100/issue/SAN-1789), [SAN-1765](https://linear.app/amo100/issue/SAN-1765), [SAN-1737](https://linear.app/amo100/issue/SAN-1737) | Map area, nearby places, directions, details/cost control, semantic search and preferences; only after core contracts are proven. [References and adaptation](05-maps-and-advanced-discovery.md#step-12--advanced-map-tools-preferences-and-routines). |
| 13 | [SAN-1796](https://linear.app/amo100/issue/SAN-1796), [SAN-1797](https://linear.app/amo100/issue/SAN-1797), [SAN-1767](https://linear.app/amo100/issue/SAN-1767), SAN-1766, [SAN-1799](https://linear.app/amo100/issue/SAN-1799) | Recovery, responsive/accessibility, basic tracing and QA throughout; batch review corrections, exact-head CI, release/read-back and Linear updates. [References and adaptation](06-testing-release-and-agent-handoff.md#step-13--review-deployment-and-repeatable-evidence). |

## 4. Phase documents

| Phase | Document | Scope |
| --- | --- | --- |
| 01 | [Foundation and secure runtime](01-foundation-and-runtime.md) | Steps 1 and 3. Prepare local work and identity integration in parallel with Phase 2. |
| 02 | [Supabase schema, migration and storage](02-supabase-schema-and-storage.md) | Steps 2, 5 and 9. Reconcile migrations and prepare scoped database capabilities; inventory enrichment is independent. |
| 03 | [Mastra rental tools and viewing workflow](03-mastra-tools-and-viewing.md) | Steps 4–7. Implement search first; integrate viewing after authorized database and UI paths are available. |
| 04 | [Frontend, CopilotKit and customer/broker screens](04-frontend-and-copilotkit.md) | Steps 5, 7, 10 and 11. Start fixtures alongside Phase 3; integrate search, details, consent and receipt first. |
| 05 | [Maps and advanced discovery](05-maps-and-advanced-discovery.md) | Steps 10 and 12. Extend discovery after the first transaction proof; adapter preparation can proceed independently. |
| 06 | [Testing, release and agent handoff](06-testing-release-and-agent-handoff.md) | Steps 8 and 13. Verification runs throughout, including before advanced discovery; this document is not a final-only gate. |

The numbered step table above remains the execution order; phase files group related work, not additional gates. Existing UI acceptance IDs and Linear ownership remain authoritative.

## Phase diagrams — implementation reference

### Delivery sequence — parallel lanes and integration

**Diagram 1 — Target engineering sequence.** Owner: SAN-1727 / SAN-1762 / SAN-1766. Steps: 1–13. Source: [Numbered steps](#3-numbered-implementation-steps-and-task-ownership). Verify: Parallel fixture and DB preparation; hosted transaction join needs real authority and reviewed release.

```mermaid
flowchart TD
  A[Inspect current source and tasks] --> B[Restricted identity and runtime]
  A --> C[Rental contract and fixture UI]
  A --> D[Migration reconciliation and release preparation]
  B --> E[Real search and exact-ID detail]
  C --> F[Cards and native DetailPanel]
  E --> F
  A --> G[Atomic viewing operation in disposable DB]
  F --> H[Consent and viewing receipt]
  G --> H
  D --> I[Reviewed hosted activation]
  G --> I
  B --> J
  H --> J[Customer and assigned broker read-back]
  I --> J
  J --> K[Signed-in transaction proof]
  K --> L[Maps filters comparison and saves]
  K --> M[Complete Rentals and CRM]
  L --> M
```

### Customer journey — from discovery to response

Use this to verify the visible customer outcome and the broker handoff.

**Diagram 2 — Target customer journey.** Owner: SAN-1727 / SAN-1728. Steps: 4–8. Source: [Tool and transaction contract](03-mastra-tools-and-viewing.md). Verify: One consented write, persisted receipt, correct broker response and customer read-back.

```mermaid
flowchart LR
  A[Native login] --> B[Search rentals]
  B --> C[Select actual listing]
  C --> D[Review preferred time]
  D --> E{Customer consents?}
  E -->|No| C
  E -->|Yes| F[Atomic viewing request]
  F --> G[Requested receipt]
  F --> H[Assigned broker queue]
  H --> I[Authorized status update]
  I --> J[Customer reads status]
```

### System ownership — target architecture

Use this to keep operational data separate and prevent duplicate services.

**Diagram 3 — Target architecture.** Owner: SAN-1720 / SAN-1780 / SAN-1725. Steps: 1–5. Source: [Foundation/runtime](01-foundation-and-runtime.md). Verify: Actual native session, authenticated transport, scoped Supabase, no second runtime.

```mermaid
flowchart TD
  U[Customer and broker] --> O[Native OpenBot workspace]
  O --> M[Managed Mastra adapter]
  O -->|Manual actions| S[Shared authorized service]
  M --> S
  S --> D[(Supabase business database)]
  O --> P[Native Google Maps]
  O --> N[(OpenBot operational PostgreSQL)]
  O --> H[Native Intelligence history]
```

## How to use these Mermaid diagrams

1. Read the rendered diagrams in GitHub: arrows show order or dependencies; diamonds show decisions. Sequence diagrams read top to bottom; ER diagrams show logical relationships; state diagrams show allowed UI transitions.
2. To edit, open the Markdown source and copy only the diagram text inside the `mermaid` fence into the [Mermaid Live Editor](https://mermaid.live/) Code panel. Preview and correct it, then paste the updated definition back inside the same fence. Do not upload private records or credentials.
3. For implementation, compare the diagram with its owning Linear task, current code and phase requirements. Treat it as a target design unless actual evidence says otherwise. Update the diagram and corresponding text together; do not infer new formal dependencies.
4. Validate every changed block with a compatible Mermaid parser and preview it in GitHub or the editor. Syntax success is not proof of rendering or application behavior. Keep diagrams textual and version controlled; no new runtime dependency is needed.

Official references: [Mermaid introduction](https://mermaid.js.org/intro/), [getting started](https://mermaid.js.org/intro/getting-started.html), [syntax](https://mermaid.js.org/intro/syntax-reference), [flowcharts](https://mermaid.js.org/syntax/flowchart.html), [sequence diagrams](https://mermaid.js.org/syntax/sequenceDiagram.html), [ER diagrams](https://mermaid.js.org/syntax/entityRelationshipDiagram.html), [state diagrams](https://mermaid.js.org/syntax/stateDiagram.html).

## Phase execution checklist

- [ ] Recheck current main, open PRs, owner/task and formal dependencies.
- [ ] Start independent local lanes; keep protected release joins explicit.
- [ ] Record phase proofs in existing issues and preserve the canonical acceptance matrix.

- [ ] Update the existing task and PR with dated evidence, actual tests, missing proof and next action. No completion claim from this document alone.
