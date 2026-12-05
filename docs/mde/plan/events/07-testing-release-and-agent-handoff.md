# 07 — Testing, release and agent handoff

[Events index](README.md) · [Feature index](../README.md)

Owner: [SAN-1729](https://linear.app/amo100/issue/SAN-1729), [SAN-1731](https://linear.app/amo100/issue/SAN-1731), [SAN-1770](https://linear.app/amo100/issue/SAN-1770) with [SAN-1766](https://linear.app/amo100/issue/SAN-1766). Proposed implementation; verify actual source before edits.

## Steps

**7.1** Use [testing skill](../../../../.claude/skills/testing/SKILL.md), [task verifier](../../../../.claude/skills/task-verifier/SKILL.md), [1Password guidance](../../../1password.md) and [development guide](../../../development.md). Normal sign-in with distinct customer/organizer/staff/foreign actors; approved local credential references only. Stripe TEST and isolated database fixtures with actual owned development records; never production customer data or live payment credentials. Record exact SHA and environment.

**7.2** Run focused tests, applicable Bun format/lint/types/tests, isolated database/RLS/transaction tests and build/CI. Use [Playwright authentication](https://playwright.dev/docs/auth) for separate contexts; browser/API/DB evidence and independent financial/security checks. Do not invent test filenames: resolve actual commands against package scripts and QA harness.

## Acceptance matrix (all pending implementation)

| Owner / requirement | Real test / expected proof |
| --- | --- |
| 1729 UI-01 | Create/edit/publish development event, refresh same ID, customer filters and sees actual tier |
| 1729 SEC-01 | Foreign organizer edit denied; authorized admin lifecycle works without commercial gate |
| 1729 REC-01 | Empty results, stale edit, concurrent same-key identical replay, changed-payload conflict, rollback/uncertain commit and restore; no invented dates or inventory |
| 1731 UI-01 | Customer reviews actual tier/quantity/total; TEST checkout; wallet returns purchased quantity after refresh |
| 1731 SEC-01 | Invalid signature, altered total, foreign wallet or scan denied; no card data in AI |
| 1731 REC-01 | Decline/expiry, last-ticket race, webhook replay/out-of-order, simultaneous authorized scans; one fulfillment/check-in and no overbooking. Crash before/after provider creation, unknown session, expired idempotency window and payment/expiry race: recover one session or safely release once; never release an uncertain/live/paid hold |
| 1770 operational | Overview before AI, real scoped order/ticket/attendee reads and correct net/refund/unique scan metrics from SAN-1762 shared definitions; table/chart and optional report agree across America/Bogota local-day boundaries |
| 1770 isolation/recovery | Foreign organizer denied; 390px/keyboard/light/dark; refresh, failure vs zero, optional report scope |
| Schema release | SAN-1761 coordination and SAN-1763 reviewed package, isolated replay/drift/RLS, recovery evidence before hosted activation; target read-back after authorized application |
| UI/Maps | Native Card first paint without AI; EntityCard only on supported A2UI; mocked map adapter and honest list until restricted provider configuration is ready; actual tiles tested separately |
| Integrated | AI and manual actions use same service, exact selected ID, persisted receipt and correct read-back |

**7.3** Verify Railway development image/commit, health/logs and signed-in journey after approved integration; no production charge or public launch. Preserve Fintech and legacy data. Record command, expected/actual outcome, sanitized screenshot/API/DB receipt, rollback/reconciliation and exact blocker. Update existing PR/Linear only when evidence supports status. Documentation checks alone do not satisfy these acceptance criteria.
