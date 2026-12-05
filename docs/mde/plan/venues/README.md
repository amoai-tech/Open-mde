# Venues — restaurants, cafés and nightlife

[Feature index](../README.md) · [Master roadmap](../../roadmap.md)

Starter implementation guide; not a completed feature or new task. Read live Linear, relevant [skills](../../../../.claude/skills/INDEX.md) and actual source before expanding.

Owners: [SAN-1730](https://linear.app/amo100/issue/SAN-1730), [SAN-1732](https://linear.app/amo100/issue/SAN-1732), [SAN-1773](https://linear.app/amo100/issue/SAN-1773).

Example: find a rooftop restaurant for four, select a real venue and request a table.

1. Audit legacy place/venue/menu/package data and membership; reuse canonical discovery, media and map contracts.
2. Build real venue cards, filters/details and external source links. Provider research is not availability.
3. Use one scoped request service for date/time/party size or private venue request. Persist receipt; distinguish requested, confirmed, declined, canceled and unsupported. No invented reservation.
4. Partner manages own profile, menus/packages and actual requests; customer reads status; test duplicate retry, foreign partner denial and mobile. Follow existing booking/partner dependencies.

## Handoff

Use [shared UI](../uiux/08-uiux-plan.md), [platform](../../platform/README.md), [data workflow](../../data/README.md) and existing authenticated QA under [SAN-1766](https://linear.app/amo100/issue/SAN-1766). Record actual revision, target, commands, positive/negative/retry evidence and remaining gaps in the existing task. No commercial development gates; retain authorization and consent. For QA use actual owned development records with separate authorized actors on the verified development target, never production customer data or live payment credentials. See the [master test strategy](../../plan.md).
