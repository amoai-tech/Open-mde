# Three different OpenBot surfaces

Inspect [native harness](../../../../agent-mastra/src/mastra/index.ts), [framework contract](../../../../docs/agent-frameworks.md), [standalone example](../../../../examples/mastra-bot/src/index.ts), [tenant](../../../../examples/mde/README.md) and [MDE plan](../../../../docs/mde/mastra-plan.md).

| Surface | Actual responsibility |
| --- | --- |
| agent-mastra | Maintained native Mastra HTTP server, port 4213; authenticated capabilities and run guidance. OpenBot translates through its Mastra bridge, not a second AG-UI route. |
| examples/mastra-bot | Independent protocol example, explicit POST /ag-ui, port 4400, hand-encoded events; protocol demonstration, not the managed MDE server or an authenticated business endpoint. |
| examples/mde | Versioned tenant configuration, one built-in Ask MDE and ten skills; business tool bindings/native remote integration require proof. |

Read actual receiver capability and transport on each continuation. Native guidance is per run, not static instructions; keep credentials/machine-only context out of prompts. Verify signed actor authority separately from service authentication. No legacy Vercel runtime, duplicate CopilotKit route, or invented tools. For a generic external Bot use the documented compatible connection mode; do not confuse the two servers. See [request context](request-context.md), [streaming](streaming.md) and [testing](testing-gates.md).
