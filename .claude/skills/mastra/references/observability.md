# Trace a real turn

Trace one actual run from OpenBot conversation/AG-UI to Mastra provider/tool and canonical data receipt. Use existing logs/trace ownership first. Record revision, environment, correlation/run ID, actor alias, tool status, duration and failure class; redact prompts, secrets and PII. Do not invent trace IDs or assume telemetry is already configured.

Inspect installed native logging/tracing/storage capabilities before adding instrumentation. Separate transport failure, model failure, tool denial and committed business effect. A successful model call or healthy route is not end-to-end success. Coordinate SAN-1767 for operational monitoring; use [trace queries](trace-query.md), [metrics](metrics-and-costs.md).

Official: [tracing](https://mastra.ai/docs/observability/tracing/overview).
