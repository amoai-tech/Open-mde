# Trips — attractions and saved itineraries

[Feature index](../README.md) · [Master roadmap](../../roadmap.md)

Starter implementation guide; not a completed feature or new task. Read live Linear, relevant [skills](../../../../.claude/skills/INDEX.md) and actual source before expanding.

Owners: [SAN-1744](https://linear.app/amo100/issue/SAN-1744) (Explore), [SAN-1745](https://linear.app/amo100/issue/SAN-1745) (itineraries). Related shared work: [SAN-1795](https://linear.app/amo100/issue/SAN-1795) saved places and [SAN-1788](https://linear.app/amo100/issue/SAN-1788) routes; these are not Trips owners or additional formal blockers. Direct Linear prerequisites: SAN-1744 follows [SAN-1725](https://linear.app/amo100/issue/SAN-1725) and [SAN-1719](https://linear.app/amo100/issue/SAN-1719); SAN-1745 follows SAN-1725 and SAN-1744.

Example: plan three days in Medellín, save stops, adjust day order and reopen the same trip.

1. Ground attractions and activities with stable place IDs, source and actual location; distinguish unknown hours.
2. Reuse native discovery, [Maps](../maps/README.md) and saved places. Build editable dated days and ordered stops; use real route data where supported.
3. Persist user-owned trip and revision with safe reorder/save/reload; proposed itinerary is not a reservation.
4. Test two-user isolation, stale edits, missing route/hours, save/replay, 390px and restart.

## Handoff

Use [shared UI](../uiux/08-uiux-plan.md), [platform](../../platform/README.md), [data workflow](../../data/README.md) and existing authenticated QA under [SAN-1766](https://linear.app/amo100/issue/SAN-1766). Record actual revision, target, commands, positive/negative/retry evidence and remaining gaps in the existing task. No commercial development gates; retain authorization and consent. For QA use actual owned development records with separate authorized actors on the verified development target, never production customer data or live payment credentials. See the [master test strategy](../../plan.md).
