# MDE OpenBot and Mastra upgrade plan

[Back to platform hub](README.md) · [MDE index](../README.md) · [Structure plan](openbot-structure-plan.md) · Linear: [SAN-1826 upgrade epic](https://linear.app/amo100/issue/SAN-1826) · [SAN-1825 v1.2.25](https://linear.app/amo100/issue/SAN-1825)

**Status:** planning document, 18 December 2026. It changes no code, pin, image or database.
Linear owns live status. Source pins and deployed-revision evidence own versions. This page owns the
*reasoning* about upgrades: what to upgrade, in what order, what to test, and what evidence to keep.
Folder layout is a separate document: the [structure plan](openbot-structure-plan.md).

## 1. The answer in one page

**Upgrade verdict:** upstream **v1.2.25** is published (17–18 December 2026) and MDE is on
**v1.2.22**. Linear (re-queried 18 December) shows SAN-1825 as Todo, unassigned and not blocked, and
it blocks SAN-1827. Re-check its scope, status, assignee and any active claims before starting. If
unchanged, prioritize it first: the release notes include a sign-in library security fix and a rule
change that affects MDE listing photos (see §4). Do the folder move (SAN-1827) *after* it, in
separate, reversible changes.

## 2. Evidence snapshot

| Item | Observed | Source |
| --- | --- | --- |
| Upstream latest | v1.2.25 | [releases](https://github.com/CopilotKit/OpenBot/releases) |
| MDE OpenBot pin | v1.2.22 (`package.json`, `backend-images.env`) | this repository |
| MDE tenant README says | base image "pinned to v1.2.14" — **stale** | `examples/mde/README.md` |
| The MDE index said | "December 6 catalog … v1.2.7 pin vs v1.2.12" — **stale** (fixed to a pointer in this change) | `docs/mde/README.md` |
| CopilotKit | 1.92.0 here, 1.92.0 upstream v1.2.25 | `app/package.json` |
| Mastra | Core 1.89.0, PG 1.40.1, CLI 1.43.0 here; Renovate PR #114 proposes 1.91.0 / 1.41.1 / 1.44.1 | `agent-mastra/package.json`, SAN-1826 |
| `@ag-ui/mastra` | **2.1.0 here, 2.1.1 in upstream v1.2.25** | `agent-mastra/package.json` |
| Tenant model | OpenAI `gpt-6-luna` (hold constant during dependency tests) | `examples/mde/model.yaml` |
| Railway / PR states | Taken from SAN-1826 and SAN-1827 (18 Dec). **Not re-queried for this page.** | Linear |

## 3. Keep version facts in one place

Before this change, three places disagreed (`package.json` v1.2.22, tenant README v1.2.14, MDE index v1.2.7/v1.2.12). This change fixes the index pointer; the tenant README is the remaining stale copy.
Pin ownership should be: `package.json` + `backend-images.env` + `examples/mde/Dockerfile` (`OPENBOT_BUILD_VERSION` and the base image digest, which `mde-tenant.yml` checks). Prose should
link to them and never repeat a version. Add this to the upgrade checklist: *after every upgrade,
`git grep -nE 'v1\.[0-9]+\.[0-9]+' -- docs/mde examples/mde config/mde` and fix or remove
hard-coded versions.* (With `--`, a path that does not exist yet or any more is ignored, so the same command works before and after the SAN-1827 move.)

### 3.1 Align `@ag-ui/mastra` with upstream

Upstream v1.2.25 uses 2.1.1; MDE uses 2.1.0. Confirm whether the upstream updater brings it in with
SAN-1825. Keep it paired with the Mastra Core bump in PR #114, not mixed into the folder move.

## 4. What to look for in v1.2.25

From the visible part of the [release notes](https://github.com/CopilotKit/OpenBot/releases/tag/v1.2.25)
(read the full notes before starting):

| Release change | MDE effect to test |
| --- | --- |
| Pictures from **another website** in a Bot answer load only after **Show image**; pictures from OpenBot show at once | MDE listing photos from Supabase Storage or partner sites in Ask MDE cards. Check they show, or decide how trusted media is served (SAN-1768). |
| A Bot-built page or published component loads only a restricted set of scripts and styles, with no outside pictures or network calls | Any MDE sandboxed component or artifact dashboard that relied on outside assets. |
| Auto approval mode and a permission level per app action | Confirm no write tool (viewing request, future payment) becomes auto-approved by default. |
| `better-auth` to 1.7.30, other critical-library fixes | Sign-in, issuer + subject mapping, two-account Profile test (SAN-1719). |
| Recent conversations cached on the device; sign-out removes the copy | Shared-device privacy check for customer chats. |
| Artifact colours, deck and dashboard fixes | Artifact reports (SAN-1774) when enabled. |

## 5. Upgrade pipeline

```mermaid
flowchart TD
    S0["0. Record what is running: revision, digest, packages, tenant, last good deploy"] --> S1["1. Reconcile SAN-1809 history, or record supersession"]
    S1 --> S2["2. Run the existing updater for v1.2.25 source, then update the MDE pins together from the verified manifest"]
    S2 --> S2b["2b. Run scripts/mde-check-upgrade-pins.sh against that manifest"]
    S2b --> S3["3. Focused tests, frozen installs, lint, types, Docker builds, CI"]
    S3 --> S4["4. Old data test: restored dev snapshot, workflow resume, history replay"]
    S4 --> S5["5. Deploy Mastra then OpenBot to development, verify exact revisions"]
    S5 --> S6["6. Two-user journey: Laureles search, under COP 3M, refresh, resume, retry viewing"]
    S6 --> S7["7. Attach evidence to SAN-1825 and SAN-1826"]
    S7 --> S8["8. Only then: SAN-1827 moves and PR #114 Mastra bump, each separately"]
```

Rules carried from the epic's lessons: hold the **model constant** during dependency tests; keep
Mastra, PG and AG-UI pins together; separate tenant moves from version changes; record first-attempt
CI failures; check the *last restored message* so an empty replay cannot pass; save PR, merge
revision, CI link, Railway revision, versions, smoke result and rollback target together.

The folder-move slices that follow, and how they avoid the open PRs, are in the
[structure plan §6.3](openbot-structure-plan.md#63-order-of-work-around-open-prs).

## 6. The Mastra bump (PR #114)

Renovate proposes Core 1.91.0, PG 1.41.1 and CLI 1.44.1. Treat it as its own change.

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
| `examples/mde/README.md` (later `config/mde/README.md`) | Remove the "pinned to v1.2.14" text; link to the pin files instead. | With SAN-1825 |
| `docs/mde/README.md` | Done in this change: version sentence replaced by a pointer. | Now |

After every upgrade run `git grep -nE 'v1\.[0-9]+\.[0-9]+' -- docs/mde examples/mde config/mde` and fix or remove
hard-coded versions. The `--` makes git ignore a path that does not exist yet (or any more), so the
same command works before and after the SAN-1827 move.

## 9. Risks and what is not verified

- **Release notes:** only the visible part of the v1.2.25 notes was read. Read them in full first.
- **Not re-queried:** live Railway revisions and PR states come from Linear (18 December).
- **Updater:** `scripts/integrate-upstream.ts` and `upstream-upgrade.yml` were not inspected; confirm
  how they handle `@ag-ui/mastra` and the tenant Dockerfile digest.
- **Dockerfile digest:** the backend image is digest-pinned. Confirm the digest is the v1.2.22 manifest
  entry; the tenant README text about v1.2.14 suggests the notes lag the pin.
- **Historical rollout:** SAN-1809 (v1.2.12 on Railway) is unreconciled. Record the disposition; do
  not redeploy the old version.

## 10. References

- OpenBot: [releases](https://github.com/CopilotKit/OpenBot/releases) ·
  [upstream upgrades](https://github.com/CopilotKit/OpenBot/blob/main/docs/upstream-upgrades.md) ·
  [agent frameworks](https://github.com/CopilotKit/OpenBot/blob/main/docs/agent-frameworks.md) ·
  [agent-mastra](https://github.com/CopilotKit/OpenBot/tree/main/agent-mastra)
- MDE: [deployment](../deployment.md) · [Railway](../railway.md) · [Mastra plan](../mastra-plan.md) ·
  [structure plan](openbot-structure-plan.md)
- Linear: [SAN-1826](https://linear.app/amo100/issue/SAN-1826) · [SAN-1825](https://linear.app/amo100/issue/SAN-1825) ·
  [SAN-1827](https://linear.app/amo100/issue/SAN-1827)
