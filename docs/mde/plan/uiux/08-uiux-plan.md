# MDE OpenBot UI — Consolidated Implementation Plan (08)

> **Status:** audit and planning artifact. No source code, Linear issue, pull request, deployment or
> production record was changed to produce it.
> **Date:** 2 December 2026, America/Bogota.
> **Baseline:** `origin/main` at **`63309362`** ("Merge pull request #43 from
> amoai-tech/san-1791/discover-recipient").
> **Owner of this document:** the three UI epics — SAN-1798 (Customer discovery), SAN-1801
> (Business workspaces) and SAN-1802 (Mobile, recovery and accessibility). Read-only audit performed at the
> request of the repository owner.
> **December 4 status correction:** SAN-1798, SAN-1727 and SAN-1721 are In Progress after the planning PRs merged; actual 15-row UI acceptance remains outstanding. Use the [current dependency register](../../roadmap.md) and live Linear for scheduling; the 37-issue table and 36/100 score below remain dated December 2 evidence, not a refreshed readiness score.
> **Supersedes nothing.** It is the missing consolidated layer above the existing per-task plans and
> above `docs/mde/user-experience.md`; it does not replace either.

---

## 0. How to read this

This document does five things, in this order:

1. **Proves what exists.** A verified baseline taken from code, git, GitHub and Linear, with the
   exact commands and revisions in §2.
2. **Scores the epic honestly.** One readiness number with its arithmetic shown, not a vibe.
3. **Audits all 37 issues.** One tracker row each (§5), one verdict each (§8), and a defect register
   that separates *verified* from *suspected* (§9).
4. **Corrects the plan where it is wrong.** Eight issues need real correction; the rest are already
   implementation-ready and are only re-sequenced (§12).
5. **Sequences safe parallel work.** Lanes, file ownership, merge order, join points and the next
   five executable tasks (§13, §16).

**What this document is not.** It is not a second product specification
(`docs/mde/user-experience.md` owns screen behaviour), not a second task plan (each Linear issue
owns its numbered phases), and not evidence that any unproven behaviour works. Where this document
and a Linear issue disagree, the issue's own verified evidence wins until it is corrected.

**Vocabulary used throughout.**

| Term | Meaning here |
| --- | --- |
| **Native** | React/Vite code in `app/`, drawn from semantic tokens; no model involved. |
| **A2UI catalog** | `OPENBOT_UI` in `app/src/lib/copilot/a2ui.ts`: what a Bot may draw *inside a reply*. |
| **Gallery tool** | A granted frontend tool in `app/src/components/gallery/*` with a `GALLERY` export; a separate per-Bot grant path. |
| **Deterministic first paint** | The page renders real server data with no model call. |
| **Receipt** | A persisted server-side outcome, keyed by an idempotency key, readable afterwards. |

---

## 1. Executive summary

### 1.1 Where the UI epic actually stands

The **shell is real and merged**; the **discovery product is not built**.

- The native workspace, one composer, role-aware navigation and the Discover homepage with six
  editable starters exist on `main`, are covered by focused and real-browser fixtures, and are
  deployed to the development environment at an earlier revision.
- PR **#43** (`SAN-1791`, "Send Discover Questions to Ask MDE and Prevent Duplicate Starts") merged
  **three minutes before this audit** at `18:18:17Z`, on top of `63309362`. Ordinary Discover
  questions now resolve the unique caller-visible `ask-mde` bot and reuse the native
  `useStartChannel` create flow, including same-key recovery for an uncertain create.
- The **first vertical — rentals cards → filters → compare → map → details → viewing — has no
  implementation**. There is no MDE customer domain route in the checkout at all: `app/src/routes`
  contains the OpenBot workspace (`_authed/_app/*`), admin, sign-in and invitations, and nothing
  named rentals, restaurants, events or trips.
- Consequently every UI issue from SAN-1792 onward is **design-complete and code-empty**. Their
  Linear descriptions are unusually good; their acceptance tables are uniformly `Pending`.

**Epic structure (2 December 2026).** The single 37-issue epic was split into three, because
ownership, priority and evidence were competing in one list. The split changed no status, no
evidence and no child's scope; it re-parented three containers and two issues and created two epics.

| Epic | Owns | Children (containers in brackets) |
| --- | --- | --- |
| **SAN-1798 · Customer discovery** | Discover, Ask MDE entry, shell and navigation, five templates, cards, filters, compare, map, detail workspace, saved places, customer domains | [SAN-1771] 1743, 1725, 1727, 1729, 1730, 1731, 1732, 1739, 1744, 1745 · [SAN-1723] 1776, 1768, 1785, 1792 · [SAN-1722] 1778, 1790 · [SAN-1725] 1793, 1794 · 1795 |
| **SAN-1801 · Business workspaces** | Broker, organizer, partner, My MDE and admin, identity, artifacts, memory and routines | [SAN-1772] 1726, 1728, 1770, 1773 · 1719, 1736, 1737, 1774 |
| **SAN-1802 · Mobile, recovery and accessibility** | 390/320px behaviour, Stop/Retry/refresh, WCAG 2.2 AA, two-user isolation, deployed acceptance — continuous engineering that verifies the other two rings | 1796, 1797 |

SAN-1767 stays under its Mastra epic, SAN-1800. The readiness score below is **programme-level**; it
must not be read as any one epic's score, and the three epics are not averaged together.

### 1.2 Readiness score

**UI epic delivery readiness: 36 / 100.**

The number is the weighted sum below. It answers one question only: *how much of the polished
customer discovery journey described by SAN-1798 is proven working today?* It is not a code-quality
score, not a velocity estimate, and not a launch score.

| Dimension | Weight | Score | Basis for the score | Contribution |
| --- | --- | --- | --- | --- |
| Native shell, composer, responsive panel | 15 | 0.60 | PR #42 merged and deployed; 134 focused + 22 browser fixtures at that revision; **no signed-in two-user proof** | 9.0 |
| Discover homepage and Ask MDE recipient | 12 | 0.75 | PR #43 merged at `63309362`; 170 executed tests on the final candidate; **no hosted signed-in acceptance** | 9.0 |
| A2UI catalog and automatic visual replies | 12 | 0.65 | Catalog test passes (65 standard + `Breakdown`); visual-by-default policy merged; **no live `render_ui` trace from an ordinary prompt** | 7.8 |
| Discovery cards and shared result contract | 10 | 0.15 | Card presentations planned; no shared record contract; no card component for MDE | 1.5 |
| Filters, compare, save | 10 | 0.05 | Planning only | 0.5 |
| Maps, detail workspace, mobile | 15 | 0.05 | `Map` deliberately excluded from the catalog; no adapter; no layout | 0.75 |
| Progress, Stop/Retry, recovery | 6 | 0.30 | Native Stop/Retry and stream state exist; MDE journey unproven | 1.8 |
| Five reusable templates | 8 | 0.25 | Catalog and theme exist; zero of five compositions built | 2.0 |
| Identity, Mastra tools, canonical data | 8 | 0.25 | Owner tasks in progress (SAN-1719/1720/1762); no tool trace yet | 2.0 |
| Verification and deployment proof | 4 | 0.35 | Exact-revision CI green through `76d547c3`; deployed revision trails `main`; no authenticated journey | 1.4 |
| **Total** | **100** | — | — | **35.75 → 36** |

**Reading the score.** 36 is a *foundation* score. The shell, the entry point and the renderer policy
account for 25.8 of the 36 points; the entire discovery experience accounts for 3.55. Nothing in the
score is inflated by design documents, merged planning PRs or CI alone.

**Objective companion metric.** Weighted scores invite argument; a count does not. **0 of the 15
requirements in §5.3 pass end to end.** When the score and the count disagree, the count wins.

### 1.3 The four things that change the plan

1. **`Map` is not a component you can turn on.** `OPENBOT_UI` omits it because the SDK's Map needs
   `maplibre-gl`, which OpenBot does not ship. Any task that assumes A2UI `Map` is a configuration
   flag is wrong; the map is a native Google Maps adapter owned by SAN-1785, exactly as that issue
   already says.
2. **"Done" in Linear does not mean delivered.** Three issues are Done at 60–65% evidence, and
   **SAN-1771 (the discovery epic) is Done while all ten of its children are Backlog and none is
   built** (the furthest two are SAN-1743 at 45% and SAN-1725 at 10% evidence; the rest are at 0–5%).
   That single inconsistency will mislead any agent that trusts the epic's status.
3. **Detail is a panel, not a dialog.** The repository's own layout rule is *screens, not dialogs*,
   and `DetailPanel` already implements "beside the main pane, or a sheet on narrow windows", with
   the open state owned by a search parameter. Three UI tasks propose hand-rolled sheets/modals; they
   must reuse `DetailPanel` instead.
4. **The local checkout cannot be trusted as the baseline.** `/home/sk/mde-open` is **387 commits
   behind** `origin/main` and carries untracked copies of tracked documentation. Work must start from
   a worktree pinned to `origin/main` (§13.2).

### 1.4 What to do next, in one sentence

Build **one** deterministic rentals slice — shared record contract → three card presentations →
filters → compare → map adapter → detail panel — behind the already-merged shell, and prove it with
two real signed-in users, before touching any second domain.

---

## 2. Evidence ledger

Everything in this document is traceable to one of the rows below. Anything not listed here is
labelled *unverified*.

### 2.1 Commands actually run (2 December 2026, `/home/sk/mde-open` and the new worktree)

| Check | Result |
| --- | --- |
| `git rev-parse HEAD` (local checkout) | `4a790c8419ac8e67e17c02364c560ec91b34bda2` |
| `git fetch origin --prune` | fetched; `origin/san-1799/open-code-review` advanced `bce14422..5d5c486f` |
| `git log -1 --oneline origin/main` | `63309362 Merge pull request #43 from amoai-tech/san-1791/discover-recipient` |
| `git rev-list --left-right --count origin/main...HEAD` | `387 0` — local main is **387 behind**, 0 ahead |
| `git worktree list` | 35 worktrees under `/home/sk/mde-open-wt/`; none named `san-1798-*` before this audit |
| `bun --version` | `1.4.0` at `~/.bun/bin/bun`; **not on `PATH`** for a non-login shell |
| `package.json` → `packageManager` | `bun@1.4.3` (see D-03) |
| `gh run list -R amoai-tech/Open-mde --branch main --limit 8` | latest eight all `success`, head `76d547c30f50…` (CI watch, Contributor CI, Publish release, security / zizmor) |
| `gh pr view 43 -R amoai-tech/Open-mde` | `MERGED`, `mergedAt 2026-12-02T18:18:17Z`, branch `san-1791/discover-recipient` |
| `gh pr view 43` (no `-R`) | resolves to **GitHub upstream `CopilotKit/OpenBot`**, a closed, unrelated PR (see D-01) |
| `git cat-file -e origin/main:docs/mde/user-experience.md` | EXISTS |
| `git ls-tree origin/main docs/mde/plan` | **absent** — no tracked plan directory before this change |

### 2.2 Sources read

| Source | What was taken from it |
| --- | --- |
| `AGENTS.md`, `CLAUDE.md` | Identity architecture, prelaunch policy, no-business-gates rule, security invariants |
| `docs/app-guidelines.md` | One color scheme, tokens only, no `dark:` overrides, copies generated from `tokens/` |
| `docs/design-system.md` | Surface levels, shadcn compatibility, shadow/token rules |
| `.claude/skills/openbot-screen-layout/SKILL.md` | `PageShell`/`PageSection`/`PageRows`/`Item`, *screens not dialogs*, rhythm table |
| `.claude/skills/openbot/SKILL.md`, `copilotkit/SKILL.md`, `linear-task/SKILL.md` | Reuse-first routing, catalog caution, issue-plan shape |
| `app/src/lib/copilot/a2ui.ts` | `OPENBOT_UI`, omissions, overrides, `Breakdown`, theme tokens |
| `app/src/lib/copilot/generative-ui.ts` | Sandboxed-iframe design skill, honesty-about-data rule |
| `app/src/lib/copilot/gallery-registry.ts` | Gallery tool registration, grant path, `reads` contract |
| `app/tests/a2ui.test.tsx` | Asserts 65 standard components, four omissions, `Breakdown`, overrides |
| `app/package.json`, root `package.json` | CopilotKit `1.88.0`, AG-UI `1.0.2`, React `19.2`, Vite `7`, TanStack Router/Query, Playwright Core `1.62.1` |
| `app/src/components/layout/detail-panel.tsx` | Detail beside the pane, sheet on narrow windows, open state from a search parameter |
| `docs/mde/user-experience.md` (origin/main) | Screen register, shared states, journeys, wizard patterns |
| Linear API | 37 UI-OPEN issues, 35 CopilotKit-open issues, descriptions of the core 6, SAN-1798, SAN-1723, SAN-1785, SAN-1792 |
| GitHub API | PR #43 body and evidence, main CI status, remotes |

### 2.3 Documentation checks

| Reference | Verified statement | Consequence for this plan |
| --- | --- | --- |
| <https://docs.copilotkit.ai/generative-ui/components> | "implements A2UI 1.0 … Upstream still calls 1.0 a candidate, and the API of this feature can change." | Treat generative UI as **experimental**; pin `1.88.0`; never write against "latest docs" without checking installed exports |
| <https://docs.copilotkit.ai/generative-ui/components/standard-catalog> | Documents the same component families the installed build exposes, including `EntityCard`, `FollowUp`, `ImageGrid`, `SegmentedControl`, `PulseIndicator`, `Map`, `Favicon`, `LinkCard`, `Citation` | The epic's per-screen component names are **real**, not invented; only `Map`/`Favicon`/`LinkCard`/`Citation` are withheld by OpenBot |
| Installed `@copilotkit/shared@1.88.0` | Standard component source lists the same names; repository test asserts 65 after omission | The catalog matrix in §6 is grounded in installed code, not docs alone |

### 2.4 Not verified — and therefore not claimed

- No browser, Playwright run, screenshot or Chrome DevTools session was performed. The development
  URL was **not** opened.
- No authenticated session, no Supabase query, no Railway inspection.
- No test suite was run in this audit. The checkout is 387 commits behind and installing a workspace
  is not a read-only operation; the test evidence quoted is the evidence **recorded on the PRs**, not
  a re-run.
- `docs/mde/user-experience.md` was read from `origin/main`; the local checkout does not contain it.
- No Linear status, label, description, dependency or assignment was modified.
- *(Amended 2 December 2026.)* The database **was** subsequently read through the MDE connector;
  see §2.5. The earlier statement stands for the audit window it describes.

### 2.5 Live database verification (2 December 2026)

Read-only, through `mcp__supabase_mde_open__*` against project `gczueoawsjyockieqqqg`. No row was
written.

| Check | Actual |
| --- | --- |
| Public tables | 12, every one with RLS enabled |
| Inventory | 45 apartments · 14 neighborhoods · 500 listing images · 2 profiles · 10 partners · 10 partner members · 8 user roles |
| Transactions | 0 leads · 0 showings · 0 idempotency keys |
| Policies | 10 of 12 tables have at least one policy |
| Tables with **no** policy | `landlord_profiles`, `rental_listing_sources` |
| Table grants | Those two, and `apartments`, are granted to **`postgres` only** — no `anon` or `authenticated` grant appears in `role_table_grants` |
| Storage | One bucket, `listing-photos`, **private** |
| Functions in `public` | `mde_neighborhood_updated_at`, `rls_auto_enable` only |
| Functions in `mde_private` | `search_rentals`, `ensure_profile`, `business_actor_id`, `audit_user_role`, `prevent_role_history_removal` |

**What this corrects in the outside review.** Its counts (45/14/500/12/0/0) and "no viewing RPC" were
right. Its "private rental search function exists" was right too — but the function is
`mde_private.search_rentals`, not a `public` one; `public` has no search function at all. The two
policy-less tables are consistent with server-only access, as the review suspected: they are granted
to `postgres` alone, so adding broad policies would be the defect, not the fix.

**The customer search contract, read from the live function.** `mde_private.search_rentals(
p_neighborhood_slug, p_max_monthly, p_currency default 'COP', p_min_bedrooms, p_furnished,
p_limit default 20)` is `SECURITY INVOKER`, `STABLE`, with `search_path = ''`. It validates its own
arguments (limit 1–50, ISO-4217 currency, slug shape, non-negative amount) and raises `22023` rather
than returning a wrong answer. It returns:

`id, title, description, neighborhood, city, bedrooms, bathrooms, size_sqm, furnished,
price_monthly, currency, amenities, pet_friendly, latitude, longitude, source_url, image_paths`

Three differences from `public.apartments` matter for the UI contract, and none were in the earlier
plan: the function returns `neighborhood`/`city` as **text** (not a neighborhood id), `image_paths`
as **storage paths into a private bucket** (not URLs), and **no `updated_at`** — so a record version
cannot be derived from it today.

**Data quality observed in three rows.** A placeholder neighbourhood ("Location pending
verification") is stored as if it were a name; two distinct listings can share an identical title; and
null price, size and coordinates are common. Each of these is why the contract treats unknown as
unknown and identity as the record id, never the title or the position.

---

## 3. Verified baseline

### 3.1 The renderer, exactly as shipped

`app/src/lib/copilot/a2ui.ts` defines one catalog and one theme:

```ts
export const OPENBOT_UI = createGenerativeUI({
  id: "openbot/ui@1",
  extends: [standardUI.omit(["Map", "Favicon", "LinkCard", "Citation"])],
  overrides: { Code, Markdown, TextField },
  components: { Breakdown },
});
```

| Fact | Evidence | Consequence |
| --- | --- | --- |
| 65 standard components are exposed, plus native `Breakdown` | `app/tests/a2ui.test.tsx` asserts `expected` has length 65 and the key set equals `expected + Breakdown` | Component counts quoted in issues are correct |
| `Map` is omitted **because `maplibre-gl` is not shipped** | Source comment in `a2ui.ts` | Re-enabling it would render a place *list* under a map promise. Do not re-enable. |
| `Favicon`, `LinkCard`, `Citation` are omitted because they call **Google's favicon service** | Source comment | A privacy decision, not a missing feature. SAN-1768 must use validated `Link` + app-hosted media. |
| `Code` and `Markdown` are overridden by OpenBot renderers | `a2ui-markdown.tsx` | Interface code/prose matches transcript typography |
| `TextField` writes numbers as numbers | `a2ui-text-field.tsx` + budget test | A Bot's computed total adds instead of concatenating strings |
| `Breakdown` is OpenBot's own component | `a2ui-breakdown.tsx` | Cost breakdowns in ticketing/itineraries have a native owner |
| Theme is expressed in OpenBot tokens by reference | `OPENBOT_UI_THEME` | Light/dark follow `.dark`; no second palette |
| The catalog is only sent when the capability is enabled | `generativeUiProviderOptions(enabled)` | A disabled deployment draws no generative surface; the server refuses the tool too |

**Hard rule derived from this:** there is exactly one A2UI catalog, one provider and one renderer. No
UI task may add a second one, a parallel component registry, or a "MDE renderer".

### 3.2 The gallery tools, exactly as shipped

Fifteen frontend tools export `GALLERY` and are granted per Bot, separate from the A2UI catalog:

| Kind | Tool names |
| --- | --- |
| Cards / narrative | `showRecord`, `showNotice`, `showQuote`, `showActivityReport`, `showChecklist` |
| Data | `showTable`, `showMetrics`, `showProgress` |
| Charts | `showBarChart`, `showLineChart`, `showAreaChart`, `showPieChart` |
| Decisions (suspend the run) | `askForm`, `askChoice`, `askApproval` |

These are **not** interchangeable with A2UI components. A gallery tool is a granted capability with
its own schema, preview and `reads` contract; an A2UI component is a declarative primitive the model
composes inside `render_ui`. Mixing the two in a task description is a real source of confusion and is
called out in §9.

### 3.3 Routes that exist

`app/src/routes` contains: `_authed/_app/*` (conversations, bots, skills, connections, memory,
routines, teams, capabilities, apps, browser), `_authed/admin/*` (people, permissions, providers,
teams, audit, playground, credentials, computers, boundaries), plus `sign.tsx`,
`accept-invite.tsx`, `connecting.tsx`, `desktop-return.tsx`.

**There is no `rentals`, `restaurants`, `events`, `trips`, `saved` or `compare` route.** Any sentence
in a task of the form "the rentals page shows…" describes something to build, not something that
exists.

### 3.4 Detail is a panel, not a dialog

`app/src/components/layout/detail-panel.tsx` is the native owner of "show a selected record beside the
main pane":

- beside the main pane when `room >= detailWidth + MIN_MAIN_WIDTH` (400 + 400), else a **sheet**;
- the open/closed state belongs to the **caller**, "in practice a search parameter, so opening a
  detail is a real navigation: it survives a reload, it can be linked to, and Back closes it";
- the sheet repeats anything waiting on the person (an approval) so a narrow window cannot hide it.

**Consequence:** SAN-1778 and SAN-1797 must compose this component and put the selected record in the
URL. They must not build a second sheet, a modal, or local-only selection state.

### 3.5 Design and layout constraints that bind every wireframe

| Constraint | Source | Applied in §14 |
| --- | --- | --- |
| Only semantic tokens; no hex, `rgb()`, `oklch()` or Tailwind palette classes | `docs/app-guidelines.md` | Wireframes annotate tokens, never colors |
| No `dark:` color overrides; a token carries both values | `docs/app-guidelines.md` | Every screen specified once for both themes |
| Configuration screens use `PageShell` → `PageSection` → `PageRows` → `Item` | `openbot-screen-layout` | Dashboards/settings; discovery canvases are a *declared* deviation |
| A dialog only where explicitly requested; otherwise a screen | `openbot-screen-layout` | Detail = `DetailPanel`; wizards = routes |
| Text scale is 15/16 of Tailwind's; never hardcode pixel constants | `openbot-screen-layout` | Measured, not assumed, responsive behaviour |
| Surface order frame < panel < card; neighbors never match | `docs/design-system.md` | `sidebar` / `background` / `card` / `popover` |

---

## 4. Linear inventory and de-duplication

### 4.1 Counts

| Query | Issues returned |
| --- | --- |
| Label `UI-OPEN`, team SAN | **37** |
| Label `CopilotKit-open`, team SAN | **35** |
| Union | **37** |
| In both labels | 35 |
| UI-OPEN only | 2 — **SAN-1719** (shared login), **SAN-1737** (connections/memory) |
| CopilotKit-open only | 0 |

The prompt's "37 UI-OPEN tasks" is correct at audit time. Auditing "both labels" adds exactly two
issues beyond the UI-OPEN set, and both are cross-track dependencies rather than UI
implementations. No issue appears twice under a different key.

**Later the same day** the single epic was split into three (§1.1), so the label now returns **39**
issues: the 37 audited here plus **SAN-1801** and **SAN-1802**.

### 4.2 Related issues outside the labels

These are not UI-OPEN but gate or serve it. They are tracked here so no lane waits on an unknown.

| Issue | Why it matters to this epic | Current state |
| --- | --- | --- |
| SAN-1786, SAN-1787, SAN-1788, SAN-1789 | The four map children: visible-area search, nearby, routes/travel time, Places details/attribution | Not in either label; advanced map scope. All depend on SAN-1785's adapter contract. |
| SAN-1762 | Real Supabase rentals + viewing tools for Ask MDE | Backlog / integration owner |
| SAN-1766 | Authenticated QA harness and real agent evaluation | Backlog; **the gate for every 80–100% claim** |
| SAN-1780 | Proves Ask MDE knows which customer is signed in | Identity proof |
| SAN-1720 | Native Mastra adapter to Ask MDE | In progress in a worktree |
| SAN-1760 | Identity mapping Google/Better Auth → MDE profiles | Aligns with `AGENTS.md`; older tasks assuming a different auth architecture must defer to it |
| SAN-1759, SAN-1761, SAN-1777 | Rentals inventory, neighborhoods, import | Canonical data availability for the first vertical |
| SAN-1779 | Customer reads own viewings | Read-back for the viewing receipt |

### 4.3 Status distribution (as returned by Linear at audit time)

| Status | Count | Issues |
| --- | --- | --- |
| Done | 4 | SAN-1722, SAN-1790, SAN-1776, SAN-1771 (epic) |
| In Progress | 3 | SAN-1798 (epic), SAN-1791, SAN-1719 |
| Todo | 8 | SAN-1785, SAN-1778, SAN-1792, SAN-1793, SAN-1794, SAN-1795, SAN-1796, SAN-1797 |
| Backlog | 24 | the remaining domain, dashboard, routine and epic issues, plus the two new epics |

4 + 3 + 8 + 24 = 39: the 37 audited issues plus SAN-1801 and SAN-1802.

Two status facts are **internally inconsistent** and are raised as defects in §9:

- **SAN-1771** (`EPIC · Discovery Pages — Find, compare, explore and book`) is **Done**, while every
  discovery child it coordinates (SAN-1727, 1729, 1730, 1731, 1732, 1744, 1745, 1739) is Backlog at 0%.
- **SAN-1743** (`Build the Main Ask MDE Chat and Discovery Home`) is **Backlog**, although merged PRs
  #32 and #43 delivered a substantial part of its scope (Discover entry, native composer, Ask MDE
  recipient, one-conversation start).

---

## 5. Master progress tracker

One row per unique issue. **Order** is execution order on the critical path, not issue number.

**Evidence milestone scale** (the same rubric SAN-1798 already publishes):
`0%` no task-specific evidence reviewed · `20%` verified design and contract · `40%` partial
implementation · `60%` implementation with focused tests · `80%` applicable CI, review and
integration verified · `100%` exact deployed authenticated acceptance verified.

**Verification states, not estimates.** Percentages were removed on 2 December 2026 because a number
like "60%" hides whether anything was proven. The column now says what is true:

`Shipped, unverified` = merged code with CI and browser fixtures, no signed-in acceptance ·
`Partial` = some implementation, no end-to-end proof · `Design` = contract or plan only ·
`Not started` = no task-specific evidence · `Programme 36/100` = the weighted epic score in §1.2,
which is not a verifiable claim.

States are not additive across a parent and its children.

| Order | Linear task | Epic | Feature | Actual status | Verification | Priority | Dependencies | PR | Agent | Next action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | SAN-1722 | A | Native shell, composer, responsive panels | Done | Shipped, unverified | P2 | — | #42 (merged) | 1 | Add the missing signed-in two-user/business-role proof; do not flip evidence without it |
| 2 | SAN-1790 | A | Customer navigation, role-aware menus | Done | Shipped, unverified | P1 | 1722 | #41, #42 | 1 | Prove canonical customer/broker/Super Admin permissions and workspace switching live |
| 3 | SAN-1791 | A | Discover homepage, six editable starters, Ask MDE recipient | In Progress | Shipped, unverified | P1 | 1722, 1743 | **#43 (merged 18:18Z)** | 1 | Hosted signed-in acceptance: one conversation, one first message, reload, 390px |
| 4 | SAN-1776 | A | Automatic visual replies (`render_ui` policy) | Done | Shipped, unverified | P2 | 1723 | #30, #31 | 2 | Capture one live `render_ui` trace from an ordinary prompt; prove restore on reload |
| 5 | SAN-1743 | A | Main Ask MDE chat and discovery home | Backlog ⚠ | Partial | P2 | 1791, 1719, 1720 | #32, #43 | 1 | **Reconcile status** (scope largely delivered); finish history/activity/empty states |
| 6 | SAN-1723 | A | Five reusable templates + typed action baseline | Backlog | Design | P2 | 1722 | — | 2 | Build Overview/Records/Management/Editor/Analytics as deterministic compositions |
| 7 | SAN-1725 | A | Shared discovery query, stable IDs, selection contract | Backlog | Design | P2 | 1723 | — | 2 | Publish the record/result contract before filters and compare |
| 8 | SAN-1792 | A | Standardized discovery cards | Todo | Not started | P1 | 1723, 1725, 1768 | — | 2 | Start now with fixtures: card schema, three domain presentations, sparse data |
| 9 | SAN-1768 | A | Trusted photos, safe links, lawful media | Backlog | Not started | P2 | 1723 | #33 (data only) | 4 | Media provenance + validated `Link`; no `LinkCard`/`Citation`/`Favicon` |
| 10 | SAN-1793 | A | Interactive filters and sorting | Todo | Not started | P1 | 1725, 1792 | — | 2 | Apply/Reset/sort against the shared query; never silently relax a hard filter |
| 11 | SAN-1794 | A | Compare selected records side by side | Todo | Not started | P2 | 1725, 1792 | — | 2 | `Table` keyed by selected IDs; unknown ≠ zero |
| 12 | SAN-1795 | A | Saved places and collections | Todo | Not started | P2 | 1726, 1725 | — | 4 | User-scoped persistence + read-back + revoke proof |
| 13 | SAN-1785 | A | One Google Maps adapter, synchronized pins | Todo | Not started | P2 | 1725, 1768, 1778 | — | 3 | Contract + fixtures first; real tiles need provider config |
| 14 | SAN-1778 | A | Chat + map + details workspace | Todo | Not started | P2 | 1722, 1785 | — | 3 | Compose `DetailPanel`; selection in the search parameter |
| 15 | SAN-1797 | C | Mobile map/card/detail browsing | Todo | Not started | P2 | 1778 | — | 3 | 390/320px behaviour, keyboard/Escape, restore camera on Back |
| 16 | SAN-1796 | C | Honest progress, Stop/Retry, recovery | Todo | Design | P2 | 1743, 1776 | — | 5 | Prove native Stop/Retry on an MDE run; keep prior safe results |
| 17 | SAN-1726 | B | My MDE, shared authorized actions | Backlog | Not started | P2 | 1719 | — | 4 | Accounts/bookings surface over canonical receipts |
| 18 | SAN-1727 | A | Rentals discovery and viewing system | Backlog | Not started | P2 | 1762, 1725, 1785 | — | 4 | The first end-to-end vertical; joins lanes 2/3/4 |
| 19 | SAN-1728 | B | Rental CRM | Backlog | Not started | P2 | 1772, 1762 | — | 4 | Broker overview, leads, viewings, analytics |
| 20 | SAN-1769 | B | Listing create/edit/photo/publish | Backlog | Not started | P2 | 1728 | — | 4 | Five-step editor reusing native upload |
| 21 | SAN-1730 | A | Restaurants, cafés, nightlife, venues | Backlog | Not started | P2 | 1725, 1792 | — | 2 | Second domain through the same cards/filters |
| 22 | SAN-1732 | A | Restaurant and venue requests | Backlog | Not started | P2 | 1730 | — | 4 | Persisted request + partner response |
| 23 | SAN-1729 | A | Events discovery and organizer workspace | Backlog | Not started | P2 | 1725, 1792 | — | 2 | Third domain; dated cards |
| 24 | SAN-1731 | A | Stripe payments and ticketing | Backlog | Not started | P2 | 1729 | — | 4 | TEST-mode only; webhook is the source of truth |
| 25 | SAN-1744 | A | Attractions and things to do | Backlog | Not started | P2 | 1725, 1785 | — | 2 | Explore surface over grounded places |
| 26 | SAN-1745 | A | Multi-day trips and itineraries | Backlog | Not started | P3 | 1744, 1788 | — | 2 | Editable itinerary; routes optional |
| 27 | SAN-1770 | B | Organizer command center, ticket analytics | Backlog | Not started | P2 | 1729, 1731 | — | 5 | Deterministic metrics before AI |
| 28 | SAN-1773 | B | Restaurant/venue partner workspace | Backlog | Not started | P2 | 1730, 1732 | — | 5 | Profile, menu, requests, analytics |
| 29 | SAN-1774 | B | Native artifacts, reports, sharing | Backlog | Not started | P2 | 1723 (optional) | — | 5 | Must not block templates; verify v1.2.7 artifact/storage proof |
| 30 | SAN-1737 | B | Connections and personalized memory | Backlog | Not started | P3 | 1719 | — | 4 | Native settings/memory only |
| 31 | SAN-1736 | B | Business routines, goals, check-ins | Backlog | Not started | P3 | 1737 | — | 5 | Native scheduler; no second delivery system |
| 32 | SAN-1739 | A | Investment and developer CRM | Backlog | Not started | P3 | 1728 | — | — | Post-MVP; do not start |
| 33 | SAN-1767 | Mastra | AI errors, failed bookings, usage costs | Backlog | Not started | P2 | 1766 | — | 5 | Basic tracing now; dashboards later |
| 34 | SAN-1771 | A | **EPIC** Discovery pages (container) | **Backlog** (reopened 2 Dec) | Not started | P2 | — | — | — | Status now matches its unbuilt children |
| 35 | SAN-1772 | B | **EPIC** Dashboard pages | Backlog | Not started | P2 | — | — | — | Coordinates 1726/1728/1770/1773 |
| 36 | SAN-1798 | A | **EPIC** MDE Open UI | In Progress | Programme 36/100 | P1 | — | this document | — | Execute §16 order; keep the evidence rubric |
| 37 | SAN-1719 | B | One MDE login for customers and businesses | In Progress | Partial | P2 | 1760 | — | 4 | Actor identity + role mapping; gates every 80–100% claim |

### 5.1 Cross-track dependencies (not UI-OPEN)

| Issue | Role in this plan | Evidence state |
| --- | --- | --- |
| SAN-1762 | Real rentals search + viewing tools | Backlog; blocks 100% on SAN-1727 |
| SAN-1766 | Authenticated QA, two-user isolation, agent evaluation | Backlog; blocks every epic percentage above 80% |
| SAN-1780 | Ask MDE knows the signed-in customer | Identity proof |
| SAN-1720 | Native Mastra adapter | In progress |
| SAN-1760 | Google/Better Auth → MDE profile mapping | Canonical with `AGENTS.md` |
| SAN-1759 / 1761 / 1777 | Inventory, neighborhoods, import | Makes 45 apartments + 14 neighborhoods usable |
| SAN-1779 | Customer reads own viewings | Read-back for the viewing receipt |
| SAN-1786…1789 | Map children | Depend on SAN-1785's adapter contract |

### 5.2 Status/evidence discrepancies (recorded, not silently changed)

| Task | Linear says | Evidence says | Recommended handling |
| --- | --- | --- | --- |
| SAN-1771 | **Backlog** (reopened 2 Dec 2026) | All ten children Backlog and none built: 1725, 1727, 1729, 1730, 1731, 1732, 1739, 1743, 1744, 1745. Epic text is a container plan | Reopen as an umbrella or convert to a documentation container, **with owner authorization** |
| SAN-1743 | Backlog | #32 + #43 delivered the chat entry and recipient; history and empty states remain | Move to In Progress at 45% |
| SAN-1722, SAN-1790, SAN-1776 | Done | Shipped and CI-proven; no authenticated acceptance | Keep status; the epic already publishes the gap. Do not inflate to 100% |
| SAN-1791 | In Progress | #43 merged; hosted proof missing | Keep In Progress; record the merge SHA as evidence |

### 5.3 Acceptance matrix (single source of truth for "done")

Requirement IDs are stable: never renumber, add `UI-15` upward. A requirement is `Pass` only with
the evidence named in §17.6 — merged code at a named SHA **and** the observed result. "Named test" is
the fixture or test file that must exist and run; *proposed* files do not exist yet.

| ID | Requirement | Steps | Named test | Expected evidence | Actual |
| --- | --- | --- | --- | --- | --- |
| **UI-01** | One composer; six editable starters; a topic never sends by itself | 3, 6.1 | `app/tests/home-no-answer.test.tsx` | Six drafts, zero create and zero routing requests on click | Fixture pass on #43; hosted pending |
| **UI-02** | An ordinary Discover question reaches the unique visible Ask MDE and creates one conversation | 3, 6.1 | `app/tests/mde-discovery.test.tsx` | Returned channel ID + exact first message; no generic routing request | Merged; signed-in pending |
| **UI-03** | Three domains share one card hierarchy | 1.2, 2.1 | `discovery-card.test.tsx` (proposed) | Rental, restaurant and event fixtures; no layout branch per domain | Pending |
| **UI-04** | No invented fact on any surface | 1.2, 2.1, 4.1 | `discovery-card.test.tsx` (proposed) | Unknown price/location/rating render as text, never `0` or a guess | Pending |
| **UI-05** | Hard filters are exact and never silently relaxed | 4.1 | `discovery-filters.test.tsx` (proposed) | Result set matches the filter; empty state names the filter | Pending |
| **UI-06** | Comparison uses the selected record IDs; unknown ≠ zero | 4.2 | `discovery-compare.test.tsx` (proposed) | Three selected IDs in the table; "not provided" cells | Pending |
| **UI-07** | Card, pin and detail agree on one record; Back restores camera; no extra model call | 3.2, 5.1 | `discovery-workspace.test.tsx` (proposed) | Same `RecordRef` in all three; one model call for the turn | Pending |
| **UI-08** | A map shows real tiles and grounded pins | 3.1, 3.2 | `discovery-map.test.tsx` (proposed) | Real tiles, pin count, "7 of 10 shown" | Pending |
| **UI-08b** | When the provider is unavailable, the list degrades honestly | 3.1, 3.2 | `discovery-map.test.tsx` (proposed) | Labelled list, no fake tiles, chat usable — **degraded mode, never counted as map acceptance** | Pending |
| **UI-09** | Saved places are user-scoped, idempotent and readable back | 2.2, 4.2 | `saved-places.test.ts` (proposed) | Re-save is a no-op; second user denied; read-back after reload | Pending |
| **UI-10** | A consequential action needs consent and yields exactly one receipt | 4.2 | `viewing-request.test.ts` (proposed) | One lead + showing; receipt shown; double-submit safe | Pending |
| **UI-11** | Stop, Retry and refresh preserve state and never duplicate a write | 5.2 | `search-recovery.test.tsx` (proposed) | Prior results survive; uncertain write reconciled | Pending |
| **UI-12** | 1440/768/390/320, light and dark, keyboard, no overflow | 5.1, 6.1 | browser fixtures | Screenshots + assertions at four widths | Homepage only |
| **UI-13** | Another user and a revoked membership are denied server-side | 6.1 | `isolation.test.ts` (proposed) | Denial on the next request; no payload | Pending |
| **UI-14** | The deployed revision passes the signed-in journey | 6.2 | manual + recorded | Exact SHA, health, signed-in screenshots, read-back | Pending |

**Rules for this matrix.** UI-12 may pass earlier than UI-03…UI-11, but the epic is not at 80% until
UI-01…UI-11 and UI-08b pass. UI-13 is never waived. UI-14 is the only requirement that proves the deployment.

---

## 6. Component compatibility matrix

**Evidence codes.** `C1` `app/src/lib/copilot/a2ui.ts` · `C2` `app/tests/a2ui.test.tsx` · `C3`
<https://docs.copilotkit.ai/generative-ui/components/standard-catalog> · `C4` installed
`@copilotkit/shared@1.88.0` standard component source · `C5`
`app/src/components/layout/detail-panel.tsx` · `C6` `app/src/lib/copilot/gallery-registry.ts` and
`app/src/components/gallery/*.tsx`.

"Official SDK" means the component is documented **and** present in the installed build. A blank cell
means the question is not applicable rather than "unknown".

### 6.1 A2UI components a Bot may draw (available)

| Component | Official SDK | Installed 1.88.0 | Native OpenBot | Task | Recommended use | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| `Text`, `Title`, `Caption`, `Label`, `Badge` | Yes | Yes | Yes | 1776, 1792 | Status, price, count, unknown marker | C1–C4 |
| `Markdown`, `Code`, `Blockquote` | Yes | Yes, **overridden** | Yes | 1776 | Prose/code identical to transcript | C1, C2 |
| `Card`, `Column`, `Row`, `Grid`, `Spacer`, `Divider` | Yes | Yes | Yes | 1723, 1792 | Layout skeleton | C1–C4 |
| `List`, `ListItem` | Yes | Yes | Yes | 1792 | Sparse results, mobile lists | C3, C4 |
| `Table`, `TableRow`, `TableSection`, `TableCell` | Yes | Yes | Yes | 1794 | Comparison keyed by record ID | C3, C4 |
| `Chart` | Yes | Yes | Yes | 1723, 1770 | Revenue/ticket series with real aggregates | C1–C4 |
| `Image` | Yes | Yes | Yes | 1768 | App-hosted, provenance-checked media only | C3, C4 |
| `ImageGrid` | Yes | Yes | Yes | 1769, 1785 | Property/venue photo sets | C3, C4 |
| `Carousel`, `CarouselItem` | Yes | Yes | Yes | 1791, 1730 | Starter/place browsing | C3, C4 |
| `Icon` | Yes | Yes | Yes | 1723 | Tabler glyph via the catalog | C3, C4 |
| `Video`, `AudioPlayer` | Yes | Yes | Yes | 1729 | Trusted, sourced event media only | C3, C4 |
| `Svg` | Yes | Yes | Yes | 1723 | Inline diagrams in an artifact | C3, C4 |
| `Image`/`Svg` note | — | — | — | — | **Never** agent-supplied arbitrary URLs for customer data | C1 |
| `Button`, `Pressable` | Yes | Yes | Yes | 1792, 1793 | Typed action with a visible label | C3, C4 |
| `Form`, `TextField`, `TextArea` | Yes | Yes, `TextField` **overridden** | Yes | 1732, 1745 | Draft inputs; number fields write numbers | C1, C2 |
| `Select`, `ChoicePicker`, `RadioGroup`, `Radio`, `CheckBox` | Yes | Yes | Yes | 1793, 1731 | Filters and tier choice | C3, C4 |
| `Slider` | Yes | Yes | Yes | 1793 | Budget range with exact value shown | C3, C4 |
| `SegmentedControl` | Yes | Yes | Yes | 1795 | Saved / all / recent | C3, C4 |
| `DateTimeInput` | Yes | Yes | Yes | 1727, 1732 | Viewing/reservation request | C3, C4 |
| `Tabs` | Yes | Yes | Yes | 1778 | Detail sections | C3, C4 |
| `Modal`, `Popover`, `Tooltip` | Yes | Yes | Yes | — | **Not** for record detail; native `DetailPanel` owns that | C3, C4, C5 |
| `FollowUp` | Yes | Yes | Yes | 1791, 1793 | Suggested next questions from grounded context | C3, C4 |
| `PulseIndicator` | Yes | Yes | Yes | 1796, 1767 | Live "still searching" only while true | C3, C4 |
| `ShimmerText` | Yes | Yes | Yes | 1796 | Loading copy; never over real content | C3, C4 |
| `EntityCard` | Yes | Yes | Yes | **1792** | The canonical discovery card | C3, C4 |
| `Link` | Yes | Yes | Yes | 1768 | Validated, labelled external source | C3, C4 |
| `Breakdown` | — | **Native extension** | Yes | 1731, 1745 | Cost split that adds to a total | C1, C2 |
| `Flow`, `FlowItem`, `Math`, `HtmlView`, `FlashcardFlip` | Yes | Yes | Yes | — | Available; **no MDE task may use `HtmlView` for customer data** | C3, C4 |

### 6.2 A2UI components withheld by OpenBot — do not "just enable"

| Component | Why withheld | What the task must do instead | Owner |
| --- | --- | --- | --- |
| `Map`, `Marker`, `Popup`, `LngLatBounds` | SDK Map requires `maplibre-gl`, not shipped; without it the SDK draws a **list of places** under a map claim | Native Google Maps adapter; honest location list when unavailable | SAN-1785 |
| `Favicon` | Loads site icons from Google's favicon service — leaks every linked domain to Google | App-hosted icons or plain text | SAN-1768 |
| `LinkCard` | Same favicon fetch | Validated `Link` with explicit source label | SAN-1768 |
| `Citation` | Same favicon fetch | Markdown footnote + validated `Link` | SAN-1768 |

### 6.3 Gallery tools (granted per Bot, separate path)

| Tool | Kind | Installed | Use in MDE | Task | Note |
| --- | --- | --- | --- | --- | --- |
| `showRecord` | card | Yes | Single apartment/place summary | 1792 | Its schema overlaps `EntityCard`; **pick one per surface** |
| `showTable` | data | Yes | Comparison / orders / leads | 1794, 1728 | Deterministic data in, no invented rows |
| `showMetrics` | data | Yes | KPI strip on dashboards | 1723, 1770 | Real aggregates with period + currency |
| `showProgress` | data | Yes | Multi-step job progress | 1796 | Must reflect real state |
| `showChecklist` | card | Yes | Viewing/booking prerequisites | 1727 | Not an approval gate |
| `showNotice` | card | Yes | Unavailable provider, denied action | 1796 | Plain language, no stack trace |
| `showQuote` | card | Yes | Price/estimate with source | 1739 | Never an invented quotation |
| `showActivityReport` | card | Yes | What the agent did | 1743 | Grounded tool trace only |
| `showBarChart`, `showLineChart`, `showAreaChart`, `showPieChart` | chart | Yes | Dashboards, sales | 1723, 1770 | Same series colours as `Chart` |
| `askForm` | decision | Yes | Multi-field input that suspends the run | 1732 | Native interrupt; consent, not approval |
| `askChoice` | decision | Yes | Pick between real options | 1793 | Options must be real IDs |
| `askApproval` | decision | Yes | **Consent to a consequential action** | 1727, 1731 | Not a business eligibility gate |

### 6.4 Native primitives that already exist (reuse before extending)

| Primitive | Location | Reused by | Rule |
| --- | --- | --- | --- |
| `PageShell`, `PageSection`, `PageRows`, `Item`, `PageEmpty` | `app/src/components/layout`, `components/ui` | Dashboards, settings, admin | Default layout; deviate only with a stated reason |
| `DetailPanel`, `detailFitsBeside` | `app/src/components/layout/detail-panel.tsx` | 1778, 1797, 1792 | Open state comes from a search parameter |
| Composer, channel start, conversation history | `_authed/_app`, `lib/channels` | 1743, 1791 | One composer; never a second |
| Sidebar, role-aware navigation | `_authed/_app` shell | 1790 | Business tools scoped by membership |
| Upload, credential, scanner, payment components | existing admin/domain screens | 1769, 1731, 1770 | Domain editors own persistence |
| Semantic tokens + `OPENBOT_UI_THEME` | `tokens/`, `theme.css` | all | No new colour, no `dark:` override |

### 6.5 The matrix's one-line conclusion

Every component MDE needs **exists in the pinned build**, except the map, which must be native, and
three link/media helpers, which are withheld for privacy. No task in the epic requires inventing a
component, installing a second renderer, or upgrading CopilotKit.

---

## 7. Native versus custom: classify every feature

The order is **REUSE → CONFIGURE → COMPOSE → ADAPT → EXTEND → BUILD**, and `BUILD` is last.

| Feature | Method | Why not a bigger method |
| --- | --- | --- |
| Shell, sidebar, composer, history | **REUSE** | Native and merged |
| Discover starters | **CONFIGURE** | Prompt copy in the MDE tenant config |
| Ask MDE recipient routing | **ADAPT** (done, #43) | Small native start-flow change; no routing service |
| Automatic visual replies | **CONFIGURE** (done) | Prompt policy + existing `OPENBOT_UI` |
| Discovery card presentation | **COMPOSE** | `EntityCard`/`Card`/`Image`/`Badge`/`Button` already exist |
| Shared result/query contract | **BUILD** (typed module) | No native owner for MDE record identity; a small pure module, not a service |
| Filters and sort | **COMPOSE** | Native inputs + query state; no filter engine |
| Compare | **COMPOSE** | `Table` over selected IDs |
| Saved places | **ADAPT** | Existing user-scoped persistence + gallery action |
| Map | **BUILD** (one adapter) | Only genuinely missing capability; SDK `Map` unusable |
| Chat/map/detail workspace | **COMPOSE** | `DetailPanel` + existing layout |
| Mobile | **ADAPT** | `DetailPanel` already sheets on narrow windows |
| Progress/Stop/Retry | **REUSE** | Native stream controls; MDE needs proof, not code |
| Five templates | **COMPOSE** | `PageShell`/`PageRows`/`Item` + charts |
| Dashboards | **COMPOSE** | Same templates, different queries |
| Reports/artifacts | **REUSE** (verify) | Native v1.2.7 artifacts; SAN-1774 owns proof |
| Wizards | **COMPOSE** (routes) | Native form primitives; screens, not dialogs |
| Memory | **REUSE** | Native memory; no user-profile table |
| Second chatbot/provider/registry | **REMOVE** | Would break the one-runtime rule |

**Anti-patterns explicitly rejected.** A second CopilotKit runtime; a second component catalog; an
MDE-specific chat surface; a global store for discovery state; a dialog-based detail view; a filter
engine; a second analytics system; AI-generated forms where a deterministic wizard is correct;
business approval gates before development workflows.

---

## 8. Audit verdicts for every unique issue

Each issue was assessed against the same fifteen questions (what it builds; MVP necessity; whether
the implementation already exists; technical correctness; duplication; native use; component
support; dependencies; independence; security/performance; wireframe accuracy; Mermaid consistency;
measurable acceptance; files to change; faster simpler path). Only the **non-trivial answers** are
recorded below — where a column is blank, the answer is "yes / no issue found".

Verdicts: **C** Correct — ready · **m** Needs minor corrections · **M** Needs major redesign ·
**P** Partially implemented · **V** Implemented but missing verification · **D** Duplicate or
obsolete · **B** Technically blocked · **✓** Verified complete.

| Task | Verdict | Finding that matters |
| --- | --- | --- |
| SAN-1722 | **V** | Shell is real; the missing piece is authenticated two-user proof, not code |
| SAN-1790 | **V** | Role-aware nav merged; live role switching unproven |
| SAN-1791 | **V** | #43 merged at `63309362`; hosted signed-in acceptance outstanding |
| SAN-1776 | **V** | Policy merged; no live `render_ui` trace yet |
| SAN-1743 | **P** | Scope largely delivered by #32/#43; status stale; history/empty states remain |
| SAN-1723 | **m** | Correct scope. Two corrections: artifacts must stay optional (§12.1), and templates must be *native* first paint, with A2UI only for agent-authored surfaces |
| SAN-1725 | **C** | The contract is well specified; it must land **before** 1793/1794 |
| SAN-1792 | **m** | Startable now with fixtures. Correction: use `EntityCard` **or** `showRecord`, never both on one surface |
| SAN-1793 | **C** | Depends on 1725; must never relax a hard filter silently |
| SAN-1794 | **C** | Depends on 1725/1792; unknown ≠ zero |
| SAN-1795 | **C** | Needs 1726's read-back; save must be idempotent |
| SAN-1768 | **m** | Correct intent. Correction: `LinkCard`/`Citation`/`Favicon` are withheld by design — use `Link` + app-hosted media |
| SAN-1785 | **C** | The most technically accurate issue in the epic; it already states the true reason `Map` is unavailable |
| SAN-1778 | **m** | Must compose `DetailPanel` with a search parameter; must not add a sheet/modal of its own |
| SAN-1797 | **m** | Same correction as 1778; "detail sheet" is `DetailPanel`'s narrow-window mode, not a new dialog |
| SAN-1796 | **P** | Native Stop/Retry exists; the task should prove it, not rebuild it |
| SAN-1726 | **C** | Wide but coherent; must read receipts, not assume status |
| SAN-1727 | **C** | The first vertical; correct as written |
| SAN-1728 | **C** | Depends on 1772/1762 |
| SAN-1769 | **C** | Five-step editor already specified against the real upload path |
| SAN-1730 | **C** | Second domain; reuse 1792 fixtures |
| SAN-1732 | **C** | Request, not booking; honest status |
| SAN-1729 | **C** | Third domain |
| SAN-1731 | **m** | Correct. Correction: TEST-mode only, webhook is truth, `Breakdown` for the total |
| SAN-1744 | **C** | Depends on 1785 for the map layer |
| SAN-1745 | **C** | Depends on 1788 for real routes; must degrade honestly |
| SAN-1770 | **C** | Metrics before AI; distinct check-ins ≠ tickets sold |
| SAN-1773 | **C** | Own-scope partner workspace |
| SAN-1774 | **m** | Correct, but must not gate 1723. Verify v1.2.7 artifact/storage/ACL before enabling |
| SAN-1737 | **C** | Native settings/memory only |
| SAN-1736 | **C** | Depends on 1737; no second scheduler |
| SAN-1739 | **C** | Post-MVP; do not start |
| SAN-1767 | **C** | Real telemetry, admin-only |
| SAN-1771 | **D/M** | Epic marked Done while all ten children are Backlog and none is built — the single most misleading status in the set |
| SAN-1772 | **C** | Container epic; Backlog is correct |
| SAN-1798 | **m** | Strong epic, now scoped to customer discovery (§1.1). Open corrections: show the readiness arithmetic, and say `DetailPanel` where the register says Sheet/Modal. Its 55-screen register still covers all three epics |
| SAN-1801 | **C** | Coherent business scope with identity first and artifacts explicitly optional |
| SAN-1802 | **C** | Deliberately small gate epic; its value is that mobile and recovery can no longer be dropped silently when a feature slips |
| SAN-1719 | **C** | Identity owner; blocks every 80%+ claim |

### 8.1 Aggregate verdict

| Verdict | Count | Issues |
| --- | --- | --- |
| Verified complete | 0 | — (no issue has 100% authenticated acceptance) |
| Implemented, missing verification | 4 | 1722, 1790, 1791, 1776 |
| Partially implemented | 2 | 1743, 1796 |
| Correct as written | 24 | 1725, 1793, 1794, 1795, 1785, 1726, 1727, 1728, 1769, 1730, 1732, 1729, 1744, 1745, 1770, 1773, 1737, 1736, 1739, 1767, 1772, 1719, 1801, 1802 |
| Needs minor corrections | 8 | 1723, 1792, 1768, 1778, 1797, 1731, 1774, 1798 |
| Needs major redesign / duplicate | 1 | 1771 (status integrity) |
| Technically blocked | 0 | — |

The counts cover **39** issues: the 37 audited plus SAN-1801 and SAN-1802.

**Nothing is technically blocked.** Every remaining issue can start as design, fixture or contract
work today; only the *join* points wait on identity, data or provider configuration.

---

## 9. Defects, risks and failure points

Severity is about delivery risk, not user harm alone. **Verified** means observed in code, git, CI or
Linear during this audit. **Suspected** means inferred and worth a test, not a claim.

| ID | Task(s) | Severity | Class | Verified problem | Evidence | Root cause | Recommended fix | Files affected | Verification test |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D-01 | all | **High** | Verified | `gh pr view 43` with no `-R` resolves to upstream `CopilotKit/OpenBot` and shows an unrelated **closed** PR. A prompt or agent can therefore conclude "PR #43 is closed" and rebuild work that already merged. | `gh pr view 43` vs `gh pr view 43 -R amoai-tech/Open-mde` (`MERGED`, 18:18:17Z) | Two remotes (`origin` = amoai-tech, `upstream` = CopilotKit) and colliding PR numbers | Always pass `-R amoai-tech/Open-mde`; record the merge SHA, not just the number | — | PR metadata read twice: once per remote |
| D-02 | all | **High** | Verified | The local checkout is **387 commits behind** `origin/main` and carries untracked `docs/mde/` copies of tracked files plus modified skill files. Testing or editing there silently produces work against a stale base. | `git rev-list --left-right --count origin/main...HEAD` → `387 0`; `git status --short` shows deleted/modified skills | Long-lived checkout, parallel worktrees | Work only in a worktree cut from `origin/main`; never reset the dirty checkout | — | `git merge-base --is-ancestor origin/main HEAD` in the working tree |
| D-03 | all | **Medium** | Verified | `bun` is not on `PATH` for non-login shells, and the installed version is **1.4.0** while `package.json` pins **1.4.3**. Task pre-merge command blocks assume a plain `bun`. | `command -v bun` empty; `~/.bun/bin/bun --version` = 1.4.0; `packageManager: bun@1.4.3` | Shell profile not loaded in agent sessions; local Bun not updated | Export `PATH="$HOME/.bun/bin:$PATH"`; install 1.4.3 before claiming CI-equivalent results | — | `bun --version` prints `1.4.3` in the same shell that runs tests |
| D-04 | 1785, 1723, 1798 | **High** | Verified | The A2UI `Map` cannot render a map: it needs `maplibre-gl`, which is not a dependency. Withholding it is deliberate. | `a2ui.ts` comment + `a2ui.test.tsx` assertion that `Map` is absent | SDK Map requires an engine OpenBot does not ship | Keep it omitted; build one native Google Maps adapter (SAN-1785); render an honest list when unavailable | `app/src/lib/copilot/a2ui.ts` (no change), new `app/src/components/maps/*` | Catalog test still asserts omission; map fixture asserts real tiles or labelled list |
| D-05 | 1743, 1727, 1729, 1730 | **High** | Verified | No MDE customer route exists. Any issue text that describes "the rentals page" describes a page to build. | `app/src/routes` listing contains no domain routes | Product not built yet | Keep tasks explicit that routes are **new**; do not write copy that assumes they exist | new `app/src/routes/_authed/_app/*` | Route smoke test lists the new routes |
| D-06 | 1778, 1797, 1798 | **Medium** | Verified | Three tasks describe record detail as a Sheet/Modal. The repository rule is *screens, not dialogs*, and `DetailPanel` already implements beside-pane/sheet-on-narrow with the open state in a search parameter. | `openbot-screen-layout` SKILL.md; `detail-panel.tsx` doc comment | Legacy MDE habits; "sheet" and "panel" used loosely | Compose `DetailPanel`; put selection in the URL; no new dialog | `app/src/components/layout/detail-panel.tsx` (reuse only) | Back closes detail; reload restores it; focus returns |
| D-07 | 1798, 1723, 1785 | **Medium** | Verified | The epic links `docs/mde/user-experience.md`. It exists on `origin/main` but **not** in the local checkout, so local links and local agents cannot resolve it. | `git cat-file -e origin/main:docs/mde/user-experience.md` → EXISTS; local `ls docs/mde/` lacks it | Stale checkout (D-02) | Same fix: work from `origin/main` | — | Link check from the worktree |
| D-08 | 1798 | **Low** | Verified | "37 UI-OPEN" is right, but 35 of the 37 also carry `CopilotKit-open`; only SAN-1719 and SAN-1737 are UI-only. Auditing "both labels" is almost entirely the same set. | Linear label queries | Labels applied redundantly | Treat the union as the register; stop describing two independent inventories | — | Label counts reproduced |
| D-09 | 1798 | **Medium** | Verified | The existing plan documents `01`–`07` are **untracked** locally and absent from `origin/main`; they are not shareable evidence. | `git ls-tree origin/main docs/mde/plan` → absent | Written in a dirty checkout | This document is the first tracked plan artifact; backfill others deliberately | `docs/mde/plan/uiux/*` | `git ls-tree origin/main docs/mde/plan` |
| D-10 | 1722, 1790, 1776 | **Medium** | Verified | Three issues are `Done` at 60–65% evidence with no authenticated acceptance. | SAN-1798's own tracker says so | Status used as "work shipped" rather than "acceptance proven" | Keep `Done`, publish the evidence field; never present them as verified 100% | — | Epic table shows both status and evidence |
| D-11 | 1771 | **High** | Verified | The discovery epic is `Done` while every child is `Backlog` at 0%. | Linear status vs child statuses | Epic closed when its *plan* was written | Ask the owner to reopen or relabel as a container; do not build on the `Done` signal | — | Epic status and child statuses agree |
| D-12 | 1723, 1774 | **Medium** | Suspected | Optional artifact/report scope in SAN-1723 can stall the template baseline on SAN-1774's v1.2.7 storage/ACL proof. | Issue text says "artifacts optional until 1774 proven", but the step order still references them | Scope coupling inside one issue | Decouple: templates ship with zero artifact dependency; reports are a later addition | — | Template tests run with artifacts disabled |
| D-13 | 1743 | **Medium** | Verified | Backlog status contradicts delivered scope (#32, #43). | PR bodies reference the same entry point | Status not updated after merge | Move to In Progress at 45% with the merge SHA | — | Linear shows the SHA |
| D-14 | all | **Low** | Suspected | Mermaid diagrams in issues claim "11.17.1 parse passed" without a tracked validator, so a later edit can silently break them. | No parser script in `scripts/`; `mermaid@11.17.1` present in `node_modules/.bun` | Validation done ad hoc | Add a tiny parse check to the docs workflow, or record "inspection only" | proposed `scripts/check-mermaid.ts` | CI parses every fenced `mermaid` block |
| D-15 | 1762, 1796 | **High** | Suspected | A stopped or retried run can duplicate a lead or showing. The *create* path guards itself with same-key replay; MDE business writes have no shared contract. The schema already has `idempotency_keys` keyed by `(actor_id, operation, key)`, so the primitive exists and is unused by these writes. | `supabase/migrations/20261202041853_mde_core_schema.sql`: `leads`, `showings`, `idempotency_keys`; PR #43 limitation notes | No shared write contract between the tool and the database | Every MDE write takes an idempotency key and commits lead + showing atomically; retry reconciles before writing | domain RPC + tool | Double-submit, timeout and Stop-then-Retry each produce exactly one lead and one showing |

### 9.1 Development blockers vs launch certification

| Category | Items | Consequence |
| --- | --- | --- |
| **Development blockers** (real, fix now) | D-04 map capability, D-05 missing routes, D-06 detail pattern, D-15 write idempotency | They change what you build, not whether you may build |
| **Evidence blockers** (fix to claim 80%+) | D-10, D-11, D-13; missing authenticated acceptance on 1722/1790/1791/1776 | Block percentage claims, not implementation |
| **Public-launch certification** (separate authorization) | Commercial eligibility, ownership/agency paperwork, photo rights approval, moderation, publication/booking approvals, freshness claims, live payments | **Never** a development gate; see `AGENTS.md` |

### 9.2 Risk register

A risk is not a defect: it has a **trigger** you can watch for and a mitigation that is already
planned, so nobody has to improvise under pressure.

| ID | Risk | Likelihood | Impact | Trigger (what you will observe) | Mitigation already in this plan |
| --- | --- | --- | --- | --- | --- |
| R-01 | No Google Maps key, quota or billing for the development origin | High | Blocks UI-08 only | Map fixture has no key; tiles never load | Contract + mocked provider first; honest list until keys exist; never fake tiles |
| R-02 | No two real QA identities with the right roles | Medium | Blocks UI-10, UI-13, UI-14 | Only one authenticated account available | Lanes 1–3 proceed on fixtures; acceptance waits; never harvest a real session |
| R-03 | Someone trusts SAN-1771's `Done` and starts a second domain | High | Wasted work | A restaurant/event PR opened before UI-07 passes | §9 D-11; roadmap rings in §16.1 |
| R-04 | The record contract churns after consumers start | Medium | Rework in three lanes | More than one breaking field change per week | Contract lands first (L1); additive changes only; version the shape |
| R-05 | A CopilotKit upgrade changes `EntityCard`/`TextField`/theme props | Medium | Silent renderer breakage | Dependency-bump PR touching `@copilotkit/*` | `a2ui.test.tsx` is the guard; upgrade is its own task, never incidental |
| R-06 | Map attribution or licensing omitted under deadline | Low | Legal/provider breach | A screenshot with no attribution | Attribution is part of the map contract and its acceptance test |
| R-07 | Dashboards are built before the first vertical | Medium | Duplicate templates, no proof | Any 1728/1770/1773 PR before UI-07 | §16.1 rings; SAN-1723 template work is layout-only |
| R-08 | Retrying an uncertain write duplicates a lead or booking | Medium | Data integrity | Two rows for one double-submitted request | D-15; idempotency key on every MDE write; reconcile before retry |
| R-09 | A generated surface is the only path to an action | Low | Inaccessible + un-auditable | A button that exists only inside `render_ui` | Native first paint rule; generative surfaces may explain, not authorize |
| R-10 | The generated-iframe theme diverges from the app theme | Medium | Visual inconsistency | Generated card ignores the app's theme override | Documented limitation in `generative-ui.ts`; keep core actions native |

### 9.3 Review reconciliation — external audit of 2 December 2026

An independent review of this document raised fourteen points. Each is recorded here with what was
done about it, so the next reader does not have to re-litigate them.

| # | Review finding | Verdict | Where it changed |
| --- | --- | --- | --- |
| 1 | The shared contract is TypeScript-only; add runtime validation | **Accepted** | §11.3 — zod at every boundary; the parsed value is what reaches a card |
| 2 | External record IDs can collide between providers | **Accepted** | §11.3 — `provider` is part of `RecordRef` |
| 3 | One "revision" cannot prevent out-of-order results | **Accepted** | §11.3 — `requestSeq`, `resultRevision`, `recordVersion` are separate |
| 4 | Business transaction retry risk is under-rated | **Accepted** | D-15 raised to High; cites `idempotency_keys` and the atomic lead/showing |
| 5 | Identity propagation is underspecified | **Accepted** | New §11.6 — hop-by-hop contract and five checkable rules |
| 6 | No verified viewing transaction in the new database | **Accepted, already scoped** | SAN-1762 owns it at 0%; `leads`/`showings` tables exist and are empty |
| 7 | Component availability is confused with grounding | **Already covered** | §11.3 and §12.2 bind cards to validated results; strengthened by runtime validation |
| 8 | Media validation is URL-format only | **Accepted** | §12.3 — server-side fetch rules, redirect resolution, SSRF |
| 9 | A list fallback could be counted as map acceptance | **Accepted** | §5.3 — UI-08 requires tiles; UI-08b is the degraded state, never map acceptance |
| 10 | Editable `Breakdown` proposed for checkout totals | **Accepted — real defect in this plan** | §12.6 — totals are server-calculated; `Breakdown` is `writable: ["items"]` and cannot be a payment input |
| 11 | All five templates create early scope | **Already covered** | §12.1 builds Records first; the review agrees with the existing order |
| 12 | Monitoring is post-MVP | **Accepted** | §16.1 — basic tracing promoted into Core; dashboards stay post-MVP |
| 13 | External places cannot be saved | **Accepted** | §11.5 — a bookmark is allowed with provider labelling; booking is not |
| 14 | Completed Linear tasks lack authenticated acceptance | **Already covered** | §5.2 separates implementation status from verification status; this review adds no new evidence |

**Unverified claims in the review.** The database figures (45 apartments, 14 neighborhoods, 500 image
records, 12 RLS tables, 0 leads, 0 showings), the security-advisor warning, the two policy-less tables
and the existence of the search/provisioning functions in the **live** project were not independently
checked here: the Supabase MCP connection returned "you do not have permission to perform this
action". They are recorded as reviewer-reported. The repository does confirm `leads`, `showings` and
`idempotency_keys` exist in `20261202041853_mde_core_schema.sql`.

**What the review could not and did not establish.** No authenticated browser journey, no Mastra tool
execution, no viewing transaction and no retry test. Its "0 of 14" matched this document's count at review time (the plan now has 15, with
UI-08b split out), and its 36/100 matches §1.2; neither is new evidence.

---

## 10. Duplicate and obsolete register

No two issues duplicate each other's *implementation*. The duplication is in **concepts**, and it is
what causes agents to build twice.

| Overlap | Issues | Resolution |
| --- | --- | --- |
| Discovery card renderer | 1792 (`EntityCard` composition), 1776 (automatic `render_ui`), gallery `showRecord` | 1776 owns *when* a surface is drawn; 1792 owns *the card's fields and hierarchy*; `showRecord` is a grant-gated tool and must not be used on the same surface as `EntityCard` |
| Filters/state | 1725 (shared contract), 1793 (controls), 1727 (rentals UX) | 1725 owns state + IDs; 1793 owns controls; 1727 consumes both. Never a second store |
| Detail surface | 1778 (workspace), 1797 (mobile), 1792 (Details action) | 1778 owns the panel/route composition; 1797 owns narrow-window behaviour; 1792 only links to the selected ID |
| Map | 1785 (adapter), 1786–1789 (children), 1744/1745 (consumers) | 1785 owns the contract and renderer; children extend it; consumers never mount their own |
| Trusted media | 1768, 1769 (listing photos), 1773 (venue photos) | 1768 owns the contract; editors own upload persistence |
| Dashboards | 1772 (epic), 1723 (templates), 1728/1770/1773 (domains) | 1723 owns composition; domains own queries; 1772 owns coordination only |
| Reports | 1774 (artifacts), 1723 (optional report surfaces) | 1774 owns the capability; 1723 may *use* it later, never depend on it |
| Chat | 1743 (main chat), 1791 (home entry), 1798 (epic) | 1743 owns the surface; 1791 owns the entry; 1798 coordinates |
| Legacy renderer | `mdeai` A2UI components (`mde-dashboard-surface.tsx`, `mde-standard-restrictions.ts`) | **Reference only.** Port pure validators if compatible; never port the renderer |

**Obsolete by construction:** any instruction to enable `Map` in `OPENBOT_UI`; any second provider;
any "MDE standard restrictions" module; any legacy Next.js route or Vercel API dependency; any
ownership-paperwork or photo-rights gate proposed as a development prerequisite.

---

## 11. The five reusable templates (SAN-1723)

### 11.1 What the template is — and is not

A template is a **deterministic composition** of native primitives plus a **typed data/action
contract**. It is not a component library, not a generated page, and not a second dashboard renderer.
One template serves many domains by changing the query and the field mapping, never the layout code.

Every template must satisfy five rules:

1. **First paint needs no model.** Real server data or an honest empty state, rendered before any AI
   call. A template that only draws after `render_ui` is not a template.
2. **One record identity.** Every item carries `source + recordId + revision`; no positional identity.
3. **Actions are typed and authorized server-side.** A rendered button is not permission.
4. **Scope is explicit.** User/business/role is part of the query key; switching scope clears caches.
5. **Failure is a state, not an exception.** Loading, empty, denied, stale and error are designed.

### 11.2 The five compositions

| Template | Real-world use | Native composition | Data contract | Primary actions | Generative allowance |
| --- | --- | --- | --- | --- | --- |
| **Overview** | Broker dashboard, organizer home, partner home, My MDE | `PageShell` + KPI `Card`s + one `Chart` + `PageRows`/`Item` activity list | `metrics[]` (id, label, value, unit, period, asOf), `activity[]` (id, kind, at, actor, recordRef) | Open record, open report, switch period | Ask MDE may **explain** a metric; it may not compute a new number |
| **Records** | Apartments, restaurants, events, attractions, saved places | Search row (`Input` + `Select`) + result `Card`/`EntityCard` grid + `PageEmpty` | `results[]` (recordRef, title, media, facts, unknowns), `total`, `appliedFilters`, `revision` | Select, compare, save, open source | Cards may be drawn by `EntityCard` **or** a gallery card, never both |
| **Management** | Leads, viewings, reservations, orders, attendees | `PageShell width="wide"` + `Table` + row actions + filters | `rows[]` (recordRef, status, owner, timestamps, amounts), `statuses[]` | Update allowed status, assign, open detail | None by default; a generated table must not invent rows |
| **Editor** | Listing, event, venue package, menu item | Route with `PageCard` + `Field` + native upload + review step | `draft` (typed fields), `media[]`, `validation`, `revision` | Save draft, publish (development), cancel | AI may draft text from entered facts; it may not invent amenities or publish |
| **Analytics** | Ticket sales, revenue, funnel, response time | `Card` KPIs + `Chart`/`Breakdown` + `Table` + date range | `series[]`, `breakdown[]`, `table[]`, `definition`, `period`, `currency` | Change period, export (if artifacts enabled), drill down by ID | Ask MDE may summarize; export stays a deterministic operation |

### 11.3 Shared typed dataset contract (proposed module)

Proposed new file: `app/src/lib/mde/discovery-contract.ts` (name illustrative; SAN-1725 owns it).

```ts
export type RecordRef = {
  // The provider is part of the identity: two external providers can both call a record "123".
  provider: "mde" | "exa" | "firecrawl" | "google_places" | "manual";
  kind: "rental" | "restaurant" | "event" | "attraction" | "venue" | "trip";
  recordId: string;      // stable within provider + kind; never an array index
  recordVersion: string; // the record's own version, not the result set's
};

export type Fact<T> = { value: T | null; asOf?: string; source?: string };
// null means unknown. It is never coerced to 0, "", or a guess.

export type DiscoveryResult<T> = {
  ref: RecordRef;
  title: string;
  media: { url: string; provenance: "owner" | "imported" | "none" }[];
  price?: Fact<{ amount: number; currency: "COP" | "USD"; period: "month" | "night" | "ticket" | "event" }>;
  location?: Fact<{ lat: number; lng: number; precision: "exact" | "street" | "neighborhood" }>;
  facts: Record<string, Fact<string | number | boolean>>;
  actions: ("details" | "compare" | "save" | "source")[];
};

export type DiscoveryPage = {
  // Out-of-order safety needs three separate things, not one "revision":
  requestSeq: number;      // order of requests; a reply older than the accepted one is dropped
  resultRevision: string;  // identifies the accepted result set (bumped on acceptance)
  results: DiscoveryResult<unknown>[];
  total: number;
  appliedFilters: Record<string, unknown>;
  stale: boolean;          // a newer request is in flight; prior results stay visible
};
```

Rules that the contract enforces, and that the tests must check:

- Unknown price → `price.value === null`; the card says "price not provided".
- Coordinates outside range, `NaN`, infinite → treated as **absent**, not as `(0,0)`.
- A record without coordinates **stays in the list** and is counted out of the map ("7 of 10 shown").
- A reply whose `requestSeq` is older than the accepted one is discarded, never merged; a visible
  record's `recordVersion` changes only when the canonical record changed, not when a search ran.
- Every contract object is validated at runtime (zod is already a dependency) where it crosses the
  API or tool boundary. TypeScript types erase at runtime, so a tool result is untrusted until
  parsed; the parsed value, not the raw payload, is what reaches a card.
- Selection is by `RecordRef`, so a filter change cannot silently re-point "the second one".

### 11.4 Reuse across domains — the proof that matters

The same `Records` template must render **two genuinely different domains** from fixtures before any
third domain is attempted:

| Fixture | Domain A | Domain B | Must be identical | Must differ |
| --- | --- | --- | --- | --- |
| Card hierarchy | Apartment | Restaurant | media → title → location → price → facts → actions | Fact labels and units |
| Filters | beds, price, neighborhood | cuisine, price, neighborhood | Apply/Reset/Clear semantics | Filter values |
| Compare | rent, size, beds, amenities | capacity, price range, hours | Table structure, unknown handling | Column labels |
| Empty state | "No apartments match these filters" | "No restaurants match these filters" | Component and actions | Noun |

If domain B requires a code branch in the template, the template is wrong — extend the **field
mapping**, not the layout.

### 11.5 Data-to-surface grounding matrix

Every field a card, pin or detail shows has exactly one canonical owner. External providers may
**supplement public discovery**, never assert internal availability.

| Surface field | Canonical source | External supplement allowed | When absent, display | Never |
| --- | --- | --- | --- | --- |
| Price, currency, period | MDE rental/event/venue tables | Only with an explicit "external listing" label | "price not provided" | A range invented from similar records |
| Location | Canonical coordinates | Google Places/geocode, marked `approximate` | Record stays in the list; "location not provided" | A neighbourhood centroid presented as an exact pin |
| Photos | Owner upload, or imported with `provenance` | Source page image with its source labelled | Placeholder tile | A stock or generated image as the property |
| Rating / reviews | **No canonical MDE rating exists** | A provider rating, shown with provider name and `asOf` | Omit the field | A synthesized, blended or rounded-up rating |
| Availability | Canonical inventory only | **Not permitted** | "availability not confirmed" | "Available now" from a web page |
| Opening hours | Canonical venue record | Provider hours with `asOf` | "hours not provided" | Hours inferred from a category |
| Source / provenance | The record's own source field | — | Always shown on the card and detail | An unlabelled external link |
| Save (bookmark) | The viewer's own account | — | "Saved link" with its provider shown | A saved external link presented as an MDE record |
| Event date and venue | Canonical event record | Provider venue details | "date to be confirmed" | A recurring guess |
| Ticket tier and price | Canonical tier rows | — | "tickets not on sale" | A price from a marketing page |
| Owner / broker | Canonical membership | — | Omit the contact block | A guessed agent or phone number |

Three consequences worth stating plainly: MDE has **no rating of its own**, so a rating may appear
only as a provider's own figure with attribution and a date — never blended, averaged or inferred; an external listing is a *lead to a source* and can be **bookmarked** (user-scoped, provider
labelled) but cannot host a viewing request, reservation or ticket; and a bookmark is not a claim that
the listing is available.

### 11.6 Identity propagation — the contract every tool depends on

The model must never be able to say who it is. Identity travels on the request, not in the arguments.

| Hop | What carries identity | What must be true | Evidence today |
| --- | --- | --- | --- |
| Browser → OpenBot server | Session cookie, resolved server-side | The actor is the session's actor; a header or body field is ignored | Native session works; two-user proof pending (SAN-1719) |
| OpenBot → Mastra | Request context: actor id, organization/business id, roles | Populated by the server from the session, not by the model or a tool argument | **Unverified** — the exact installed Mastra request-context API and the adapter's forwarding must be checked (SAN-1720) |
| Mastra → database | Database role plus actor claims; RLS enforces | Every scoped read/write is authorized by the database, not by the tool | `idempotency_keys(actor_id, …)` and RLS-covered tables exist; restricted-role proof pending (SAN-1760) |

Rules that follow, and that a review should check:

1. **No tool argument is an identity.** A payload containing `actor_id`, `user_id` or `business_id` is
   a defect, not a parameter.
2. **The service role is never a customer path.** It may exist for a server-owned operation with an
   explicit, narrow scope; it may not be the fallback when a scoped read fails.
3. **Every write records its actor**, and takes an idempotency key scoped to
   `(actor, operation, key)` — the shape the schema already defines.
4. **A tool result is untrusted input.** Validate it at runtime (§11.3) before it reaches a card, a
   map pin or a rendered total.
5. **The identity proof is a named test, not a sentence.** SAN-1780 owns "Ask MDE knows which customer
   is signed in"; a tool that runs without it is unproven even if the UI looks correct.

---

## 12. Corrected implementation specifications

Only the issues that need real correction are specified here. The other 29 are implementation-ready
in Linear; this document only re-sequences them (§5) and classifies them (§7).

Each specification follows the same shape: identifier and corrected title · problem · objective ·
use cases · current evidence · reuse · component map · corrections · files · numbered steps ·
wireframe/diagram reference · acceptance · pre-merge commands · post-merge verification · references ·
complexity and risk.

> **Commands.** Every `bun` command below assumes `export PATH="$HOME/.bun/bin:$PATH"` and a Bun
> **1.4.3** runtime in a worktree cut from `origin/main` (D-02, D-03). Test filenames are the ones
> the repository already uses; a file named here that does not exist yet is marked *proposed*.

### 12.1 SAN-1723 — Five reusable templates and typed actions

**Corrected title:** *Establish five deterministic native page templates over one typed dataset
contract, with agent-authored surfaces drawn by `OPENBOT_UI` only.*

**Problem.** The issue is correct but couples an optional artifact scope into the baseline, and its
component table can be read as "build these in the A2UI catalog". Templates are **native React**;
only the agent's own surfaces use A2UI.

**Objective.** Five compositions that a broker, organizer, partner and customer can all use with real
scoped data, before any model call.

**Use cases.** Broker overview with 24 listings; organizer analytics with paid orders; partner
requests; customer saved places; a report later.

**Current evidence.** `OPENBOT_UI` and theme exist and are tested (65 + `Breakdown`). No template
module, no typed dataset contract, no template tests. Artifacts are unimplemented for MDE.

**Reuse.** `PageShell`, `PageSection`, `PageRows`, `Item`, `PageEmpty`, `Card`, `Table`, `Chart`,
`Breakdown`, `EntityCard`, native `Select`/`Input`/`DateTimeInput`, existing TanStack Query client.

**Component map.** Overview → `Card`+`Chart`+`PageRows`; Records → `EntityCard`+`Grid`+`PageEmpty`;
Management → `Table`+`Badge`+`Button`; Editor → `PageCard`+`Field`+`Select`+`DateTimeInput`;
Analytics → `Chart`+`Breakdown`+`Table`.

**Corrections.**
1. Remove the artifact dependency from Steps 2–3; artifacts become an optional Step 5 behind
   SAN-1774 (D-12).
2. State explicitly that templates are native; A2UI is for agent-authored surfaces only.
3. Add the two-domain parity proof to acceptance, not just "five compositions exist".

**Files.** Inspect `app/src/components/layout/page-shell.tsx`, `page-parts.tsx`,
`app/src/components/ui/*`, `app/src/lib/copilot/a2ui.ts`. Proposed: `app/src/components/templates/*`
and `app/src/lib/mde/discovery-contract.ts`.

**Steps.**
**1.1** Verify `PageShell`/`PageRows`/`Item` props and the rhythm table; capture the exact
components per template.
**1.2** Write the contract module with `RecordRef`/`Fact`/`DiscoveryPage` and unit tests for unknown,
invalid coordinate and stale-revision behaviour.
**2.1** Build Records first (it is reused by four domains), then Overview, Management, Editor,
Analytics.
**2.2** Fixture every template with two domains; assert no model call on mount by asserting the
request count is zero.
**3.1** Wire one typed action per template to a stub that returns a receipt; assert disabled state
during submit and idempotent retry.
**4.1** Accessibility pass: keyboard order, focus ring, `Escape`, 390px.
**4.2** Run checks, then a signed-in read-only pass on the development deployment.

**Wireframe.** §14.2 (Records), §14.3 (Overview/Analytics). **Diagram.** §15.2.

**Acceptance.** Five compositions render from fixtures with **zero** model calls; two domains share
each layout with no layout branch; malformed record → honest fallback, not a crash; unauthorized
action → server denial surfaced as a notice; keyboard and 390px pass.

**Pre-merge.** `bun test app/tests/mde-templates.test.tsx` (proposed), `bun run format:check`,
`bun run lint`, `bun run typecheck`, `bun run build`, and two real browser fixtures via the existing
harness.

**Post-merge.** Verify the deployed revision, then open each template signed-in at 1440/768/390.

**References.** `docs/app-guidelines.md`; `docs/design-system.md`; `openbot-screen-layout`;
<https://docs.copilotkit.ai/generative-ui/components/standard-catalog> (confirm the component exists
in 1.88.0 before using it).

**Complexity.** Large (5 compositions + contract). **Risk.** Scope creep into domain dashboards;
artifacts creeping back in.

---

### 12.2 SAN-1792 — Standardized discovery cards

**Corrected title:** *One discovery card hierarchy for rentals, restaurants and events, with stable
record IDs and explicit unknowns.*

**Problem.** Correct as written, with one ambiguity: the issue says "EntityCard/Card/Image/…" and the
gallery also ships `showRecord`. Two card renderers on one surface produce inconsistent facts.

**Objective.** A single card anatomy and a single source of truth per field.

**Use cases.** Apartment with photo, COP/month, Laureles, 2 bed, "balcony unknown"; restaurant with
photo, cuisine, price band, hours; event with poster, date, venue, tier price.

**Current evidence.** `EntityCard`, `Image`, `ImageGrid`, `Badge`, `Button`, `Pressable` all exist in
1.88.0. No MDE card, no fixture, no record contract.

**Reuse.** `EntityCard` (A2UI surfaces) **or** a native `Card` composition (deterministic pages).
Pick per surface and record the choice in code.

**Component map.** `EntityCard` → `Image` → `Badge` (price/status) → `Text` facts → `Button`
(Details/Compare/Save) → `Link` (source).

**Corrections.**
1. Add: "one card renderer per surface; `showRecord` is a gallery tool and is not used where
   `EntityCard` is drawn."
2. Add the unknown-value rule from §11.3 to acceptance.
3. Add a long-label fixture (EN/ES) — existing tasks mention it but do not size it.

**Files.** Proposed `app/src/components/discovery/record-card.tsx` + fixture
`app/tests/discovery-card.test.tsx` (proposed).

**Steps.**
**1.1** Define the card anatomy table and the field-to-fact mapping per domain.
**1.2** Build the native card and an `EntityCard` mapping sharing the same mapper.
**2.1** Implement unknown handling (null price → text, not `0`; missing media → placeholder tile).
**2.2** Bind actions to `RecordRef`; emit typed events rather than navigating from inside the card.
**3.1** Fixture three domains, sparse data, long labels, RTL-safe wrapping.
**3.2** Keyboard and 390px; verify the card is a link or a button, not a `div` with `onClick`.

**Wireframe.** §14.2. **Diagram.** §15.1.

**Acceptance.** Three domains share one hierarchy; no fabricated photo/rating/availability; card,
detail and (when present) pin agree on the same ID; no clipped label at 320px.

**Pre-merge.** `bun test app/tests/discovery-card.test.tsx`, format/lint/typecheck/build, one browser
fixture.

**Post-merge.** Signed-in pass on two domains; record screenshots.

**References.** Standard catalog `EntityCard`; `docs/app-guidelines.md`.

**Complexity.** Medium. **Risk.** Diverging from `EntityCard`'s prop names; drifting into a second
card system.

---

### 12.3 SAN-1768 — Trusted photos and safe navigation

**Corrected title:** *Grounded media provenance and validated outbound links across discovery.*

**Problem.** Correct intent, one factual error to fix: the issue's component list implies
`LinkCard`/`Citation` are available. They are **withheld** because they fetch favicons from Google.

**Objective.** Every image and link in a card came from a lawful, recorded source; every outbound
link is validated and labelled.

**Use cases.** An owner-uploaded apartment photo; an imported listing photo with its source; an
external listing link that opens in a new tab with `rel="noopener noreferrer"`.

**Current evidence.** Omission is asserted in `a2ui.test.tsx`; no MDE media record; no link
validation module.

**Reuse.** `Image`, `ImageGrid`, `Link`, native upload, existing storage.

**Corrections.** Replace `LinkCard`/`Citation`/`Favicon` with `Link` + Markdown footnote; add an
allowlist/URL-shape validator; record `provenance` on every media item.

**Files.** Proposed `app/src/lib/mde/media.ts` and `links.ts`; SAN-1769 upload path.

**Steps.**
**1.1** Define provenance states (`owner`, `imported`, `none`) and the display rule for each.
**1.2** Define the URL validator: https only, no `javascript:`, no credentials in URL, host allowlist
for trusted sources, external link labelled.
**1.3** Define the **server-side** fetch rules for imported media, because format validation is not
fetch safety: resolve redirects *before* the allowlist check, block private and link-local addresses
(SSRF), cap size and content type, and store the final host and redirect chain with the provenance.
**2.1** Implement and unit-test both modules.
**2.2** Wire the card and detail to them; never render an unvalidated URL.
**3.1** Tests: `javascript:` URL, data URL, mixed content, credentials in URL, redirect chain.
**3.2** Accessibility: meaningful `alt`, link purpose in text.

**Wireframe.** §14.2. **Diagram.** §15.1.

**Acceptance.** No image without provenance; no link that fails the validator; external links are
labelled and open safely; a broken image degrades to a placeholder, not a broken icon.

**Pre-merge.** `bun test app/tests/mde-media.test.ts`, format/lint/typecheck/build.

**Post-merge.** Signed-in card review; confirm no request to `google.com/s2/favicons`.

**References.** `a2ui.ts` omission comment; <https://owasp.org/www-project-cheat-sheets/> URL
validation guidance; `docs/api-and-migrations.md` for any storage contract change.

**Complexity.** Medium. **Risk.** Imported media without rights; a validator that blocks legitimate
CDN URLs.

---

### 12.4 SAN-1778 — Chat, map and details side by side

**Corrected title:** *A discovery workspace that puts the conversation, grounded results, map and
selected record on one surface using `DetailPanel`.*

**Problem.** The issue is close, but it must state the native pattern: the selection lives in the
**search parameter**, and `DetailPanel` decides beside-pane vs sheet. Any new dialog is a defect.

**Objective.** One surface where selecting a card, a pin or a row opens the *same* record without a
model call, and Back restores the previous camera.

**Use cases.** Desktop 1440: chat | results | map+detail. Tablet 768: two surfaces. Mobile 390:
one surface at a time with an explicit switch.

**Current evidence.** `DetailPanel` exists with `detailFitsBeside` and focus management. No MDE
workspace route, no map, no selection state.

**Reuse.** `DetailPanel`, native sidebar, composer, TanStack Router search params, TanStack Query.

**Corrections.**
1. Replace "DetailPanel/Sheet" language with `DetailPanel` + search parameter.
2. State that the map **never** mounts twice (one instance, moved by layout, not re-created).
3. Add "Back returns to the same camera and scroll position" to acceptance.

**Files.** Proposed `app/src/routes/_authed/_app/search.tsx` (or the domain route chosen by
SAN-1727); `app/src/components/layout/detail-panel.tsx` (reuse).

**Steps.**
**1.1** Decide the route and the search-param shape (`?record=…&kind=…&panel=map`).
**1.2** Verify `DetailPanel` props and the focus-return behaviour.
**2.1** Compose chat + results + map/detail; keep one map instance across breakpoints.
**2.2** Wire selection: card → param → panel + pin highlight; pin → param → card highlight.
**3.1** Back/reload restores selection and camera; a new result revision clears stale selection.
**3.2** 1440/768/390; keyboard; Escape; no overflow.

**Wireframe.** §14.1–§14.3. **Diagram.** §15.3.

**Acceptance.** Same ID in card, pin and detail; no extra model call on selection; Back restores
camera; no duplicate map; no focus theft; 390px usable with one hand.

**Pre-merge.** `bun test app/tests/discovery-workspace.test.tsx` (proposed) + browser fixture,
format/lint/typecheck/build.

**Post-merge.** Signed-in three-breakpoint pass; screenshots.

**References.** `detail-panel.tsx`; `openbot-screen-layout`; Google Maps JS API (for the adapter's
lifecycle) — SAN-1785 owns the adapter itself.

**Complexity.** Large. **Risk.** Two map instances; selection by array index; layout that hides the
composer.

---

### 12.5 SAN-1797 — Mobile map, card and detail browsing

**Corrected title:** *Make the discovery workspace usable at 390px and 320px using the panel's own
narrow-window mode.*

**Problem.** "Native detail sheet" reads as a new dialog. It is not: `DetailPanel` already renders a
sheet under 800px. The task is about **navigation, focus and state preservation**, not a new
component.

**Objective.** One active surface at a time, with the selection preserved when switching, and no
horizontal overflow.

**Use cases.** Open a property at 390px; switch to map; Back to list with the same scroll position;
keyboard-only on a tablet.

**Current evidence.** `DetailPanel` handles the sheet and repeats pending approvals. No MDE mobile
fixture beyond the homepage 390px check.

**Reuse.** `DetailPanel`, native sheet, composer.

**Corrections.** Remove "build a detail sheet"; add "the composer remains reachable"; add 320px.

**Files.** `app/src/components/layout/detail-panel.tsx` (reuse); layout component from 1778.

**Steps.**
**1.1** Measure the current breakpoints and what `detailFitsBeside` implies at 768/390/320.
**1.2** Decide the surface switch control and its accessible name.
**2.1** Implement the one-surface-at-a-time layout without unmounting the map.
**2.2** Preserve scroll, selection and draft across switches.
**3.1** Touch target ≥ 44px for the switch; focus returns to the trigger.
**3.2** Test 390 and 320, portrait and landscape, both themes.

**Wireframe.** §14.3. **Diagram.** §15.3.

**Acceptance.** No horizontal scroll at 320px; selection survives every switch; composer reachable;
Escape closes detail; map does not reload tiles on switch.

**Pre-merge.** Browser fixture at both widths; format/lint/typecheck.

**Post-merge.** Real device or DevTools emulation, signed in.

**References.** WCAG 2.2 (target size, reflow); `detail-panel.tsx`.

**Complexity.** Medium. **Risk.** Rebuilding the sheet; hiding the composer.

---

### 12.6 SAN-1731 — Stripe payments and ticketing (UI corrections)

**Corrected title:** *Ticket purchase UI over a TEST-mode Stripe flow where the webhook, not the
redirect, establishes the paid result.*

**Problem.** Correct task; three UI corrections are needed for consistency with the catalog and the
prelaunch rules.

**Corrections.**
1. **Totals are server-calculated.** `Breakdown` is `writable: ["items"]` by design, so it must never
   be the input to a payment. Show server-computed line items read-only and use `Breakdown` only to
   display them; an edited total in a generative surface is a client-side wish, not a price.
2. The success screen must render **pending** until the signed webhook confirms; a redirect is not
   proof.
3. No card details ever enter chat or a generative surface; checkout is a native provider flow.

**Files.** Domain purchase route owned by SAN-1731; `a2ui-breakdown.tsx` reuse; existing payment
components.

**Steps.** **1.1** Verify the existing TEST payment path and webhook handler. **1.2** Specify the
three states (pending, paid, failed) with exact copy. **2.1** Build the order review with
`Breakdown`. **2.2** Build the pending/paid screens reading the order, not the URL. **3.1** Test
double-submit, out-of-order webhook, capacity conflict. **3.2** Prove one order → exactly N tickets.

**Acceptance.** Redirect without webhook never shows "paid"; duplicate webhook issues no extra
tickets; capacity conflict refunds/denies atomically; total equals the sum of lines.

**References.** Stripe webhook idempotency; `docs/api-and-migrations.md`.

**Complexity.** Large (domain). **Risk.** Treating the redirect as success; live keys.

---

### 12.7 SAN-1774 — Native artifacts, reports and sharing (scope correction)

**Problem.** Correct capability, but it must not be a prerequisite for SAN-1723, and v1.2.7 artifact
storage/ACL must be verified before MDE enables it.

**Corrections.** Mark it **optional** in the UI roadmap; require proof of (a) artifact origin
isolation, (b) private-by-default access, (c) export formats actually supported per artifact kind,
(d) no business write through an artifact.

**Files.** Native artifact routes/components; no MDE-specific renderer.

**Steps.** **1.1** Verify the v1.2.7 artifact capability against the pinned image. **1.2** Decide
enable/disable per MDE tenant. **2.1** If enabled, wire one report from canonical read data.
**2.2** Test private sharing and revocation. **3.1** Prove export does not exceed the viewer's scope.

**Acceptance.** A report contains only the requester's authorized data; a revoked share stops
working; disabling artifacts leaves every dashboard functional.

**Complexity.** Medium. **Risk.** Enabling an unverified storage path; reports that leak scope.

---

### 12.8 SAN-1798, SAN-1801, SAN-1802 and SAN-1771 — planning integrity

**Executed on 2 December 2026.** The former single epic was split into three (§1.1). SAN-1798 now
owns customer discovery, SAN-1801 business workspaces, SAN-1802 the mobile/recovery/accessibility
gate. Three containers were re-parented (SAN-1771, SAN-1723 and SAN-1722 under SAN-1798; SAN-1772
under SAN-1801) and two issues moved to the gate epic (SAN-1796, SAN-1797). No status, evidence or
child scope changed.

**Still open for the owner.**

1. **SAN-1771 remains `Done`** while ten children are unbuilt. Reopen it or convert it to an explicit
   container; until then treat it as a container, never as delivery.
2. **SAN-1798's text still needs the corrections in §9** — the readiness arithmetic and the
   `DetailPanel` wording. The epic map now points at them; the register body is unchanged.
3. **The two new epics need an owner and a first acceptance date.** Being unassigned is part of why
   the old ring drifted.

---

## 13. Parallel agent implementation plan

### 13.1 What is actually assigned today

| Claim | Verified state | Correction |
| --- | --- | --- |
| "Agent 1 owns SAN-1791" | Assignee is **S K**; issue In Progress | True |
| "Agent 1 owns PR #43" | PR #43 is **merged** (18:18:17Z) and authored by the `amoai-tech` account on branch `san-1791/discover-recipient` | The work is **finished, not active**. Agent 1's next task is acceptance, not implementation |
| "Agent 2 will start SAN-1792" | SAN-1792 is Todo, unassigned, 5% | Correct next owner, but it must start with the **record contract**, not the component |
| "Five agents proposed" | Only S K has assignments | Treat every lane except Agent 1 as **proposed** |

### 13.2 Worktrees

New worktrees under `/home/sk/mde-open-wt/`, one per lane, all cut from `origin/main`:

| Lane | Worktree | Branch |
| --- | --- | --- |
| Contract | `san-1725-discovery-contract` | `san-1725/discovery-contract` |
| Cards | `san-1792-discovery-cards` | `san-1792/discovery-cards` |
| Map | `san-1785-map-adapter` | `san-1785/map-adapter` |
| Workspace | `san-1778-discovery-workspace` | `san-1778/discovery-workspace` |
| Recovery | `san-1796-search-recovery` | `san-1796/search-recovery` |
| Templates | `san-1723-page-templates` | `san-1723/page-templates` |

Rules: never reuse the dirty primary checkout (D-02); never push to another lane's branch; remove a
worktree only after its PR is merged **and** its commits are preserved.

### 13.3 Lanes

| Lane | Agent | Scope | Files owned | Shared contract consumed | Independent? | Join point |
| --- | --- | --- | --- | --- | --- | --- |
| **L0 — Acceptance** | Agent 1 | Finish 1791/1743/1722/1790 acceptance; no new feature code | none new; read-only QA | identity (1719) | Yes, but needs QA accounts | Feeds every 80%+ claim |
| **L1 — Contract** | Agent 2 | SAN-1725 record/result/selection contract + unit tests | `app/src/lib/mde/discovery-contract.ts` (proposed) | none | **Yes — first** | Publishes the contract to L2/L3/L4 |
| **L2 — Cards & filters** | Agent 2 | SAN-1792, then 1793, 1794 | `app/src/components/discovery/*`, card/filter tests | L1 | Yes, fixtures only | Joined by L1's contract; joins L3 at selection |
| **L3 — Map & workspace** | Agent 3 | SAN-1785 adapter contract, then 1778, 1797 | `app/src/components/maps/*`, workspace route, `detail-panel.tsx` | L1 | Contract work yes; real tiles need provider config | Joins L2 at `RecordRef`; joins L0 for signed-in proof |
| **L4 — Identity & data** | Agent 4 | SAN-1719, 1760, 1768, 1762 integration, 1726/1795 | identity mapping, media/link contract, saved-place persistence | L1 for media refs | Partly; needs Supabase | Joins L2 at save; joins L3 at real records |
| **L5 — QA & dashboards** | Agent 5 | SAN-1796 recovery, SAN-1766 harness extension, 1770/1773/1774 verification | recovery tests, QA fixtures | all | No — needs lanes 1–4 | Final integration and evidence |

### 13.4 Merge order and conflicts

**Merge order:** `L1` → `L2` (cards) → `L3` (map contract) → `L2` (filters, compare) → `L3`
(workspace, mobile) → `L4` (save/media) → `L5` (recovery/QA).

| Shared file | Risk | Owner | Rule |
| --- | --- | --- | --- |
| `app/src/lib/copilot/a2ui.ts` | **Critical** | *nobody* by default | No lane may add, remove or re-order catalog components. SAN-1785 must not re-enable `Map`. |
| `app/src/routes/_authed/_app/index.tsx` | High | Agent 1 (1791/1743) | Other lanes must not edit the home route; they add routes of their own |
| `app/src/components/layout/detail-panel.tsx` | High | Agent 3 | Reuse only; a change needs its own PR and review |
| `app/src/lib/mde/discovery-contract.ts` | High | Agent 2 (L1) | Additive changes only after it lands; consumers pin the shape |
| `app/src/theme.css`, `tokens/` | Critical | nobody | No UI task changes a token (design-system rule) |
| `app/tests/*` fixtures | Medium | per-lane files | Never edit another lane's fixture to make it pass |

### 13.5 Diagram — lanes and joins

```mermaid
flowchart TD
  subgraph L0["L0 Acceptance (Agent 1)"]
    A0["3 Verify hosted signed-in"]
  end
  subgraph L1["L1 Contract (Agent 2)"]
    A1["7 Publish RecordRef and DiscoveryPage"]
  end
  subgraph L2["L2 Cards and filters (Agent 2)"]
    A2["8 Discovery cards"]
    A3["10 Filters and sort"]
    A4["11 Compare"]
  end
  subgraph L3["L3 Map and workspace (Agent 3)"]
    A5["13 Map adapter contract"]
    A6["14 Workspace layout"]
    A7["15 Mobile behaviour"]
  end
  subgraph L4["L4 Identity and data (Agent 4)"]
    A8["9 Trusted media and links"]
    A9["12 Saved places"]
  end
  subgraph L5["L5 QA (Agent 5)"]
    A10["16 Progress and recovery"]
    A11["Prove two-user isolation"]
  end
  A1 --> A2
  A1 --> A5
  A2 --> A3
  A2 --> A4
  A5 --> A6
  A6 --> A7
  A8 --> A2
  A2 --> A9
  A3 --> A10
  A6 --> A10
  A0 --> A11
  A4 --> A11
  A7 --> A11
  A9 --> A11
```

### 13.6 Pre-integration tests per lane

| Lane | Must pass before joining |
| --- | --- |
| L1 | Contract unit tests: unknown, stale revision, invalid coordinates, selection by ref |
| L2 | Card fixture for three domains; filter Apply/Reset; compare unknown ≠ zero |
| L3 | Adapter contract tests with a mocked provider; keyboard selection; no duplicate instance |
| L4 | Media validator; save idempotency; two-user denial |
| L5 | Stop/Retry/refresh; denied action; mobile |

---

## 14. Corrected wireframes

**These are proposed layouts, not screenshots.** They are drawn for the native primitives that
exist, annotated with tokens and components, and checked against `DetailPanel`'s real behaviour. No
wireframe here shows a working feature, and no sample price, photo, rating or address is live data.

**Annotation legend.** `[token]` = semantic token from `tokens/src/scheme.ts`. `{Component}` = a real
component. `⟂` = explicitly *not* a dialog. Surfaces follow design-system order:
`sidebar` (frame) < `background` (panel) < `card` < `popover`.

### 14.1 Discover homepage (SAN-1791)

**Desktop 1440.**

```text
┌───────────────┬─────────────────────────────────────────────────────────────┐
│ MDE AI        │                                                             │
│ Ask MDE       │            Ask MDE                                          │
│ Discover  ◀   │            {Text} 32/600  [foreground]                      │
│ My MDE        │            {Text} 15/400  [muted-foreground]                │
│ Business *    │                                                             │
│               │  ┌───────────────────────────────────────────────────────┐  │
│ History       │  │ {Composer} one instance                              │  │
│  · Laureles   │  │ [TextArea fill=background border=border]           │  │
│  · Salsa      │  │ ...question...                    [Send] {Button}   │  │
│               │  └───────────────────────────────────────────────────────┘  │
│               │                                                             │
│               │  {Grid} 2 cols (768) / 3 cols (1440)  gap-3                 │
│               │  ┌────────────┐ ┌────────────┐ ┌────────────┐               │
│               │  │{Card}      │ │ Rentals    │ │ Restaurants│               │
│               │  │bg-card     │ │ {Icon}     │ │ {Icon}     │               │
│               │  │border      │ │ {Text}     │ │ {Text}     │               │
│               │  └────────────┘ └────────────┘ └────────────┘               │
│               │  Events / Nightlife / Explore / Trips                      │
│               │  (a topic fills the composer draft; it never sends)        │
└───────────────┴─────────────────────────────────────────────────────────────┘
* Business row only for a member of a business.
```

**Mobile 390 / 320.**

```text
┌──────────────────────────────┐
│ MDE AI              [Menu]   │  {Sheet} from sidebar token
│ Ask MDE                      │
│ {Text} 24/600 [foreground]   │
│ {Composer}  full width       │
│  [TextArea]        [Send]    │
│ {Grid} 1 col, gap-3          │
│  [Rentals]                   │
│  [Restaurants]               │
│  [Events] …                  │
│ No horizontal scroll.        │
└──────────────────────────────┘
```

**States.** No conversation yet → topics only. Roster unresolved → topics hidden and one honest
notice. Recipient ambiguous → refuse, keep the draft. Send fails → draft and files restored.

### 14.2 Discovery results (SAN-1725/1792/1793)

**Desktop 1440 — chat | results | map or detail.**

```text
┌──────────┬───────────────────────────────┬──────────────────────────────┐
│ sidebar  │ Ask MDE            [Filters]  │ {DetailPanel} beside         │
│ [sidebar]│ {Text} "Laureles, 2 bed"      │                              │
│          │                               │ Map OR selected record        │
│          │ {Row} applied filters         │ [background] {Card}          │
│          │ [Badge]2 bed × [Badge]<3M ×   │ ┌──────────────────────────┐ │
│          │                               │ │ {Image} provenance=owner │ │
│          │ {EntityCard} × N              │ │ {Text} title             │ │
│          │ ┌───────────────────────────┐ │ │ {Badge} COP 3.0M/month   │ │
│          │ │{Image} [Badge] source     │ │ │ facts / unknown          │ │
│          │ │{Text} title  {Text} area  │ │ │ {Tabs} About · Location  │ │
│          │ │facts · unknown            │ │ │ {Button} Request viewing │ │
│          │ │[Details][Save][Compare]   │ │ │ {Link} Original source   │ │
│          │ └───────────────────────────┘ │ └──────────────────────────┘ │
│          │ …                             │  ⟂ not a modal              │
│          │ {Composer} one instance       │                              │
└──────────┴───────────────────────────────┴──────────────────────────────┘
```

**Mobile 390 / 320 — one surface at a time.**

```text
┌──────────────────────────┐   ┌──────────────────────────┐
│ ‹ Back   Results  [Map]  │   │ ‹ Back   Map     [List]  │
│ {EntityCard}             │   │  real tiles, pins        │
│ [Details][Save][◻]       │   │  {DetailPanel} sheet on  │
│ …                        │   │  selection (native)      │
│ {Composer}               │   │  [Attribution]           │
└──────────────────────────┘   └──────────────────────────┘
```

**Detail on 390.** Selecting "Details" opens the **sheet** that `DetailPanel` already renders below
its width threshold; Back closes it and restores the list scroll. No new dialog component.

**States.**

| State | What the person sees |
| --- | --- |
| Loading (first) | Skeleton cards matching the real card height; no fake prices |
| Refreshing | Prior results stay, one `PulseIndicator` + "Updating…" in `muted-foreground` |
| Empty | `PageEmpty`: "No apartments match these filters", with **Change filters** and **Clear all** |
| Filter too strict | Explain which hard filter excluded everything; never auto-relax |
| Partial | Records without coordinates stay listed; map says "7 of 10 shown" |
| Denied | One sentence, no payload, no privileged fallback |
| Error | Preserve prior results, `showNotice`, **Retry** |
| Selected | Card, pin and panel agree on the same `RecordRef` |

### 14.3 Sales dashboard (SAN-1723 Overview/Analytics, SAN-1770)

```text
┌──────────┬──────────────────────────────────────────────────────────────┐
│ sidebar  │ Revenue                         Period: [This month ▾]     │
│          │ {PageShell} title + description + one primary verb           │
│          │                                                              │
│          │ {PageSection} "This month"                                   │
│          │ ┌────────┐┌────────┐┌────────┐┌────────┐                     │
│          │ │{Card}  ││{Card}  ││{Card}  ││{Card}  │  KPI, tabular-nums  │
│          │ │Paid    ││Refunded││Check-in││Net     │  real aggregates    │
│          │ └────────┘└────────┘└────────┘└────────┘                     │
│          │                                                              │
│          │ {PageSection} "Sales by event"                                │
│          │ {PageRows} + {Chart} bar, one series colour per series       │
│          │                                                              │
│          │ {PageSection} "Orders"                                        │
│          │ {PageRows} rows of {Item size="sm"} + {Separator}             │
│          │  [Badge]status  · event · buyer · amount · chevron           │
└──────────┴──────────────────────────────────────────────────────────────┘
```

Rules: zero denominator → "Not available", never `0%`; refunds shown separately; check-ins are
distinct valid scans; the page is complete without AI; "Ask MDE" is an affordance, not the only path.

### 14.4 Compare (SAN-1794)

```text
┌───────────────────────────────────────────────────────────────┐
│ Compare 3 apartments                        [Clear] [Close]   │
│ {Table} sticky first column, horizontal scroll inside the box │
│                │ Apartment A │ Apartment B │ Apartment C      │
│ Rent / month   │ COP 3.0M    │ COP 3.2M    │ COP 3.8M         │
│ Bedrooms       │ 2           │ 2           │ 2                │
│ Size           │ 78 m²       │ not provided│ 92 m²            │
│ Balcony        │ not provided│ not provided│ yes              │
│ Source         │ {Link}      │ {Link}      │ {Link}           │
│ [Open]         │ [Open]      │ [Open]      │ [Open]           │
└───────────────────────────────────────────────────────────────┘
```

"not provided" is text, not an empty cell and not "No". The table never invents a row for a record
that failed to load; it shows the record's honest partial state.

### 14.5 Responsive and accessibility checklist for every wireframe

| Check | 1440 | 768 | 390 | 320 |
| --- | --- | --- | --- | --- |
| No horizontal page scroll | ✓ required | ✓ | ✓ | ✓ |
| One composer, reachable | ✓ | ✓ | ✓ | ✓ |
| Detail opens beside / sheets | beside | beside or sheet | sheet | sheet |
| Focus ring visible on every control | ✓ | ✓ | ✓ | ✓ |
| `Escape` closes detail, returns focus | ✓ | ✓ | ✓ | ✓ |
| Selection survives Back and reload | ✓ | ✓ | ✓ | ✓ |
| Light and dark from the same classes | ✓ | ✓ | ✓ | ✓ |
| Text zoom 200% without clipping | ✓ | ✓ | ✓ | ✓ |

---

## 15. Diagrams

Every diagram below was parsed with **Mermaid 11.17.1** (the version resolved in this repository's
`node_modules`) before this document was committed; §18.3 records the exact method and result.
Parsing proves the syntax renders. It does **not** prove the architecture exists.

### 15.1 Ownership and trust boundaries

```mermaid
flowchart LR
  subgraph Client["Native OpenBot client"]
    UI["Routes, composer, DetailPanel"]
    CAT["OPENBOT_UI catalog"]
    GAL["Granted gallery tools"]
  end
  subgraph Runtime["OpenBot runtime"]
    CONV["Conversation and history"]
    SERVER["Authorized server API"]
  end
  subgraph Agents["Agent layer"]
    ASK["Ask MDE skills"]
    MASTRA["Native Mastra tools and workflows"]
  end
  subgraph Data["Canonical data"]
    SUPA["MDE Supabase: profiles, roles, RLS, RPCs"]
    EXT["Google Maps and Places, public research"]
  end
  UI --> CONV
  UI --> CAT
  UI --> GAL
  CONV --> SERVER
  SERVER --> ASK
  ASK --> MASTRA
  MASTRA --> SUPA
  MASTRA --> EXT
  SERVER -.->|"actor scope enforced here"| SUPA
  CAT -.->|"draws only, never authorizes"| UI
  GAL -.->|"typed action, then server check"| SERVER
```

Reading rule: an arrow into `SUPA` is not permission. The server and RLS decide; the catalog and the
map only draw.

### 15.2 Correct delivery order

Node numbers match the tracker order in §5 and the roadmap in §16.

```mermaid
flowchart TD
  P11["1.1 Contract module and unit tests"]
  P12["1.2 Card anatomy for three domains"]
  P21["2.1 Native cards plus fixtures"]
  P22["2.2 Media and link validators"]
  P31["3.1 Map adapter contract, mocked provider"]
  P32["3.2 Workspace layout with DetailPanel"]
  P41["4.1 Filters and sort"]
  P42["4.2 Compare selected records"]
  P51["5.1 Mobile and keyboard behaviour"]
  P52["5.2 Progress, Stop and Retry"]
  P61["6.1 Signed-in two-user acceptance"]
  P62["6.2 Deployed revision and evidence"]
  Q{"Acceptance passes?"}
  P11 --> P12
  P12 --> P21
  P22 --> P21
  P11 --> P31
  P21 --> P32
  P31 --> P32
  P21 --> P41
  P21 --> P42
  P32 --> P51
  P41 --> P52
  P32 --> P52
  P51 --> P61
  P52 --> P61
  P42 --> P61
  P61 --> Q
  Q -->|No| R["Fix the owning task and retest"]
  R --> P52
  Q -->|Yes| P62
```

### 15.3 Selection and viewport state

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Results: accepted result revision
  Results --> Selected: card or pin selected
  Selected --> Results: Back or Escape
  Selected --> Detail: Details action
  Detail --> Selected: Back
  Results --> Refreshing: new query accepted
  Refreshing --> Results: newer revision accepted
  Refreshing --> Stale: request failed
  Stale --> Results: Retry accepted
  Stale --> Refreshing: automatic retry allowed
  Results --> Empty: zero matching records
  Empty --> Refreshing: filters changed
  Results --> Denied: server refuses read
  Denied --> Results: scope restored
```

Rules encoded here: selection survives a refresh **only** if the record is still in the accepted
revision; `Stale` keeps the last valid results visible; `Denied` never falls back to a privileged
read.

### 15.4 Failure and recovery for one turn

```mermaid
flowchart TD
  A["Person sends a question"] --> B{"Stream started?"}
  B -->|No| C["Composer keeps text and files"]
  C --> D["Retry with the same intent key"]
  B -->|Yes| E{"Tool returned grounded results?"}
  E -->|Yes| F["Cards and optional map"]
  E -->|No, provider down| G["Keep last safe results, show notice"]
  E -->|No, denied| H["Explain access denied, no payload"]
  F --> I{"Consequential action?"}
  I -->|No| J["Done"]
  I -->|Yes| K["Review and explicit consent"]
  K --> L{"Server persisted a receipt?"}
  L -->|Yes| M["Show receipt and next action"]
  L -->|Unknown| N["Reconcile before any retry"]
  L -->|No| O["Error, nothing written"]
  N --> P{"Receipt found?"}
  P -->|Yes| M
  P -->|No| D
  G --> D
  H --> J
```

The `Unknown` branch is the one most implementations miss: a lost response is not a failure and not a
success. It is a reconciliation.

### 15.5 Where the two user journeys join

```mermaid
flowchart TD
  D1["Sign in with MDE identity"] --> D2["Discover homepage"]
  D2 --> D3["Ask MDE question"]
  D3 --> D4["Grounded cards"]
  D4 --> D5["Selected record"]
  D5 --> D6["Viewing request"]
  D6 --> D7["Persisted lead and showing"]
  D7 --> D8["My MDE shows requested status"]
  D7 --> D9["Broker sees the same request"]
  D9 --> D10["Broker responds"]
  D10 --> D11["Customer sees updated status"]
  B1["Broker signs in"] --> B2["Broker workspace"]
  B2 --> B3["Listing editor"]
  B3 --> B4["Canonical listing"]
  B4 --> D4
  S1["Super Admin signs in"] --> S2["Users, roles, records, audit"]
  S2 -.->|"authorized CRUD only"| B4
  S2 -.->|"no access to private chat"| D7
```

---

## 16. Roadmap and the next five executable tasks

### 16.1 Roadmap

| Ring | Issues | Exit criterion |
| --- | --- | --- |
| **Core — first real proof** | 1725, 1792, 1793, 1794, 1785 (contract), 1778, 1797, 1727, 1762, 1719, 1766 | One signed-in rental journey with two users, real records, real receipt, 390px |
| **MVP** | 1743, 1791 (acceptance), 1796, 1726, 1795, 1768, 1730, 1732, 1729, 1731, 1744, 1770, 1773 | Second and third domains through the same templates; payments in TEST mode |
| **Post-MVP** | 1745, 1737, 1736, 1739, 1774, 1767 | Trips, memory/routines, reports, monitoring |
| **Advanced** | 1786, 1787, 1788, 1789 | Map-aware search, nearby, routes, Places details |

**Promoted into Core:** basic error, latency and tool tracing (SAN-1767). The first vertical is not
"done" without it; its dashboards, cost reporting and alerting stay post-MVP.

**Ring ownership:** Core and MVP are split across SAN-1798 (customer discovery) and SAN-1801
(business workspaces); **SAN-1802 runs continuously in parallel** — it gates *completion claims*, never the start of
development, and a feature ring cannot be called done while its acceptance is unproven.

**Never in the critical path:** artifacts (1774), investment (1739), routines (1736),
memory/connections (1737), advanced map (1786–1789), any public-launch certification work.

### 16.2 Next five executable tasks

Chosen because each can start **today**, needs no unreleased dependency, and unblocks more than it
consumes.

| # | Task | Owner | Why now | Definition of done |
| --- | --- | --- | --- | --- |
| 1 | **SAN-1725** — shared record/result contract | Agent 2 | Pure module + unit tests; unblocks 1792, 1793, 1794, 1785, 1778 | `RecordRef`/`Fact`/`DiscoveryPage` merged with tests for unknown, stale, invalid coordinates |
| 2 | **SAN-1792** — discovery cards | Agent 2 (after 1725) | Fixture-only; no data or map dependency | Three domain fixtures, sparse data, 320px, same ID as detail |
| 3 | **SAN-1785** — map adapter contract (no provider yet) | Agent 3 | The contract, validation and mocked-provider tests do not need keys | Typed pin contract + adapter interface + tests rejecting `NaN`/out-of-range/duplicate/approximate-as-exact |
| 4 | **SAN-1768** — media provenance and link validation | Agent 4 | Independent of UI; prevents a whole class of defects | Validator module + tests for `javascript:`, data URLs, credentials, unlabelled external links |
| 5 | **SAN-1796** — honest progress and recovery | Agent 5 | Native Stop/Retry already exists; this is proof plus copy | Failed turn keeps prior results; Stop during a write reconciles; Retry does not duplicate |

**Explicitly not next:** SAN-1778 and SAN-1797 (they need 1792 + 1785), SAN-1723 (needs 1725),
SAN-1730/1729 (second and third domains — after the first vertical), SAN-1771/1772 (coordination
only).

### 16.3 Decisions the owner has to make

These block a *choice*, not the work. Each lane can proceed until it needs the answer.

| # | Decision | Why it matters | Default if nobody decides | Blocked work |
| --- | --- | --- | --- | --- |
| 1 | SAN-1771: reopen it, or convert it to an explicit container? | A `Done` epic over unbuilt children misleads every agent | Treat it as a container; do not cite it as delivery | Nothing blocks; the record stays wrong |
| 2 | Which Google Cloud project, Map ID and restricted browser key, and what monthly cap? | Without it the map is a labelled list | Ship UI-08 as "list only", keep the adapter behind a flag | UI-08, UI-07 map half |
| 3 | Are rentals/restaurants dedicated routes, or is discovery chat-first? | Changes routing for 1727/1778 and the sidebar | Chat-first with a `?record=` detail parameter (matches `DetailPanel`) | 1778, 1797 |
| 4 | English-only for the MVP, with PR #40 deferred? | Sizing and copy review | English only; Spanish after the first vertical | Copy review, none technical |
| 5 | Native artifacts on or off for MDE? | Optional feature with an unverified storage path | Off; dashboards must work without them | 1774 only |
| 6 | Are the three `Done` issues kept at 60–65% evidence, or reopened? | Status honesty vs churn | Keep status, publish evidence (as §5.2 does) | Nothing |
| 7 | `EntityCard` or `showRecord` as the canonical discovery card? | Two renderers produce two fact sets | `EntityCard` on agent surfaces, native `Card` on deterministic pages | 1792 |
| 8 | Which two customer, one broker and one admin QA identities? | Every 80%+ claim needs two real users | Fixtures only; epic caps at 60% | UI-10, UI-13, UI-14 |

---

## 17. Test and deployment verification plan

### 17.1 Environment

```bash
export PATH="$HOME/.bun/bin:$PATH"     # D-03: bun is not on PATH in a non-login shell
bun --version                          # must print 1.4.3 (package.json packageManager)
cd /home/sk/mde-open-wt/<lane>
git status --short                     # must be clean before measuring
git rev-parse HEAD                     # record the exact SHA in the PR
bun install --frozen-lockfile
bun run generate:app-config
```

### 17.2 Repository checks (in this order)

```bash
bun run format:check
bun run lint
bun run typecheck
bun run build
bun run test:ci
```

Focused suites first, then the full run. The repository's browser harness is opt-in; PR #43 used:

```bash
OPENBOT_APP_BROWSER=1 OPENBOT_APP_ENGINES=chromium,webkit \
OPENBOT_APP_SHOTS=/tmp/<lane>-shots bun test app/tests/<fixture>.test.tsx
```

A skipped browser suite is **not** a pass. A disabled check is not a fix. A green CI run is not a
user journey.

### 17.3 The twelve real-world acceptance scenarios

These are test scenarios, not claims that inventory, availability or booking exists.

| # | Domain | Request | Proof required | Owner |
| --- | --- | --- | --- | --- |
| A1 | Rentals | "Furnished apartments in Laureles under COP 3M" | Grounded cards with real IDs; matching pins; no invented price | 1727 / 1762 |
| A2 | Filters | "Only two bedrooms" | Exact filtered set; context retained; no silent relaxation | 1793 |
| A3 | Comparison | "Compare the first three" | The three **selected** records in the table, unknown ≠ zero | 1794 |
| A4 | Details | "Show the second apartment" | Correct record opens; no extra model call | 1792 / 1778 |
| A5 | Viewing | "Request a viewing Saturday" | Explicit consent → one persisted lead + showing → read-back | 1727 / 1762 |
| A6 | Restaurants | "Romantic restaurant in Provenza" | Grounded cards, details, location | 1730 |
| A7 | Events | "Salsa events this weekend" | Actual events and dates; supported ticket action only | 1729 / 1731 |
| A8 | Trips | "Plan three days in Medellín" | Structured itinerary over grounded stops; estimates labelled | 1745 |
| A9 | Memory | "Remember I prefer Laureles" | User-scoped preference, correctable and removable | 1737 |
| A10 | Recovery | Refresh after a completed search | Conversation and supported visual content restored | 1796 |
| A11 | Mobile | Open a property at 390px | Usable detail surface, no overflow, composer reachable | 1797 |
| A12 | Security | User B opens User A's conversation | Server-side denial; no payload; no privileged fallback | 1719 / 1766 |

### 17.4 Security and integrity tests that must exist before any 80% claim

- Two real users, separate browser contexts: each cannot read the other's conversation, saved places,
  files, memory or business records.
- A revoked membership loses access on the **next request**, not at the next login.
- Every consequential write is idempotent under double-submit, timeout and retry.
- A denied action returns no private payload.
- No secret, token or service key reaches the client, a log, a screenshot or a generated surface.
- A generative surface cannot authorize; a click that renders is not a write that persisted.

### 17.5 Deployment verification (development only)

1. Confirm the merge commit and that the exact SHA is what CI validated.
2. Confirm the MDE tenant image built from `examples/mde/Dockerfile` for that SHA.
3. Confirm the Railway deployment revision, healthcheck and logs.
4. Run the signed-in journey in the deployed environment, not only locally.
5. Record sanitized screenshots, request counts and DB read-back; keep auth state private.
6. Confirm the prior known-good deployment is available for rollback.

**Not authorized by this document:** a production cutover, a live payment, a public link, or any
change to the Vercel MDE site or the Fintech volumes.

### 17.6 Evidence standard

| Claim | Minimum evidence |
| --- | --- |
| "Implemented" | Merged code at a named SHA + focused tests |
| "Verified" | The above + the exact command and its observed result |
| "Works for customers" | The above + two real signed-in users + persisted read-back |
| "Deployed" | The above + the deployed revision and a healthcheck |
| "Ready for launch" | **Explicit owner authorization** — never inferred from any of the above |

### 17.7 Accessibility conformance (WCAG 2.2 AA)

The four widths in §14.5 are layout checks; these are the conformance checks. Each maps to a
specific success criterion, so a reviewer can cite it.

| Criterion | What is checked | Where |
| --- | --- | --- |
| 1.3.1 Info and relationships | Headings, lists and table headers are real elements, not styled `div`s | Cards, compare table, dashboards |
| 1.4.3 Contrast (minimum) | 4.5:1 body, 3:1 large text, in **both** themes | Every new surface; tokens already carry both values |
| 1.4.10 Reflow | No horizontal page scroll at 320 CSS px | §14.5 |
| 1.4.11 Non-text contrast | Focus ring, borders and map controls ≥ 3:1 | `ring` token, map attribution |
| 2.1.1 Keyboard | Every control reachable and operable | Composer, cards, filters, detail, map pins |
| 2.1.2 No keyboard trap | The generated iframe never traps focus | Generative surfaces |
| 2.4.3 Focus order | Follows visual order; sheet focus is managed by `DetailPanel` | Workspace, mobile |
| 2.4.7 Focus visible | Ring visible on every interactive element | All |
| 2.2.2 Pause, stop, hide | A streaming turn can be stopped | `Stop` in the composer |
| 2.5.8 Target size (minimum) | ≥ 24px; 44px for the mobile surface switch | Mobile switch, map controls |
| 3.3.1 Error identification | Field errors say which field and why | Viewing/reservation wizards |
| 3.3.3 Error suggestion | The message says how to fix it | Filters, forms |
| 4.1.2 Name, role, value | A card action is a `button` or `link` with an accessible name | Card actions |
| 4.1.3 Status messages | "Searching", "Saved", "Request sent" are announced politely | Live regions |

**Known limitation to record, not hide.** A generative surface renders in a sandboxed iframe that
cannot see the app's theme (documented in `generative-ui.ts`). It must never be the only route to a
consequential action, and it is excluded from any claim of full theme parity.

### 17.8 Test fixtures needed

| Fixture | Exists today | Needed by |
| --- | --- | --- |
| Homepage, 390px, signed-out | Yes | UI-01, UI-12 |
| Login / session recovery | Yes | UI-02 |
| Multi-bot roster and wrong-recipient regression | Yes (`home-no-answer.fixture.tsx`) | UI-02 |
| Composer draft and failure recovery | Yes | UI-11 |
| Rental card set, sparse data | **No** | UI-03, UI-04 |
| Restaurant and event card sets | **No** | UI-03 |
| Filter matrix and empty result | **No** | UI-05 |
| Comparison of three selected IDs | **No** | UI-06 |
| Map with mixed grounded/unlocated records | **No** | UI-08 |
| Two-user isolation contexts | **No** | UI-13 |
| Viewing request receipt | **No** | UI-10 |

---

## 18. Provenance, maintenance and limits

### 18.1 What this document is built on

| Input | Revision / state |
| --- | --- |
| Repository | `amoai-tech/Open-mde`, `origin/main` = `63309362` |
| Local checkout | `4a790c84` (387 behind) — used only for reading history, not as the base |
| CopilotKit | `1.88.0` (app and root), AG-UI `1.0.2` |
| Linear | 37 UI-OPEN issues returned at audit time; core descriptions read in full |
| GitHub | PR #43 merged, main CI green through `76d547c3` |
| Docs | `docs/mde/user-experience.md`, `docs/app-guidelines.md`, `docs/design-system.md` read from `origin/main` |

### 18.2 What this document does not do

- It does not change code, tests, Linear issues, PRs, deployments, data or credentials.
- It does not re-run any suite; all quoted test results are the results recorded on the PRs.
- It does not verify a live deployment, an authenticated session, a Supabase row or a Railway volume.
- It does not authorize public launch, a production cutover or live payments.
- It does not replace the per-issue plans; it corrects and sequences them.

### 18.3 Diagram validation

Each `mermaid` block in this document was parsed with `mermaid@11.17.1` (the version present in
`node_modules/.bun`) using `mermaid.parse()` under a `happy-dom` global registrator, in a throwaway
directory outside the repository. Parse success confirms syntax only. If a later edit changes a
diagram, re-run the same check; a parse failure is a documentation defect (D-14).

### 18.4 How to keep this document true

1. Update §5 and §1.2 when an issue's evidence milestone changes — never bump a percentage without
   the evidence named in §17.6, and never mark a §5.3 requirement `Pass` from CI alone.
2. When an issue's status and its evidence disagree, record both (as in §5.2) instead of silently
   editing the status.
3. When a new issue is created, add it to §5 and place it in a lane in §13; do not create a second
   tracker.
4. When a component is added to or removed from `OPENBOT_UI`, update §6 in the same PR.
5. Re-run §18.3 after any diagram change.
6. When the owner answers a §16.3 decision, replace the default with the answer **and the date**;
   the defaults exist so work continues, not so they silently become policy.
7. When an epic's scope changes, update §1.1 and the tracker's **Epic** column in the same edit, and
   re-parent in Linear before the document claims the new structure.

### 18.5 Final principle

**Verify → Reuse → Configure → Compose → Adapt → Test → Prove.** Build the rentals vertical first,
with real records and one persisted receipt, before adding a second domain. A merged PR, a green CI
run and a "Done" label are not a working customer journey.
