---
name: railway
description: "Use when deploying, inspecting or troubleshooting the OpenBot Railway service, container health, logs, persistent volumes, runtime version or recovery."
---

# Railway — verify the actual deployment

Read [deployment](../../../docs/deployment.md), [configuration](../../../docs/configuration.md) and the current service/Linear scope. Inspect connected Railway project, environment, services, current deployment, image/source, health, logs, capacity and volume mounts before changing anything.

1. Identify exact authorized target and source SHA or immutable image digest. Do not claim deployment from GitHub alone.
2. Keep the existing Fintech reference and its volumes intact. Use isolated MDE QA service/storage; never reuse production credentials or expose single-user QA publicly. Verify capacity; no deletion/upgrade purchase to bypass plan limits.
3. Verify secret variable names via authorized provider, not values; use [1password](../1password/SKILL.md). Pin image and record reversible migration/rollback route.
4. Deploy only when requested and permitted. Confirm health, runtime revision, startup logs and correct tenant. Verify authenticated, unauthorized and real relevant journeys; history/records survive restart. Check resource budget and failure behavior.
5. Before changing stateful runtime, prove backup/restore on separate storage; do not assume image downgrade reverses database migration.
6. Use [Railway docs](https://docs.railway.com/) and actual connected CLI/MCP behavior. Report specific capacity, access or provider blocker, preserving existing services.

See [deployment and observability](references/deployment-proof.md).

**Output:** target → exact revision → health/logs → journey/persistence → rollback/blocker.
