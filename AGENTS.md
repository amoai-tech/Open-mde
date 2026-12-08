# Agents

Before API/database changes (including app requests or `release-policy.json`), read [API and migration rules](docs/api-and-migrations.md); preserve the 12-month compatibility window and safe migrations.
Before planning an app screen/feature, read [app guidelines](docs/app-guidelines.md); before changing tokens, primitives, theme, fonts, icons, pictures or building from design, read [design system](docs/design-system.md). These requirements are mandatory.
Use the matching [skill](.claude/skills/INDEX.md) from `.claude/skills/` (Codex mirror: `.agents/skills/`); edit canonical files only. Load relevant specialists on demand. Simple explanations need no skill.
See [CONTRIBUTING](CONTRIBUTING.md) for checks and [skill maintenance](docs/skills-maintenance.md) for independent verification.

## How we work

These hold for every change, whoever or whatever writes it. "The person you're working for" is
whoever gave you the task.

**Tests prove it works, then keep it working**

- Everything you build or fix gets a test of the functionality itself, through the real path a
  person or the system takes: one or two, whatever the functionality needs, not one per function.
- Functional and regression tests only. No unit tests for their own sake, and no mock-heavy tests
  that pass while the real thing fails. A fake must behave exactly like the real platform. A fast
  test of a pure rule against real-world inputs counts, because it pins behaviour that must not
  regress.
- Every bug fix gets a regression test that fails before the fix and passes after it, and runs in
  CI.
- Your change updates every test it affects, in the same pull request. Never merge a change that
  leaves another test red.
- Assert on what carries the state, not on words beside it: a control's role and name, its aria
  state, the URL. Check wording only where the wording is what's under test, such as an error
  message. A copy change must not break CI.

**Look at it, in the real product**

- Run the change end to end: the real product, a real browser (Chrome and Safari), real services.
- Look at every screen the change touches in a screenshot, and compare it with how it looked before.
  Broken layout, spacing, alignment, overflow or copy is a bug, even when everything works. Fix it
  and look again.

**Fix bugs the proven way, never by guessing**

- Find the cause before you design the fix, and fix the general problem the report points to, not
  only the one symptom.
- Before designing a fix or choosing an approach, search the web for how the other major AI
  assistants and coding agents handle the same thing today, from their published docs and widely
  used references. Never rely on what you remember.
- Default to the approach most of them share. Differ only for a reason you state, and bring that
  reason to the person you're working for first. Cite what you found, with sources, in the pull
  request.

**Use open source, don't build it**

- Before building something, look for an open-source library that already does it. Build it
  yourself only when nothing suitable exists.
- The bar: a release in the last six months, real adoption, not a single-maintainer project for
  anything core, nothing pre-release.

**Every Bot gets what a built-in Bot gets**

- Anything a built-in Bot can do must also work for any Bot a person connects over plain AG-UI:
  instructions, OpenBot's tools, approvals, asking the person, generative UI, and anything added
  later. Never give a built-in engine a private channel that a connected Bot can't use.
- Prove it with a stock AG-UI agent, one that knows nothing about OpenBot, in the end-to-end test.

**Stay on the task**

- Do what was asked, then stop. Never remove or cut a feature on your own reading of a rule; if a
  rule seems to conflict with a feature, ask.
- If the goal is unclear, ask the person you're working for. Asking beats guessing.
- Build the core loop end to end first and put it in front of the person you're working for before
  building around it. Real use finds what tests miss.

**Work in parallel, clean up after**

- Split work into feature-sized slices and start every slice that can start at once. Sequence only
  what truly depends on something else, and say what and why. A shared file is a reason to split
  the file, not to queue.
- Each slice works in its own git worktree. A merge deletes its worktree: whoever merges removes it
  in the same step, with its dependencies, build output and any containers or volumes it started.
- Don't post time estimates. Describe the scope and name the real bottlenecks instead.

## MDE tenant rules

MDE is prelaunch. Read the relevant [full agent rules](docs/mde/agent-rules.md) and exact Linear task; use the [quick start](README.md#mde-local-quick-start) and [tenant notes](examples/mde/README.md) when needed.
- **Build now, certify later.** No commercial eligibility, listing-claim paperwork, broker certification, property/photo rights approvals, moderation, publication, freshness or booking gates during development. Preserve lawful media and truthful provenance. Public launch needs explicit owner authorization.
- **Security is mandatory.** Server-side authentication, authorization, verified roles, membership, actor/record ownership, RLS, privacy, two-user isolation, secrets, consent, atomicity, idempotency and audit remain intact. Shared bots/computers are not isolation boundaries. Never invent facts or expose private data to public research.
- **Reuse before building:** native OpenBot (configure `examples/mde/` first), then CopilotKit/AG-UI, Mastra and Supabase as relevant. Use the matching specialist skill. One identity, one Ask MDE with ten skills, one CopilotKit runtime; preserve canonical data and upstream compatibility.
- **Database:** fresh MDE business schema only via `supabase/schemas/` and separate reviewed migration/activation PRs; never run native migrations against business data or make unreviewed hosted DDL changes. Protect existing MDE and Fintech volumes.
- **Proportionate proof for MDE-only work:** the upstream browser/screenshot and comparative AI-assistant web-research rules apply where relevant to new designs, customer-facing screens or materially changed agent behavior. Routine scoped fixes, documentation and backend-only work need no unrelated research or browser runs. Verify affected contracts against pinned sources/docs, run focused regression and applicable lint/types, required CI and relevant real journeys. Data/auth changes require relevant DB/RLS and two-user allow/deny tests; high-risk changes need independent verification. Never call unfinished integration Done.
- **Feature first:** ship a small working slice, with tests and necessary docs in its owning PR. Separate genuine prerequisites or migrations when needed. Use typed test fixtures for unfinished dependencies; never present them as live facts or transaction proof.
- **Ownership:** Linear owns task scope/status; GitHub branches and PRs own implementation. Check existing owners, PRs, worktrees and actual dependencies before editing. Reuse an owned branch or agree handoff; otherwise reserve a new task by create-only GitHub ref `san-NNNN/work` and use a separate worktree under sibling `mde-open-wt/`. See [ownership guide](docs/mde/tasks-md.md). Never overwrite or duplicate active work.
- **No coordinator approval, claim, queue refresh or pre-edit Linear receipt is required** for authorized work. Respect explicit holds and active legacy claims on affected tasks until safe handoff; no new claims after transition. Proceed independently within requested scope; select other tasks only when authorized. Update Linear and open/update feature PRs directly with concise evidence.
- No agent-initiated merge, deploy, main push, force-push, destructive hosted change or unauthorized cleanup. Keep actual dependencies, CI, acceptance proof and owner decisions on new scope/priority intact. Report blockers and the smallest next step.

For explicit Ponytail/Graphify requests, use the [developer tooling guide](docs/mde-developer-tools.md).
