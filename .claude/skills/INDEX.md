# MDE developer skills

Canonical: `.claude/skills/`. Codex mirror: `.agents/skills/`. These are coding-agent skills, not the ten customer skills in [examples/mde/skills.yaml](../../examples/mde/skills.yaml).

Choose one primary owner by the requested outcome; read its SKILL.md and only necessary references. For simple explanation, no skill needed. Specialists supplement an execution owner when their contracts are involved. High-risk completion requires independent verification.

| Skill | When to select |
| --- | --- |
| [openbot-copy](openbot-copy/SKILL.md) | User-visible words and errors |
| [openbot-data-access](openbot-data-access/SKILL.md) | Browser API/query/mutation contracts |
| [openbot-screen-layout](openbot-screen-layout/SKILL.md) | Native settings and admin layout |
| [openbot](openbot/SKILL.md) | Architecture, tenant configuration, upstream upgrades |
| [tasks](tasks/SKILL.md) | Substantial task lifecycle, worktrees, multi-step delivery |
| [next-task](next-task/SKILL.md) | Explicit shared Tasks.md queue selection or coordinator-approved single-task execution |
| [implement](implement/SKILL.md) | Focused known code change |
| [review](review/SKILL.md) | Review diff or fix reviewer findings |
| [praudit](praudit/SKILL.md) | Read-only exact-head merge readiness |
| [errors](errors/SKILL.md) | Unknown failure/root cause |
| [testing](testing/SKILL.md) | Design and execute regression/browser tests |
| [task-verifier](task-verifier/SKILL.md) | Independently prove Done, security, journey or release |
| [linear-task](linear-task/SKILL.md) | Create/audit/update issues; one numbered plan, Mermaid, step references and acceptance |
| [supabase](supabase/SKILL.md) | PostgreSQL/Supabase, native identity, migrations, RLS, RPC, vectors, Storage, performance and DB debugging |
| [mastra](mastra/SKILL.md) | Native harness, agents/tools/workflows, identity, provider/streaming, skills, observability and evaluation |
| [copilotkit](copilotkit/SKILL.md) | Native AG-UI and generative rendering |
| [railway](railway/SKILL.md) | Deploy, runtime, logs and recovery |
| [1password](1password/SKILL.md) | Authorized credentials and QA setup |
| [ponytail](ponytail/SKILL.md) | Explicit minimal-change requests; supplement implementation/review |
| [graphify](graphify/SKILL.md) | Explicit graph queries and structural code investigation |

See [maintenance and evaluation](../../docs/skills-maintenance.md). Keep the library lean; the initial 17 is a target, not a universal limit. Add business-specialist skills only when a real task demonstrates missing guidance. Preserve native upstream skills and their required docs.
