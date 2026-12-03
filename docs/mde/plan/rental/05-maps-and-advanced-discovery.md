# Phase 5 — Maps and advanced discovery

[Rental plan index](README.md)

Steps 10 and 12. Extend discovery after the first transaction proof; adapter preparation can proceed independently.

## 6. Core and advanced maps

Step 10: SAN-1785 core real tiles, grounded pins, price labels, fit bounds, card/pin/detail synchronization; SAN-1797 mobile. Keep list records with unknown coordinates, label approximate accuracy, do not show zero/zero or invented pins. Map unavailable: honest location list (UI-08b), never counted as real map (UI-08).
Step 12: SAN-1786 explicit search visible bounds/selected area, SAN-1787 nearby supermarkets/gyms, SAN-1788 actual travel duration/routes, SAN-1789 Place Details, attribution, restricted keys and cost controls. Reuse legacy patterns after reading its AGENTS, adapt to native shell. Avoid separate map search state or auto-requery on every camera event. Verify authorized Maps project/Map ID/restricted browser key; no new paid resource without authorization.
References: [Advanced Markers](https://developers.google.com/maps/documentation/javascript/advanced-markers/start), [Nearby Search](https://developers.google.com/maps/documentation/places/web-service/nearby-search), [Routes](https://developers.google.com/maps/documentation/routes), [PostGIS](https://supabase.com/docs/guides/database/extensions/postgis).
