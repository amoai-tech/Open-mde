# 04 — Frontend and CopilotKit

[Events index](README.md) · [Feature index](../README.md)

Owner: [SAN-1729](https://linear.app/amo100/issue/SAN-1729). Proposed implementation; verify actual source before edits.

## Steps

**4.1** Read [shared UI plan](../uiux/08-uiux-plan.md), [app guidelines](../../../app-guidelines.md), [design system](../../../design-system.md), and [actual renderer](../../../../app/src/lib/copilot/a2ui.ts). Check installed catalog and grants before choosing components. Use existing native shell, DetailPanel and shared discovery contract; no legacy provider or catalog.

**4.2** Build deterministic event list, category/date/neighborhood/price filters, card, details and actual tier picker. Use native Card composition, existing image/media, Badge, Select and Button for deterministic first paint. Reserve EntityCard for agent-authored A2UI surfaces; share the SAN-1792 record mapper and never render duplicate cards for one result. Use advanced Carousel/DateTimeInput only on the surface where the pinned renderer supports them. Missing data is explicit; safe links and photos under [SAN-1768](https://linear.app/amo100/issue/SAN-1768). Use [Maps plan](../maps/README.md) for real pins, otherwise a labelled list.

**4.3** Compose the deterministic organizer editor with existing native form controls and supported table/tabs; map Form/TextField/Select/DateTimeInput to agent-authored A2UI only where supported. Manual and AI edits share validation and writer. Review draft, publish, refresh stable ID and discover actual event. Core event editor is not the downstream organizer dashboard.

**4.4** Test deterministic first paint, filter refinement, stable selection, keyboard/light/dark, 390px, refresh, loading/empty/error and denial. References: [official catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog), [state and actions](https://docs.copilotkit.ai/generative-ui/components/state-and-actions) — verify against pinned renderer, not merely public availability.

Output: native browse/editor/detail and verified tier handoff.
