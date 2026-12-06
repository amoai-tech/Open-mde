# Phase 1 — Foundation and secure runtime

[Rental plan index](README.md)

Steps 1 and 3. Prepare local work and identity integration in parallel with Phase 2.

## Verified capability inventory

| Capability | Status at 2 Dec, main 10307334 | Evidence / next |
| --- | --- | --- |
| Native Discover and channel | Existing (source) | `app/src/routes/_authed/_app/index.tsx`, `channel/$channelId.tsx`; signed-in restore still needs proof |
| Profile sync | Existing (source), hosted integration unverified | `app/src/lib/mde/profile-sync.ts`, `app/src/components/mde/profile-sync.tsx`, `examples/mde/data/` |
| Managed harness | Existing generic openbot agent | `agent-mastra/src/mastra/index.ts`; typed rental tool registration proposed; one internal Rentals specialist required by SAN-1742, direct tools for simple requests |
| Runtime connection | Unverified / configuration gap | Names-only Railway recheck: no directly configured MANAGED_AGENT_TOKEN or dedicated rental DB connection on Mastra |
| Restricted profile/rental/business roles | Existing capability roles | Live memberships: only postgres direct members in inspected roles; no dedicated non-admin direct login demonstrated |

### Exact existing authority chain and missing handoff

The profile endpoint is `/mde/business/profile` (`examples/mde/data/profile-http.ts`). `verifyOpenBotPerson` in [identity.ts](../../../../examples/mde/data/identity.ts) accepts exactly one secure Better Auth session cookie, calls the fixed HTTPS native `/api/v2/organizations/{configuredOrganization}/people/me` endpoint, refuses redirects and verifies non-revoked membership. The issuer is a configured stable native deployment identifier and the subject is the returned native person ID, not an email or an arbitrary Google claim. [provision.ts](../../../../examples/mde/data/provision.ts) accepts a verified person and calls the existing private `ensure_profile(issuer, subject, email, name)` through the approved profile runtime. The browser receives a profile ID; it is not authority for subsequent actions.

| Service / owner | Existing configuration names only | Needed evidence |
| --- | --- | --- |
| OpenBot tenant | TENANT_PACKAGE_DIR, BETTER_AUTH_URL, TRUSTED_ORIGINS, GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET | Native login, unique bot, current org and profile sync |
| Private profile service | MDE_OPENBOT_ORIGIN, MDE_IDENTITY_ISSUER, MDE_OPENBOT_ORGANIZATION_ID, MDE_PROFILE_DATABASE_URL, MDE_PROFILE_CA_PEM | Deploy/configure through documented ingress and approved credentials; actual authorized profile call |
| Mastra harness | BOT_PROVIDER, BOT_MODEL; MANAGED_AGENT_TOKEN required by source, absent from inspected service config | Header x-openbot-agent-token verified by harness except /health; prove native signed actor propagation separately |
| Rental/business access | mde_rental_reader, mde_business_reader; proposed dedicated non-admin runtime connection | Transaction-local trusted `mde.business_actor_id` for scoped business reads, reset after transaction; real login and denial tests |

Do not copy example connection strings, expose QA credentials, or use profile login to execute unrelated rental writes. The `mde_private.business_actor_id()` implementation reads `current_setting('mde.business_actor_id', true)`; it is not itself an authentication mechanism. Set the context only after verified server authorization. The exact trusted managed-adapter handoff remains a missing proof; verify the signed run assertion (signature, issuer/audience, expiry and organization/actor binding) using the actual pinned contract before deriving the actor, or use the existing verified session path for manual actions. Reject missing/invalid context and replay outside its authorized scope; never pass credentials or actor authority through model-visible tool arguments. Test transaction-local context with sequential different users on a reused pooled connection; do not document it as already wired. [Runtime procedure](../../../../examples/mde/data/runtime.md) is authoritative for values, TLS and ingress.

### Phase acceptance and commands

| Existing command (from repo root; pinned Bun 1.4.3 and installed dependencies) | Expected |
| --- | --- |
| `bun test tests/mde-identity.test.ts tests/mde-profile-provision.test.ts` | Verified identity, rejected wrong/revoked subject; no caller-selected actor |
| `bash supabase/probes/run_identity_local.sh` | Disposable Postgres profile, ACL, ingress isolation and rate-limit checks |
| `cd agent-mastra && bun test src/mastra/index.test.ts src/mastra/delegation.test.ts` | Harness contract tests |
| Signed-in Railway QA, SAN-1780/1766 | Two unrelated users, correct scoped profile per request, denied forged actor and transport token, no pooled context leak |

Success: actual restricted native-to-tool call under each authorized user, not a successful /health or mock alone.

### Step 1 — repository and native reuse

Read [AGENTS](../../../../AGENTS.md), [skills index](../../../../.claude/skills/INDEX.md), [API/migration rules](../../../api-and-migrations.md), [app guidelines](../../../app-guidelines.md), [design system](../../../design-system.md), [tenant README](../../../../examples/mde/README.md). Check local status, worktrees, open PRs and current Linear relations. Use tasks as execution owner, with implement, supabase, mastra, copilotkit, testing, task-verifier, railway and 1password as relevant. Use Remote Desktop Commander for local checkout, GitHub/Linear for task ownership, Supabase MCP for read-only live evidence, Context7 for library contracts, Firecrawl for current public official docs only. Never send credentials, private listing data or customer records to public research providers. Use [upstream OpenBot](https://github.com/CopilotKit/OpenBot) pinned release and existing legacy MDE patterns, not a second runtime.

### Step 1 — OpenBot reference and adaptation

Read these in order before editing tenant configuration.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/tree/main/docs> | Start with the documentation index to locate capabilities. Treat main as discovery only; compare against the deployed release before adopting an example. |
| <https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.7> | Confirm the pinned release/image in the MDE Dockerfile and lockfiles; do not upgrade to latest to make an example work. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/how-openbot-works.md> | Map the eight native primitives to MDE: conversations for Ask MDE, skills for domain guidance, apps for governed tools, memory for preferences, routines for opt-in alerts, computers only if isolated, approvals for consent and the record for audit. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/configuration.md#tenant-package> | Use the tenant package schema and startup validation; retain MDE identity, settings and reseed behavior. |
| <https://github.com/CopilotKit/OpenBot/tree/v1.2.7/examples/fintech> | Adapt the YAML structure, bot/skill mapping and native defaults, not financial bots, credentials, sample data or unrelated tools. Preserve upstream Fintech. |
| <https://github.com/amoai-tech/Open-mde/tree/main/examples/mde> | Edit the existing agents.yaml, skills.yaml, brand.yaml and channels.yaml only as needed. Keep ask-mde and the ten skills; verify one bot, no duplicate channels/skills after reseed and restored conversation history. |
| <https://github.com/amoai-tech/Open-mde/tree/main/.claude/skills> | Read AGENTS and relevant task, domain and testing skills; use Context7 for pinned library API lookup, GitHub/Linear for current ownership and Firecrawl for public documentation. No private context in public research calls. |

### Step 3 — runtime and trusted identity

Native Google/Better Auth session → verified issuer and subject → canonical profile UUID → server-authenticated native agent transport → scoped DB operation. Validate organization/membership and roles from trusted sources. No email-only linking, model actor argument, client service key, second login or admin fallback. Reuse `examples/mde/data/` profile service and its reviewed runtime configuration; inspect actual readiness and existing ingress before deployment. Reuse existing Railway OpenBot and Mastra services, pinned native adapter, shared model gateway and stable Ask MDE. A service token is not a customer identity. Dedicated non-admin runtime connection with only necessary capability membership; verify real login, SET LOCAL ROLE and transaction-local actor context (where supported), pooled connections do not retain another actor. No secret values in docs, chat or logs; use approved 1Password locally. Verify revocation and outsider denial before private access.
References: [native frameworks](../../../agent-frameworks.md), [profile runtime](../../../../examples/mde/data/runtime.md), [Postgres roles](https://supabase.com/docs/guides/database/postgres/roles), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Mastra request context](https://mastra.ai/docs/server/request-context).

### Step 3 — OpenBot runtime and trusted agent integration

Reuse existing services and prove authority; configuration names do not prove connectivity.

| Full reference URL | How to use / adapt it |
| --- | --- |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/architecture.md> | Identify the server, Intelligence, operational PostgreSQL, agent transport, tool gateway and security boundaries. Keep Supabase business storage separate; do not replace native history. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/agent-frameworks.md#mastra> | Read the trusted-path and Mastra sections. Match the actual installed adapter/harness; the upstream @ag-ui/mastra 2.1.0 example is conditional, not a dependency upgrade instruction. Verify per-run role/tool guidance once, trusted ingress and capability negotiation when supported; do not treat guidance as customer identity. |
| <https://github.com/amoai-tech/Open-mde/blob/main/agent-mastra/package.json> | Inspect pinned dependencies and index.ts before implementing the handoff. The inspected harness uses Mastra core directly; prove its actual protocol rather than assume @ag-ui/mastra is installed. |
| <https://github.com/amoai-tech/Open-mde/blob/main/examples/mde/data/runtime.md> | Reuse the private profile runtime and approved secret configuration. Verify session against native people/me, resolve canonical actor, enforce restricted database roles and reject forged/revoked actors. |
| <https://github.com/CopilotKit/OpenBot/blob/v1.2.7/docs/deployment.md> | Reuse pinned container deployment and health checks. Adapt to existing Railway services and isolated development volumes, not a second runtime; prove authenticated tool call and exact deployed revision. |

## Phase diagrams — implementation reference

### Native runtime and trust boundaries

Use this to identify the existing service owner before adding infrastructure.

**Diagram 1 — Target trust boundaries; native/profile pieces exist in source.** Owner: SAN-1719 / SAN-1720 / SAN-1780. Steps: 1, 3. Source: [Profile runtime](../../../../examples/mde/data/runtime.md). Verify: Verify actual issuer/subject and two scoped tool calls; no direct client-supplied actor.

```mermaid
flowchart TD
  A[Native Google sign in] --> B[OpenBot server session]
  B --> C[Verified issuer and subject]
  C --> D[Canonical profile mapping]
  D --> E[Trusted server actor context]
  E --> F[Managed Mastra transport]
  F --> G[Restricted business operation]
  G --> H[(Business Supabase)]
  B --> I[(Native operational database)]
```

### Identity propagation — proposed verified path

Use this to check each boundary; transport authentication alone does not identify the customer.

**Diagram 2 — Target identity propagation; handoff unverified.** Owner: SAN-1780 / SAN-1760. Steps: 3. Source: [Identity verifier](../../../../examples/mde/data/identity.ts). Verify: Valid membership maps to one profile; stale or forged session rejected.

```mermaid
sequenceDiagram
  actor U as Customer
  participant O as OpenBot
  participant P as Profile service
  participant M as Mastra
  participant D as Supabase
  U->>O: Native sign in
  O-->>U: Secure session cookie
  U->>P: Same-origin profile request with session cookie
  P->>O: Verify session at configured organization people/me
  O-->>P: Native person and non-revoked membership
  P->>P: Derive configured issuer and native person subject
  P->>D: Restricted ensure_profile call
  D-->>P: Canonical profile UUID
  P-->>U: Profile UUID (not authorization)
  U->>O: Ask MDE request with native session
  Note over O,M: Target actor handoff still requires proof
  O->>M: Authenticated transport and server-verified actor
  M->>D: Restricted role and scoped context
  D-->>M: Authorized result
  M-->>O: Validated response
```

### Authorization and failure path

Use this to define positive, forged-actor, revoked-role and pooled-connection isolation tests.

**Diagram 3 — Target authorization failure path.** Owner: SAN-1780 / SAN-1766. Steps: 3, 8. Source: [Business actor function](../../../../supabase/schemas/mde_private/functions/business_actor_id.sql). Verify: Deny outsider/revoked roles; no private payload or pooled actor leak.

```mermaid
flowchart TD
  A[Incoming protected action] --> B{Verified session and actor?}
  B -->|No| X[Deny without private payload]
  B -->|Yes| C{Valid role and scope?}
  C -->|No| X
  C -->|Yes| D[Use restricted transaction context]
  D --> E{Operation permitted?}
  E -->|No| X
  E -->|Yes| F[Return authorized result]
  F --> G[Clear transaction context]
  X --> G
```

## How to use these Mermaid diagrams

Use the [shared Mermaid instructions](README.md#how-to-use-these-mermaid-diagrams). Keep exactly three phase diagrams with evidence/type labels, and re-render changed blocks.

## Phase execution checklist

- [ ] Inspect existing identity, ingress, pinned tool transport and authorized runtime names.
- [ ] Implement only missing secure handoff; test real restricted identity and revocation.
- [ ] Record exact revision, two-user proof and remaining gaps.

- [ ] Update the existing task and PR with dated evidence, actual tests, missing proof and next action. No completion claim from this document alone.
