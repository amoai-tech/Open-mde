# 03 — Mastra tools and workflows

[Events index](README.md) · [Feature index](../README.md)

Owner: [SAN-1729](https://linear.app/amo100/issue/SAN-1729). Proposed implementation; verify actual source before edits.

## Steps

**3.1** Inspect the [native Mastra entry](../../../../agent-mastra/src/mastra/index.ts), [tenant skills](../../../../examples/mde/skills.yaml) and [Mastra plan](../../mastra-plan.md). Reference files in the [legacy amoai-tech/mdeai repository](https://github.com/amoai-tech/mdeai), not Open-mde (verify implementation before porting): [`src/mastra/tools/search-events.ts`](https://github.com/amoai-tech/mdeai/blob/75419a3e6b88176dbc7dd1d32a14e87ad43f431f/src/mastra/tools/search-events.ts), [`src/mastra/agents/event-agent.ts`](https://github.com/amoai-tech/mdeai/blob/75419a3e6b88176dbc7dd1d32a14e87ad43f431f/src/mastra/agents/event-agent.ts), [`src/mastra/agents/host-event.ts`](https://github.com/amoai-tech/mdeai/blob/75419a3e6b88176dbc7dd1d32a14e87ad43f431f/src/mastra/agents/host-event.ts), [`src/mastra/workflows/event-discovery-workflow.ts`](https://github.com/amoai-tech/mdeai/blob/75419a3e6b88176dbc7dd1d32a14e87ad43f431f/src/mastra/workflows/event-discovery-workflow.ts).

**3.2** Adapt canonical event search and details with real date window, timezone, neighborhood, category, price/currency, venue and tier IDs. Search MDE inventory first; external sources have attribution and original links, never invented MDE capacity or tickets.

**3.3** Implement reviewable organizer draft, update, publish/unpublish/restore using one actor-scoped writer also used by manual controls. Validate dates, venue and real tiers. Confirm consequential writes and read back actual persisted ID/status; reuse the existing [idempotency declaration](../../../../supabase/schemas/public/tables/idempotency_keys.sql): a stable nonblank 1–200-character intent key scoped to actor/operation, independent of the server-calculated lowercase 64-character SHA-256 hash of the canonical versioned request (including target, expected revision and consented changes). Serialize same-key attempts; reauthorize before replay; return the committed receipt for identical input and reject changed payloads as a conflict. Commit the write and receipt atomically. On uncertain commit, reconcile the same key rather than issuing another; generate a new key only for a new consented intent. Native skill guidance does not register backend tools: verify actual tool authority and continuation.

**3.4** Hand exact tier and quantity to [SAN-1731](https://linear.app/amo100/issue/SAN-1731); the model cannot set final amount, issue ticket, mark paid or accept another organizer's authority. Test structured filters, empty results, selected ID, stale edit, tool failure, concurrent identical replay, same-key changed-payload conflict, rollback and uncertain-commit recovery.

Example: “Find salsa events this Saturday under COP 80,000” returns only matching grounded records; “create a networking event” produces a reviewable authorized draft. Output: real native tool calls and scoped receipts.
