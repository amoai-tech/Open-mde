# Mastra reference index

Load the smallest relevant set, not the entire library. All examples are guidance, not proof of an enabled capability. Verify pinned source and installed contracts first.

## Core and integration

| Reference | Load for |
| --- | --- |
| [core-concepts.md](core-concepts.md) | Choose the smallest native primitive |
| [embedded-docs.md](embedded-docs.md) | Version-matched API discovery |
| [remote-docs.md](remote-docs.md) | External documentation lookup |
| [versions-and-migrations.md](versions-and-migrations.md) | Compatible Mastra upgrade |
| [integration.md](integration.md) | Three different OpenBot surfaces |
| [agents.md](agents.md) | One Ask MDE and agent registration |
| [tools.md](tools.md) | Typed grounded business tools |
| [structured-output.md](structured-output.md) | Tool results and native UI |

## Workflow execution

| Reference | Load for |
| --- | --- |
| [workflows.md](workflows.md) | Deterministic business workflows |
| [workflow-state.md](workflow-state.md) | State and receipts |
| [suspend-and-resume.md](suspend-and-resume.md) | Optional confirmation and continuation |
| [durable-execution.md](durable-execution.md) | Crash recovery |
| [schedules-and-routines.md](schedules-and-routines.md) | Native routines and recurring work |
| [idempotency.md](idempotency.md) | Exactly one logical business effect |

## Security and persistence

| Reference | Load for |
| --- | --- |
| [request-context.md](request-context.md) | Trusted per-run actor context |
| [authentication.md](authentication.md) | Runtime and business authorization |
| [memory.md](memory.md) | Native history and preferences |
| [storage.md](storage.md) | Private checkpoints |
| [guardrails-and-processors.md](guardrails-and-processors.md) | Technical guardrails |
| [workspace-security.md](workspace-security.md) | Filesystem and computer isolation |

## Models, transport and extensions

| Reference | Load for |
| --- | --- |
| [model-selection.md](model-selection.md) | Supported model registry |
| [provider-routing.md](provider-routing.md) | Native gateway and provider errors |
| [gemini.md](gemini.md) | Gemini-compatible wire protocol |
| [streaming.md](streaming.md) | Event order and Stop |
| [mcp.md](mcp.md) | Scoped MCP tools |
| [mcp-apps.md](mcp-apps.md) | Supported interactive tool surfaces |
| [subagents.md](subagents.md) | Measured delegation |
| [knowledge-and-rag.md](knowledge-and-rag.md) | Documents versus inventory |
| [skills-and-sandboxes.md](skills-and-sandboxes.md) | Developer and runtime skill boundaries |
| [runtime-tool-selection.md](runtime-tool-selection.md) | Native skill routing |

## Verification and operations

| Reference | Load for |
| --- | --- |
| [observability.md](observability.md) | Trace a real turn |
| [trace-query.md](trace-query.md) | Scoped trace and span queries |
| [metrics-and-costs.md](metrics-and-costs.md) | Latency and cost |
| [evaluations.md](evaluations.md) | Golden cases and real model tests |
| [mastra-api.md](mastra-api.md) | Safe CLI inspection |
| [common-errors.md](common-errors.md) | Failure diagnosis |
| [testing-gates.md](testing-gates.md) | Decisive runtime proof |
| [deployment.md](deployment.md) | Railway and Docker proof |
| [legacy-reuse.md](legacy-reuse.md) | Selective source reuse |
| [platform-and-feedback.md](platform-and-feedback.md) | Explicitly out-of-scope upstream operations |
