# Developer and runtime skill boundaries

Three layers: developer skill (.claude/skills/mastra), native customer skills (examples/mde/skills.yaml), optional Mastra runtime filesystem/direct agent skills. Never mount developer instructions in Ask MDE. Native ten customer skills remain canonical.

Current docs describe skill, skill_read and skill_search, with optional catalog/search configuration. Confirm installed version before use. For a measured need, prototype one bounded read-only runtime skill with trusted packaging and per-user permission; test discovery, unauthorized files, prompt injection, missing tools and comparative accuracy/cost. Do not introduce a second registry, install Factory, or execute skill scripts by default.

## When discovery becomes useful

Current [agent skills](https://mastra.ai/docs/skills) describe inline/dynamic skills and agent-level precedence on name collisions with workspace skills. Current [filesystem skills](https://mastra.ai/docs/sandbox/skills) describe content search, stateless loading and optional catalog suppression with SkillsProcessor; SkillSearchProcessor is an alternative, not a companion. Check the actual installed APIs and runtime access before using either. With ten native customer skills, retain the native registry and normal discovery; a larger developer reference library is not a larger runtime skill catalog. Test name collisions and permission changes between turns; instructions alone cannot grant tool or filesystem access.

Official: [filesystem skills](https://mastra.ai/docs/sandbox/skills), [sandbox overview](https://mastra.ai/docs/sandbox/overview). See [workspace security](workspace-security.md).
