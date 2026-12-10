# Current Railway setup and the two connection workflows

[Migration repair index](README.md) · [Data index](../README.md) · [SAN-1763](https://linear.app/amo100/issue/SAN-1763)

**Evidence:** December 7, 2026 (Colombia). Source main `f690426c9`; PostgreSQL 17.12; Supabase CLI 3.2.0. December 9 release evidence updates database readiness; the original native runtime audit remains dated. No hosted changes are authorized by this document.

## 1 — Current truth and boundaries

| Component | Last verified state / purpose |
| --- | --- |
| Native OpenBot v1.2.14 pinned on main ([PR #90](https://github.com/amoai-tech/Open-mde/pull/90)) | Earlier v1.2.12 Ask MDE response and reload passed after merged [PR #80](https://github.com/amoai-tech/Open-mde/pull/80); live browser-to-harness correlation pending |
| Native PostgreSQL | Accounts, organizations, session and platform records; separate migration owner |
| CopilotKit Intelligence | Native conversation/replay and supported memory; not business tables |
| Mastra 1.87.0 | Native authenticated streaming works; real rental business tool path not proven |
| MDE Profile | December 9 release: private /health and /ready 200 reported; public POST /mde/business/profile still 404; one genuine account verified privately in PR #87, second genuine session pending |
| New Supabase | PostgreSQL 17.12; 12 public, 4 mde_private, 4 mastra_private tables; 45 apartments, 14 neighborhoods, 500 listing image references, 7 profiles after release, 5 leads, 5 showings, 5 completed receipts; vector absent |
| Legacy Supabase | Independent, read-only import source for this work |

```mermaid
flowchart TD
    U["Customer"] --> O["OpenBot native login and chat"]
    O --> N[("Native PostgreSQL")]
    O <--> I["CopilotKit Intelligence"]
    O -->|POST route 404| P["Private MDE Profile"]
    P -->|Private readiness 200 reported| S[("New business Supabase")]
    O <-->|Native AG-UI working| M["Mastra"]
    M -.->|Rental tools need proof| S
    M -.-> W[("Private workflow checkpoint schema")]
    L[("Legacy Supabase")] -.->|Selective historical import only| S
```

The open rental adapter PR is not an implementation prerequisite. Preserve its history and the already-applied database migrations. No new auth, database, gateway or public profile service. Do not copy native PostgreSQL or workflow storage schemas into the business ledger.

## 2 — SAN-1816: customer identity through MDE Profile

**2.1** After the targeted ACL correction, verify `examples/mde/data/provision.ts` checkProfileReadiness and assertProfilePermissions with actual restricted login. Do not loosen exact RPC allowance. `server.ts` owns TLS/session pooler config and private liveness/readiness; `identity.ts` validates native secure session via the configured organization people/me endpoint; `profile-http.ts` validates same-origin POST, header and cookie, rejects untrusted body/query. Keep `profile-limits.ts` and existing tests. The native person identifier must match the persisted issuer/subject mapping; no second login or email-only lookup.

**2.2** Verify existing ingress before activating automatic sync. Inspect `examples/mde/data/Caddyfile`, `Ingress.Dockerfile`, `ingress-entrypoint.sh`, `runtime.md`, and `examples/mde/Dockerfile`. Railway domain targets a service/port, not a path. Prefer supported native same-origin integration, existing Caddy candidate only if necessary and trusted edge/proxy behavior is verified. Public POST on the profile path must route privately; GET on that path returns 405; unrelated `/mde/business/*` paths return 404; anonymous valid-shape POST returns 401; invalid origin/body is denied. No public `/ready`. All other paths, including OAuth callbacks and chat/streaming routes, must continue to forward to OpenBot. Verify OAuth/chat streaming, WebSocket/SSE and rollback.

**2.3** Once the backend route passes, build a flag-on image with build-time `VITE_MDE_PROFILE_SYNC=1` only for isolated QA, not simply a runtime environment variable. Enable sync for shared users only after both genuine QA accounts pass the isolated end-to-end identity, retry and isolation checks. Reuse `app/src/routes/_authed.tsx`, `app/src/components/mde/profile-sync.tsx`, `app/src/lib/mde/profile-sync.ts`. Test reload/relogin, retries, logout/revocation and two genuinely authenticated ordinary QA customers. Browser hook is not authorization for server-side tools.

Profile service configuration names: `MDE_PROFILE_DATABASE_URL` (mde_profile_login, verified session pooler), `MDE_PROFILE_CA_PEM`, `MDE_IDENTITY_ISSUER` (current development issuer), `MDE_OPENBOT_ORGANIZATION_ID`, `MDE_OPENBOT_ORIGIN`, `PORT`, `RAILWAY_DOCKERFILE_PATH`. Verify actual configured values privately, exact host/project/role and TLS; no secrets in docs, client or model. Confirm one replica while rate limiter is process-local.

```mermaid
sequenceDiagram
    actor U as Customer
    participant O as OpenBot
    participant P as Profile service
    participant S as Supabase
    U->>O: Native sign in
    O->>P: Same-origin POST and session
    P->>O: Verify people/me
    O-->>P: Verified subject
    P->>S: SET LOCAL ROLE profile runtime
    P->>S: ensure_profile with issuer and subject
    S->>S: Insert profile provision audit receipt
    S-->>P: Stable UUID only
    P-->>O: HTTP 200
    Note over O,S: Retry returns same profile
```

## 3 — SAN-1817: Mastra business connection

**3.1** Preserve native harness and existing guidance receiver: `agent-mastra/src/mastra/index.ts`, `index.test.ts`, `agent-mastra/package.json`, `bun.lock`, `agent-mastra/Dockerfile`, `examples/mde/agents.yaml`, `skills.yaml`. Verify bundled AG-UI adapter version, capability discovery and guidance once including continuation. Never add duplicate runtime. Native transport uses the service token; a service token alone is not user identity.

**3.2** Read-only slice first: proposed new `examples/mde/rentals/db.ts`, `tools.ts` and `agent-mastra/src/mastra/mde-tools.ts` if no equivalent at implementation time. Reuse typed parameterized SQL, strict input schemas, short bounded transaction, SET LOCAL ROLE mde_rental_reader; exact listing ID, nulls, prices and photo paths. Register searchRentals and getRentalDetails on existing Ask MDE. No arbitrary SQL tool. Compare normal browser chat result with live SQL (last fixture: two furnished two-plus-bedroom Laureles apartments at COP 2.4M under COP 3M). Source data can change; query again. Map/cards may follow separate UI owners.

**3.3** Private operations join SAN-1816 and [SAN-1780](https://linear.app/amo100/issue/SAN-1780). Verify native signed assertion contract, actor/scope/run binding and freshness against the pinned OpenBot implementation and installed AG-UI adapter (not client forwardedProps alone), resolve canonical UUID via dedicated resolver capability; provision and verify a dedicated restricted resolver connection before enabling private tools: `mde_actor_resolver_login` assumes the NOLOGIN `mde_actor_resolver` capability; `mde_actor_resolver_owner` remains NOLOGIN and owns the definer function. M14 creates the login role, not its usable credential or deployed connection. Do not give the provisioner or business writer resolver access. Mint scoped DB token in trusted server only using verified actor; enforce actual SQL signature/TTL. Add requestViewing/listMyViewings after search proof. Before any viewing write, require server-verified customer consent bound to the actor, apartment, scheduled time and stable idempotency key; reject missing or unverified consent before writing; never accept consent from model or tool arguments; include a test for rejection when consent is missing. Verify consent either in a new versioned request function or in the trusted server before the applied `request_viewing` call; do not alter the applied `request_viewing` signature. For the current RPC contract the trusted server is the sole consent gate. If a future versioned wrapper is chosen instead, its reviewed migration must remove direct runtime access to the old write RPC and route every runtime write through the consent-enforcing wrapper, without modifying applied history. Use existing request_viewing and list_my_viewings, no duplicate writes. Never accept actor, role, raw token or SQL from tool arguments.

Mastra variables already identified in prior Railway inspection: `MDE_BUSINESS_DATABASE_URL`, `MDE_BUSINESS_CA_PEM`, `MDE_ASK_MDE_ENABLED`, `MANAGED_AGENT_TOKEN`, `MDE_RUN_ASSERTION_KEY`, `MDE_ACTOR_TOKEN_KEY`, `MDE_ALLOWED_BOT_IDS`, `MDE_PROFILE_DATABASE_URL`. Confirm actual role for the last variable; it is not a resolver credential. December 9 recheck of Railway's Mastra service variable names confirms `MDE_ACTOR_RESOLVER_DATABASE_URL` is absent and `MDE_BUSINESS_CA_PEM` is present by name only. Presence does not prove a usable value or connection.

**Dedicated resolver setup (required for private activation; not for inventory discovery):**

1. The authorized operator provisions a distinct credential for the existing `mde_actor_resolver_login` using the canonical [activation runbook](../../../../supabase/activation.md) and secret store (1Password). Do not change any applied migration, reset a password blindly, or reuse the profile or business writer credential.
2. Configure the Mastra service's mandatory `MDE_ACTOR_RESOLVER_DATABASE_URL` for the verified development project, using the session pooler on port 5432 (project-qualified resolver username), or its supported direct PostgreSQL host (unsuffixed resolver username). Use `MDE_IDENTITY_ISSUER=mde-native-development`. No credentials in Git, browser or model.
3. Supply the mandatory `MDE_BUSINESS_CA_PEM` containing the correct Supabase CA. The current [PR #78](https://github.com/amoai-tech/Open-mde/pull/78) candidate reuses this CA variable for both connections, while requiring distinct database URLs/logins. See [connection guide](https://supabase.com/docs/guides/database/connecting-to-postgres) and [SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement). Its driver sets `sslmode=verify-full` and `rejectUnauthorized: true`; the configured URL must not contain query overrides. Check the reviewed implementation at deployment rather than assuming the candidate is live.
4. Verify actual authenticated session identity, exact SET-only membership and allowed resolver RPC; reject wrong CA/host/login and excess grants. Prove two verified native subjects resolve to their own distinct UUIDs. Missing/invalid configuration denies private operations without falling back to provisioner, business or admin credentials. Inventory search/details can proceed independently.

 Preserve native provider and private workflow storage config. OpenBot's `MDE_ASK_MDE_AGENT_TYPE`, `PICKED_HARNESS_KIND`, `PICKED_HARNESS_AGENT_ID`, `PICKED_HARNESS_URL`, `MANAGED_AGENT_TOKEN`, `AGENT_ENDPOINT_ALLOWED_HOSTS` remain the native integration contract; verify deployed names/values. No Supabase service-role key to clients.

```mermaid
flowchart TD
    O["Authenticated native OpenBot run"] --> M["Mastra typed tools"]
    M -->|Public inventory read| B["Business login"]
    B -->|SET LOCAL ROLE rental reader| R["Search and detail RPCs"]
    M -->|Verified signed actor| A["Resolver login"]
    A -->|SET LOCAL ROLE actor resolver| L["Resolve canonical profile UUID"]
    L --> T["Mint scoped DB actor token"]
    T -->|Confirmed request| B
    B -->|Direct permitted RPC| V["Viewing and history"]
    R --> S[("Supabase business tables")]
    V --> S
    L --> P[("Profiles")]
```

**4 — Real end-to-end proof:** Two separate QA sessions, native prompt → exact returned listings → refine → exact detail → explicit consent → one persisted lead/showing/receipt → history isolation → reload. Verify wrong, missing, expired actor fails private writes/read history without blocking inventory reads. Run `scripts/mde-qa-browser.mjs`, existing native Mastra smoke and identity/viewing probes. Capture sanitized correlated run/tool and DB read-back, no credentials or personal data. [SAN-1766](https://linear.app/amo100/issue/SAN-1766) owns independent QA; earlier second real account state was missing, not fixed by a synthetic test.

Official contracts to REFERENCE (not copy a new framework): [OpenBot pinned architecture](https://github.com/CopilotKit/OpenBot/blob/v1.2.14/docs/architecture.md) → native identity separation; [agent frameworks](https://github.com/CopilotKit/OpenBot/blob/v1.2.14/docs/agent-frameworks.md) → existing index.ts and native guidance test; [Mastra tools](https://mastra.ai/docs/agents/tools) and [request context](https://mastra.ai/docs/server/request-context) → typed tools and verified server context; [Supabase PostgreSQL connections](https://supabase.com/docs/guides/database/connecting-to-postgres) → exact TLS/session pooler; [Railway private networking](https://docs.railway.com/networking/private-networking) → existing private service routing. Check installed version/types before adapting any example.

### Forensic boundary checks (December 8 UTC)

The native service has a working Ask MDE registration in [index.ts lines 408–414](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/agent-mastra/src/mastra/index.ts#L408-L414), but business/actor variable names are not consumed by that file on inspected main. Configuration presence does not wire a tool or prove a trusted actor. Verify actual deployed runtime and repository imports before adding adapters. [Mastra authentication and identity](https://mastra.ai/docs/guides/authentication-identity#keep-secrets-outside-the-model-boundary) supports trusted server-side context; current docs are guidance, not evidence of the pinned API. [AG-UI framework integration](https://docs.ag-ui.com/introduction) confirms Mastra support, not authenticated actor provenance. Reuse the pinned native contract and verify it in a real run before allowing customer-private RPCs.

Profile readiness and routing are separate: [server.ts](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/examples/mde/data/server.ts#L20-L28) exposes liveness and private readiness; [profile-http.ts](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/examples/mde/data/profile-http.ts#L6) defines the POST path; [Dockerfile lines 23–24](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/examples/mde/Dockerfile#L23-L24) defaults sync off at build time. The inconsistent grants were a historical finding corrected by PRs #85/#86; keep sync disabled until the public route and two-account proof pass. No configuration was changed by this audit.
