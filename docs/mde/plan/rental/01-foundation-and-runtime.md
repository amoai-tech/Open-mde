# Phase 1 — Foundation and secure runtime

[Rental plan index](README.md)

Steps 1 and 3. Prepare local work and identity integration in parallel with Phase 2.

### Step 1 — repository and native reuse

Read [AGENTS](../../../../AGENTS.md), [skills index](../../../../.claude/skills/INDEX.md), [API/migration rules](../../../api-and-migrations.md), [app guidelines](../../../app-guidelines.md), [design system](../../../design-system.md), [tenant README](../../../../examples/mde/README.md). Check local status, worktrees, open PRs and current Linear relations. Use tasks as execution owner, with implement, supabase, mastra, copilotkit, testing, task-verifier, railway and 1password as relevant. Use Remote Desktop Commander for local checkout, GitHub/Linear for task ownership, Supabase MCP for read-only live evidence, Context7 for library contracts, Firecrawl for current public official docs only. Never send credentials, private listing data or customer records to public research providers. Use [upstream OpenBot](https://github.com/CopilotKit/OpenBot) pinned release and existing legacy MDE patterns, not a second runtime.

### Step 3 — runtime and trusted identity

Native Google/Better Auth session → verified issuer and subject → canonical profile UUID → server-authenticated native agent transport → scoped DB operation. Validate organization/membership and roles from trusted sources. No email-only linking, model actor argument, client service key, second login or admin fallback. Reuse `examples/mde/data/` profile service and its reviewed runtime configuration; inspect actual readiness and existing ingress before deployment. Reuse existing Railway OpenBot and Mastra services, pinned native adapter, shared model gateway and stable Ask MDE. A service token is not a customer identity. Dedicated non-admin runtime connection with only necessary capability membership; verify real login, SET LOCAL ROLE and transaction-local actor context (where supported), pooled connections do not retain another actor. No secret values in docs, chat or logs; use approved 1Password locally. Verify revocation and outsider denial before private access.
References: [native frameworks](../../../agent-frameworks.md), [profile runtime](../../../../examples/mde/data/runtime.md), [Postgres roles](https://supabase.com/docs/guides/database/postgres/roles), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Mastra request context](https://mastra.ai/docs/server/request-context).

## Phase diagrams — implementation reference

### Native runtime and trust boundaries

Use this to identify the existing service owner before adding infrastructure.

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

```mermaid
sequenceDiagram
  actor U as Customer
  participant O as OpenBot
  participant P as Profile service
  participant M as Mastra
  participant D as Supabase
  U->>O: Native session request
  O->>P: Verified issuer and subject
  P-->>O: Canonical profile
  O->>M: Authenticated transport and trusted actor
  M->>D: Restricted role and scoped context
  D-->>M: Authorized result
  M-->>O: Validated response
```

### Authorization and failure path

Use this to define positive, forged-actor, revoked-role and pooled-connection isolation tests.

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

1. Read the rendered diagrams in GitHub: arrows show order or dependencies; diamonds show decisions. Sequence diagrams read top to bottom; ER diagrams show logical relationships; state diagrams show allowed UI transitions.
2. To edit, open the Markdown source and copy only the diagram text inside the `mermaid` fence into the [Mermaid Live Editor](https://mermaid.live/) Code panel. Preview and correct it, then paste the updated definition back inside the same fence. Do not upload private records or credentials.
3. For implementation, compare the diagram with its owning Linear task, current code and phase requirements. Treat it as a target design unless actual evidence says otherwise. Update the diagram and corresponding text together; do not infer new formal dependencies.
4. Validate every changed block with a compatible Mermaid parser and preview it in GitHub or the editor. Syntax success is not proof of rendering or application behavior. Keep diagrams textual and version controlled; no new runtime dependency is needed.

Official references: [Mermaid introduction](https://mermaid.js.org/intro/), [getting started](https://mermaid.js.org/intro/getting-started.html), [syntax](https://mermaid.js.org/intro/syntax-reference), [flowcharts](https://mermaid.js.org/syntax/flowchart.html), [sequence diagrams](https://mermaid.js.org/syntax/sequenceDiagram.html), [ER diagrams](https://mermaid.js.org/syntax/entityRelationshipDiagram.html), [state diagrams](https://mermaid.js.org/syntax/stateDiagram.html).
