---
name: next-task
description: Select one coordinator-approved Open-MDE task from the shared git-native queue.
---

# MDE next-task

Read AGENTS.md and docs/mde/tasks-md.md. Use the pinned CLI and this repository only.

1. Fetch the claims ref without force: `git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims`. Stop if fetch fails. Run `DO_NOT_TRACK=1 npx -y @tasks-md/cli@0.10.2 list --json`. Filter the returned JSON explicitly: no assignee, no nonempty blocked reason, and no blockedBy ID that is still present. Version 0.10.2 list flags are unreliable with the git-native backend. The claim operation is the final authority. Without an explicit assigned task ID, report candidates and stop.
2. Verify the current Linear issue, owner, dependencies, existing PR and write-set. For implementation obtain coordinator approval. Read-only review packages do not authorize changes to existing PRs or Linear.
3. Claim the assigned ID with `DO_NOT_TRACK=1 npx -y @tasks-md/cli@0.10.2 claim <id> --as <unique-agent-session> --json`. Proceed only on a confirmed claim and retain the returned fencing token locally. If lost, stop and refresh. Do not log tokens. Do not begin new work if the lease is expired; revalidate with the coordinator.
4. Follow domain skills, run focused tests and report evidence and blockers. No automatic merges, deployments, worktree removal, cross-repo roaming or task draining. Stop after this task.
5. Coordinator verifies the result and uses `complete` or `unclaim` with the original actor and current token. Never edit generated TASKS.md manually.
