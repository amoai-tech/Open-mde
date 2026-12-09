# 00 — OpenBot adoption: core MDE and advanced capabilities

[Documentation index](../README.md) · [Full capability catalog](../openbot-features.md) · [Engineering implementation plan](../plan.md) · [Live Linear roadmap](https://linear.app/amo100/view/mde-open-773f4550cec9)

**Source review: December 6, 2026 (Bogotá).** Main pins OpenBot v1.2.7; v1.2.12 is the latest reviewed upstream stable release. Mastra Core 1.87.0 / CLI 1.41.0 are the reviewed MDE pins. Recheck these at execution. This is a reuse and adoption plan, not a version change or proof of live features.

## 1. Product outcome and ownership

A customer finds a real apartment, compares it with others, requests a viewing, receives a saved receipt and retrieves that booking later. Expand the same proven pattern to events/tickets, venues, trips, personal preferences and business workspaces.

- OpenBot: one native workspace, one Ask MDE, ten customer skills, chat, app grants, native UI, history, memory, routines and optional Artifacts.
- Mastra: narrowly scoped tools, complex specialist workflows, validation and canonical transaction calls. Use native AG-UI; verify actual bridge version and trusted run guidance.
- Fresh MDE Supabase: canonical customer profiles, roles, inventory, media, business data and RPCs. Railway native PostgreSQL/Intelligence own their respective operational data; private Mastra workflow checkpoints are optional and isolated, not a second history or booking store. See merged [PR #72](https://github.com/amoai-tech/Open-mde/pull/72) and [PR #73](https://github.com/amoai-tech/Open-mde/pull/73); shared-Supabase private storage is an explicit opt-in alternative requiring separate ownership, effective isolation and authorization. Never treat a checkpoint as a transaction receipt.
- Google Maps/Places and supported public research: supplement grounded internal inventory, never establish internal availability or booking success. Stripe: verified test checkout, webhooks, tickets and applicable payouts.

No duplicate chat, identity, agent runtime, privileged MCP proxy, scheduler or report engine. No commercial approval gates during development; retain real identity, consent, actor authorization, RLS, truthful source evidence, lawful media, atomicity and idempotency. Public launch is separate.

```mermaid
flowchart LR
  U["Native Ask MDE or manual workspace"] --> A["Verified native session / actor"]
  A --> M["Existing Mastra tools and specialist"]
  A --> B["Authorized business service"]
  M --> B
  B --> S["Canonical MDE Supabase"]
  B --> G["Maps / public research / Stripe TEST"]
  B --> R["Typed facts and persisted receipts"]
  R --> V["Native cards, details and maps"]
  R -. optional .-> H["Private native Artifact"]
  M -. resumable workflow only .-> P["Isolated Mastra checkpoint store"]
```

## 2. Core MVP delivery — build now, certify with evidence

These are technical joins, not new Linear dependencies or a reason to block independent development. Existing task owners retain their work; do not recreate merged code. Prioritize P0 Rentals before optional automation, reports or advanced search.

| Phase | Existing owners | Native reuse and MDE work | Real-world example | Acceptance / evidence |
| --- | --- | --- | --- | --- |
| 01 Foundation (parallel) | [SAN-1716](https://linear.app/amo100/issue/SAN-1716), [SAN-1717](https://linear.app/amo100/issue/SAN-1717), [SAN-1758](https://linear.app/amo100/issue/SAN-1758), [SAN-1764](https://linear.app/amo100/issue/SAN-1764) | Preserve tenant and volumes; verify installed version and one Ask MDE; optional newer upgrade through existing workflow | Customer opens MDE and returns to same chat | Pin/source/image proof; isolated migration and restore; no duplicate seed; actual login, refresh and restart |
| 02 Data (parallel) | [SAN-1763](https://linear.app/amo100/issue/SAN-1763), [SAN-1761](https://linear.app/amo100/issue/SAN-1761), [SAN-1777](https://linear.app/amo100/issue/SAN-1777) | Use reviewed incremental business release, existing SQL and inventory; scoped TLS accounts; no new database | Search actual imported Laureles rentals | Exact hosted ledger and dry-run, ACLs, grants, six required functions, read-back and preserved photos; operator executes reviewed runbook |
| 03 Identity (parallel preparation) | [SAN-1760](https://linear.app/amo100/issue/SAN-1760), [SAN-1719](https://linear.app/amo100/issue/SAN-1719), [SAN-1780](https://linear.app/amo100/issue/SAN-1780) | Native login mapped by verified issuer+subject, private profile readiness, trusted actor transport; evaluate native host token only if justified | Rosa logs in once and sees her own viewings | Two real distinct users, stable profiles, wrong actor/revoked membership denied; actual private readiness 200 |
| 04 Real AI tools (parallel preparation) | [SAN-1720](https://linear.app/amo100/issue/SAN-1720), [SAN-1742](https://linear.app/amo100/issue/SAN-1742), [SAN-1762](https://linear.app/amo100/issue/SAN-1762), [SAN-1781](https://linear.app/amo100/issue/SAN-1781) (own-viewing query), [SAN-1782](https://linear.app/amo100/issue/SAN-1782) (Ask MDE integration) | Existing Mastra harness; tenant-first tools for search, details, request viewing and own history; test disposable DB now | “Find furnished two-bedrooms below COP 3M; can I visit Saturday?” | Typed inputs/output; identity only from trusted context; one lead/showing/receipt; retry same receipt; fail closed |
| 05 Native UI (parallel preparation) | [SAN-1723](https://linear.app/amo100/issue/SAN-1723), [SAN-1725](https://linear.app/amo100/issue/SAN-1725), [SAN-1776](https://linear.app/amo100/issue/SAN-1776), [SAN-1792](https://linear.app/amo100/issue/SAN-1792), [SAN-1794](https://linear.app/amo100/issue/SAN-1794), [SAN-1785](https://linear.app/amo100/issue/SAN-1785) | Native renderer/Playground where supported; existing typed discovery results; map adapter and manual fallback | Compare two actual properties, select marker, view photo and details | One result ID/order/selection across views; no invented coordinates or prices; keyboard and 390px |
| 06 Join and prove Rentals | [SAN-1721](https://linear.app/amo100/issue/SAN-1721), [SAN-1766](https://linear.app/amo100/issue/SAN-1766), [SAN-1796](https://linear.app/amo100/issue/SAN-1796), [SAN-1797](https://linear.app/amo100/issue/SAN-1797), [SAN-1783](https://linear.app/amo100/issue/SAN-1783) (two-user proof), [SAN-1784](https://linear.app/amo100/issue/SAN-1784) (verified architecture handoff) | Extend existing authenticated QA, native progress and history; inspect notification effects | Customer receives one viewing, retries, reloads; other user denied | Browser/API/DB proof, real receipt, notification-safe development fixtures, exact deployed revision |
| 07 Extend marketplace | [SAN-1728](https://linear.app/amo100/issue/SAN-1728), [SAN-1769](https://linear.app/amo100/issue/SAN-1769), [SAN-1729](https://linear.app/amo100/issue/SAN-1729), [SAN-1731](https://linear.app/amo100/issue/SAN-1731), [SAN-1730](https://linear.app/amo100/issue/SAN-1730), [SAN-1732](https://linear.app/amo100/issue/SAN-1732) | Reuse scoped pages, discovery and action contract; implement listing editor/CRM, event checkout and venue requests | Broker edits own listing; organizer sells test ticket; customer requests restaurant booking | Actual scoped records; verified TEST webhook and unique ticket, no fake reservation |
| 08 Integration and release | [SAN-1767](https://linear.app/amo100/issue/SAN-1767), [SAN-1734](https://linear.app/amo100/issue/SAN-1734) | Native telemetry and audit plus business metrics; independent review and release certification | Detect failed viewing, recover without double booking | Exact-head CI; Railway revision and health; authorized real journeys and rollback/recovery evidence |

**Verified Linear ownership (December 6, 2026, Bogotá):** SAN-1781 — MCP 02 — Retrieve only the customer's own apartment viewings from Supabase; SAN-1782 — MCP 03 — Connect Ask MDE to real customer apartment viewing records (blocked by SAN-1760/1761/1781/1780); SAN-1783 — MCP 04 — Prove two customers cannot see each other's viewing records (blocked by SAN-1782); SAN-1784 — MCP 05 — Select the simplest verified approach and hand off to Rentals (blocked by SAN-1783). They support viewing history, identity and verification; SAN-1762 owns the rental tool implementation, not four duplicate build tasks. The task scopes and dependency edges above are a dated reference, not scheduling authority. Recheck current scope, status, assignee and dependencies in the [live Linear roadmap](https://linear.app/amo100/view/mde-open-773f4550cec9) before scheduling; check [existing GitHub branches](https://github.com/amoai-tech/Open-mde/branches) and [PRs](https://github.com/amoai-tech/Open-mde/pulls) for implementation ownership; follow AGENTS.md for shared-task collaboration without reservations.

Detailed commands and schema ownership remain in [Rentals](rental/README.md), [Events](events/README.md), [Supabase release runbook](../../../supabase/activation.md), [Mastra plan](../mastra-plan.md) and [UI plan](uiux/08-uiux-plan.md). A complete product journey is not a prerequisite for applying a reviewed development schema needed by that journey. Change formal dependencies only with recorded project-owner direction (or their designated coordinator); coordinate affected package owners before cross-package changes and record the decision in Linear. Implementation owners may propose edge changes, not independently rewrite the roadmap. Continue independent work while a decision is pending.

## 3. New native capability adoption — change existing tasks, not create duplicates

Scores in the [catalog](../openbot-features.md) express estimated product value. All v1.2.8–v1.2.12 entries are **upstream candidates**, not deployed MDE features.

| Existing task | Reuse opportunity | Specific acceptance and limit |
| --- | --- | --- |
| SAN-1716 / SAN-1758 | v1.2.12 direct upgrade candidate | Refetch official policy and release notes; confirm actual source/head and migration count, back up native volume and rehearse the verified migration set, validate supported server/image/client contracts; no manual edits to version pins outside upgrade owner |
| SAN-1723 / SAN-1776 / SAN-1792 / SAN-1794 | Published native Playground components and guidance | Test allowed component, denied component, typed values/links, exact listing IDs and deterministic manual views. A2UI catalog omissions still need supported integration |
| SAN-1742 / SAN-1735 | Native subagents and cross-Bot/model delegation | Direct typed tool first; delegate only complex tasks. Verify actual connected Mastra capability and role/tool grants; do not add another visible customer Bot |
| SAN-1780 / SAN-1784 / SAN-1719 | Embedded host-token MCP | Requires trusted embed issuer, P-256 key/JWKS and allowed token endpoint; not a general shortcut for native Google login or the reviewed actor RPC. Compare one alternative on disposable fixtures; keep working identity path |
| SAN-1740 / SAN-1796 | Incremental history, native plan, stop and reconnect | Restore interrupted transcript, Stop/Carry on and queue behavior; native model retry scope is built-in Bots and TS LangGraph, not automatically Mastra; verify connected path and business idempotency separately |
| SAN-1807 | Optional native workflow persistence | Use existing reviewed private workflow domain only when interruption needs a checkpoint; actual actor-aware resume, reauthorization and receipt reconciliation; simple search or atomic viewing RPC does not need durable workflow |
| SAN-1774 | Native Artifacts, sharing and promote UI to artifact | Dedicated versioned supported object store and separate origin; verify six types, ACL/revocation, exports, version history and fresh authorized data; no public disclosure by default |
| SAN-1737 | Native per-person memory and learning | Explicit confirmation for bot/imported memory, correct/remove preference, disconnect app and prove revoked access; distinguish shared published skills from personal memory |
| SAN-1736 / SAN-1733 | Native routines, channels, triggers and time zone | User-specific schedule and delivery consent, pause/revoke, missing windows skipped, correct America/Bogota and no unsolicited broker messages; verify supported channel connector |
| SAN-1767 | Native diagnostics, audit, metrics and reduced request payloads | Report route pattern, failure category, latency and cost without private content; measure MDE actual payload/latency before claiming savings |
| — | Chunked chat attachments (optional) | No assigned implementation owner; confirm ownership before scheduling. Test native attachment capability, size limits and retries only if adopted. SAN-1769 separately owns listing creation and photo uploads through authorized Storage; it does not own native chat attachments. |
| SAN-1797 / SAN-1802 | Native responsive chat and OpenBot Mobile | Verify actual MDE browser/mobile target separately from upstream native phone app; resize, keyboard, map/details and refresh |
| SAN-1766 | Reuse QA harness and exact-head regression | Test each adopted capability on pinned image and two real ordinary users; no new harness or status inflation |

## 4. Advanced product plan — activate only when useful

| Capability | Example and practical value | Existing owner / proof |
| --- | --- | --- |
| Private reports and artifacts | Saved apartment shortlist, monthly budget sheet, broker conversion dashboard, organizer sponsor deck | SAN-1774; actual authorized data, retention, sandbox and export |
| Business workspaces | Broker pipeline, organizer sales, venue requests, customer bookings, Super Admin | SAN-1772 / SAN-1728 / SAN-1770 / SAN-1773 / SAN-1726; real scoped metrics and mutations, not generated report substitutes |
| AI intelligence | Relevant apartments using embeddings plus exact price/bedroom filters | SAN-1765 / SAN-1806; structured fallback, benchmark relevance and cost, no hard-filter violations |
| Maps and trips | Compare commute, cafés and gyms near listings; save multi-day itinerary | SAN-1785–1789 / SAN-1744 / SAN-1745; actual Google data, no fabricated distances or availability |
| Favorites/preferences | Save apartments, correct neighborhood and budget, reuse preference on next search | SAN-1795 / SAN-1805 / SAN-1737; explicit persistence, remove and cross-user denial |
| Agent collaboration and learning | Ask MDE delegates an independent itinerary comparison, reusable learned skill reviewed before publishing | SAN-1735 / SAN-1742; scope grants, measurable benefit, no leaking context across users |
| Routines and channels | Monday broker summary, opt-in apartment alerts, supported WhatsApp concierge | SAN-1736 / SAN-1733; explicit recipient/role/consent, timezone, pause and delivery receipts |
| Browser/voice/research | Investigate a public venue, dictate a trip request, compare sources | SAN-1738 / SAN-1743; verify provider and entitlement, separate user computer/credential boundaries; never substitute browser research for inventory truth |
| Investment | Compare property assumptions and request authorized broker consultation | SAN-1739; clearly label assumptions, grounded data and actual lead |
| Desktop and native mobile | Optional installed assistant for staff or travelers | SAN-1716 / SAN-1802; only adopt if deployment/client support and user need are proven; no new desktop/mobile program by default |

## 5. Upgrade and verification checklist

The [official v1.2.12 release policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/release-policy.json) fetched and checked on December 6, 2026 (Bogotá) lists v1.2.7 in upgrade.fromVersions and 0206_artifacts_collab in compatibility.database.from; compatibility.database.to is 0226_close_moved_on_approvals. The [five linked release notes in the catalog](../openbot-features.md#version-requirements-and-release-boundaries) specify 20 cumulative native migrations (5+4+3+1+7). Recovery is restore-backup and rollbackCompatible is false. These are upstream facts, not a local v1.2.12 installation or completed upgrade. The checked-in policy remains v1.2.7 at review. Rolling support is not a guarantee of zero downtime for Railway. Use [existing upstream automation PR #66](https://github.com/amoai-tech/Open-mde/pull/66) and [follow-up #64](https://github.com/amoai-tech/Open-mde/pull/64), not a new upgrader.

- [ ] SAN-1716/SAN-1758: refetch the exact official target release-policy.json and release notes before execution; confirm allowed source version, actual native database head, target head, exact ordered migration count and recovery policy. Record the verified release/source/image and deployed revisions; stop on mismatch and correct the plan before rehearsal. Verify provider/AG-UI/Intelligence capabilities. No manual pin edits outside the upgrade owner.
- [ ] Backup and restore **native operational volume** in isolation; rehearse exact upgrade and compatible client behavior. Never run native migrations on business Supabase or legacy MDE.
- [ ] Verify one tenant/Bot/ten skills, current role/tool guidance once per run and continuation, allowed/denied tools, no duplicate seed, two-user session isolation, native history across refresh/restart.
- [ ] Validate provider error, Stop, reconnect, queued message, real transaction retry, stale permissions, browser/mobile and private data boundaries. No blanket automatic retry of business writes.
- [ ] Validate new capabilities only where supported/enabled; log actual screenshots/test evidence with sanitized details. Verify core rentals even if optional advanced features are off.
- [ ] Verify exact-head CI and authorized Railway development deployment; preserve Fintech and legacy app. Public cutover only when explicitly authorized.

## 6. Source map and agent handoff

Read the [official docs index](https://github.com/CopilotKit/OpenBot/tree/v1.2.12/docs), [release notes](https://github.com/CopilotKit/OpenBot/releases), [how OpenBot works](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/how-openbot-works.md), [architecture](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/architecture.md), [configuration](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/configuration.md), [agent frameworks](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/agent-frameworks.md), [approvals](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/approvals.md), [routines](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/routines.md), [automatic learning](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/automatic-learning.md), [MCP by URL](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/plugins/mcp-by-url.md), [public research](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/web-research.md), and [upstream upgrade guide](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/upstream-upgrades.md). Check current pinned versions before implementing. Follow [AGENTS](../../../AGENTS.md), current Linear ownership and the matching existing feature plan.

Per deliverable: inspect current source and open PR → reuse native configuration → adapt only missing domain behavior → local test → CI → real development journey → sanitized evidence in the owning PR and Linear. Do not close tasks from this plan.
