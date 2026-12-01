# Native harness and tool proof

Read [agent framework integration](../../../../docs/agent-frameworks.md) and [native source](../../../../agent-mastra/src/mastra/index.ts). The harness is a Mastra HTTP server reached through OpenBot's native bridge. Do not assume a second AG-UI route is needed. Verify current role/tool guidance and receiver capability from the pinned docs and actual runtime.

Target clean Mastra 1.86 is a recorded product decision, not a claim about the checked-out wildcard manifest. Pin compatible packages in the owning implementation task; check installed types, exports and lockfile.

Selectively adapt business functions and authorization from legacy MDE; keep old website runtime out of the new deployment dependency graph. Scope tools, request context and storage by trusted actor and thread. Test role propagation across continuation, tool-call/result ordering, provider failure, stop/resume and durable receipts. No service token alone as user identity.
