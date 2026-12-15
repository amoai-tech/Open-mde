# Events and Ticketing — end-to-end delivery plan

[Feature index](../README.md) · [MDE PRD](../../prd.md) · [Master roadmap](../../roadmap.md)

**Outcome:** An organizer creates and publishes a development event with real ticket tiers; a signed-in customer discovers it, pays using Stripe TEST and receives a durable ticket/QR. Authorized staff check in the ticket once and see reconciled sales and attendance.

This is a proposed implementation companion, not evidence of working event functionality.

## Source baseline — December 5, 2026

- GitHub main inspected at d874dada: the declarative [business schema](../../../../supabase/schemas/) has rental/identity tables and no event, order or ticket table definitions. Event schema and tool integration are work to implement; hosted catalog not rechecked for this docs change.
- Existing [Mastra entry](../../../../agent-mastra/src/mastra/index.ts), [tenant skills](../../../../examples/mde/skills.yaml), [shared UI plan](../uiux/08-uiux-plan.md) and [data plan](../../data/supabase-implementation-plan.md) are reuse points; their presence does not prove the event workflow.
- Legacy [MDE repository](https://github.com/amoai-tech/mdeai) contains event search, checkout, wallet, validation and host-agent source paths; inventory them before porting. No legacy Next.js runtime or credentials copied.

## Ownership and dependencies

| Owner (live Linear) | Scope | Direct prerequisites verified Dec 5 |
| --- | --- | --- |
| [SAN-1729](https://linear.app/amo100/issue/SAN-1729) — Event Discovery and Organizer Workspace | Event schema, discovery, create/edit/publish, tier handoff | [SAN-1725](https://linear.app/amo100/issue/SAN-1725), [SAN-1726](https://linear.app/amo100/issue/SAN-1726) |
| [SAN-1731](https://linear.app/amo100/issue/SAN-1731) — Stripe Payments and Ticketing | Checkout, fulfillment, wallet/QR, check-in, refund/reconciliation contracts | [SAN-1729](https://linear.app/amo100/issue/SAN-1729) |
| [SAN-1770](https://linear.app/amo100/issue/SAN-1770) — Organizer Command Center | Scoped operational views and analytics | [SAN-1729](https://linear.app/amo100/issue/SAN-1729), [SAN-1731](https://linear.app/amo100/issue/SAN-1731) |

Shared: [SAN-1757](https://linear.app/amo100/issue/SAN-1757) data workflow, [SAN-1761](https://linear.app/amo100/issue/SAN-1761) shared schema coordination, [SAN-1763](https://linear.app/amo100/issue/SAN-1763) reviewed release handoff, [SAN-1762](https://linear.app/amo100/issue/SAN-1762) shared authorized metric read contract (America/Bogota), [SAN-1766](https://linear.app/amo100/issue/SAN-1766) authenticated QA, [SAN-1723](https://linear.app/amo100/issue/SAN-1723) templates, [SAN-1768](https://linear.app/amo100/issue/SAN-1768) media, [SAN-1785](https://linear.app/amo100/issue/SAN-1785) Maps. They own shared contracts, not duplicate event implementations; these coordination points do not change the formal Linear dependencies above. Independent source audit, fixtures and UI prep can start now; require real integration contracts at the join.

## Phases

| Step | Guide | Output |
| --- | --- | --- |
| 1 | [Foundation and runtime](01-foundation-and-runtime.md) | Identity, reuse and scoped integration |
| 2 | [Supabase schema and storage](02-supabase-schema-and-storage.md) | Reviewed event/tier and transaction contracts |
| 3 | [Mastra tools and workflows](03-mastra-tools-and-workflows.md) | Grounded discovery and authorized organizer actions |
| 4 | [Frontend and CopilotKit](04-frontend-and-copilotkit.md) | Native event list, details and editor |
| 5 | [Stripe payments and ticketing](05-stripe-payments-and-ticketing.md) | TEST order, ticket, wallet and scan receipt |
| 6 | [Organizer dashboard](06-organizer-dashboard.md) | Reconciled operational UI |
| 7 | [Testing, release and handoff](07-testing-release-and-agent-handoff.md) | Actual UI/API/DB evidence |

```mermaid
flowchart TD
 A[1 Source and actor contracts] --> B[2 Event schema]
 B --> C[3 Mastra discovery and editor]
 B --> D[4 Native event UI]
 C --> E[5 Stripe TEST and tickets]
 D --> E
 E --> F[6 Organizer operations]
 F --> G[7 Signed-in evidence]
```

## Core / MVP / advanced

Core: actor-scoped event CRUD, real discovery and tier contract. MVP: Stripe TEST checkout and wallet, secure QR check-in, refunds/reconciliation as supported, organizer dashboard and mobile/recovery. Advanced: optional reports, reminders and supported payout integration after financial truth is proven. No public charges or commercial eligibility gate during development. Capacity and authorization are integrity checks.

Use the [acceptance matrix](07-testing-release-and-agent-handoff.md) and existing Linear criteria; do not mark any feature complete from this document.
