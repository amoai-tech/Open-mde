# Rental viewing transactions and private actor tokens

[Migration repair index](README.md) · [Data index](../README.md) · [SAN-1763](https://linear.app/amo100/issue/SAN-1763)

**Evidence:** December 7, 2026 (Colombia). Source main `f690426c9`; PostgreSQL 17.12; Supabase CLI 3.2.0. Observed findings and proposed repairs are distinguished below. No hosted changes are authorized by this document.

## M09 — `20261206003353_add_viewing_transaction.sql`

[Exact SQL at inspected revision](https://github.com/amoai-tech/Open-mde/blob/f690426c9ef9b0874ebaf479f77fc0af90681209/supabase/migrations/20261206003353_add_viewing_transaction.sql)

**Intent and effect:** Adds actor_token_keys (private single-key table), pgcrypto, assignment integrity constraints and RLS policies; introduces get_rental_details, verify_actor_token, resolve_listing_broker, request_viewing and list_my_viewings. Search/details use reader capability; viewing and history use login EXECUTE on restricted definer functions. Token verifier has only key-read scope; broker resolver returns minimal landlord/agent assignment. SQL binds a verified actor transaction-locally. request_viewing reserves receipt before lead/showing, validates payload hash and future time for new writes, returns existing receipt on same-key retry even after original time, and commits all records together. Status is requested, not confirmed.

**Verdict:** Reuse. Five hosted leads, five showings and five completed receipts observed; previous disposable concurrency/isolation/rollback probe passed. Hosted end-to-end native identity, server-verified customer consent and actual broker routing are still unproven. Before calling request_viewing, require trusted server consent bound to the actor, apartment, scheduled time, notes and stable operation key; deny missing or altered consent before any write. See [integration contract](06-railway-and-agent-connections.md#3--san-1817-mastra-business-connection). Key provisioning/rotation is separate protected configuration; don't dump key values. SQL verifier contract is HMAC over hex payload, aud=mde-mastra, iss=mde-profile, maximum 60-second lifetime in inspected main. Native signed run assertion is a different token; verify it then mint a separate scoped DB token. Recheck live function definition before implementation. No widening TTL to mask a transport mismatch. A missing active broker/owner role rejects a request (MDE05); keep genuine authorization, repair correct development assignment data rather than add business approval gates. Review membership and partner assignment requirements with SAN-1782, don't claim the current function routes every agency case.

**Code and checks:** `supabase/schemas/mde_private/functions/{verify_actor_token,request_viewing,list_my_viewings,resolve_listing_broker,get_rental_details}.sql`, respective owner SQL files, `supabase/schemas/mde_private/tables/actor_token_keys.sql`; `supabase/schemas/public/tables/{leads,showings,idempotency_keys,partner_members}.sql`, `supabase/probes/rental_viewing.sql`, `supabase/probes/run_viewing_local.sh`. Verify HMAC denial, expiration, actor A/B, missing key, duplicate/replay/conflict, invalid time, rollback, cursor and assigned broker; never use admin credential in runtime. No extra transaction implementation in Mastra.

```mermaid
flowchart TD
    A["User-confirmed viewing request and verified actor"] --> B["Verify scoped DB token"]
    B --> C["Reserve actor-scoped receipt"]
    C --> D{"Existing matching receipt?"}
    D -->|Yes| E["Return committed outcome"]
    D -->|No| F["Validate time and assignment"]
    F --> G["Insert lead"]
    G --> H["Insert unique showing"]
    H --> I["Complete receipt atomically"]
    B -.-> X["Invalid token: deny"]
    F -.-> Y["Failure: rollback all writes"]
```
