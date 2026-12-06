# MDE OpenBot upgrade action (SAN-1716)

MDE reuses CopilotKit's [upstream integration](upstream-upgrades.md) and retains its isolated merge, regression checks and independently verified Git bundle. The MDE workflow adds release discovery, authenticated image metadata, deduplication and a release checklist. The upstream guide describes the generic/manual workflow; this page describes our extension.

## Run it

- The existing `OPENBOT_UPSTREAM_UPGRADES=true` repository variable enables both the daily 10:23 UTC check and manual dispatch from `main`. Set it to false to pause both. Push registration only runs the permissionless registration job.
- The scheduled run checks the newest official stable release. Manual dispatch still takes the exact tag and independently verified commit. Preview releases, downgrades, wrong commits, stale baseline overrides and unverifiable release metadata are refused. An already integrated version or an existing automation upgrade PR is skipped.
- The recorded `.openbot-upstream.json` baseline is authoritative. Remove the bootstrap `OPENBOT_UPSTREAM_COMMIT` variable after the first recorded integration; a conflicting override is rejected.
- The read-only discovery job verifies the official tag and release manifest against CopilotKit's publish-workflow attestation, resolves the immutable backend image and checks upstream ancestry. It hands trusted metadata to both jobs. If main changes between discovery, integration and publication, rerun against the new main.
- Candidate checks run without publishing credentials. The separate publishing job executes only reviewed main code, independently recomputes the clean merge, then creates one PR. The configured GitHub App must be able to write contents, workflows and pull requests. No automatic merge, release, migration or deployment.
- The existing automation branch prefix and PR title are used for duplicate detection. Manually prepared upgrade PRs should use the same prefix/title so the scheduler recognizes them.

## What gets updated?

The integration merges the **selected upstream release tag**, including its docs, skills, API specs, generated clients, code, tests, migrations and lockfiles. It does not copy unreviewed docs or code from upstream main. Git preserves fork-only files and changes unless a merge conflict needs a human decision. The proposed PR lists changed documentation and skill paths; reconcile MDE-specific guides with the accepted version instead of overwriting them.

For conflicts or failing checks, download the retained candidate and report from the Actions run. Resolve deliberately in a separate worktree, preserving upstream ancestry, MDE tenant/skills, CI configuration and the independently managed Mastra dependency policy. Do not use ours/theirs globally or weaken the bundle verifier. Conflicted candidates never publish automatically. A manually resolved upgrade must go through normal PR CI.

## Before merge

The MDE tenant image check verifies the official release manifest and requires `package.json`, `.openbot-upstream.json`, `backend-images.env` and the MDE Dockerfile frontend version and immutable backend FROM to match. The exact new image reference appears in the PR body. An ordinary clean upstream merge cannot edit the MDE-only Dockerfile without breaking the independent bundle verifier; update the pin in the reviewed PR, then rerun CI. This is intentional, not an automatic source rewrite.

Use existing tests and required CI: one Ask MDE and ten unique skills; native Mastra package and tool continuation; identity authorization; rental search/transaction tests; MDE branded image build and Mastra harness smoke. Preserve lockfiles and required CI. The initial integration checks are not a substitute for the full PR checks. Reconcile release policy if publishing a fork release. Review the official release notes and API/migration guidance.

## Deployment (separate)

Before changing a durable operational database, verify a backup and restore in an isolated fixture, rehearse the target migration and verify the resulting history. OpenBot applies native migrations on startup; never run them against MDE business Supabase. Preserve Fintech and legacy MDE. Deploy only the reviewed revision to Railway development, check actual image/commit and health, sign in with two QA users, test native Ask MDE, tool continuation, cards/map, persistence, viewing idempotency and isolation. These hosted tests are not executed by the upgrade action. Public launch is separate.

References: [upstream integration](upstream-upgrades.md), [deployment](deployment.md), [API and migration rules](api-and-migrations.md), [official stable releases](https://github.com/CopilotKit/OpenBot/releases), [MDE upgrade workflow](https://github.com/amoai-tech/Open-mde/actions/workflows/upstream-upgrade.yml).
