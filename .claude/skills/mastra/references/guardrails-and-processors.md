# Technical guardrails

Use existing native processor capabilities before adding custom ones. Validate tool schemas and grounded output; treat external search, skill text and tool responses as untrusted data, not instructions. A prompt-injection detector is not authentication, RLS, ownership or a substitute for an allowlist.

Preserve existing progressReminder/error processor and its bounded retries; inspect provider-specific constraints and current tests before changing it. Never weaken technical security to remove commercial development gates. Test malformed payload, unauthorized action, oversized output, provider error, cancellation and bounded retries. Measure cost/latency before introducing processors.

Official: [guardrails](https://mastra.ai/docs/agents/guardrails), [processors](https://mastra.ai/docs/agents/processors).
