# 01 — Identity, session and the trusted actor

Linear: [SAN-1760](https://linear.app/amo100/issue/SAN-1760), [SAN-1719](https://linear.app/amo100/issue/SAN-1719), [SAN-1780](https://linear.app/amo100/issue/SAN-1780).
Owner of the decision: SAN-1780. Owner of the login journey: SAN-1719. Owner of the profile and roles: SAN-1760.

## 1. What is verified

| Fact | Evidence | Date |
| --- | --- | --- |
| Native Google/Better Auth is the only customer login | `/sign` offers "Continue with Google"; `app/src/lib/auth` uses the native session | 5 Dec 2026 |
| The native person endpoint exists and requires a session | `GET /api/v2/organizations/default/people/me → 401` without a cookie | 5 Dec 2026 |
| One stable profile per issuer + subject is enforced | `profiles_identity_issuer_identity_subject_key UNIQUE` | 5 Dec 2026 |
| 3 profiles exist in the new database | `select count(*) from public.profiles` | 5 Dec 2026 |
| Profile provisioning is implemented in source | `examples/mde/data/{identity,provision,profile-http,server}.ts` | `origin/main` |
| Its tests pass | `bun test tests/mde-identity.test.ts tests/mde-profile-provision.test.ts` inside the 114-test run | 5 Dec 2026 |
| The sync call is opt-in and off | `examples/mde/Dockerfile` sets `VITE_MDE_PROFILE_SYNC=0` by default | `origin/main` |
| The live ingress is absent | `POST /mde/business/profile` with the required headers → **404** | 5 Dec 2026 |
| The profile DSN expects a login that does not exist | `profileRuntimeConfig` requires `mde_profile_login.gczueoawsjyockieqqqg`; `pg_roles` has no such role | 5 Dec 2026 |
| No person identity reaches Mastra | Run context entries are Bot id, deployment tools, signed run assertion, model route, standing role, granted tools guidance, learned skills, memory | `agent-mastra/src/mastra/index.ts` |
| The harness verifies none of that context as identity | Only `x-openbot-agent-token` is checked, and it is service authentication | `index.ts` middleware |

## 2. What the identity design actually is

Plain English: OpenBot proves **who is signed in**. The business database needs a stable **row** for that
person. `profiles` is that row, keyed by `(identity_issuer, identity_subject)` — never by email, because
two people can share an address and one person can change theirs.

The chain is:

```
Google session → OpenBot verifies the person → (issuer, subject) → profiles.id → business records
```

The missing link is the arrow from "OpenBot verifies the person" to "the agent/tool knows the
`profiles.id`". Today the browser can optionally call a same-origin route to create the profile, but:

1. the route is **not deployed** (404),
2. the sync is **disabled** in the web build (`VITE_MDE_PROFILE_SYNC=0`),
3. even if both were fixed, the tool would still not know the id, because nothing forwards it to the
   harness.

So there are two separate problems, and they must not be conflated:

| Problem | Symptom | Owner |
| --- | --- | --- |
| **P1 — provisioning** | a new customer has no `profiles` row | SAN-1760 / SAN-1719 |
| **P2 — actor transport** | a tool cannot prove which profile is calling | SAN-1780 |

## 3. SAN-1760 — profile, roles, permissions

### Already implemented (do not rewrite)

- `examples/mde/data/identity.ts` verifies the native session through the person endpoint, pins the
  origin/issuer/organization, refuses a personal workspace, and brands the verified object so a
  look-alike cannot be passed in.
- `examples/mde/data/provision.ts` enforces a dedicated pooler DSN, rejects admin/writer connections,
  sets statement/lock/transaction timeouts, and calls `ensure_profile`.
- `mde_private.ensure_profile` is `SECURITY DEFINER`, checks `profile_issuers.runtime_login =
  session_user`, validates input lengths, sets the issuer/subject GUC itself, upserts the profile and
  appends a private audit receipt in the same transaction.
- `user_roles` has a unique `(user_id, role)`, expiry/revocation, and an audit trigger that refuses an
  actorless privileged change.

### Missing

1. A **supported deployment path** for the profile route. The released backend image exposes no
   documented tenant API hook; a same-origin path needs an upstream ingress/route or a supported
   extension point. The released backend image does not serve the path, and Railway exposes one port per service, so a
   second container cannot share that origin without an ingress that routes by path.
2. The **`mde_profile_login`** role and its `profile_issuers` binding.
3. Proof with **two independent native sessions**, not one synthetic pair. The second QA account is
   absent (`account2.json` missing).
4. A decision on `auth.users` (7 rows) versus native profiles (3 rows) — confirm no second login path.

### Smallest next action

Do not change the adapter. Choose the deployment path in SAN-1780/1719:
- if the signed run assertion can carry identity, provision on first authenticated run inside the
  service that already has a DB connection; **no same-origin route is needed at all**;
- otherwise the same-origin ingress must be solved first, and the flag stays `0` until it is.

That ordering avoids deploying a route that the architecture may not need.

## 4. SAN-1719 — one login journey

### Verified

- Google sign-in reaches the branded workspace; `OPENBOT_SINGLE_USER=false`.
- Native session, history and organization switching are OpenBot features, not MDE code.
- A stale saved QA session is rejected and redirected to `/sign` — correct fail-closed behaviour.

### Required proof (not yet run)

| Check | Expected | How |
| --- | --- | --- |
| First sign-in | One profile row for that subject | `select id from profiles where identity_issuer = $1 and identity_subject = $2` |
| Repeat sign-in | Same UUID, no second row | sign out/in, re-query |
| Same email, different subject | Two different UUIDs | synthetic second identity in a disposable DB |
| Refresh mid-conversation | Conversation restored, same bot | browser refresh |
| Logout | Protected reads stop working | replay a request after logout |
| Revoked session | 401 on the next protected call | revoke in native admin, retry |
| Two organizations | Only authorized workspace selectable | switch and read a scoped record |
| Mobile 390 px | Sign-in and chat usable | Playwright viewport |

### Constraints

- Do not add a second login, email-only linking, or client-editable roles.
- Do not reuse Desktop/mobile OAuth client ids for a server integration.
- Do not promise OpenBot Cloud artifact behaviour on self-hosted Google login.

## 5. SAN-1780 — the actor decision

This is the gate for every private tool. It is currently In Progress with no decision artefact.

### Candidate A — verify the existing signed run assertion (try first)

Every run already receives `OpenBot signed run assertion` in `requestContext["ag-ui"].context`. It is
described as signed by the deployment and carrying `depth` and the initiator. If it also carries the
person and organization, and the harness can verify the signature with a deployment key, this is the
smallest solution: no new service, no new login, no new token format.

**Investigation (read-only, one run):**

1. Run the harness locally with `MDE_ASK_MDE_ENABLED=true` against a stub provider.
2. Provide a synthetic `requestContext` shaped like the server's.
3. Log only the **claim names** and the signature algorithm — never the value or the key.
4. Confirm: iss/aud/exp, person id or subject, organization id, run id, and whether the signature is
   verifiable with a key the harness can hold.

If any of those is missing, Candidate A is **NO-GO** for private tools. Do not infer identity from an
unverified string.

### Candidate B — native MCP connection with per-user OAuth

OpenBot's app API supports "servers added by their address" (`api/openapi/apps.yaml`), so an MDE MCP
server could be added natively and receive a user-bound token. This is architecturally clean but adds a
public service and depends on unproven pieces: dynamic client registration, consent, and whether the
opaque `oba_` token is usable server-side. Test the contract before building the server.

### Candidate C — short-lived actor token (fallback)

A trusted server component mints a 60-second HMAC token `{profile_id, org, aud: mde-mastra, exp}` for
the verified person; the harness verifies it on every run. It adds custom code and key management. Use
only if A and B fail, and keep it to one token type, one audience, one secret.

### GO/NO-GO matrix (author it once, here)

| Criterion | A: assertion | B: MCP OAuth | C: token |
| --- | --- | --- | --- |
| Existing identity reused | ? | ? | ? |
| Native registration/consent | n/a | ? | n/a |
| Resource binding (audience) | ? | ? | ? |
| Canonical profile mapping | ? | ? | ? |
| Credential lifecycle/revocation | ? | ? | ? |
| Backend support at pinned version | ? | ? | ? |
| No second auth server | yes | yes | yes, but custom |
| Blast radius if forged | ? | ? | ? |

Rule: **NOT RUN ≠ PASS**. A GO needs one real signed-in run, one forged-actor denial, and one
revoked-session denial.

## 6. Rules the implementation must keep

1. The model never supplies `profile_id`, `organization_id`, `role`, `partner_id` or `customer_id`.
2. The database login never accepts a caller-supplied actor; the service sets `mde.business_actor_id`
   with `SET LOCAL` after verifying the session.
3. A tool with no verified actor returns `UNAUTHENTICATED`; it does not fall back to a shared account.
4. Revocation is checked on every scoped operation, not cached for the life of a token.
5. Logs contain the refusal reason, never the cookie, token, email or profile id.

## 7. Files this workstream touches

| File | Change |
| --- | --- |
| `examples/mde/data/identity.ts` | Reuse unchanged unless Candidate A replaces the route |
| `examples/mde/data/profile-http.ts` | Reuse; do not expose a new public endpoint |
| `examples/mde/data/provision.ts` | Reuse; DSN comes from the secret store |
| `agent-mastra/src/mastra/index.ts` | Verify the chosen assertion/token and expose the actor to tools |
| `agent-mastra/src/mastra/context.ts` *(new, only if A works)* | Pure parser/verifier, unit-tested |
| `supabase/schemas/mde_private/tables/profile_issuers.sql` | Add the runtime login binding through a reviewed migration |
| `tests/mde-identity.test.ts`, `tests/mde-profile-provision.test.ts` | Extend, do not replace |

## 8. Acceptance for this workstream

| ID | Expected | Current |
| --- | --- | --- |
| ID-01 | Repeat login returns the same profile | Source-only |
| ID-02 | Different subjects (even same email) get different profiles | Source-only |
| ID-03 | No client-supplied actor or role is accepted | Missing in runtime |
| ID-04 | Revoked/logged-out session loses business access | Not tested |
| ID-05 | One documented decision with evidence, or a documented NO-GO | **Missing** |

The workstream is done when ID-05 exists. A NO-GO is a valid completion **only** if it names the exact
blocker and the next candidate that will be tested.
