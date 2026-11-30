# Native renderer and transport

Inspect [native provider](../../../../app/src/lib/copilot/provider.tsx), [A2UI adapter](../../../../app/src/lib/copilot/a2ui.ts), [gallery registry](../../../../app/src/lib/copilot/gallery-registry.ts), [gallery](../../../../app/src/components/gallery) and installed manifest. Use existing standard catalog entries and supported native UI; verify version-specific documentation before adding a component.

Example: rental comparison uses actual returned listing IDs and fields; absent balcony data stays unknown. Selecting a card and its map pin updates the same native state. Refresh restores history and result context without another action.

Use upstream layout, copy and data-access rules for application screens. For customer-facing generative surfaces, keep typed inputs/results, accessible actions, mobile layout, source attribution, error state and replay proof. Do not copy old Next.js React components without verifying native support.
