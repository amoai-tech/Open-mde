# OpenBot — Feature Catalog and Real-World MDE Applications

> **Version note (18 Dec 2026):** main now pins OpenBot v1.2.22 and the latest stable is v1.2.25; the v1.2.7 and v1.2.12 statements below are history. For the current comparison use the [upgrade plan](platform/openbot-upgrade-plan.md) and [verified audit](platform/data-and-agent-audit.md).
>
> Companion to [MDE PRD](prd.md) and [Product Experience](user-experience.md) · Updated against official releases on December 6, 2026 · Prelaunch development.

## 1. Executive summary

OpenBot supplies the AI workspace, chat, agent integration, skills, native UI, history, memory, apps, permissions, routines and (from v1.2.5) persistent Artifacts. MDE supplies the local marketplace, canonical business records, authorized discovery, booking and payment workflows, and domain-specific screens.

**Recommendation: keep the checked-in v1.2.22 pin while evaluating the direct v1.2.25 upgrade through SAN-1825.** Reuse supported native capabilities instead of developing a second platform. See the [upgrade plan](platform/openbot-upgrade-plan.md), the [verified audit](platform/data-and-agent-audit.md) and the [numbered adoption plan](plan/00-openbot-adoption.md). All scores in this document are subjective planning estimates of product value and development effort saved, not measured performance, production readiness or proof of implementation.

| Evidence | State as of 6 Dec 2026 (history; see the version note above) |
| --- | --- |
| MDE main source pin (then) | v1.2.7 in [main tenant Dockerfile](https://github.com/amoai-tech/Open-mde/blob/main/examples/mde/Dockerfile) after merged PR #18; not a claim about live deployment. On 18 Dec 2026 the Dockerfile pins v1.2.22. |
| Latest stable upstream reviewed (then) | [v1.2.12](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.12), published December 6, 2026 at 06:06 UTC. Not the MDE main pin. On 18 Dec 2026 the latest stable is v1.2.25. |
| [PR #5](https://github.com/amoai-tech/Open-mde/pull/5) | Engineering documentation for v1.2.7; not a runtime upgrade |
| [PR #18](https://github.com/amoai-tech/Open-mde/pull/18) | Merged direct v1.2.7 upgrade; validate hosted runtime and remaining SAN-1716 acceptance |
| [PR #7](https://github.com/amoai-tech/Open-mde/pull/7) | Merged target architecture: native Google/Better Auth, one stable profile in fresh business Supabase, separate operational PostgreSQL |
| Actual MDE feature availability | Configured tenant/skills baseline exists; runtime grants, entitlement, identity, integrations and business journeys require independent proof |

Source snapshots are dated; check Linear and GitHub for current execution state. Do not treat an upstream feature, a skill description, a successful build or a live URL as proof of business readiness.

## 2. Core native feature catalog

Baseline means an existing platform capability at or before the v1.2.2 baseline, not its original introduction version or confirmation it is enabled for MDE. Reuse means use the native implementation; configure means set supported tenant/provider/grant settings; adapt means add the smallest supported domain integration; build means implement MDE business behavior using shared services.

| Capability | Version / native basis | MDE use case and example | Strategy / prerequisite |
| --- | --- | --- | --- |
| Workspace and branding | Baseline | Customer opens branded MDE workspace, discovers homes and checks bookings | Configure tenant, preserve upstream examples |
| Chat and composer | Baseline | “Find apartments in Laureles under COP 3M” | Reuse one Ask MDE interface and thread |
| Bots | Baseline | Concierge serves multiple domains; scoped business assistant actions | Configure one stable customer bot; specialists advanced only |
| Skills and slash menu | Baseline | Find rentals, compare, plan a trip | Configure existing ten skills; real tool grants separately |
| AI provider/model selection | Baseline; picker improvements 1.2.4 | Select supported Gemini, Claude, OpenAI or compatible model for a task | Configure entitled providers, keys and quotas server-side |
| External agents / AG-UI | Baseline | Ask MDE invokes native Mastra business tools | Adapt official supported harness; verify actor transport and installed versions |
| Generative UI | Baseline | Interactive comparison table or form in chat | Reuse supported native renderer; typed results and actions |
| Apps and MCP | Baseline; connection improvements 1.2.3–4 | Research public venue facts using authorized Exa/Firecrawl | Configure actual tools and grants; Maps/business services separately |
| History | Baseline; performance 1.2.4 | Resume apartment search from yesterday | Reuse Intelligence history; verify refresh/restart and isolation |
| Memory / Learning | Baseline, entitlement-dependent | Remember preference for furnished apartments; correct it later | Reuse supported native controls, user-scoped and optional |
| Channels | Baseline | Authorized conversations and collaboration in the workspace | Configure native membership; external channel integration separately |
| Tasks, progress, Stop/Retry | Baseline; reliability 1.2.3–4 | Research several neighborhoods and see progress | Reuse native execution state; reconcile interrupted writes |
| Routines, goals and check-ins | Baseline; run history improvements 1.2.3–4 | Monday broker performance report | Configure native schedule with consent; Post-MVP |
| Browser computers | Baseline; controls/recovery 1.2.3–4 | Authorized public research or supported browser task | Reuse only with proven per-user session, files and credential isolation; otherwise off |
| Files and attachments | Baseline | Review an uploaded itinerary or permitted report | Reuse native scoped storage; verify file grants and retention |
| Native notifications | Baseline; web push 1.2.2 | Supported completion notification while app is closed | Configure user consent and verify delivery; no unsolicited messages |
| Native sign-in and roles | Baseline; selected sign-in improvements 1.2.4–7 | One customer or broker identity | Adapt verified issuer+subject mapping per SAN-1760/1719 |
| Admin, grants and audit | Baseline; security 1.2.3–5 | Super Admin grants a supported tool, revokes it and inspects audit | Reuse native gateway; business roles separately canonical |
| Native Artifacts | 1.2.5+ | Private property report, event sales dashboard or trip page | Configure dedicated versioned store, origin, permissions; SAN-1774 |
| Image generation | 1.2.4+ | Organizer generates an illustrative poster concept | Optional supported provider; never fabricated listing/event photography |

Core UI must remain usable without AI. Use existing React/Vite/TypeScript, native routing, query client, design tokens and supported CopilotKit generative UI. Do not create a second chat, model runtime, identity authority, generic privileged proxy or scheduler.

## 3. Top 20 improvements through the v1.2.7 baseline (historical)

The ranking follows the product-value review. Multiple features may be part of one upstream capability; they are not separate engineering epics.

| Rank | Capability | Release | Real-world example | Estimated value / 100 |
| ---: | --- | --- | --- | ---: |
| 1 | Native persistent Artifacts | 1.2.5 | Renter creates a private shareable shortlist | 100 |
| 2 | Gemini 3+ tool-call reliability across engines | 1.2.4 | Mastra completes search and tool-result follow-up rather than losing the required thought signature | 99 |
| 3 | Native dashboard Artifacts | 1.2.5 | Broker generates scoped viewing-conversion analysis | 99 |
| 4 | Sandboxed page Artifacts | 1.2.5 | Customer creates an interactive expense calculator | 98 |
| 5 | Long-running task progress and recovery | 1.2.3–4 | Research multiple neighborhoods with progress and safe resume | 98 |
| 6 | Spreadsheet Artifacts | 1.2.5 | Compare monthly rent and known expenses | 98 |
| 7 | Sharing and collaboration | 1.2.5 | Share a shortlist with an authorized partner | 97 |
| 8 | Cached and incremental conversation history | 1.2.4 | Switch between a rental search and trip plan; incremental read where runtime supports it | 97 |
| 9 | Supported research-provider fallback | 1.2.3 | Continue public research after configured provider failure | 97 |
| 10 | Real file exports | 1.2.5 | Download a rental comparison as PDF or Word | 96 |
| 11 | Independent app call queues | 1.2.3 | Research multiple public sources without one app occupying all run slots | 96 |
| 12 | Database and scheduling efficiency | 1.2.3–4 | Less operational DB contention under simultaneous runs | 96 |
| 13 | Backoff and request limits | 1.2.3–4 | Handle 429 with clear waiting and bounded retries | 96 |
| 14 | Version history and stale-write rejection | 1.2.5 | Restore an earlier event proposal without overwriting someone else's edit | 95 |
| 15 | Phone browser conversation recovery | 1.2.4 | Catch up after switching apps | 95 |
| 16 | Audit redaction and browser security | 1.2.3–5 | Keep secrets out of audit and prevent unsafe script injection | 95 |
| 17 | Artifact comments and send-to-Bot | 1.2.5 | Request a revision to an authorized business report | 94 |
| 18 | Native image creation | 1.2.4 | Create original promotional artwork concepts | 93 |
| 19 | Existing-session Artifact access and conversation fixes | 1.2.6 | Open a permitted report and resume at latest message | 93 |
| 20 | Hosted Desktop sign-in recovery and refusal diagnostics | 1.2.7 | Recover a supported Desktop-to-Cloud sign-in | 85 |

### 3.1 Upstream adoption candidates: v1.2.8–v1.2.12

All entries below are documented upstream, **not verified installed in MDE**. See the [numbered adoption plan](plan/00-openbot-adoption.md) for task impact and acceptance. Score = planning estimate of MDE usefulness (0–100; 90+ high leverage, 75–89 useful with prerequisites, lower priority when outside the core journey). Priority Core = first verified marketplace slice or foundational reliability; Advanced = optional after core; Evaluate = only if justified. It is not a measured performance or readiness percentage.

| Capability | Introduced / improved | Real-world MDE use | Priority / value | Reuse strategy and guard |
| --- | --- | --- | --- | --- |
| Published Playground components render in chat | [1.2.8](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.8) | One allowed rental comparison component reused by Ask MDE | Core · 100 | Use supported catalog and grants, verify allowed and denied renderer paths |
| Native interface guidance for connected Bots | [1.2.9](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.9) | Display real apartment cards/tables when useful | Core · 100 | Check actual AG-UI guidance delivery; never replace typed facts with generated inventory |
| Native checklist progress | 1.2.8 | Search inventory, compare, research gyms and prepare result | Core · 95 | Reuse update_plan when offered; truthful progress, no fake steps |
| Connected AG-UI tool discovery and parallel reads | 1.2.8 | Search authorized sources concurrently | Core · 94 | Validate tools/grants, bounded parallelism, no parallel duplicate booking writes |
| Run parts/state by reference | 1.2.9 | Reduce per-message catalog/context transfer | Core · 93 | Capability-gated; upstream examples report a reduction from ~145 KB to a few KB for parts and from ~520 KB to a few KB for stock LangGraph state; measure MDE separately |
| Event-driven idle reads, long-thread rendering | 1.2.8 | Keep chat and routines current without constant polling | Core · 93 | Verify actual supported deployment events and no lost messages |
| Incremental conversation replay | [1.2.11](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.11) | Switch from apartment chat to trip chat and return | Core · 97 | In-memory cache of recent agents, fallback full reload; prove refresh/restart and sign-out isolation |
| Stop-run API / phone stop | 1.2.9 | Stop a long discovery search | Core · 93 | Verify runStop; cancellation is not rollback of a committed transaction |
| Reconnecting/reconnected AG-UI events | [1.2.12](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.12) | Tell renter when model connection resumes | Core · 96 | Native events work with connected Bots; automatic model retries documented for built-in/TS LangGraph, not assumed to apply to Mastra |
| Carry on after failed run, queued messages | 1.2.11–12 | Continue after interrupted search; second message waits | Core · 96 | Stable business idempotency key; do not replay committed writes |
| Long-run model pass renewal | 1.2.12 | Continue research without expired gateway pass | Core · 87 | Verify actual connected engine, spend bounds and authorized scope |
| Model-aware context window and trimming | 1.2.12 | Long property research retains needed results | Core · 88 | Connected capability openbot.contextWindow; verify model limit; no token-saving guarantees |
| Scoped native policy rules / Cedar | [1.2.10](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.10)–1.2.12 | Admin restricts external tools and reviews decisions | Core · 95 | CEL migration/replay, no broad allow; business RLS/actor checks still separate |
| Expanded audit trail and credential kind | 1.2.10 | Investigate tool denial, role change or memory correction | Core · 92 | Review retention and redaction; no private logs in reports |
| Safer self-host computer/supervisor | 1.2.8 | Customer browsing cannot reach administrative supervisor | Core · 95 | Verify per-user computers, network/credentials and supported image; keep disabled if unproven |
| Better route/browser error context | 1.2.12 | Diagnose a mobile composer failure | Core · 85 | Route pattern and coarse versions only; no raw URL or credentials |
| Mobile cards, Markdown and streaming | 1.2.9 | Traveler compares results on phone | Core · 94 | Native mobile is not identical to MDE responsive web; test actual client |
| File parts and retry | 1.2.12 | Attach a permitted PDF on weak Wi-Fi | Advanced · 90 | Capability attachmentUploadsInParts, progress and size limits; not canonical listing-photo pipeline |
| Native artifact from chat drawing | 1.2.12 | Keep a private apartment comparison or budget calculator | Advanced · 96 | Existing artifact storage and origin requirements; verify owner/viewer ACL and export |
| Full-page artifact gallery | 1.2.8–10 | Reopen a saved trip, report or spreadsheet | Advanced · 92 | Configure optional Artifacts, do not build another editor |
| Cross-Bot and cross-model subagents | 1.2.11 | Ask MDE delegates a trip comparison to a permitted specialist | Advanced · 98 | Verify grants/model connection and native adapter; one customer-facing Bot, simple tool first |
| Parallel subagent scheduling / memory sharing | 1.2.8–9 | Independently research neighborhoods | Advanced · 92 | Native scheduler limits and shared metadata; measure cost/latency |
| Confirm bot-formed/imported memories | 1.2.10 | Remember preferred neighborhood only when confirmed | Advanced · 94 | User control and isolation; not a commercial approval gate |
| Native Learning and skill recording | 1.2.9 | Review reusable discovery skill after successful workflow | Advanced · 85 | Publish only reviewed, scoped skills; no leaking customer data |
| Routines UI and correct run time zone | 1.2.8, 1.2.12 | Monday report at Bogotá 9 AM | Advanced · 90 | Native schedule, explicit opt-in, pause/revoke, documented missed-window behavior |
| Complete webhook addresses | 1.2.12 | Copy supported external trigger endpoint | Advanced · 85 | Verify public/API address, signatures and authorized event source; never expose secret URL |
| Embedded sign-in | 1.2.8–10 | Authorized host app signs its user into embedded OpenBot | Evaluate · 88 | Explicit issuer and allowed origins, reauth/CORS test; existing native Google path remains |
| Host-token MCP | 1.2.9 | Read user's external account through token exchange | Evaluate · 98 | Embedded sign-in prerequisite, separate key/JWKS, endpoint/scope and per-user revocation; not proof of Supabase actor identity |
| Private sign-in flow / app reconnect | 1.2.11–12 | Broker reconnects own authorized calendar without posting password in chat | Advanced · 89 | Verify supported connector and user consent, credentials never in conversation |
| Native bug report / diagnostic improvements | 1.2.9–12 | Customer reports failure with redacted screenshot | Advanced · 82 | Verify deployed capability, safe attachments and support routing |
| Desktop, managed Windows computers and browser control | 1.2.8–12 | Staff uses approved workspace on a dedicated machine | Evaluate · 70 | Optional; Azure computer provisioning is experimental; no new paid resources or shared customer computer |
| Calendar/Mermaid and old-browser fixes | 1.2.12 | Open itinerary diagram on Safari | Core · 85 | Verify relevant browser and actual MDE rendering; not booking-provider integration |
| Model picker Auto/Simplified/all models | 1.2.9–12 | Choose a supported faster or stronger model | Advanced · 82 | Provider entitlements and cost caps; verify exact model used |
| Stale approval cleanup | 1.2.12 | Old abandoned app-action request no longer blocks the inbox | Core · 88 | Native consent/security approvals remain; no commercial development gate |
| Time tool and time-zone context | 1.2.12 | Interpret “tomorrow at 10” in customer time zone | Core · 90 | Verify server timestamp, zone, actual booking slot and confirmation |
| Native app action formatting and clickable table links | 1.2.12 | Open original listing link from a comparison | Core · 88 | Safe source URL, native component rendering; no generated unsafe navigation |

### Version requirements and release boundaries

| Official release | New or improved behavior | MDE requirement / caveat |
| --- | --- | --- |
| [v1.2.2](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.2) | Baseline includes carried runs, browser notifications, personal assistant, Gemini fixes for initial scope | Maintain native continuity; tenant seed remains one Ask MDE |
| [v1.2.3](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.3) | Long-run progress, silent-call timeout, separate app queues, provider fallback, retry/backoff, MCP setup, token/passphrase protection | Verify supported providers and safe tool grants; no blanket retries for writes |
| [v1.2.4](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.4) | Image generation, cached/incremental history, Gemini thought-signature handling across engines, card-run continuation, mobile resume, request limits, DB idle timeout, audit redaction, provider/model UX, return-to-page sign-in, native look refinements | Verify exact Mastra/model combination, entitlement, and self-host applicability; do not assume every tool-call defect is fixed |
| [v1.2.5](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.5) | Six Artifact kinds, exports, versions, sharing/comments, page sandbox and consent; Trusted Types | Dedicated compatible versioned bucket, separate origin, supported compiler, scoped access and retention tests |
| [v1.2.6](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.6) | Existing-session permissions, accurate artifact access errors, latest-message positioning, impossible human-wait cleanup, Cloud account deletion fixes | Test existing sessions and revocation; verify applicable account behavior in self-hosted MDE |
| [v1.2.7](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.7) | Hosted Desktop return-to URL fix and sanitized refusal diagnostics; no new migrations/settings | Relevant to hosted Desktop path if used; not a general fix for MDE native Google login |
| [v1.2.8](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.8) | Published component fix, native plan, embedded sign-in, event-driven reads, safer Compose, parallel work | Verify optional embed config, component grants and actual deployment capabilities; 5 native migrations |
| [v1.2.9](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.9) | Native interface guidance, host-token MCP, smaller requests, stop-run, mobile, skills | Host-token requires embed issuer and separate key/allowed endpoint; 4 native migrations |
| [v1.2.10](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.10) | Memory confirmation, expanded audit, Cedar rules, embedded CORS correction | Test consent, policy replay, revocation; 3 native migrations |
| [v1.2.11](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.11) | Cross-Bot/model delegation, incremental replay, Cedar policy, app reconnect | Verify actual agent framework, session and grants; 1 native migration |
| [v1.2.12](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.12) | Native reconnect events, chat-to-artifact, chunked uploads, timezone, queued messages, long-run pass renewal, error reporting | Verify capability flags, actual Mastra behavior, scoped receipt retries; 7 native migrations |

**Historical path: v1.2.2 → v1.2.7.** The checked-in [release-policy.json](../../release-policy.json) (v1.2.7 at review) and [official v1.2.7 policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/release-policy.json) permit this direct upgrade. The 13 native migrations (4+6+3) in v1.2.3–v1.2.5 advance 0193_ai_connections_privatemode to 0206_artifacts_collab; v1.2.6 and v1.2.7 add none. For this path, recovery is restore-backup and rollbackCompatible is false.

**Historical candidate path: v1.2.7 → v1.2.12.** The [official v1.2.12 policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/release-policy.json), fetched and checked on December 6, 2026 (Bogotá), includes v1.2.7 in upgrade.fromVersions and 0206_artifacts_collab in compatibility.database.from; compatibility.database.to is 0226_close_moved_on_approvals. The five linked upstream release notes above specify 20 cumulative native migrations (5+4+3+1+7). For this path, recovery is restore-backup and rollbackCompatible is false. These are verified upstream source facts, not the local installed version or proof of a successful MDE upgrade. Before execution, SAN-1716/SAN-1758 must refetch the official target policy and release notes, confirm source version/head against the actual native database, record the exact migration count and target head, and rehearse upgrade plus restore on an isolated native volume. Stop if any value differs; update the plan with verified evidence. Never run native migrations against business Supabase. No new feature should require an intermediate production deployment; use the direct upgrade only after verifying the actual source and target policy.

For either path, upstream rolling support is not evidence of zero downtime in MDE's topology. Never downgrade a migrated database blindly.

## 4. Six native Artifact types and applications

All six are introduced in v1.2.5 and available as upstream target capabilities in v1.2.7. Artifact tools are available to supported AG-UI-connected Bots as well as built-in Bots when the feature is enabled. Each kind has its own supported export formats; do not promise cross-format exports.

| Native kind | Example prompt / real-world application | Supported exports per release |
| --- | --- | --- |
| Document | “Compare five furnished apartments under COP 3M and create a report.” Include actual IDs, known price periods, photos/source links and unknowns. | PDF, Word, Markdown |
| Sheet | “Create a monthly apartment expense comparison.” Use sourced rent, known fees and user-entered assumptions. | Excel, CSV |
| Dashboard | “Show my rental leads and viewings by neighborhood.” Use scoped actual metrics and dataset filters. | PDF, image |
| Deck | “Create a sponsorship proposal for my jazz event.” Use actual event facts and authorized sales metrics. | PowerPoint, PDF, images |
| Diagram | “Show the viewing request process” or diagram a saved itinerary. | SVG, image, PDF |
| Sandboxed page | “Create an interactive three-day Medellín guide and budget calculator.” Use permitted grounded stops and user-entered costs. | HTML, PDF, image |

### Native lifecycle and collaboration

| Feature | Example | Required proof |
| --- | --- | --- |
| Persistent library and conversation cards | Reopen rental report in Artifacts beside chat | Restore after refresh/restart |
| Rename, duplicate, pin, delete | Pin favorite broker report | Owner scope, retention and duplicate behavior |
| Version history and compare/restore | Restore original proposal as a new version | Old content remains protected; stale edit refused |
| Viewer/editor grants and revocation | Share shortlist with a partner | Authorized viewer sees only intended artifact; revocation tested across old sessions and versions |
| Comments and send-to-Bot | Ask for a correction to a known fee | Bot works with requesting person's access, not owner's broader grants |
| Sharing controls | Private team report | Admin settings tested; public links and outside invitations disabled during private QA |
| Export | Save actual spreadsheet or PDF | Format and numeric reconciliation verified |
| Interactive page capabilities | Calculator uses user-entered values, or asks for a permitted app call | Sandboxed origin, explicit viewer consent and current authorization for each supported capability |

Artifact outputs are persistent presentation/report data, not canonical rental, booking, payment or lead records. Editing, sharing, exporting or restoring an artifact must never silently create a transaction. Do not place secret keys, unnecessary contact details, private raw datasets or unrestricted database access in generated artifacts. Sharing is an explicit action, not a reason to expose private business records.

### Enabling Artifacts safely (SAN-1774)

- Upgrade and verify native startup and storage migration in an isolated development environment first.
- Use dedicated versioned S3, GCS or Azure object storage as supported by the pinned provider contract. Verify versioning and stale-write rejection using the native startup probe; S3 compatibility alone is insufficient.
- Configure ARTIFACTS_STORE, ARTIFACTS_BUCKET, provider settings and ARTIFACTS_PUBLIC_HOST using secure deployment secrets. Serve from a separate origin with TLS; do not leak app cookies or credentials into pages. Verify page compilation and supported dependency access.
- No automatic object-version expiration until reconciled with native version retention and backup policy. Preserve metadata and object versions together during recovery.
- Artifacts are optional and off until correctly configured. Storage failure must not disable core Rentals transactions. Verify old-session access, denial, sharing revocation, restore and actual exports.

References: [v1.2.5 release](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.5), [v1.2.7 configuration](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/configuration.md), [Artifact API](https://github.com/CopilotKit/OpenBot/blob/v1.2.5/api/openapi/artifacts.yaml), [Sharing API](https://github.com/CopilotKit/OpenBot/blob/v1.2.5/api/openapi/artifact-sharing.yaml), [Export API](https://github.com/CopilotKit/OpenBot/blob/v1.2.5/api/openapi/artifact-exports.yaml).

## 5. Hybrid dashboard architecture

One workspace with three complementary surface types. Reuse native analytical rendering where applicable, but do not replace deterministic operational screens with model-generated snapshots.

```mermaid
flowchart TD
  U["MDE workspace and one Ask MDE"] --> O["Operational dashboard - live typed queries"]
  U --> A["Analytical dashboard Artifact - scoped snapshot"]
  U --> P["Sandboxed page Artifact - interactive mini-app"]
  O --> S["Shared authorized business service"]
  A -. "Explicit refresh through authorized tools" .-> M["Native Mastra"]
  P -. "Supported consented capability only" .-> M
  M --> S
  S --> D["Fresh business Supabase - agreed target, runtime proof pending"]
  A --> V["Native versioned Artifact store"]
  P --> V
```

| Type | Purpose | Real-world example | Reuse/build decision |
| --- | --- | --- | --- |
| Operational | Manage business every day; deterministic first paint, live queries, actions and receipts | Broker sees assigned leads, edits listing, responds to viewing | Adapt native shared templates and typed services; no model required |
| Analytical | Ask AI for a personalized analysis and save/version/export | Monthly lead-to-viewing funnel or event revenue report | Reuse dashboard Artifacts with authorized datasets |
| Interactive | Explore what-if values or specialized tools | Apartment budget calculator, event break-even tool, trip guide | Reuse sandboxed pages; explicit consent and narrow tools for connected data |

### Native dashboard capabilities

Source inspection of the [v1.2.7 dashboard renderer](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/app/src/components/artifacts/kinds/dashboard.tsx) and [shared dashboard calculations](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/shared/artifacts/dashboard-data.ts) establishes the dataset-driven behavior. The earlier v1.2.5 review also identified the chart types below; verify the exact target schema and renderer in integration.

| Native widget / capability | MDE example |
| --- | --- |
| KPI / metric cards | Distinct leads, paid orders, completed viewings |
| Bar charts | Inquiries by neighborhood |
| Line charts | Monthly ticket sales trends |
| Area charts | Revenue trend |
| Pie charts | Request status distribution |
| Progress widgets | Actual performance against user-entered goal |
| Data tables | Per-property or event aggregates |
| Search and select filters | Filter stored dataset by neighborhood or status |
| Responsive widget grid | Desktop, tablet and mobile report layout |
| PDF/image exports | Scoped business performance report |
| Versions, sharing and comments | Reviewed and revised private report |

**Critical limitations:** Filters narrow rows in stored datasets; they do not execute live SQL or update the saved artifact. The paper/PDF renderer uses default filters, not necessarily the viewer's current selections. Show dataset scope, timestamp, metric definitions and export scope. Explicit authorized refresh creates a new version; never label a snapshot live. Historical versions and editor sharing can expose prior data unless access policies are designed and tested. Do not recreate native widgets, editor, storage or sharing simply to add business queries.

### Example broker dashboard (illustrative data, not production results)

| KPI | Example fixture |
| --- | ---: |
| Distinct inquiries | 128 |
| Scheduled viewings | 42 |
| Completed viewings | 32 |
| Scheduled viewings / inquiries | 32.8% |

The last ratio is illustrative arithmetic, not necessarily lead conversion. Actual conversion uses distinct cohort leads with a linked showing / distinct cohort leads, with explicit time period and denominator. Multiple showings for one lead do not imply multiple converted leads.

| Neighborhood | Inquiries | Scheduled viewings | Completed viewings |
| --- | ---: | ---: | ---: |
| Laureles | 48 | 18 | 14 |
| El Poblado | 36 | 11 | 8 |
| Envigado | 28 | 9 | 7 |
| Belén | 16 | 4 | 3 |

Prompt: “Create a dashboard of my rental inquiries, viewings and best-performing neighborhoods.” Mastra reads authorized business records via the shared service, dashboard Artifact receives permitted aggregates, user filters the saved dataset, and may explicitly refresh/export/share. An insight that Laureles has most inquiries does not prove the reason; investigate actual pricing or response time data.

### Additional dashboard opportunities

| Proposed enhancement | Estimated value / 100 | Existing owner |
| --- | ---: | --- |
| Personalized AI-generated dashboards | 100 | SAN-1774 / SAN-1743 |
| Reusable native dashboard templates | 99 | SAN-1723 / SAN-1772 |
| Shared business metrics contract | 99 | SAN-1762 |
| Explicit authorized data refresh | 99 | SAN-1774 / SAN-1762 |
| Drill down from KPIs into actual scoped records | 98 | SAN-1772 and domain dashboard owners |
| Pin and save favorite reports | 98 | SAN-1774 |
| Opt-in daily/weekly reports | 97 | SAN-1736 (Post-MVP) |
| Interactive calculators and pages | 97 | SAN-1774 |
| Period-over-period comparisons | 96 | SAN-1762 / SAN-1772 |
| Secure team sharing | 96 | SAN-1774 |

These are proposed product applications, not promises that upstream implements each end-to-end. Reuse existing tasks; no separate metrics service or personalized-dashboard issue unless a verified missing scope requires it.

## 6. Real-world mini-apps and AI workflows

### Example: monthly apartment calculator

Customer asks: “Create an interactive calculator for my monthly expenses.”

| Input | Illustrative value (COP) |
| --- | ---: |
| Rent | 2,500,000 |
| Utilities | 250,000 |
| Internet | 100,000 |
| Administration / other fees | 200,000 |
| Total monthly | 3,050,000 |
| Annual at same monthly cost | 36,600,000 |

Expose editable numeric inputs, monthly/annual calculations and a breakdown. Clarify which costs are included in rent to avoid double counting. All numbers are example assumptions; actual prices and fees come from sourced records or user inputs. No booking or payment is created. Use native sheet or sandboxed page, not a permanent custom calculator unless a documented business need warrants it.

| Generated page or workflow | Real-world application | Required data / safe outcome |
| --- | --- | --- |
| Rental comparison | Compare actual apartment expenses and amenities | Canonical IDs and known facts; unknown fields labeled |
| Broker performance | Analyze lead trends and response time | Scoped metrics, not private raw leads in a shared report |
| Investment scenario | Compare costs and assumptions | Sourced unit facts and user-entered assumptions; no guaranteed return, Post-MVP |
| Event budget | Estimate break-even ticket sales | Explicit fixed/variable costs and fees; no real charge |
| Trip planner | Create editable daily itinerary and budget | Grounded places/route data; suggested activities are not bookings |
| Restaurant package builder | Draft corporate dinner proposal | Actual packages, capacity and prices; no availability guarantee |
| Business review | Present weekly operating results | Defined period and scoped metric contract |
| Promotional concept | Generate event poster artwork with supported model | Clearly labeled generated concept; factual details separately validated |

## 7. MDE application module catalog

The PRD defines product priorities; the product experience document defines screens, wizard steps and scenario acceptance. This section maps native capabilities to concrete product outcomes, rather than duplicating page or workflow specifications.

| Module | Core business capability MDE implements | Native reuse / advanced use |
| --- | --- | --- |
| Ask MDE home | Discovery context and shared result/service contract | Native chat, suggestions, history and skills |
| Rentals | Search/filter/map/detail/compare and viewing request | Native UI, comparison document and cost sheet |
| Broker CRM | Listing editor, leads, showings, scoped analytics | Native templates, dashboard Artifact, optional routine |
| Events | Actual event discovery, tiers, TEST checkout and wallet | Native cards/forms, reports and image concepts |
| Organizer | Event editor, orders, attendees, check-in, reconciled metrics | Native UI, event sales report and sponsor deck |
| Restaurants/cafés/nightlife | Grounded place discovery and supported reservation requests | Native skills, cards, dining guides |
| Private venues | Capacity/package search, inquiry and status | Native forms, proposal document and calculator |
| Explore | Attractions, neighborhoods, save and directions | Native skill, sourced cards and guides |
| Trips | Owned itinerary/ordered stops and route checks | Native trip skill, shareable interactive guide; optional expansion |
| Investment | Real unit/project comparison and consultation enquiry | Native sheet/page assumptions; Post-MVP |
| Customer workspace | Saved items, bookings, tickets and current status | Native history, memory and reports |
| Partner workspace | Menu/packages, requests, actual status, scoped metrics | Native templates, proposal/report Artifacts |
| Super Admin | Authorized platform and business management, exceptions | Native roles, grants, audit and read-only analytical reports |

### One assistant and ten configured skills

| Skill slug | Real-world prompt | Expected business/UI outcome |
| --- | --- | --- |
| rentals | Find furnished 2BRs in Laureles | Grounded canonical results and filters |
| compare | Compare these two apartments | Typed table keyed by actual IDs |
| viewing | Request a viewing Tuesday afternoon | Review consent and one durable lead/showing |
| events | Find salsa events this weekend | Actual event/date/tier details |
| restaurants | Find rooftop dining for six | Sourced places and supported request |
| explore | Find quiet cafés and parks | Sourced places, save and directions |
| trip | Plan a three-day trip | Editable itinerary and saved stops |
| investment | Compare new developments | Sourced units and assumptions |
| venues | Find venue for 50 guests | Actual capacity/packages and inquiry |
| bookings | Show my viewings and tickets | Own persisted records and status |

The [tenant skills YAML](../../examples/mde/skills.yaml) declares these ten slugs. The checked baseline viewing and bookings skills have empty tool lists; they cannot establish real business execution. Connect narrowly authorized tools through SAN-1720/1762. A shared bot is not an identity boundary. Manual UI and AI execute the same canonical services.

## 8. Reuse, configure, adapt or build

| Capability | Decision | Why / boundary |
| --- | --- | --- |
| Workspace, chatbot, history, native navigation | Reuse | Avoid duplicate shell and conversation engine |
| Models, skills, apps, grants and branding | Configure | Existing supported tenant/provider contracts |
| Memory, routines, notifications and channels | Configure when supported | Entitlement, opt-in, isolation and exact connector proof |
| Native Artifact editors, reports, sheets and decks | Reuse/configure | No custom document/report editor or version engine |
| Artifact sharing, export and version history | Reuse/configure | Native ACL and storage; verify business-specific access |
| Analytical widgets and filters | Reuse | Dataset-driven native renderer; explicit refresh service |
| Operational dashboard components | Adapt | Deterministic queries, current roles, actual domain actions |
| Generative UI | Reuse supported catalog | Verify exact schema, component registration, grants |
| Maps, media, selection and source navigation | Adapt minimally | One grounded result set and same selected record ID |
| Rental/event/venue wizards | Build domain-specific forms on native primitives | Same service and receipt for manual/AI paths |
| Rental CRM, organizer/partner/customer/admin pages | Build with shared native templates | Real records and actions, not generated report substitutes |
| Canonical search and embedding fallback | Adapt proven service | Structured search first/fallback; no duplicate eligibility engine |
| Payments, tickets, bookings, leads/showings | Adapt/implement canonical workflows | Atomicity, idempotency, signed Stripe TEST webhook and assigned broker |
| Identity and business permissions | Integrate and verify | Merged PR #7 target, one profile and current membership |
| Shared metrics | Implement one authorized contract | Same definitions across operational views, reports and optional routines |

The baseline [OPENBOT_UI source](../../app/src/lib/copilot/a2ui.ts) extends standardUI with Code, Markdown and TextField overrides and Breakdown, but omits Map, Favicon, LinkCard and Citation. Verify the actual upgraded catalog; do not globally re-enable omissions or claim unsupported map/citation capabilities. A missing coordinate has no pin. Use safe explicit source links and a list fallback when map is unavailable.

### Architectural boundaries

```mermaid
flowchart LR
  C["Native chat and ten skills"] --> M["Native Mastra / AG-UI"]
  U["Manual pages / wizards"] --> B["Authorized MDE services"]
  M --> B
  B --> S["Canonical business Supabase target"]
  B --> G["Supported Maps / public research"]
  B --> T["Stripe TEST and verified webhook"]
  B --> R["Typed results / real receipts"]
  R --> U
  R --> A["Optional native Artifacts"]
```

Merged PR #7 and current main establish the target identity/DB architecture; actual provisioning, session binding and actor transport remain pending. Synchronize older PR branches before integration. OpenBot owns operational PostgreSQL and native migrations; Intelligence owns conversation history; business Supabase owns domain data/roles/RLS/RPCs; private Mastra checkpoints only where necessary (merged [#72](https://github.com/amoai-tech/Open-mde/pull/72) and [#73](https://github.com/amoai-tech/Open-mde/pull/73) add optional storage profiles; neither proves hosted activation). Never run native migrations on either legacy or new business DB. Preserve legacy Vercel MDE and Fintech independently.

No business certification gates in development. Keep authorization, membership, lawful media, truthful provenance, current role checks, consent, audit, atomicity and idempotency. External-only listings link to original source; internal viewing requires a real canonical listing and actual authorized broker assignment. An imported canonical candidate may transact regardless of commercial eligibility flags. No fabricated availability or payment success.

## 9. Implementation ownership and delivery order

This is a dependency-aware product recommendation, not a strict serial schedule, new task list or live status tracker. Check [MDE Open Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9) and the roadmap for exact dependencies. Prepare independent work in parallel.

| Slice | Existing owners | Deliverable |
| --- | --- | --- |
| Native upgrade / tenant | [SAN-1716](https://linear.app/amo100/issue/SAN-1716), [SAN-1717](https://linear.app/amo100/issue/SAN-1717), PR #18 | Pinned v1.2.7 source/image; one Ask MDE and ten skills; isolated upgrade/reseed/restore |
| Separate databases and identity | [SAN-1757](https://linear.app/amo100/issue/SAN-1757), SAN-1758/1759/1761, [SAN-1760](https://linear.app/amo100/issue/SAN-1760), SAN-1719 | Verified native session mapped to one canonical profile and current roles; native/business stores separated |
| Agent integration | [SAN-1720](https://linear.app/amo100/issue/SAN-1720), SAN-1741/1740/1742 | Compatible native Mastra harness, scoped actor and tools, safe checkpoint recovery |
| Real business services and metrics | [SAN-1762](https://linear.app/amo100/issue/SAN-1762), SAN-1765 | Canonical search, structured fallback, real transaction receipts and one metrics contract |
| Shared workspace/discovery/templates | [SAN-1722](https://linear.app/amo100/issue/SAN-1722), [SAN-1723](https://linear.app/amo100/issue/SAN-1723), SAN-1725/1768/1726 | Native shell, typed actions, grounded maps, shared templates and accounts |
| First Rentals journey | [SAN-1727](https://linear.app/amo100/issue/SAN-1727), [SAN-1728](https://linear.app/amo100/issue/SAN-1728), SAN-1769, SAN-1721 | Search/detail/compare/viewing, actual assigned lead, listing editor and broker CRM; rerun historical proof on target |
| Core events/local expansion | SAN-1729/1731, SAN-1730/1732, SAN-1770/1773 | Real event/ticket and local request workflows and business screens |
| Native Artifacts | [SAN-1774](https://linear.app/amo100/issue/SAN-1774) | Supported object storage, six kinds, versions/export/share, scoped refresh; infrastructure can prepare after upgrade |
| Business dashboards and discovery home | [SAN-1772](https://linear.app/amo100/issue/SAN-1772), [SAN-1743](https://linear.app/amo100/issue/SAN-1743), SAN-1723/1726/1728/1770/1773 | Deterministic operational screens and optional native analytical reports |
| Explore / personalization / trips | SAN-1744/1745/1737 | Grounded places, user-owned memory/saves and optional itinerary expansion |
| Advanced automation and channels | [SAN-1736](https://linear.app/amo100/issue/SAN-1736), SAN-1735/1733 | Opt-in scoped routines and supported external delivery; Post-MVP |
| QA and actual deployment | SAN-1764/1766/1767/1734/1763 | Exact-head runtime, browser/API/DB evidence, recovery and authorized cutover only |

The five operational dashboards are owned by existing customer/admin, broker, organizer and partner tasks; SAN-1772 coordinates them. SAN-1774 owns native artifact infrastructure and report permissions; SAN-1762 owns shared business service and metrics, not another analytics database. See [discovery epic SAN-1771](https://linear.app/amo100/issue/SAN-1771).

## 10. Feature readiness and verification checklist

Do not mark any item complete from this documentation. Record actual deployed source/image, supported contracts, test fixtures, screenshots where relevant, sanitized receipts and exact observed results.

| Area | Success evidence / negative proof |
| --- | --- |
| Upgrade | Backup/restore tested on isolated data, expected migration count for actual source/target (13 for v1.2.2 to v1.2.7; 20 for v1.2.7 to v1.2.12), correct version/image, legacy/Fintech untouched |
| Tenant | One Ask MDE, ten configured skills, no duplicate grants or seed records |
| Identity | Two independent users, stable issuer+subject mapping, current membership, revocation and cross-user denial |
| Native AI | Gemini/Mastra actual multi-step tool calls, progress, Stop/Retry, provider 429/backoff, history restore and actual error recovery |
| Data and UI | Hard-filter golden cases, structured fallback, card/map/detail ID agreement, source/unknowns, no fake pins |
| Transactions | One canonical lead/showing with assignment, retry/double submit/concurrency, no external-only booking; signed TEST payment and exact tickets |
| Operational dashboards | Actual scoped rows before AI, metric reconciliation, current role cache clear, unauthorized requests denied |
| Native dashboard Artifacts | Saved dataset filters, data timestamp/scope, explicit refresh creates version, default versus selected filter export behavior disclosed and tested |
| Other Artifacts | All six kinds, correct export formats, stale-write rejection, restore, historical versions, owner/viewer/editor ACL, revoked old sessions |
| Sandboxed pages | Separate origin, no secrets/cookies/private raw data, explicit viewer consent and authorized capability; no silent transaction |
| Computer and files | Independent user sessions and credentials; keep unavailable features disabled until isolation proven |
| Notifications and routines | Opt-in, scope rechecked at execution, timezone, pause/revoke, no duplicates; advanced features independently verified |
| Responsive UX | 1440/768/390px, both themes, keyboard/focus, refresh/back/selection, clear error and empty states |
| Performance | Baseline measurements of latency, retries, cost and operational DB behavior; no unsupported benchmark claims |

## 11. Official references and document ownership

| Source | Use |
| --- | --- |
| [OpenBot official repository v1.2.7](https://github.com/CopilotKit/OpenBot/tree/v1.2.7) | Native platform overview, pinned source and supported capabilities |
| [Official releases](https://github.com/CopilotKit/OpenBot/releases) | Introduction versions, fixes, configuration and release-specific limits |
| [Official v1.2.12 docs](https://github.com/CopilotKit/OpenBot/tree/v1.2.12/docs), [upgrade policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/release-policy.json) | Candidate features and migration boundaries, not MDE installation evidence |
| [v1.2.12 agent frameworks](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/agent-frameworks.md), [configuration](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/configuration.md), [architecture](https://github.com/CopilotKit/OpenBot/blob/v1.2.12/docs/architecture.md) | Exact guidance, connected Bots, host-token prerequisites and security boundaries |
| [Release policy](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/release-policy.json) | Supported upgrade origins, migration head, recovery |
| [Native architecture](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/architecture.md) | Platform and storage boundaries |
| [Configuration](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/configuration.md) | Supported settings and capability enablement |
| [Dashboard renderer](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/app/src/components/artifacts/kinds/dashboard.tsx) and [calculations](https://github.com/CopilotKit/OpenBot/blob/v1.2.7/shared/artifacts/dashboard-data.ts) | Native widgets, stored-data filters and print behavior |
| [App guidelines](../app-guidelines.md), [design system](../design-system.md), [renderer](../../app/src/lib/copilot/a2ui.ts) | Reuse native UI; verify exact target catalog |
| [PR #5](https://github.com/amoai-tech/Open-mde/pull/5) | Engineering architecture, deployment, testing and troubleshooting guides |
| [PR #18](https://github.com/amoai-tech/Open-mde/pull/18) and [Mastra plan](mastra-plan.md) | Runtime upgrade and Mastra technical plan |
| [PRD](prd.md) | Product scope, priorities and acceptance |
| [User experience](user-experience.md) | Screens, conversations, journeys, wizards and role dashboards |

The owner's dashboard architecture notes and earlier feature review informed the hybrid model, illustrative broker figures, use cases, estimated rankings and reuse recommendations. Official release notes and renderer source are the basis for native feature claims. Keep the feature catalog here; scope in the PRD; actual user behavior in the experience document; engineering procedures in PR #5 guides; dependencies and current status in Linear/roadmap. No new runtime, database, secrets, deployment or public launch authorization is implied.
