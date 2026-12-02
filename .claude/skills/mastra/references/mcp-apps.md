# Supported interactive tool surfaces

Prefer native OpenBot interactive components and artifacts; verify exact renderer and supported MCP Apps contract before using an external UI surface. Do not import legacy Next.js hooks, duplicate React catalog or a second CopilotKit runtime. Treat tool-generated content and remote UI as untrusted; restrict origins, grants and actions at the server.

Example: comparison table uses real rental IDs, correct prices and a native details action. Test unsupported renderer fallback, private artifact scope, 390px layout and direct unauthorized action. Delegate browser implementation to [CopilotKit](../../copilotkit/SKILL.md) and native UI owner.

Official: [MCP documentation](https://mastra.ai/docs/connections/mcp).
