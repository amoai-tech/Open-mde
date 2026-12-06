# Tasks

## P0

- [ ] Review existing QA harness PR #51
  - **ID**: san-1766-review
  - **Tags**: qa, review
  - **Details**: https://linear.app/amo100/issue/SAN-1766 — Read only: inspect PR #51 and CI, record missing authenticated evidence.

- [ ] Secure rental viewing transaction
  - **ID**: san-1761
  - **Tags**: supabase
  - **Details**: https://linear.app/amo100/issue/SAN-1761 — Reuse PR #61. Verify local transaction probes and separate hosted activation.
  - **Blocked**: Coordinator approval required; existing implementation owner and PR.

- [ ] Verify trusted actor transport
  - **ID**: san-1780
  - **Tags**: mastra, security
  - **Details**: https://linear.app/amo100/issue/SAN-1780 — Verify signed actor context and reject forged identities.
  - **Blocked**: Coordinator approval required; existing implementation owner.

- [ ] Complete shared discovery contract
  - **ID**: san-1725
  - **Tags**: copilotkit
  - **Details**: https://linear.app/amo100/issue/SAN-1725 — Reuse PR #47; verify exact IDs, ordering and version.
  - **Blocked**: Coordinator approval required; existing implementation owner and PR.

- [ ] Complete authenticated QA harness
  - **ID**: san-1766
  - **Tags**: qa
  - **Details**: https://linear.app/amo100/issue/SAN-1766 — Reuse PR #51; prove current two-user isolation.
  - **Blocked**: Coordinator approval required; existing implementation owner and PR.

- [ ] Verify native Mastra runtime
  - **ID**: san-1720
  - **Tags**: mastra
  - **Details**: https://linear.app/amo100/issue/SAN-1720 — Verify native continuation and runtime actor transport.
  - **Blocked**: Coordinator approval required; existing implementation owner.

- [ ] Connect Rentals specialist
  - **ID**: san-1742
  - **Tags**: mastra
  - **Details**: https://linear.app/amo100/issue/SAN-1742 — Prove typed tools and native UI delegation.
  - **Blocked by**: san-1780, san-1720, san-1719
  - **Blocked**: Coordinator must verify current Linear dependencies and authorize implementation.

- [ ] Verify renter-only viewing query
  - **ID**: san-1781
  - **Tags**: supabase
  - **Details**: https://linear.app/amo100/issue/SAN-1781 — Reuse PR #61 read path; prove A sees own rows and B sees none.
  - **Blocked**: Coordinate with PR #61 owner; no competing implementation.

- [ ] Connect real rentals tools
  - **ID**: san-1762
  - **Tags**: mastra, integration
  - **Details**: https://linear.app/amo100/issue/SAN-1762 — Search, detail, compare and consented viewing with durable receipt.
  - **Blocked by**: san-1742, san-1720, san-1761
  - **Blocked**: Coordinator must verify current Linear dependencies and authorize implementation.

- [ ] Connect customer viewing records
  - **ID**: san-1782
  - **Tags**: mastra, integration
  - **Details**: https://linear.app/amo100/issue/SAN-1782 — Bind renter-only read to verified actor.
  - **Blocked by**: san-1761, san-1781, san-1780
  - **Blocked**: Coordinator must verify current Linear dependencies and authorize implementation.

## P1

- [ ] Verify shared native login
  - **ID**: san-1719
  - **Tags**: security
  - **Details**: https://linear.app/amo100/issue/SAN-1719 — Verify stable issuer and subject with two genuine accounts.
  - **Blocked**: Coordinator approval required; existing implementation owner.

- [ ] Build native Records template
  - **ID**: san-1723
  - **Tags**: copilotkit
  - **Details**: https://linear.app/amo100/issue/SAN-1723 — Reuse existing native workspace and typed actions.
  - **Blocked**: Coordinator must verify current Linear dependencies and authorize implementation.

- [ ] Deliver trusted photos and safe links
  - **ID**: san-1768
  - **Tags**: ui, supabase
  - **Details**: https://linear.app/amo100/issue/SAN-1768 — Verify authorized media, safe links and truthful fallback.
  - **Blocked**: Coordinator must verify current Linear dependencies and authorize implementation.

- [ ] Prove complete Rentals journey
  - **ID**: san-1721
  - **Tags**: qa, integration
  - **Details**: https://linear.app/amo100/issue/SAN-1721 — Search, compare, consent, receipt and scoped readback.
  - **Blocked by**: san-1768, san-1723, san-1762, san-1719, san-1720
  - **Blocked**: Coordinator must verify current Linear dependencies and authorize integration.

- [ ] Build core synchronized map
  - **ID**: san-1785
  - **Tags**: ui, maps
  - **Details**: https://linear.app/amo100/issue/SAN-1785 — Verify real pins, selected record IDs and unknown coordinates.
  - **Blocked**: Coordinator must verify current Linear dependencies and authorize implementation.

## P2

## P3
