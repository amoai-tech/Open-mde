# MDE multi-user Rentals — verified audit and implementation plan

Owner: Rentals delivery ([SAN-1727](https://linear.app/amo100/issue/SAN-1727)) with identity, database, AI and QA workstreams.
Integration proof: [SAN-1721](https://linear.app/amo100/issue/SAN-1721), [SAN-1766](https://linear.app/amo100/issue/SAN-1766).
Status: prelaunch development. This is an implementation companion, not release approval and not a second backlog.

**Audit baseline:** 5 December 2026 (America/Bogota), GitHub `origin/main` `d874dada` (PR #57 merged).
The local checkout at `/home/sk/mde-open` was `4a790c84`, 464 commits behind; every source claim below was
re-read from `origin/main` or from the running service, never from the stale working tree.

## How to read this plan

| File | Workstream | Linear tasks |
| --- | --- | --- |
| [01 — Identity and session](01-identity-and-session.md) | One login, one canonical profile, trusted actor in the agent | SAN-1760, SAN-1719, SAN-1780 |
| [02 — Database and transactions](02-database-and-transactions.md) | Real reads, atomic viewing writes, row-level isolation | SAN-1761, SAN-1781 |
| [03 — Mastra agents and tools](03-mastra-and-tools.md) | Supervisor, specialist, typed tools, Studio capabilities | SAN-1720, SAN-1742, SAN-1762, SAN-1782 |
| [04 — QA and acceptance](04-qa-and-acceptance.md) | Harness, two-user isolation, journey proof, hand-off | SAN-1766, SAN-1721, SAN-1783, SAN-1784 |

Evidence labels used everywhere:

| Label | Meaning |
| --- | --- |
| **Verified (run)** | A command, HTTP call or SQL query was executed during this audit and its result is recorded. |
| **Observed (hosted)** | Read-only hosted metadata or a live HTTP response. Not a signed-in end-to-end proof. |
| **Source-only** | Read in `origin/main`. Does not mean deployed or working. |
| **Missing** | No implementation found where one is required. |
| **Blocked** | A real prerequisite is absent; the exact blocker is named. |

## 1. Executive summary

### What actually works today

- **Native login and workspace.** The development app (`https://mde-openbot-development.up.railway.app`)
  serves the branded MDE tenant, returns `200`, and offers Google sign-in. `OPENBOT_SINGLE_USER=false`.
- **One Ask MDE bot, privately connected.** `MDE_ASK_MDE_AGENT_TYPE=remote-mastra` and
  `PICKED_HARNESS_URL=http://mde-mastra.railway.internal:4213`. The `mde-mastra` service runs at the
  same revision `d874dada`, has no public domain, checks `/health`, and refuses every other route
  without `x-openbot-agent-token`.
- **Two Mastra agents.** `openbot` (generic) and `ask-mde` (tenant prompt read from
  `examples/mde/agents.yaml`). The tenant bot keeps the ten customer skills.
- **Real rental inventory.** The new Supabase project `gczueoawsjyockieqqqg` has 45 apartments,
  14 neighbourhoods, 500 ordered photo references, 19 partners and 19 memberships, and a
  `mde_private.search_rentals(...)` RPC with hard filters and deterministic ordering (execution under
  the restricted reader role is not yet proven).
- **A security-shaped schema.** 12 public tables all have RLS; column-level grants exist; the four MDE
  capability roles are `NOLOGIN`, `NOINHERIT`, `NOBYPASSRLS`; `anon`, `authenticated` and `service_role`
  are explicitly revoked; profiles are unique on `(identity_issuer, identity_subject)`.
- **Focused regression suite.** `bun test tests/mde-identity.test.ts tests/mde-profile-provision.test.ts
  app/tests/discovery-contract.test.ts agent-mastra/src/mastra/index.test.ts` → **114 pass, 0 fail**
  at `d874dada` (22.97 s). These are unit/integration tests with synthetic service responses.

### What does not work

- **Nothing deployed can read or write the business database.** `mde-mastra` has no business DSN and
  `mde-openbot` has none. No `mde_*` login role exists; the only working connection is the migration
  owner `postgres`. So the model has no path to the 45 apartments.
- **The deployed app has no writing path for a viewing.** Zero viewing functions, zero INSERT/UPDATE
  policies on `leads`/`showings`/`idempotency_keys`, zero rows in all three tables. PR #61 adds the
  writer and the function, but it is **unmerged and not hosted**.
- **The agent has no business tools at all.** The local Studio at the deployed code revision reports two
  agents with `tools: {}`, `agents: {}`, `workflows: {}`; there are no knowledge bases, no MCP clients and
  no input/output processors.
- **No verified customer identity reaches Mastra.** The managed token authenticates the service, not
  the person. Run context entries contain the signed run assertion, Bot id, tool list and guidance —
  no person id, and the harness verifies none of it.
- **Profile provisioning is not deployed.** `POST /mde/business/profile` returns **404** live. The
  Dockerfile defaults `VITE_MDE_PROFILE_SYNC=0`, so the deployed build normally does not attempt it.
- **The only saved QA browser session is dead.** Replaying it lands on `/sign` with
  `GET /api/v2/people/me/organizations → 401`. No second QA account state exists
  (`~/.local/state/mde-qa/account2.json` absent).

### The single most important next action

**Build and prove the viewing transaction against a disposable database now** — one
`request_viewing` function that writes one idempotency receipt, one lead and one showing atomically,
plus the restricted writer role and grants it needs (SAN-1761). It is independent of the unresolved
identity-transport question, it is the only thing that turns 45 read-only rows into a customer
journey, and every later task depends on it. Run it in parallel with the SAN-1780 investigation; do not
wait for an MCP OAuth decision before writing SQL.

## 2. The customer journey today, step by step

What a real customer would experience on the development URL right now:

| Journey step | Today | Evidence |
| --- | --- | --- |
| Customer login | The branded page offers Google sign-in; no fresh sign-in was performed. A stale saved session is rejected, which is correct fail-closed behaviour | `GET /api/v2/organizations/default/deployment → 200`; saved state → `/sign`, `people/me → 401` |
| Apartment search | The model can answer, but only from public web research or general knowledge. It cannot see MDE's 45 apartments | No tool, no DSN, no login role |
| Property details | No deterministic detail read; a web page could be cited, an MDE row cannot be fetched by ID | No detail tool/RPC |
| Comparison | Model text only; no selected real records | No comparison tool; SAN-1794 Todo |
| Viewing request | Deployed: cannot persist. PR #61 adds `request_viewing` (unmerged, not hosted) | 0 leads, 0 showings, 0 receipts; function source-only |
| Saved transaction | Nothing to save | Same |
| Assigned broker | No assignment path from a viewing, and agency staff cannot be assigned at all (see D3) | Leads FK + unique landlord user |
| Customer status | No read-back tool or page | No `list_my_viewings`; SAN-1781 Todo (parent SAN-1779) |

Plain-English version: **the shop window is built and the shelves are stocked, but the door is locked
and the till is missing.** Chat, branding, login and inventory exist; the customer cannot yet buy,
book or read back anything from MDE's own data.

## 3. Verified progress tracker

Status column is Linear's status on 5 December, not a completion judgement. "Evidence" means what was
actually verified in this audit.

| Linear task | Actual status | Implementation evidence | Missing work | Dependencies | Priority | Next action |
| --- | --- | --- | --- | --- | --- | --- |
| [SAN-1760](https://linear.app/amo100/issue/SAN-1760) identity, roles, permissions | Done (Linear) / **partial hosted** | `examples/mde/data/{identity,provision,profile-http,server}.ts`; 114 tests pass; 3 profiles; unique issuer+subject | No deployed ingress; no `mde_profile_login`; second QA user; live provisioning | SAN-1758, SAN-1759 (both Done) | P0 | Keep implementation; prove one real session → one row through a supported route |
| [SAN-1720](https://linear.app/amo100/issue/SAN-1720) native OpenBot ↔ Mastra | In Progress / **runtime deployed** | `mde-mastra` at `d874dada`, private, token-gated; `ask-mde` registered when enabled (local Studio shows it); `/health` 200 | Authenticated tool round trip; actor transport; deployed-version read-back in task | SAN-1741 (Done), SAN-1717 (Done) | P0 | Add one harmless typed tool and prove streamed result + continuation |
| [SAN-1719](https://linear.app/amo100/issue/SAN-1719) shared login | In Progress / **login works, profile does not** | Google sign-in; native person endpoint exists (401 without session); `MdeProfileSync` behind build flag | Profile sync activation; workspace switch; expiry/revocation proof; two users | SAN-1760, SAN-1717 | P0 | Decide the same-origin profile route (with SAN-1780) |
| [SAN-1780](https://linear.app/amo100/issue/SAN-1780) trusted customer identity in Mastra | In Progress / **A and B closed** | Assertion is HMAC with the server vault key and no verifier; MCP OAuth mints no OpenBot claim | Candidate C (session-bound token + same-origin ingress) | none | P0 | Implement Candidate C; do not reopen A/B |
| [SAN-1761](https://linear.app/amo100/issue/SAN-1761) rental database and transactions | In Progress / **S0 source-only** (PR #61, unmerged) | PR #61 head `a6d45cb7`: writer/login, `request_viewing`, detail, revocation; `run_viewing_local.sh` PASS locally | Hosted release (SAN-1763); roleless-owner check; tuple cursor; partner-match check | SAN-1759 (Done), SAN-1760 | P0 | Review/merge #61, then release via SAN-1763 |
| [SAN-1742](https://linear.app/amo100/issue/SAN-1742) supervisor + Rentals specialist | Todo / **nothing built** | 2 agents, 0 sub-agents, 0 tools | Specialist registration; typed fixture; delegation denial; UI fixture | SAN-1780, SAN-1720, SAN-1719 | P0 | Prepare fixture DTO + delegation test; do not gate first tool on it |
| [SAN-1762](https://linear.app/amo100/issue/SAN-1762) real rental tools + viewing | In Progress / **nothing built** | No tools in repo; no DSN | Six operations; actor binding; client-minted consent; idempotent write; parity tests | SAN-1742, SAN-1720, SAN-1760, SAN-1761 | P0 | Implement search + details against local DB now |
| [SAN-1766](https://linear.app/amo100/issue/SAN-1766) multi-user QA | In Progress / **harness absent** | No MDE e2e spec; PR #48 merged session reuse; PR #51 open | Two-account harness; 15-row ledger; mobile; restart | none | P0 | Build deterministic fixtures + two contexts |
| [SAN-1721](https://linear.app/amo100/issue/SAN-1721) complete live journey | In Progress / **not demonstrated** | 0 leads/showings; QA session dead | Signed-in search→viewing→receipt→broker→status | SAN-1768, SAN-1723, SAN-1762, SAN-1719, SAN-1720 | P1 | Prepare fixtures now; prove after the transaction + actor land |
| [SAN-1781](https://linear.app/amo100/issue/SAN-1781) customer-scoped viewings read | Todo / **source-only** (PR #61, unmerged) | `list_my_viewings` with explicit predicate; A=1/B=0 local probe | Broker queue read (`list_broker_leads`) and tool wiring | none | P1 | Add broker read + wire after Candidate C |
| [SAN-1782](https://linear.app/amo100/issue/SAN-1782) connect viewings to Ask MDE | Todo / **nothing built** | No tool; no MCP connection | One `getMyViewings` tool on the chosen identity path | SAN-1760, SAN-1761, SAN-1781, SAN-1780 | P1 | Reassess after SAN-1780; may be subsumed by native tools |
| [SAN-1783](https://linear.app/amo100/issue/SAN-1783) cross-customer isolation | Todo / **nothing built** | No records to isolate; no harness | 13-row matrix on two real sessions | SAN-1782 | P1 | Reuse SAN-1766 harness, not a second one |
| [SAN-1784](https://linear.app/amo100/issue/SAN-1784) final integration decision | Todo / **nothing built** | Depends on 1783's evidence | Confirm decision, exact-head CI, release, hand-off | SAN-1783 | P1 | Close after 1783; do not repeat the investigation |

Additional genuine dependencies not in the requested table:

- **SAN-1763** (test and safely release the database) is a hard dependency for any hosted schema change.
  SAN-1761 can write drafts and local probes, but the hosted join must go through SAN-1763's release.
- **SAN-1725** (shared discovery contract) owns the result DTO used by search. Do not invent a second
  contract inside the tool.
- **SAN-1768** (authorized media) is required before photo-bearing detail cards are truthful.
- **SAN-1727** is the parent feature; it should not be used as a fifth proof task.

## 4. Architecture assessment

### 4.1 Current deployed architecture (verified)

```mermaid
flowchart LR
  B["Customer browser<br/>Google / Better Auth"] -->|HTTPS| O["mde-openbot<br/>OpenBot v1.2.7 image<br/>d874dada"]
  O -->|"x-openbot-agent-token<br/>private network"| M["mde-mastra<br/>Core 1.87.0 / CLI 1.41.0<br/>port 4213, no public domain"]
  M -->|model calls| G["OpenBot model gateway<br/>gpt-6-luna"]
  O --> OP[("OpenBot operational<br/>Postgres volume<br/>127 MB")]
  M -. "no DSN configured" .-> X["MDE business Supabase<br/>gczueoawsjyockieqqqg"]
  O -. "no DSN configured" .-> X
  X --> T["12 tables · 45 apartments<br/>0 leads · 0 showings · 0 receipts"]
  B -. "POST /mde/business/profile" .-> R["404 — no ingress"]
```

What this means in practice:

- Chat works because the browser talks to OpenBot and OpenBot talks to Mastra.
- Business data does not work because **the dotted lines do not exist**. The separation is currently
  physical, not just logical.
- The profile route is not mounted, so the browser's optional sync call would 404 if enabled.

### 4.2 Target architecture (smallest complete version)

```mermaid
flowchart LR
  B["Customer browser"] -->|session cookie| O["OpenBot<br/>native session, workspace, chat"]
  O -->|"verified actor<br/>(SAN-1780 bridge)"| M["mde-mastra<br/>supervisor + rental tools"]
  M -->|"SET LOCAL mde.business_actor_id<br/>restricted login"| DB[("MDE business Supabase<br/>RLS + RPCs")]
  M -->|"search_rentals / request_viewing<br/>list_my_viewings"| DB
  DB -->|"one lead + one showing + one receipt"| BQ["Broker queue<br/>(same database, membership-scoped)"]
  O -->|"native history"| H[("OpenBot operational DB")]
```

Rules that make it safe:

1. The browser never supplies a customer id, role or business id.
2. The model never supplies an actor. The tool reads it from server-owned request context.
3. The runtime login holds only `NOLOGIN` capability roles and has no direct table privileges.
4. Every transaction sets `mde.business_actor_id` with `SET LOCAL`, inside the transaction, and never
   on a pooled session.
5. RLS is the second line of defence; each tool also names the actor predicate explicitly.

### 4.3 Data ownership map (verified)

| Record | Canonical owner | Key relationship | Who may read today | Who may write today |
| --- | --- | --- | --- | --- |
| Customer profile | `public.profiles` | unique `(identity_issuer, identity_subject)` | `mde_profile_writer` (own issuer/subject), `mde_business_reader` (self) | `mde_profile_writer` via `ensure_profile` only |
| Business | `public.partners` | `profile_id`, optional `landlord_profile_id` (unique) | owner or member | nobody (no write grant/policy) |
| Membership | `public.partner_members` | PK `(partner_id, profile_id)`, role owner/manager/agent/member | self | nobody |
| Staff role | `public.user_roles` | unique `(user_id, role)`, revoked/expiry | self | only trusted role actor, audit trigger |
| Property owner | `public.landlord_profiles` | `user_id` unique | nobody | nobody |
| Listing | `public.apartments` | `landlord_id` → landlord; `created_by` | rental reader (column-limited) | nobody |
| Lead | `public.leads` | customer, apartment, landlord, assigned agent, optional partner, request key | customer or assigned agent | nobody |
| Showing | `public.showings` | one per lead (`UNIQUE lead_id`) | via visible lead | nobody |
| Receipt | `public.idempotency_keys` | `(actor, operation, key)` | actor | nobody |
| Media reference | `public.rental_listing_images` | `listing_id`, ordered | rental reader | nobody |
| Neighbourhood | `public.neighborhoods` | reference | anon/authenticated/rental reader | nobody |

Read is genuinely restricted. **Write is absent for every business record**, by design of the current
activation: the schema was released without runtime write credentials.

### 4.4 Trusted identity flow — what exists, what is missing

```mermaid
sequenceDiagram
  participant C as Customer
  participant O as OpenBot
  participant M as Mastra
  participant D as Supabase
  C->>O: Google sign-in
  O-->>C: Better Auth session cookie
  Note over O: Person verified server-side
  O->>M: run + context entries
  Note over O,M: A/B closed: no verifiable OpenBot person claim<br/>Candidate C session-bound token pending
  M->>D: tool call
  Note over M,D: No actor, no DSN, no login role yet
```

The bridge decision is now evidence-based (details in [01](01-identity-and-session.md)):

1. **Signed run assertion — NO-GO.** It is HMAC-SHA256 with the server's `KEY_ENCRYPTION_KEY` (also the
   vault key), has no public key/JWKS/introspection route, and the deployed harness does not hold the key.
   `actorId` is an OpenBot user id, not `profiles.id`.
2. **Native MCP OAuth — NO-GO for one login.** OpenBot is an OAuth client; the token is minted by the MCP
   server's own AS. No OpenBot person claim reaches the server, and `oba_` has no external audience.
3. **Session-bound MDE actor token — the only remaining path.** Mint behind the reviewed same-origin
   ingress, bind to the native session, verify signature/aud/iss/exp and session revocation per operation.

Whichever wins, the rule is identical: **the model's arguments never grant authority**, and a tool call
without a verified actor fails closed.

### 4.5 Multi-tenant permission matrix (verified against schema)

| Stakeholder | Required capability | Schema support | Working today | Verdict |
| --- | --- | --- | --- | --- |
| Customer | Own favourites, preferences, viewings | profiles, leads (own), no favourites/preferences tables | Read policy only | **Partial** |
| Property owner | Own properties, authorized staff | landlord_profiles, apartments.landlord_id, partners | Read-only; no create/update | **Partial** |
| Broker | Assigned leads and viewings | user_roles `broker`, leads.assigned_agent_id | Assignment FK forces the landlord's own user | **Blocked for agency staff** |
| Agency | Multiple brokers and properties | partners + partner_members (`agent`) | Membership exists; no tenant-scoped lead check; no write | **Partial** |
| Event organizer | Own events, attendees, ticket sales | no event tables | none | **Missing** |
| Restaurant operator | Own restaurant, reservations | no venue tables | none | **Missing** |
| Venue manager | Own venues, bookings | no venue tables | none | **Missing** |
| Super Admin | Authorized platform management | user_roles `super_admin` | no admin RPC; DB owner only | **Missing in app** |
| Any user | Multiple businesses | partner_members supports it | no workspace resolution | **Schema only** |

**Does a user in two businesses see unrelated records?** In the schema, no: lead visibility requires
`assigned_agent_id = actor` plus a live broker/owner role, and partner reads require membership. But the
role is **global**, not scoped to a business, and no service enforces membership yet. The plan therefore
adds an explicit membership predicate at the tool/RPC boundary rather than relying on role names.

### 4.6 What "multi-tenant" means here, in plain English

One database holds several kinds of business. A tenant is not a separate database; it is a row-owner
relationship plus a membership check. "Alice works for Agency A" is one row in `partner_members`.
"Alice may see this lead" is true only when the lead belongs to Agency A **and** Alice is a current
member **and** she is the assigned agent (or an owner/manager, once that transition exists). The
database must be able to answer that question even if the AI is confused, which is why the predicate
belongs in SQL as well as in the tool.

## 5. Gap and risk analysis

### 5.1 Verified defects

| # | Problem | Evidence | Impact | Recommended fix | Task owner |
| --- | --- | --- | --- | --- | --- |
| D1 | No deployed component can reach the business DB | `mde-mastra` env has no DSN; `mde-openbot` env has none; no `mde_*` login role; only `postgres` connects | Search, details, viewings all impossible live | Add one restricted `NOINHERIT` login, held only by the Mastra service; DSN in 1Password → Railway | SAN-1761 + SAN-1762 |
| D2 | No viewing write path | 7 functions, none for viewing; 14 policies are 12 SELECT + 1 INSERT + 1 UPDATE (profiles only); 0 rows | The core milestone cannot persist | Add `request_viewing` SECURITY DEFINER owned by a non-login role, `FORCE RLS`, explicit INSERT policies, EXECUTE only to a writer role | SAN-1761 |
| D3 | Agency brokers cannot be assigned | `leads (landlord_id, assigned_agent_id)` → `landlord_profiles(id, user_id)`; `landlord_profiles.user_id` UNIQUE | "Assigned broker" only works for the owner, not agency staff | Add nullable `assigned_partner_id`/`assigned_member_profile_id` FK to `partner_members(partner_id, profile_id)`, a pair CHECK, and `assigned_partner_id = partner_id`; keep owner fallback | SAN-1761 |
| D4 | No customer read-back | No `list_my_viewings`; `mde_business_reader` can read own leads but nothing sets the actor | "Customer status" impossible | Add `list_my_viewings` beside the write RPC, `EXECUTE` to the reader role, predicate `user_id = business_actor_id()` explicitly; no `apartments` join | SAN-1781 |
| D5 | Profile provisioning is not deployed | `POST /mde/business/profile → 404`; sync flag defaults off; DSN expects `mde_profile_login...` which is absent from `pg_roles` | New customers never get a profile row; only 3 exist | Decide a supported ingress (brand-new task decision, not a new auth system); then provision login + binding and enable the flag | SAN-1760 + SAN-1719 + SAN-1780 |
| D6 | No verified actor reaches Mastra | Context entries: Bot id, tools, assertion, model route, guidance; no person; harness verifies none | Private tools would be unsafe or impossible | SAN-1780 decision; verify assertion first, then MCP OAuth, then short-lived token | SAN-1780 |
| D7 | Agent has no business tools | Local Studio: `tools {}`, `agents {}`, `workflows {}`; no knowledge/MCP | No search, details, compare, view, read-back | Register 5 typed tools; keep Studio otherwise empty | SAN-1742 + SAN-1762 |
| D8 | Role is global, not tenant-scoped | `user_roles` unique `(user_id, role)`; lead policy checks assignment + role, not membership in the lead's partner | A stale or misassigned role could cross a business boundary | Add membership/partner predicate to the tool/RPC; consider partner-scoped roles later | SAN-1761 |
| D9 | No audit trail for viewing writes | No audit table for leads/showings; only role audit exists | Cannot answer "who created this request" beyond timestamps | Use the idempotency receipt as the S0 audit record (actor, operation, key, hash, response, timestamps); add events with the broker status workflow (SAN-1728) | SAN-1761 |
| D10 | Media bucket has no limits | `storage.buckets`: `file_size_limit null`, `allowed_mime_types null` | Abuse/cost risk once uploads open (SAN-1769) | Set limits and per-path policies before enabling upload | SAN-1769 (later) |
| D11 | `partner_members` has no revocation column | Columns are `partner_id`, `profile_id`, `role`, `created_at`, `updated_at`; removing a member means deleting the row, which the planned lead FK then refuses | A revoked member cannot be represented without losing or reassigning leads | Add `revoked_at`; require `is null` in every membership and broker predicate; soft-revoke normally and reassign before any hard delete | SAN-1761 |

### 5.2 Potential risks

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Business actor supplied through a settable GUC | Any login can `SET mde.business_actor_id`; it is not authentication | Only the trusted service holds the writer login; set it with `SET LOCAL`; never expose raw SQL to the model; add a forged-GUC denial test and never accept the actor from tool input |
| Pooled connection retains actor context | A leaked GUC becomes cross-tenant read | Always `SET LOCAL` inside the transaction; use a `NOINHERIT` login; add a probe that reuses a connection across two actors |
| Unique `(id, user_id)` pair on landlord profiles | One owner per profile; an agency principal cannot own several landlord profiles | Treat partner as the agency and members as staff; revisit only if a multi-owner agency is a real requirement |
| Search RPC has no total | UI cannot honestly show "45 results" | Return "showing N" or add a reviewed count; do not invent a total |
| 14 apartments lack coordinates, 21 lack photos | Map and gallery gaps | Honest placeholders; never fabricate pins or images |
| Open PRs touching the same docs | PR #58 reorganises `docs/mde/plan/`; PR #55 fixes stale guides | Base this folder on `origin/main`; do not edit `docs/mde/README.md` in the same change |

### 5.3 Unknowns to resolve (not defects yet)

1. Can the reviewed Caddy ingress be deployed on Railway without breaking the native OAuth callbacks
   and WebSocket routes? That is the remaining Candidate C prerequisite.
2. Can the profile service check native session revocation cheaply enough per operation, or must the
   token be re-minted per run?
3. Why `auth.users` has 7 rows while only 3 profiles exist; confirm there is no second login path.
4. Whether OpenBot exposes a supported same-origin extension point in the pinned backend image.
5. Whether the 45 imported listings' provenance and media rights are truthful for every row.

### 5.4 Duplicate or obsolete work

| Item | Finding | Recommendation |
| --- | --- | --- |
| SAN-1782 (MCP tool) vs native Mastra tools | If the actor bridge works inside Mastra, a separate MCP server duplicates the same tool | Decide after SAN-1780; keep one implementation |
| SAN-1783 vs SAN-1766 isolation | Same two-user denial, restated as a 13-row matrix | Use SAN-1766 as the harness; SAN-1783 supplies the matrix rows |
| SAN-1784 vs SAN-1780 decision | Both produce a decision artefact | Author the GO/NO-GO once in SAN-1780; 1784 confirms only |
| docs saying Core 1.86.0 / CLI 1.40.2 | Actual is 1.87.0 / 1.41.0 after PR #57 | Fix when PR #55 lands; do not fork the doc |
| Rental plan baseline `10307334` | Main is `d874dada` | Refresh the baseline in the owning doc |

## 6. Implementation plan (summary)

### 6.1 Workstreams

| Workstream | Goal | Tasks | Can start now? |
| --- | --- | --- | --- |
| A — Identity | One login, one profile, trusted actor | SAN-1760 (verify), SAN-1719, SAN-1780 | Yes: Candidate C ingress/token design; A/B are closed |
| B — Database | Real reads, atomic writes, isolation | SAN-1761, SAN-1781 | **Yes, immediately** |
| C — AI | Supervisor, specialist, six operations (five outcomes) | SAN-1720 (verify), SAN-1742, SAN-1762 | Yes: tools against a local disposable DB |
| D — QA | Proof of the journey and privacy | SAN-1766, SAN-1721, SAN-1783, SAN-1784 | Yes: fixtures and two contexts |

### 6.2 Ordered slices

| Slice | Deliverable | Exit evidence | Tasks |
| --- | --- | --- | --- |
| S0 | Disposable DB with writer/login, `request_viewing`, `list_my_viewings`, `get_rental_details`, `list_broker_leads`, grants, owner-as-broker write + seeded agency membership read | Probe: one lead/showing/receipt; expired replay; changed payload; rollback; two customers; owner/agency/outsider reads; revocation; no apartment UPDATE | SAN-1761, SAN-1781 |
| S1 | Typed tools on the local harness with a synthetic actor | Search returns real order; details by ID; request writes once; read-back returns own rows | SAN-1762, SAN-1742 (fixture) |
| S2 | Candidate C session-bound token behind the same-origin ingress | Forged/expired/logged-out denied; one real signed-in run | SAN-1780 |
| S3 | Hosted release of the schema + restricted login | Applied via SAN-1763; agent reads 45 rows; receipts exist | SAN-1761, SAN-1762, SAN-1763 |
| S4 | Two-user browser proof | Search → viewing → receipt; B cannot see A's rows; 390 px works | SAN-1766, SAN-1721 |
| S5 | Decision close-out and hand-off | Matrix complete; exact SHA; rollback; Linear updated | SAN-1783, SAN-1784 |

### 6.3 S0 status and the remaining first task

**Source-only, not accepted:** PR #61 (head `a6d45cb7`, unmerged, not hosted).
`bash supabase/probes/run_viewing_local.sh` passes locally; the deployed app still has no writing path.

**In #61 at `a6d45cb7`:**

1. `mde_business_writer` (NOLOGIN/NOINHERIT/NOBYPASSRLS) owning `request_viewing`, and
   `mde_business_login` as the only runtime login (`SET` on the two reader roles, `EXECUTE` on the write
   function, **no** `SET` on the writer).
2. INSERT **and SELECT** policies on `idempotency_keys`, `leads`, `showings`, plus writer lookup policies
   on `apartments` and `landlord_profiles`. Not yet on `user_roles`.
3. `request_viewing` (hash inside; future check only for a new write), `list_my_viewings` (timestamp-only
   cursor), and `get_rental_details`. `list_broker_leads` is not implemented yet.
4. `partner_members.revoked_at`, the membership predicate, assignment columns and the pair CHECK. The
   `assigned_partner_id = partner_id` check and the live-role check are not implemented yet.
5. Column-level grants and no `apartments` `UPDATE`.
6. Probe: transaction, replay (including expired), changed payload, rollback, concurrency, A/B reads,
   owner/agency/outsider reads, soft revocation, hard-delete refusal, `NOLOGIN` + terminate. It does not
   yet cover a roleless owner or tied-time pagination.

**Still required for S0 before merge:**

1. Writer `SELECT` on `user_roles` (live `broker`/`owner` rows only) plus column grants, and the `MDE05`
   check in `request_viewing`.
2. `assigned_partner_id = partner_id` in the constraint and predicate.
3. Keyset `(created_at, id)` cursors for both read functions.
4. `mde_private.list_broker_leads` and its positive/negative probe.
5. Probe 17 (roleless owner) and probe 18 (tied timestamps).

Do not mark DB acceptance as passed until #61 merges and SAN-1763 releases it. No hosted DDL, no UI,
no OAuth.

## 7. Parallel execution roadmap

```mermaid
flowchart TD
  subgraph Now
    B1["B: SAN-1761 transaction + grants<br/>disposable DB"]
    C1["C: SAN-1762 search/details tools<br/>synthetic actor"]
    A1["A: SAN-1780 Candidate C<br/>ingress + session token"]
    D1["D: SAN-1766 two-account harness<br/>fixtures + ledger"]
  end
  B1 --> J1["Join 1: local search → viewing → read-back<br/>real SQL, synthetic actor"]
  C1 --> J1
  J1 --> J2["Join 2: hosted release (SAN-1763)<br/>restricted login + DSN"]
  A1 --> J3["Join 3: actor transport implemented<br/>forged actor denied"]
  J2 --> J4["Join 4: signed-in journey<br/>SAN-1721"]
  J3 --> J4
  D1 --> J4
  J4 --> F1["SAN-1783 isolation matrix"]
  F1 --> F2["SAN-1784 decision + hand-off"]
```

| Lane | Critical path? | Why |
| --- | --- | --- |
| B — Database transaction | **Yes** | Everything that persists depends on it |
| C — Tools | **Yes** (after B's schema shape) | No tool, no journey |
| A — Actor transport | **Yes**, but independent until Join 3 | Blocks hosted private data, not local SQL |
| D — QA harness | No, but start now | Long lead time; proves the others |
| UI cards/details | No | Reuse chat + A2UI; do not block the transaction |

## 8. Testing and deployment plan

### 8.1 Commands that exist today

```bash
# Focused regression at the audited revision (114 pass, 0 fail on 5 Dec 2026)
bun test tests/mde-identity.test.ts tests/mde-profile-provision.test.ts \
  app/tests/discovery-contract.test.ts agent-mastra/src/mastra/index.test.ts

# Disposable PostgreSQL probes (Docker required; not run in this audit)
bash supabase/probes/run_identity_local.sh
bash supabase/probes/run_rentals_local.sh
bash supabase/probes/run_supabase_rebuild_local.sh

# Repository checks
bun run format:check && bun run lint && bun run typecheck
```

### 8.2 New probes required by S0

| Probe | Expected |
| --- | --- |
| `request_viewing` first call | 1 receipt (completed), 1 lead, 1 showing, status `requested` |
| Same key, same hash | Same receipt and IDs; still 1/1/1 |
| Same key, different `scheduled_at` | Conflict; no new rows (no caller hash) |
| Concurrent same key | Exactly one commit; the loser returns the receipt or a retryable conflict |
| Forced failure after lead insert | 0 receipts, 0 leads, 0 showings |
| Actor B reads A's rows | 0 rows (not an error) |
| Actor B calls with A's id in arguments | Argument rejected / ignored; no foreign row |
| Connection reuse A → B | B sees only B; no actor leak |
| Revoked broker role | Lead no longer visible to that actor |
| Revoked partner membership | Membership row remains, access stops |
| Login attempts `SET ROLE mde_business_writer` | `permission denied` |

### 8.3 Acceptance matrix

Status reflects this audit, not the target.

| Test | Expected result | Status | Evidence |
| --- | --- | --- | --- |
| Customer A login | Correct canonical profile | **Blocked** | Saved QA session → `/sign`; no fresh sign-in attempted |
| Customer B login | Different canonical profile | **Blocked** | `account2.json` absent |
| Shared inventory | Both can search real apartments | **Partial** | SQL has 45 rows; no runtime role/session proof |
| Customer privacy | Neither sees the other's viewings | **Not tested** | 0 viewings; read RPC missing |
| Broker isolation | Brokers see only authorized leads | **Not tested** | 0 leads; D3 blocks agency staff |
| Business isolation | No unrelated business records | **Not tested** | No service enforces membership yet |
| Multiple memberships | Correct workspace | **Not tested** | Schema supports; no resolver |
| Super Admin | Authorized admin operations | **Not implemented** | No admin RPC/policy |
| Forged identity | Request denied | **Not tested** | No actor verification exists to test |
| Revoked membership | Access denied | **Not implemented** | `user_roles` has `revoked_at`; `partner_members` does not (D11) |
| Rental search | Actual matching records | **Partial** | `search_rentals` exists; 45 rows; restricted-role execution not proven |
| Empty search | Honest empty result | **Not tested** | RPC returns an empty set by design |
| Comparison | Correct selected references | **Not implemented** | No tool/page |
| Viewing request | One lead + one showing | **Fail** | No function; 0 rows |
| Duplicate request | No duplicate transaction | **Not implemented** | No receipt path |
| Transaction failure | Atomic rollback | **Not implemented** | No function |
| Browser refresh | Conversation/state restored | **Blocked** | Signed-in session unavailable |
| Mobile 390 px | Functional | **Not tested** | No signed-in session |
| Railway restart | State preserved | **Not tested** | Volume exists (127 MB); no restart drill |
| AI failure | Clear recovery | **Not tested** | No business tool to fail |

### 8.4 Deployment and rollback

1. Build/push through the normal CI; no direct hosted DDL.
2. Release the schema via SAN-1763: reviewed migration, ledger check, backup, restore proof on
   disposable infrastructure, then single-writer apply.
3. Add the restricted login and DSN through 1Password → Railway variables; never print either. Disable
   it with `ALTER ROLE ... NOLOGIN` **and** `pg_terminate_backend` for its sessions; `NOLOGIN` alone
   leaves pooled connections alive.
4. Deploy `mde-mastra` with the tools and a feature flag (`MDE_RENTAL_TOOLS=1`); keep the previous
   image digest recorded for rollback.
5. Verify `/health`, authenticated capabilities, one signed-in search, one viewing, then read-back.
6. Rollback: disable the flag, redeploy the previous digest, revoke the login, and leave committed
   rows intact (they are business records, not cache).

## 9. Recommendations

1. **Do not build an MCP viewing server.** Candidate B is closed: it would add a second login and still
   carry no OpenBot person claim. Build Candidate C (session-bound token behind the same-origin ingress);
   SAN-1782 then reuses the native tools instead of a second server.
2. **Keep the first journey chat-first.** Native A2UI cards plus tool results need no new backend
   route. The released backend image does not serve `/mde/business/profile` (404), and no documented
   tenant API hook was found in the inspected contracts. Manual account pages are a later problem, not a
   prerequisite.
3. **Two roles and two functions beat a new service.** A restricted writer capability, one runtime login,
   `request_viewing` and `list_my_viewings` are the whole backend delta for the milestone.
4. **Membership checks are in S0; agency staff assignment can follow.** S0 ships the assignment columns,
   the `assigned_partner_id = partner_id` check, the live-membership predicate and a seeded agency lead
   read. Assigning an agency agent from the write path is a capability increment, not a deferred
   authorization check.
5. **Do not populate Studio for its own sake.** Knowledge, MCPs, workflows and input/output processors
   should appear when a real feature needs them. One error processor already exists
   (`progress-reminder.ts`); that is enough for now.
6. **Correct stale guidance in one place.** Mastra is 1.87.0/1.41.0, not 1.86.0/1.40.2; the plan
   baseline is `d874dada`, not `10307334`; the hosted ledger has 6 receipts against 7 files, and the
   missing `20261202202718` reconcile must be handled by SAN-1763, not replayed blindly.
7. **Keep the MCP chain short.** Author the GO/NO-GO once (SAN-1780), run one isolation matrix
   (SAN-1783 using SAN-1766's harness), and close (SAN-1784). Do not create parallel decision docs.
8. **Record the QA gap honestly.** The saved session is dead and there is no second account. A
   "blocked" row is more useful than a fabricated pass, and the owner already has QA credentials in
   Railway variables for the re-authentication step.

## 10. Recommended execution order

1. **SAN-1761** — writer role, write policies, `request_viewing`, `list_my_viewings`, local probe. *(S0)*
2. **SAN-1780** — inspect one real run's assertion; publish the GO/NO-GO draft. *(in parallel)*
3. **SAN-1766** — two-account harness and fixtures; no LLM grader. *(in parallel)*
4. **SAN-1762** — search and details tools against the disposable DB; then `requestViewing`/`getMyViewings`
   with a synthetic actor. *(S1)*
5. **SAN-1760 / SAN-1719** — implement the chosen profile/actor transport; enable the sync flag.
6. **SAN-1763** — hosted release of schema + login; verify one real search.
7. **SAN-1742** — register the Rentals specialist and fixture delegation; prove child denial.
8. **SAN-1721** — signed-in search → viewing → receipt → broker → status; desktop and 390 px.
9. **SAN-1783** — isolation matrix on two real sessions, reusing the harness.
10. **SAN-1784** — confirm the decision, run exact-head CI, document rollback, hand off to SAN-1727.

**Start with step 1 today.** It needs no credentials, no deployment and no identity decision, and it
unlocks every later step.
