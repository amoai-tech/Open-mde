# MDE OpenBot and Mastra upgrade plan

[Back to platform hub](README.md) · [MDE index](../README.md) · [Structure plan](openbot-structure-plan.md) · Linear: [SAN-1826 upgrade epic](https://linear.app/amo100/issue/SAN-1826) · [SAN-1825 v1.2.25](https://linear.app/amo100/issue/SAN-1825)

**Status:** planning document, 18 December 2026. It changes no code, pin, image or database.
Linear owns live status. Source pins and deployed-revision evidence own versions. This page owns the
*reasoning* about upgrades: what to upgrade, in what order, what to test, and what evidence to keep.
Folder layout is a separate document: the [structure plan](openbot-structure-plan.md).

## 1. The answer in one page

**Upgrade verdict:** Prepare SAN-1827 on the verified current version while SAN-1825 checks security urgency and prepares the existing updater. Test both the current-version structure and v1.2.25 on the new structure in isolated worktrees. Prefer structure first only if both pass without delaying security fixes; otherwise upgrade existing paths first, then rebase the move. Record decision and rollback evidence in SAN-1826. Separate implementation changes; no unconditional dependency.

Confirm the actual Railway baseline and use the active verified tenant Dockerfile. Security fixes take priority.

## 2. Evidence snapshot

| Item | Observed | Source |
| --- | --- | --- |
| Upstream latest | v1.2.25 | [releases](https://github.com/CopilotKit/OpenBot/releases) |
| MDE OpenBot pin | v1.2.22 (`package.json`, `backend-images.env`) | this repository |
| MDE tenant README | Links to canonical Dockerfile and backend-images.env pins | `examples/mde/README.md` |
| The MDE index said | "December 6 catalog … v1.2.7 pin vs v1.2.12" — **stale** (fixed to a pointer in this change) | `docs/mde/README.md` |
| CopilotKit | 1.92.0 here, 1.92.0 upstream v1.2.25 | `app/package.json` |
| Mastra | Core 1.89.0, PG 1.40.1, CLI 1.43.0 here; Renovate PR #114 proposes 1.91.0 / 1.41.1 / 1.44.1 | `agent-mastra/package.json`, SAN-1826 |
| `@ag-ui/mastra` | **2.1.0 here, 2.1.1 in upstream v1.2.25** | `agent-mastra/package.json` |
| Tenant model | OpenAI `gpt-6-luna` (hold constant during dependency tests) | `examples/mde/model.yaml` |
| PR states | Rechecked on GitHub 18 Dec: #114 and the PRs named in SAN-1827 are open and unmerged. | GitHub |
| Railway revisions | Taken from SAN-1826 and SAN-1827 (18 Dec). **Not re-queried for this page.** | Linear |

## 3. Keep version facts in one place

Before this change, three places disagreed (`package.json` v1.2.22, tenant README v1.2.14, MDE index v1.2.7/v1.2.12). This change fixes the index pointer; the tenant README now links to canonical pins.
Pin ownership should be: `package.json` + `backend-images.env` + `examples/mde/Dockerfile` (`OPENBOT_BUILD_VERSION` and the base image digest, which `mde-tenant.yml` checks). Prose should
link to them and never repeat a version. Add this to the upgrade checklist: *after every upgrade,
`git grep -nE 'v1\.[0-9]+\.[0-9]+' -- docs/mde examples/mde config/mde` and fix or remove
hard-coded versions.* (With `--`, a path that does not exist yet or any more is ignored, so the same command works before and after the SAN-1827 move.)

### 3.1 Align `@ag-ui/mastra` with upstream

Upstream v1.2.25 uses 2.1.1; MDE uses 2.1.0. Confirm whether the upstream updater brings it in with
SAN-1825. Keep it paired with the Mastra Core bump in PR #114, not mixed into the folder move.

## 4. What to look for in v1.2.23 to v1.2.25

Upgrading from v1.2.22 takes in **three** releases, so read all three: [v1.2.23](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.23),
[v1.2.24](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.24) and [v1.2.25](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.25).
The tables below pick the changes that touch MDE (read 18 December; read the full notes before starting).

### 4.1 v1.2.23 (15 December)

| Release change | MDE effect to test |
| --- | --- |
| Each server opens fewer database connections: request pool default 5 (was 10), system pool 2 (was 4), plus a small shared pool for one-at-a-time work. `lockMax` is the new lock pool (default 2). Each server budgets 11 connections. Size the database for a rolling upgrade at about twice the servers: `servers x (2 x (max + systemMax + 2 + lockMax) - 1)`, which is 21 for one server and 42 for two. **The first step from v1.2.22 is larger**, because old servers still hold 16 each (10 + 4 + 2) beside the new ones: 27 for one server, 54 for two | Check the native OpenBot PostgreSQL connection limit on Railway before and after. Only the native database is affected, not MDE business Supabase. |
| At most ten of a run's tool calls run at once, the rest wait in order | Mastra's agent invokes several rental tools in one run: check ordering and latency. |
| A connected Bot is now sent the person's standing instructions, as a built-in Bot is; on **Stop here**, the last step goes to the Bot with no tools so it answers | Ask MDE keeps its own instructions: check nothing is duplicated or contradicted, and that Stop here ends with an answer. |
| Retries and reconnects wait a random time; an answer in progress finishes on the old server during an upgrade | Railway deploy: confirm no failed turn during the rollout. |

### 4.2 v1.2.24

| Release change | MDE effect to test |
| --- | --- |
| The stylesheet named in `brand.yaml` (`skin.stylesheet`) is now applied over the stock theme | MDE's `brand.yaml` names none today, so colours should not change. Confirm in light and dark. |
| The Mastra Bot asks its model once and leaves retrying to OpenBot; the connect guide says to turn a model client's own retries off | `agent-mastra/src/mastra/index.ts` sets `maxProcessorRetries: 3` (a processor setting). Confirm the model client has no retries of its own, so failures are not retried twice. |
| A Bot repeating itself is stopped after three warnings in one turn, connected Bots included | Long search-and-refine turns: confirm a normal journey never trips it. |
| A path id that names nothing now answers 404 (broken ids used to answer 400, and a few 200 or 204) | Any MDE client or test that expects a 400 for a bad id. |
| Shared conversations (people and Bots together) are offered person by person, and an admin can turn them off for the whole organization | Decide on purpose whether MDE offers them. Until the two-user privacy tests cover them, keep them off. |

### 4.3 v1.2.25

From the visible part of the [release notes](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.25)
(read the full notes before starting):

| Release change | MDE effect to test |
| --- | --- |
| Pictures from **another website** in a Bot answer load only after **Show image**; pictures from OpenBot show at once | MDE listing photos from Supabase Storage or partner sites in Ask MDE cards. Check they show, or decide how trusted media is served (SAN-1768). |
| A Bot-built page or published component loads only a restricted set of scripts and styles, with no outside pictures or network calls | Any MDE sandboxed component or artifact dashboard that relied on outside assets. |
| Auto approval mode and a permission level per app action | SAN-1825 checks registered actions and verifies unavailable writes stay disabled. Test each future write before enabling it. |
| `better-auth` to 1.7.30, other critical-library fixes | Sign-in, issuer + subject mapping, two-account Profile test (SAN-1719). |
| Recent conversations cached on the device; sign-out removes the copy | Shared-device privacy check for customer chats. |
| Artifact colours, deck and dashboard fixes | Artifact reports (SAN-1774) when enabled. |

## 5. Upgrade pipeline

```mermaid
flowchart TD
    S0["0. Record what is running: revision, digest, packages, tenant, last good deploy"] --> S1["1. Reconcile SAN-1809 history, or record supersession"]
    S1 --> D{"Structure passes current and target tests without delaying security?"}
    D -->|Yes| ST["Land verified structure separately"]
    ST --> S2
    D -->|No| S2["2. Run the existing updater for v1.2.25 source, then update the MDE pins together from the verified manifest"]
    S2 --> S2b["2b. Run scripts/mde-check-upgrade-pins.sh against that manifest"]
    S2b --> S3["3. Focused tests, frozen installs, lint, types, Docker builds, CI"]
    S3 --> S4["4. Old data test: restored dev snapshot, workflow resume, history replay"]
    S4 --> S5["5. Deploy Mastra then OpenBot to development, verify exact revisions"]
    S5 --> S6["6. Two-user journey: Laureles search, under COP 3M, refresh, resume; verify available tools and no unauthorized writes"]
    S6 --> S7["7. Attach evidence to SAN-1825 and SAN-1826"]
    S7 --> S8["8. Complete remaining structure or Mastra change separately"]
```

**SAN-1825 upgrade check.** With auto-approval on in an isolated test, inspect the registered tools and attempt a viewing request. While the rental tools support only search and details, verify there is no viewing call, saved record or success claim. For any enabled write that requires consent, verify denial leaves data unchanged.

**SAN-1782 viewing check.** Before enabling viewing requests, test approval and denial in the browser with auto-approval on. Missing or mismatched consent must produce no write. Retry an approved request with the same key and verify one showing and the same receipt. Repeat this test on subsequent upgrades once enabled.

Rules carried from the epic's lessons: hold the **model constant** during dependency tests; keep
Mastra, PG and AG-UI pins together; separate tenant moves from version changes; record first-attempt
CI failures; check the *last restored message* so an empty replay cannot pass; save PR, merge
revision, CI link, Railway revision, versions, smoke result and rollback target together.

The folder-move slices that follow, and how they avoid the open PRs, are in the
[structure plan §6.3](openbot-structure-plan.md#63-order-of-work-around-open-prs).

## 6. The Mastra bump (PR #114)

Renovate proposes Core 1.91.0, PG 1.41.1 and CLI 1.44.1. Treat it as its own change.

**Why its CI is red:** the only failing test is `scripts/model-lock.test.ts`. `shared/model-lock.json` says the model lock was proven on Core 1.89.0, and the PR pins 1.91.0, so the check reports a stale lock. It is not an MDE code defect. A maintainer re-proves the lock with live model keys (`bun scripts/model-compat.ts --live --env-file .env --out results.json`, then `bun scripts/model-compat.ts lock …`; see `docs/releasing.md`) then records replay and lifecycle fixtures using `bun scripts/model-replay.ts record --env-file .env` and `bun scripts/model-lifecycle.ts record --env-file .env` per [release instructions](../../releasing.md), and commits lock and fixtures together. Recheck exact-head CI.

1. Review it separately from v1.2.25.
2. Test it against the **last working OpenBot build**.
3. Then test both candidates together **before** deploying the second change.
4. Keep the previous pins available for rollback.
5. Keep `@ag-ui/mastra` paired with Core (see §3.1), and hold the model constant so any change in
   answer quality traces to one cause.

Old-data checks from the SAN-1824 lesson apply: restore a development snapshot, validate
`mastra_private.mastra_workflow_runs.step_graph` as JSONB where required, exercise workflow resume,
keep migration privileges out of the runtime, and rehearse rollback before changing shared storage.

## 7. Evidence record (copy into SAN-1825, SAN-1827 and SAN-1826)

| Field | Value |
| --- | --- |
| PR and merge revision | |
| Passing CI run | |
| Railway revision per service (OpenBot, Mastra, Profile, ingress) | |
| Installed versions: OpenBot, CopilotKit, Mastra Core/PG/CLI, `@ag-ui/mastra` | |
| Image digests | |
| Authenticated smoke result (redacted) | |
| Rollback target and rehearsal result | |
| Unverified checks, owner and follow-up | |

## 8. Document plan

| Document | Action | When |
| --- | --- | --- |
| `docs/mde/platform/openbot-upgrade-plan.md` | **This page.** Linked from the platform hub and MDE index. | Now |
| `docs/mde/deployment.md` | Add the §7 evidence record and the §5 pipeline as the repeatable checklist. | With SAN-1825 |
| `examples/mde/README.md` (later `config/mde/README.md`) | Preserve canonical pin links; adjust relative paths if moved. | Corrected in #115; preserve during SAN-1827 |
| `docs/mde/README.md` | Done in this change: version sentence replaced by a pointer. | Now |

After every upgrade run `git grep -nE 'v1\.[0-9]+\.[0-9]+' -- docs/mde examples/mde config/mde` and fix or remove
hard-coded versions. The `--` makes git ignore a path that does not exist yet (or any more), so the
same command works before and after the SAN-1827 move.

## 9. Risks and what is not verified

- **Release notes:** only the visible part of the v1.2.25 notes was read. Read them in full first.
- **Not re-queried:** live Railway revisions come from Linear (18 December). Recheck PR and Linear state before starting.
- **Updater:** `scripts/integrate-upstream.ts` and `upstream-upgrade.yml` were not inspected; confirm
  how they handle `@ag-ui/mastra` and the tenant Dockerfile digest.
- **Dockerfile digest:** the backend image is digest-pinned. Confirm the digest is the v1.2.22 manifest
  entry; the former stale tenant README pin was corrected in #115, but deployment history still needs reconciliation.
- **Historical rollout:** SAN-1809 (v1.2.12 on Railway) is unreconciled. Record the disposition; do
  not redeploy the old version.

## 10. References

- Release notes read for this plan: [v1.2.23](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.23) ·
  [v1.2.24](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.24) ·
  [v1.2.25](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.25)

- OpenBot: [releases](https://github.com/CopilotKit/OpenBot/releases) ·
  [upstream upgrades](https://github.com/CopilotKit/OpenBot/blob/main/docs/upstream-upgrades.md) ·
  [agent frameworks](https://github.com/CopilotKit/OpenBot/blob/main/docs/agent-frameworks.md) ·
  [agent-mastra](https://github.com/CopilotKit/OpenBot/tree/main/agent-mastra)
- MDE: [deployment](../deployment.md) · [Railway](../railway.md) · [Mastra plan](../mastra-plan.md) ·
  [structure plan](openbot-structure-plan.md)
- Linear: [SAN-1826](https://linear.app/amo100/issue/SAN-1826) · [SAN-1825](https://linear.app/amo100/issue/SAN-1825) ·
  [SAN-1827](https://linear.app/amo100/issue/SAN-1827)
