# MDE QA accounts — roles, permissions and how to test

**Scope:** isolated prelaunch development only. Evidence baseline: 2 December 2026. This is a QA guide, not a grant of permissions or proof of public-launch readiness.

## 1. Which account should I use?

| Account alias | Recommended use | Assigned business roles | Business profiles | Owner memberships |
| --- | --- | ---: | ---: | ---: |
| QA account A | Primary Super Admin and platform management | 7 | 9 | 9 |
| QA account B | Secondary admin, business workflows and separate personal workspace | 7 | 9 | 9 |
| Ordinary customer fixture (proposed) | Negative authorization and customer-only testing | user only | 0 | 0 |

Both existing accounts have elevated roles; the distinction above is a recommended testing purpose, not a different permission grant. Retrieve actual account emails through the authorized private QA configuration. The existing Railway variable names are `QA_TEST_EMAIL`, `QA_TEST_PASSWORD`, `QA2_TEST_EMAIL` and `QA2_TEST_PASSWORD`; verify which pair corresponds to A/B before running tests. Keep credentials in 1Password and approved private runtime configuration. Never commit emails identifying privileged accounts, passwords, cookies, tokens, UUID mappings or connection strings to this public repository.

## 2. Seven application roles

Both existing fixtures were provisioned with the following seven roles. The permissions below describe intended user journeys; exact effective privileges depend on server authorization and implementation.

| Role | Intended scope | Real-world example |
| --- | --- | --- |
| `super_admin` | Authorized platform-wide administration and role management | Manage users, businesses and platform records |
| `admin` | Delegated administration as implemented | Manage permitted listings or events |
| `moderator` | Authorized content management | Correct listing information |
| `broker` | Authorized rental business and CRM | Manage assigned leads and viewings |
| `owner` | Authorized business/property management | Update own apartment records |
| `organizer` | Authorized event operations | Create events and manage attendees |
| `user` | Customer discovery and own actions | Search, save and request a viewing |

A role is not blanket access to private records. Enforce actual actor, membership, record ownership, consent and RLS on the server. Native OpenBot organization administration is distinct from MDE business roles. Do not infer one from the other or trust editable metadata or client-supplied roles.

## 3. Nine business types

Both fixtures have nine business profiles with owner memberships. Business membership is scoped to the particular business; it is not a platform-wide role.

| Type | Intended workflow | Example |
| --- | --- | --- |
| `agency` | Rental agency operations | Manage apartment inventory |
| `broker` | Rental CRM | Schedule an assigned viewing |
| `host` | Accommodation | Manage furnished rentals |
| `venue` | Venue/restaurant operations | Manage table requests |
| `sponsor` | Sponsorship | Sponsor a test festival |
| `vendor` | Business services | Manage event services |
| `tour` | Tours and experiences | Plan a Guatapé excursion |
| `creator` | Content and guides | Publish a local guide |
| `developer` | Property development | Manage a condominium project |

These are intended uses, not assertions that all dashboards or business workflows are implemented.

## 4. How to sign in and test

1. Open the [MDE development workspace](https://mde-openbot-development.up.railway.app/).
2. Sign in with the authorized Google QA account using native OpenBot authentication. Retrieve credentials only through approved local 1Password handling; do not inject passwords into browser scripts or share tokens.
3. Use an independent browser profile/context for each account. Verify actual signed-in actor and authorized organization.
4. Confirm the business profile resolves to the existing stable profile ID and retains its assignments. Repeat login and refresh; no duplicate profile, roles or memberships.
5. Exercise one feature at a time, using labeled development fixtures. Confirm writes with real database read-back and test-mode payment receipts where applicable.

```mermaid
flowchart TD
  A[Google sign-in] --> B[Native OpenBot session]
  B --> C[Verified issuer and subject]
  C --> D[Private Profile API]
  D --> E[Stable MDE business profile]
  E --> F[Server role and membership checks]
  F --> G[Authorized customer or business workflow]
```

The native Google/Better Auth session is the identity authority. Supabase is the business store, not a second login. Existing development-import profiles require an explicit, verified reconciliation to native identities; never link by email alone. The current ensure_profile RPC provisions by issuer/subject and does not automatically reconcile imported identities.

## 5. Ask MDE test journeys

| Journey | Example prompt | Acceptance evidence |
| --- | --- | --- |
| Customer search | Find furnished apartments with two or more bedrooms under COP 3 million. | Real records and prices; no invented coordinates or availability |
| Broker | Show my assigned apartment viewing requests. | Correct broker sees persisted requests; unauthorized broker denied |
| Owner | Show my properties and monthly prices. | Only authorized records returned |
| Organizer | Prepare a development test event. | Authorized create action, persisted event, explicit confirmation for writes |
| Venue | Show reservations for my venue. | Correct venue scope and persisted request status |
| Super Admin | Show users, roles and businesses. | Server-authorized admin succeeds; customer-only fixture denied |

A prompt is not authorization or proof that a tool exists. If unsupported, report unavailable; never fabricate a successful transaction. Test events and restaurant workflows when their actual backend exists. Use Stripe test mode only for QA.

## 6. Security and acceptance checklist

- [ ] Both genuine native sessions map to their own existing business profile; no duplicate IDs or orphaned role grants.
- [ ] Positive admin tests and negative tests using an ordinary customer fixture; neither elevated account is sufficient for negative admin tests.
- [ ] Separate personal chat, memory, files, credentials and computer/browser sessions; deny cross-user access. Disable customer computer capability if isolation is unproven.
- [ ] Refresh and re-login preserve authorized history; logout/revocation and wrong organization are denied.
- [ ] Rental search uses actual inventory; real viewing request persists one lead and one showing, retry does not duplicate, correct broker and renter see authorized status.
- [ ] Event, ticket and restaurant writes return real receipts; test payments and retries without live charges.
- [ ] Record revision, environment, test command, actual result and sanitized evidence. Never publish secrets, private account identifiers or customer data.

No commercial verification, approval, publishing or eligibility gates during development. Authentication, authorization, isolation, consent, audit and transaction integrity are mandatory.

## 7. Verified baseline and remaining work

The 2 December audit confirmed seven active application roles and nine business profiles/memberships for each existing fixture. The owner reported successful native Google sign-in and private credential setup. The business Supabase Auth records showed email-only identities; that does not disprove native Google login. Native identity reconciliation and effective Super Admin authorization remained unverified.

The hosted profile POST returned HTTP 404, the dedicated runtime login/native issuer binding were absent, and the deployed source's focused identity tests passed 19/19 (synthetic tests, local Bun 1.4.0; not hosted acceptance). The database audit found 45 apartments, 14 neighborhoods, 500 photo records, 31 apartments with coordinates and zero leads/showings. These are a dated snapshot, not a guarantee of current inventory or availability.

| Existing task | Next outcome |
| --- | --- |
| [SAN-1764](https://linear.app/amo100/issue/SAN-1764) | Activate the supported private profile runtime and routing with recovery proof |
| [SAN-1719](https://linear.app/amo100/issue/SAN-1719) | Reconcile verified native identities and prove role access |
| [SAN-1766](https://linear.app/amo100/issue/SAN-1766) | Real two-user privacy and workflow QA |
| [SAN-1762](https://linear.app/amo100/issue/SAN-1762) | Real Ask MDE rentals and viewing tools |
| [SAN-1721](https://linear.app/amo100/issue/SAN-1721) | Complete Rentals journey |
| [SAN-1728](https://linear.app/amo100/issue/SAN-1728) | Broker CRM |
| [SAN-1729](https://linear.app/amo100/issue/SAN-1729) | Events discovery |
| [SAN-1731](https://linear.app/amo100/issue/SAN-1731) | Stripe test-mode ticketing |
| [SAN-1732](https://linear.app/amo100/issue/SAN-1732) | Restaurant and venue bookings |

## 8. References

- [Project rules](../../AGENTS.md)
- [Private profile runtime](../../examples/mde/data/runtime.md)
- [Profile provisioning function](../../supabase/schemas/mde_private/functions/ensure_profile.sql)
- [Business schema workflow](../../supabase/README.md)
- [Credential handling](../1password.md)
- [QA testing skill](../../.claude/skills/testing/SKILL.md)
- [Playwright authentication](https://playwright.dev/docs/auth)
