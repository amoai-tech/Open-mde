# 04 — QA, isolation proof and hand-off

Linear: [SAN-1766](https://linear.app/amo100/issue/SAN-1766), [SAN-1721](https://linear.app/amo100/issue/SAN-1721),
[SAN-1783](https://linear.app/amo100/issue/SAN-1783), [SAN-1784](https://linear.app/amo100/issue/SAN-1784).

## 1. What exists, and what does not

| Fact | Evidence |
| --- | --- |
| 114 focused tests pass at `d874dada` | identity, profile provisioning, discovery contract, Mastra harness |
| Session reuse for browser QA was merged | PR #48, `san-1766/qa-browser` |
| One saved QA session exists | `~/.local/state/mde-qa/account1.json` |
| That session is no longer valid | Replay lands on `/sign`; `people/me/organizations → 401` |
| No second QA session exists | `account2.json` absent |
| No rental end-to-end spec was found | `find` for `*.spec.ts` matching rental/viewing/journey returned none |
| No two-user isolation test exists for the new schema | Probes run as the migration owner |
| PR #51 (QA target + identity response) is open | GitHub |

So the harness is a plan, not an asset. This workstream builds it once and reuses it for SAN-1721,
SAN-1763 and SAN-1783.

## 2. Fixture design

Use a **disposable database** for mutation tests; use the hosted development project only for read-only
search and, later, one approved activation.

| Fixture | Purpose | Notes |
| --- | --- | --- |
| Customer A | happy path | own profile, own browser context |
| Customer B | isolation | different issuer+subject, even if the email looks similar |
| Owner-broker A | assignment | `landlord_profiles.user_id` = A's broker; owns apartment 1 |
| Agency manager | multi-broker case | partner + `partner_members` role `manager` |
| Agency agent | D3 case | member role `agent`; must not see leads unless assigned |
| Outsider | denial | authenticated, no membership, no assignment |
| Apartment 1 | full data | photos, coordinates, price, neighbourhood |
| Apartment 2 | sparse data | no photos, no coordinates — must still be searchable |
| Apartment 3 | empty-result case | neighbourhood that the filter excludes |
| Customer A viewing | read-back + denial | one seeded lead + showing for A, distinct id |
| Customer B viewing | authorized read | one seeded lead + showing for B, distinct id, so B's own read is proven alongside denial of A's |

Seed rules:

- Synthetic emails on `example.invalid`; no real customer data.
- Two distinct identities for the same email in one test, to prove email is not the key.
- One lead and one showing for **each** of A and B, with different ids, so "B sees B's own row" and
  "B cannot see A's row" are both provable. A matrix that only seeds A cannot validate B's authorized read.
- Every hosted mutation runs on QA-owned records and an authorized QA actor only; never on unrelated
  inventory or a real customer account. If a QA-owned record or actor is unavailable, the step is
  **blocked**, not skipped against production data.

## 3. Harness shape

```mermaid
flowchart LR
  A["Browser context A<br/>customer A"] --> APP["MDE development app"]
  B["Browser context B<br/>customer B"] --> APP
  BR["Browser context broker<br/>owner-broker"] --> APP
  APP --> CHAT["Ask MDE"]
  CHAT --> M["mde-mastra"]
  M --> DB[("Disposable DB<br/>then hosted read-only")]
  T["SQL assertions"] --> DB
```

- One Playwright/Bun runner with three isolated contexts (storage state per actor).
- No shared cookies, no shared browser profile, no admin account for customer steps.
- Every mutation test asserts the database after the browser step; a UI toast is not proof.
- Sanitised artifacts only: no emails, cookies, tokens, addresses or private notes in reports.

## 4. The 15-row acceptance ledger

Each row records: test name, actor(s), expected, actual, status (`pass` / `fail` / `blocked` / `not run`),
exact revision, and evidence path. A blocked row names the missing prerequisite; it is never a pass.

| # | Test | Expected | Status today |
| --- | --- | --- | --- |
| 1 | Customer A sign-in | one canonical profile | Blocked — saved session 401 |
| 2 | Customer B sign-in | a different canonical profile | Blocked — no second account |
| 3 | Repeat A sign-in | same UUID, no duplicate | Not run |
| 4 | Shared inventory | A and B see the same real apartments | Blocked |
| 5 | Empty search | honest empty page, no fallback claims | Not run |
| 6 | Details by id | exact record, photos or placeholder | Not run |
| 7 | Compare | correct selected ids, factual values | Not implemented |
| 8 | Viewing request | one lead + one showing + one receipt | Fail — no function |
| 9 | Duplicate request | same receipt, no new rows | Not implemented |
| 10 | A reads own viewings | only A's rows | Not implemented |
| 11 | B cannot read A's rows | 0 rows or denied | Not implemented |
| 12 | Broker queue | assigned lead visible; unrelated broker denied; revoked membership denied | Not implemented |
| 13 | Browser refresh | conversation and receipt restored | Blocked |
| 14 | Mobile 390 px | sign-in, search, viewing, read-back usable | Blocked |
| 15 | AI failure | clear recovery, no invented booking | Not run |

## 5. Isolation matrix (SAN-1783)

Run this once, on real sessions, against the chosen identity path. It is the same harness as SAN-1766.

| # | Case | Expected |
| --- | --- | --- |
| 1 | A reads own viewing | exact row |
| 2 | A reads B's viewing id | denied / not found, no data |
| 3 | B reads own viewing | exact row, different id |
| 4 | Broker assigned to A's lead | sees A's lead and showing |
| 5 | Unrelated broker | 0 rows |
| 6 | Broker with revoked `user_roles` row or revoked `partner_members` row | 0 rows on the next request; the membership row may remain |
| 7 | Customer A switches organization | scope recomputed; no foreign business record |
| 8 | Logout, then replay a read | 401/403 |
| 9 | Consent removed (approval/intent) | commit refused |
| 10 | Expired credential | refresh or deny; no silent access |
| 11 | Forged actor in tool input | `INVALID_INPUT`/`FORBIDDEN`; no write |
| 12 | Direct Data API / direct table write | permission denied |
| 13 | B opens A's chat/thread/artifact | denied |

Rules: do not use an admin account for a customer step; do not weaken a policy to make a test pass; record
"not run" rather than infer.

## 6. Journey script (SAN-1721)

Desktop 1440 and mobile 390×844, in this order:

1. Sign in as A.
2. Ask: "Find furnished apartments in Laureles under COP 3,000,000."
3. Confirm cards show real IDs, prices, neighbourhoods, photos or an honest placeholder.
4. Open one property's details from the card.
5. Select two and compare.
6. Choose a preferred date/time; confirm the summary.
7. Approve the request (native approval or intent, per the chosen design).
8. Verify the receipt: lead id, showing id, status `requested`.
9. Open "my viewings" (chat card or page) and see the same record.
10. Sign in as the assigned broker in a separate context; call the broker queue read
    (`list_broker_leads` / `getBrokerLeads`) and see the lead. An unrelated broker sees zero rows.
11. Sign in as B; confirm no access to A's record.
12. Refresh mid-conversation; confirm history and the receipt survive.
13. Repeat at 390 px.
14. Stop/retry during the request; confirm no duplicate. Retry **after** the appointment time and confirm
    the original receipt is returned, not a validation error.
15. Expire the confirmation intent, then retry a committed request: the original receipt is reconciled;
    a new request from an expired intent is refused.

Evidence: screenshots at each step, the SQL rows after step 8, the network trace for the tool call, and the
exact deployed revision. Do not claim a booking from a chat card alone.

## 7. Railway verification

| Check | How | Expected |
| --- | --- | --- |
| Exact revision | `railway deployment list` for both services | same commit that was tested |
| Health | `GET /health` on the public app; platform healthcheck on `mde-mastra` | 200 |
| Private only | `RAILWAY_PUBLIC_DOMAIN` unset on `mde-mastra` | no public URL |
| Service auth | call a protected Mastra route without `x-openbot-agent-token` | 401 |
| Tool round trip | one signed-in search | real rows, no fabricated ids |
| Restart | redeploy; repeat sign-in and read-back | history and receipts preserved |
| Rollback | redeploy previous image digest; disable `MDE_RENTAL_TOOLS` | chat still works, no tool calls |

Do not print environment values. Read only names; compare token lengths at most.

## 8. Status of the 20-row audit matrix

| Test | Result | Evidence |
| --- | --- | --- |
| Customer A login | **Blocked** | saved session → `/sign`; 401 |
| Customer B login | **Blocked** | no second saved session |
| Shared inventory | **Partial** | 45 rows via SQL; no runtime role |
| Customer privacy | **Not tested** | 0 viewings; no read RPC |
| Broker isolation | **Not tested** | 0 leads; agency assignment gap |
| Business isolation | **Not tested** | no service enforces membership |
| Multiple memberships | **Not tested** | schema supports, no resolver |
| Super Admin | **Not implemented** | no admin RPC |
| Forged identity | **Not tested** | nothing verifies an actor yet |
| Revoked membership | **Not implemented** | schema supports, no runtime check |
| Rental search | **Partial** | `search_rentals`, 45 rows; restricted execution unproven |
| Empty search | **Not tested** | RPC returns empty by design |
| Comparison | **Not implemented** | no tool/page |
| Viewing request | **Fail** | no function, 0 rows |
| Duplicate request | **Not implemented** | no receipt path |
| Transaction failure | **Not implemented** | no function |
| Browser refresh | **Blocked** | no signed-in session |
| Mobile | **Blocked** | no signed-in session |
| Railway restart | **Not tested** | volume exists; no drill |
| AI failure | **Not tested** | no business tool to fail |

## 9. SAN-1784 close-out checklist

1. The SAN-1780 decision is linked and still matches the shipped code.
2. Every SAN-1783 row is pass, or explicitly blocked with the missing prerequisite.
3. Local proof and hosted proof are labelled separately; CI is green at the exact head.
4. No duplicate auth engine, no broad grant, no unapproved hosted change.
5. Rollback is documented and was exercised once.
6. Linear tasks SAN-1760/1719/1762/1721 are updated with the outcome, not just a link.
7. The next owner (SAN-1727) has the tool ids, actor contract, error codes and test commands.

## 10. Test commands and environment

```bash
# focused unit/integration (runs today)
bun test tests/mde-identity.test.ts tests/mde-profile-provision.test.ts \
  app/tests/discovery-contract.test.ts agent-mastra/src/mastra/index.test.ts

# disposable database (Docker; not run in this audit)
bash supabase/probes/run_rentals_local.sh
bash supabase/probes/run_viewing_local.sh        # new, SAN-1761

# browser (proposed)
MDE_QA_BASE_URL=https://mde-openbot-development.up.railway.app \
  bun test tests/e2e/rentals-journey.spec.ts
```

Environment rules:

- Credentials come from 1Password or the approved secret store; never from a committed file.
- Railway `QA_TEST_EMAIL` / `QA_TEST_PASSWORD` exist but the customer app signs in with Google; confirm
  which account is authorized before use.
- Never use the migration owner for browser-driven tests.
- Never point a test at production or at the legacy MDE database.

## 11. Definition of done for the milestone

The Rentals milestone is complete only when **all** of the following are true at one recorded revision:

1. Customer A signs in and gets a stable profile.
2. A searches real MDE inventory and sees only real records.
3. A opens details and compares selected records.
4. A requests a viewing with explicit consent.
5. Supabase holds exactly one lead, one showing and one receipt.
6. The assigned broker can see the request; another broker cannot.
7. A can read the persisted status.
8. B cannot see A's record.
9. The same flow works at 390 px.
10. A refresh and a Railway restart preserve the conversation and the receipt.
11. No step fabricates a result when the model, database or network fails.

Anything less is progress, not completion.
