# Native history and preferences

OpenBot Intelligence owns native conversation history and customer memory. Do not attach separate Mastra conversation memory by default. Only add private workflow checkpoints or a narrowly justified memory capability after verifying ownership and version compatibility under SAN-1740.

Use trusted user/thread scope, stable IDs and explicit preference corrections. Example: clearing a saved rental furnishing preference must stay cleared after refresh and concurrent continuation, rather than reappearing from an old transcript. Two users of shared Ask MDE cannot read one another's history, preferences or saved places. Test restart, replay, clear and cross-user denial; no blanket import of legacy chats.

Official: [memory](https://mastra.ai/docs/memory/overview).
