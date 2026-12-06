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

These rules supplement, not replace, the upstream API, migration, application and design rules above. MDE is in **prelaunch development**. Read [the MDE quick start](README.md#mde-local-quick-start), [tenant notes](examples/mde/README.md), relevant local skills and the exact Linear task before work.

- **Reuse first.** Use native OpenBot workspace, bots, skills, apps, channels, conversation history, memory and routines. Configure `examples/mde/` before changing shared code. Preserve upstream examples and compatibility; verify the pinned release and supported extension points. The released backend image is not editable server source in this checkout.
- **One identity and business-data source.** The new workspace uses native OpenBot Google/Better Auth and verified issuer + subject mapped to a single stable profile UUID in the fresh MDE business Supabase. Preserve and reconcile legacy IDs, profiles, roles, memberships, RLS, RPCs and pgvector semantics through authorized selective import; verify embedding model and dimensions before reuse. No email-only account linking, second customer login or generic privileged proxy. Existing MDE remains independently operational until authorized cutover. Native PostgreSQL is the default operational database, separate from both old and new business databases; never run OpenBot migrations against either business database, even in a different schema. Keep native Drizzle and Supabase CLI business migrations separate. Private Mastra workflow checkpoints only when needed; Intelligence owns native conversation history. Any shared-hosting research must use a disposable unrelated database. See [SAN-1757](https://linear.app/amo100/issue/SAN-1757) and [SAN-1760](https://linear.app/amo100/issue/SAN-1760).
- **Declarative business schema.** For fresh MDE Supabase only, `supabase/schemas/` is the desired database state, with pg-delta explicitly enabled and CLI 3.2.0 pinned. Edit declarations first, generate with `supabase db schema declarative sync --no-apply --strict-coverage` in the isolated documented workflow, review the SQL, and test the generated package with the existing probes and drift check. No direct Studio/SQL editor schema changes, legacy migra, live diff generation, editing applied migrations, or QA bootstrap on hosted. Preserve custom-role and ownership ordering exceptions documented in [supabase/README.md](supabase/README.md); never broaden privileges to make the generator pass. Promote reviewed pending migrations into the active ledger in a dedicated activation PR; a merge does not authorize an unreviewed hosted push. Subsequent CLI-generated migrations are reviewed in their own PR before hosted application. Native OpenBot migrations are unchanged.
- **One Ask MDE.** Keep the existing stable bot identity and ten customer skills. Connect the maintained native Mastra adapter and adapt proven business tools/workflows; do not introduce a second CopilotKit runtime or require the existing Vercel API. Verify installed versions and actual request contracts. Prefer native CopilotKit core/advanced components only when supported by the pinned renderer; adapt missing domain behavior minimally.
- **Development now, certification later.** Do not add commercial eligibility, property-title/listing-claim paperwork, broker certification, property/photo rights approval, moderation, freshness, publication, launch-ready or booking approval flags that block development search, maps, details, leads or viewing requests. Actor/record ownership authorization, membership, RLS and cross-user isolation remain mandatory security checks, never deferred commercial gates. Fix stale business predicates at the canonical owner; retain truthful provenance and lawful media. Test grant/reject/revoke/restore without blocking development. Only explicit owner authorization initiates public-launch certification. A deployment URL or NODE_ENV does not authorize launch.
- **Keep security and transactions real.** Authenticate and authorize server-side, scope chats, files, credentials, memory, saved places, tools and computer sessions to the verified user/business. Shared bots/computers are not isolation boundaries. Restrict admin actions to authorized Super Admins, validate roles against canonical data, protect secrets, preserve RLS, idempotency, audit and atomic writes. User consent to a specific action is distinct from a business approval gate. Never invent prices, pins, availability, verification, ownership, bookings or payment success.
- **Search and UI.** Search canonical MDE inventory first; use existing structured fallback when semantic search fails. External Maps/Exa/Firecrawl research supplements public discovery with provenance, not internal availability. Use real returned IDs and coordinates. No private data to public research providers. Use typed tool results and action receipts, verify Stop/Retry, refresh, mobile layout and safe empty/error states.
- **Execution.** Use the configured checkout and sibling `mde-open-wt/` worktree directory (reuse clean existing worktrees; new names `san-NNNN-short-name`). On the owner workstation retain the existing configured paths; on other machines use their equivalent local layout. Check current branches, open PRs, dirty changes and dependencies before editing. Preserve concurrent changes; synchronize prerequisites without force. Reference the configured local checkout of `mdeai` and read its AGENTS.md before modifying it. Use [Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) and GitHub evidence; do not create duplicate tasks. Verify review findings against code.
- **Proof and deployment.** Run focused tests, lint/types, relevant DB/RLS tests, build and runtime smoke, then real browser/API/database journeys. Prove two-user denial, restart/restore, no duplicates on retry and mobile behavior where relevant. Retain required security and CI checks. Keep Railway Fintech volumes and existing MDE application intact; use isolated development deployment with versioned image and rollback proof. Never expose local single-user QA or shared computer sessions to customers. Report exact evidence and blockers; do not claim Done, merged, deployed or production-ready without verification.

Read the relevant official documentation and code before implementation. Keep changes focused and update the linked PR and Linear task with the outcome, tests, limitations and smallest next step.

For explicit Ponytail or Graphify requests, follow the [developer tooling guide](docs/mde-developer-tools.md). Use Ponytail as supplementary minimal-change guidance and Graphify for local code relationships; neither overrides security, existing skill routing, source verification or real-world tests.

## Task Management

- Linear is authoritative for product scope, assignment, status and formal dependencies. Before substantial repository work, read TASKS.md, the current Linear issue, existing PR, roadmap and PROGRESS.md; refresh the live queue before selecting or executing work. This applies to every coding agent, not just /next-task. If queue or Linear access is unavailable, report that limitation and do not take unverified ownership. TASKS.md is a generated execution snapshot; never hand-edit or bulk-sync it into the live queue.
- Use the pinned Tasks.md CLI 0.10.2 with DO_NOT_TRACK=1. The protected tasks-claims branch is the shared execution log. Fetch it without force before selecting or claiming. The coordinator reserves each task with a unique actor per agent session and retains the claim receipt outside the repository; agents receive only assignment metadata. On contention, refresh and retry only if still unclaimed; never steal or bypass an active claim.
- Use a separate worktree per task and declare the intended write-set. Reuse existing PRs. Only coordinator-approved tasks may be started; do not clear blockers without current Linear and code evidence. Existing owners keep their work. Read-only review packages are separate from implementation.
- The local next-task skill is single-task only. Never roam, drain queues, auto-merge/close PRs, delete worktrees, deploy, push main, rewrite the claims branch or change hosted data. Keep queue and PR updates separate. Verify test results and current claim before any permitted write.
- Coordinator alone completes implementation packages after accepted evidence, required CI and applicable deployment verification; release claims if interrupted using the original receipt; no unfenced override. Never infer completion from a merged docs PR. Update Linear through its existing workflow. See [queue operations](docs/mde/tasks-md.md).
- Every agent may propose missing work and progress corrections, but must not independently create queue packages, change completion scores or clear dependencies. Use the proposal and evidence format in [queue operations](docs/mde/tasks-md.md). The coordinator checks duplicates, current Linear ownership and dependencies, approves additions, and updates the reviewed roadmap; regenerate PROGRESS.md rather than editing percentages there.
