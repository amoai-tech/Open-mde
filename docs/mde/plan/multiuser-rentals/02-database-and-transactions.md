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
| D11 | `partner_members` has no revocation column | Removing a member means deleting the row, which the planned lead FK blocks |
| D13 | Probes run as the migration owner | RLS is never exercised; a passing probe can hide a policy bug |

## 3. Target design (smallest complete)

### 3.1 Roles

| Role | Attributes | Purpose |
| --- | --- | --- |
| `mde_rental_reader` | existing NOLOGIN | Search and exact detail, invoker |
| `mde_business_reader` | existing NOLOGIN | Self-scoped business reads; executes `list_my_viewings` |
| `mde_business_writer` | **new** NOLOGIN, NOINHERIT, NOBYPASSRLS | Owns `request_viewing`; holds only the grants and policies that function needs |
| `mde_business_login` | **new** LOGIN, NOINHERIT, NOBYPASSRLS | The only runtime login; `SET` on the two reader roles and `EXECUTE` on `request_viewing`; **no `SET` on the writer** |

Provisioning rules:

- **The actor GUC is request scope, not a credential.** Any holder of `mde_business_login` can set any
  UUID; the database cannot tell a forged value from a real one. The service must verify the native
  session/token before setting it. The pooled-reset probe proves isolation between transactions; forged
  actor denial must be tested at the service boundary (SAN-1780), not inferred from SQL.

- The login password is generated in 1Password and pasted into Railway; it never appears in a migration,
  a shell history, a log or this repository.
- The login has no direct table privileges. Reads run after `SET LOCAL ROLE mde_rental_reader` or
  `mde_business_reader`; the write goes through the definer function.
- **The login cannot `SET ROLE mde_business_writer`.** A compromised or buggy service is therefore limited
  to the validated function, not to arbitrary inserts. This is why the writer does not need a login.
- `postgres` keeps `ADMIN` on the capability roles for maintenance, but **not** `SET` (already the case
  for `mde_rental_reader`).
- Revocation is **two steps**: `ALTER ROLE mde_business_login NOLOGIN` stops new connections, then
  `select pg_terminate_backend(pid) from pg_stat_activity where usename = 'mde_business_login'` ends
  existing ones. `NOLOGIN` alone leaves pooled sessions alive. Neither step deletes business rows.

### 3.2 Policies and grants

Add, explicitly scoped to the actor, with `FORCE ROW LEVEL SECURITY` so a future ownership change cannot
silently bypass the policies:

```sql
alter table public.idempotency_keys force row level security;
alter table public.leads             force row level security;
alter table public.showings          force row level security;

-- Write path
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

-- Read-back required by RETURNING, the replay path, and the check subquery above
create policy idempotency_writer_select on public.idempotency_keys
  for select to mde_business_writer
  using (actor_id = mde_private.business_actor_id());

create policy leads_writer_select on public.leads
  for select to mde_business_writer
  using (user_id = mde_private.business_actor_id());

create policy showings_writer_select on public.showings
  for select to mde_business_writer
  using (exists (
    select 1 from public.leads l
    where l.id = showings.lead_id
      and l.user_id = mde_private.business_actor_id()
  ));

-- Lookups the function performs; inventory is public and the login cannot SET the writer
create policy apartments_writer_lookup on public.apartments
  for select to mde_business_writer using (true);

create policy landlord_profiles_writer_lookup on public.landlord_profiles
  for select to mde_business_writer using (true);

create policy user_roles_writer_live_broker on public.user_roles
  for select to mde_business_writer
  using (role = any (array['broker', 'owner'])
         and revoked_at is null
         and (expires_at is null or expires_at > now()));
```

Without the three read-back policies this design fails in three separate places, all of which are easy
to miss:

1. The `showings_writer_insert` check runs a subquery on `leads` **as the writer under RLS**; with no
   writer SELECT policy it sees zero rows and rejects every insert.
2. The replay path selects the existing receipt before returning it.
3. `INSERT ... RETURNING` requires `SELECT` on the returned columns.

Grant only the columns these policies and the function read:

| Table | Writer privilege |
| --- | --- |
| `idempotency_keys` | `SELECT (actor_id, operation, key, request_hash, response, completed_at)`, `INSERT`, `UPDATE (response, completed_at)` |
| `leads` | `SELECT (id, user_id, apartment_id, landlord_id, assigned_agent_id, status, created_at)`, `INSERT` |
| `showings` | `SELECT (id, lead_id, apartment_id, scheduled_at, status)`, `INSERT` |
| `apartments` | `SELECT (id, landlord_id, title)` |
| `landlord_profiles` | `SELECT (id, user_id)` |
| `user_roles` | `SELECT (user_id, role, revoked_at, expires_at)` |

No `partners` or `partner_members` grant in the first slice: `partner_id` stays `null` and the agency path
is added with the assignment migration in §3.5. Never grant whole tables.

The writer's `user_roles` policy is deliberately limited to live `broker`/`owner` rows. It exists only so
`request_viewing` can verify `v_agent`; the login cannot `SET` the writer, so this is not a broker
directory. A self-scoped policy would not work: `v_agent` is the broker, not the customer actor.

The writer also needs `EXECUTE` on `mde_private.business_actor_id()` and `USAGE` on schema
`mde_private`; today the helper is granted only to `mde_business_reader` and `postgres`, and the schema
grant covers only the existing roles. The login needs the same schema `USAGE` plus `EXECUTE` on
`request_viewing`. Without these the function fails with `permission denied for schema` or
`permission denied for function`.

`list_my_viewings` runs as `mde_business_reader`, which already has self-scoped SELECT policies and
column grants on `leads` and `showings`. It is **not** granted to the writer: that role has no read
policy on those tables and would return an empty set.

### 3.3 The viewing function

Signature (design, not yet migrated):

```sql
mde_private.request_viewing(
  p_apartment_id uuid,
  p_scheduled_at timestamptz,
  p_renter_notes text,
  p_key          text    -- stable intent key, 1..200 chars, derived server-side
) returns jsonb
security definer
set search_path = ''
-- owner: mde_business_writer
```

**There is no `p_request_hash` argument.** A caller-supplied hash lets a retry reuse a stale hash with a
different time or apartment and receive the old receipt. The function computes the canonical hash itself
from the arguments it is about to write:

```sql
v_hash := encode(sha256(convert_to(
  'v1|request_viewing|' || p_apartment_id::text || '|' ||
  to_char(p_scheduled_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' ||
  coalesce(btrim(p_renter_notes), ''), 'UTF8')), 'hex');
```

`sha256(bytea)` is built in (PostgreSQL 11+), so no extension or `search_path` dependency is introduced.
Two equivalent offsets for the same instant produce the same string and hash. Any real change to the
apartment, instant or notes produces a different hash and a conflict.

Algorithm, in this order — the order matters because of the FK:

1. `v_actor := mde_private.business_actor_id()`. If null → `MDE02` (unauthenticated).
2. Validate `p_key` (trimmed, 1–200), `scheduled_at` non-null and finite, notes ≤ 2000 chars.
   Invalid → `22023`. **Do not apply the future-time rule yet.**
3. Compute `v_hash` as above.
4. Read the apartment **without locking**:
   `select a.landlord_id from public.apartments a where a.id = p_apartment_id`.
   `FOR SHARE` needs `UPDATE` privilege on `apartments`; do not grant it. The composite FK on
   `(apartment_id, landlord_id)` takes the required `KEY SHARE` when the lead is inserted and rejects a
   changed pair. Missing → `MDE03`. No model-supplied landlord, partner or agent is accepted.
5. Resolve the assignment **from the record**, not from arguments:
   `v_agent := landlord_profiles.user_id where id = a.landlord_id` (owner-as-broker);
   require a live `broker` or `owner` `user_roles` row for `v_agent`, otherwise `MDE05` before any write —
   a roleless owner would never see the lead under the read policy. `v_partner := null` in the first
   slice. Verify `v_agent` is the assigned broker for the business, not merely a user id.
6. Reserve the receipt **first**, because `leads` has an FK to it:
   ```sql
   insert into public.idempotency_keys(actor_id, operation, key, request_hash)
   values (v_actor, 'request_viewing', p_key, v_hash)
   on conflict (actor_id, operation, key) do nothing;
   ```
   If no row was inserted, select the existing row and compare `request_hash` to `v_hash`:
   - differs → `MDE01` (conflict, changed payload);
   - `completed_at is null` → `MDE04` (in progress, retry);
   - otherwise return its stored `response` with `idempotent_replay: true`.
6b. **Only for a new write**, require `p_scheduled_at > clock_timestamp()`. A retry after the requested
    time has passed still returns the stored receipt above. If a lock is ever reintroduced, re-check the
    clock after acquiring it.
7. Insert the lead (unique `(user_id, request_operation, idempotency_key)` is the second guard):
   `user_id = v_actor`, `apartment_id`, `landlord_id`, `assigned_agent_id = v_agent`,
   `partner_id = v_partner`, `source = 'ask_mde'`, `request_operation = 'request_viewing'`,
   `idempotency_key = p_key`, status `new`.
8. Insert exactly one showing: `lead_id`, `apartment_id`, `scheduled_at`, `status = 'requested'`,
   bounded `renter_notes`. `UNIQUE (lead_id)` means one showing per lead; a new intent gets a new lead.
9. Update the receipt: `response = receipt jsonb`, `completed_at = clock_timestamp()`.
10. Return `{lead_id, showing_id, apartment_id, scheduled_at, status, idempotent_replay}`.

**S0 audit decision:** the idempotency receipt is the audit record for this slice (actor, operation, key,
request hash, response, timestamps). Record that decision in SAN-1761. Add an append-only
`viewing_events` table only when broker status transitions need an event history (SAN-1728); do not
claim an event row that the transaction does not write.

Any exception rolls back all three inserts. The response is built from the rows just written, never from
the input.

**Why receipt first:** `leads` declares
`FOREIGN KEY (user_id, request_operation, idempotency_key) REFERENCES idempotency_keys(actor_id, operation, key)`.
Inserting the lead first would fail. This is exactly the kind of ordering detail that should be proven by
the probe, not discovered in production.

**Key ownership:** `p_key` is derived server-side from the confirmed intent (for example
`rv:<intentId>`), not accepted as free model text. Otherwise a model could create a new key per call and
duplicate the request even though each individual call is idempotent.

### 3.4 The customer read function

```sql
mde_private.list_my_viewings(
  p_limit integer default 20,
  p_before_at timestamptz default null,
  p_before_id uuid default null
)
returns table (
  viewing_id uuid, apartment_id uuid,
  scheduled_at timestamptz, showing_status text, lead_status text, requested_at timestamptz
)
```

- `v_actor := business_actor_id()`; null → `MDE02`.
- `p_limit` 1..50, otherwise `22023`.
- Explicit predicate `l.user_id = v_actor` **and** `s.lead_id = l.id`; do not rely on RLS alone
  (the same role is used for brokers, whose policy admits assigned leads).
- Stable keyset order `s.created_at desc, s.id desc`; the cursor is the `(p_before_at, p_before_id)`
  tuple, matched with `(s.created_at, s.id) < (p_before_at, p_before_id)`. A timestamp-only cursor can
  skip or repeat rows when two viewings share a timestamp.
- No broker notes, host notes, contact details or other customers' data in the result.
- `security invoker`, `search_path = ''`, `EXECUTE` to `mde_business_reader`.
- **No join to `apartments`.** The reader has no grant or policy there, so a join would return zero rows
  (the same class of bug as granting the function to the writer). The tool enriches up to ten titles
  through `get_rental_details` as `mde_rental_reader`, and leaves the title absent when the lookup fails.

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

### 3.4c Broker queue read

```sql
mde_private.list_broker_leads(
  p_limit integer default 20,
  p_before_at timestamptz default null,
  p_before_id uuid default null
)
returns table (
  lead_id uuid, apartment_id uuid, scheduled_at timestamptz,
  showing_status text, lead_status text, requested_at timestamptz
)
```

- `SECURITY INVOKER`, `search_path = ''`, `EXECUTE` to `mde_business_reader` only.
- Predicate: `assigned_agent_id = actor` with a live `broker`/`owner` role, **or**
  `assigned_member_profile_id = actor` with a live, non-revoked `partner_members` row. Never `user_id`.
- Stable order `s.created_at desc, s.id desc` with the same tuple cursor.
- No `apartments` or `profiles` join: the reader has no grant/policy there. Return ids; the broker
  surface enriches titles through `get_rental_details` and must not invent contact details.
- This is the minimal broker read needed to prove "the assigned broker receives the request". The full
  CRM/status workflow stays in SAN-1728/1769.

### 3.5 Broker assignment and membership revocation (D3, D11)

Ship the first journey with **owner-as-broker**: `assigned_agent_id = landlord_profiles.user_id`. That
completes "assigned broker" for the single-owner case and needs no schema change.

Then add agency assignment as a second reviewed migration:

```sql
alter table public.leads
  add column assigned_partner_id uuid,
  add column assigned_member_profile_id uuid,
  add constraint leads_assigned_member_fkey
    foreign key (assigned_partner_id, assigned_member_profile_id)
    references public.partner_members(partner_id, profile_id)
    on delete restrict,
  add constraint leads_assigned_member_pair
    check ((assigned_partner_id is null) = (assigned_member_profile_id is null)),
  add constraint leads_assigned_partner_matches_lead
    check (assigned_partner_id is null or assigned_partner_id = partner_id);
```

`partner_members` has **no revocation column today** (only `partner_id`, `profile_id`, `role`,
`created_at`, `updated_at`). Without one, removing a member means deleting the row — and the FK above
then blocks the delete for every member who has an assigned lead. Add revocation in the **same migration**
as the assignment FK:

```sql
alter table public.partner_members
  add column revoked_at timestamptz,
  add constraint partner_members_revoked_check
    check (revoked_at is null or revoked_at >= created_at);
```

Lifecycle rules:

1. **Normal removal is a soft revoke**: set `revoked_at = clock_timestamp()`. The row and the lead's
   assignment stay; authorization stops on the next request.
2. Every membership predicate requires `m.revoked_at is null`, including the `partners_business_self`
   `EXISTS` subquery and the broker visibility rule below. A member may still read their own historical
   row, but no business record is exposed through a revoked membership.
3. **Hard delete is not part of normal removal.** If it is ever required, reassign or clear the lead's
   `assigned_partner_id`/`assigned_member_profile_id` in the same transaction first, then delete. The
   `ON DELETE RESTRICT` is intentional: it is better to refuse a delete than to lose an assignment
   silently. Provide one manager-only function that performs reassignment + delete + audit.
4. Record who revoked the membership and when; reuse the audit pattern used for `user_roles`.

Policy rule for broker visibility becomes:

```
user_id = actor
OR assigned_agent_id = actor and live broker/owner role          -- owner path
OR assigned_member_profile_id = actor
   and assigned_partner_id = partner_id                           -- same business
   and exists (partner_members m
               where m.partner_id = leads.assigned_partner_id
                 and m.profile_id = actor
                 and m.revoked_at is null)                        -- agency path
```

Do **not** trust `assigned_partner_id` alone: a partner id in an argument must never widen access. A
revoked membership must fail the predicate even though the row still exists.

### 3.6 Audit (D9)

For S0 the idempotency receipt is the audit record: who (actor), what (operation/key), the canonical
request hash, the response and both timestamps. Record that decision in SAN-1761. Do **not** add or imply
a `viewing_events` row in this slice. Introduce an append-only event table with the broker status
workflow (SAN-1728), where transitions need previous/next state.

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

Run on disposable PostgreSQL 17 with the full schema and a `NOINHERIT` test login that has `SET` on the
reader roles and `EXECUTE` on `request_viewing`, but **no `SET` on the writer**. Current probes run as the
migration owner, so they cannot catch RLS regressions — this one must not.

| # | Step | Expected |
| --- | --- | --- |
| 1 | Test login sets the actor and calls `request_viewing(...)` (no role switch) | 1 receipt, 1 lead, 1 showing, `requested`; proves the writer's SELECT policies and `RETURNING` |
| 2 | Repeat the same key with the same arguments | Same IDs, `idempotent_replay: true`, counts still 1/1/1 |
| 3 | Same key, different `scheduled_at` | `MDE01`; counts unchanged (hash is computed inside the function) |
| 4 | Two concurrent sessions, same key | Exactly one commit; the other returns the receipt or `MDE04` |
| 5 | Force an exception after the lead insert | 0/0/0 after rollback |
| 6 | Actor A calls `list_my_viewings` as `mde_business_reader`, then B does the same | A sees exactly the seeded row; B sees 0 rows (not an error). Both prove the reader path, not an empty writer path |
| 7 | Actor B calls with A's apartment and key | Creates B's own lead or conflicts; never returns A's receipt |
| 8 | Reuse a pooled connection A → B | B sees only B (no GUC leak) |
| 9 | Revoke B's `user_roles` broker row, then read a broker queue | Lead no longer visible |
| 10 | `anon` / `authenticated` call either function | `permission denied` |
| 11 | Test login runs `SET ROLE mde_business_writer` | `permission denied`; only the function is reachable |
| 12 | Agency path: soft-revoke a `partner_members` row (`revoked_at`) | Broker read returns 0 while the row remains |
| 13 | Hard-delete a member with an assigned lead | FK refuses; after reassigning the lead in the same transaction, the delete succeeds |
| 14 | Direct `SELECT` by the login (not via a function) | `permission denied`; no table privileges |
| 15 | Writer's `apartments` privileges | column `SELECT` only; **no** table `UPDATE` |
| 16 | Retry a completed request after its scheduled time | original receipt, `idempotent_replay: true` |
| 17 | Owner-broker without a live broker/owner role | `MDE05`; no lead/showing written; the writer reads the role under its own policy |
| 18 | Two viewings with the same `created_at`, paged with the tuple cursor | each row exactly once |
| 19 | `NOLOGIN` then terminate the login | new session refused, existing session ended |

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
| `sv-<sha256>` idempotency-key derivation (`src/app/api/leads/schedule-viewing/route.ts`) | Canonicalising the instant before hashing, so "15:00" == "15:00:00" | Derive the key from the confirmed intent; hash the canonical payload **inside SQL** with `sha256`, never accept a caller hash |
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
| DB-01 | One restricted login; no runtime use of `postgres` | Source-only (PR #61, unmerged) |
| DB-02 | One receipt, one lead, one showing per request; replay safe | Source-only (PR #61, unmerged) |
| DB-03 | Changed payload under the same key is refused (hash computed in SQL) | Source-only (PR #61, unmerged) |
| DB-04 | Rollback leaves zero rows | Source-only (PR #61, unmerged) |
| DB-05 | Customer B cannot read A's viewings | Source-only (PR #61, unmerged) |
| DB-06 | Broker sees only assigned/authorized leads; a revoked membership loses access while the row remains | Partial source-only: membership probe passes; broker read function not yet implemented |
| DB-07 | No grant to `anon`, `authenticated`, `service_role`, `PUBLIC` | Existing, preserve |
| DB-08 | Declarative rebuild is clean; ledger reconciled | Missing (`20261202202718`) |
| DB-09 | Assigned user holds a live broker/owner role, or the request is refused | Missing (writer role-read grant/policy and function check not in #61) |
| DB-10 | Keyset pagination returns each viewing once under tied timestamps | Missing |
| DB-11 | Broker queue read exists for the assigned broker, not only customer read | Missing |
| DB-12 | Hosted release uses a two-step login revocation (`NOLOGIN` + terminate) | Documented, not hosted |

The workstream is done when DB-01…DB-06 pass on a disposable database **and** the same SQL has a hosted
release through SAN-1763.
