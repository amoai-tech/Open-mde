---
name: linear-task
description: "Use when creating, rewriting, auditing or reporting the status of Linear tasks and dependencies. Not for direct code implementation, PR review, or routine explanation."
---

# Linear task — clear outcome and honest status

1. Read exact existing issue, parent/dependencies, status, related PRs and implementation evidence. Search for duplicates before creating work. Separate developer skills from customer Bot capabilities.
2. Use the verified SAN key and plain-English title; never invent an IPI key or replace a real task identity.
3. State user outcome and a concrete example. Include scope, exclusions, canonical owner, ordered implementation steps, dependency edges and observable acceptance criteria.
4. For multiple changes, split into demoable vertical slices only when independently reviewable; do not create tasks for every verification step. Reuse existing issues; record follow-up in the owning task.
5. Classify defects, risks and unknowns. Development blockers differ from public-launch blockers. Respect the owner's prelaunch policy and technical security boundaries.
6. Update only relevant fields/comments, retain unrelated requirements, and link exact PR/commit/test proof. Do not mark Done from estimates, a status label or old CI.

Example: "One existing MDE account signs in and only sees its own conversations and bookings." Proof: two QA users, authorized and denied read/write paths, durable identity binding.

**Output:** SAN key · exact title → outcome → steps/dependencies → evidence/status → next action.
