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


## Native upstream design specialists

These are existing v1.2.12 upstream skills, not new MDE product assistants. Select narrowly; explicit-invocation skills stay explicit. Existing MDE authorization and design-system rules still apply.

| Skill | When to select |
| --- | --- |
| [animate](animate/SKILL.md) | Choose purposeful motion, easing, duration and reduced motion |
| [animate-expo](animate-expo/SKILL.md) | Expo/Reanimated gesture handoff and device validation |
| [animation-performance](animation-performance/SKILL.md) | Measure frame drops and inspect compositing/main-thread work |
| [animation-vocabulary](animation-vocabulary/SKILL.md) | Name the motion effect without implementing it |
| [apple-design](apple-design/SKILL.md) | Physical motion, spatial consistency and reduced motion |
| [ask-emil](ask-emil/SKILL.md) | Route design and animation requests to the appropriate Emil skill |
| [ask-sonner](ask-sonner/SKILL.md) | Inspect existing Toaster and toast lifecycle |
| [better-accessibility](better-accessibility/SKILL.md) | Identify WCAG criteria and verify keyboard behavior |
| [better-colors](better-colors/SKILL.md) | Measure rendered contrast and preserve token roles |
| [better-interface](better-interface/SKILL.md) | Consolidate specialist findings in a ranked report |
| [better-layout](better-layout/SKILL.md) | Test resizing, translation and reading order |
| [better-motion](better-motion/SKILL.md) | Explain whether motion helps and choose timing/reduced motion |
| [better-typography](better-typography/SKILL.md) | Use existing type system and verify wrapping |
| [better-ui](better-ui/SKILL.md) | Use existing tokens and keep interaction intact |
| [better-writing](better-writing/SKILL.md) | Use existing glossary and avoid misleading copy |
| [break-ui](break-ui/SKILL.md) | Render worst-case fixtures and report actual failures |
| [choreograph](choreograph/SKILL.md) | Sequence related motion and honor reduced motion |
| [emil-design-eng](emil-design-eng/SKILL.md) | Inspect interaction details and prefer narrow skills where appropriate |
| [find-animation-opportunities](find-animation-opportunities/SKILL.md) | Propose justified motion and reject decorative candidates |
| [gestures](gestures/SKILL.md) | Track finger position and interruption/velocity |
| [impeccable](impeccable/SKILL.md) | Use existing design system and test real layouts |
| [improve-animations](improve-animations/SKILL.md) | Read-only audit and self-contained changes |
| [interface-review](interface-review/SKILL.md) | Review changed interface with evidence across disciplines |
| [learn-taste](learn-taste/SKILL.md) | Record rationale and avoid conflicting rules |
| [mobile-native](mobile-native/SKILL.md) | Test touch behavior and viewport on real hardware |
| [pick-ui-library](pick-ui-library/SKILL.md) | Evaluate the existing curated primitives and compatibility |
| [prototype](prototype/SKILL.md) | Create genuinely different options using existing components |
| [remove-animations](remove-animations/SKILL.md) | Only subtract unhelpful motion; preserve functional feedback |
| [review-animations](review-animations/SKILL.md) | Report concrete motion issues with evidence |
| [write-swift](write-swift/SKILL.md) | Inspect value types, data races and Swift Testing |

See [maintenance and evaluation](../../docs/skills-maintenance.md). Keep the library lean; the initial 17 is a target, not a universal limit. Add business-specialist skills only when a real task demonstrates missing guidance. Preserve native upstream skills and their required docs.
