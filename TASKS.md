# Tasks

<!-- policy: Single coordinator only during the file-backend pilot. Check current Linear dependencies, ownership and PRs before dispatch. Do not auto-merge or deploy. -->

## P0

- [ ] Review the existing rental viewing transaction and scoped read tests
  - **ID**: san-1761-review
  - **Tags**: supabase, review
  - **Details**: Linear SAN-1761 / SAN-1781; existing PR #61. Confirm exact head, current review findings and transaction/privacy evidence; do not duplicate implementation.
  - **Acceptance**: Report test evidence, remaining issues and release prerequisites; no live database change.

- [ ] Verify the native identity bridge decision and remaining security gaps
  - **ID**: san-1780-review
  - **Tags**: mastra, security
  - **Details**: Linear SAN-1780; review existing actor-transport evidence and PR #59, and coordinate with the owner. Do not create a second identity bridge.
  - **Acceptance**: Document verified options, blockers and required forged-actor / two-user tests.

- [ ] Review the shared discovery contract edge cases
  - **ID**: san-1725-review
  - **Tags**: copilotkit, review
  - **Details**: Linear SAN-1725; reuse PR #47. Confirm current head, record-version and photo-array tests and outstanding review findings.
  - **Acceptance**: Report exact-head test evidence and remaining gaps without starting a competing PR.

## P1

## P2

## P3
