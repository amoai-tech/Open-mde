# MDE delivery plan review — a simpler, faster path

[Back to platform hub](README.md) · [MDE index](../README.md) · Reviewed 18 December 2026: [plan.md](../plan.md), [prd.md](../prd.md), [development.md](../development.md) · Companion to the [verified audit](data-and-agent-audit.md)

This page reviews the three planning documents and asks one question: **is there a shorter route to a working product?** It proposes changes. It does not change Linear, scope or process. Those need the project owner's recorded direction (`AGENTS.md`).

## 1. Short answer

Yes. The product plan is sound: one Ask MDE, native OpenBot first, Rentals first. The slow parts are how the work is cut up and how long it stays open.

| # | Finding | Evidence | Proposed change |
| --- | --- | --- | --- |
| 1 | Work stays open too long. | 22 PRs open on 18 Dec; the oldest opened on 29 Nov. Six docs PRs (#5, #8, #46, #59, #83, #84) date from 29 Nov to 8 Dec. #78 conflicts and was last touched 10 Dec. Of the last 100 closed PRs, 84 merged, so merging works. | Cut PRs to one small slice each, small enough for one sitting and one review; merge or close docs PRs within days (section 3). |
| 2 | The moves in SAN-1827 would collide with open work. | Open PRs #78, #99, #108, #87, #95 and #64 edit `agent-mastra/src/mastra`, `examples/mde/rentals` or `examples/mde` files. SAN-1827 moves exactly those paths. | Coordinate overlapping PRs and select order using section 4. |
| 3 | The first real proof waits on a supervisor it may not need. | SAN-1762 (find apartments) is blocked by SAN-1742 (supervisor and specialist agents), which waits on SAN-1780 (identity). One agent with ten skills and two read tools already exists in code. | Split SAN-1762: read-only search first, writes after identity (section 5). |
| 4 | Facts that change weekly are written into documents meant to stay stable. | `plan.md` and `prd.md` say the pin is v1.2.7 (it is v1.2.22). They disagree with each other on Mastra: `prd.md` says Core 1.87.0, `plan.md` says 1.89.0, the manifest says 1.89.0. | Keep versions in one place (the Dockerfile and manifest) and link to it (section 6). Fixed in this PR, including the tenant README pointer. |
| 5 | The plan is long and has more steps than a first release needs. | `plan.md` has 14 sections and 12 labelled steps (A to L) across about 11 workstreams. The first journey needs a few of them. | Show the shortest path on one page (section 2). |

## 2. The shortest path to the first real journey

The first milestone is already defined in the PRD: a renter finds a home, asks for a viewing, and a broker sees it. This is the thinnest end-to-end slice, sometimes called a walking skeleton: build one working path through every layer first, then widen it.

```mermaid
flowchart LR
  A["Upgrade pin<br/>SAN-1825"] --> B["Read-only search<br/>one agent, two tools"]
  B --> C["Identity proof<br/>SAN-1780 two-user test"]
  C --> D["Viewing request tool<br/>SAN-1782, asks first"]
  D --> E["Broker sees it<br/>SAN-1728"]
  B -.-> F["Layer on later:<br/>map, compare, saved places"]
  E -.-> G["Events, venues, dashboards,<br/>trips, vectors, WhatsApp"]
  H["Structure move SAN-1827<br/>conditional order"] -.-> G
```

Solid arrows are the critical path. Dotted arrows can start any time they do not touch the same files.

What each step proves:

| Step | Proof that it works | Already in place |
| --- | --- | --- |
| Read-only search | A signed-in person asks in plain words and gets real listings with correct prices | `searchRentals`, `getRentalDetails`, `search_rentals` (verified in code); agent type is opt-in per environment (audit F5), so confirm it on the target |
| Identity proof | Two users, each sees only their own records; replay is rejected | SAN-1780 in progress (PR #99) |
| Viewing request | The write runs once, retries return the same receipt, the person is asked before it runs | `request_viewing` in SQL (verified in code); no tool calls it yet; PR #108 |
| Broker sees it | The assigned broker, and only that broker, sees the lead | Schema exists; broker screen is SAN-1728 (CRM) |

## 3. Process: smaller changes, merged sooner

The research agrees on this point.

- **Small batches.** DORA (the long-running software delivery research programme) finds that small batches predict better delivery and organisational performance. It says a batch that takes longer than a week to complete and check is too big, and that AI makes this more important: "large changes are difficult to review, test, and integrate safely." [DORA: working in small batches](https://dora.dev/capabilities/working-in-small-batches/)
- **Short branches.** Teams do better with three or fewer active branches, merging at least once a day, and no code freezes. Heavy, slow review makes people batch up changes, which makes review slower still. [DORA: trunk-based development](https://dora.dev/capabilities/trunk-based-development/)
- **Dark launch.** Check unfinished work into main behind a switch so it never waits on a long branch. Use a dedicated feature flag for unfinished capabilities. `MDE_ASK_MDE_AGENT_TYPE` is a deployment selector for the agent harness (built-in or managed), not a general dark-launch switch, so keep its managed-runtime enablement and readiness checks as they are.

How `development.md` reads against this:

| Today | Effect | Proposal |
| --- | --- | --- |
| One primary PR per deliverable, plus scope notes in the PR | Good for avoiding duplicate work. A deliverable that spans several days grows into a long-lived PR. | Keep the rule, but slice each deliverable into small PRs, each small enough for one sitting and one review. Track the slices under the same Linear task. |
| Several people may work on one PR | Fine, but it keeps PRs open longer. | Prefer one author per slice; join in review. |
| Humans merge; agents never merge | Correct and unchanged. The limit is human review time. | Keep PRs small enough to review in one sitting. Review the oldest first. |
| Docs PRs wait beside code PRs | Six docs PRs are 10 to 19 days old. | Merge a docs PR within a few days or close it with a note. Stale plans cost more than imperfect ones. |

Measure two numbers weekly: how many PRs are open, and the age of the oldest. Both are visible on GitHub today.

## 4. Sequencing the structure move (SAN-1827)

Prepare SAN-1827 on the verified current version while SAN-1825 checks security urgency and prepares the existing updater. Test both the current-version structure and v1.2.25 on the new structure in isolated worktrees. Prefer structure first only if both pass without delaying security fixes; otherwise upgrade existing paths first, then rebase the move. Record decision and rollback evidence in SAN-1826. Separate implementation changes. Linear recorded SAN-1825 as blocking SAN-1827 at the audit; structure-first requires recorded owner direction to remove that edge. Otherwise retain it and upgrade existing paths first.

Coordinate actual overlapping PRs, not unrelated work. Keep reversible slices in the primary implementation PR.

## 5. Use the simplest agent design that passes

Anthropic's guidance on building agents is to find "the simplest solution possible, and only increase complexity when needed", which may mean not building a multi-agent system at all. [Building effective agents](https://www.anthropic.com/research/building-effective-agents) MDE's own rule is one Ask MDE with ten skills.

- **SAN-1742 (supervisor plus specialists)** adds cost, latency and more things to test. Gate it on evidence: build the versioned bilingual test set (SAN-1766) and add specialists only for the skills where one agent with tools measurably fails.
- **SAN-1762 split** (proposal for the owner, since Linear owns dependencies): (a) read-only rental search through the existing agent; (b) viewing and other writes after SAN-1780. Search shows public listings through the `mde_rental_reader` role, so it does not need the customer identity bridge. Confirm this against SAN-1780's threat model before relying on it.
- **Embeddings (SAN-1765, 1806, 1814)** stay after structured search. About 45 listings do not need an index. See audit section 6.

## 6. Documents: one home for each fact

| Kind of fact | Where it lives | Rule |
| --- | --- | --- |
| Versions and pins | `examples/mde/Dockerfile`, `backend-images.env`, `agent-mastra/package.json` | Other docs link to these and say "see the file". A dated value is allowed only in a dated audit. |
| Task status and dependencies | Linear | Docs name the task, never its status. |
| Requirements | `prd.md` | No versions, PR numbers or status. |
| Delivery steps | `plan.md` | Keep to the critical path; move the full history to Linear. |
| Dated findings | `platform/data-and-agent-audit.md` and this page | Date them; replace rather than append. |

Not proposed: a script that fails CI when docs and pins disagree. Removing the duplicates achieves the same with no code to maintain.

## 7. What changed in this PR, and what did not

Changed (stale facts only, no scope change):

- `plan.md`: OpenBot row and step A/B now say main pins v1.2.22 and point to the upgrade plan.
- `prd.md`: target version, Phase A and the Mastra version note now match the manifest (Core 1.89.0, CLI 1.43.0).
- Links to this review from the three planning documents' hubs.

Not changed, for the owner to decide:

- Launch scope. The PRD lists map and compare among the first-release blockers. Moving them to "supporting" would shorten the first release; the trade-off is a thinner first demo.
- Linear dependencies (SAN-1762/1742) and the `development.md` rules above.
- Merging or closing the older docs PRs.

## 8. Limits

- No time estimates are given. The bottlenecks are review capacity and file conflicts, not typing.
- PR counts and ages come from the GitHub API on 18 Dec. Linear was not re-read for this page.
- The claim that read-only search can ship before SAN-1780 is a design judgment, not a tested fact.
- Nothing here was run against Railway, Supabase or a browser.
