# Contributing to OpenBot

Thanks for helping. Open a pull request against `main` from your fork, and say in its description
what it changes and why.

## Don't break the API or the database

**Before you change anything under `api/`, an app's requests, a database change or
`release-policy.json`, read [docs/api-and-migrations.md](docs/api-and-migrations.md). Not
optional.** OpenBot is live. Anything a released app uses keeps working for 12 months, and a
migration never breaks a running server. CI enforces most of it; the page says what and how.

## The release note goes in the description, not in CHANGELOG.md

`CHANGELOG.md` is written by the release, and by nothing else. Your pull request's description
carries its note, under `## Changelog` (the template has the heading): what a deployment does
differently afterwards, for the person deciding whether to upgrade, each line under a bold heading
on a line of its own, the way `CHANGELOG.md` groups them. Write `none` when nobody running OpenBot
would notice. Preparing a release collects the notes of every pull request it ships into its section
of `CHANGELOG.md`.

```md
## Changelog

**API.**

- **Added: reading an app with its actions in a body.** What changes for a deployment.
```

CI's `release note` check fails an ordinary pull request that changes `CHANGELOG.md` (verified upstream imports and release-generated PRs are exceptions), has no note, or
deprecates part of the API without naming it in the note with its sunset. It reads the description
at the end of the run, so an edit made while CI runs counts; after the run, a maintainer re-runs it
for a pull request from a fork, and a branch of this repository's re-runs on its own when the
description is edited. Nothing needs to be pushed. A note can still be corrected after the pull
request merges, by editing its description before the release is prepared.

## How CI runs on your pull request

- **A maintainer approves it first.** CI on a pull request from an outside contributor waits for a
  maintainer to approve it before it runs.
- **It runs on GitHub's standard runners, one contributor run at a time.** Runs from forks share one
  queue, so yours may wait for another contributor's to finish.
- **It may be paused when the team needs the runners.** If CopilotKit's own CI is waiting for a
  runner, contributor runs in progress are stopped and a comment on your pull request says so. Your
  CI re-runs on its own once the runners are free. Nothing is needed from you, and a pause says
  nothing about your change.
- **A new push starts a new run.** If you push again while a run is waiting, the newer commit is
  the one that gets checked.
- **It merges through a merge queue.** Once it is approved and CI passes, a maintainer adds it to
  `main`'s merge queue, which checks it once more on top of `main` and the pull requests queued
  ahead of it, and merges it when that passes. A check that already passed on the tree it would
  test is not run again; the rest run on only what changed since. You never need to update your branch from `main` for it
  to merge.

Locally, `bun install` and then `bun test` runs the suite, `bun run lint` and `bun run format:check`
run the linters, and `bun run typecheck` checks the types.

### Hosted MDE development CI

Routine MDE pull requests retain the core Bun suite, API compatibility, Chromium,
format/lint/type checks, the branded MDE image, and workflow security checks.
The complete PR diff determines whether native mobile and other automatic jobs
are relevant. Windows/macOS startup, desktop setup browser (including targeted
tests), and all 13 Python agent harness jobs are certification-only, like WebKit.
The shared Compose configuration check and Mastra coverage remain automatic.
WebKit execution (including targeted WebKit tests) is disabled on automatic PR,
merge-group and main-push runs. Manually dispatch CI or use the full release
workflow to run the existing Chromium/WebKit shards. Routine CI retains the
standalone Chromium job; the mixed-engine shards are deferred to certification.
Changed app browser test files still run in Chromium, even when app code
or CI configuration changes in the same pull request.
Native Rust changes retain the separate Desktop core workflow.

Automatic component Docker checks retain Mastra, LangGraph TypeScript,
LangGraph AG-UI, Google ADK, Claude SDK (native Claude-plan dependency)
and OpenAI Agents. The other 9 published agent images are
checked on explicitly labelled `full-ci` PRs, manual CI and actual releases,
not routine main pushes or merge groups. Their caches may expire between
certifications and breakage can first surface there. The deferred list is
validated against the full published-image manifest; publishing is unchanged.
Actual releases run full CI rather than reusing reduced main CI.
Model Lock uses the same deferred list for ordinary PRs; a full-ci PR or
manual Model Lock dispatch on main checks all supported locked engines.
A changed deferred engine lock record also selects that engine automatically.

Apply the `full-ci` PR label before the next push/reopen, or manually dispatch CI
on the desired branch, to request comprehensive compatibility checks. Label
changes alone do not restart required CI. Changes to CI inputs always require
full validation of automatic checks before merge. WebKit, desktop startup and
Python harness tests remain opt-in via manual CI or full release calls, even on
a `full-ci` PR. No test files are deleted.

Native Windows/macOS signing regression jobs and native release upgrade tests
are opt-in on PRs: apply `desktop-certification` or `full-ci` before the next
push/reopen on an applicable native PR, or dispatch the respective workflow
manually. Windows signing retains its explicit signing-label trigger. Native upgrade nightly
coverage, protected signing and release dispatches are unchanged.
