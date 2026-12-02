# Choose the smallest native primitive

Start with the actual MDE plan and native harness. Agent = interpret an open-ended question; tool = perform one validated operation; workflow = deterministic multi-step process; storage = persistence. Native OpenBot already owns workspace, user-facing skills, history, channels and routines. Do not scaffold a second application or replace that ownership with generic Mastra primitives.

Example: Ask MDE chooses rental search; a typed tool retrieves rows; the authorized database action creates a lead and showing atomically. A workflow may coordinate confirmation or retries, but the database owns the effect. Prefer an existing capability, then configuration, then a thin adapter. Read [integration](integration.md), [tools](tools.md) and [workflows](workflows.md).

Official: [core concepts](https://github.com/mastra-ai/skills/blob/c3d736d05ed950b679cbd34842a851d867534cf7/skills/mastra/references/core-concepts.md).
