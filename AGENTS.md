# Agents

**Before you change the API or the database, read
[docs/api-and-migrations.md](docs/api-and-migrations.md). Not optional.** That means anything under
`api/`, an app's requests (web app, OpenBot Desktop, the phone app, the Recorder), a database change,
or `release-policy.json`. OpenBot is live: anything a released app uses keeps working for 12 months,
and a migration never breaks a running server.

Before you plan a screen or a feature for the phone app, the web app or OpenBot Desktop, read
[docs/app-guidelines.md](docs/app-guidelines.md): the one color scheme every app keeps to, what the
phone app is for, and the stack it is built with.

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

For explicit Ponytail or Graphify requests, follow the [developer tooling guide](docs/mde-developer-tools.md).

## Task Management

- Linear is authoritative for product scope, assignment, status and formal dependencies. Before substantial repository work, read TASKS.md, the current Linear issue, existing PR, roadmap and PROGRESS.md; refresh the live queue before selecting or executing work. This applies to every coding agent, not just /next-task. If queue or Linear access is unavailable, report that limitation and do not take unverified ownership. TASKS.md is a generated execution snapshot; never hand-edit or bulk-sync it into the live queue.
- Use the pinned Tasks.md CLI 0.10.2 with DO_NOT_TRACK=1. The protected tasks-claims branch is the shared execution log. Fetch it without force before selecting or claiming. The coordinator reserves each task with a unique actor per agent session and retains the claim receipt outside the repository; agents receive only assignment metadata. On contention, refresh and retry only if still unclaimed; never steal or bypass an active claim.
- Use a separate worktree per task and declare the intended write-set. Reuse existing PRs. Only coordinator-approved tasks may be started; do not clear blockers without current Linear and code evidence. Existing owners keep their work. Read-only review packages are separate from implementation.
- The local next-task skill is single-task only. Never roam, drain queues, auto-merge/close PRs, delete worktrees, deploy, push main, rewrite the claims branch or change hosted data. Keep queue and PR updates separate. Verify test results and current claim before any permitted write.
- Coordinator alone completes implementation packages after accepted evidence, required CI and applicable deployment verification; release claims if interrupted using the original receipt; no unfenced override. Never infer completion from a merged docs PR. Update Linear through its existing workflow. See [queue operations](docs/mde/tasks-md.md).
- Agents may propose missing work and progress corrections using [queue operations](docs/mde/tasks-md.md). Queue additions, score changes and dependency clearance require coordinator approval and execution. If approval or evidence is unavailable, submit the proposal and stop the affected change. The coordinator checks duplicates, current Linear ownership and dependencies, and updates the reviewed roadmap; regenerate PROGRESS.md rather than editing percentages there.
