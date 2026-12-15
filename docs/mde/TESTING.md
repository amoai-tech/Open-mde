# MDE OpenBot — Testing and acceptance

[Architecture](ARCHITECTURE.md) · [Deployment](DEPLOYMENT.md) · [Troubleshooting](TROUBLESHOOTING.md)

## 1. Evidence, not assumptions

A real journey works across the UI, authenticated API, agent tools and canonical database. Builds, mock tests, CI aggregates and Linear status alone cannot prove a live customer journey. Verify exact commit and target; distinguish passed, failed, skipped, pending and not applicable.

Development must not require deferred ownership, verification, publication or booking approval gates. Retain technical authorization, isolation, integrity and transaction checks. Use existing approved QA accounts and synthetic fixtures, never mutate live customer records. Test payments in the authorized Stripe test environment.

## 2. Test ladder

```mermaid
flowchart TD
    A["Focused tests"] --> B["Format, lint, types"]
    B --> C["SQL, RPC and RLS"]
    C --> D["Pinned Docker build"]
    D --> E["Real runtime smoke"]
    E --> F["Browser journey and DB readback"]
    F --> G["Restart and retry"]
    G --> H["Required CI and exact commit evidence"]
    H --> I{"Applicable proof passed?"}
    I -->|No| J["Fix owning boundary"]
    J --> A
    I -->|Yes| K["Review, merge, verify main"]
```

Use Bun 1.4.3 and the appropriate worktree:

```sh
bun install --frozen-lockfile --ignore-scripts
bun test tests/mde-package.test.ts tests/mde-dev-guide.test.ts
bun run format:check
bun run lint
bun run typecheck
docker build -f examples/mde/Dockerfile -t mde-openbot:qa .
git diff --check
```

PR #4 is merged; the developer-guide test exists. Do not require superseded PR #3 tests. Discover native DB and fresh business SQL tests from their accepted owning PRs. Add tests at the canonical owner of each new behavior.

The upstream bun run test:smoke is opt-in and exercises a computer/action/audit journey. It defaults to Fintech's Risk Analyst and requires the correct bot ID, deployment and credentials. Read [the smoke test](../../tests/smoke/journey.test.ts) before running. Use a disposable authorized environment; do not enable shared customer computers to pass a test. MDE business journeys require separate proof.

Follow [CONTRIBUTING.md](../../CONTRIBUTING.md) for scoped PR CI and full compatibility runs. Distinguish required aggregate checks (verify, MDE branded image and Static analysis (zizmor), subject to live branch settings) from their constituent jobs. Routine code PRs retain the core Bun suite, API compatibility, Chromium and format/lint/type checks; documentation-only diffs may run only applicable changed-file tests. Native/mobile, alternate browsers and startup jobs are conditional; use full-ci for CI-input changes and full compatibility when needed. Record skipped jobs and why; recheck live settings. An admin override is not validation.

## 3. Foundation checkpoints

| Checkpoint | Success criteria | Failure test |
| --- | --- | --- |
| Tenant | MDE title, one Ask MDE, ten skills | Reseed/restart no duplicates, detect wrong tenant |
| Storage | Dedicated native PostgreSQL and coordinated restore proof | No Fintech/business volume changes; preserve encryption key and thread mappings |
| Local QA access | Dedicated project network, explicit edition, bounded readiness | Unrelated peer unreachable; record protected API status for missing, invalid and valid token |
| Identity | Two distinct authorized native Google QA accounts map to separate business profiles | Foreign chats, credentials, files, roles and computer sessions denied |
| Data | Real canonical IDs, prices, currency, coordinates | Denial vs empty vs timeout; structured fallback on vector failure |
| Agent | Real streamed native Mastra tool call with actor context | Missing token, forged actor or foreign resource rejected |
| UI | Grounded cards, details, comparison and supported forms/maps | Keyboard, 390px, loading/error, Stop/Retry and replay |
| Writes | Authorized persisted receipt | Retry/concurrency exactly one action, no partial rows |

## 4. Real-world journeys

These are target acceptance criteria, not implemented feature claims.

| Journey | Example | Success criteria |
| --- | --- | --- |
| Workspace | Login, chat, refresh | Same authorized transcript after refresh/restart |
| Rentals | Furnished two-bedroom in Laureles under budget | Exact inventory facts, compare, correct details and coordinates |
| Viewing | Request a viewing for returned property | One lead + showing for MDE request; correct broker and renter status |
| Events | Discover event, test checkout | Correct price, verified webhook, one ticket/QR, payout where applicable |
| Restaurants | Find venue, supported reservation | Grounded place; actual persisted request or honest unavailability |
| Trips | Plan a day in Medellín | Grounded destinations, route/source provenance |
| Memory | Save and correct preferences | User-specific recall, correction and removal |
| Business | Broker manages own leads, organizer own events | Membership verified; other business denied |
| Super Admin | Create/import/activate/update/unpublish/restore | Real audited action; regular user denied |
| Routines | User-specific reminder | Correct actor, schedule and no duplicate notifications |

### First vertical slice — SAN-1721

- [ ] Authorized native QA renter signs in and opens one Ask MDE.
- [ ] Search returns real MDE records; external leads distinguished with provenance.
- [ ] Refine budget, bedrooms and furnishing; compare returned properties without inventing missing facts.
- [ ] Open correct detail and verify map coordinates where supported.
- [ ] Request viewing through authorized canonical action with specific consent.
- [ ] Read back exactly one lead and one showing for the MDE request, correct broker and renter status.
- [ ] Retry the same action key; get the same receipt without duplicates.
- [ ] Authorized broker sees request; unrelated broker and renter cannot access it.
- [ ] Refresh, 390px, Stop/Retry, restart and failure recovery pass.

### Security matrix

Use two unrelated QA users, authorized business member, outsider and Super Admin. Verify direct API/RPC access as well as UI. Test forged subject and roles, expired sessions, membership revocation, account switching, cross-user thread/memory/files/credentials, computer session, private bookings and leads, and concurrent idempotent requests. Empty fixtures do not prove private access denial: establish actual owned test records first. Use approved existing 1Password QA workflow; never publish tokens, private screenshots or traces.

## 5. Candidate v1.2.7 upgrade and feature regression

Run only against the authorized upgraded target after PR #18; upstream release notes are not local test evidence.

| Feature | Real acceptance | Negative/recovery case |
| --- | --- | --- |
| Native upgrade | v1.2.2 copy migrates to 0206_artifacts_collab, stable bot IDs and prior history | Restore original backup with old image, do not downgrade migrated DB |
| Long runs and mobile | Progress, close/reopen, latest message and existing session work | Stop/retry and provider 429 do not duplicate actions |
| Gemini tools and research | Multi-step search and grounded results; provider fallback on outage | No auth bypass, invented result or duplicate booking |
| Artifacts (SAN-1774 optional) | Private rental report, revise, compare versions, export PDF/CSV; source IDs preserved | Unauthorized reader denied, revoke access, stale save rejected, restore version, bucket unavailable handled |
| Artifact pages | Separate origin, explicit viewer consent for app/model/data use | No app session access or unauthorized connected-app execution |
| Auth and rate limits | Actual native Google QA login; Desktop hosted path if applicable | Old sessions, revoked role, refusal metrics without secrets, bounded 429 handling |

Keep v1.2.2 regression checks until upgrade is proven; repeat on exact v1.2.7 image/source and actual browser/API/database. Artifact runtime is not required to build core Rentals.

## 6. Evidence and merge checklist

| Item | Record |
| --- | --- |
| Scope | Exact commit, PR, branch, environment |
| Versions | Image digest, Bun, Mastra/provider and schema as relevant |
| Tests | Commands, pass/fail/skip counts and reason |
| Runtime | Sanitized actual API result, browser steps and canonical DB readback |
| Security | Positive and negative actor tests |
| Recovery | Restart/restore, retry and failure behavior |
| Changes | Files, rollback path and remaining blockers |

Before merge: required CI green, no conflicts, valid review findings addressed, scope evidence attached. After merge: verify main commit, CI, safe synchronization and requested live deployment. Delete worktrees only if clean, commits preserved and no process uses them. Update existing Linear/PR, not duplicate tickets. Public-launch certification is separate and explicitly authorized.
