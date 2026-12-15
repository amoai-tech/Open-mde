# Ponytail and Graphify — developer tooling

These tools support engineers, Claude Code and Codex; they are not Ask MDE customer skills or Railway runtime dependencies. Graphify is local-only: use the checked-out repository (normally `/home/sk/mde-open`), or its isolated development worktree when editing a PR. Hosted indexing, remote graph memory, cloud sync, and paid Graphify services are not required. Commit only scripts, tests and documentation; never the generated graph.

## Installation and usage

Ponytail is installed as a repository-scoped upstream MIT skill, pinned to [source commit](https://github.com/DietrichGebert/ponytail/tree/ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10) with its license. Claude Code discovers .claude/skills/ponytail; Codex uses the existing .agents/skills symlink convention. Start a fresh session and explicitly invoke the skill (Claude: /ponytail, Codex: $ponytail). Ponytail supplements the primary skill for the current explicit request only. No lifecycle hooks, plugin marketplace changes or automatic mode tracking are installed. The full upstream plugin is optional and outside this PR.

Graphify uses the official PyPI distribution [graphifyy 0.9.123](https://pypi.org/project/graphifyy/0.9.123/) (Python 3.12 via uv), isolated per worktree. The upstream package and SQL parser are pinned (`graphifyy[sql]==0.9.123`, `tree-sitter-sql==0.3.13`); other transitive dependencies are not lockfile-pinned. Linux/macOS with POSIX file locking are supported. The local agent skill uses a restricted wrapper rather than running the upstream project installer, which can change agent instructions and hooks.

From the checked-out Open-mde worktree, after installing [uv](https://docs.astral.sh/uv/getting-started/installation/):

```bash
bash scripts/mde-graphify.sh install
bash scripts/mde-graphify.sh version
bash scripts/mde-graphify.sh build
bash scripts/mde-graphify.sh status
bash scripts/mde-graphify.sh query "managedAgent"
```

Claude: /graphify; Codex: $graphify. Use the skill to guide scoped queries and confirm the results in source. Supply one quoted question that does not start with a dash; the pinned CLI does not support a query option separator. The default `build` snapshots tracked working source in the MDE tenant, managed Mastra, Supabase schemas/migrations/probes/import code, shared code, discovery UI and selected tests/scripts. It skips untracked files, links, fixtures, known private/build-output directories, directories named `generated` (case-insensitive, including the tracked app/mobile API clients), and unsupported file types. Generated source elsewhere may still be included; inspect the actual source when needed. `build --full` expands to supported tracked source across OpenBot with the same exclusions; use only when needed after reviewing the scope. Focused scope matches directory boundaries, exact entry files and explicit MDE filename families, not unrelated similarly named directories. Neither mode indexes every file or proves complete call coverage. `status` verifies the graph and hashes the selected working source, branch and commit; `query` refuses missing, empty, malformed or stale graphs with actionable diagnostics. An empty graph is not a usable index: the pinned upstream extractor rejects zero-node results as well. Rebuild after relevant edits or branch changes. Untracked files are deliberately absent; inspect them directly. Build, status and query use one worktree-local nonblocking lock; a failed rebuild leaves the prior graph intact. The snapshot and temporary extraction output are deleted on normal completion or handled failure; after a killed process, the next command holding the worktree lock removes abandoned private snapshots (the extractor retains the lock while running). Only the validated JSON graph and embedded freshness record are published atomically. Do not share graph output; each worktree has its own ignored environment and graph.

## Real-world workflow

```mermaid
flowchart TD
 A[Linear task and AGENTS] --> B{Multi-file dependency question?}
 B -->|Yes| C[Graphify local code graph]
 B -->|No| D[Direct source lookup]
 C --> D
 D --> E[Ponytail reuse and minimal complete change]
 E --> F[Implement and test]
 F --> G[Review and verify real user journey]
```

Example: for a broken rental search, trace actual search callers, adapter and filters with Graphify, verify the results in code, then use Ponytail to reuse the existing fallback rather than create a competing engine. Run focused tests and prove real inventory results.

## Safety and rollback

The wrapper fixes GRAPHIFY_BACKEND=none, code-only extraction, disables query logging and sets GRAPHIFY_NO_AUTO_REFRESH=1 to prevent upstream user-scope skill/plugin refreshes. No provider or live database credentials needed for graph extraction. Review the scan scope and ignore patterns first: tracked source can still contain sensitive content; exclusions are defense in depth, not a security boundary. Do not run an install concurrently with a build or query. The upstream global skill may report a version warning; use the pinned project wrapper rather than changing global agent settings. Never index sensitive files or use semantic extraction on private data. Generated output and the local venv are ignored by Git, Docker and Biome. No hooks, cloud sync or watch mode are enabled. To uninstall, remove only the selected worktree's .mde-dev-tools/graphify and graphify-out directories after checking their contents; removing repository skills is a normal reviewed Git change.

## Verification

- Run bash -n scripts/mde-graphify.sh and the existing skill checks.
- Confirm both agents discover the project skills.
- Confirm package version, build a code-only graph, query a known caller and check the edge against source.
- Verify ignored output and no changed agent settings, credentials, app dependencies or runtime configuration.
- Run applicable CI. This guide describes expected behavior. Example queries: `managedAgent`, `searchRentalToResult`, `verify_actor_token`. Graph references may include unresolved imports or inaccurate paths; check the actual source and tests. A code graph never proves runtime authorization or database isolation.

References: [Ponytail installation](https://github.com/DietrichGebert/ponytail/blob/ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10/INSTALL.md), [Graphify source](https://github.com/Graphify-Labs/graphify/tree/5d962d2da8a9d8f50d632aaa8686d63dcf2450ff).

Additional reference: [Graphify v8 skill](https://github.com/Graphify-Labs/graphify/tree/v8/skills/graphify) (reuse the existing-graph fast path and precise queries; MDE intentionally uses code-only local extraction rather than semantic extraction, hooks or cloud sync).
