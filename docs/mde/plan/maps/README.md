# Maps — shared discovery and routes

[Feature index](../README.md) · [Master roadmap](../../roadmap.md)

Starter implementation guide; not a completed feature or new task. Read live Linear, relevant [skills](../../../../.claude/skills/INDEX.md) and actual source before expanding.

Owners: [SAN-1785](https://linear.app/amo100/issue/SAN-1785), [SAN-1786](https://linear.app/amo100/issue/SAN-1786), [SAN-1787](https://linear.app/amo100/issue/SAN-1787), [SAN-1788](https://linear.app/amo100/issue/SAN-1788), [SAN-1789](https://linear.app/amo100/issue/SAN-1789).

Example: select a Laureles apartment, search visible map area, find nearby gyms and show real travel time.

| Step | Scope |
| --- | --- |
| 1 | 1785: start with one provider-neutral adapter contract and mocked-provider tests; validated coordinates and stable record IDs, cards/pins/details synchronized; honest list fallback. Implement real Google Maps tiles when the development project, restricted keys/origin, quota and billing configuration are verified |
| 2 | 1786: explicit viewport search and selected-place context, cancel stale responses |
| 3 | 1787: real nearby amenities with provider attribution and distances |
| 4 | 1788: routes/travel times and ordered trip stops; distinguish actual route from straight-line distance |
| 5 | 1789: Place Details field masks, cache/attribution policy and cost controls |

Follow the [shared UI plan](../uiux/08-uiux-plan.md): local contract/fixture work can start now; real tiles and live provider acceptance require approved technical configuration. No business approval gate. The list fallback does not prove live map acceptance. Verify current renderer; do not enable withheld A2UI Map as fake map. Reuse [Rentals maps phase](../rental/05-maps-and-advanced-discovery.md). Test invalid/null/approximate coordinates, stale viewport, selection, denied provider, mobile and truthful fallback.

## Handoff

Use [shared UI](../uiux/08-uiux-plan.md), [platform](../../platform/README.md), [data workflow](../../data/README.md) and existing authenticated QA under [SAN-1766](https://linear.app/amo100/issue/SAN-1766). Record actual revision, target, commands, positive/negative/retry evidence and remaining gaps in the existing task. No commercial development gates; retain authorization and consent. For QA use actual owned development records with separate authorized actors on the verified development target, never production customer data or live payment credentials. See the [master test strategy](../../plan.md).
