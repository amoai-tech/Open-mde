# Phase 2 — Supabase schema, migration and storage

[Rental plan index](README.md)

Steps 2, 5 and 9. Reconcile migrations and prepare scoped database capabilities; inventory enrichment is independent.

### Step 2 — migration and security reconciliation

Compare actual hosted statements, full catalog, grants, RLS and ledger with `supabase/schemas/` and `supabase/migrations/`. Repository reader grant 20261202144000 corresponds to hosted 20261202194604; repository search change 20261202144500 corresponds to hosted 20261202194111. Stored SQL normalized for comments/whitespace matches, but receipts and raw bytes differ. Generated reconcile 20261202202718 has no receipt; hosted body matches after whitespace normalization, not byte-for-byte. These observations are not full schema parity.

Preserve historical SQL and original receipt evidence. Review a reconciliation procedure with the release owner; do not blindly repair metadata, drop/recreate search or mark the generated reconciliation applied. For new operations, edit declarations first; generate with pinned CLI 3.2.0 and pg-delta in existing disposable runner. Review forward SQL, fresh/reset and incremental replay, restricted-role probes, generated types and zero drift. Actual hosted release uses exact target/TLS, backup and separate restore, reviewed package, dry-run and one protected writer. No direct hosted DDL or migration repair through MCP. Read [activation procedure](../../../../supabase/activation.md), [declarative workflow](https://supabase.com/docs/guides/local-development/declarative-database-schemas) and [migration repair](https://supabase.com/docs/reference/cli/supabase-migration-repair).

## 4. Supabase schema, data and storage work

Keep all existing tables. [Declarations](../../../../supabase/schemas/) and [probes](../../../../supabase/probes/) are authoritative.

| Existing table | Reuse / correction |
| --- | --- |
| apartments | Real title, price, currency, bedrooms, bathrooms, size, furnishing, amenities, coordinates, updated_at; exact-ID details and structured filters |
| neighborhoods | Correct evidence-backed mappings; keep placeholder FK, return unknown label as NULL |
| rental_listing_images | Listing association, storage_path, sort_order; verify signed delivery |
| rental_listing_sources | Preserve truthful provenance, no external source as internal availability |
| profiles | Native issuer/subject mapping |
| user_roles | Current grants/revocations; no client-editable authority |
| landlord_profiles | Resolve assigned agent from real owner/broker relation |
| partners | Authorized business scope |
| partner_members | Current membership and isolation |
| leads | Customer, apartment, landlord, assigned agent, optional partner, status, idempotency FK |
| showings | Unique lead, matching apartment, scheduled_at, status, scoped notes |
| idempotency_keys | Actor/operation/key primary key, request hash, response and completion timestamp |

Existing lead FK ties assigned_agent_id to landlord profile user; no invented delegation or relaxed constraint. If separate broker delegation is needed, design a minimal reviewed migration with SAN-1761. Lead statuses: new, contacted, qualified, converted, closed, cancelled. Showing statuses: requested, confirmed, completed, cancelled. Existing business reader is read-only; add only narrow write capability with explicit grants/policies and reviewed authorization design. Prefer SECURITY INVOKER where suitable; never broaden roles or bypass RLS to resolve a failure. A new non-login owner role/privileged function requires explicit review and exact grants. Verify real role execution, not just metadata. Keep existing private identity/audit tables unchanged unless an actual requirement demonstrates a gap.

Proposed additions only after checking reuse: private user-scoped saved places (SAN-1795), showing status history if no reusable audit mechanism (SAN-1728), alert criteria only if native routines cannot store it. No new database, second auth, unnecessary Edge Functions, extensions or speculative indexes. PostGIS only when bounds queries require it; pgvector/full text later for semantic matching with hard filters and structured fallback. Existing pg_stat_statements supports measured performance.

### Step 5 media and step 9 inventory

Keep private listing-photos bucket. Verify listing-to-object association server-side, signed URLs with short TTL, trusted image hosts, expired-URL refresh and missing-media placeholder. Only add necessary storage policies; restrict uploads by record ownership, type and size, handle object/reference lifecycle. No public bucket, generic service-role bypass or arbitrary URL proxy. Validate source navigation/redirects and SSRF boundaries. Use [storage policies](https://supabase.com/docs/guides/storage/security/access-control), [signed URLs](https://supabase.com/docs/reference/javascript/storage-from-createsignedurl), [upload limits](https://supabase.com/docs/guides/storage/uploads/file-limits), [SSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

Recheck counts before source enrichment. Prior audit: 21 without photos, 20 unknown neighborhood, 17 unknown furnished, 14 without coordinates, 23 without original URL, one unknown bedroom count and one unknown price. Improve through reviewed existing import and lawful original media; never invent facts or change ownership to make a record complete. Preserve all valid records. A lack of photos, coordinates, commercial verification or publication flag is not a development search gate.

## Phase diagrams — implementation reference

### Business schema — existing relationships

Use this logical ER diagram to locate owning tables; verify exact composite keys and cardinalities against declarations before writing SQL.

```mermaid
erDiagram
  PROFILES ||--o{ USER_ROLES : receives
  PROFILES ||--o{ LANDLORD_PROFILES : represents
  PROFILES ||--o{ PARTNER_MEMBERS : joins
  PARTNERS ||--o{ PARTNER_MEMBERS : contains
  LANDLORD_PROFILES ||--o{ APARTMENTS : manages
  NEIGHBORHOODS ||--o{ APARTMENTS : locates
  RENTAL_LISTING_SOURCES o|--o{ APARTMENTS : supplies
  APARTMENTS ||--o{ RENTAL_LISTING_IMAGES : has
  PROFILES ||--o{ LEADS : requests
  APARTMENTS ||--o{ LEADS : receives
  LEADS ||--o| SHOWINGS : links
  PROFILES ||--o{ IDEMPOTENCY_KEYS : owns
  IDEMPOTENCY_KEYS ||--o| LEADS : guards
```

### Declarative migration and activation

Use this to distinguish local development from the protected hosted release; a ledger mismatch is not permission to replay SQL.

```mermaid
flowchart TD
  A[Compare hosted ledger and catalog] --> B[Inspect declarations]
  B --> C{Schema correction needed?}
  C -->|Yes| D[Generate forward SQL in disposable DB]
  C -->|No| E[Review ledger reconciliation]
  D --> F[Replay and check drift and ACL]
  E --> F
  F --> G{Verified package?}
  G -->|No| B
  G -->|Yes| H[Review release and backup restore evidence]
  H --> I[Authorized target dry run]
  I --> J[Apply reviewed release only]
  J --> K[Verify hosted catalog and receipts]
```

### Private photo delivery

Use this to test that missing images remain searchable and arbitrary object paths cannot be signed.

```mermaid
sequenceDiagram
  actor U as Customer
  participant S as Authorized media resolver
  participant D as Rental image records
  participant B as Private storage
  U->>S: Request selected property photos
  S->>D: Validate listing association and scope
  alt Authorized photo exists
    S->>B: Sign associated object with short TTL
    B-->>S: Signed URL
    S-->>U: Trusted image
  else Photo missing or inaccessible
    S-->>U: Honest placeholder or denied response
  end
```

## How to use these Mermaid diagrams

1. Read the rendered diagrams in GitHub: arrows show order or dependencies; diamonds show decisions. Sequence diagrams read top to bottom; ER diagrams show logical relationships; state diagrams show allowed UI transitions.
2. To edit, open the Markdown source and copy only the diagram text inside the `mermaid` fence into the [Mermaid Live Editor](https://mermaid.live/) Code panel. Preview and correct it, then paste the updated definition back inside the same fence. Do not upload private records or credentials.
3. For implementation, compare the diagram with its owning Linear task, current code and phase requirements. Treat it as a target design unless actual evidence says otherwise. Update the diagram and corresponding text together; do not infer new formal dependencies.
4. Validate every changed block with a compatible Mermaid parser and preview it in GitHub or the editor. Syntax success is not proof of rendering or application behavior. Keep diagrams textual and version controlled; no new runtime dependency is needed.

Official references: [Mermaid introduction](https://mermaid.js.org/intro/), [getting started](https://mermaid.js.org/intro/getting-started.html), [syntax](https://mermaid.js.org/intro/syntax-reference), [flowcharts](https://mermaid.js.org/syntax/flowchart.html), [sequence diagrams](https://mermaid.js.org/syntax/sequenceDiagram.html), [ER diagrams](https://mermaid.js.org/syntax/entityRelationshipDiagram.html), [state diagrams](https://mermaid.js.org/syntax/stateDiagram.html).
