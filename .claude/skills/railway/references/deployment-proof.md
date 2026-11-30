# Deployment and observability

Use [deployment guide](../../../../docs/deployment.md) and actual Railway service configuration. Record commit or immutable image digest, target service/environment, health, logs, volume mount and resource budget. Preserve the existing Fintech reference and every non-disposable volume.

Before a stateful upgrade, make a verified backup and restore it to separate storage. Confirm migration compatibility; an image rollback is not a data rollback. Test restart and authorized tenant journeys, and document exact recovery steps. Never destroy a service to make capacity.

Instrument only actionable questions: failed run/tool type, latency by stage, duplicate/retry status, provider failure, deployment revision. Use structured redacted logs, correlation IDs, metrics and traces; avoid raw credentials and private conversation content.
