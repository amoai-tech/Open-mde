# MDE OpenBot — Architecture

[Deployment](DEPLOYMENT.md) · [Testing](TESTING.md) · [Troubleshooting](TROUBLESHOOTING.md) · [MDE tenant](../../examples/mde/README.md)

## 1. Purpose and current state

MDE is a prelaunch, web-first Medellín concierge for rentals, events, ticketing, restaurants, local discovery, trips and business management. Reuse OpenBot rather than building another chat application. Preserve the existing MDE site and canonical business data until integration is proven and migration is authorized.

Baseline reviewed November 28, 2026: OpenBot v1.2.2 tenant and CI changes are merged. [PR #3](https://github.com/amoai-tech/Open-mde/pull/3) (read-only data boundary) and [PR #4](https://github.com/amoai-tech/Open-mde/pull/4) (developer setup) are open at the time of writing; check their current state before using their files.

| Layer | Existing foundation | Target |
| --- | --- | --- |
| Workspace | Digest-pinned OpenBot backend, branded web build | Private MDE workspaces |
| Assistant | One built-in Ask MDE and ten skills | Same assistant connected to native Mastra |
| Identity | Isolated OpenBot QA; existing Supabase Auth | One verified identity and business memberships |
| Business data | Existing Supabase; standalone data adapter in PR #3 | Scoped canonical reads and transactions |
| Agent runtime | Native reference harness locks Core 1.82.0 | Planned Core 1.86.0, compatible packages verified |
| UI | Native OpenBot rendering | Grounded cards, tables, maps and actions |
| Deployment | Fintech reference and earlier isolated MDE QA proof | Separate authenticated MDE development service |

A configured skill, synthetic chat or passing build is not a working business journey.

## 2. Target system

Dashed edges identify integration work; the diagram is not a claim of live connectivity.

```mermaid
flowchart TD
    U["Customer or business user"] --> W["MDE OpenBot workspace"]
    AUTH["Existing Supabase Auth"] -.-> W
    W --> OP["Separate OpenBot PostgreSQL"]
    W --> I["CopilotKit Intelligence: threads"]
    W --> A["One Ask MDE and ten skills"]
    A -.-> R["Native remote-mastra adapter"]
    R --> M["New Mastra runtime"]
    M --> C["Verified actor context"]
    M --> MEM["Isolated agent memory"]
    C --> T["Adapted tools and workflows"]
    T --> DB["Existing Supabase: RLS, RPCs, pgvector"]
    T --> EXT["Maps, public research, Stripe"]
    M --> UI["Native CopilotKit renderer"]
    UI --> W
```

| Technology | Responsibility |
| --- | --- |
| OpenBot | Workspace, bots, skills, apps, settings, channels, routines |
| CopilotKit Intelligence | Durable OpenBot threads, realtime streaming, learning; separately licensed |
| Mastra | Domain agents, tools, workflows and scoped memory |
| Supabase | Existing identity, roles, business records, RLS and RPCs |
| pgvector | Existing semantic/hybrid search; preserve model and dimension |
| CopilotKit / AG-UI | Supported agent transport and interactive rendering |
| Maps / Places | Grounded place details and coordinates |
| Exa / Firecrawl | Supplementary public discovery with provenance |
| Stripe | Existing authorized payment and ticketing contracts |
| Railway | New workspace and private agent runtime |
| Vercel | Existing MDE application, unchanged |

## 3. Data and authorization boundaries

| Data | Owner | Rule |
| --- | --- | --- |
| Workspace config, grants, audit and operational records | OpenBot PostgreSQL | Dedicated database/volume; only here run OpenBot migrations |
| OpenBot conversation history | CopilotKit Intelligence | Separate dev project/identity; explicit thread mapping |
| New agent memory | SAN-1740 Mastra storage | Isolated thread/resource IDs; no legacy table migration |
| Customer profiles, roles and memberships | Existing MDE Supabase | Server resolves actual actor and live membership |
| Rentals, events, leads, bookings and tickets | Existing business DB and authorized Stripe workflows | Canonical RPCs, transactions and idempotency |
| Existing MDE Mastra history | Existing MDE runtime | Preserve until authorized migration |

One identity does not mean one shared business. One assistant does not mean shared private histories or credentials. Default OpenBot organization authority is shared. Its documented multi-organization authority requires Intelligence platform credentials. SAN-1719 must prove actual consumer login, token handoff and per-user isolation. Do not expose shared computers to unrelated customers.

A service credential authenticates the Mastra service, not the renter. Verify supported per-run actor transport; derive actor/resource/thread scope on the server. Use the verified Supabase user token for RLS or a narrowly authorized, audited server action. Never trust model-supplied identity, arbitrary SQL or a generic service-role proxy. Keep secrets out of the browser and public research.

## 4. Native assistant and UI

The ten skills in [skills.yaml](../../examples/mde/skills.yaml) cover rentals, compare, viewing, events, restaurants, explore, trip, investment, venues and bookings. They guide behavior, not tool authorization.

The maintained [Mastra harness](../../agent-mastra/src/mastra/index.ts) serves native Mastra HTTP. Use the documented remote-mastra adapter; do not mount a duplicate CopilotKit runtime. Verify the released backend interface rather than inventing editable server source. Preserve Ask MDE's stable identity when switching transport; an empty endpoint omits the remote bot.

OpenBot documents both sandboxed generated interfaces and A2UI 1.0. Its baseline catalog excludes Map, Favicon, LinkCard and Citation. Reuse supported text, cards, lists, tables and inputs; verify extensions before promising maps or advanced actions. OpenMuse Stop/Retry and OpenDots editable proposals/receipts are useful patterns, not extra apps.

### Example: rentals journey (target)

```mermaid
sequenceDiagram
    actor User
    participant W as OpenBot
    participant M as Mastra
    participant S as Supabase
    User->>W: Find furnished apartments in Laureles
    W->>M: Verified actor and request
    M->>S: Canonical scoped search
    S-->>M: Real IDs and known facts
    M-->>W: Typed grounded results
    W-->>User: Cards and comparison
    User->>W: Request viewing
    W->>M: Authorized action and idempotency key
    M->>S: Atomic lead and showing transaction
    S-->>M: Persisted receipt or typed failure
    M-->>User: Actual status
```

Search MDE inventory first. If vector retrieval is unavailable, use existing structured search; authorization denial is not a fallback trigger. External results retain provenance. Never invent prices, pins, availability, ownership or booking success.

## 5. Delivery order and development policy

| Task | Outcome |
| --- | --- |
| [SAN-1716](https://linear.app/amo100/issue/SAN-1716) / [SAN-1717](https://linear.app/amo100/issue/SAN-1717) | Pinned workspace and branded tenant |
| [SAN-1718](https://linear.app/amo100/issue/SAN-1718) | Separate storage and canonical reads |
| [SAN-1719](https://linear.app/amo100/issue/SAN-1719) | Shared identity and isolation |
| [SAN-1741](https://linear.app/amo100/issue/SAN-1741) / [SAN-1740](https://linear.app/amo100/issue/SAN-1740) | Compatible runtime and separate storage |
| [SAN-1742](https://linear.app/amo100/issue/SAN-1742) | Existing tools and typed UI |
| [SAN-1720](https://linear.app/amo100/issue/SAN-1720) | Native integration proof |
| [SAN-1721](https://linear.app/amo100/issue/SAN-1721) | Complete real rental journey |

Runtime boot can proceed in parallel with auth discovery. Private tool integration waits for verified actor context. Reuse dependencies rather than implementing them twice.

No deferred business ownership, broker verification, moderation, freshness, publishing, property/photo rights or booking approval gates during development. Keep authentication, authorization, lawful media, privacy, RLS, integrity, idempotency and audit. Specific user consent to an action is not business eligibility. Public-launch certification begins only with explicit owner authorization.

## References

[Upstream architecture](../architecture.md) · [Tenant package](../configuration.md#tenant-package) · [Agent frameworks](../agent-frameworks.md) · [API/migration rules](../api-and-migrations.md) · [Design system](../design-system.md) · [Mastra](https://mastra.ai/docs) · [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Supabase OAuth](https://supabase.com/docs/guides/auth/oauth-server) · [CopilotKit catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog).

Existing business reference: [mdeai](https://github.com/amoai-tech/mdeai), your configured local checkout. Read its AGENTS.md before changing it.
