---
name: graphify
description: Use for explicit Graphify requests and multi-file architecture, caller, dependency or change-impact investigation in Open-mde. Supplement the primary implementation or review skill.
---

# Graphify (MDE local integration)

Use the [developer tooling guide](../../../docs/mde-developer-tools.md). The installed CLI is the upstream Graphify package; this repository skill deliberately limits its scope to local code analysis.

1. For a single lookup use rg and source inspection instead of building a graph.
2. For structural questions, run `bash scripts/mde-graphify.sh status` and reuse the current worktree's fresh local graph; if missing or stale, build using the documented command. The default scope is MDE-focused, not all of OpenBot. Use direct source for excluded or untracked files; run `build --full` only when the broader reviewed source scope is needed. Install only when the developer requests setup.
3. Query exact symbols first (for example, `managedAgent`, `searchRentalToResult`, `verify_actor_token`). Verify every relevant edge against the actual source, pinned runtime contracts and tests. Stale or missing graph edges are not proof.
4. Never index secrets, customer data, live databases, sibling worktrees or external repositories. Do not enable semantic backends, watch hooks, cloud sync or MCP automatically.
5. Report actual graph evidence or fall back to direct source if the CLI is unavailable. Graphify is not a substitute for CI, authorization or runtime proof.
