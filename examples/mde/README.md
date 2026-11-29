# MDE tenant (SAN-1717)

This package adapts the official Fintech example for one default customer-facing Ask MDE Bot and ten shared skills. The original Fintech package remains unchanged.

Build from the repository root:

```sh
docker build -f examples/mde/Dockerfile -t mde-openbot:dev .
```

The Dockerfile builds the native OpenBot frontend from this checkout with the MDE tenant selected, then replaces the prebuilt web assets in the pinned server image. Branding is compile-time, so copying only brand.yaml is not sufficient. The build uses the pinned upstream Bun image and frozen lockfile; no provider keys are needed to build. The browser title and installable app name match MDE AI; upstream icons are retained.

The base image is pinned to the official v1.2.2 release manifest. The model reference is inherited from the Fintech example; real provider access was verified with a synthetic completed chat in isolated QA; this does not prove MDE business integration. No secrets are included. Supply the deployment environment securely. Remove `TENANT_PACKAGE_DIR` from any copied environment to use the MDE image default, or explicitly set `TENANT_PACKAGE_DIR=../examples/mde`. An inherited Fintech value overrides the Dockerfile default and loads the wrong tenant. Never point operational database migrations at the MDE business Supabase database.

This package is for isolated development QA only: do not connect private business records or expose it to customers until SAN-1719 and SAN-1720 prove actor authorization and transaction idempotency. The viewing and bookings skills are instructions only, with no business tools granted by this package.

No package channels are seeded: use supported per-user conversation creation and membership. No unconnected knowledge sources are declared. Skill tool declarations do not grant apps. Exa and Firecrawl are supplementary; MDE business tools and Mastra router integration remain SAN-1720. The built-in Bot is a development baseline until the supported remote adapter and actor context are proven.

Do not apply this package blindly to the existing Fintech volume: the current manually created MDE Bot and private /rentals skill could collide or survive package seeding. Verify supported migration/retirement and preserve existing records. Shared browser/computer is not a tenant boundary. Keep the current reference deployment unchanged until boot, reseed, two-user isolation, grants and actual MDE journeys pass. See SAN-1719 for identity integration.

References: https://github.com/CopilotKit/OpenBot/blob/v1.2.2/docs/configuration.md#tenant-package and https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.2.

## SAN-1718: separated operational storage and canonical MDE reads

### Local isolated storage

Use `examples/mde/compose.yaml` only for loopback QA. It uses the MDE image, embedded PostgreSQL and a project-specific named volume at `/var/lib/postgresql`. It explicitly clears `DATABASE_URL` and does not inherit a Supabase service key, database URL or an arbitrary server env file. It is not the multi-user deployment configuration.

In an ignored, permission-restricted QA environment file outside the image context, supply a dedicated Intelligence project key and URLs, a unique stable `MDE_QA_DEPLOYMENT_ID` (mapped to container `DEPLOYMENT_ID`; for an existing QA volume use its original identity, not a new one), a fresh `KEY_ENCRYPTION_KEY` (32 bytes base64), and a fresh `OPENBOT_INSTALL_TOKEN`. Supply an OpenAI key only if the QA model needs it. Keep the encryption key and install token secure and stable across restart/restore; do not print or commit them. Use the documented install-token header for scripted QA, but do not assume it provides a sign-in boundary in team single-user mode. Compose creates a dedicated project network: choose a unique project name and attach no untrusted peers; loopback alone does not restrict containers on that network. A host or Docker administrator remains trusted. Verify missing, invalid and correct token behavior on the pinned image and document the result before relying on it. Use the original encryption key and deployment identity for an existing volume; a fresh identity/key requires a fresh volume. Never expose this single-user instance publicly or send real customer data to it.

```sh
# Run from repo root; use a separate Compose project, never the Fintech project.
docker compose --env-file /path/to/private-qa.env -p mde-data-qa -f examples/mde/compose.yaml up -d --build
docker compose --env-file /path/to/private-qa.env -p mde-data-qa -f examples/mde/compose.yaml restart mde
```

For backup, stop the isolated service and archive its named volume using a container with the source volume mounted read-only. Protect the archive and corresponding encryption key; restore into a **new** volume/project using the same image, deployment identity and key, with the original stopped. Validate the real API before removing the source. Never mount or replace the Fintech volume, and never use an older image as a substitute for restoring compatible data. Only delete disposable QA volumes created for this proof.

### Data ownership and handoff

| Owner | Data | Boundary |
| --- | --- | --- |
| OpenBot operational PostgreSQL | Workspace, bot configuration and operational records | Separate volume; no MDE credentials |
| CopilotKit Intelligence | OpenBot conversation/thread mapping and learning | Isolated QA identity/project; no production history migration |
| New Mastra runtime (SAN-1740) | Agent memory/storage as required | Separate from legacy Mastra tables; explicit thread mapping |
| Existing MDE Supabase | Apartments, events, leads, showings, memberships, business data and existing embeddings | Sole canonical business data source; current RLS/RPCs |
| Existing MDE runtime | Existing historical Mastra storage and application | Unchanged |

`data/reader.ts` is a server-only, read-only adapter for the existing Supabase Auth and Data APIs; it adds no server route, generic proxy, second search engine or dependency. It accepts trusted deployment configuration (HTTPS project origin and publishable/legacy anon key) and a **verified per-request user's access token** from the future SAN-1719 identity bridge. It confirms the user through Supabase Auth; the same user token is used for every Data API request. Never accept the configuration/token/embedding from a model or browser action; the transport override exists for tests. No service-role credentials are accepted. Create the reader per authorized actor/request, not as a shared singleton.

`rentals` and `events` return bounded first-page reads with explicit field projections, stable IDs, nullable price/currency/coordinates and source/strategy. Optional 768-dimensional query embeddings must be generated by the existing trusted `gemini-embedding-001` provider. The canonical MDE business database must expose the authenticated-only, SECURITY INVOKER `mde_hybrid_search_listings`/`mde_hybrid_search_events` RPCs from migration `20261129031604_san1718_atomic_hybrid_projection.sql` in [Open-mde’s business migration directory](../../supabase/README.md) (transferred unchanged from legacy PR #958). Rental neighborhood filtering occurs before semantic/keyword ranking and limiting; both RPCs return the full display projection in a single STABLE statement. The legacy search signatures remain compatible. Missing embedding uses the structured path; malformed vectors or embedding-only input return `invalid_input`. Unavailable RPC or zero hits logs only table and reason and uses bounded existing full-text content (`fts_content`), with stable ID order, **not relevance ranking**. Auth denial never triggers a fallback. Apply the canonical migration through the Open-mde business migration release preparation workflow before certifying hybrid results; never apply it to OpenBot operational storage. The data adapter intentionally is not a full concierge search/filter/ranking engine or a booking service. SAN-1742 integrates this read boundary and adapts existing domain tools and full query contracts; SAN-1719 supplies actor identity; SAN-1721 proves the real rental transaction. Ask MDE remains the existing built-in bot until the native Mastra integration is proven.

The adapter adds no approval, freshness or publication flags. Existing Supabase RLS remains authoritative. The live rental development switch is active and rental policies have a development path. Existing event public SELECT policy still limits reads to published/live rows (organizer and admin have their own policies); the event-domain owner must reconcile development discovery with the server phase without weakening private access. This read-only change does not modify live RLS, schema, or data.

### Verification

Run with pinned Bun 1.4.3:

```sh
bun install --frozen-lockfile --ignore-scripts
bun test tests/mde-data.test.ts tests/mde-package.test.ts
bun run format:check
```

Development proof on the merged PR #2 base: built the MDE image, booted with a fresh isolated volume, created one synthetic private QA bot through the documented OpenBot API, restarted and restored a cold archive into a distinct volume. The Ask MDE seed and synthetic bot retained their original IDs without duplicates. The first boot exposed the required install-token setting; the Compose definition now requires it. No Fintech or business storage was mounted or modified. Two existing non-admin MDE QA actors (renter and broker) authenticated through the existing trusted 1Password browser launcher; each read three real apartments and three events with exact actor-scoped DB readback of IDs, prices, currency and coordinates, got three Laureles full-text results, exercised the existing listing pgvector RPC with a visible indexed vector, and could read their own profile but not the other's. No tokens, private screenshots, business writes or new identities were saved. The live vector columns are vector(768); a read-only EXPLAIN for the bounded Laureles lookup uses `idx_apartments_neighborhood`. No new index is needed. The original proof used the legacy RPC; the subsequent ranked-projection correction requires the canonical migration in this PR. Local rollback-only PostgreSQL regression proves filtered ranking, projected fields, legacy compatibility and actor denial; the new live Data API contract has not yet been deployed or verified.

Remaining proof is deliberately distinct: actual OpenBot shared login/consumer isolation (SAN-1719), new Mastra storage and native tool invocation (SAN-1740/1742/1720), complete persisted viewing (SAN-1721), independent authorization review and hosted CI. The two-actor data proof is not a claim that the new OpenBot SSO or private computer isolation already works.
