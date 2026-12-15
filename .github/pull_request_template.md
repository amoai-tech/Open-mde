<!--
Open-MDE — one clear, testable outcome per PR. Remove unused non-safety prompts only. Never remove the native OpenBot checklists (Where it runs, Boundary and audit, API and database, Changelog); answer each item, using N/A with a reason when unaffected.
Before merge, leave post-merge boxes unchecked. After merge, record actual results in the PR body.
Follow AGENTS.md and .claude/skills/tasks/references/delivery.md; preserve existing PR body edits.
Keep all eight numbered sections, with each checklist item on its own Markdown line.
Customize Sections 6–8 for the actual task; retain the recovery plan and final post-merge results table.
Read back the saved GitHub body to verify formatting, details and prior evidence survived.
-->

## 1. Purpose

**Purpose:** [What problem does this PR solve, and why is it needed?]

**Expected outcome:** [What will work better for users?]

**Do we need this? / Production impact:** [Why now; what happens without it; runtime, tests-only, docs-only or infrastructure; deployment needed or N/A.]

**Real-world example:** [Who uses it, what they do, and what happens. Describe saved results with synthetic or redacted evidence if relevant.]

**Linear task:** [Link the verified task, using its exact title and SPEC-ID if one actually exists.]
<!-- Use `Closes SAN-#### — Exact verified title` for completed scope; `Part of SAN-#### — Exact verified title` for partial work. Include a SPEC-ID only when verified. Use N/A if no task exists. Do not mark implementation complete from a plan or documentation PR. -->

**Type / Tech stack:** [App feature / Bug fix / Tests / Docs / Infrastructure] · [Technologies changed]

## 2. Changes & Improvements

**Implemented**
- [Main change: previous behavior → new behavior → practical benefit]
- [Second change, if needed]
- [Third change, if needed]

**What we reused:** [Existing component, service or tool. Why is this the simplest fix?]

**Files to review:** [Up to 5 key files and what to check.]

**How to try it:** [Exact steps, preview URL or test command.]

**Risks / limitations:** [What could fail, what is untested, or N/A.]

**Non-goals:** [What this PR deliberately does not change.]

## 3. User Journey & Architecture

**User journey:** [Actual flow and result, or N/A — explain why unaffected.]

**Architecture:** [Affected components and data flow, or N/A — explain why unaffected.]

<!-- Agent instructions:
For meaningful user journey or architecture changes, replace the placeholders with the actual flow and embed real Mermaid code blocks directly in the PR description. Use one diagram if it explains both; add a second if needed. Include important failure/retry paths. Verify the routes, components and data sources. Diagrams explain the design; tests prove it works.
Examples (uncomment ONLY after replacing all example nodes with verified paths):
~~~mermaid
flowchart LR
    A["User action"] ==> B["Real UI or tool"]
    B ==> C["Verified visible result"]
~~~

~~~mermaid
flowchart LR
    UI["Existing UI or agent"] ==> API["Canonical server action or tool"]
    API ==> DB["Real source of truth"]
~~~
-->

### Where it runs — native OpenBot requirements

OpenBot is deployed as several server processes behind a load balancer, serving a whole company.
Consecutive requests from the same person reach different processes, and the process that answered a
WebSocket upgrade is rarely the one that answers the next call on that conversation.

State that outlives a single request therefore has to be shared, or the change works on one machine
and stops working the moment there are two, without saying so. That failure is worse than not
shipping the feature: it passes review, passes CI, passes a local demo, and only surfaces as a Bot
that forgets, a question nobody can answer, or a boundary that never fires.

Answer these even when the answer is "none"; use N/A with a reason for unchanged surfaces:

- [ ] **New state that outlives a request?** Where does it live? A `Map` or `Set` held in a module or
      a factory closure does not count as somewhere.
- [ ] **What happens on the second replica?** Name the concrete outcome, not "should be fine".
- [ ] **Anything serialised?** Say what stops two processes doing it at once. A unique index, a
      conditional update, or an advisory lock are answers. A check-then-write is not.
- [ ] **Anything fanned out to a browser?** Say how it reaches a socket held by another process.
- [ ] **New listener, port, or schedule?** Say how it is reached through the same ingress as the API,
      and what a hundred copies of it do.

Postgres is already there and is the default answer to all of the above: a table, a unique index, a
conditional update, `LISTEN`/`NOTIFY` for fan-out.

## 4. Best Reference URLs

<!-- Read and verify up to 5 useful official docs, GitHub examples or version-matched sources. Explain how each helps finish the task. No receipt table needed. Use N/A if existing code and tests are enough. Links are not test evidence. -->

| Official reference URL | What matters | How to apply it to this PR |
| --- | --- | --- |
| [Exact official docs / GitHub example URL] | [Important feature or instruction] | [What to change or test] |

## 5. Success Criteria

<!-- Write 1–4 specific outcomes for this task. Tick only when proven. -->
- [ ] [The feature or fix works as expected.]
- [ ] [Results are correct and saved when needed.]
- [ ] [Errors, retries and access rules work correctly when relevant.]
- [ ] [The full user workflow works when relevant.]

## 6. Tests & Evidence

**Tested commit:** [Latest PR commit SHA]

**Evidence safety:** Use synthetic QA data or redacted evidence. Never post secrets, tokens, credentials, personal or private tenant data, unredacted logs/screenshots, or credential-bearing URLs in PR bodies, comments, or linked artifacts. Review all evidence and links before publishing.

| Check | Result | Proof: command, environment, commit SHA and link |
| --- | --- | --- |
| Focused tests | NOT RUN | [Command, results and link] |
| GitHub CI: `changes` | PENDING | [Run link and exact head SHA] |
| GitHub CI: `verify` | PENDING | [Run link and exact head SHA] |
| MDE tenant image / security checks, when applicable | PENDING | [Actual required checks, run link and exact tested SHA; explain N/A] |
| Playwright / browser, if relevant | N/A | [Preview URL, screenshot/test, or reason] |
| Supabase / API / integrations, if relevant | N/A | [Query, test, or reason] |

**Not yet verified:** [What still needs testing, or None.]

### Pre-merge test commands

[Exact task-specific commands, required environment/setup and expected results. Use the current package scripts and existing CI; do not prefill generic install/full-suite commands or repeat checks already proven on the exact head.]

<!-- Use PASS / FAIL / PENDING / NOT RUN / N/A and explain skipped checks. For each PASS record the environment, exact tested SHA and evidence. Old green checks do not prove the latest commit. Add separate rows for each command run, including lint/typecheck/build. -->

## 7. Pre-Merge Checklist

**Complete before merging:**

<!-- Replace generic descriptions with the actual checks, affected route/component/data owner, expected result and evidence or pending status. Keep each checkbox on its own line. Use N/A with a reason, not a bare label. -->
- [ ] **1. Requirements & scope:** Confirm the verified Linear outcome, changed behavior, measurable success criteria and remaining work. Do not mark partial work complete.
- [ ] **2. Code & architecture review:** Name the affected components, API/agent and data owners. Verify reuse, small changes and no unrelated changes or deferred commercial approval/eligibility blockers; preserve actor authorization and RLS.
- [ ] **3. Review comments:** Check each finding against current code. Fix and test real issues; explain incorrect ones. Resolve threads after proof and record unresolved blockers.
- [ ] **4. Tests & CI:** Identify the relevant commands in Section 6 and required GitHub checks on the latest PR commit (or its GitHub-tested merge commit). Record results and links; skipped checks are not test proof.
- [ ] **5. Real user journey & preview:** Name the actual route, user role, action and expected result. Verify the intended isolated Railway development deployment or local preview revision when relevant, desktop and 390px mobile for UI changes, and loading/empty/error behavior. Use N/A for docs-only work.
- [ ] **6. Data, security & integrations:** Name the affected API/RPC and persisted result when relevant. Protect login, data access (RLS), secrets and saved data. Test unauthorized access, failures and duplicate prevention where affected, using isolated QA data.
- [ ] **7. Worktree:** Inspect configured worktrees and reuse a suitable clean worktree for the same task when safe. Create one only if needed in the configured sibling `mde-open-wt/` directory (or equivalent hosted layout), named `san-NNNN-short-name` for a verified Linear issue; `/home/sk/mde-open-wt/` is the owner-workstation example. Confirm the intended base/head, review changed paths and preserve other work and uncommitted changes.
- [ ] **8. Merge readiness:** Meet required GitHub approvals and branch rules. Identify missing evidence and the next action; do not mark READY until applicable requirements pass.

**Merge decision:** NOT READY / READY — [Tested commit, proof and anything blocking merge.]

### Boundary and audit

<!-- Retain every native safety checklist item in this and the following subsections. Answer each; explain N/A for unaffected surfaces. -->

- [ ] Every acting call still goes through the gateway: resolve, decide, audit, then act.
- [ ] New refusals and new failures each write a row.
- [ ] Nothing new is trusted from the client that the server can resolve itself.

### API and database

- [ ] This changes nothing under `api/`, no app's requests, no database change and no
      `release-policy.json`. Or it does, and it keeps every rule and ticks the checklist in
      [docs/api-and-migrations.md](https://github.com/amoai-tech/Open-mde/blob/main/docs/api-and-migrations.md): nothing a released app uses is
      removed, renamed or tightened in place, and no migration breaks a running server.

## A Bot can explain it

- [ ] Either this changes nothing a person sees or does, or the changed docs passage and screen-guide
      entry are named here (including any new route in `app/src/routes/-screen-guide.json`).
      Identify the server guide change in the pinned release, or the upstream server change that
      must land before app code uses it.

## Changelog

<!--
The release note. The release copies it into CHANGELOG.md; ordinary PRs must not edit it. CI
permits release-generated PRs and verified upstream changelog imports. Write it for the person running OpenBot, deciding whether to
upgrade: what a deployment does differently afterwards. Put each line under a bold heading on a line
of its own, the way CHANGELOG.md does (**Before upgrading.**, **API.**, **OpenBot Desktop.**, or a
heading of your own), and name anything you deprecate in backticks with its sunset under
**Before upgrading.** Write none instead when nobody running OpenBot would notice.

**API.**

- **Added: what it is.** What a deployment does differently, and what to do about it.
-->

## 8. Post-Merge Verification & Recovery

<!-- Plan these before merging; execute and check the applicable steps only AFTER merge. Keep all seven steps on separate Markdown lines and customize with actual target, command/URL, expected result and recovery when relevant. Mark N/A with a reason. -->
- [ ] **1. Verify merge:** Check the merged commit, changed files on `main`, and GitHub checks.
- [ ] **2. Verify deployment:** For runtime changes, verify the versioned MDE image and authorized Railway development deployment of the merged commit or verified descendant; check the native OpenBot service and private Mastra only as applicable. Record deployment URL, health and revision proof. Preserve existing services and volumes. Deploy only if needed through the approved release process. Public launch requires explicit owner authorization; do not redeploy the legacy Vercel app.
- [ ] **3. Verify Supabase:** Identify the exact native PostgreSQL or fresh MDE business Supabase target, migration ledger, Edge Functions and settings. Keep native and business migrations separate; apply only reviewed, explicitly authorized changes through the existing declarative migration/activation workflow. A merge alone does not authorize hosted SQL or migrations. Destructive or irreversible production data changes need explicit opt-in and a recovery plan. N/A for unchanged migrations/settings; still prove persisted behavior if the PR changes writes or reads.
- [ ] **4. Test live result:** Try the affected feature, API or agent. Check saved results, permissions, errors and 390px mobile when relevant. **Read-only by default.** Tests that write data need task-specific opt-in, isolated QA data and verified cleanup. Inspect actual test side effects before running any live verification; never assume a chat or viewing probe is read-only.
- [ ] **5. Fix failures:** Find the cause, make a small safe fix through PR review, retest and redeploy, or roll back safely.
- [ ] **6. Update GitHub & Linear:** Record the commit, tests, sanitized links, redacted screenshots, fixes and remaining work. Mark Done only when success criteria pass.
- [ ] **7. Clean up:** Remove the merged branch/worktree only when all work is safely preserved. Never force-delete unrelated changes.

**What to test:** App/UI → live feature; Database/API → saved data and migrations; AI → accurate answers and authorized actions; Tests-only → regression tests and CI; Docs-only → updated docs/template.

### Post-merge tests to run

[Exact task-specific merged-main checks, actual deployment/live URLs if applicable, user journey or regression commands, required setup and expected results. Use N/A with a reason for unrelated checks; do not duplicate Section 6's evidence.]

**Recovery plan:** [Describe the applicable rollback, forward-fix or restore plan, prerequisites, recovery target and verification. Database-only changes require a safe migration/persisted-data recovery plan even without app changes; explain backup/restore or forward-fix and how integrity is verified, as applicable. Use N/A with a reason only when there is no app, database, migration, persisted-data or deployment impact.]

### Final Post-Merge Results

| Item | Result / evidence |
| --- | --- |
| Merge / deployed SHA | NOT VERIFIED |
| Main CI / deployment | NOT VERIFIED |
| Live functionality | NOT VERIFIED / N/A |
| Working URLs / screenshots | NOT VERIFIED / N/A |
| Errors & fixes | None / [Problem → fix → proof] |
| Linear task | NOT VERIFIED |
| Worktree cleanup | NOT VERIFIED |
| Final verdict | PENDING / PASS / PARTIAL / FAIL |

<!-- Agent safety: Use risk-matched checks, not unnecessary platform-wide tests. Production probes are read-only by default; inspect side effects and use isolated QA fixtures/verified cleanup for any approved writes. Sanitize evidence as required in Section 6 before publishing, including post-merge evidence. No fabricated results, screenshots, URLs or deployment claims. -->
