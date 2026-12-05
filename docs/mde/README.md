# MDE AI — Documentation index

One starting point for the MDE marketplace, Ask MDE, native OpenBot platform and engineering delivery. This index links to canonical guides rather than duplicating them. MDE is in prelaunch development; a specification or merged source is not runtime proof.

## Documentation navigation

| Area | Start here |
| --- | --- |
| Product | [PRD](prd.md), [user experience](user-experience.md), [roadmap](roadmap.md) |
| Platform and engineering | [Platform index](platform/README.md) |
| Data | [Database and evidence index](data/README.md) |
| Feature implementation | [All feature plans](plan/README.md), [Rentals](plan/rental/README.md), [Events and Ticketing](plan/events/README.md) |
| Shared capabilities | [Maps](plan/maps/README.md), [Ask MDE](plan/concierge/README.md), [UI/UX](plan/uiux/README.md) |
| Business operations | [Role workspaces](plan/business/README.md), [Venues](plan/venues/README.md), [Trips](plan/trips/README.md) |
| Later scope | [Automation](plan/automation/README.md), [Investment](plan/investment/README.md) |
| Execution | [Linear](https://linear.app/amo100/view/mde-open-773f4550cec9), [AGENTS](../../AGENTS.md) |

Product requirements stay in the PRD, engineering order in the roadmap, live status in Linear, and actual versions in manifests/locks. Feature plans link shared contracts rather than duplicating them. Existing paths remain stable while concurrent engineering and audit PRs are open.

## Start here

| Need | Read |
| --- | --- |
| Project rules and coding-agent workflow | [AGENTS.md](../../AGENTS.md), [developer skills](../../.claude/skills/INDEX.md) |
| Local setup and tenant configuration | [Root quick start](../../README.md#mde-local-quick-start), [MDE tenant README](../../examples/mde/README.md) |
| Product scope and execution | [MDE Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9) — live task status and dependencies |
| Native agents, tools and workflows | [Mastra implementation plan](mastra-plan.md) |
| First working Rentals journey | [Rentals end-to-end delivery plan](plan/rental/README.md) — ordered tasks, data, tools, screens, maps and acceptance |
| Database migration and Rentals inventory | [Supabase implementation plan](data/supabase-implementation-plan.md), [data documentation](data/README.md), [business schema workflow](../../supabase/README.md) |
| Developer tools and upgrade registration | [Developer tools](../mde-developer-tools.md), [upstream registration](../mde-upstream-registration.md) |
| UI delivery order, readiness and corrections | [UI plan](plan/uiux/08-uiux-plan.md) — verified baseline, 37-issue tracker, component matrix, defects and parallel lanes |

## Product and engineering companions

The product guides and database documentation are organized here. Engineering companions remain owned by PR #5; use that PR link until its files merge.

| Existing PR | Documents and purpose |
| --- | --- |
| [PR #20 — Product documentation](https://github.com/amoai-tech/Open-mde/pull/20) | [PRD](prd.md) — requirements; [User experience](user-experience.md) — journeys and wizards; [OpenBot features](openbot-features.md) — native reuse; [Implementation plan](plan.md) — engineering; [Roadmap](roadmap.md) — dependencies |
| [PR #5 — Engineering guides](https://github.com/amoai-tech/Open-mde/pull/5) | `docs/mde/ARCHITECTURE.md`, `DEPLOYMENT.md`, `TESTING.md`, `TROUBLESHOOTING.md` — detailed engineering procedures |
| [Database architecture and migration](data/README.md) | [Architecture and diagrams](data/database-architecture.md), [migration audit](data/supabase-migration.md), Rentals inventory and original JSON evidence |
| [PR #44 — UI audit and delivery plan](https://github.com/amoai-tech/Open-mde/pull/44) | [UI plan](plan/uiux/08-uiux-plan.md) — what exists today, every UI-OPEN issue tracked, the A2UI component matrix, verified defects and the five parallel lanes |

When PR #5 merges, update this index to relative links to its accepted files. Do not recreate its unmerged content here.

## Engineering quick start

1. Read current AGENTS.md, exact Linear issue and relevant skill; inspect the existing checkout and worktree. Reuse native OpenBot configuration and supported renderer before adding code.
2. Verify the pinned OpenBot source/image and native Mastra lockfile. Current main pins Core 1.87.0 / CLI 1.41.0 (SAN-1803); SAN-1741 package work is Done. Core 1.82.0 is a historical comparison only. Verify actual native bridge, actor and deployed runtime separately. Use the [December 4 dependency audit](roadmap.md) and live Linear for execution order.
3. Keep one native identity mapped to a stable business profile, one canonical business service per operation and distinct native operational PostgreSQL, Intelligence history and fresh business Supabase. Use the mandatory declarative schema process; keep legacy MDE independent.
4. Build one real Rentals journey: search → compare → confirm viewing → atomic lead/showing → assigned broker → customer status. No commercial development gates; retain actual actor authorization, consent, RLS, provenance and idempotency.
5. Run focused tests and applicable CI, then authenticated browser/API/DB evidence for real implementation. Preserve Fintech, legacy and hosted data. No public launch without explicit owner authorization.

## Native OpenBot references

| Subject | Guide |
| --- | --- |
| Platform overview | [How OpenBot works](../how-openbot-works.md), [Architecture](../architecture.md) |
| AI integration | [Agent frameworks](../agent-frameworks.md), [Bots](../coworkers.md) |
| Configuration and delivery | [Configuration](../configuration.md), [Deployment](../deployment.md), [Upstream upgrades](../upstream-upgrades.md) |
| UI and compatibility | [App guidelines](../app-guidelines.md), [Design system](../design-system.md), [API and migrations](../api-and-migrations.md) |
| Developer setup | [Development](../development.md), [Skills maintenance](../skills-maintenance.md) |

The upstream documentation remains in [docs/](../README.md). MDE guides and machine-readable evidence belong under `docs/mde/`. Use this canonical path for new links and test imports. [Legacy documentation paths](../mde-open/README.md) retain only compatibility pointers; historical file versions remain in Git history. Upstream documentation and tooling references stay in place.
