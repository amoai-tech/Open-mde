# 03 — Mastra runtime, agents and rental tools

Linear: [SAN-1720](https://linear.app/amo100/issue/SAN-1720), [SAN-1742](https://linear.app/amo100/issue/SAN-1742),
[SAN-1762](https://linear.app/amo100/issue/SAN-1762), [SAN-1782](https://linear.app/amo100/issue/SAN-1782).

## 1. Verified runtime

| Fact | Value | Evidence |
| --- | --- | --- |
| Mastra Core | **1.87.0 declared** (lockfile at the deployed commit; not read from the running container) | `agent-mastra/bun.lock` at `origin/main` |
| Mastra CLI | **1.41.0 declared** | same lockfile |
| Earlier claim | 1.86.0 / 1.40.2 | stale; PR #57 upgraded |
| Runtime | Bun 1.4 (Alpine) | `agent-mastra/Dockerfile` |
| Deployed service | `mde-mastra`, revision `d874dada`, success 5 Dec 07:34 UTC | Railway deployment metadata |
| Port / health | 4213, `GET /health` | service manifest |
| Public access | none (`RAILWAY_PUBLIC_DOMAIN` unset) | Railway variables |
| Authentication | `x-openbot-agent-token` compared to `MANAGED_AGENT_TOKEN`, constant-time, fail-closed when unset | `agent-mastra/src/mastra/index.ts` |
| Model | `BOT_PROVIDER=openai`, `BOT_MODEL=gpt-6-luna`, run-scoped gateway token accepted | Railway variables + `runKeyFrom` |
| Ask MDE binding | `MDE_ASK_MDE_AGENT_TYPE=remote-mastra`, `PICKED_HARNESS_URL=http://mde-mastra.railway.internal:4213` | `mde-openbot` variables |
| Agents | `openbot` always; `ask-mde` when `MDE_ASK_MDE_ENABLED=true` | source + Studio API |
| Tenant prompt | `examples/mde/agents.yaml` → `agents[0].system_prompt`; missing/invalid file refuses startup | `mdeTenantPrompt()` |
| Tools | **none** | Studio API `tools: {}` |
| Workflows | **none** | Studio API `workflows: {}` |
| Knowledge / vector store | **none** | no knowledge endpoint; no store configured |
| MCP clients | **none** | no MCP registration in the harness |
| Processors | one error processor (`progressReminder`); no input/output processors | source + Studio API |
| Business database DSN | **absent** | Railway variable names |

The deployed harness has no configured business database connection. Registering a tool without adding a
DSN and a login would produce a tool that fails on every call; both changes ship together.

## 2. Studio, section by section

Local Studio is running at `127.0.0.1:4111` from a temporary checkout of PR #57's head, whose agent list
matches the deployed code. It requires a sign-in; the API returns `401` without a token. It is not
publicly exposed. Verified contents:

| Studio section | What is actually there | What is missing | MVP requirement | Advanced (later) | Priority |
| --- | --- | --- | --- | --- | --- |
| **Agents** | `openbot` (generic) and `ask-mde` (tenant prompt, ten skills in OpenBot) | No business tools; no specialist; no sub-agents | Add the six callable operations (five outcomes) to `ask-mde`; keep `openbot` generic | One Rentals specialist with bounded delegation (SAN-1742) | P0 |
| **Tools** | Empty | All business tools | Six operations: `searchRentals`, `getRentalDetails`, `compareRentals`, `prepareViewing`, `requestViewing`, `getMyViewings`; broker surface adds `getBrokerLeads` | Broker status actions, saved listings, maps | P0 |
| **Workflows** | Empty | Nothing needed for one search or one write | None — use a deterministic tool call | Use a workflow only for a real multi-stage flow with suspend/resume | P3 |
| **Knowledge** | Empty | No vector store or embeddings in the new database | None — structured SQL is the source of truth | Semantic search only after measured need (SAN-1765) | P3 |
| **MCPs** | Empty | No MCP server or client | None if the actor bridge works inside Mastra | Not planned: Candidate B is closed (no OpenBot person claim); revisit only if upstream adds one | P3 |
| **Processors** | `progressReminder` (error processor) | No input/output validation processor | None — typed tool schemas already validate input | A guardrail processor if real failures appear | P3 |

Do not add features to fill the other sections. An empty Tools page is a defect; an empty Workflows page
is not.

## 3. Tool contracts

No tool with these names exists today (`git grep` over `agent-mastra` returns nothing), so the names are
free. They are proposed, not registered.

All tools share these rules:

- Inputs are strict Zod objects; unknown keys are rejected, not ignored.
- The actor comes from `requestContext` written by the verified bridge; a tool input containing
  `actorId`, `profileId`, `userId`, `role` or `organizationId` is a validation error.
- Errors are typed: `INVALID_INPUT`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`,
  `UNAVAILABLE`, `OUTCOME_UNKNOWN`. No SQL text, connection string or foreign record in an error.
- Results use the shared discovery contract, not a copy. Move the pure parser to
  `shared/mde/discovery-contract.ts`, re-export it from `app/src/lib/mde/discovery-contract.ts`, and copy
  `shared/` into the Mastra image. One DTO, two consumers.
- Map SQL snake_case to the documented camelCase DTO explicitly. Never return a raw `SELECT` row or the
  function's JSON unchanged.

### 3.1 `searchRentals`

| | |
| --- | --- |
| Input | `neighborhood?: string` (slug), `maxMonthly?: number`, `currency?: /^[A-Z]{3}$/`, `minBedrooms?: int ≥ 0`, `furnished?: boolean`, `limit?: 1..50` |
| Output | `{ results, returned, filters }` — no invented total and no `hasMore`: the RPC has no count or look-ahead |
| Data | `mde_private.search_rentals(...)` as `mde_rental_reader` |
| Notes | The RPC returns at most 50 rows and no count. Label the UI "showing N", or add a reviewed count/look-ahead later. Do not report `hasMore` from an exact-limit result. Project at most 50 image paths; resolve at most 20 media entries. |

### 3.2 `getRentalDetails`

| | |
| --- | --- |
| Input | `rentalId: uuid` |
| Output | Detail DTO + ordered image paths + provenance (`source_url`), `updated_at` |
| Data | New `mde_private.get_rental_details(p_id uuid)` in SAN-1761, `EXECUTE` to `mde_rental_reader`; deterministic, no model call on click |
| Errors | `NOT_FOUND` for unknown or unauthorized id — do not distinguish "exists but private" |

### 3.3 `compareRentals`

| | |
| --- | --- |
| Input | `rentalIds: uuid[]` length 2–4 |
| Output | Factual rows from `get_rental_details`, in the caller's order, plus a `missing` list |
| Notes | No new storage, no new RPC. The model may explain trade-offs; it may not invent values. Missing photos or coordinates are shown as unknown. |

### 3.4 `prepareViewing` then `requestViewing`

Consent must survive a lying model. A boolean in tool input is **not** consent, and a model-callable
function must not mint the credential it later redeems.

1. **Native approval gate** (verify first): if OpenBot approvals apply to this remote tool call, the commit
   waits for the person's approval in the native UI. Verify at the pinned version before relying on it.
2. **Client-minted intent**: `prepareViewing` is model-callable but returns only a **proposal** (no
   credential). The person's confirm control calls a trusted, non-model action in the app bridge; that
   action mints a short-lived `intentId` bound to `(actor, rental, instant, notes hash)`. `requestViewing`
   accepts only that intent. A model can propose; it cannot mint or redeem without the person's action.

| | |
| --- | --- |
| `prepareViewing` input | `rentalId`, `scheduledAt` (ISO with offset), `notes?` |
| `prepareViewing` output | Proposal summary, rental and instant, expiry; **no `intentId`** and no write |
| `requestViewing` input | `intentId` minted by the client-confirmation action only |
| `requestViewing` key | Derived server-side as `rv:<intentId>`; never a model-supplied key |
| `requestViewing` hash | Computed inside `request_viewing` from the apartment, UTC instant and notes; the tool sends no hash |
| `requestViewing` output | `{ leadId, showingId, scheduledAt, status, replay }`, mapped from `lead_id`/`showing_id`/`idempotent_replay`; never raw row JSON |
| Errors | `FORBIDDEN` for an expired intent with **no** matching receipt; a matching completed receipt is returned even after expiry (lost-response recovery); `CONFLICT` for a changed payload; `OUTCOME_UNKNOWN` when the commit cannot be confirmed — never "booked" |

If neither design can be verified in the pinned runtime, the commit tool stays disabled and the gap is
recorded. Do not ship a model-settable `confirmed: true`.

### 3.5 `getMyViewings`

| | |
| --- | --- |
| Input | `limit?: 1..50`, `beforeAt?: ISO timestamp`, `beforeId?: uuid` (keyset tuple) |
| Output | The caller's rows only: viewing id, apartment id, scheduled time, status, requested time. Titles are enriched best-effort for up to ten rows through `getRentalDetails` (the read function has no `apartments` access) |
| Data | `mde_private.list_my_viewings(limit, beforeAt, beforeId)` as `mde_business_reader`, ordered `created_at desc, id desc` |
| Errors | `UNAUTHENTICATED` with no actor; never an empty list in place of an error |

### 3.6 `getBrokerLeads` (broker surface, not the customer bot)

| | |
| --- | --- |
| Input | `limit?: 1..50`, `beforeAt?: ISO timestamp`, `beforeId?: uuid` |
| Output | The caller's authorized leads: lead id, apartment id, scheduled time, showing/lead status, requested time; no customer contact data |
| Data | `mde_private.list_broker_leads(limit, beforeAt, beforeId)` as `mde_business_reader` |
| Authorization | `assigned_agent_id = actor` with a live broker/owner role, or `assigned_member_profile_id = actor` with a live, non-revoked membership and `assigned_partner_id = partner_id` |
| Errors | `UNAUTHENTICATED` / `FORBIDDEN`; an unrelated broker gets zero rows, not another business's lead |

This is the minimal read that makes "the assigned broker receives the request" provable. The full CRM,
status transitions and notifications stay in SAN-1728/1769. A customer-facing tool must never expose it.

## 4. Actor and scope inside the tool

```ts
// Shape only. The exact createTool/requestContext signature must match the installed 1.87.0 types.
const actor = requestContext?.get("mde.actor"); // set by the verified bridge, never by input
if (!actor) throw new ToolError("UNAUTHENTICATED");

// Write: the login has EXECUTE only and cannot SET the writer, so the definer function is the only path.
await sql.begin(async (tx) => {
  await tx`select set_config('mde.business_actor_id', ${actor.profileId}, true)`;
  return tx`select mde_private.request_viewing(${apartmentId}, ${scheduledAt}, ${notes}, ${key})`;
});

// Read own viewings: the login is a SET member of the reader role.
await sql.begin(async (tx) => {
  await tx`set local role mde_business_reader`;
  await tx`select set_config('mde.business_actor_id', ${actor.profileId}, true)`;
  return tx`select * from mde_private.list_my_viewings(${limit}, ${beforeAt}, ${beforeId})`;
});

// Broker queue: same reader role, different predicate and explicit actor scope.
await sql.begin(async (tx) => {
  await tx`set local role mde_business_reader`;
  await tx`select set_config('mde.business_actor_id', ${actor.profileId}, true)`;
  return tx`select * from mde_private.list_broker_leads(${limit}, ${beforeAt}, ${beforeId})`;
});

// Search: the login is a SET member of the rental reader role.
await sql.begin(async (tx) => {
  await tx`set local role mde_rental_reader`;
  return tx`select * from mde_private.search_rentals(${...})`;
});
```

Rules:

1. `requestContext` is server-owned. A tool must not read an actor from `input`, from the prompt, or from
   a model message.
2. Reads switch role and set the GUC with `SET LOCAL`, inside one transaction. The write does not switch
   role: the login holds `EXECUTE` on a definer function and cannot `SET ROLE mde_business_writer`.
3. After commit, the connection returns to the pool with no actor context.
4. The same service operation backs chat and any future manual control. Do not duplicate the SQL in a
   second layer.

## 5. Registration

- Add tools to `ask-mde` (and optionally `openbot` behind a flag) in
  `agent-mastra/src/mastra/index.ts`.
- Do **not** expect `examples/mde/skills.yaml` to grant backend tools. A skill narrows; the agent offers.
  Verify in a real run that the model sees the tools after registration.
- Keep `ask-mde` as the only customer-facing bot. A Rentals specialist is an internal sub-agent, not a
  second chat surface.
- Gate the new tools behind `MDE_RENTAL_TOOLS=1` so rollback is a variable change, not a rebuild.

## 6. Specialist and delegation (SAN-1742)

The first journey does not need a delegation hop. Build it as a separate, testable increment:

1. `rentals` specialist with the same tool set and the same actor rule.
2. Supervisor delegates only when the request needs comparison/refinement; simple search calls tools
   directly.
3. The child re-authorizes; it does not inherit the parent's actor by copying a string.
4. Bound depth (1), steps and wall time. Deny a second hop.
5. Test: direct vs delegated produce the same records; a foreign actor in the child is denied.

Do not block the first transaction or the first tool on this work.

## 7. Tests

| Test | Expected | Where |
| --- | --- | --- |
| Tool schema rejects extra keys | `INVALID_INPUT` for `{..., actorId}` | unit |
| Search parity | Tool result IDs and order == SQL for 8 filter scenarios | integration, disposable DB |
| Details by id | Exact row; unknown id → `NOT_FOUND` | integration |
| Compare | Same ids in the same order; missing ids listed | unit |
| Write once | 1/1/1; replay same receipt | integration |
| Changed payload | `CONFLICT`; no new rows | integration |
| No actor | `UNAUTHENTICATED`; no SQL executed | unit |
| Tool continuation | Model receives the tool result and continues once | harness test like `index.test.ts` |
| Provider/stream failure | Typed error, no fabricated success | harness test |
| Tenant prompt | Role and tool guidance appear exactly once, including after a tool result | existing `index.test.ts` pattern |

Commands:

```bash
cd agent-mastra && bun test src/mastra/index.test.ts src/mastra/delegation.test.ts
bun test agent-mastra/src/mastra/tools/*.test.ts        # new
```

## 8. Acceptance

| ID | Expected | Current |
| --- | --- | --- |
| INT-01 | One `ask-mde` agent invokes a typed tool over the authenticated native transport | Missing |
| INT-02 | Search parity with SQL, honest empty result, bounded images | Missing |
| INT-03 | Atomic viewing through the tool; replay safe; no invented success | Missing |
| SEC-01 | Forged/missing actor denied; no model-supplied authority | Missing |
| REC-01 | Tool failure/continuation/reconnect handled without duplicate calls | Missing |
| SUP-01 | Specialist parity and child denial | Missing |
| STUDIO-01 | Tools appear in Studio; no unnecessary sections added | Missing |
