# 02 — Database, grants and the viewing transaction

Linear: [SAN-1761](https://linear.app/amo100/issue/SAN-1761), [SAN-1781](https://linear.app/amo100/issue/SAN-1781).
Release owner: [SAN-1763](https://linear.app/amo100/issue/SAN-1763). Contract owner for search results: SAN-1725.

## 1. Verified state of the new database

Project `gczueoawsjyockieqqqg`, read-only catalog on 5 December 2026.

| Object | State |
| --- | --- |
| Public tables | 12: profiles, user_roles, landlord_profiles, partners, partner_members, neighborhoods, apartments, rental_listing_images, rental_listing_sources, leads, showings, idempotency_keys |
| Rows | 45 apartments, 14 neighbourhoods, 500 images, 19 partners, 19 members, 3 profiles, 15 roles, **0 leads, 0 showings, 0 receipts** |
| RLS | Enabled on all 12 |
| Policies | 14 total: 12 SELECT, 1 INSERT (profiles), 1 UPDATE (profiles). **No write policy for any business record.** |
| Private functions | `search_rentals`, `business_actor_id`, `ensure_profile`, `audit_user_role`, `prevent_role_history_removal` |
| Public functions | `mde_neighborhood_updated_at`, `rls_auto_enable` |
| Capability roles | `mde_rental_reader`, `mde_business_reader`, `mde_profile_writer`, `mde_profile_runtime` — all `NOLOGIN`, `NOINHERIT`, `NOBYPASSRLS` |
| Login roles | **None for the business database.** The only working login is `postgres`, the owner. |
| Data API | `anon`, `authenticated`, `service_role` have no table grants; deliberate hardening |
| Migrations applied | 6 (`20261130205557`, `20261202041647`, `20261202041853`, `20261202071232`, `20261202194111`, `20261202194604`) |
| Migrations in `origin/main` | 7 — the missing `20261202202718_reconcile_rental_search_schema.sql` has no hosted receipt |
| Storage | One private bucket `listing-photos`, no size or MIME limit, 500 references |

Column-level grants do exist (`pg_attribute.attacl`), for example `apartments` columns to
`mde_rental_reader` and `leads`/`showings` columns to `mde_business_reader`. Do not confuse this with
table-level `SELECT`, which is absent. The earlier draft of this audit briefly did; `has_table_privilege`
returns false even when column privileges exist.

### What this proves

- **Read path:** `search_rentals` is `SECURITY INVOKER`, so `mde_rental_reader` needs the column grants
  it has. It is callable by that role and by `postgres`. Nothing else can call it.
- **Write path:** none. `leads`, `showings` and `idempotency_keys` have no INSERT/UPDATE policies and no
  INSERT grants to any runtime role. A tool could not write even if it had a connection.
- **Connection path:** none. A capability role cannot log in, and no dedicated login exists. The profile
  DSN expects `mde_profile_login.gczueoawsjyockieqqqg`, which `pg_roles` does not contain.

## 2. Defects this workstream must fix

| ID | Defect | Consequence |
| --- | --- | --- |
| D1 | No restricted login or DSN for the business database | No service can read or write; only `postgres` works |
| D2 | No `request_viewing` function, no write policies/grants | A viewing cannot be persisted |
| D3 | `leads.assigned_agent_id` must be the landlord profile's own user (`landlord_profiles.user_id` is unique) | Agency staff cannot be assigned a lead |
| D4 | No customer-scoped read function | "My viewings" cannot be built |
| D8 | `user_roles` is global, not scoped to a partner | A role name alone is not a tenant boundary |
| D9 | No audit row for viewing writes | Only timestamps prove who created a request |
| D13 | Probes run as the migration owner | RLS is never exercised; a passing probe can hide a policy bug |

## 3. Target design (smallest complete)

### 3.1 Roles

| Role | Attributes | Purpose |
| --- | --- | --- |
| `mde_rental_reader` | existing NOLOGIN | Search only, invoker |
| `mde_business_reader` | existing NOLOGIN | Self-scoped business reads |
| `mde_business_writer` | **new** NOLOGIN, NOINHERIT, NOBYPASSRLS | Owns the two viewing functions; holds only the INSERT/UPDATE column grants they need |
| `mde_business_login` | **new** LOGIN, NOINHERIT, NOBYPASSRLS | The only runtime login; member of reader/writer with `SET TRUE`, member of nothing else |

Provisioning rules:

- The login password is generated in 1Password and pasted into Railway; it never appears in a migration,
  a shell history, a log or this repository.
- The login has no direct table privileges; it acts through `SET LOCAL ROLE` inside a transaction.
- `postgres` keeps `ADMIN` on the capability roles for maintenance, but **not** `SET` (already the case
  for `mde_rental_reader`). This is why a catalog auditor cannot impersonate a tenant.
- Revocation: `ALTER ROLE mde_business_login NOLOGIN` stops all service access immediately; it does not
  delete or corrupt business rows.

### 3.2 Write policies

Add, explicitly scoped to the actor, with `FORCE ROW LEVEL SECURITY` where the function owner is also a
table owner (it is not, but force it anyway to prevent future drift):

```sql
alter table public.idempotency_keys force row level security;
alter table public.leads             force row level security;
alter table public.showings          force row level security;

create policy idempotency_writer_insert on public.idempotency_keys
  for insert to mde_business_writer
  with check (actor_id = mde_private.business_actor_id());

create policy idempotency_writer_update on public.idempotency_keys
  for update to mde_business_writer
  using (actor_id = mde_private.business_actor_id())
  with check (actor_id = mde_private.business_actor_id());

create policy leads_writer_insert on public.leads
  for insert to mde_business_writer
  with check (user_id = mde_private.business_actor_id());

create policy showings_writer_insert on public.showings
  for insert to mde_business_writer
  with check (exists (
    select 1 from public.leads l
    where l.id = showings.lead_id
      and l.user_id = mde_private.business_actor_id()
  ));
```

The writer also needs read access for its own checks: `select` on `apartments`, `landlord_profiles`,
`partners`, `partner_members`, `leads`, and the columns it returns. Grant columns, not whole tables.

### 3.3 The viewing function

Signature (design, not yet migrated):

```sql
mde_private.request_viewing(
  p_apartment_id uuid,
  p_scheduled_at timestamptz,
  p_renter_notes text,
  p_key          text,   -- stable client intent id, 1..200 chars
  p_request_hash text    -- sha256 hex of the canonical payload
) returns jsonb
```

Algorithm, in this order — the order matters because of the FK:

1. `v_actor := mde_private.business_actor_id()`. If null → `MDE02` (unauthenticated).
2. Validate `p_key` (trimmed, 1–200), `p_request_hash` (`^[0-9a-f]{64}$`), `scheduled_at` finite and in
   the future, notes ≤ 2000 chars. Invalid → `22023`.
3. Lock and read the apartment:
   `select a.id, a.landlord_id, a.title from public.apartments a where a.id = p_apartment_id for share`.
   Missing → `MDE03` (not found). No model-supplied landlord, partner or agent is accepted.
4. Resolve the assignment **from the record**, not from arguments:
   - `v_agent := landlord_profiles.user_id where id = a.landlord_id` (today's owner-as-broker rule);
   - `v_partner := partners.id where landlord_profile_id = a.landlord_id` (nullable, unique today).
5. Reserve the receipt **first**, because `leads` has an FK to it:
   ```sql
   insert into public.idempotency_keys(actor_id, operation, key, request_hash)
   values (v_actor, 'request_viewing', p_key, p_request_hash)
   on conflict (actor_id, operation, key) do nothing;
   ```
   If no row was inserted, select the existing row:
   - hash differs → `MDE01` (conflict, changed payload);
   - `completed_at is null` → `MDE04` (in progress, retry);
   - otherwise return its stored `response` with `idempotent_replay: true`.
6. Insert the lead (unique `(user_id, request_operation, idempotency_key)` is the second guard):
   `user_id = v_actor`, `apartment_id`, `landlord_id`, `assigned_agent_id = v_agent`,
   `partner_id = v_partner`, `source = 'ask_mde'`, `request_operation = 'request_viewing'`,
   `idempotency_key = p_key`, status `new`.
7. Insert exactly one showing: `lead_id`, `apartment_id`, `scheduled_at`, `status = 'requested'`,
   bounded `renter_notes`. `UNIQUE (lead_id)` means one showing per lead; a new intent gets a new lead.
8. Update the receipt: `response = receipt jsonb`, `completed_at = clock_timestamp()`.
9. Return `{lead_id, showing_id, apartment_id, scheduled_at, status, idempotent_replay}`.

Any exception rolls back all three inserts. The response is built from the rows just written, never from
the input.

**Why receipt first:** `leads` declares
`FOREIGN KEY (user_id, request_operation, idempotency_key) REFERENCES idempotency_keys(actor_id, operation, key)`.
Inserting the lead first would fail. This is exactly the kind of ordering detail that should be proven by
the probe, not discovered in production.

### 3.4 The customer read function

```sql
mde_private.list_my_viewings(p_limit integer default 20, p_before timestamptz default null)
returns table (
  viewing_id uuid, apartment_id uuid, apartment_title text,
  scheduled_at timestamptz, showing_status text, lead_status text, requested_at timestamptz
)
```

- `v_actor := business_actor_id()`; null → `MDE02`.
- `p_limit` 1..50, otherwise `22023`.
- Explicit predicate `l.user_id = v_actor` **and** `s.lead_id = l.id`; do not rely on RLS alone
  (the same role is used for brokers, whose policy admits assigned leads).
- No broker notes, host notes, contact details or other customers' data in the result.
- `security invoker`, `search_path = ''`, `EXECUTE` to `mde_business_writer` only.

### 3.4b Detail function

```sql
mde_private.get_rental_details(p_id uuid)
returns table (
  id uuid, title text, description text, neighborhood text, city text,
  bedrooms integer, bathrooms numeric, size_sqm numeric, furnished boolean,
  price_monthly numeric, currency text, amenities text[],
  pet_friendly boolean, latitude numeric, longitude numeric,
  source_url text, image_paths text[], updated_at timestamptz
)
```

Same shape as one `search_rentals` row, selected by exact id. `SECURITY INVOKER`, `search_path = ''`,
`EXECUTE` to `mde_rental_reader` only. Returns no row for an unknown or ungranted id. This keeps detail
reads on the same column grants as search and avoids a second, wider select list. `source_key` is not
granted to the reader and is therefore not returned; `source_url` is the provenance shown to customers.

### 3.5 Broker assignment (D3)

Ship the first journey with **owner-as-broker**: `assigned_agent_id = landlord_profiles.user_id`. That
completes "assigned broker" for the single-owner case and needs no schema change.

Then add agency assignment in the same task, as a second reviewed migration:

```sql
alter table public.leads
  add column assigned_partner_id uuid,
  add column assigned_member_profile_id uuid,
  add constraint leads_assigned_member_fkey
    foreign key (assigned_partner_id, assigned_member_profile_id)
    references public.partner_members(partner_id, profile_id),
  add constraint leads_assigned_member_pair
    check ((assigned_partner_id is null) = (assigned_member_profile_id is null));
```

Policy rule for broker visibility becomes:

```
user_id = actor
OR assigned_agent_id = actor and live broker/owner role          -- owner path
OR assigned_member_profile_id = actor
   and exists (partner_members m
               where m.partner_id = leads.assigned_partner_id
                 and m.profile_id = actor)                        -- agency path
```

Do **not** trust `assigned_partner_id` alone: a partner id in an argument must never widen access.

### 3.6 Audit (D9)

Add `mde_private.viewing_events` (append-only: id, lead_id, showing_id, actor_id, action, previous_state,
new_state, occurred_at, runtime_login) in the same transaction as the write, with no runtime grants.
If the team decides the idempotency receipt is sufficient for the first slice, record that decision in
SAN-1761 rather than leaving it implicit.

## 4. Isolation model per stakeholder

| Stakeholder | Read predicate | Write predicate |
| --- | --- | --- |
| Customer | `leads.user_id = actor` | through `request_viewing` only |
| Broker (owner path) | `assigned_agent_id = actor` + live role | future status function |
| Broker (agency path) | `assigned_member_profile_id = actor` + live membership | future status function |
| Agency manager | membership + partner matches the lead | future |
| Property owner | `apartments.landlord_id` owned by actor | future listing function (SAN-1769) |
| Super Admin | explicit admin RPC, separate from marketplace roles | future admin function |
| Event/venue operators | not in this schema | not in this milestone |

Two rules make the model hold together:

1. **Every path names the actor in SQL.** RLS is defence in depth, not the only predicate.
2. **Membership is checked at use time.** A revoked member loses access on the next request, not on the
   next token refresh.

## 5. Tests and probes

### 5.1 New probe: `supabase/probes/rental_viewing.sql`

Run on disposable PostgreSQL 17 with the full schema and a test login that can `SET ROLE`. Current probes
run as the migration owner, so they cannot catch RLS regressions — this one must not.

| # | Step | Expected |
| --- | --- | --- |
| 1 | `set local role mde_business_writer; set local mde.business_actor_id = A; select request_viewing(...)` | 1 receipt, 1 lead, 1 showing, `requested` |
| 2 | Repeat same key + hash | Same IDs, `idempotent_replay: true`, counts still 1/1/1 |
| 3 | Same key, different `scheduled_at` | `MDE01`, counts unchanged |
| 4 | Two concurrent sessions, same key | Exactly one commit; the other returns the receipt or `MDE04` |
| 5 | Force an exception after the lead insert | 0/0/0 after rollback |
| 6 | Actor B `list_my_viewings` | 0 rows, not an error |
| 7 | Actor B passes A's apartment and key | Creates B's own lead or conflicts; never returns A's receipt |
| 8 | Reuse a pooled connection A → B | B sees only B (no GUC leak) |
| 9 | Revoke B's broker role, then read | Lead no longer visible |
| 10 | `anon` / `authenticated` call either function | `permission denied` |

### 5.2 Commands

```bash
# existing
bash supabase/probes/run_rentals_local.sh
bash supabase/probes/run_identity_local.sh
npx supabase test db            # hosted-compatible local database

# new (proposed)
bash supabase/probes/run_viewing_local.sh
```

### 5.3 What "pass" means

A probe passes only when it runs as a **non-owner login** and asserts stored rows. A probe that runs as
`postgres` proves the SQL parses, not that the policy is correct.

## 6. Reuse from legacy MDE (do not copy blindly)

| Legacy asset | Reuse | Change |
| --- | --- | --- |
| `p1_schedule_tour_atomic` (`supabase/migrations/20261122193000_san1059_listing_unresolvable.sql`) | Atomic lead+showing shape, `FOR UPDATE` on the apartment, typed SQLSTATEs, replay returns the original rows | New schema; **remove `p_user_id`**; actor from `business_actor_id()`; drop Phase A bypasses |
| `sv-<sha256>` idempotency-key derivation (`src/app/api/leads/schedule-viewing/route.ts`) | Canonicalising the instant before hashing, so "15:00" == "15:00:00" | Hash the canonical payload server-side; keep the key stable across retries |
| `p1_broker_update_showing` | Expected-state guard, replay-by-outcome, Bogotá-day collision handling | New statuses (`requested` exists here); add membership predicate |
| pgTAP suites `san1105`, `san476`, `san1349`, `san1206` | Two-user denial scenarios | Rename tables/policies; seed the new schema |
| `acting_landlord_ids()` / `partner_ids_for_user()` | Conceptual helpers | Implement as explicit predicates; do not grant `service_role` |
| `hybrid_search_listings` | Reference if semantic search is needed later | New project has no `fts_content` or embeddings; structured SQL first |

**Do not copy:** caller-supplied `p_user_id` with `service_role`-only authority. That pattern is safe only
when a trusted backend injects the id; an LLM tool is not that backend unless the actor comes from
verified run context.

## 7. Acceptance

| ID | Expected | Current |
| --- | --- | --- |
| DB-01 | One restricted login; no runtime use of `postgres` | Missing |
| DB-02 | One receipt, one lead, one showing per request; replay safe | Missing |
| DB-03 | Changed payload under the same key is refused | Missing |
| DB-04 | Rollback leaves zero rows | Missing |
| DB-05 | Customer B cannot read A's viewings | Missing |
| DB-06 | Broker sees only assigned/authorized leads | Missing (D3) |
| DB-07 | No grant to `anon`, `authenticated`, `service_role`, `PUBLIC` | Existing, preserve |
| DB-08 | Declarative rebuild is clean; ledger reconciled | Missing (`20261202202718`) |

The workstream is done when DB-01…DB-06 pass on a disposable database **and** the same SQL has a hosted
release through SAN-1763.
