# Gemini-compatible wire protocol

The native harness has gemini-signatures.ts, tool-call-index.ts and focused index.test.ts cases for compatible OpenAI wire endpoints. Inspect those before changing SDK, provider, tool-call serialization or replay. Do not assume a direct Google SDK is loaded. Preserve returned thought signatures, matching toolCallId/result, ordering and valid indexes; don't strip or fabricate provider fields from generic examples.

Test actual captured synthetic protocol fixtures, multiple tool calls, missing index, continuation after tool result, provider failure and native AG-UI round trip. Keep logs sanitized and verify whether the gateway/provider genuinely supports the selected model. Legacy Gemini-only rules and Next.js retry shims are not automatically authoritative.

## Focused diagnostics

From repository root, inspect [signature handling](../../../../agent-mastra/src/mastra/gemini-signatures.ts), [index normalization](../../../../agent-mastra/src/mastra/tool-call-index.ts) and [receiver tests](../../../../agent-mastra/src/mastra/index.test.ts). Run the existing test suite via [testing gates](testing-gates.md). Capture a sanitized synthetic sequence of assistant tool calls, matching tool results and next request; compare indexes, IDs and provider signature fields. Distinguish malformed request ordering from provider rejection and transport failure. Do not retry a committed write to repair a model continuation.
