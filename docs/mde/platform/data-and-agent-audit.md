# MDE data and agent architecture audit — verified 18 December 2026

> **Stage:** prelaunch development · **Scope:** documentation only. No code, migration, deployment or Linear status changed.
> **Owners:** [SAN-1826](https://linear.app/amo100/issue/SAN-1826) (upgrade epic), [SAN-1757](https://linear.app/amo100/issue/SAN-1757) (business database), [SAN-1800](https://linear.app/amo100/issue/SAN-1800) (Mastra tracker). Linear owns live status; this page is dated evidence.
> **Companions:** [Structure plan](openbot-structure-plan.md) · [Upgrade plan](openbot-upgrade-plan.md) · [Mastra plan](../mastra-plan.md) · [Data architecture](../data/database-architecture.md) · [Discovery plan](../plan/01-discovery.md)

## 1. What was checked, and what was not

| Checked on 18 Dec | How |
| --- | --- |
| Code on this branch (`main` has no commits this branch lacks) | `agent-mastra/`, `examples/mde/`, `supabase/schemas/`, `supabase/migrations/` read directly |
| Upstream OpenBot v1.2.22, v1.2.23, v1.2.24, v1.2.25 | Release notes; `agent-mastra/package.json` at v1.2.22 and v1.2.25; architecture and agent-frameworks docs |
| Mastra 1.91.0 and npm "latest" | Release notes; npm registry |
| Supabase connection, RLS, HNSW and hybrid-search guidance | Current pages on supabase.com/docs |
| Linear tasks cited below | Title, status and blocking links read today |
| Open PR list and the checks on PR #114 | GitHub API |
| Railway `mde-openbot-dev` / `development` | Read-only inventory of services, volumes and latest deployments |

**Not checked (so nothing below claims it):** live Supabase tables, extensions or ledger (no database access in this session; the 7 Dec figures come from earlier audits); which image tag the Railway services actually run; whether `MDE_ASK_MDE_AGENT_TYPE` is set to the managed type on Railway; backups and restores; any model or browser behaviour; the evidence behind Linear "Done" statuses. A task that Linear records as Done is **recorded**, not independently **verified**.

**No scores.** No numeric ratings are given: nothing here was measured on a scale, and an invented number would not be evidence. Section 9 instead labels each area with a plain evidence state, such as *verified in code*, *recorded in Linear only* or *unproven*, plus the basis for it.

## 2. Findings that changed the documents

| # | Finding | Evidence | Fixed in |
| --- | --- | --- | --- |
| F1 | The version facts in four plans were stale. Main pins OpenBot **v1.2.22**; plans still said v1.2.7, v1.2.12 or v1.2.14. | `examples/mde/Dockerfile` (`OPENBOT_BUILD_VERSION=v1.2.22`, image digest), `backend-images.env` | Mastra plan, data architecture, discovery plan, feature catalog |
| F2 | The Mastra plan named the wrong owner title for SAN-1720 and treated it as open. Linear: "Mastra 01 — Connect the existing native Mastra runtime to Ask MDE on Railway", **Done** (10 Dec). | Linear | Mastra plan |
| F3 | The Mastra plan's code tree (`mde/agents/`, `mde/tools/`) does not exist. Real layout is flat: `mde-tools.ts`, `rental-contract.ts`, `private-workflow-storage.ts`; the DB adapter is `examples/mde/rentals/db.ts` (moves under SAN-1827). | `agent-mastra/src/mastra/` | Mastra plan |
| F4 | Only two business tools exist, both read-only: `searchRentals`, `getRentalDetails`. Skills grant only `@research/search` and `@research/fetch`; `viewing` and `bookings` grant nothing. `request_viewing` exists in SQL but no tool calls it. | `mde-tools.ts`, `skills.yaml`, `supabase/schemas/mde_private/functions/request_viewing.sql` | Mastra plan, discovery plan |
| F5 | The agent type defaults to `built-in` (`${MDE_ASK_MDE_AGENT_TYPE:-built-in}`). The managed Mastra path is opt-in per environment, so "Done" for SAN-1720 does not tell you which path a given environment uses. | `examples/mde/agents.yaml` | Mastra plan |
| F6 | **Retries now belong to OpenBot** (v1.2.24: the Mastra Bot asks its model once). OpenBot re-runs a failed turn; a tool call cut off before its result is left out with a note to check it first. Every write tool must therefore be idempotent and read back a receipt. The existing `request_viewing` (actor + operation + key, request hash) already fits this. | Release v1.2.24; upstream agent-frameworks "Errors and retries" | Mastra plan |
| F7 | `search_rentals` filters by neighbourhood, minimum bedrooms and furnished (each only when given) and, when a maximum price is given, by currency and price; it orders by requested-currency match, then currency, then price, then ID. No text, location or vector ranking exists, and the `vector` extension is not declared (`_cluster/extensions/` has only `pgcrypto`, `uuid-ossp`). "Quiet, near cafés" cannot be honoured yet. | `search_rentals.sql` | Data architecture, discovery plan |
| F8 | No connection budget existed. Upstream v1.2.23 gave a sizing formula and lowered defaults. | Release v1.2.23 | Data architecture |
| F9 | The dev Railway environment has **no separate Postgres service**. `mde-openbot` mounts a 500 MB volume at `/var/lib/postgresql`, which matches the embedded database in `.env.example`. The data plan recommends isolated Postgres; SAN-1758 owns that. | Railway inventory | Data architecture |
| F10 | `mde-mastra` runs **2 replicas in two regions** (`iad`, `us-west2`) while the business pooler host in code is `aws-2-us-east-1`. The west replica pays a cross-country round trip on every database call, and workflow storage (when enabled) must be shared by both. Confirm this is intended. | Railway inventory, `db.ts` | Mastra storage plan |
| F11 | Mastra 1.91.0 and `@mastra/pg` 1.41.1 are waiting in **PR #114** (open, `tests` and `verify` failing on its head). The failure is one test, `scripts/model-lock.test.ts`: `shared/model-lock.json` records the model lock as proven on Core 1.89.0, and the PR pins 1.91.0. It is a stale lock, not a code defect; the lock must be re-proven from a run of that commit (see §10, action 5). The Docker runtime and branded image checks pass. Nothing in 1.91.0 is needed by MDE. | Release notes; check runs | Mastra storage plan |
| F12 | Three tasks cover embeddings: SAN-1765 (retrieval and evaluation, Backlog), SAN-1806 (six tables, Todo) and SAN-1814 (first two tables of 1806, Todo). The split is workable but undocumented. | Linear | Section 7 |
| F13 | `docs/mde/openbot-features.md` gave "upgrade usefulness 96/100" with no method. Removed. | File | Feature catalog |
| F14 | Tenant README formerly repeated v1.2.14; now links to canonical Dockerfile and backend-images.env pins. | `examples/mde/README.md` | Corrected in this PR; preserve links when moving |

## 3. Native capability map

"MDE uses today" is what the code shows, not what is deployed.

| Capability | OpenBot provides | MDE uses today | Gap | Custom build needed? |
| --- | --- | --- | --- | --- |
| Agents and frameworks | Built-in Bot, or any AG-UI agent; managed Mastra harness (`agent-mastra`) | One `ask-mde` agent; managed type is opt-in (F5) | Supervisor and specialist (SAN-1742, Todo) | No: reuse harness; add agents inside it |
| Skills and tools | Skills with tool grants; app tools; per-run tool-call cap of 10 (v1.2.23) | Ten skills; two read tools in Mastra | Viewing, bookings, events, venues, trips tools | Yes, domain tools only |
| MCP and apps | MCP by URL, apps, grants | None configured (`knowledge.yaml`, `channels.yaml` empty) | Business MCP is not needed while Mastra tools exist | No |
| Native PostgreSQL | Product data, audit, credentials, policy, grants, channels, components, work queue | Embedded in `mde-openbot` on dev (F9) | Isolated service, backups, pool budget | No: configuration |
| Users and auth | Better Auth, organizations, roles | Native Google login target; profile service maps issuer + subject to one profile UUID | SAN-1780 (In Progress) owns the pending end-to-end proof | Only the profile mapping |
| Conversations and memory | CopilotKit Intelligence holds threads and memory | Native, nothing custom | SAN-1740 history and recovery proof | No |
| Routines | Native routines and work queue (advisory-lock sweep) | Not used | SAN-1736 | No |
| Files and computer | Per-Bot computer, `object-storage` for artifacts | No buckets in the dev environment | SAN-1774 artifacts | No |
| Channels | Native channels | `channels: []`; WhatsApp has no native transport | SAN-1733; see structure plan §3 | Yes: adapter, after Stripe (SAN-1731) |
| Artifacts and reports | Versioned artifacts in `object-storage`; dashboard renderer | Not enabled | SAN-1774 | No |
| CopilotKit and A2UI | Standard catalog; `render_ui`; maps excluded | Catalog set in `app/src/lib/copilot/a2ui.ts`; Map, Favicon, LinkCard and Citation excluded; custom Breakdown | Installed-catalog audit still pending | Only domain cards |
| Permissions and admin | Action policy, approvals, grants, audit | Rules in `agents.yaml` prompt only | v1.2.25 adds auto-approval: check enabled actions and confirm unavailable writes stay disabled | No |
| Streaming and retries | OpenBot retries, "Retrying in Ns", jittered backoff | `progress-reminder.ts`, `tool-call-index.ts` kept from upstream | F6 | No |
| Deployment and upgrades | Release policy, updater, pins | `scripts/mde-upstream-release.sh`, `mde-check-upgrade-pins.sh` | SAN-1825 | No |

## 4. Storage ownership and connections

```mermaid
flowchart LR
  U[Customer or business user] --> O[OpenBot server]
  O --> P[(Native Postgres: embedded on dev)]
  O --> I[CopilotKit Intelligence: threads and memory]
  O --> S3[(object-storage: artifacts)]
  O -->|AG-UI + service token| M[Mastra x2 replicas]
  M -->|restricted login, TLS, port 5432| B[(Supabase business Postgres)]
  M -.->|only when enabled| W[(Private workflow tables)]
  PR[Profile service] --> B
```

**Rules the code already enforces** (keep them in any change):

- Business login must be `mde_business_login`; the project ref and both allowed hosts are pinned; any URL query is refused; the port must be 5432. The transaction pooler (6543) is deliberately refused in both `db.ts` and `private-workflow-storage.ts`.
- Reads run `set local role mde_rental_reader` inside a transaction.
- Supabase's own guide: direct connection needs IPv6 (or the IPv4 add-on); an IPv4-only host uses the **session** pooler on 5432; transaction mode on 6543 does not support prepared statements. The existing choice matches. Which one Railway reaches is not verified.

**Connection budget** (arithmetic from the v1.2.23 release note; confirm `max_connections` on the real database before relying on it):

| Consumer | Pool | Count | Connections |
| --- | --- | --- | --- |
| OpenBot server, steady state (v1.2.23 or later) | 5 requests + 2 cross-organization + 2 of its own + up to 2 locks | 1 server on dev | 11 |
| OpenBot server, rolling upgrade between v1.2.23-or-later releases | `servers × (2 × (max + systemMax + 2 + lockMax) − 1)` = 1 × (2 × 11 − 1) | 1 server | 21 (42 for two servers) |
| OpenBot server, first step from v1.2.22 (old servers hold 10 + 4 + 2 = 16 each beside 11 new) | 1 × (16 + 11) | 1 server | 27 (54 for two servers) |
| Mastra business pool | 4 per replica | 2 replicas | 8 to Supabase |
| Mastra workflow store (only when enabled) | 4 per replica | 2 replicas | 8: to its own database on the default `dedicated` target, or to the same Supabase project on the `supabase` target |
| Profile service | not measured | 1 | unknown |

Real-world check: before the next OpenBot upgrade, read `show max_connections` on the native database and confirm it is at least the rolling-upgrade figure plus headroom. On Supabase, compare the sum of **every consumer that uses the project** (the business pool, workflow storage when its target is `supabase`, and the Profile service once measured) with the project's pooler and compute limits shown in the dashboard, and also with any per-login limit.

## 5. Mastra and OpenBot releases

Versions now: main pins Core 1.89.0, CLI 1.43.0, `@mastra/pg` 1.40.1, `@ag-ui/mastra` 2.1.0. Latest on npm: Core 1.91.0, `@mastra/pg` 1.41.1, CLI 1.44.1, `@ag-ui/mastra` 2.1.1. Upstream `agent-mastra` declares Core and CLI as `*`, so MDE's own pins decide the runtime.

| Version | Change | MDE benefit | Required change | Risk | Priority | Task |
| --- | --- | --- | --- | --- | --- | --- |
| OpenBot 1.2.23 | Pool defaults 10→5 and 4→2; lock pool max 2; sizing formula | Fewer connections on a small embedded database | None; record the budget (section 4) | Low | P2 | SAN-1825 |
| 1.2.23 | At most 10 tool calls run at once per run | Protects memory when a model fires many calls | Tools must tolerate parallel calls; Mastra business pool is 4 | Low | P2 | SAN-1762 |
| 1.2.23 | Standing instructions reach connected Bots; "Stop here" ends a turn | Cleaner stop for long searches | Test with the stock AG-UI agent | Low | P3 | SAN-1766 |
| 1.2.24 | Mastra Bot asks its model once; OpenBot retries | Single owner of retries | Idempotent write tools (F6) | Medium if a write is not idempotent | **P1** | SAN-1782 |
| 1.2.24 | Looping Bot stopped after 3 warnings; unknown path ids answer 404 | Fewer runaway runs | Check no MDE client relies on 400 for bad ids | Low | P3 | SAN-1825 |
| 1.2.24 | `skin.stylesheet` in `brand.yaml` now applied | MDE can theme without forking | Optional | Low | P3 | SAN-1827 |
| 1.2.25 | External pictures load only after "Show image" | Safer by default; listing photos must come from the trusted MDE media service | Confirm cards still show trusted photos | Medium | P2 | SAN-1768 |
| 1.2.25 | Auto-approval mode | Convenience | Check enabled actions at upgrade. Test each future write before enablement | **High if it skips consent** | **P1** | SAN-1825 (upgrade), SAN-1782 (viewing), SAN-1766 (journey) |
| 1.2.25 | `@ag-ui/mastra` 2.1.1; restricted script/style/network policy for Bot-built pages; recent conversations cached on device | Newer bridge; safer artifacts | Check cached conversations clear on sign-out on a shared device | Medium | P2 | SAN-1825 |
| Mastra 1.91.0 | Desktop accessibility tree, Knowledge importers, Valkey/Redis streams, tracing fixes, evented-run result fix | None needed (MDE uses the default workflow engine, no Knowledge, no Valkey) | Do not bump for its own sake | Low | Defer | SAN-1803 (PR #114) |
| `@mastra/pg` 1.41.1 | Adds a `body_hash` column to Knowledge importer nodes | None; MDE uses only the four workflow tables | Re-prove the model lock (§10, action 5), then run `scripts/mde-mastra-storage-smoke.sh` from PR #114’s candidate checkout with its matching frozen lockfile and confirm the table inventory is still exactly four before accepting PR #114 | Low | P2 | SAN-1807 / SAN-1824 |

Recommendation: take OpenBot v1.2.22 → v1.2.25 as **one** step through the existing updater under SAN-1825 (the upgrade plan has the pipeline). Handle PR #114 separately, after its `tests` failure is understood. Do not change the model during either.

```mermaid
sequenceDiagram
  participant O as OpenBot
  participant M as Mastra tool
  participant D as Supabase RPC
  O->>M: run turn (tool call, idempotency key)
  M->>D: request_viewing(actor token, apartment, time, notes, key)
  Note over D: Server trims the key and derives the request hash from the normalized values
  D-->>M: committed receipt
  Note over O,M: Connection drops before the reply
  O->>M: runs the turn again, cut-off call flagged as check first
  M->>D: same inputs, same key (a changed payload is rejected)
  D-->>M: same receipt, no second lead or showing
  M-->>O: persisted status
```

## 6. Search and pgvector: filter first, rank second

Example: "a quiet two-bedroom in Laureles under COP 3 million near cafés".

| Part of the request | Handled by | Why |
| --- | --- | --- |
| Laureles, COP 3M, 2+ bedrooms | SQL hard filters (exist today) | Exact; must never be dropped |
| "quiet" | Text or vector ranking over descriptions, shown as a text match | No sourced noise data exists; do not state it as fact (SAN-1815 adds sourced neighbourhood notes) |
| "near cafés" | Places lookup on the shortlisted listings (SAN-1787) | No place catalogue or PostGIS in the database |

```mermaid
flowchart TD
  Q[Query] --> F[SQL hard filters: area, price, currency, bedrooms]
  F --> C{Embedding present and current?}
  C -->|Yes| R[Order by distance, then price]
  C -->|No or provider down| P[Order by currency match, currency, price, ID — as today]
  R --> L[Same hard-filter constraints, order may change which ids make the top page]
  P --> L
  L --> M[Places lookup for the top results]
```

Design points, each from the Supabase documentation read today:

1. **Filter before ranking.** Supabase notes that an HNSW scan returns at most `hnsw.ef_search` rows (40 by default) and a selective filter can leave fewer rows than the limit; iterative scans arrive in pgvector 0.8 but are off by default. MDE has about 45 listings (7 Dec audit), so skip the index: filter, then order by exact distance. Add HNSW only after measured latency or recall need (SAN-1814 already says this).
2. **A missing or stale vector must not remove a row.** Use `left join` to the embedding table and `order by distance nulls last`. Stale means the embedding's content hash differs from the hash of the text now on the listing.
3. **Use reciprocal rank fusion only when keyword and vector lists are both wanted.** Supabase's example uses `tsvector` with a GIN index, `websearch_to_tsquery`, a `limit` and `k = 50`. Its sample applies no business filters, so MDE must put the hard filters inside each list. Listings are bilingual; test the text-search configuration on real queries before choosing one.
4. **Match the model and dimension.** SAN-1765 pins provider, model and dimension; store model and content hash with each vector.
5. **Fixed bilingual test set.** Compare SQL-only with hybrid on recorded queries: zero hard-filter violations, no loss of structured results, latency and cost recorded (SAN-1814 criteria).

Proposed shape (not in the repo; SAN-1814 defines the real tables, columns and hash text):

```sql
-- Parameters: p_model text, p_query_vector vector(<dimension pinned by SAN-1765>)
-- The hard filters pick the rows and mirror search_rentals. The vector only reorders them.
select a.id, a.title, a.price_monthly
from public.apartments a
join public.neighborhoods n on n.id = a.neighborhood_id
left join public.listing_embeddings e
  on e.listing_id = a.id
 and e.model = p_model
 -- the indexer writes the same expression when it stores a vector
 and e.content_hash = encode(sha256(convert_to(
       coalesce(a.title, '') || E'\n' || coalesce(a.description, ''), 'UTF8')), 'hex')
where n.slug = 'laureles'
  and a.currency = 'COP' and a.price_monthly <= 3000000
  and a.bedrooms >= 2
order by e.embedding <=> p_query_vector nulls last,
         a.price_monthly asc nulls last, a.id
limit 20;
```

The real function keeps the semantics of `search_rentals`: the currency and price filter apply together and only when a maximum is given; with no budget, listings in the requested currency come first. A missing or stale vector gives a null distance, so the row still appears, after the ranked ones.

## 7. Linear tracker (statuses read 18 Dec)

No percentages: Linear reports status, not progress. "Done" means recorded.

| Priority | Task and exact title | Status | PR | Next action |
| --- | --- | --- | --- | --- |
| P0 | [SAN-1825](https://linear.app/amo100/issue/SAN-1825) upgrade to the compatible OpenBot release | Todo, no blockers; Linear records it as blocking SAN-1827, but the conditional order may start the move first | none yet | Run the updater to v1.2.25 as one step; check F6 using the local SQL probe and test auto-approval against available tools |
| P0 | [SAN-1780](https://linear.app/amo100/issue/SAN-1780) PR B — Secure Ask MDE customer identity and prevent replay | In Progress | #99 | Blocks SAN-1742 and SAN-1782; two-user proof |
| P0 | [SAN-1742](https://linear.app/amo100/issue/SAN-1742) Mastra 04 — Connect one Ask MDE supervisor to specialist agents and native UI | Todo; blocked by 1780, 1720 (Done), 1719 | none | Starts when 1780 lands |
| P0 | [SAN-1762](https://linear.app/amo100/issue/SAN-1762) Mastra 05 — Find real Supabase apartments | In Progress; blocked by 1742 | #78 (conflicts, last updated 10 Dec) | Resolve #78 via SAN-1811; keep writes closed |
| P1 | [SAN-1720](https://linear.app/amo100/issue/SAN-1720) Mastra 01 — Connect the existing native Mastra runtime to Ask MDE on Railway | Done (recorded) | n/a | Independent check of which agent type each environment runs (F5) |
| P1 | [SAN-1803](https://linear.app/amo100/issue/SAN-1803) Mastra 09 — Automatically Update Mastra | Done | #114 open | Re-prove the model lock (one stale test); run the storage smoke |
| P1 | [SAN-1807](https://linear.app/amo100/issue/SAN-1807) MDE Open — Add only the private Mastra storage; [SAN-1824](https://linear.app/amo100/issue/SAN-1824) Mastra 10 — Repair workflow storage and prevent failed upgrades on Railway | Done, Done | n/a | Storage is off by default; enable only for an actor-aware recovery test |
| P1 | [SAN-1827](https://linear.app/amo100/issue/SAN-1827) OpenBot Structure 06 | Blocked by 1825 in Linear | #115 (plans) | Prepare the slices now. Order against SAN-1825 follows the conditional order in the structure plan, and removing the Linear edge is the owner's call; preserve the corrected F14 pin links during the README move |
| P2 | [SAN-1814](https://linear.app/amo100/issue/SAN-1814) MDE Rentals DB 03 — Add pgvector embeddings and reliable rental indexing | Todo | none | Optional, after SQL search; use section 6 |
| P2 | [SAN-1765](https://linear.app/amo100/issue/SAN-1765) Mastra 06 — Find relevant rentals, events and places with accurate AI search | Backlog; blocked by 1761 | none | Owns provider, model, dimension and the evaluation set |
| P2 | [SAN-1806](https://linear.app/amo100/issue/SAN-1806) MDE Open Supabase — Add AI rental search, embeddings, neighborhood intelligence and source evidence (6 tables) | Todo | none | Parent scope of 1814 and 1815 |
| P2 | [SAN-1731](https://linear.app/amo100/issue/SAN-1731) Stripe, then [SAN-1733](https://linear.app/amo100/issue/SAN-1733) WhatsApp | Backlog; 1731 blocks 1733 | none | Stripe first |

**Proposed Linear corrections (not posted; say the word and I will add them as comments):**

1. SAN-1765, SAN-1806 and SAN-1814: add one comment stating the split: 1814 = first two tables and worker contract; 1806 = remaining four tables; 1765 = retrieval, model choice and evaluation. No new task.
2. SAN-1720: ask for the evidence line that names the agent type and image digest used.
3. SAN-1825: add acceptance items for the F6 idempotency check, the [auto-approval check for available tools](openbot-upgrade-plan.md) and the connection-budget check.
4. SAN-1758: add "dev runs embedded Postgres on a 500 MB volume (F9); decide external Postgres and confirm a backup restore".
5. No new tasks are needed.

## 8. Verification commands

Run from the repository root. Focused first, expensive last.

```sh
bun test agent-mastra/src/mastra/index.test.ts agent-mastra/src/mastra/mde-tools.test.ts \
  agent-mastra/src/mastra/private-workflow-storage.test.ts agent-mastra/src/mastra/delegation.test.ts
bash scripts/mde-mastra-storage-smoke.sh          # four-table inventory, restart and resume
bash scripts/mde-mastra-docker-smoke.sh <image>   # built harness, token and routes
bash supabase/probes/run_rental_reads_local.sh    # restricted read role
bash supabase/probes/run_viewing_local.sh         # one lead and one showing per key
bash supabase/probes/run_identity_local.sh        # actor mapping
bash scripts/mde-check-upgrade-pins.sh <verified-manifest.json>  # pins agree with the verified manifest (the path is required)
```

| Needed proof | Evidence that counts |
| --- | --- |
| Installed versions match the plan | `git grep` of pins plus the lockfile; the running digest read from Railway |
| Retry safety | Drop the connection mid-call in a test; same key returns one receipt |
| Auto-approval cannot skip consent | SAN-1825 checks enabled actions and verifies unavailable viewing requests cause no write. SAN-1782 tests approval, denial and retry with the mode on before enabling viewings. |
| Cross-user isolation | Two real sessions; each reads only its own viewings |
| Search never loses valid rows | Provider-failure case returns the same ids as SQL-only |
| Conversation survives a restart | Native history after a server restart |
| 390 px and desktop | Screenshot of every changed customer screen (not needed for docs-only changes) |
| Rollback | Previous image digest and a tested database restore |

## 9. Evidence state by area

| Area | State | Basis |
| --- | --- | --- |
| Native/business database separation | Verified in code | Pinned hosts, roles and ports; separate ledgers |
| Business schema and read RPCs | Verified in code | `supabase/schemas`, probes |
| Viewing transaction | Verified in code (SQL only; no tool calls it) | F4 |
| Customer identity end to end | Unproven | SAN-1780 In Progress |
| Mastra on Railway | Recorded in Linear only | SAN-1720 Done; agent type unconfirmed |
| Workflow recovery | Verified in code (disposable test only); unproven on Railway | Storage smoke; storage off by default |
| pgvector | Hosted installation unverified; no source declaration observed | F7 |
| Dashboards, Stripe, WhatsApp, routines | Verified in code: not started | Linear Backlog/Todo |
| Native Postgres on Railway | Observed (read-only inventory); backup unproven | F9 |

## 10. Five highest-value next actions

1. Run the OpenBot v1.2.22 → v1.2.25 step under SAN-1825, with the SQL idempotency probe, auto-approval checks for available tools and connection-budget evidence. Its order against the SAN-1827 structure move follows the conditional sequence in the [upgrade plan](openbot-upgrade-plan.md) and the [structure plan](openbot-structure-plan.md).
2. Land SAN-1780, then SAN-1742, so the first real business tool call is possible.
3. Register the existing `request_viewing` behind a consent step (SAN-1782) and run the two-user denial test.
4. Decide external Postgres for the native database and prove one backup restore (SAN-1758).
5. PR #114's only failing test is the model-lock check (lock proven on Core 1.89.0, PR pins 1.91.0). A maintainer re-proves the lock with live model keys (`bun scripts/model-compat.ts --live …`, then `… lock …`, per `docs/releasing.md`); accept the PR only after that and the storage smoke pass.

## 11. References

- [OpenBot architecture](https://github.com/CopilotKit/OpenBot/blob/main/docs/architecture.md) · [agent frameworks: errors and retries](https://github.com/CopilotKit/OpenBot/blob/main/docs/agent-frameworks.md#errors-and-retries)
- OpenBot releases [v1.2.23](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.23), [v1.2.24](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.24), [v1.2.25](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.25)
- [Mastra core 1.91.0](https://github.com/mastra-ai/mastra/releases/tag/%40mastra/core%401.91.0)
- Supabase: [connecting to Postgres](https://supabase.com/docs/guides/database/connecting-to-postgres) · [row level security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [HNSW indexes](https://supabase.com/docs/guides/ai/vector-indexes/hnsw-indexes) · [hybrid search](https://supabase.com/docs/guides/ai/hybrid-search)
