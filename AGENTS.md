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

How to contribute, and the checks to run: [CONTRIBUTING.md](CONTRIBUTING.md).


## MDE tenant rules

These rules supplement, not replace, the upstream API, migration, application and design rules above. MDE is in **prelaunch development**. Read [the MDE quick start](README.md#mde-local-quick-start), [tenant notes](examples/mde/README.md), relevant local skills and the exact Linear task before work.

- **Reuse first.** Use native OpenBot workspace, bots, skills, apps, channels, conversation history, memory and routines. Configure `examples/mde/` before changing shared code. Preserve upstream examples and compatibility; verify the pinned release and supported extension points. The released backend image is not editable server source in this checkout.
- **One identity and business-data source.** Preserve existing MDE identity, profiles, roles, memberships, RLS, RPCs and pgvector semantics during the transition to a new Supabase project. Keep OpenBot operational storage and new Mastra storage isolated from existing MDE business and legacy Mastra tables. Never point OpenBot migrations at the existing MDE Supabase project or the business schema. No duplicate customer accounts, search/eligibility engines, or generic privileged data proxies.
- **One Ask MDE.** Keep the existing stable bot identity and ten customer skills. Connect the maintained native Mastra adapter and adapt proven business tools/workflows; do not introduce a second CopilotKit runtime or require the existing Vercel API. Verify installed versions and actual request contracts. Prefer native CopilotKit core/advanced components only when supported by the pinned renderer; adapt missing domain behavior minimally.
- **Development now, certification later.** Do not add business eligibility, ownership, broker verification, property/photo rights, moderation, freshness, publication, launch-ready or booking approval flags that block development search, maps, details, leads or viewing requests. Fix stale business predicates at the canonical owner; retain truthful provenance and lawful media. Test grant/reject/revoke/restore without blocking development. Only explicit owner authorization initiates public-launch certification. A deployment URL or NODE_ENV does not authorize launch.
- **Keep security and transactions real.** Authenticate and authorize server-side, scope chats, files, credentials, memory, saved places, tools and computer sessions to the verified user/business. Shared bots/computers are not isolation boundaries. Restrict admin actions to authorized Super Admins, validate roles against canonical data, protect secrets, preserve RLS, idempotency, audit and atomic writes. User consent to a specific action is distinct from a business approval gate. Never invent prices, pins, availability, verification, ownership, bookings or payment success.
- **Search and UI.** Search canonical MDE inventory first; use existing structured fallback when semantic search fails. External Maps/Exa/Firecrawl research supplements public discovery with provenance, not internal availability. Use real returned IDs and coordinates. No private data to public research providers. Use typed tool results and action receipts, verify Stop/Retry, refresh, mobile layout and safe empty/error states.
- **Execution.** Use the configured checkout and sibling `mde-open-wt/` worktree directory (reuse clean existing worktrees; new names `san-NNNN-short-name`). On the owner workstation retain the existing configured paths; on other machines use their equivalent local layout. Check current branches, open PRs, dirty changes and dependencies before editing. Preserve concurrent changes; synchronize prerequisites without force. Reference the configured local checkout of `mdeai` and read its AGENTS.md before modifying it. Use [Linear](https://linear.app/amo100/view/mde-open-773f4550cec9) and GitHub evidence; do not create duplicate tasks. Verify review findings against code.
- **Proof and deployment.** Run focused tests, lint/types, relevant DB/RLS tests, build and runtime smoke, then real browser/API/database journeys. Prove two-user denial, restart/restore, no duplicates on retry and mobile behavior where relevant. Retain required security and CI checks. Keep Railway Fintech volumes and existing MDE application intact; use isolated development deployment with versioned image and rollback proof. Never expose local single-user QA or shared computer sessions to customers. Report exact evidence and blockers; do not claim Done, merged, deployed or production-ready without verification.

Read the relevant official documentation and code before implementation. Keep changes focused and update the linked PR and Linear task with the outcome, tests, limitations and smallest next step.

## New Supabase and Mastra migration rules

Follow [SAN-1757](https://linear.app/amo100/issue/SAN-1757) and its six tasks. The target is an independent Open-mde backend, not a permanent dependency on the legacy repository or Vercel API. Existing MDE remains authoritative until a verified cutover.

- Prove native OpenBot migrations, restricted roles, persistent session connections, LISTEN/NOTIFY, restart and restore on a disposable new Supabase project first. If incompatible, retain separate native PostgreSQL. Mastra schema support does not prove OpenBot schema compatibility.
- Separate OpenBot operational migrations, Mastra runtime initialization and versioned business SQL. Use distinct server-only credentials and one protected business migration writer. Never expose operational tables through the public Data API. Pin versions and verify pool modes; do not use transaction pooling for persistent listeners.
- Reuse `agent-mastra/` and the native managed Mastra bridge. Do not deploy the older `examples/mastra-bot/` demo as a customer endpoint. Preserve managed authentication and verify signed actor, organization, grants and resource scope before business tool calls. Supabase bearer authentication is a separate direct-client path; its default admin-only authorization is unsuitable for ordinary customers. Prove one canonical identity and deny forged or cross-user access.
- Use CopilotKit Intelligence for customer conversations; add private Mastra workflow storage only where needed, using the pinned `@mastra/pg` API and controlled initialization. Do not blindly copy legacy `mastra_*` tables or duplicate memory/search engines.
- Inventory dependencies before selective migration: tables, indexes, RLS, RPCs, triggers, functions, cron, storage and external callers. Preserve IDs, transaction semantics and embedding model compatibility (existing inventory vectors are 768-dimensional). Archive historical SQL provenance; reconcile imported rows, files and payments. Do not duplicate workers or webhook processing.
- Prove authenticated search, viewing, ticketing and admin journeys with real persisted receipts, cross-user denial and retry tests. Use Stripe TEST. Rehearse backup, storage recovery and reconciliation of writes after cutover. Retire legacy infrastructure only after verified migration and explicit owner authorization; public-launch certification remains separate.

References: [Mastra PostgreSQL](https://mastra.ai/integrations/databases/postgresql), [Mastra Supabase Auth](https://mastra.ai/integrations/auth/supabase), [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres).
