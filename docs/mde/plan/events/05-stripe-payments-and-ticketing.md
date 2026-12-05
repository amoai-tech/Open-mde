# 05 — Stripe payments and ticketing

[Events index](README.md) · [Feature index](../README.md)

Owner: [SAN-1731](https://linear.app/amo100/issue/SAN-1731). Proposed implementation; verify actual source before edits.

## Steps

**5.1** Inspect the [legacy amoai-tech/mdeai repository](https://github.com/amoai-tech/mdeai): [`src/app/api/tickets/checkout/route.ts`](https://github.com/amoai-tech/mdeai/blob/75419a3e6b88176dbc7dd1d32a14e87ad43f431f/src/app/api/tickets/checkout/route.ts), [`src/app/api/tickets/wallet/route.ts`](https://github.com/amoai-tech/mdeai/blob/75419a3e6b88176dbc7dd1d32a14e87ad43f431f/src/app/api/tickets/wallet/route.ts), [`src/app/api/tickets/validate/route.ts`](https://github.com/amoai-tech/mdeai/blob/75419a3e6b88176dbc7dd1d32a14e87ad43f431f/src/app/api/tickets/validate/route.ts), and locate its existing webhook and tests. These paths are legacy references, not Open-mde routes. Reuse compatible validators and transaction behavior, not the legacy runtime. Use Stripe TEST only. Server reads actual tier, quantity, capacity, price/currency and fees; persist order attempt and reserve capacity safely. Customer reviews total before server creates idempotent Checkout Session. No model card collection or client-supplied total.

**5.2** Verify webhook signature on raw request, correct Stripe environment/account, order linkage, amount, currency and paid status. Fulfill atomically and dedupe by provider event and order; issue exactly one ticket per purchased unit. Handle concurrent deliveries, out-of-order events, async payment and failure/expiry; release capacity only when safe and reconcile paid-but-unfulfilled orders. Redirect is never payment evidence.

**5.3** Wallet reads actual scoped tickets; QR uses server-issued token with no unnecessary PII. Staff authorization and event match are checked server-side; repeat scan returns existing status, never duplicate attendance. Refund/revoke and capacity adjustment follow supported canonical transitions and financial reconciliation. Document unsupported payout/refund cases; no invented success.

**5.4** Run real TEST success, decline, invalid signature, duplicate webhook/scan, sold-out race, wrong total, refresh and retry. Hand verified scoped order/ticket/check-in/financial read contract to [SAN-1770](https://linear.app/amo100/issue/SAN-1770).

References: [Stripe Checkout](https://docs.stripe.com/payments/checkout), [fulfillment](https://docs.stripe.com/checkout/fulfillment), [webhooks](https://docs.stripe.com/webhooks), [idempotency](https://docs.stripe.com/api/idempotent_requests). Read the actual event semantics and signature/duplicate handling before code. Independent financial/security review required. No live charge.

Output: actual TEST order, ticket wallet, scan and reconciled state.
