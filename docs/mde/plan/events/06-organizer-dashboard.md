# 06 — Organizer dashboard

[Events index](README.md) · [Feature index](../README.md)

Owner: [SAN-1770](https://linear.app/amo100/issue/SAN-1770). Proposed implementation; verify actual source before edits.

## Steps

**6.1** Reuse [SAN-1723](https://linear.app/amo100/issue/SAN-1723) five shared templates and [business workspace plan](../business/README.md). Before AI, show scoped Overview, My Events, Tickets, Attendees, Check-in and Analytics. Create/Edit links to [SAN-1729](https://linear.app/amo100/issue/SAN-1729); scans/refunds route to [SAN-1731](https://linear.app/amo100/issue/SAN-1731) only.

**6.2** Consume the shared authorized metric read contract owned by [SAN-1762](https://linear.app/amo100/issue/SAN-1762), following the [PRD](../../prd.md). Use SAN-1731 financial truth; include metric key/definition, event/business scope, date window and America/Bogota timezone, currency/units, count/sum grain, as-of timestamp, source query/version and status definitions. Reconcile equivalent local date windows consistently; distinguish TEST and actual transactions. Distinguish paid orders, issued tickets, refunded money, net sales and unique validated check-ins; define attendance denominator and zero/unknown separately. Do not sum unlike currencies. Chart/Table must reconcile to the same dataset; no fabricated targets or PII leaks.

**6.3** Ask MDE can explain scoped actual metrics; optional private native artifacts under [SAN-1774](https://linear.app/amo100/issue/SAN-1774) may snapshot and export them, never change order/ticket state. Reauthorize refresh, share and drill-down; core workspace works without AI or artifacts.

**6.4** Verify two organizer contexts, no-AI first paint, actual TEST order/scan, reconciled totals after refunds, no duplicate scan, chart/table and optional report equality under the same metric contract and America/Bogota local-day boundary, 390px and failed-read versus zero-data. Output: authorized operational views and read-back proof.
