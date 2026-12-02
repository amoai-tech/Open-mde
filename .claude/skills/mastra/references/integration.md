# Three different OpenBot surfaces

Inspect [native harness](../../../../agent-mastra/src/mastra/index.ts), [framework contract](../../../../docs/agent-frameworks.md), [standalone example](../../../../examples/mastra-bot/src/index.ts), [tenant](../../../../examples/mde/README.md) and [MDE plan](../../../../docs/mde/mastra-plan.md).

| Surface | Actual responsibility |
| --- | --- |
| agent-mastra | Maintained native Mastra HTTP server, port 4213; authenticated capabilities and run guidance. OpenBot translates through its Mastra bridge, not a second AG-UI route. |
| examples/mastra-bot | Independent protocol example, explicit POST /ag-ui, port 4400, hand-encoded events; protocol demonstration, not the managed MDE server or an authenticated business endpoint. |
| examples/mde | Versioned tenant configuration, one built-in Ask MDE and ten skills; business tool bindings/native remote integration require proof. |

Read actual receiver capability and transport on each continuation. Native guidance is per run, not static instructions; keep credentials/machine-only context out of prompts. Verify signed actor authority separately from service authentication. No legacy Vercel runtime, duplicate CopilotKit route, or invented tools. For a generic external Bot use the documented compatible connection mode; do not confuse the two servers. See [request context](request-context.md), [streaming](streaming.md) and [testing](testing-gates.md).

## Verify the receiver before changing transport

From repository root, inspect the managed entry, standalone entry and tenant agent configuration. The existing managed receiver test checks public /health, rejection without the server token, authenticated /openbot/capabilities and role/tool guidance across turns through the native server. Run the focused harness test using [testing gates](testing-gates.md). In an explicitly authorized local runtime, `curl --fail --silent --show-error --max-time 5 http://127.0.0.1:4213/health` checks only listener health; confirm the configured port first. A capability response alone does not prove Ask MDE is connected or that a customer can book. Use the existing authenticated server-side test path rather than putting tokens in command history.
