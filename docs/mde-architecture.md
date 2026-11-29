# MDE architecture

See [current transition and target diagrams](../README.md#current-transition-architecture) and [migration roadmap](../README.md#new-supabase-migration-roadmap). Preserve [upstream architecture](architecture.md).

| Domain | Current / transition | Target |
| --- | --- | --- |
| Identity | Existing Supabase; shared login unproven | One canonical identity with verified server actor mapping |
| Operations | Native OpenBot PostgreSQL | New Supabase hosting only if SAN-1758 proves compatibility; separate PostgreSQL fallback |
| Conversations | Native OpenBot and Intelligence | Native conversation and supported memory; no competing chat store |
| Workflows | Managed Mastra integration pending | Private workflow state only as needed |
| Business data | Existing MDE Supabase authoritative | Selective dependency-complete new Supabase after authorized cutover |

Verify pinned managed transport, actor claims, roles, RLS, tool contracts, connection modes and migration owners before implementation. Keep legacy and Fintech services intact. No business approval gates during development; preserve technical security. See [SAN-1757](https://linear.app/amo100/issue/SAN-1757).

## Planned interaction contracts

The following diagrams describe intended behavior, not proven APIs. Verify pinned transport, issuer, actor mapping, supported UI and actual persistence before implementation.

### Authentication and identity

```mermaid
sequenceDiagram
 actor U as Customer
 participant O as OpenBot
 participant A as Canonical identity provider
 participant B as Business authorization
 U->>O: Sign in
 O->>A: Supported identity exchange
 A-->>O: Verified identity
 O->>B: Resolve canonical actor and membership
 alt Authorized
 B-->>O: Scoped access
 O-->>U: Own workspace
 else Invalid or unauthorized
 B-->>O: Deny
 O-->>U: Safe sign-in or access error
 end
```

### Ask MDE and managed Mastra

```mermaid
sequenceDiagram
 actor U as Customer
 participant O as OpenBot
 participant M as Managed Mastra
 participant T as Business tool
 U->>O: Request a viewing
 O->>M: Managed run and trusted actor context
 M->>T: Typed request
 T->>T: Verify actor, scope and consent
 alt Authorized
 T-->>M: Persisted receipt
 M-->>O: Typed result
 O-->>U: Request status
 else Denied or failed
 T-->>M: Safe error
 M-->>O: No success receipt
 O-->>U: Explain failure
 end
```

### Rental search and fallback

```mermaid
sequenceDiagram
 actor U as Renter
 participant O as OpenBot
 participant M as Mastra
 participant S as Canonical inventory
 participant G as Maps
 U->>O: Furnished rentals in Laureles under COP 3M
 O->>M: Scoped search
 M->>S: Hybrid or semantic retrieval
 alt Relevant results
 S-->>M: Canonical IDs and facts
 else Search failure or insufficient results
 M->>S: Structured search with same filters
 S-->>M: Results or honest empty state
 end
 opt Public map context needed
 M->>G: Public place lookup
 G-->>M: Grounded context
 end
 M-->>O: Typed results and stored coordinates
 O-->>U: Cards and map or empty/error state
```

### Viewing transaction and ticket payment

```mermaid
sequenceDiagram
 actor U as Customer
 participant M as Authorized workflow
 participant D as Canonical database
 participant P as Stripe TEST
 U->>M: Request viewing with idempotency key
 M->>D: Atomic lead and showing transaction
 D-->>M: Existing or new receipt
 M-->>U: Viewing request recorded, not broker confirmation
 U->>M: Request event checkout
 M->>D: Persist order attempt
 M->>P: Create checkout idempotently
 P-->>U: Hosted checkout
 P->>M: Signed payment webhook
 M->>M: Verify signature and payment facts
 M->>D: Atomic payment and ticket transition
 D-->>M: Existing or new ticket receipt
 M-->>U: Ticket status after verified payment
```

A redirect alone is not payment proof. Declined payments do not issue tickets. Repeated webhooks do not create duplicates; retry unknown outcomes by reconciling the existing transaction.

### Memory and user isolation

```mermaid
sequenceDiagram
 actor A as User A
 actor B as User B
 participant O as OpenBot
 participant I as Intelligence
 A->>O: Remember furnished preference
 O->>I: Store using verified user scope
 A->>O: Resume after restart
 O->>I: Load A scope
 I-->>O: A conversation and supported memory
 O-->>A: Restored context
 B->>O: Attempt access to A context
 O-->>B: Deny cross-user access
```

Private Mastra workflow state, where required, is not a second customer memory engine.

### Supabase migration and rollback

```mermaid
sequenceDiagram
 participant E as Engineering
 participant L as Legacy MDE
 participant N as Disposable new backend
 participant R as OpenBot runtime
 E->>L: Read-only dependency inventory
 E->>N: Test native migrations and isolated roles
 E->>R: Verify listener, restart and restore
 alt Native compatibility passes
 E->>N: Plan selective business migration
 else Native compatibility fails
 E->>R: Use separate native PostgreSQL
 end
 E->>N: Rehearse import and reconciliation
 alt Authorized cutover and verified journeys
 E->>R: Switch versioned configuration
 else Failure or no authorization
 E->>L: Retain legacy authority
 end
 opt Post-cutover failure
 E->>N: Pause affected writes and reconcile deltas
 E->>R: Restore verified configuration and data path
 end
```

Never assume rollback is just changing an environment variable after new writes. Preserve backups, reconcile transactions and keep legacy infrastructure until authorized retirement.
