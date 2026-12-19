# MDE OpenBot structure plan

[Back to platform hub](README.md) · [MDE index](../README.md) · [Upgrade plan](openbot-upgrade-plan.md) · Linear: [SAN-1827 Structure 06](https://linear.app/amo100/issue/SAN-1827)

**Status:** planning document, 18 December 2026. It changes no code, tenant file, image or database.
Linear owns live status. Source pins and deployed-revision evidence own versions. This page owns the
*reasoning* about structure: the best overall setup, where each kind of work belongs, and what to
improve in SAN-1827. Upgrading is a separate document: the [upgrade plan](openbot-upgrade-plan.md).

## 1. The answer in one page

**Best overall setup for MDE:** keep exactly what OpenBot recommends, and make the boundaries
visible in the folder layout.

| Layer | Use this | Why |
| --- | --- | --- |
| Workspace, sign-in, chats, skills, approvals, routines | **Native OpenBot** (React/Vite app + Hono server, pinned image) | Upgrades arrive from upstream. Anything custom must be re-applied at every upgrade. |
| Chat UI, generative UI, tool cards | **CopilotKit v2 + AG-UI** already inside OpenBot (`@copilotkit/react-core` 1.92.0) | One runtime. No second CopilotKit. |
| Agent execution, business tools, workflows | **One private Mastra service** connected as a Bot over AG-UI (`@ag-ui/mastra`) | This is OpenBot's documented path for a Mastra agent. |
| Business records, roles, RLS, search, transactions | **MDE Supabase** (Postgres; pgvector is proposed in SAN-1814, not installed today) behind scoped RPCs | Separate from OpenBot's own operational database. |
| Threads, replay, personal memory | **CopilotKit Intelligence** (memory only if the deployment is entitled) | OpenBot's own tables are the fallback. |
| WhatsApp, Stripe | **Thin server adapters only where OpenBot has no native support** | Webhooks need signature checks and once-only effects. |

**What OpenBot itself recommends** (from the [docs index](https://github.com/CopilotKit/OpenBot/tree/main/docs),
[architecture](https://github.com/CopilotKit/OpenBot/blob/main/docs/architecture.md),
[agent frameworks](https://github.com/CopilotKit/OpenBot/blob/main/docs/agent-frameworks.md) and
[agent-mastra](https://github.com/CopilotKit/OpenBot/tree/main/agent-mastra)):

1. **Configure before you code.** A tenant package (`brand.yaml`, `agents.yaml`, `channels.yaml`,
   `model.yaml`, `knowledge.yaml`, optional `skills.yaml`) selected by `TENANT_PACKAGE_DIR`.
   Secrets stay in the credential vault and are referenced by id, never written in YAML.
2. **Connect your own agent as a Bot.** Any AG-UI agent connects. For Mastra, use `@ag-ui/mastra`
   2.1.0 or later, add the run-guidance processor so the Bot's role reaches the model, and give
   OpenBot a trusted path (`AG_UI_TRUSTED_INGRESS=true` on an instance only OpenBot can reach, or a
   token). Run a public and a private instance separately if both are needed.
3. **Components are frontend tools.** Compiled components live in `app/src/components/gallery/`;
   every call asks the server whether the component exists, is published and is allowed for that Bot.
4. **Apps (MCP) are admin-governed; skills are reusable instructions.** A skill never grants access.
5. **Memory** lives in Intelligence when entitled, in OpenBot tables otherwise, and only what the
   person reviewed reaches a Bot.
6. **Keep upstream integration separate from deployment.** Integrate a release into source first,
   then deploy an accepted release ([upstream upgrades](../../upstream-upgrades.md)).
7. **Server decides.** Roles, membership, approvals and audit are enforced on the server, not by
   page code or prompts.

**Upgrade verdict:** Prepare SAN-1827 on the verified current version while SAN-1825 checks security urgency and prepares the existing updater. Test both the current-version structure and v1.2.25 on the new structure in isolated worktrees. Prefer structure first only if both pass without delaying security fixes; otherwise upgrade existing paths first, then rebase the move. Record decision and rollback evidence in SAN-1826. Separate implementation changes; no unconditional dependency.

## 2. Evidence snapshot

| Item | Observed | Source |
| --- | --- | --- |
| MDE tenant README | Links to canonical Dockerfile and backend-images.env pins | `examples/mde/README.md` |
| Tenant model | OpenAI `gpt-6-luna` | `examples/mde/model.yaml` |
| Channels | `channels: []` — none seeded | `examples/mde/channels.yaml` |
| Business database | 12 public + 4 private-schema tables, 17 migrations, pgvector available but **not installed**, no embeddings table | `supabase/`, SAN-1827 |
| PR states | Rechecked on GitHub 18 Dec: #47, #87, #95, #99, #108 and #114 are open and unmerged; #112 and #113 are merged. Recheck before every rebase. | GitHub |
| Railway revisions | Taken from SAN-1827 (18 Dec). **Not re-queried for this page.** | Linear |

Version facts (OpenBot, CopilotKit, Mastra) are in the [upgrade plan](openbot-upgrade-plan.md#2-evidence-snapshot).

## 3. Today's architecture and the target

```mermaid
flowchart TD
    B["Browser or mobile"] --> I["Same-origin ingress"]
    I -->|"Workspace"| O["OpenBot server and web app"]
    I -->|"POST /mde/business/profile only"| P["Private Profile service"]
    O --> T["Intelligence: threads, replay, memory"]
    O --> N["Operational PostgreSQL: users, audit, policy"]
    O -->|"Authenticated AG-UI bridge"| M["Private Mastra: Ask MDE"]
    M --> W["Private workflow checkpoints"]
    M -->|"Scoped RPC only"| S["MDE Supabase business data"]
    P -->|"Verified issuer and subject"| S
    X1["WhatsApp webhook adapter, proposed"] --> O
    X2["Stripe webhook adapter, proposed"] --> S
```

Three kinds of data stay apart: **operational** (OpenBot Postgres), **conversation** (Intelligence)
and **business** (MDE Supabase). A page, a tool and the AI all reach business data through the
same scoped database functions.

### Boundary rules that never move

```mermaid
flowchart LR
    subgraph Public["Reachable from the internet"]
        O["OpenBot"]
        I["Ingress"]
        WA["WhatsApp adapter, proposed"]
        ST["Stripe adapter, proposed"]
    end
    subgraph Private["Private network only"]
        M["Mastra"]
        P["Profile"]
        W["Workflow state"]
    end
    subgraph Data["Data"]
        N["OpenBot Postgres"]
        S["MDE Supabase"]
    end
    O --> M
    I --> P
    M --> S
    P --> S
    WA --> O
    ST --> S
    O --> N
    M --> W
```

- Mastra and Profile have **no public address**. The ingress allows one exact route to Profile.
- Nothing sends the browser a database key, and no tool is a generic SQL proxy.
- Webhooks verify a signature, store the message or event id, and cause **one** business effect.

## 4. Where to add each kind of work

Legend: **exists** = path is in `main` today. **proposed** = SAN-1827 or this plan suggests it; create
it only when the owning feature needs it (no empty scaffolding).

```mermaid
flowchart TD
    N["New work"] --> Q1{"Can native OpenBot or tenant config do it?"}
    Q1 -->|Yes| C["Configure the tenant: examples/mde today, config/mde after SAN-1827"]
    Q1 -->|No| Q2{"A screen?"}
    Q2 -->|Yes| U["app/src/routes and components"]
    Q2 -->|No| Q3{"AI behaviour or tool?"}
    Q3 -->|Yes| A["agent-mastra/src/mastra/mde"]
    Q3 -->|No| Q4{"Business data or rule?"}
    Q4 -->|Yes| D["supabase/schemas then reviewed migration"]
    Q4 -->|No| Q5{"Outside call into MDE?"}
    Q5 -->|Yes| X["services/integrations"]
    Q5 -->|No| R["Ask the owner. Do not guess."]
```

### 4.1 Pages, discovery and dashboards

| Need | Where | Reuse | Real example |
| --- | --- | --- | --- |
| A new **discovery domain** (restaurants, explore) | Register in `app/src/lib/mde/discovery-domains.ts` (**exists**); route in `app/src/routes/_authed/_app/` (**exists**, `rentals.tsx`, `events.tsx`) | `discovery-route.tsx`, `DiscoveryPage.tsx`, `use-discovery-results.ts` | Add "Restaurants": one registry entry, one thin route, one data reader. No new page shell. |
| Results, filters, compare, map | `app/src/components/discovery/` and `app/src/components/maps/` (**exist**) | One `RecordRef` from `discovery-contract.ts` for card, pin and detail | A pin and a card for the same Laureles flat must carry the same id and price. |
| Detail panel, page parts | `app/src/components/layout/` (**exists**) | `PageShell`, `DetailPanel` | Side-by-side chat + map + detail (SAN-1778). |
| **Role dashboards** (customer, broker, organizer, partner) | Routes `app/src/routes/_authed/_app/<role>.tsx` (**proposed**); screens `app/src/components/mde/workspaces/` (**proposed**; `components/mde/` **exists** with `profile-sync.tsx`) | `PageShell`, typed queries | Broker sees assigned viewings; organizer sees ticket totals. Numbers load on first paint without AI. |
| **Admin** records | `app/src/routes/_authed/admin/mde/` (**proposed**) beside native `admin/` (**exists**) | Native admin shell | Super Admin edits listing owners. Role check and audit on the server. |
| **Saved reports** and shareable dashboards | Native artifacts: `app/src/components/artifacts/kinds/dashboard.tsx`, `shared/artifacts/dashboard-data.ts` (**exist**); enabling is SAN-1774 | Artifact lifecycle, sharing, comments | "Monthly viewings report" saved and shared with a team. |
| **Generated UI** in chat | `app/src/lib/copilot/a2ui.ts` catalog, gallery in `app/src/components/gallery/` (**exist**) | A2UI `EntityCard`, `Table`, charts; MDE map tool `app/src/lib/copilot/mde-rental-map-tool.tsx` | Rental results as cards plus a table, then **Show map**. |
| Data fetching | `app/src/lib/<domain>/queries.ts` and `mutations.ts` (**proposed pattern**) | Generated API client; `app/src/lib/client.ts` | Cache key = caller + role + workspace + domain + filters. Clear on sign-out or role change. |

**Rule of thumb:** a dashboard has two layers. The *live layer* (typed queries, role-scoped, always
works) is a route. The *saved layer* (a snapshot someone shares) is an artifact. Never make the
live numbers depend on the AI being available.

**Dashboard owners.** Route names are proposals until checked against the TanStack Router tree.

| Dashboard | Proposed route | Linear owner |
| --- | --- | --- |
| My MDE (customer account) | `my-mde.tsx` (not `account`: that is already the screen-guide topic for `_authed/settings/index.tsx`) | SAN-1726 |
| Broker CRM | `broker.tsx` | SAN-1728 |
| Listing editor | nested under the broker route | SAN-1769 (child of SAN-1728) |
| Event organizer | `organizer.tsx` | SAN-1770 |
| Venue partner | `partner.tsx` | SAN-1773 |
| Super Admin records | `admin/mde/` | the domain owners above |

SAN-1772 is the parent epic for the first four rows.

**Every new route needs a guide entry.** Each route file under `app/src/routes` must be listed in `app/src/routes/-screen-guide.json` (a screen with its guide topic, a page of one, an old address, or not a screen, with why), or `app/tests/screen-guide-routes.test.ts` fails CI. A new screen also needs its passage under `docs/` and its entry in the server's screen guide in the same sitting (AGENTS.md: a Bot must be able to explain every screen). Each new job in the guide also needs an OpenBot tool, built in the server's PR, or must be marked by hand for one of the guide's fixed reasons; a job marked "not yet" fails the server test. Plan these steps into each dashboard task.

**Samples first, real reads next.** `DiscoveryPage.tsx` shows a "Sample data, not real listings" badge for
domains that still use labelled development samples (Rentals and Events today). Swap a sample for a
real read only when its feature owner provides an authorized one. The manual filter page and Ask MDE
must call the **same** database function (`search_rentals`), so a customer sees the same result either way.

**Check the component catalog before writing a component.** Map each screen need to a component that
the installed catalog (`app/src/lib/copilot/a2ui.ts` and the gallery) already offers. Mark each as
*exists* or *missing* in the PR. The standard Map is excluded in MDE: keep the Google Maps renderer.
CopilotKit's docs and the A2UI playground list far more components than MDE necessarily installs, so
never treat the playground as proof that a component is available.

### 4.2 Agents and workflows

| Need | Where | Rule |
| --- | --- | --- |
| The assistant | One bot `ask-mde` in `config/mde/agents.yaml` (**proposed path**; `examples/mde/agents.yaml` today) with ten skills in `skills.yaml` | A skill describes *use*; server grants control *access*. A saved preference never authorizes an action. |
| Agent registration | `agent-mastra/src/mastra/index.ts` (**exists**) | Keep the one managed receiver. Verify role and tool guidance once per run and after a tool continuation. |
| Tools | `agent-mastra/src/mastra/mde-tools.ts`, `rental-contract.ts` (**exist**); future `agent-mastra/src/mastra/mde/<domain>/tools.ts` (**proposed**) | One tool = one scoped database function. Return typed results and receipts. |
| Specialist agents | `agent-mastra/src/mastra/mde/<domain>/agent.ts` (**proposed**) | Add only when measured results show delegation helps (SAN-1742). `delegation.test.ts` already exists. |
| Multi-step workflows | `agent-mastra/src/mastra/mde/<domain>/workflows/` (**proposed**) | Use a plain tool for search or details. A workflow is for steps that must pause, resume or retry. Checkpoints (`private-workflow-storage.ts`, **exists**) are for recovery, never proof of a booking. Reauthorize on resume and read the business receipt before retrying. |
| Approvals and consent | Explicit approval flow **plus** server-side consent verification | Native cards cover OpenBot-owned tools only. For remote Mastra-owned tools SAN-1782 must prove an explicit AG-UI approval step or expose an OpenBot-owned action before registration; see [companion plan](copilotkit-patterns-for-mde.md). The card is where the person says yes; it is not the security boundary. Before any write RPC (for example `request_viewing`), the trusted server must verify consent bound to the verified actor, the operation, **all** write inputs and the stable idempotency key, and reject any mismatch. A user or model confirmation alone is not enough. Today `mde-tools.ts` keeps private tools unregistered until verified actor and consent transport are proven. See [registry](../../../agent-mastra/src/mastra/mde-tools.ts) and [RPC](../../../supabase/schemas/mde_private/functions/request_viewing.sql). The RPC verifies actor and idempotency, not the proposed consent transport. SAN-1782 must prove missing, denied and mismatched consent causes no writes. User consent is not a business approval gate. |

```mermaid
flowchart TD
    S["Customer question"] --> K{"What kind?"}
    K -->|"Look up or compare"| T["Tool: search or details RPC"]
    K -->|"One write"| W1["Explicit approval and verified server consent"]
    K -->|"Many steps, can pause"| WF["Workflow with checkpoints"]
    T --> V["Typed result"]
    W1 --> R["Business receipt"]
    WF --> R
    R --> RB["Read saved status back"]
    V --> UI["Cards, table, map"]
    RB --> UI
```

### 4.3 Supabase (business data)

| Need | Where | Rule |
| --- | --- | --- |
| Tables | `supabase/schemas/public/tables/` (**exists**) | Edit the declaration first. |
| Business functions (search, viewings) | `supabase/schemas/mde_private/functions/` (**exists**: `search_rentals.sql`, `get_rental_details.sql`, `request_viewing.sql`, `list_my_viewings.sql`) | One owner per action, shared by the page and the AI. |
| Roles, resolvers | `supabase/schemas/_custom/` (**exists**) | Keep the documented ownership order. |
| Migrations | `supabase/migrations/` (**exists**) | Generate with `bash supabase/probes/run_supabase_rebuild_local.sh --generate add_feature_name` (replace the example name). Never edit an applied migration. Never run OpenBot migrations here. |
| Tests | `supabase/probes/` (**exists**) | Allow and deny for two users, with RLS. |
| Embeddings | `supabase/schemas/public/tables/listing_embeddings.sql`, `embedding_jobs.sql` (**proposed**, SAN-1814) | See §5.1. |

Moving files needs **no** migration.

### 4.4 Integrations (WhatsApp, Stripe)

| Need | Where | Rule |
| --- | --- | --- |
| WhatsApp | First check what the pinned release supports natively. `examples/mde/channels.yaml` seeds none; the OpenBot docs I reviewed describe SMS through Twilio delivery, **no WhatsApp transport** in OpenBot itself. CopilotKit's separate Channels SDK does have a *direct* WhatsApp adapter (`@copilotkit/channels` 0.11.0, read 18 Dec): it needs a `CopilotRuntime`, and your own process owns delivery, retry and durability. Its managed WhatsApp channel is early access. Compare it with a thin adapter before building, and apply the repository's "nothing pre-release" bar. If nothing fits: `services/integrations/whatsapp/` (**proposed**) | Verify challenge and signature. Store message ids. Process in order. Respect STOP. Private actions need a verified account link. Reuse Ask MDE and its tools. |
| Stripe | Find existing checkout and webhook owners first. Open-mde has no checkout, order or ticket code today (SAN-1731 says the same of the schema); the "existing" checkout is the legacy `mdeai` app, a contract reference only. Only missing code: `services/integrations/stripe/` (**proposed**) | Server-side price, stock and currency. Idempotent Checkout requests. Raw signed webhooks. Fulfil only after verified payment. Deduplicate event **and** order. A redirect never issues a ticket. |

Connectors from brokers such as Composio or Arcade can expose Stripe actions to a Bot, but
payment *fulfilment* must stay a server webhook, never a Bot tool.

## 5. Improvements to the setup

Ordered by value. Each is small and uses something that already exists.

### 5.1 pgvector the safe way (SAN-1814)

OpenBot's own Postgres already ships `vector` for its needs. The **business** Supabase does not have
it installed. Do not conflate them.

```mermaid
sequenceDiagram
    participant U as Customer
    participant T as Search tool or page
    participant R as Search RPC
    participant V as Vector ranking
    U->>T: "Two bedrooms in Laureles under COP 3M"
    T->>R: filters plus text
    R->>R: Authorized records, price, currency, bedrooms
    R->>V: Rank the matches semantically
    alt Index empty, stale or failed
        V-->>R: Nothing usable
        R-->>T: Original SQL order
    else Ranked
        V-->>R: Ranked ids
        R-->>T: Ranked records
    end
    T-->>U: Cards and map pins, same ids
```

Checklist: record `embedding_model`, `dimensions` and `content_hash` per row; one model and
dimension for the whole table; use the index operator that matches the distance you query; RLS and
caller grants on both new tables; check the hosted pgvector version for iterative index scans
(filtered searches can lose recall without them); never let the embedding job read data the caller
may not see. The legacy rule stands: verify model and dimensions before reusing old embeddings.

### 5.2 Structured preferences versus memory

Two different things: **Memory** (conversational, reviewed by the person, held in Intelligence if
entitled) and **saved preferences** (budget, neighbourhood, favourites: explicit, editable, RLS
protected, used to rank search). Keep preferences in Supabase (SAN-1812) and verify memory
entitlement before assuming where memory lives, as SAN-1827 says.

### 5.3 Payments and WhatsApp: one owner each

Linear shows many overlapping tasks inherited from the earlier app: Stripe — SAN-1731, 1240, 1264,
1262, 526, 1242, 1263, 974, 116, 178 under several parents; WhatsApp — SAN-1733 and the SAN-1442
epic (SAN-1509 to SAN-1519). Before building either adapter, name **one** module owner and mark the
rest "superseded by" or "inputs to" it. This avoids two webhook handlers.

Order comes from Linear, not preference: SAN-1733 (WhatsApp) is **blocked by** SAN-1731 (Stripe), SAN-1727 (rentals) and SAN-1732 (restaurants and venues), and SAN-1731 is blocked by SAN-1729 (events). The two *modules* stay independent (separate adapters, separate webhooks), but Stripe lands first.

```mermaid
sequenceDiagram
    participant St as Stripe
    participant H as Webhook handler
    participant DB as Supabase
    participant A as Ask MDE or page
    St->>H: Signed event
    H->>H: Verify raw signature
    H->>DB: Begin transaction and reserve event id
    alt Already fulfilled
        DB-->>H: Duplicate, no effect
    else New and paid and matched
        H->>DB: Fulfil each unit once
        DB-->>H: Receipt
    else Transient mismatch or not yet payable
        H->>DB: Roll back reservation; retry transient failures
    else Permanently invalid event
        H->>DB: Commit terminal non-fulfilment outcome
    end
    Note over H,DB: Commit event and fulfilment atomically; on failure roll back both and retry the event. No committed received-only state is assumed. See the events plan, step 5.2.
    A->>DB: Read back current status
    DB-->>A: Confirmed record
```

### 5.4 Observability and cost

Open tasks (SAN-1767 detect AI errors and rising cost, SAN-856 request cost and failures) matter
more once Mastra, pgvector and webhooks are live. Log one correlation id from the page or WhatsApp
message through the tool call to the database receipt.

## 6. Review of SAN-1827

### 6.1 What it gets right

- Moves *files*, not behaviour: no framework bump, schema redesign or connector activation.
- Four independently buildable images, each with its own check (R1 to R5).
- Keeps Profile and Mastra private and preserves the ingress allow-list.
- Proposes folders only when a feature needs them. Reuses the upstream updater.

### 6.2 Gaps and suggested changes

| # | Finding | Suggested change |
| --- | --- | --- |
| 1 | **The release it waits for now exists.** v1.2.25 is published. | Start both preflights now. The owner's conditional order replaces the fixed sequence. Linear still records SAN-1825 as blocking SAN-1827, so removing that edge is a project-owner decision in Linear. |
| 2 | **The issue's `git grep` returns 95 files (25 docs), and not every hit is real.** Real MDE consumers include `scripts/ci-changes.ts` (hard-coded `examples/mde/agents.yaml`, `examples/mde/rentals/**`, `examples/mde/data/**`), `.github/workflows/mde-tenant.yml` (pin check reads `examples/mde/Dockerfile`), `agent-mastra/Dockerfile` (copies `examples/mde/agents.yaml` and `examples/mde/rentals`), `.env.example`, `.claude/skills/*`, `.opencodereview/rule.json`, `prompt.txt`, `scripts/mde-*`, `tests/mde-*` and the docs. False positives: `agents.yaml` also matches the unrelated OpenAPI file `api/openapi/agents.yaml`; `TENANT_PACKAGE_DIR` appears generically in `app/scripts/build-cache.ts`, `scripts/generate-app-config.ts`, `desktop/src-tauri/src/env.rs` and the launcher contract (which point at `examples/personal`). | Put the full `git grep` output in the PR as the inventory and tag every hit *MDE-specific* (edit) or *upstream-generic* (leave). Tighten the pattern to `examples/mde` plus `agents\.yaml` only inside MDE files so the list is reviewable. |
| 3 | **Shared upstream files change.** `scripts/ci-changes.ts` is upstream-shared; edits there can conflict with the updater. | Keep that edit to path strings only. Run the updater dry run after the move to prove it still applies. |
| 4 | **"Pure move" is asserted, not proved.** | Build the image before and after. Compare the tenant package contents byte for byte (`/app/config/mde` against the old path) and the web asset manifest (same file set, sizes and content hashes). This app builds with Vite 8, which uses Rolldown (`rolldownOptions` in `app/vite.config.ts`), so check the pinned bundler's behaviour empirically instead of assuming a pure move leaves hashes unchanged. Explain any hash that differs (an embedded path or build stamp) instead of failing on it automatically. Attach the diff. |
| 5 | **One big PR is hard to roll back.** | Four independently reversible slices: (a) `config/mde` + `deploy/mde`, (b) `services/profile` + `deploy/ingress`, (c) Mastra rental module, (d) `docs/mde/file-structure.md`. Keep each as its own commit set with its own CI and rollback evidence, published to SAN-1827's single primary PR (AGENTS.md: avoid competing PRs). Open a separate PR only for a slice that is an independent prerequisite or a reviewed migration. Only a, b and c change an image, so only they need their own Railway watch-path stage. |
| 6 | **Open PRs touch the same paths.** | See §6.3. |
| 7 | **Old path can creep back.** | After the move, add a small CI check that fails if `examples/mde` appears in **code, build and CI files only** (Dockerfiles, `scripts/`, `.github/`, `agent-mastra/`, `app/`, `tests/`). Leave docs out of it, because `docs/mde/file-structure.md` and rollback notes must name the old paths. Keep `examples/fintech` and other upstream examples untouched. |
| 8 | **Rental module has two consumers.** `examples/mde/rentals/db.ts` is imported by the Mastra tools, tests and CI filters. | Move into `agent-mastra/src/mastra/mde/rentals/db.ts`, update the Mastra Dockerfile `COPY` lines (today it copies from `examples/mde`), and keep a single implementation. Update every importer first: `agent-mastra/src/mastra/mde-tools.ts`, `rental-contract.ts` and their tests, and the root `tests/mde-rentals-*.test.ts` files. Update the `mde_mastra_docker` matcher in `scripts/ci-changes.ts` (it watches `examples/mde/rentals/**`). Test the Mastra bundle *before* removing the old inputs. |
| 9 | **Rollback is stated but not scripted.** | Record, per service: previous image digest, previous Dockerfile path, previous watch paths, previous tenant variable. Rehearse on isolated storage. Never reseed to repair. |
| 10 | **Docs inherit stale facts.** | Fold the [version clean-up](openbot-upgrade-plan.md#3-keep-version-facts-in-one-place) into the move: update `examples/mde/README.md` (becomes `config/mde/README.md`), `docs/mde/railway.md` service table, `docs/mde/deployment.md`. |

### 6.3 Order of work around open PRs

Open PRs named in SAN-1827 (rechecked on GitHub 18 Dec, all still open): #47 discovery, #87 profile routing,
#99 identity and replay, #108 viewings, #95 replay and cards, #114 Mastra dependencies.

```mermaid
flowchart TD
 A[Baseline] --> B[Structure candidate]
 A --> C[Release and security review]
 B --> D[Test both versions on new paths]
 C --> D
 D --> E{Pass without security delay?}
 E -->|Yes| F[Structure then upgrade]
 E -->|No| G[Upgrade then structure]
 F --> H[Verify each deployment]
 G --> H
```

Coordinate overlapping PRs in separate worktrees. Verify all path consumers, four images, updater, watch filters and rollback; compare the sibling [ipix-open](https://github.com/amoai-tech/ipix-open) repository's layout and centralize supported path inputs. Focused tests precede required CI. Keep one canonical tenant, preserve data and identity, and test #114 independently. Recommended, not required: if #114 lands first, rebase the Mastra rental slice after it so the lockfile is not rebased twice.

### 6.4 Target folder layout after SAN-1827

```mermaid
flowchart LR
    subgraph Before["Before"]
        E1["examples/mde: tenant YAML, Dockerfile, prepare-web, rentals, Profile, ingress"]
    end
    subgraph After["After"]
        C1["config/mde: tenant YAML, prompts, assets"]
        D1["deploy/mde: OpenBot Dockerfile, prepare-web"]
        S1["services/profile: Profile server, Dockerfile, notes"]
        D2["deploy/ingress: Caddyfile, Dockerfile, entrypoint"]
        M1["agent-mastra/src/mastra/mde/rentals: db.ts"]
    end
    E1 --> C1
    E1 --> D1
    E1 --> S1
    E1 --> D2
    E1 --> M1
```

## 7. Suggested delivery order for features

Dependency-first, using existing Linear owners. No new tasks are needed unless a gap in §6.2 is accepted.

| Step | Work | Owner |
| --- | --- | --- |
| 1 | Shared discovery contract: validated records, order, selection. Replace the labelled development samples on Rentals and Events with authorized reads; the page and Ask MDE call the same RPC | SAN-1725, SAN-1762 |
| 2 | Chat + map + detail workspace | SAN-1778 |
| 3 | Viewing records through Ask MDE and the page, one transaction owner | SAN-1781, SAN-1782, SAN-1783 |
| 4 | **Optional:** pgvector ranking after SQL search works (steps 1 to 3). SAN-1814 has no blocking edge, so it can run in parallel, but never delays the first real journey | SAN-1814 |
| 5 | Chats and workflows recoverable; one supervisor with specialists | SAN-1740, SAN-1742 |
| 6 | Role dashboards and admin pages | SAN-1772 and children |
| 7 | Artifacts and saved reports | SAN-1774 |
| 8 | Stripe tickets first (after SAN-1729), then WhatsApp (blocked by SAN-1731, 1727 and 1732 in Linear); each one module | SAN-1731, SAN-1733 |
| 9 | Observability and cost: **start with step 1** (one correlation id on the first real journey), then extend per feature | SAN-1767, SAN-856 |

## 8. Document plan

One new guide is required by SAN-1827. Everything else is a small update to the document that
already owns the topic, so there is no second copy to drift.

```mermaid
flowchart TD
    P["This plan: platform/openbot-structure-plan.md"] --> F["NEW file-structure.md: placement guide, SAN-1827 items 3 to 5"]
    F --> T["config/mde/README.md: tenant notes after the move"]
    F --> RW["railway.md: service table paths"]
    F --> PL["plan/business: dashboards and role pages"]
    F --> D1["plan/01-discovery.md: discovery domains and data flow"]
    F --> MP["mastra-plan.md: agents, tools, workflows locations"]
    F --> DB["data/supabase-implementation-plan.md: embeddings tables"]
    F --> AU["plan/automation: WhatsApp adapter placement"]
    F --> EV["plan/events/05: Stripe adapter placement"]
```

| Document | Action | When |
| --- | --- | --- |
| `docs/mde/platform/openbot-structure-plan.md` | **This page.** Linked from the platform hub and MDE index. | Now |
| `docs/mde/file-structure.md` | **Create.** Old-to-new path map, callers, builds, tests, Railway filters, rollback (SAN-1827 item 1.1); the placement tables from §4 (items 3 to 5); layout diagram from §6.4. | In SAN-1827 slice d |
| `config/mde/README.md` | Move and refresh `examples/mde/README.md`; remove version prose, link to the pin files. | With the tenant move |
| `docs/mde/railway.md` | Update Dockerfile paths and watch paths. | With each service cutover |
| `docs/mde/deployment.md` | Add the repeatable upgrade and rollback steps from the [upgrade plan](openbot-upgrade-plan.md). | With SAN-1825 |
| `docs/mde/plan/01-discovery.md` | Point to the discovery domain registry and shared RPC; keep wireframes there. | When SAN-1778 starts |
| `docs/mde/mastra-plan.md` | Point to agent, tool and workflow locations. | When the first domain module is added |
| `docs/mde/data/supabase-implementation-plan.md` | Point to the optional embeddings tables (SAN-1814). | When SAN-1814 starts |
| Topic plans in the diagram | Add one short "where it lives" paragraph each, pointing to `file-structure.md`. | When each feature starts |

**One placement guide.** `docs/mde/file-structure.md` (SAN-1827) becomes the only place that says where code lives. The tables in §4 of this page are an interim copy: when the guide lands, cut §4 down to a link so the two cannot drift.

Doc rules to keep: no credential values, personal data or private transcripts; link to upstream
docs rather than copy them; Linear holds status; docs-only changes need no browser run, but the
link check and Mermaid rendering must pass. Upgrade documents are in the [upgrade plan](openbot-upgrade-plan.md#8-document-plan).

## 9. Risks and what is not verified

- **Not re-queried for this page:** live Railway routing and revisions, Supabase metadata and CI
  results. They come from SAN-1827 (18 December). PR states and the Linear edges used here were
  rechecked on 18 December and must be rechecked again before work starts.
- **Installed A2UI catalog not audited.** The playground lists 69 standard components plus 52 of its
  own and 3 macros (read 18 Dec), but that is a reference catalog, not proof the installed MDE
  runtime offers each one. Audit `app/src/lib/copilot/a2ui.ts` before writing a custom component.
- **WhatsApp:** the local OpenBot docs mirror (v1.2.22 era) shows no WhatsApp transport, only SMS
  through Twilio. CopilotKit's Channels SDK has a direct WhatsApp adapter at 0.11.0 (pre-1.0). Recheck
  both against v1.2.25 and decide before writing an adapter.
- **Updater assumptions:** whether `scripts/integrate-upstream.ts` assumes `examples/mde` was not
  inspected. Do it in the SAN-1827 inventory.
- **Sample data:** Rentals and Events pages show labelled development samples. Never count a sample or
  a checkpoint as a live receipt.

## 10. References

- OpenBot: [docs index](https://github.com/CopilotKit/OpenBot/tree/main/docs) ·
  [architecture](https://github.com/CopilotKit/OpenBot/blob/main/docs/architecture.md) ·
  [agent frameworks](https://github.com/CopilotKit/OpenBot/blob/main/docs/agent-frameworks.md) ·
  [agent-mastra](https://github.com/CopilotKit/OpenBot/tree/main/agent-mastra) ·
  [releases](https://github.com/CopilotKit/OpenBot/releases) ·
  [upstream upgrades](https://github.com/CopilotKit/OpenBot/blob/main/docs/upstream-upgrades.md)
- MDE: [agent rules](../agent-rules.md) · [Mastra plan](../mastra-plan.md) ·
  [Railway](../railway.md) · [deployment](../deployment.md) · [capability catalog](../openbot-features.md) ·
  [Supabase workflow](../../../supabase/README.md)
- Linear: [SAN-1827](https://linear.app/amo100/issue/SAN-1827) · [SAN-1826](https://linear.app/amo100/issue/SAN-1826) ·
  [SAN-1825](https://linear.app/amo100/issue/SAN-1825) · [SAN-1814](https://linear.app/amo100/issue/SAN-1814) ·
  [SAN-1772](https://linear.app/amo100/issue/SAN-1772) · [SAN-1733](https://linear.app/amo100/issue/SAN-1733) ·
  [SAN-1731](https://linear.app/amo100/issue/SAN-1731)
- CopilotKit: [Channels SDK direct adapters](https://docs.copilotkit.ai/reference/channels/sdk/direct-adapters) ·
  [WhatsApp channel](https://docs.copilotkit.ai/whatsapp) ·
  [A2UI playground components](https://a2ui-playground.copilotkit.ai/components) ·
  [standard catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog)
- Standards: [Supabase pgvector](https://supabase.com/docs/guides/database/extensions/pgvector) ·
  [Stripe webhooks](https://docs.stripe.com/webhooks) ·
  [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests) ·
  [Meta WhatsApp webhooks](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview) ·
  [Mastra tools](https://mastra.ai/docs/agents/using-tools) · [Mastra workflows](https://mastra.ai/docs/workflows/overview)
