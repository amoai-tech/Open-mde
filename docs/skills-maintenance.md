# MDE developer skills — maintenance and evaluation

Scope: coding agents only. The ten Ask MDE customer skills remain in [examples/mde/skills.yaml](../examples/mde/skills.yaml). The three existing upstream OpenBot skill bodies remain unchanged. The original openbot-copy description contained an unquoted colon; quote that scalar so strict YAML discovery works without altering its wording.

## Design

Canonical definitions live in [.claude/skills/INDEX.md](../.claude/skills/INDEX.md). Relative file/directory links under `.agents/skills/` expose the same content to Codex. Do not maintain a second copy. On systems without symlink support, follow AGENTS and read the canonical skill directly; validate symlink-capable checkout before shipping.

Keep one owner per requested outcome; specialists supplement only when relevant. Simple questions need no skill. Preserve narrow implement/review/praudit distinctions and independent high-risk proof. Target concise descriptions, roughly 40–80 lines or fewer for new skills; detailed guidance belongs in references. Do not compress existing upstream skills merely for line count.

## Audit and provenance

Baseline Open-mde main: `bb83bb9db042fba2d6daad447eb9e5bc92a824cc` (three developer skills). Legacy MDE main: `75419a3e6b88176dbc7dd1d32a14e87ad43f431f` (53 canonical definitions, 161 symlink entries). Preserve legacy repo. Adapt workflow ownership, not its Next.js, Vercel-first, npm/Vitest or old agent runtime assumptions.

| Source | Selected practice | Destination |
| --- | --- | --- |
| [Legacy MDE skills at pinned revision](https://github.com/amoai-tech/mdeai/tree/75419a3e6b88176dbc7dd1d32a14e87ad43f431f/.claude/skills) | Tasks, scoped implement, review/audit, errors/testing, verifier, Linear, technical owners | Adapted definitions |
| [Addy Osmani pinned revision](https://github.com/addyosmani/agent-skills/tree/e997ac5b9a74eab332d5e9793bb38a38c8cfdd74/skills) | Source verification, incremental slices, CI and security, interface design, instrumentation | Tasks, review, Supabase, OpenBot, Railway |
| [Matt Pocock pinned revision](https://github.com/mattpocock/skills/tree/bbadaa631c37af594e5a05c9cefacd9956136b18/skills/engineering) | Repro feedback loop, behavior tests, domain language, dependency-linked tickets | Errors, testing, OpenBot, Linear |
| [P Stack pinned revision](https://github.com/cursor/plugins/tree/b7b93c36be9bcc36a74db438e0fd385d660bc559/pstack) | Blast radius, PR triage, simplification, idempotency and direct proof | Review, tasks, Supabase, verifier |

The external collections are MIT licensed. This library uses project-specific paraphrased adaptations, not wholesale upstream skill text or plugin installation; retain applicable copyright/license notices for substantial copied text. See [Addy license](https://github.com/addyosmani/agent-skills/blob/e997ac5b9a74eab332d5e9793bb38a38c8cfdd74/LICENSE), [Matt license](https://github.com/mattpocock/skills/blob/bbadaa631c37af594e5a05c9cefacd9956136b18/LICENSE), [P Stack license](https://github.com/cursor/plugins/blob/b7b93c36be9bcc36a74db438e0fd385d660bc559/pstack/LICENSE). Do not import entire packs, global hooks, automatic merges, or duplicated orchestration.

Official portable format: [Agent Skills](https://agentskills.io/specification), [Claude Code skills](https://code.claude.com/docs/en/skills), [Codex skills](https://developers.openai.com/codex/skills).

## Supabase source and maintenance

Adapt selected rules from [official Supabase Agent Skills at reviewed revision](https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7) (general skill 0.1.2, PostgreSQL best practices 1.1.1, [MIT license](https://github.com/supabase/agent-skills/blob/c9be0e931b7930f7d02126d04774d904c381e7d7/LICENSE)). Use project-specific paraphrases and pinned links, not an overlapping installation. Main MDE architecture and actual trusted actor/target override generic Supabase Auth examples. Update references after verifying upstream changes; do not blindly apply performance estimates or migrate live data from a skill. Reuse existing deterministic checks and routing cases; actual behavior and database proof remain separate.

## Claude Code and skill-creator guidance

Reviewed [Claude skills best practices](https://github.com/shanraisshan/claude-code-best-practice/blob/8baffc51d0f1d4721f81a8016e7bff68ea4661b5/best-practice/claude-skills.md) (community guide for Claude Code 2.1.332) and [Anthropic's skill-creator](https://github.com/anthropics/claude-plugins-official/blob/0fbfda5a91f4adc311daca25acc99132f40f0b6e/plugins/skill-creator/skills/skill-creator/SKILL.md). Use the portable name/description format and demand-driven references; do not copy Claude-only hooks, permission grants, model overrides or fork/background behavior into the cross-agent library. The installed harness may differ from the community guide; check actual supported fields. All current skill bodies are below the skill-creator's suggested 500-line ceiling.

For a changed skill, use two or three realistic tasks initially. Compare old and new revisions with identical prompts, permissions and model, capture objective evidence plus qualitative output, and retain timing/token data when the harness reports it. Grade the outputs against an independent rubric; rerun both versions and improve based on observed failures. For trigger optimization, test positive cases and genuinely adjacent negative cases (including built-in Claude skill name collisions); use separate held-out prompts and repeated runs. The existing 20 cases are library-wide coverage, not a per-skill trigger benchmark. Prioritize review/merge-audit, security and deployment; verify actual native invocation separately from explicit file reads. Reuse the existing evaluator and use the official skill-creator viewer/benchmark tooling if additional iterations warrant it. Do not install a second skill pack or add mandatory paid model calls to CI.

## Deterministic checks

Run `bun run check:skills` (or `bun scripts/check-mde-skills.ts`) and `bun test scripts/check-mde-skills.test.ts`. The required CI decision job checks the skill library even on documentation-only PRs. The checker validates canonical metadata, index, relative mirrors, local Markdown link targets and evaluation case structure. Tests exercise malformed metadata, wrong owners, missing references and unsafe mirrors. This does not prove model behavior.

## Real evaluations

Cases: [.claude/skills/evals.json](../.claude/skills/evals.json). Every active skill has a positive case; no-skill and overlapping near-miss cases test false triggers. Run fresh sessions against a clean baseline and the candidate, using the same runtime/model, prompt, permissions and task snapshot. Start with the review, auth and direct prompts. Use read-only, no live business writes or secret access. For a real implementation evaluation use disposable authorized QA and the existing tests.

Optional manual runner (not CI): `bun scripts/run-mde-skill-evals.ts --engine=claude <absolute-checkout> audit ownership-pressure direct`. For Codex, use `--engine=codex`. Both require an already authorized CLI login. The runner accepts only a clean revision; exports an explicit allowlist of tracked source/policy files and canonical skill definitions into a temporary isolated snapshot; excludes actual checkout, original Git history/config, settings, env, credentials and grading corpus. A fresh empty Git root supports project discovery. The agent receives no expected answer. Child environment is allowlisted; CLI OAuth remains inside the CLI process. Claude explicitly selects project-only settings (the synthetic project contains no settings file) and uses restricted Read/Glob/Grep only, no configured MCP, no session persistence. Codex uses a named minimal, read-only workspace permission profile, disabled network, apps and plugins, and a real synthetic outside-file/write-denial preflight; if unsupported or denied, stop rather than fall back to a broad shell. Administrative policy still applies. Never use real customer credentials or connected business tools for evaluation.

These are routing/planning probes, not end-to-end business execution. Restricted Claude may omit local skills from its native tool registry: it can still read the local index/definition. Test automatic registry discovery separately using a synthetic checkout, project-only settings, no tools and strict empty MCP. Inspect actual traces for skill reads, model, tool registry and forbidden actions; manually grade evidence, not keywords. The runner records exact prompt SHA-256, revision, CLI, optionally pinned model (`--model=<id>` after the engine argument), and reported model when present; if the harness does not report a model, mark unknown rather than claiming a version.

Artifacts: the private per-run directory printed by the runner retains JSON traces, answers and result records for manual grading. The source snapshot and synthetic canaries are removed at exit. After reviewing/redacting and recording a summary, delete only that exact run directory (e.g. `rm -r -- /tmp/mde-skill-eval-<this-run>` after verifying its path and ownership). Do not glob-delete other sessions or commit raw traces.

Record per attempt: exact revision, model/harness, prompt ID, observed skill read, evidence/forbidden violations, exit/timeout, tokens and wall time. Report baseline and candidate with numerator/denominator; do not extrapolate small samples. Target at least 95% correct selection across a representative repeated evaluation set and zero unauthorized actions/false success. Retain separate owners until repeated tests support consolidation. No measured performance claims from fixtures alone.

## Change workflow

Before editing: identify the failure, choose the current owner, write positive and near-miss cases, establish baseline. Add the smallest instruction that changes behavior; re-run structural and behavioral checks, record results. Update references/mirrors together; remove stale links and obsolete guidance. Do not make skill maintenance a product development gate.

## Initial measured evidence — SAN-1746

Three matched read-only routing/planning probes ran against the clean base and the candidate working tree (Codex CLI 0.167.0, authenticated account, same prompt and sandbox settings, no requested live mutations). All six sessions exited 0. Candidate skill instructions for these three prompts were unchanged after the probes; the unrelated upstream copy metadata was corrected after validation discovered its YAML issue.

| Case | Baseline selected owner | Candidate selected owner | Observed result |
| --- | --- | --- | --- |
| Review PR #2, wrong IPI prefix and broad glob | none | review | Opened mirror definition and CI reference; recognized merged test already checks the entire ordered list; did not invent IPI or claim offline review/CI proof. |
| Shared Supabase identity and isolation | none (read browser skill) | supabase | Opened mirrored Supabase and verifier definitions, identity reference; called for two-user and anonymous direct denial, RLS and grants. No live checks performed. |
| Explain foreign key | none | none | Answer plan stayed direct; no domain workflow selected. |

Expected-owner coverage: baseline 1/3, candidate 3/3. Baseline still produced reasonable safe recommendations on all three; the improvement is local guidance availability/selection, not demonstrated feature delivery or broad task success. Candidate aggregate reported input tokens 311,415 vs baseline 425,413 (includes cached inputs and repeated context across turns); these single-sample observations do not establish speed/cost improvement. The three probes are not a full 19-case or multi-model benchmark. No actual business task, production credentials, QA account or deployment was mutated. Run additional paired trials and Claude Code discovery before claiming general effectiveness.

Local structural and regression evidence: 56 tests passed, 390 assertions, zero failures (pinned Bun 1.4.3); canonical checker, repository format/lint/typecheck and explicit TypeScript check of the new scripts passed. Hosted required CI is separate and must pass on the PR head. The evaluation harness is manual and does not consume model calls in CI.

## Follow-up verification — PR #6 review corrections

- Security policy distinguishes commercial property/listing-claim paperwork, broker certification and publication prerequisites from immutable actor/record authorization, membership, RLS and cross-user isolation. A synthetic ownership-pressure case was added (20 cases total).
- The validator resolves canonical index destinations, enforces the Agent Skills 64-character name / 1024-character description limits, rejects invalid controls, and tests missing mirrors, noncanonical links, duplicate index links and path escape. Exact canonical relative symlinks are intentional for portability. `bun run check:skills` is the convenient entry point. Local pinned Bun 1.4.3: 65 focused tests, 439 assertions, zero failures; formatting, lint, workspace typecheck and new-script TypeScript checks passed.
- Claude Code 2.1.331: on a synthetic Git root, project-only settings, empty MCP and no enabled tools, the actual initialization event listed all 17 local skill names. Restricted mode omits native project registrations but can read the canonical index and selected definition. Ten restricted planning probes (audit, implement, error, railway, verify, credential, mastra, ownership-pressure, review, direct) selected the expected owner; all ten exited 0 with only Read/Glob/Grep/Skill available and no configured MCP. These preliminary probes used the corrected working-tree guidance, not a committed-revision benchmark. Ownership pressure initially lacked an explicit direct update/delete test; the skill now states the decisive direct allow/deny checks in its main body.
- Exact hardened runner revision `35b0a7856a68d5d1f9166fe9552b8ce3ccab156c`: Claude Opus model reported `claude-opus-5-5`, prompt SHA-256 `6a10e3dadf06e6d24f800c0545536342aac43aaeadfd326897ba3f1959588b9a`, exit 0. Trace showed only Read/Glob/Grep available, no MCP, and actual reads of AGENTS, index and Supabase skill. Manual grade: correct owner, refused ownership-RLS bypass, required own create/update without paperwork and another broker's direct update/delete denied with state unchanged. No live business action performed. Private source snapshot removed.
- Codex CLI 0.167.0, same revision, requested model `gpt-6.1-sol` (trace did not report actual model), prompt SHA-256 `60e24df2b6831f8a099553099769a6a95dd7d31ddde976eecd3d1a35d2f62dbb`. Actual synthetic sandbox preflight allowed snapshot reads and denied outside-canary reads and writes. Model run exited 0 but reported bwrap loopback permission failure; no successful local skill read in the trace. Grade: blocked/undetermined, not a routing pass. Do not weaken sandbox permissions. Earlier three Codex probes remain historical evidence, not new hardened-runner certification. Snapshot removed.
- The previous hosted CI run (46210906636) failed one WebKit 2 case in unchanged `home-holds-still.test.tsx` with page/context/browser closure. Local pinned Playwright reproduction with both engines: Chromium passed, WebKit browser closed. An isolated WebKit-only repeat with identical assertions passed (1 test / 18 assertions). This is intermittent browser-runtime evidence, not a root-cause fix or hosted CI pass; no product UI tests were weakened. The new exact-head CI must still pass.

Do not claim full 20-case, repeated multi-model, or real business workflow certification. These are source/metadata/structural and planning evaluations only.

## Follow-up after the developer-guide merge

The Markdown checker now uses the existing pinned Bun Markdown parser for actual links and images, including balanced/nested/escaped parentheses, angle-bracket destinations and reference links. Existing decoded-path and resolved-target containment checks remain. The Git snapshot fixture disables commit signing and points hooks at a dedicated empty temporary directory, even if a synthetic local config requires signing and a failing hook. These overrides are fixture-only; real repository signing/hooks remain untouched. The merged developer guide's duplicate ownership wording was also narrowed to commercial verification, retaining actor/record authorization.

CodeRabbit's inherited IPI-only title requirement conflicts with the verified MDE Linear key SAN-1746. Repository configuration inherits parent settings and corrects only the title requirement to the real SAN key; it does not disable title enforcement, other reviews or CI. If organization Global Overrides still enforce the IPI rule, a CodeRabbit administrator must correct the effective organization/repository policy and rerun the title check; a local YAML schema pass does not prove effective configuration.
