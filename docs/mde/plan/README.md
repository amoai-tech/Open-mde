# MDE feature implementation plans

[Back to MDE](../README.md) · [Platform](../platform/README.md) · [Data](../data/README.md)

Start with [00 — OpenBot adoption: core and advanced](00-openbot-adoption.md) for version-aware native reuse and existing task impact. Continue with the existing [master engineering plan](../plan.md), [PRD](../prd.md), and [roadmap](../roadmap.md). Linear owns live status, scope and formal dependencies. These are execution companions, not extra epics or release evidence.

| Feature | Plan | Existing task ownership | Documentation depth |
| --- | --- | --- | --- |
| Discovery pages | [01 — Discovery pages roadmap](01-discovery.md) | [SAN-1771](https://linear.app/amo100/issue/SAN-1771), [SAN-1798](https://linear.app/amo100/issue/SAN-1798) | Shared three-panel UX, native features and ordered delivery |
| Rentals | [Rentals](rental/README.md) | [SAN-1727](https://linear.app/amo100/issue/SAN-1727), [SAN-1728](https://linear.app/amo100/issue/SAN-1728) | Existing detailed phases |
| Events & tickets | [Events](events/README.md) | [SAN-1729](https://linear.app/amo100/issue/SAN-1729), [SAN-1731](https://linear.app/amo100/issue/SAN-1731), [SAN-1770](https://linear.app/amo100/issue/SAN-1770) | Detailed phases |
| Maps | [Maps](maps/README.md) | [SAN-1785](https://linear.app/amo100/issue/SAN-1785)–[SAN-1789](https://linear.app/amo100/issue/SAN-1789) | Starter plan |
| Concierge | [Ask MDE](concierge/README.md) | [SAN-1743](https://linear.app/amo100/issue/SAN-1743), [SAN-1737](https://linear.app/amo100/issue/SAN-1737) | Starter plan |
| Venues | [Restaurants, cafés, nightlife](venues/README.md) | [SAN-1730](https://linear.app/amo100/issue/SAN-1730), [SAN-1732](https://linear.app/amo100/issue/SAN-1732), [SAN-1773](https://linear.app/amo100/issue/SAN-1773) | Starter plan |
| Trips | [Attractions and itineraries](trips/README.md) | [SAN-1744](https://linear.app/amo100/issue/SAN-1744), [SAN-1745](https://linear.app/amo100/issue/SAN-1745) | Starter plan |
| Business | [Role workspaces](business/README.md) | [SAN-1772](https://linear.app/amo100/issue/SAN-1772), [SAN-1726](https://linear.app/amo100/issue/SAN-1726), [SAN-1774](https://linear.app/amo100/issue/SAN-1774) | Starter plan |
| UI/UX | [Shared UI](uiux/README.md) | [SAN-1723](https://linear.app/amo100/issue/SAN-1723), [SAN-1798](https://linear.app/amo100/issue/SAN-1798), [SAN-1801](https://linear.app/amo100/issue/SAN-1801) | Existing detailed audit |
| Automation | [Routines and channels](automation/README.md) | [SAN-1733](https://linear.app/amo100/issue/SAN-1733), [SAN-1735](https://linear.app/amo100/issue/SAN-1735), [SAN-1736](https://linear.app/amo100/issue/SAN-1736) | Later scope |
| Investment | [Property investment](investment/README.md) | [SAN-1739](https://linear.app/amo100/issue/SAN-1739) | Later scope |

## Delivery order

First prove Rentals, while event schema investigation, test fixtures and shared UI/Maps work can proceed independently. Events and venues reuse the shared discovery and business-action contracts; ticketing follows event identity and tiers. Organizer and partner dashboards follow their domain transactions. Trips reuse grounded discovery and routes. This is implementation guidance, not a change to formal Linear edges.

## Standard for new plans

Use [Rentals](rental/README.md) or [Events](events/README.md) as the example. Include a concrete user journey, exact owner and prerequisites, dated source versus hosted evidence, reuse decision, data and security boundaries, tools, UI and mobile, numbered phases with reference links, acceptance and handoff. For a small scope, keep all sections in one README. Split only when the plan needs separate phase owners. Link to shared contracts instead of copying them.

All plans are prelaunch. No commercial approval gates; actual authorization, consent, truthful provenance, capacity, atomicity and idempotency remain mandatory. No credentials, personal data or raw transcripts in docs. No public launch without owner authorization.
