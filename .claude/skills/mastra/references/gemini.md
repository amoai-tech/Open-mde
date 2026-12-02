# Gemini-compatible wire protocol

The native harness has gemini-signatures.ts, tool-call-index.ts and focused index.test.ts cases for compatible OpenAI wire endpoints. Inspect those before changing SDK, provider, tool-call serialization or replay. Do not assume a direct Google SDK is loaded. Preserve returned thought signatures, matching toolCallId/result, ordering and valid indexes; don't strip or fabricate provider fields from generic examples.

Test actual captured synthetic protocol fixtures, multiple tool calls, missing index, continuation after tool result, provider failure and native AG-UI round trip. Keep logs sanitized and verify whether the gateway/provider genuinely supports the selected model. Legacy Gemini-only rules and Next.js retry shims are not automatically authoritative.
