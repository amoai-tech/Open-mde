# Crash recovery

Distinguish stream reconnection, durable agent execution, workflow checkpointing and business exactly-once effects. Verify installed versions and storage/event-broker support; release notes describe version-specific changes, not features proven in the current lockfile or deployed runtime; follow [version guidance](versions-and-migrations.md). Do not opt into experimental storage v2 or evented engines without an isolated benchmark and recovery test.

When required, use private persisted checkpoints, bounded worker concurrency, stable operation keys and supported recovery/lease semantics. Test kill/restart before and after commit, two workers, replay, user Stop and restoration. A resumed run can still retry a side effect; canonical idempotency is mandatory. Prefer simpler transactions for short requests.

Official: [durable agents](https://mastra.ai/docs/harness/durable-agents), [releases](https://github.com/mastra-ai/mastra/releases).
