# MDE tenant (SAN-1717)

This package adapts the official Fintech example for one default customer-facing Ask MDE Bot and ten shared skills. The original Fintech package remains unchanged.

Build from the repository root:

```sh
docker build -f examples/mde/Dockerfile -t mde-openbot:dev .
```

The Dockerfile builds the native OpenBot frontend from this checkout with the MDE tenant selected, then replaces the prebuilt web assets in the pinned server image. Branding is compile-time, so copying only brand.yaml is not sufficient. The build uses the pinned upstream Bun image and frozen lockfile; no provider keys are needed to build. The browser title and installable app name match MDE AI; upstream icons are retained.

The base image is pinned to the official v1.2.14 release manifest. MDE defaults to OpenAI GPT-6 Luna using the native model settings. The model was verified against the managed Mastra runtime; this does not prove MDE business integration. No secrets are included. Supply the deployment environment securely. Remove `TENANT_PACKAGE_DIR` from any copied environment to use the MDE image default, or explicitly set `TENANT_PACKAGE_DIR=../examples/mde`. An inherited Fintech value overrides the Dockerfile default and loads the wrong tenant. Never point operational database migrations at the MDE business Supabase database.

This package is for isolated development QA only: do not connect private business records or expose it to customers until SAN-1719 and SAN-1720 prove actor authorization and transaction idempotency. The viewing and bookings skills are instructions only, with no business tools granted by this package.

No package channels are seeded: use supported per-user conversation creation and membership. No unconnected knowledge sources are declared. Skill tool declarations do not grant apps. Exa and Firecrawl are supplementary; MDE business tools and Mastra router integration remain SAN-1720. The built-in Bot is the default development baseline. SAN-1720 can opt the same package Bot into the native Mastra adapter for isolated development; private business tools still require verified actor context.

Do not apply this package blindly to the existing Fintech volume: the current manually created MDE Bot and private /rentals skill could collide or survive package seeding. Verify supported migration/retirement and preserve existing records. Shared browser/computer is not a tenant boundary. Keep the current reference deployment unchanged until boot, reseed, two-user isolation, grants and actual MDE journeys pass. See SAN-1719 for identity integration.

## Native Mastra development activation (SAN-1720)

The tenant uses native package interpolation, not a second bot or custom CopilotKit runtime.
Keep `ask-mde` and its ten skill slugs unchanged. For an explicitly authorized development
deployment, configure the OpenBot service with:

```dotenv
BOT_PROVIDER=openai
BOT_MODEL=gpt-6-luna
MDE_ASK_MDE_AGENT_TYPE=remote-mastra
PICKED_HARNESS_IMAGE=ghcr.io/copilotkit/openbot-agent-mastra
PICKED_HARNESS_URL=http://mde-mastra.railway.internal:4213
AGENT_ENDPOINT_ALLOWED_HOSTS=mde-mastra.railway.internal:4213
```

On Railway, the picked-harness image setting above identifies the native Mastra harness to
the OpenBot server; it does not provision the remote service. The existing Mastra service must
actually run this fork's reviewed Dockerfile from the same revision, NOT the upstream stock
Mastra image (which has no Ask MDE agent). The exact native discovery and auth contract must be
verified on the pinned OpenBot image before switching the tenant.

Set the endpoint and managed-harness settings together; a remote package Bot with a blank endpoint
is retired by the upstream loader. The matching `MANAGED_AGENT_TOKEN` and `MODEL_GATEWAY_TOKEN`
must already be configured securely; use Railway references for the Mastra model gateway keys.
Do not put credential values in the tenant. The selected native Mastra agent is `ask-mde`.
On the existing Mastra service, set `BOT_PROVIDER=openai`, `BOT_MODEL=gpt-6-luna` and
`MDE_ASK_MDE_ENABLED=true` before enabling the OpenBot opt-in. The managed harness reads its own
deployment model settings; changing the OpenBot service alone is not sufficient. Use the existing
private OpenBot model gateway and Responses API for Luna tool calls. Verify both services use
Luna in a new signed-in Ask MDE conversation, including a tool call and its continuation.
The OpenAI key and gateway credential remain deployment secrets. See
https://developers.openai.com/api/docs/models/gpt-6-luna and the native
[model settings](../../docs/configuration.md#the-model-list).
The image includes the fixed versioned tenant file at `/app/examples/mde/agents.yaml`; the
native Agent reads its `system_prompt` at startup and combines it with OpenBot's per-run standing
role, tool guidance and learned skills. The generic `openbot` agent remains unchanged and no
second customer-facing Bot or service is created. Deploy both images from the same reviewed tenant
revision. The short `role_description` is identical in both modes; no manual prompt override is
needed. When Ask MDE is enabled, a missing, unreadable or invalid package refuses startup with a
safe reason category (missing_file, unreadable_file, invalid_yaml, invalid_agents or invalid_prompt).
Mastra registers its own /health before custom routes, so failing startup prevents a false
healthy deployment. Unexpected programming errors also fail startup. Logs never quote the
package contents. A disabled Ask MDE agent does not require the tenant file. The versioned source and bundle layouts are
resolved from the module location; arbitrary filesystem overrides are intentionally unsupported.
Verify the Ask MDE roster and authenticated capabilities before switching OpenBot. Remove the
obsolete `MDE_ASK_MDE_ROLE_DESCRIPTION` setting if present.

Before activating an existing database, prove the exact pinned image can load both modes,
reseed twice without duplicates, preserve the existing bot/skills/history, authenticate the native
bridge, and restore the built-in route using an isolated fixture. A real signed-in harmless
chat and tool continuation are required after activation. Do not use a successful direct Mastra
HTTP response as proof that Ask MDE itself is connected. Unset the OpenBot opt-in and picked-harness settings to restore the built-in package
configuration; disable the optional Mastra agent after restoring the built-in route. The
short subtitle is unchanged in either mode. Verify rollback behavior on an isolated fixture. No private
business tools or shared computer permissions are granted by this switch.

## Ask MDE visual replies

The existing native CopilotKit catalog is enabled by the deployment capability; this package only adds bot and skill instructions. It does not grant tools, enable omitted components, or create another renderer. The four deliberate omissions in OpenBot remain in place. In particular, use a labelled location list rather than a simulated map. Actual map, media and business workflow integrations are owned by SAN-1768 and SAN-1762.

Until a connected search action is proven, rental/event refinements are text follow-ups, not inert sliders or selectors. A writable catalog input edits surface state; a supported Apply action must send its bound values to the search workflow and display the returned results. Until trusted MDE media is returned by a trusted tool, omit inline photos and retain validated original listing/source links. These are prompt-level safeguards, not a renderer URL enforcement boundary; SAN-1768 owns enforceable media delivery and safe URL handling. Keep discovery and development records usable without commercial approval gates.

For an existing deployment, inspect the current Ask MDE bot and ten skill records, their grants, and the supported tenant update mechanism before rollout. The upstream configuration guide describes package checksum changes being noticed on boot and deployment skills being seeded; a pre-existing user-owned skill with the same slug can shadow a package skill. Do not assume a new image overwrites every existing instruction. Use an authorized isolated development deployment to apply the candidate twice, verify stable bot/skill identities, effective prompts, retained history/grants and no duplicates, and rehearse restoring the previous package. If the deployment retains a shadowing or edited record, use the supported native administration path with the owner, not deletion/reseeding or direct database edits. Do not change the Fintech reference deployment or expose the local single-user QA instance publicly.

Native visual responses are the default for discovery, recommendations, comparisons, itineraries and supported workflows. Customers do not need to mention CopilotKit or ask for a component. In a dedicated signed-in QA conversation, test ordinary customer wording: "Plan a three-day Medellín trip", "Find a furnished two-bedroom apartment in Laureles under COP 4 million", "Compare the available apartments", and "Recommend a romantic restaurant". Verify the corresponding native surfaces when grounded results and render_ui are available. Also test "What does furnished mean?" for a concise text answer and an explicit text-only request. Use the native admin playground for separate renderer diagnostics, not as evidence of default agent behavior. Inspect actual `render_ui` calls, accepted operations, data sources and the committed chat surfaces. The synthetic fixture tests prove renderer behavior, not model tool choice, hosted skill update or real booking success. If a capability is absent, require a truthful text fallback. Record the actual deployed revision, mobile behavior and refresh/restart results before claiming completion.

References: https://github.com/CopilotKit/OpenBot/blob/v1.2.14/docs/configuration.md#tenant-package and https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.14.
