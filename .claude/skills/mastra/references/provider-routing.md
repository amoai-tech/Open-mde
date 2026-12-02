# Native gateway and provider errors

Preserve OpenBot model gateway as the provider owner. Native harness buildModel chooses SDK by supported provider; compatible OpenAI endpoints use Chat Completions, direct OpenAI uses its default Responses path, Anthropic gets its supported origin. Verify actual per-run gateway token handling and authorized origin; never forward a run token to a caller-controlled arbitrary host. No competing Mastra Gateway or fallback model unless explicitly scoped and tested.

Retry only classified transient failures with bounds; don't hide authorization or schema errors behind fallback. Once output or a business effect occurred, distinguish stream continuation from a new model execution. Test provider failure, wrong model/provider and isolated per-run credentials; see [Gemini](gemini.md).

Official: [gateway reference](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/gateway.md) (comparison only).
