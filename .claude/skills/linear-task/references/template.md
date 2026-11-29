# Standard MDE Linear engineering task template

Copy the relevant structure into the issue description; replace placeholders. The issue title is a separate Linear field: clear outcome, verified SAN key when referencing an existing issue. This is the repository's canonical issue-writing format, not a native Linear settings template. See [Linear editor](https://linear.app/docs/editor) and [effective agent issues](https://linear.app/docs/linear-cloud-coding-agent).

## Objective

[Measurable outcome and why it matters.]

## Real-world scenario

[Customer or operator, action, expected result and relevant failure/recovery.]

## Current state and scope

[Observed evidence with source/version/date; reuse candidates; actual Linear blocking edges and owner; in/out of scope; risks and unknowns. Separate technical prerequisites from launch-only certification. Identify independent preparation and join points. No development business gates.]

## Implementation plan

### Step 1 — Research and preparation

**1.1** Verify exact issue, dependencies, existing PRs, current worktree and AGENTS.md.

**1.2** Inspect existing source and relevant skills. Check official docs and pinned API/versions; select the smallest correct reuse-first approach.

**References:** [AGENTS.md](../../../../AGENTS.md), [development guide](../../../../docs/development.md), [Linear issue guidance](https://linear.app/docs/linear-cloud-coding-agent). Replace or supplement with exact task-specific links, what to read, relevant MCP and verified source paths.

**Expected output:** Verified approach and known technical prerequisites.

### Step 2 — Foundation and implementation

**2.1** [Configure native capabilities or implement the first dependency-safe change.]

**2.2** [Implement the next required change, enforce actor scope and integrity, and run focused checks.]

**References:** [Exact applicable source, official API/schema docs, skill and MCP; explain the contract to verify.]

**Expected output:** [Working foundational functionality.]

### Step 3 — Real-world integration

**3.1** [Connect actual workflow, UI or operational integration. For research-only work, run the decisive experiment instead.]

**3.2** [Handle errors, denial, empty results and safe retry where relevant.]

**References:** [Relevant workflow contracts, supported components and tests.]

**Expected output:** [Observable outcome or compatibility decision.]

### Step 4 — Testing and verification

**4.1** [Execute named positive, negative and recovery scenarios; verify actual results.]

**4.2** [Run relevant repository checks and independent high-risk verification. Fix root cause and retest; do not weaken checks.]

**References:** [Exact test files, verified commands, official testing docs and evidence tools.]

**Expected output:** [Measured acceptance evidence.]

```mermaid
flowchart TD
 A["4.1 Execute scenarios"] --> B["4.2 Verify results"]
 B --> C{"Acceptance passes?"}
 C -->|No| D["Diagnose and fix"]
 D --> A
 C -->|Yes| E["Proceed to handoff"]
```

This example diagram belongs to Step 4. Replace it with a task-specific diagram in the phase where it explains a real decision, interaction or dependency. Add other diagrams only when useful. Use plain fenced code blocks beginning with mermaid, not screenshots; match numbered nodes to substeps. For non-action nodes (actors, states, prerequisites) use clear labels without inventing numbers. Check all branches and joins against actual relationships. Validate syntax if a renderer/parser is available and record limitations. Small fixes may omit diagrams when they add no clarity.

### Step 5 — Completion and handoff

**5.1** [Update the existing linked PR with exact change/test evidence; record merge and deployment only if authorized and verified.]

**5.2** [Update this issue's acceptance matrix and delivery status; record remaining blockers and next command. Do not mark Done prematurely.]

**References:** [Actual PR, test logs, deployment evidence and relevant release docs.]

**Expected output:** Evidence-backed handoff, no duplicated plan.

## Acceptance criteria

One matrix only; replace examples with actual requirement IDs and named tests. Keep existing stable IDs when normalizing an issue.

| Requirement | Step | Expected outcome | Named test or evidence | Actual result |
| --- | --- | --- | --- | --- |
| REQ-01 | 2.1, 3.1 | Required behavior | [Test name and command] | Pending |
| SEC-01 | 2.2, 4.1 | Unauthorized action denied | [Allow/deny test] | Pending |
| REC-01 | 3.2, 4.2 | Safe failure/retry | [Recovery test] | Pending |

## Delivery status and evidence

| Milestone | Actual status / evidence |
| --- | --- |
| Implementation | Pending |
| PR and CI | Pending |
| Merge | Pending or not applicable (reason) |
| Deployment | Pending or not applicable (reason) |
| Live verification | Pending or not applicable (reason) |

Remaining risks, blocked/skipped checks, last verified commit, worktree and next action. Preserve unique historical evidence in concise dated notes or links; do not retain superseded executable plans as competing instructions. Never invent results or delete evidence. For a simple bug fix, combine phases, keep numbering contiguous and use only applicable criteria and references. Existing security, compatibility and release rules still apply.
