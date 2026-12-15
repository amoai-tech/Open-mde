# Agents

Before API/database changes (including app requests or `release-policy.json`), read [API and migration rules](docs/api-and-migrations.md); preserve the 12-month compatibility window and safe migrations.
Before planning an app screen/feature, read [app guidelines](docs/app-guidelines.md); before changing tokens, primitives, theme, fonts, icons, pictures or building from design, read [design system](docs/design-system.md). These requirements are mandatory.
Use the matching [skill](.claude/skills/INDEX.md) from `.claude/skills/` (Codex mirror: `.agents/skills/`); edit canonical files only. Load relevant specialists on demand. Simple explanations need no skill.
See [CONTRIBUTING](CONTRIBUTING.md) for checks and [skill maintenance](docs/skills-maintenance.md) for independent verification.

**Server first.** Upstream lands (a) the API description and generated clients, (b) the server change,
and (c) the app code, in that order. Test (a) and (b) together before (a) merges, then land (b)
immediately after it; app code follows only once the server serves it. **MDE fork exception:** MDE
does not author the private upstream server or follow its three-PR sequence. Consume the authenticated
pinned OpenBot release and validate its API contract, branded image and actual runtime before calling
a new server capability. Do not fabricate the upstream server compatibility check. See
[CONTRIBUTING.md, "Changes the server must serve"](CONTRIBUTING.md#changes-the-server-must-serve).


## How we work

These hold for every change, whoever or whatever writes it, subject to the explicit MDE proof, decision and cleanup exceptions below. "The person you're working for" is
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

**A feature isn't done until a Bot can explain it and use it**

- Every Bot answers "how do I..." about OpenBot from two places: the screen guide served by the
  server (`how_do_i`: each screen, and its jobs click by click), and the docs under `docs/`
  (`search_openbot_docs`). A Bot never guesses past them.
- So a change that adds or changes something a person sees or does (a screen, a section, a button, a
  flow) also adds or updates its passage in `docs/` in the same pull request, and its entry in the
  screen guide served by the server. Name both in the pull request.
- A person can also ask their Bot to do it. Each new job in the screen guide gets an OpenBot tool,
  built in the server's pull request, or is marked by hand for one of the guide's fixed reasons (a
  secret, a sign-in only the person can do, deleting for everyone, and the like). Never "not yet".
- The tool is built the way [OpenBot settings MCP
  v2](https://app.notion.com/p/42d3aa38185281c69babf73ec312c0fa) builds them, so every Bot gets it,
  built-in or connected over AG-UI: it acts as the person, with their own role; a change asks on the
  approval card, showing before and after, where the approval rules say so; admin changes, changes
  that widen access and deletes ask every time and never run in a routine; it has its own card in
  chat, built here under `app/src/components/settings-tools/`.
- Every route under `app/src/routes` is in `app/src/routes/-screen-guide.json`: a screen with its
  guide topic, a page of one, an old address, or not a screen, with why. This repository's CI fails a
  route that isn't (`app/tests/screen-guide-routes.test.ts`). A new screen's guide entry lands in the
  server's change that moves the pin to yours, in the same sitting, and the server's guide test
  holds every listed screen to an entry. Another test fails on a new job marked "not yet", so that list
  only shrinks.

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

MDE is prelaunch. Before editing identity, data, agents, UI, shared code or deployment, read the matching section of [full agent rules](docs/mde/agent-rules.md) and the exact Linear task. For tenant setup, see [quick start](README.md#mde-local-quick-start) and [tenant notes](examples/mde/README.md). Before Railway configuration or release work, read the [MDE Railway reference](docs/mde/railway.md) and [operator runbook](docs/mde/deployment.md).
- **Build now, certify later.** No commercial eligibility, listing-claim paperwork, broker certification, property/photo rights approvals, moderation, publication, freshness or booking gates during development. Preserve lawful media and truthful provenance. Public launch needs explicit owner authorization.
- **Security is mandatory.** Server-side authentication, authorization, verified roles, membership, actor/record ownership, RLS, privacy, two-user isolation, secrets, consent, atomicity, idempotency and audit remain intact. Shared bots/computers are not isolation boundaries. Never invent facts or expose private data to public research.
- **Reuse before building:** native OpenBot (configure `examples/mde/` first), then CopilotKit/AG-UI, Mastra and Supabase as relevant. Use the matching specialist skill. One identity, one Ask MDE with ten skills, one CopilotKit runtime; preserve canonical data and upstream compatibility.
- **Database:** use `supabase/schemas/` and reviewed migration/activation PRs for fresh MDE business schema changes; native schema changes follow the native migration guide. Stop and report blocked migrations, native migrations targeting business data or unreviewed hosted DDL; preserve existing MDE and Fintech volumes.
- **MDE proof exception:** for MDE-only work, comparative AI-assistant research covers new designs, architectural decisions and changed agent behavior; reuse cited evidence when its sources, pinned versions and assumptions still apply; browser/screenshot proof covers new or changed customer-facing screens. Routine scoped fixes use local source/types first, then focused regression, affected contracts, lint/types, required CI and real journey proof for changed runtime behavior. Docs and backend-only changes need no unrelated browser runs. For data/auth changes add DB/RLS and two-user allow/deny tests; for high-risk changes add independent verification. If proof is unavailable, report the gap and leave completion unverified. Shared/upstream work follows the upstream rules.
- **Feature first:** deliver small working slices through the same primary PR for a shared outcome; open a draft only if no suitable PR exists and PR delivery is authorized. Separate reviewed migrations and independent prerequisites. Use labeled typed fixtures for unfinished integrations; report real proof as pending.
- **Ownership:** Linear owns scope/status; multiple agents may work on one task and PR. Check existing PRs, worktrees, write-sets and dependencies at start/resume; recheck affected facts after a handoff, head change or scope/dependency change. Use distinct write-sets and separate worktrees under sibling `mde-open-wt/`. Start local independent work without a remote branch; reuse existing branches or publish ordinary `san-NNNN/<workstream>` branches to share commits. Follow the [collaboration guide](docs/mde/development.md) for safe integration and handoffs. For unresolved overlapping files or resources, continue non-overlapping or read-only work.
- **No task lock, reservation, claim token, lease, queue check, remote ref creation or coordinator approval is required** to start authorized work. Tasks.md is retired; historical claims and Linear assignment/status do not grant exclusive task ownership. Respect explicit owner holds and actual overlapping writes; continue independent work immediately. Proceed independently within requested scope; select other tasks only when the person directing the session explicitly authorizes ongoing selection. Before edits, record concise scope in the existing PR (or Linear before a PR exists) and check competing notes/branches; if offline, record locally and reconcile before publishing. No acknowledgement required. Publish commits to the workstream branch; use the guide’s canonical primary PR rule only at publication. One integration publisher at a time incorporates tested contributions into the same PR without rewriting history. If unavailable, use a recorded safe handoff; contributors need not wait to work or publish their own branches. Avoid competing PRs.
- **MDE decision/cleanup exception:** for MDE-only work, resolve routine technical choices without owner approval; escalate unclear material scope, unresolved security or ownership conflicts, and destructive actions. Continue safe independent work. After authorized merge and cleanup, remove only your clean, unused worktree with commits preserved; if any check fails, retain it.
- No agent-initiated merge, deploy, main push, force-push, destructive hosted change or unauthorized cleanup. Keep CI and acceptance proof intact; use the existing [delivery risk levels](.claude/skills/tasks/references/delivery.md). Change formal dependencies only with recorded project-owner direction (or their designated coordinator); coordinate affected package owners before cross-package changes. Without direction, propose the change and continue independent work. Report blockers and the smallest next step.

For explicit Ponytail/Graphify requests, use the [developer tooling guide](docs/mde-developer-tools.md).
