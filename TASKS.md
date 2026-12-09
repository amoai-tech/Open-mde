# Tasks

## P0

- [ ] Review existing QA harness PR #51
  - **ID**: san-1766-review
  - **Tags**: qa, review
  - **Details**: https://linear.app/amo100/issue/SAN-1766 — Read only: inspect PR #51 and CI, record missing authenticated evidence.

- [ ] Secure rental viewing transaction
  - **ID**: san-1761
  - **Tags**: supabase
  - **Details**: https://linear.app/amo100/issue/SAN-1761 — Linear Done; #61/#75 merged SQL and regression; operator release receipt and independent hosted catalog verify three viewing functions and restricted runtime roles. Coordinator reviews existing local transaction/ACL evidence for queue finalization only. No migration replay, duplicate implementation or new schema unless a verified defect.
  - **Blocked**: Completed Linear scope; coordinator evidence-only finalization, no repeat implementation.

- [ ] Verify trusted actor transport
  - **ID**: san-1780
  - **Tags**: mastra, security
  - **Details**: https://linear.app/amo100/issue/SAN-1780 — Verify signed actor context and reject forged identities.
  - **Blocked**: Existing implementation owner; reuse or agree handoff.

- [ ] Complete shared discovery contract
  - **ID**: san-1725
  - **Tags**: copilotkit
  - **Details**: https://linear.app/amo100/issue/SAN-1725 — Reuse PR #47; verify exact IDs, ordering and version.

- [ ] Complete authenticated QA harness
  - **ID**: san-1766
  - **Tags**: qa
  - **Details**: https://linear.app/amo100/issue/SAN-1766 — Reuse PR #51; prove current two-user isolation.
  - **Blocked**: Existing implementation owner and PR #51; reuse or agree handoff.

- [ ] Verify native Mastra runtime
  - **ID**: san-1720
  - **Tags**: mastra
  - **Details**: https://linear.app/amo100/issue/SAN-1720 — Verify native continuation and runtime actor transport.
  - **Blocked**: Linear Done; reconcile existing evidence only, no duplicate implementation.

- [ ] Connect Rentals specialist
  - **ID**: san-1742
  - **Tags**: mastra
  - **Details**: https://linear.app/amo100/issue/SAN-1742 — Prove typed tools and native UI delegation.
  - **Blocked by**: san-1780, san-1720, san-1719

- [ ] Verify renter-only viewing query
  - **ID**: san-1781
  - **Tags**: supabase
  - **Details**: https://linear.app/amo100/issue/SAN-1781 — Reuse PR #61 read path; prove A sees own rows and B sees none.
  - **Blocked**: Coordinate with PR #61 owner; no competing implementation.

- [ ] Connect real rentals tools
  - **ID**: san-1762
  - **Tags**: mastra, integration
  - **Details**: https://linear.app/amo100/issue/SAN-1762 — Direct search/details first, consented atomic viewing/own history second. Verify existing local SQL and shared contract; hosted proof requires native actor and SAN-1763 activation receipt. Reciprocal relation reads disagree on profile/schema, preserve technical joins conservatively.
  - **Blocked by**: san-1742, san-1720, san-1761

- [ ] Connect customer viewing records
  - **ID**: san-1782
  - **Tags**: mastra, integration
  - **Details**: https://linear.app/amo100/issue/SAN-1782 — Bind renter-only read to verified actor.
  - **Blocked by**: san-1761, san-1781, san-1780

- [ ] Build native Records template (@mde-frontend-1796718482-3412990)
  - **ID**: san-1723
  - **Tags**: copilotkit
  - **Details**: https://linear.app/amo100/issue/SAN-1723 — Stage 2C/M1: native Records first, reuse PageShell/PageParts/DetailPanel. Foundation verified; use SAN-1725 fixture. Keep other four templates in full scope; no placeholder routes or second renderer. SAN-1778 owns workspace composition.

- [ ] Deliver trusted photos and safe links
  - **ID**: san-1768
  - **Tags**: ui, supabase
  - **Details**: https://linear.app/amo100/issue/SAN-1768 — Stage 2C/M1: prepare exact record/photo authorization, bounded cover and private-storage tests independently against SAN-1725 fixture. Live integration must prove trusted actor via SAN-1780/1762; no broad grants, public bucket or arbitrary path proxy. No hosted writes.

- [ ] SAN-1803: Fix and verify Renovate PR #70
  - **ID**: san-1803-fix-and-verify-renovate-pr-70
  - **Tags**: ci, renovate
  - **Details**: https://linear.app/amo100/issue/SAN-1803 — Owner-authorized PR #70 follow-up only. Write set: scripts/ocr-rules.test.ts, .github/workflows/desktop-macos-signing.yml, .github/workflows/ci-watch.yml, renovate.json on the existing renovate/github-actions branch. Verify action SHA and unchanged security checks, retain prior runner labels, disable inherited automerge, exclude routine runner updates; focused tests and strict repo-config validation before push; keep PR unmerged and draft until human review. Verify exact-head CI and reply to actual review. No deploy, main push or unrelated changes.

- [ ] SAN-1763: Verify existing development activation receipt
  - **ID**: san-1763-activate-reviewed-development-database-package
  - **Tags**: supabase
  - **Details**: https://linear.app/amo100/issue/SAN-1763 — Linear Done; 7 December operator receipt and independent read-only catalog confirm nine canonical migrations, three viewing functions, both runtime login roles, 45 apartments, six profiles, 500 Storage metadata rows. Review remaining independent recovery evidence for package closure; do not reapply migrations. Downstream actor/tools/QA proceed on the existing receipt.
  - **Blocked by**: san-1761
  - **Blocked**: Already activated; coordinator evidence-only finalization, no migration replay.

## P1

- [ ] Verify shared native login
  - **ID**: san-1719
  - **Tags**: security
  - **Details**: https://linear.app/amo100/issue/SAN-1719 — Verify stable issuer and subject with two genuine accounts.
  - **Blocked**: Existing implementation owner; reuse or agree handoff.

- [ ] Prove complete Rentals journey
  - **ID**: san-1721
  - **Tags**: qa, integration
  - **Details**: https://linear.app/amo100/issue/SAN-1721 — Reuse SAN-1766 shared authenticated evidence; prove core list/search/detail and consented viewing first; full applicable map/media/mobile acceptance remains. All five templates are not a hard blocker.
  - **Blocked by**: san-1768, san-1762, san-1719, san-1720

- [ ] Build core synchronized map
  - **ID**: san-1785
  - **Tags**: ui, maps
  - **Details**: https://linear.app/amo100/issue/SAN-1785 — Verify real pins, selected record IDs and unknown coordinates.

- [ ] SAN-1807: Private Mastra workflow storage
  - **ID**: san-1807-private-mastra-workflow-storage
  - **Tags**: mastra, storage
  - **Details**: https://linear.app/amo100/issue/SAN-1807
    Owner requests complete post-merge PR 73 direct IPv6/TLS and reviewed private Mastra operational bootstrap/initializer on new Supabase only. No source edits, business migrations or legacy changes. Read-only connectivity proof; scoped hosted schema/role initialization and durable backup verification, restricted runtime validation. Preserve actor-aware activation boundary, no owner secret persisted on Railway, no public endpoints. Keep storage disabled pending actual actor-aware integration and two-user proof.

- [ ] SAN-1746: Correct existing PR 67 progress projection and queue snapshot
  - **ID**: san-1746-correct-existing-pr-67-progress-projection-and-queu
  - **Tags**: ci
  - **Details**: https://linear.app/amo100/issue/SAN-1746 — Owner-requested scoped correction of existing PR #67 only. Write-set: existing progress worktree, queue projection, snapshot tests and docs; no application, hosted changes, merge or bulk-sync. Exact-head tests and review.

- [ ] SAN-1800: Reconcile existing PR 62 roadmap with current Linear
  - **ID**: san-1800-reconcile-existing-pr-62-roadmap-with-current-linea
  - **Tags**: docs
  - **Details**: https://linear.app/amo100/issue/SAN-1800 — Owner-requested scoped correction of PR #62 roadmap only. Write-set docs/mde/roadmap.md; preserve dated evidence, current 84-task register, formal edges and source/runtime distinction; no merge or hosted changes.

- [ ] SAN-1809: Roll out accepted OpenBot release to existing Railway
  - **ID**: san-1809-roll-out-accepted-openbot-release-to-existing-railw
  - **Tags**: railway
  - **Details**: https://linear.app/amo100/issue/SAN-1809 — PR #77 merged and nine recorded PR workflow runs succeeded; #62 merge 97e6ddd43 deployed successfully to development OpenBot/profile, app and health 200. Consume existing deployment evidence; verify runtime image/version, native recovery, reseed and actual signed-in journeys. Separate production project has no services; do not provision as a side effect of queue maintenance. No public launch.
  - **Blocked**: Existing deployment owner; SAN-1808 Linear source handoff reconciliation, exact runtime/recovery and staged configuration review remain required. Development deploy already successful; do not blindly redeploy.

## P2

## P3
