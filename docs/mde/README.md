# MDE AI — Documentation index

Start here for the MDE marketplace and Ask MDE. **Prelaunch development.** The numbered reading order below is stable; existing document paths remain unchanged so active PRs, skills and historical links do not break. New multi-phase module plans use numbered filenames inside their owning folder. Linear owns live task status; source pins and runtime evidence own versions and readiness.

## Numbered reading order

| No. | Canonical document | What to read it for |
| --- | --- | --- |
| 01 | [Product requirements](prd.md) | Customers, core features, business roles and scope |
| 02 | [OpenBot capability catalog](openbot-features.md) | Existing and new native features, version boundaries, examples and estimated value |
| 03 | [OpenBot adoption plan](plan/00-openbot-adoption.md) | Core/advanced priorities, task impact, reuse decisions and verification |
| 04 | [Architecture and platform](platform/README.md) · [Structure plan](platform/openbot-structure-plan.md) · [Upgrade plan](platform/openbot-upgrade-plan.md) · [Verified data and agent audit](platform/data-and-agent-audit.md) · [Delivery plan review](platform/delivery-plan-review.md) · [CopilotKit and OpenBot patterns](platform/copilotkit-patterns-for-mde.md) | Native workspace, runtime, integration and engineering references |
| 05 | [Master implementation plan](plan.md) | Engineering contracts, phases and shared responsibilities |
| 06 | [Mastra plan](mastra-plan.md) · [Private workflow storage](mastra-storage.md) | Native agents, tools, workflows and optional recovery |
| 07 | [Data index](data/README.md) · [Supabase plan](data/supabase-implementation-plan.md) | Business schema, migrations, RLS, inventory and evidence |
| 08 | [User experience](user-experience.md) · [UI/UX implementation](plan/uiux/08-uiux-plan.md) | Native cards, maps, responsive workspaces and dashboards |
| 09 | [Feature delivery index](plan/README.md) | Detailed module plans and implementation phases |
| 10 | [Roadmap](roadmap.md) · [Live Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) | Existing tasks, dependencies and live progress |
| 11 | [Agent rules](agent-rules.md) · [Development workflow](development.md) · [AGENTS](../../AGENTS.md) | Security invariants, worktree coordination and evidence |
| 12 | [Development](../development.md) · [Deployment](../deployment.md) · [Upstream upgrades](../upstream-upgrades.md) · [Developer tools](../mde-developer-tools.md) · [Upstream registration](../mde-upstream-registration.md) | Setup, tests, deployment, upgrades and recovery |

## Feature plan navigation

| No. | Module | Plan |
| --- | --- | --- |
| 01 | Rentals and Broker CRM | [Rentals](plan/rental/README.md) · [Delivery summary](plan/rentals-delivery.md) |
| 02 | Events and tickets | [Events](plan/events/README.md) |
| 03 | Maps and nearby discovery | [Maps](plan/maps/README.md) |
| 04 | Concierge / Ask MDE | [Concierge](plan/concierge/README.md) |
| 05 | Venues, restaurants and nightlife | [Venues](plan/venues/README.md) |
| 06 | Trips and attractions | [Trips](plan/trips/README.md) |
| 07 | Customer, broker, organizer, partner and admin | [Business workspaces](plan/business/README.md) |
| 08 | Shared UI | [UI/UX](plan/uiux/README.md) |
| 09 | Routines, goals and channels | [Automation](plan/automation/README.md) |
| 10 | Investment | [Investment](plan/investment/README.md) |

## Engineering quick start

1. Read [AGENTS.md](../../AGENTS.md), the exact Linear task and [developer skills](../../.claude/skills/INDEX.md); inspect the current checkout and existing worktree. See [local quick start](../../README.md#mde-local-quick-start) and [tenant configuration](../../examples/mde/README.md).
2. Verify the pinned OpenBot source/image and Mastra lockfile (reviewed Core 1.89.0 / CLI 1.43.0); consult the [dependency audit](roadmap.md). The pinned OpenBot version and image digest are in `package.json`, `backend-images.env` and `examples/mde/Dockerfile`; the [upgrade plan](platform/openbot-upgrade-plan.md) tracks the next upgrade. Verify actual bridge, actor, deployment and feature flags separately; never silently upgrade.
3. Keep one native identity, one stable business profile, one canonical service per action and separate native operational data, Intelligence history, business Supabase and optional private workflow storage. Follow [business schema workflow](../../supabase/README.md) and [activation runbook](../../supabase/activation.md).
4. Prove Rentals: search → compare → confirm viewing → atomic lead/showing → assigned broker → customer status. No commercial development gates; retain actor authorization, consent, RLS, provenance and idempotency.
5. Run focused tests, applicable CI, real authenticated browser/API/DB checks and recovery. Preserve Fintech and legacy app; no public launch without explicit owner authorization.

## Native OpenBot references

Use local [upstream docs](../README.md) for the checked-out version and the [official versioned docs](https://github.com/CopilotKit/OpenBot/tree/v1.2.12/docs) / [releases](https://github.com/CopilotKit/OpenBot/releases) for upgrade candidates.

| Subject | Guide |
| --- | --- |
| Platform overview | [How OpenBot works](../how-openbot-works.md), [Architecture](../architecture.md) |
| AI integration | [Agent frameworks](../agent-frameworks.md), [Bots](../coworkers.md), [Public research](../web-research.md) |
| Access and automation | [Approvals](../approvals.md), [Routines](../routines.md), [Automatic learning](../automatic-learning.md), [MCP by URL](../plugins/mcp-by-url.md) |
| Configuration and release | [Configuration](../configuration.md), [Deployment](../deployment.md), [Upstream upgrades](../upstream-upgrades.md) |
| UI and compatibility | [App guidelines](../app-guidelines.md), [Design system](../design-system.md), [API and migrations](../api-and-migrations.md) |
| Developer setup | [Development](../development.md), [Skills maintenance](../skills-maintenance.md), [Developer tools](../mde-developer-tools.md), [Upstream registration](../mde-upstream-registration.md) |

## Document ownership and active PRs

The PRD owns product requirements, the capability catalog owns versioned native reuse, the adoption plan owns cross-domain recommendations, implementation plans own contracts and acceptance, Linear owns live status. Do not duplicate plans or replace evidence with prose.

- [PR #5](https://github.com/amoai-tech/Open-mde/pull/5) owns engineering companions (architecture, deployment, testing, troubleshooting); link to the accepted files after merge rather than recreate them.
- [PR #59](https://github.com/amoai-tech/Open-mde/pull/59) owns multi-user Rentals audit; [PR #62](https://github.com/amoai-tech/Open-mde/pull/62) owns roadmap/progress updates. This index does not replace either.
- [PR #20](https://github.com/amoai-tech/Open-mde/pull/20) supplies product documentation, [PR #44](https://github.com/amoai-tech/Open-mde/pull/44) the UI audit, and [data evidence](data/README.md) the database architecture, inventory and original JSON records.
- Preserve [legacy documentation compatibility pointers](../mde-open/README.md), upstream docs and existing inbound links. No credential values, personal data or private transcripts in documentation.
