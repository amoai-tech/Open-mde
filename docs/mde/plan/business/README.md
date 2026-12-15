# Business workspaces — customer, broker, organizer, partner and admin

[Feature index](../README.md) · [Master roadmap](../../roadmap.md)

Starter implementation guide; not a completed feature or new task. Read live Linear, relevant [skills](../../../../.claude/skills/INDEX.md) and actual source before expanding.

Owners: [SAN-1772](https://linear.app/amo100/issue/SAN-1772), [SAN-1726](https://linear.app/amo100/issue/SAN-1726), [SAN-1728](https://linear.app/amo100/issue/SAN-1728), [SAN-1770](https://linear.app/amo100/issue/SAN-1770), [SAN-1773](https://linear.app/amo100/issue/SAN-1773), [SAN-1774](https://linear.app/amo100/issue/SAN-1774).

Example: broker receives an assigned viewing; organizer sees actual ticket sales; partner responds to a table request; admin fixes a failed operation.

| Role | Operational view |
| --- | --- |
| Customer | Saved places, viewings, tickets, trips and requests |
| Broker | Listings, leads, viewings, scoped CRM |
| Organizer | [Event dashboard](../events/06-organizer-dashboard.md), tickets and check-in |
| Partner | [Venue workspace](../venues/README.md), requests and offerings |
| Super Admin | Native tenant controls plus authorized business inventory, roles, audit and exceptions |

Use deterministic first paint, five reusable templates under [SAN-1723](https://linear.app/amo100/issue/SAN-1723), canonical metrics, typed actions and server actor/membership checks. Native artifacts are optional reports, not an operational database. Prove foreign-role denial, correct assigned records, actual state transitions, metric reconciliation and no AI dependency.

## Handoff

Use [shared UI](../uiux/08-uiux-plan.md), [platform](../../platform/README.md), [data workflow](../../data/README.md) and existing authenticated QA under [SAN-1766](https://linear.app/amo100/issue/SAN-1766). Record actual revision, target, commands, positive/negative/retry evidence and remaining gaps in the existing task. No commercial development gates; retain authorization and consent. For QA use actual owned development records with separate authorized actors on the verified development target, never production customer data or live payment credentials. See the [master test strategy](../../plan.md).
