# Example: SAN-1721 — Prove the first real Rentals journey

Illustrative planning fixture, not executed results or a replacement for the full current issue. Verify exact Linear scope/dependencies and existing contracts before using.

## Objective

Prove an authenticated renter can use native Ask MDE to search, compare and request a viewing with grounded results and one durable lead/showing receipt.

## Real-world scenario

Renter A asks for furnished apartments in Laureles below COP 3 million, refines the search, compares and requests a preferred viewing time. The broker receives the correct request; renter B cannot read or alter it. A repeated request returns the same receipt. A request is not a confirmed appointment.

## Current state and scope

[SAN-1721](https://linear.app/amo100/issue/SAN-1721) is the independent first vertical proof. Verify current blocking edges: SAN-1719, SAN-1720, SAN-1723 and SAN-1762 were documented in the roadmap. Reuse the native workspace, shared Mastra tools and canonical atomic transaction; fix defects at their owner. No separate UI, search or booking engine; no public-launch business gates. All results below pending.

## Implementation plan

### Step 1 — Inspect and simplify

**1.1** Read exact issue, AGENTS, relevant native source and skills; verify actual dependency and deployed/checkout version. Reuse the existing tool contracts, regression fixtures and database receipt assertions.

**1.2** Identify missing behavior versus already proven paths. Prefer repairing existing search fallback or viewing RPC over adding another tool or broad E2E suite. Separate verified defects, risks and unknowns; record tradeoff and targeted regression.

**References:** [AGENTS](../../../../AGENTS.md), [Mastra skill](../../mastra/SKILL.md), [CopilotKit skill](../../copilotkit/SKILL.md), [native frameworks](../../../../docs/agent-frameworks.md), [app guidelines](../../../../docs/app-guidelines.md). Check official pinned APIs with Context7, Firecrawl and specialist docs MCP.

**Expected output:** One small journey plan with actual prerequisites and reused contracts.

### Step 2 — Prepare safe authenticated QA

**2.1** Confirm actual authorized development target, dedicated renter A/B and broker fixtures, canonical rental records and preferred time. Use [1Password](../../1password/SKILL.md): approved local MCP environment metadata/mounts or verified op:// references consumed by op run in a private ignored reference file. Never expose secrets or log in with a personal account; don't create/update credentials without authorization.

**2.2** Use the normal native sign-in flow in separate browser contexts for A, B and broker; confirm session roles and scope. Keep auth state private and ignored; avoid logging login request bodies and credentials. Reuse worker-specific test accounts if tests mutate shared state. Record alias and target only. If unavailable mark authenticated test Blocked, not Pass; continue independent safe checks.

**References:** [Credential guide](../../../../docs/1password.md), [1Password environments](https://www.1password.dev/environments), [CLI references](https://developer.1password.com/docs/cli/secret-references/), [Playwright authentication](https://playwright.dev/docs/auth), [Supabase skill](../../supabase/SKILL.md).

**Expected output:** Verified isolated test actors and fixtures.

### Step 3 — Exercise the actual agent and workflow

**3.1** As renter A ask "Find furnished apartments in Laureles under COP 3 million." Verify actual rental skill/tool dispatch, schema-valid filter arguments, canonical database IDs/prices/coordinates and typed card/map results. Refine with "Only apartments with a balcony"; unknown attributes remain unknown. Compare two returned fixtures and open the selected detail; don't invent listings or pins.

**3.2** Request a viewing using supported UI and agent actions with explicit user consent. Verify actor derived on server, correct selected listing, one atomic lead/showing and broker routing. Confirm requested status from stored receipt. Test manual/AI parity where supported, without duplicate writes.

```mermaid
flowchart TD
 A["2.2 Sign in as renter A"] --> B["3.1 Ask MDE and refine"]
 B --> C["Canonical inventory and grounded cards"]
 C --> D["3.2 Request viewing with consent"]
 D --> E{"Authorized transaction committed?"}
 E -->|Yes| F["Stored lead and showing receipt"]
 E -->|No or unknown| G["No false confirmation"]
 F --> H["4.2 Read back and retry safely"]
 G --> H
```

**References:** [Hybrid search](https://supabase.com/docs/guides/ai/hybrid-search), [Mastra skill](../../mastra/SKILL.md), [CopilotKit skill](../../copilotkit/SKILL.md), [API and migrations](../../../../docs/api-and-migrations.md). Verify actual pinned tools/renderer; use target-scoped Supabase MCP for sanitized read-back, not service-role impersonation of renter.

**Expected output:** Actual native agent/tool/workflow trace and persisted request receipt.

### Step 4 — Real-world verification

**4.1** Run focused regression for exact filtering, fallback on retrieval failure (never authorization denial), malformed/empty results and transaction idempotency. Execute the real configured agent against development fixtures, not just mocked tool calls. Check grounded facts, actual tool receipts and safe failure handling.

**4.2** Use existing browser harness, Playwright or Chrome DevTools to exercise desktop and 390px journey. Reload/restart where authorized, retry with same key, verify one lead/showing and correct broker/renter read-back. Renter B attempts direct reads/writes of A's record and is denied; broker sees assigned record only. Verify Stop/Retry/replay does not duplicate effects. Use independent verifier for security and transaction proof.

**4.3** Run relevant repository checks, investigate root cause and retest. Record exact revision, fixture aliases, test names, commands, pass/fail/blocked, sanitized screenshots/traces and actual database counts. No raw auth state, secret values or private customer data in artifacts.

**References:** [Testing skill](../../testing/SKILL.md), [test commands](../../testing/references/test-commands.md), [independent verifier](../../task-verifier/SKILL.md), [journey proof](../../task-verifier/references/journeys.md), [Playwright fixtures](https://playwright.dev/docs/test-fixtures).

**Expected output:** Real UI/API/agent/DB evidence with explicit gaps.

### Step 5 — Complete and improve

**5.1** Update owning PR and existing Linear task with actual evidence; link defects to the correct existing owner rather than opening duplicates. Record any faster reuse path, specific next fix and independent work that can proceed.

**5.2** Verify merge/deployment/live separately when authorized and applicable. Update the one acceptance matrix; mark missing proof pending/blocked, not Done.

**References:** [SAN-1721](https://linear.app/amo100/issue/SAN-1721), [SAN-1762](https://linear.app/amo100/issue/SAN-1762), [development](../../../../docs/development.md).

**Expected output:** Evidence-backed handoff and smallest next action.

## Acceptance criteria

Planned scenario identifiers; locate or add appropriate named regression tests during implementation.

| Requirement | Step | Expected outcome | Named test or evidence | Actual result |
| --- | --- | --- | --- | --- |
| SEC-01 | 2.2, 4.2 | Normal login, role scope and cross-user direct denial | rental-actor-isolation | Pending |
| AI-01 | 3.1, 4.1 | Real tool selection and grounded refined results | rental-agent-search | Pending |
| REQ-01 | 3.2, 4.2 | One persisted lead/showing and assigned broker | rental-viewing-receipt | Pending |
| UI-01 | 4.2 | Signed-in desktop/mobile, selection and restored context | rental-native-journey | Pending |
| REC-01 | 4.1, 4.2 | Retrieval fallback, safe retry and no duplicates | rental-recovery-replay | Pending |

## Delivery status and evidence

Implementation, PR/CI, merge and deployed verification: Pending. Actual authenticated runs and persisted transactions have not been executed by this example. Next action: verify current prerequisites and authorized test environment. No application or database modifications performed by writing the example.
