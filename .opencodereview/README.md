# MDE specialist pull-request reviews

[SAN-1799](https://linear.app/amo100/issue/SAN-1799) — developer tooling only.
The existing GitHub Actions reviewer runs Alibaba OCR v1.14.7 with NVIDIA
Nemotron 3.5 Super VL. It uses the trusted base checkout's
`.opencodereview/rule.json`; PR-head changes are review data, not executable
review configuration. This does not run Claude Code skills as subagents.

## Specialist knowledge

The compact rules adapt the canonical developer skill library
([index](../.claude/skills/INDEX.md), [AGENTS](../AGENTS.md)) and preserve the
embedded language rules using `merge_system_rule: true`. Do not copy an
entire skill into each prompt. Keep domain guidance in sync when updating
its canonical skill, and test any new glob.

| Area | Skill / source |
| --- | --- |
| OpenBot/API/shared/identity | [openbot](../.claude/skills/openbot/SKILL.md), [API compatibility](../docs/api-and-migrations.md) |
| Supabase/PostgreSQL | [supabase](../.claude/skills/supabase/SKILL.md) |
| Mastra | [mastra](../.claude/skills/mastra/SKILL.md) |
| CopilotKit and React | [copilotkit](../.claude/skills/copilotkit/SKILL.md), [app guidelines](../docs/app-guidelines.md) |
| Bun/TypeScript and test contracts | [testing](../.claude/skills/testing/SKILL.md), [contributing](../CONTRIBUTING.md) |
| Docker/Railway | [railway](../.claude/skills/railway/SKILL.md) |
| Credentials | [1password](../.claude/skills/1password/SKILL.md) |
| GitHub CI and review quality | [review](../.claude/skills/review/SKILL.md) |
| Maps/Places, Stripe, transaction integrity | [AGENTS](../AGENTS.md); path-based guidance for relevant current or future code, not proof those integrations are deployed |

OCR selects the **first** matching rule. Specific SQL, identity, CI, payment,
map and CopilotKit routes take precedence over general TypeScript/React
rules. Domain-specific tests retain their specialist rules; other tests use
testing guidance. The shared workflow background covers authorization,
tenant isolation and failure/coverage honesty everywhere. A rule matching
a path does not guarantee that path is selected for review. Native includes
opt selected regression tests, SQL probes, Dockerfiles and ingress into
coverage. All .env* files, including example/sample/template files, are
explicitly excluded from file selection because templates can contain
accidental real credentials. This is path filtering, not a value-level
redaction guarantee; never commit secrets anywhere. Built-in secret
protections remain active; do not force secret or generated-output paths
into review. Inspect actual preview/summary exclusions (including size limits).

## Proactive plan review

Markdown is not selected by default. Explicitly include the top-level MDE
architecture/PRD/roadmap Markdown, `docs/mde/plan/**/*.md` and
`docs/mde/platform/**/*.md`, including nested implementation plans and the
platform architecture hub (PR #59 was skipped without explicit includes).
The PLAN specialist reviews feasibility, current code and dependency
evidence, cross-user security, transaction integrity, grounded AI workflows,
failure paths, sequencing and measurable acceptance tests before coding.
This is ordinary high-effort review of plans as untrusted changed content;
it is not proof of implementation or independent execution of the plan.
Keep unrelated Markdown, data/evidence directories and secret paths outside
the new include scope; never commit confidential data or credentials.

Budget safeguard: the legacy consolidated `docs/mde/plan/uiux/08-uiux-plan.md`
(133,477 bytes on Dec 5) is intentionally excluded from automatic OCR; use
targeted human review of changed sections or split it into focused plans
before restoring automatic coverage. The UI/UX index and future focused plans
remain included. No generic Markdown exclusion or global token-budget change.
Historical measurement (Dec 5, before PR #55, base `13e9f640`): the
four large plans totaled 294,142 source bytes (~681k illustrative tokens).
Repeat measurement after PR #55 (base `cf78f2d7`): 326,233 source bytes.
Pinned v1.14.7 credential-free preview of those full-file additions, the
platform hub and a code control selects five of six files with the current
rules; only the consolidated UI/UX audit is `user_exclude`.

The upstream estimator repeats diff tokens across eight input passes and
adds 21,300 overhead/output tokens per file. Using four diff bytes per token
as an illustrative approximation (not the model tokenizer), the four full
additions at this snapshot cost ~746k tokens versus the 500k soft budget;
the UI/UX audit accounts for ~293k, leaving ~453k for the other three plans
alone. The roadmap (75,338 source bytes) is now the largest included plan
at ~173k illustrative tokens. This leaves little headroom for code and
agent tool-use; keep mixed code/large-plan changes small or split plans.
These figures describe the named snapshots, not a live budget guarantee.
Preview reports selection, not actual cost or complete review; inspect real
summaries for partial coverage and measure actual provider usage after merge.
The audit exclusion is deliberate, not a claim of review.

The pinned CLI also has a separate optional `--analysis` behavior/impact
pass. The GitHub composite action does not expose that flag; do not invent
an action input. Evaluate separately only with bounded cost, trusted
configuration and verified context exclusions. Keep the current advisory
review and checkpointing unchanged.

After merging these rules, a fresh eligible PR event is required for
existing PRs to use the updated trusted base. Re-running an older run does
not reliably apply the new base configuration.

## Deep engineering audit — use the existing skills

OCR is an advisory diff reviewer, not a live engineering agent. It can
inspect code context, identify risks and suggest repairs. It cannot certify
a real database, browser journey, external reference or deployed service
from a PR comment. It does not automatically execute SKILL.md files or MCP
tools. The PLAN specialist asks for evidence, the smallest correction,
named acceptance tests and any missing verification/owning skill.

Use the existing developer workflow for a substantial Linear task:

1. [linear-task](../.claude/skills/linear-task/SKILL.md) verifies the issue,
   dependencies, existing code and one numbered implementation plan.
2. [tasks](../.claude/skills/tasks/SKILL.md) owns delivery and selects only
   affected specialists. Use [errors](../.claude/skills/errors/SKILL.md)
   for unknown failures or [implement](../.claude/skills/implement/SKILL.md)
   for a focused known correction.
3. Verify installed APIs and pinned upstream versions. Inspect frontend,
   backend, agent tools/workflows and canonical data together where relevant.
   Read official documentation through available research tools; use
   authorized, read-only database/runtime evidence where needed. Never send
   private data or credentials to a review or public research provider.
4. Prefer reuse → configure → adapt → minimal build. Parallelize independent
   tasks only with separate write ownership and a verified join point.
   Run [testing](../.claude/skills/testing/SKILL.md) on Linux with existing
   fixtures: success, empty/error, denied, retry, persisted read-back and
   refresh/restart as applicable. Use browser/API/database proof for
   consequential workflows. Do not test irrelevant platforms or services.
5. OCR reviews the actual PR; [review](../.claude/skills/review/SKILL.md)
   validates its findings before applying fixes.
   [praudit](../.claude/skills/praudit/SKILL.md) checks exact-head merge
   readiness, and [task-verifier](../.claude/skills/task-verifier/SKILL.md)
   independently checks high-risk outcomes and deployed evidence where
   applicable.

Relevant official reference starting points (verify the pinned version
rather than assuming the latest API matches):

- [OpenBot architecture](https://github.com/CopilotKit/OpenBot/blob/main/docs/architecture.md):
  native workspace, governed tools, operational database and AG-UI.
- [OpenMuse](https://github.com/CopilotKit/openmuse) and
  [OpenDots](https://github.com/CopilotKit/OpenDots): reference patterns for
  personal-agent and proactive workflows only when the task requires them;
  do not install new runtimes or assume integration compatibility.
- [Mastra agents](https://mastra.ai/docs/agents/overview) and
  [observability](https://mastra.ai/docs/observability/overview):
  tool contracts, identity context, traces, evaluations and failures.
- [CopilotKit standard catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog)
  and [AG-UI](https://github.com/ag-ui-protocol/ag-ui):
  typed components, actual event order, state, actions and native renderer
  compatibility; inspect A2UI catalog/schema only when used.
- [Supabase RLS testing](https://supabase.com/docs/guides/database/postgres/testing-row-level-security)
  and [pgvector](https://supabase.com/docs/guides/database/extensions/pgvector):
  policy denial, actor scope, exact search predicates, index/recall and
  structured fallback evidence.

For an engineering audit, report requirement → file/line or live evidence
→ root cause → real-world impact → proposed correction → test and outcome.
List verified defects, risks, blockers and unknowns separately; state the
simpler approach and concrete next step in the existing task. Use one
acceptance matrix. Report pass/fail/not run/blocked with counts. If a score
out of 100 is requested, state its explicit denominator and evidence
coverage, include untested criteria, and never equate a subjective score
or sampled review with correctness probability or launch certification.
Security, payment, identity and transaction failures cannot be offset by
a high aggregate score. Actual public launch certification requires owner
authorization; do not add commercial gates during development.

The pinned OCR CLI supports task-specific requirements through
[`--background-file`](https://github.com/alibaba/open-code-review/blob/c445fb4e377d7ece749468c0c80870deb60fe473/pages/src/content/docs/en/reviewing-requirements.md).
For a separately authorized local review, use a concise sanitized export of
the exact Linear acceptance criteria (not merely a remote link).
Optional Behavior/Impact analysis needs its own explicit token budget and
execution-status check; do not enable unlimited analysis on every PR.
Neither feature replaces actual engineering execution.

## Deep advisory settings

Initial pilot: high effort, NVIDIA thinking enabled, 500,000 total soft
token budget, 20-minute task limit, 90-minute job limit, one concurrent
review task. The budget can be exceeded by a final round; it is not a
provider billing hard cap. These are proposed pilot limits, not measured
optimal settings. Keep checkpointing, incremental comments, sticky summary,
same-repo human non-draft eligibility, freshness failure handling, no
artifact upload, existing security policy and existing required CI checks.
Do not interpret a green job as full coverage: read selected/reviewed,
excluded, failed and skipped counts. Older summaries may remain if a run
cannot post. A full on-demand review and risk-based profiles are separate
improvements after measuring results; they are not added in this change.

The official NVIDIA API documents thinking mode, but acceptance of the
setting and review quality must be verified on a hosted canary with the
new pin. Roll back the exact workflow/rules change if model/tool parsing,
quota, coverage or runtime regresses.

## Proof without API credentials

**Local static tests are not routing proof.** Run the following after
installing repository dependencies to check configuration structure,
idempotency guidance and effective workflow settings. Without OCR_BIN,
native routing and preview tests are skipped; do not treat that result
as production-matcher coverage:

```sh
bun test scripts/ocr-rules.test.ts
```

To run the native routing and file-selection tests, install the pinned OCR
CLI into a temporary prefix (no global installation) and set OCR_BIN to its
executable:

```sh
prefix=$(mktemp -d)
cp .opencodereview/cli/package.json .opencodereview/cli/package-lock.json "$prefix/"
npm ci --prefix "$prefix" --no-audit --no-fund
OCR_BIN="$prefix/node_modules/.bin/ocr" bun test scripts/ocr-rules.test.ts
```

The native tests run `ocr rules check` and `ocr review --preview` on
synthetic Git commits in temporary directories, with an isolated HOME and
no credentials. The ordinary tests check configuration structure, not routing. Native
tests are explicitly skipped in ordinary local runs without OCR_BIN.
The native checks assert exact matched payment filename/directory patterns
and case-insensitive environment exclusions on synthetic paths. The
normal CI workflow installs the lockfile-pinned CLI and runs both native tests in
a credential-free snapshot; its result is included in existing verify.
Preview proves file selection,
not AI accuracy or complete analysis. Post-merge use a disposable
never-merge canary with known defects and a clean control; compare actual
findings, coverage, latency and token usage against the PR #50 baseline.

## References

- [Pinned OCR action](https://github.com/alibaba/open-code-review/blob/c445fb4e377d7ece749468c0c80870deb60fe473/action.yml)
- [Native review rules](https://open-codereview.ai/docs/review-rules)
- [OCR v1.14.7](https://github.com/alibaba/open-code-review/releases/tag/v1.14.7)
- [NVIDIA API thinking mode](https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b/apireference)
- [Working initial reviewer and evidence](https://github.com/amoai-tech/Open-mde/pull/41)
