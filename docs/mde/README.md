# MDE AI — Documentation index

One starting point for the MDE marketplace, Ask MDE, native OpenBot platform and engineering delivery. This index links to canonical guides rather than duplicating them. MDE is in prelaunch development; a specification or merged source is not runtime proof.

## Start here

| Need | Read |
| --- | --- |
| Project rules and coding-agent workflow | [AGENTS.md](../../AGENTS.md), [developer skills](../../.claude/skills/INDEX.md) |
| Local setup and tenant configuration | [Root quick start](../../README.md#mde-local-quick-start), [MDE tenant README](../../examples/mde/README.md) |
| Product scope and execution | [MDE Linear view](https://linear.app/amo100/view/mde-open-773f4550cec9) — live task status and dependencies |
| Native agents, tools and workflows | [Mastra implementation plan](mastra-plan.md) |
| Database migration and Rentals inventory | [Data documentation](data/README.md), [business schema workflow](../../supabase/README.md) |
| Developer tools and upgrade registration | [Developer tools](../mde-developer-tools.md), [upstream registration](../mde-upstream-registration.md) |

## Product and engineering companions

The following documents are owned by existing PRs, not copied into this follow-up. Follow the PR to its Files changed tab until merged, then use the accepted paths. This avoids broken links to files not yet on main.

| Existing PR | Documents and purpose |
| --- | --- |
| [PR #20 — Product documentation](https://github.com/amoai-tech/Open-mde/pull/20) | `docs/mde/prd.md` — requirements; `user-experience.md` — journeys and wizards; `openbot-features.md` — native reuse; `plan.md` — implementation; `roadmap.md` — dependencies |
| [PR #5 — Engineering guides](https://github.com/amoai-tech/Open-mde/pull/5) | `docs/mde/ARCHITECTURE.md`, `DEPLOYMENT.md`, `TESTING.md`, `TROUBLESHOOTING.md` — detailed engineering procedures |
| [PR #11 — Database architecture](https://github.com/amoai-tech/Open-mde/pull/11) | PR #11 currently proposes the old paths; target `docs/mde/data/` for the canonical diagrams before merge. Integrate its index content with the [data index](data/README.md), preserving compatibility pointers if needed |

When these PRs merge, update this index to relative links to the accepted files. Do not recreate or relocate their unmerged content in this PR.

## Engineering quick start

1. Read current AGENTS.md, exact Linear issue and relevant skill; inspect the existing checkout and worktree. Reuse native OpenBot configuration and supported renderer before adding code.
2. Verify the pinned OpenBot source/image and native Mastra lockfile. Core 1.82.0 is the frozen baseline; 1.86 is the target subject to SAN-1741 evaluation. Never infer the deployed version from source alone.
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

The upstream documentation remains in [docs/](../README.md). MDE human-readable guides belong under `docs/mde/`; old moved guide paths contain compatibility links. Keep original machine-readable evidence and established upstream/tooling references in place unless their consumers are deliberately migrated.
