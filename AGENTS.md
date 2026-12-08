# Agents

**Before you change the API or the database, read
[docs/api-and-migrations.md](docs/api-and-migrations.md). Not optional.** That means anything under
`api/`, an app's requests (web app, OpenBot Desktop, OpenBot Mobile, the Recorder), a database change,
or `release-policy.json`. OpenBot is live: anything a released app uses keeps working for 12 months,
and a migration never breaks a running server.

Before you plan a screen or a feature for OpenBot Mobile, the web app or OpenBot Desktop, read
[docs/app-guidelines.md](docs/app-guidelines.md): the one color scheme every app keeps to, what
OpenBot Mobile is for, and the stack it is built with.

**Before you change a token or a primitive, or build a screen from a design, read
[docs/design-system.md](docs/design-system.md). Not optional.** That means anything under `tokens/`
or `app/src/components/ui`, `app/src/theme.css`, a new font, icon set or picture, and any work
that starts from Figma. The design system stays compatible with shadcn, in light and in dark.

Skills for coding agents live in `.claude/skills/<name>/SKILL.md`. Claude Code finds them on its
own. Other agents: when a task matches a skill, read its `SKILL.md` before starting.

MDE developer skill routing: [skill index](.claude/skills/INDEX.md). Codex uses the relative
`.agents/skills/` mirror; edit canonical files only. Choose one primary owner by the requested
outcome; load relevant domain guidance on demand. Simple explanations need no skill.
High-risk work (authorization, isolation, money, migrations, destructive actions) needs independent
verification. See [maintenance and checks](docs/skills-maintenance.md).

MDE is in prelaunch development: build real workflows now without property-title/listing-claim
paperwork, broker certification, or deferred business eligibility, moderation, photo-rights,
publication and booking approval prerequisites. Preserve lawful media and truthful provenance.
Actor and record ownership authorization, business membership, authentication, RLS, privacy,
cross-user isolation, atomicity, idempotency and audit are security/integrity requirements, never
deferred business gates. Never remove or weaken them. A broker may create a development listing
without ownership paperwork, but may not edit another broker's private listing. Public-launch
certification requires explicit owner authorization; a live URL is not authorization.

How to contribute, and the checks to run: [CONTRIBUTING.md](CONTRIBUTING.md).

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

Supplement the upstream rules above. MDE is in **prelaunch development**. Read the exact Linear task, [the MDE quick start](README.md#mde-local-quick-start), [tenant notes](examples/mde/README.md) and **the matching bullet in [full agent rules](docs/mde/agent-rules.md) before changing identity, authorization/admin, secrets or sessions, schema, Ask MDE, search/UI, shared or upstream code, transactions/consent, execution or deployment.**

Always, without exception:
- **Security is never deferred.** Authenticate and authorize server-side; scope chats, files, credentials, memory, tools and computer sessions to the verified user/business. Keep RLS, membership, actor/record ownership checks, cross-user isolation, idempotency, audit and atomic writes. Shared bots/computers are not isolation boundaries. Validate roles against canonical data, never client claims. Protect secrets and credentials. Never expose local single-user QA or shared computer sessions to customers. Super Admin actions only for verified Super Admins. User consent to a specific action is distinct from a business approval gate.
- **No commercial gates now.** No eligibility, title, certification, rights, moderation, publication or booking-approval flags that block development. Public launch only on explicit owner authorization; a URL or NODE_ENV is not authorization.
- **Reuse first.** Use native OpenBot features; configure `examples/mde/` before changing shared code. Preserve upstream compatibility; the released backend image is not editable server source.
- **One of each.** One identity (native OpenBot auth, issuer + subject → one profile UUID), one Ask MDE bot with its ten skills, one CopilotKit runtime. No second login, email-only linking, generic privileged proxy or duplicate MCP server. Never run OpenBot migrations against a business database.
- **Fresh MDE business Supabase schema only** changes via `supabase/schemas/`, reviewed in its own PR; no hosted DDL, Studio edits or unreviewed hosted push. Native OpenBot migrations are unchanged and use the native workflow.
- **Truth only.** Use sourced prices, pins, availability, verification, ownership, bookings and payment outcomes. If evidence is missing, report unknown or unconfirmed, omit unsupported details and identify the next verification step; do not invent them. No private data to public research providers.
- **Prove before claiming.** Focused tests, lint/types, DB/RLS tests and a real journey; two-user denial where relevant. Claim Done, merged or deployed only with evidence. If checks are unavailable, incomplete or failing, report the actual status, missing proof and next action; leave completion unverified. Keep Railway Fintech volumes and the existing MDE app intact.
- **One worktree per task** in sibling `mde-open-wt/`; reuse existing PRs and Linear tasks, no duplicates.

### Native-first implementation and verified references

Before custom work, use this order: inspect existing → reuse native → configure → adapt a proven
example → build only the missing domain behavior. Choose the most efficient safe steps in the
existing Linear task; eliminate repeated work and unnecessary dependencies, not required proof.

- **OpenBot first.** Read the [feature catalog](docs/mde/openbot-features.md), [OpenBot skill](.claude/skills/openbot/SKILL.md),
  [official documentation in source](https://github.com/CopilotKit/OpenBot) and current pinned
  release, tenant configuration and native grants. Prefer existing workspace, chat/composer,
  bots, skills, tools, apps, channels, history, memory, routines, artifacts and recovery.
  The catalog is a reference, not proof a feature is enabled; verify actual support and access.
- **CopilotKit and AG-UI first.** Read the [CopilotKit skill](.claude/skills/copilotkit/SKILL.md),
  [standard component catalog](https://docs.copilotkit.ai/generative-ui/components/standard-catalog)
  and [official repository](https://github.com/CopilotKit/CopilotKit). Inspect installed exports,
  renderer/registry and native layout/data-access skills. Reuse supported core and advanced
  components, state/actions and the existing provider before custom UI or transport.
- **Mastra first.** Read the [Mastra skill](.claude/skills/mastra/SKILL.md),
  [official docs](https://mastra.ai/docs/agents/overview) and [repository](https://github.com/mastra-ai/mastra).
  Reuse existing agents, typed tools, workflows, context, streaming and evals in the native
  managed adapter; use a direct tool when sufficient. Do not add orchestration or a second runtime
  just to reproduce an existing capability.
- **Supabase first.** Read the [Supabase skill](.claude/skills/supabase/SKILL.md),
  [official docs](https://supabase.com/docs) and [repository](https://github.com/supabase/supabase).
  Reuse canonical schemas, scoped SQL/RPCs, constraints, Storage and supported database features;
  verify current target, grants, RLS and types. Keep existing identity and migration boundaries.
- **MCP and skills.** For substantial work select one primary local skill from the skill index
  and relevant specialists. Use GitHub/Linear MCP for source and task evidence; CopilotKit Docs,
  Mastra Docs, Supabase MCP and Context7 for affected contracts, supported APIs or authorized
  read-only inspection; use public research tools for official docs when needed. If a relevant
  MCP is unavailable, use pinned source, official docs or authorized local CLI and report the
  gap. Do not require irrelevant calls, expose secrets or bypass the reviewed database workflow.
- **References in the steps.** Verify the owning lockfile/installed versions and official source
  at the matching tag/commit. In the existing numbered Linear steps, link the exact docs and
  GitHub example/file, specify COPY / ADAPT / MODEL / REFERENCE ONLY, destination and focused
  verification. Use the [linear-task skill](.claude/skills/linear-task/SKILL.md) and one acceptance
  ledger. For meaningful workflows/architecture, include a real fenced Mermaid flow, sequence or
  ER diagram in the relevant step/PR; follow [Mermaid syntax](https://mermaid.js.org/syntax/flowchart.html),
  match dependencies to steps and validate with an available parser or renderer. State limitations.
  Keep simple fixes lightweight; no decorative diagrams, repeated research or separate docs PR
  just to record this preflight. If custom work remains necessary, record the gap and why the
  smallest compatible change is required, then implement and test in the owning feature PR.

### Feature-first delivery

- Deliver the smallest working customer journey or requested fix. Read the existing Linear plan,
  choose the next observable outcome and start implementation when the necessary evidence is
  available. Keep research and planning proportional to the risk while completing the required
  pre-fix web research and PR citations in "How we work"; propose updates to the existing task
  steps directly within authorized scope instead of creating another roadmap for the same work.
- Prefer one focused, reviewable PR per delivery slice. Keep the implementation, relevant
  regression tests and necessary documentation together. Test-first development within that
  branch is encouraged; a separate test, audit, planning or documentation PR is not the default
  outcome of a feature assignment.
- **Keep Linear tasks and PRs small and simple.** Give each delivery slice one clear outcome,
  one owner, a bounded write-set and focused acceptance criteria. If independent schema, identity,
  runtime or UI changes become coupled only by the plan, propose ordered, independently
  reviewable and testable slices in the existing Linear hierarchy. Keep
  required atomic changes together; avoid arbitrary file or line limits. If a PR grows beyond its
  original outcome, stop expanding scope, preserve the work and coordinate a smaller follow-up
  before continuing.
  Do not mix unrelated fixes, migrations, refactors or features. For a necessary larger change,
  explain the dependency, review boundaries, verification and recovery plan.
  Example: reconcile applied Supabase migrations first, repair the profile connection next, and
  connect Mastra rental tools separately; prepare independent reads in parallel and join only
  where verified identity is required. Preserve applied migration history and security checks.
- Reuse the owning PR, worktree, native components, contracts, fixtures and test harness.
  Fix verified in-scope review findings there. Before proposing a separate supporting PR, state
  which feature it unblocks and why the change cannot belong to its implementation PR.
  Exceptions include explicitly requested supporting work, an independently needed prerequisite,
  security fixes, and the required separate schema/migration review and activation workflow.
  Coordinate separate work through the existing task-management process.
- Run focused local checks before pushing, then all applicable required CI checks. Reuse evidence
  from the same tested revision and environment; rerun affected cases when either changes.
  Do not trade away security, independent verification, compatibility or real-journey proof for speed.
- Prefer finishing or handing off an active slice over opening more unrelated work. If blocked,
  record the exact technical dependency, owner and smallest next action in Linear; continue
  independent in-scope work without waiting for coordinator permission.
  Measure progress by demonstrated outcomes, not PR count, document length or tests written.
  A support-only PR does not complete a feature task.
- Example: implement real rental cards with the shared discovery contract, native renderer and
  authorized photo resolver. Include focused regression tests and proof in the owning PR.
  Reuse that frame for Events, Restaurants and Explore; do not create separate frontend engines
  or planning PRs for each page. Real viewing/payment actions retain their own authorization
  and transaction tests.

For explicit Ponytail or Graphify requests, follow the [developer tooling guide](docs/mde-developer-tools.md).

## Task Management

- Linear is authoritative for product scope, assignment, status and formal dependencies. Existing
  in-scope development tasks may be selected and started independently within the user-authorized
  session scope unless explicitly paused, assigned to another active implementer, or technically unsafe. No coordinator approval,
  Tasks.md claim, or snapshot refresh is required to start, edit, test or push a feature PR.
- Before editing, check the exact Linear issue, current GitHub branches/PRs, local worktrees and
  intended write-set. Record the session, scope and branch in Linear. Reuse the owning branch/PR
  with an agreed handoff; do not treat a shared human assignee as proof of session ownership.
  For new independent work reserve the deterministic remote branch `san-NNNN/work` by creating
  the ref only if absent, then create a separate local worktree. If another session owns the task
  or the files overlap, select a non-overlapping slice within the authorized scope or report the conflict.
  Never overwrite active work.
- Tasks.md is a generated, advisory snapshot, not a second backlog or an authorization system.
  Existing active claims remain respected until released or handed off. New work uses Linear and
  GitHub ownership rather than new claims. If the queue cannot be reached, follow the fallback
  and transition rules in [queue operations](docs/mde/tasks-md.md); never bypass known ownership
  or invent a verified reservation. No repeated claim checks before file edits.
- Verify actual technical dependencies once at the start and at integration. If a prerequisite
  is incomplete, build independent portions against typed test fixtures, then prove the real
  integration before marking Done. Record actual blockers; if no safe portion remains, stop after
  the requested task unless the person directing the session explicitly authorized ongoing task
  selection. Only then select another independent task within scope. Do not drain queues, erase
  real dependency edges or ignore explicit owner holds.
- Agents can update existing Linear steps and progress, commit, push their feature branch and
  open/update its PR without extra permission. Propose material scope changes, new tasks or
  priority/dependency changes to the owner; they do not block already authorized work.
  The coordinator handles priorities and real ownership conflicts, not routine implementation.
  Keep read-only reviews read-only; no automatic merge, deployment, main push, branch rewrite,
  destructive hosted change or unauthorized worktree cleanup.
- Mark implementation complete only with the applicable tests, required CI and actual journey
  evidence; distinguish PR ready, merged and deployed. Do not infer completion from a docs PR.
  Keep snapshots generated via supported CLI operations, never hand-edit or bulk-sync them.
  PROGRESS.md is advisory; reviewed roadmap evidence changes through a focused PR, not as a
  prerequisite for starting or continuing implementation.
- Keep Linear issues concise and organized: update existing numbered steps, remove repetition, and record only material evidence, blockers and next actions. Preserve epic tracker groups, task order and table format; put short status, percentage and PR updates inside the existing rows. Keep detailed reports in the owning issue or PR, not the epic; avoid duplicate notes and tasks.
