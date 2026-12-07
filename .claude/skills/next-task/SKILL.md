---
name: next-task
description: Select one coordinator-approved Open-MDE task from the shared git-native queue.
---

# MDE next-task

Read AGENTS.md, TASKS.md, PROGRESS.md and docs/mde/tasks-md.md. Use the locked local CLI and this repository only. If missing, install from the committed lockfile with `npm ci --prefix tools/tasks-md --ignore-scripts --no-audit --no-fund` before use.

1. Fetch the claims ref without force: `git fetch origin refs/heads/tasks-claims:refs/heads/tasks-claims`. Stop if fetch fails. Run `DO_NOT_TRACK=1 ./tools/tasks-md/node_modules/.bin/tasks list --json`. Filter the returned JSON explicitly: no assignee, no nonempty blocked reason, and no blockedBy ID that is still present. Version 0.10.2 list flags are unreliable with the git-native backend. The claim operation is the final authority. Without an explicit assigned task ID, report candidates and stop.
2. Verify the current Linear issue, owner, dependencies, existing PR and write-set. For implementation obtain coordinator approval. Read-only review packages do not authorize changes to existing PRs or Linear.
3. The coordinator reserves the assigned ID using a unique actor for this agent session and stores the claim response privately as described in the queue guide. The agent receives only the task ID, actor and lease expiry; never claim independently or request the fencing token in chat. Refresh the queue and verify the assigned actor owns the live, unexpired claim before starting or writing. If missing, expired or reassigned, stop and contact the coordinator.
4. Follow domain skills, run focused tests and report evidence and blockers. No automatic merges, deployments, worktree removal, cross-repo roaming or task draining. Stop after this task.
5. Report task ID, actor, evidence, blockers, a proposed evidence stage and any missing-work proposals using the queue guide. The coordinator approves additions and progress corrections; workers never modify the shared queue or roadmap scores independently. Coordinator revalidates the live claim against its stored receipt and runs `complete` after acceptance or `unclaim` if interrupted/rejected, using the original actor and token. Coordinator retains the receipt until the mutation is confirmed. No override or takeover if the receipt is missing or the claim changed; stop and reconcile safely. Never edit generated TASKS.md manually.
