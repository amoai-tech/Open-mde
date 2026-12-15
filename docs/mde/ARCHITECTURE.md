# MDE OpenBot — Architecture

[Deployment](DEPLOYMENT.md) · [Testing](TESTING.md) · [Troubleshooting](TROUBLESHOOTING.md) · [MDE tenant](../../examples/mde/README.md)

## 1. Purpose and current state

MDE is a prelaunch, web-first Medellín concierge for rentals, events, ticketing, restaurants, local discovery, trips and business management. Reuse OpenBot rather than building another chat application. Preserve the existing MDE site and canonical business data until integration is proven and migration is authorized.

December 1, 2026 review: MDE Dockerfile still pins v1.2.2. Upstream v1.2.7 is stable; [PR #18](https://github.com/amoai-tech/Open-mde/pull/18) owns the upgrade and must align source, image and migration policy. [PR #4](https://github.com/amoai-tech/Open-mde/pull/4), [PR #7](https://github.com/amoai-tech/Open-mde/pull/7) and [PR #12](https://github.com/amoai-tech/Open-mde/pull/12) are merged. Follow the current [SAN-1757](https://linear.app/amo100/issue/SAN-1757) roadmap and AGENTS.md: PR #3 is historical legacy-data work, not a new-app prerequisite. The new business security baseline is not proof of identity or business workflows.

| Layer | Existing foundation | Target |
| --- | --- | --- |
| Workspace | Digest-pinned OpenBot backend, branded web build | Private MDE workspaces |
| Assistant | One built-in Ask MDE and ten skills | Same assistant connected to native Mastra |
| Identity | Isolated OpenBot QA; native login support | Native Google/Better Auth; verified issuer + subject mapped to one business profile UUID |
| Business data | Fresh Supabase security baseline; legacy MDE independent | Rentals-first scoped canonical reads and transactions |
| Agent runtime | Maintained native reference harness | Verify pinned package versions and adapter contracts before upgrading |
| UI | Native OpenBot rendering | Grounded cards, tables, maps and actions |
| Deployment | Fintech reference and earlier isolated MDE QA proof | Separate authenticated MDE development service |

A configured skill, synthetic chat or passing build is not a working business journey.

## 2. Target system

Dashed edges identify integration work; the diagram is not a claim of live connectivity.

```mermaid
flowchart TD
    U["Customer or business user"] --> W["MDE OpenBot workspace"]
    AUTH["Native Google / Better Auth"] -.-> W
    W --> OP["Dedicated Railway PostgreSQL / native Drizzle"]
    W --> I["CopilotKit Intelligence: threads"]
    W --> A["One Ask MDE and ten skills"]
    A -.-> R["Native remote-mastra adapter"]
    R --> M["New Mastra runtime"]
    M --> C["Verified actor context"]
    M --> MEM["Isolated agent memory"]
    C --> T["Adapted tools and workflows"]
    T --> DB["Fresh business Supabase: RLS, RPCs, pgvector"]
    W -. Optional v1.2.7 feature .-> AR["Native Artifacts: versioned object storage"]
    LEG["Legacy MDE: independent"] -. Authorized selective import .-> DB
    T --> EXT["Maps, public research, Stripe"]
    M --> UI["Native CopilotKit renderer"]
    UI --> W
```

| Technology | Responsibility |
| --- | --- |
| OpenBot | Workspace, bots, skills, apps, settings, channels, routines |
| CopilotKit Intelligence | Durable OpenBot threads, realtime streaming, learning; separately licensed |
| Mastra | Domain agents, tools, workflows and scoped memory |
| Supabase | New business actor mapping, profiles, roles, records, RLS and RPCs |
| pgvector | Validate actual model/dimension and retrieval before adapting proven semantic/hybrid search |
| CopilotKit / AG-UI | Supported agent transport and interactive rendering |
| Maps / Places | Grounded place details and coordinates |
| Exa / Firecrawl | Supplementary public discovery with provenance |
| Stripe | Existing authorized payment and ticketing contracts |
| Railway | New workspace and private agent runtime |
| Vercel | Existing MDE application, unchanged |

## 3. Data and authorization boundaries

| Data | Owner | Rule |
| --- | --- | --- |
| Workspace config, grants, audit and operational records | Dedicated Railway PostgreSQL | Native Drizzle migration ledger; never run it in either business Supabase |
| OpenBot conversation history | CopilotKit Intelligence | Separate dev project/identity; explicit thread mapping |
| Private agent checkpoints (only when required) | Mastra storage | Isolated resource/thread IDs; Intelligence owns native conversation history |
| Customer profiles, roles and memberships | Fresh business Supabase | Verified issuer + subject maps to stable profile UUID; server checks current membership |
| Rentals, events, leads, bookings and tickets | Fresh business Supabase and authorized Stripe workflows | Supabase CLI SQL ledger, scoped RPCs, transactions and idempotency |
| Artifact metadata and permissions | Native OpenBot PostgreSQL | Separate from versioned artifact content; owner-scoped access |
| Artifact content (optional) | Dedicated versioned object bucket | Private by default; not the canonical business DB |
| Existing MDE Mastra history | Existing MDE runtime | Preserve until authorized migration |

One identity does not mean one shared business. One assistant does not mean shared private histories or credentials. Default OpenBot organization authority is shared. Its documented multi-organization authority requires Intelligence platform credentials. SAN-1760 owns identity mapping and actor authorization; SAN-1719 owns the login journey. Prove per-user isolation, not just shared organization membership. Do not expose shared computers to unrelated customers.

A service credential authenticates the Mastra service, not the renter. Verify supported per-run actor transport; derive actor/resource/thread scope on the server. A native session is not automatically a Supabase JWT. Use a supported, verified actor-to-business authorization contract with RLS or a narrowly authorized audited server action; no email-only identity linking. Never trust model-supplied identity, arbitrary SQL or a generic service-role proxy. Keep secrets out of the browser and public research.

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

## 5. Upstream features to reuse (candidate v1.2.7)

These are upstream release capabilities, not MDE implementation proof. Keep the v1.2.2 baseline until PR #18 delivers the compatible pinned upgrade.

| Release | Capability | MDE use and verification |
| --- | --- | --- |
| [v1.2.3](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.3) | Long-run progress, research provider fallback, app retry/backoff, custom MCP | Show progress while researching neighborhoods; retry read-only providers without duplicating business actions. Verify allowed MCP destinations/credentials. |
| [v1.2.4](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.4) | Image generation, app steps, faster history, Gemini tool compatibility, rate limits | Explain search steps, resume on mobile, test multi-step tools and 429 behavior; label generated imagery, never substitute for actual listing photos. |
| [v1.2.5](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.5) | Native versioned Artifacts: documents, decks, dashboards, sheets, diagrams, sandboxed pages, exports and collaboration | Rental comparison report, trip itinerary, event sales report, broker dashboard; use scoped verified facts and keep business writes in authorized services. |
| [v1.2.6](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.6) | Artifact access for existing app sessions, conversation positioning and unrecoverable human-wait cleanup | Verify old sessions, revoked access, history and cancellation without false booking receipts. |
| [v1.2.7](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.7) | Desktop hosted sign-in return fix, sanitized refusal metrics | Test only if that hosted Desktop path is used; not a substitute for native Google login proof. |

Artifacts are optional ([SAN-1774](https://linear.app/amo100/issue/SAN-1774)); prefer the native feature over a new editor or export engine. A report is a versioned view of facts, never the source of inventory or a booking. Keep private reports owner-scoped; test sharing, revocation, stale-write conflicts and exports. See deployment and testing for dependencies.

## 6. Delivery order and development policy

| Task | Outcome |
| --- | --- |
| [SAN-1716](https://linear.app/amo100/issue/SAN-1716) / [SAN-1717](https://linear.app/amo100/issue/SAN-1717) | Pinned workspace and branded tenant |
| [SAN-1758](https://linear.app/amo100/issue/SAN-1758) / [SAN-1759](https://linear.app/amo100/issue/SAN-1759) | Native DB and legacy dependency inventory in parallel |
| [SAN-1760](https://linear.app/amo100/issue/SAN-1760) / [SAN-1719](https://linear.app/amo100/issue/SAN-1719) | Native identity mapping and login journey |
| [SAN-1761](https://linear.app/amo100/issue/SAN-1761) | Clean Rentals-first business SQL schema |
| [SAN-1741](https://linear.app/amo100/issue/SAN-1741) / [SAN-1740](https://linear.app/amo100/issue/SAN-1740) | Compatible runtime and separate storage |
| [SAN-1742](https://linear.app/amo100/issue/SAN-1742) | Existing tools and typed UI |
| [SAN-1762](https://linear.app/amo100/issue/SAN-1762) / [SAN-1720](https://linear.app/amo100/issue/SAN-1720) | Native integration and authorized workflows |
| [SAN-1764](https://linear.app/amo100/issue/SAN-1764) | Isolated Railway deployment |
| [SAN-1721](https://linear.app/amo100/issue/SAN-1721) | Complete real rental journey |

Runtime boot can proceed in parallel with auth discovery. Private tool integration waits for verified actor context. Reuse dependencies rather than implementing them twice.

No deferred business ownership, broker verification, moderation, freshness, publishing, property/photo rights or booking approval gates during development. Keep authentication, authorization, lawful media, privacy, RLS, integrity, idempotency and audit. Specific user consent to an action is not business eligibility. Public-launch certification begins only with explicit owner authorization.

## References

[Upstream architecture](../architecture.md) · [Tenant package](../configuration.md#tenant-package) · [Agent frameworks](../agent-frameworks.md) · [API/migration rules](../api-and-migrations.md) · [Design system](../design-system.md) · [Mastra](https://mastra.ai/docs) · [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Supabase OAuth](https://supabase.com/docs/guides/auth/oauth-server) · [CopilotKit catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog).

Existing business reference: [mdeai](https://github.com/amoai-tech/mdeai), your configured local checkout. Read its AGENTS.md before changing it.
