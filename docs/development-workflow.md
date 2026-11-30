# MDE AI-native development workflow

Use [AGENTS.md](../AGENTS.md) as engineering policy, [development.md](development.md) for setup, [architecture.md](architecture.md) for existing architecture and Linear for task status. Git holds technical specifications, decisions and evidence. Do not maintain a duplicate task tracker.

## Choose the smallest useful mode

| Mode | Example | Artifacts |
| --- | --- | --- |
| Quick | Fix a typo or broken button | Linear task, focused tests, PR |
| Standard | Rental comparison | spec.md, plan.md, verification.md |
| Advanced | New Supabase or authentication | intent.md, spec.md, plan.md, ADR when needed, verification.md |

Use one folder under docs/features/san-NNNN-short-name for durable feature artifacts. Copy only needed [templates](templates/). Put durable architectural decisions under docs/decisions/; create directories when first used. Test scenarios belong in spec and verification; implementation summary belongs in verification and PR. No mandatory extra STATE, TEST, SUMMARY or ROADMAP files.

## Lifecycle

```mermaid
flowchart TD
 A[AGENTS and Linear task] --> B[Choose mode]
 B --> C[Capture intent and requirements as needed]
 C --> D[Plan reuse and execution waves]
 D --> E[Implement and test]
 E --> F[Review current diff]
 F --> G[Verify acceptance and record evidence]
 F -->|Valid defect| E
 G --> H[PR and Linear update]
 H --> I[Authorized deployment and live proof when applicable]
```

1. Verify task scope, dependencies, branch, dirty work and existing implementation. Read relevant instructions and skills. Reuse existing components.
2. Capture outcome, constraints and non-goals. Ask only for decisions that materially affect scope or safety; document assumptions.
3. Map requirements to acceptance tests. Record files, contracts, execution waves and rollback. Parallelize independent work only.
4. Implement minimal changes in the configured worktree. Use existing skills under .claude/skills (openbot-copy, openbot-data-access, openbot-screen-layout) when relevant; inspect their instructions first.
5. Run focused tests, then relevant repository checks in AGENTS and development.md. For data/security changes prove actor isolation and transactions; for UI prove real journeys.
6. Review using [REVIEW.md](../REVIEW.md). Verify findings against code and fix only valid issues.
7. Record actual results, skipped checks, commit, remaining risks and next steps. Use the existing GitHub PR template and update Linear. Do not mark Done based only on planning or CI.
8. Deploy only within authorized scope. Preserve legacy services and volumes; verify exact runtime and rollback. Public launch requires explicit owner authorization, not a business gate during development.

## Pilot: SAN-1758

[Native PostgreSQL compatibility](https://linear.app/amo100/issue/SAN-1758) is an advanced task. Capture intent to preserve native OpenBot behavior, specify migration/restart/listener/isolation proof, plan a disposable compatibility test and separate PostgreSQL fallback, then record actual results. Do not claim compatibility before testing or create a hosted project as part of documentation work.

## References

- [AGENTS.md](https://agents.md/)
- [Claude Code best practices](https://code.claude.com/docs/en/best-practices)
- [Capture Intent](https://academy.claude.com/courses/ai-native-sdlc-playbook/capture-intent)
- [Claude review customization](https://code.claude.com/docs/en/code-review-customize)
- [GSD plan format](https://deepwiki.com/gsd-build/get-shit-done/7.1-plan.md-format)
- [Specs.md](https://specs.md/)

These are adapted documentation patterns, not an installation of GSD or Specs.md and not an automated enforcement mechanism.

## Ready, done and handoff
Ready means a known outcome, relevant dependencies, safe scope and a way to verify it; unresolved technical questions can be investigated immediately. This is not a business approval gate. Done means acceptance evidence appropriate to scope; track implementation, merge, deployment and live verification separately. Escalate only material scope, security, destructive action or cost decisions; continue independent work. For interrupted advanced tasks use the optional [handoff template](templates/handoff.md). Keep requirement IDs consistent across spec, plan, named tests and verification. See [journey examples](testing/mde-user-journeys.md).

## Scenario-driven development

For standard and advanced features, start with a real customer or operator scenario, measurable requirements, implementation plan, positive/negative/recovery tests and actual evidence. Use Mermaid when it clarifies user flow, system boundaries, transactions, dependencies or rollback. Keep quick fixes lightweight; reuse the [journey library](testing/mde-user-journeys.md) and [architecture sequences](mde-architecture.md). A diagram is not proof.

Example: a rental viewing task starts with a signed-in renter selecting a real fixture listing, traces REQ-03, SEC-01 and TXN-01 into the plan and named tests, then records the actual lead/showing receipt and retry count. If the write fails, fix the canonical transaction rather than inventing a successful UI receipt.

SAN-1758 pilot: the operator starts an isolated runtime, proves native migrations and listener persistence, restarts and restores it, checks unauthorized access, and records the compatibility decision or separate PostgreSQL fallback. This is a planned example, not an executed pilot.
