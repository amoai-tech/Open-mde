# Native MDE profile runtime — SAN-1760

This change connects the existing verified native session adapter to a runnable
private HTTP service and the authenticated web-app boundary. It does not
replace Better Auth, issue a new user token, add a Supabase Auth login, or
introduce a generic SQL endpoint. The business database is already activated
(PR #23). The existing 12 public tables and three private tables are unchanged.

## Deployment topology and configuration

Use the existing trusted same-origin ingress where available. Railway's public
domain targets a service/port, not a path; the supplied Caddy configuration is
a candidate for a dedicated private-upstream ingress where path routing is
otherwise unavailable. The existing native OpenBot image/runtime and OAuth
configuration remain the authority. Do not expose the profile service or the
native private upstream separately, deploy this by merging alone, or modify
Fintech/legacy infrastructure. Review the routing and rollback plan before
moving the existing public development domain. No new paid service without
owner authorization.

1. Build the private profile service from the repository root using
   `docker build -f examples/mde/data/Dockerfile .`. Bun 1.4.3 is pinned by
   the same digest as the MDE web build. Give the service only its own secret
   connection, never the native DATABASE_URL, postgres owner URL, service-role
   key or credentials from legacy. Its `/health` is process liveness only; the private `/ready` endpoint
   checks bounded database connectivity and the same effective business ACLs
   used by provisioning, including the exact UUID-returning RPC, restricted
   non-login definer owner, owner role flags/memberships and empty search path.
   It returns only 200/503 with a fixed message and
   never creates a profile. Do not publish or route it through public ingress.
   It does not verify issuer binding or native membership; those require the
   authorized real profile request.
2. Configure its server environment:

   | Variable                    | Value                                                                                                                        |
   | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
   | MDE_OPENBOT_ORIGIN          | https://mde-openbot-development.up.railway.app                                                                               |
   | MDE_IDENTITY_ISSUER         | mde-native-development (stable deployment identifier, confirmed once before creating bindings)                               |
   | MDE_OPENBOT_ORGANIZATION_ID | default, only after proving intended ordinary customers are members of this native scope                                     |
   | MDE_PROFILE_DATABASE_URL    | postgresql://mde_profile_login.gczueoawsjyockieqqqg:[URL-encoded password]@aws-2-us-east-1.pooler.supabase.com:5432/postgres |
   | MDE_PROFILE_CA_PEM          | Official Supabase root CA PEM from the verified connection settings                                                          |
   | PORT                        | 3002 (or the selected private service port)                                                                                  |

   Supply secrets only through the approved secret store/Railway variables on
   the private service. The runtime forces verify-full, validates the exact
   host, project, session port and role, rejects arbitrary URI options, limits
   the connection pool to four, and keeps the existing adapter's bounded
   reserve/statement/lock/transaction timeouts. Never print the URI or CA
   environment, pass a credential to the browser, or disable TLS checks.
   The profile-only route limits each service process to 120 admitted requests
   per 60-second window and eight concurrent requests before native auth;
   each verified native subject gets six provisioning attempts per window
   and at most one database operation in flight. Independently authenticated
   concurrent requests for that subject share the pending result (or failure),
   not a cached identity or additional write. Each request still consumes
   route admission; only the actual database attempt consumes subject quota.
   Excess requests receive HTTP 429 with Retry-After. Failed attempts consume
   quota and release concurrency slots.
   Quotas use monotonic time and bounded process-local state; a new process
   resets them. Run exactly one profile-service replica until a shared
   cross-replica limiter is implemented and verified. This is not an edge
   DDoS defense; a saturated global budget can temporarily affect other users.

3. Credential provisioning is a separate reviewed operator action, not a
   rewrite of applied schema migrations. Reconfirm the exact target project,
   all three migration versions, backup/recovery evidence and absent/conflict
   state. Create the dedicated role with NOLOGIN NOINHERIT NOSUPERUSER
   NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS, grant only
   `mde_profile_runtime` WITH INHERIT FALSE, SET TRUE, ADMIN FALSE, and bind its
   name to the chosen issuer in `mde_private.profile_issuers`. Set its password
   securely (e.g. interactive psql password command via protected operator
   connection), then enable LOGIN only for the isolated reviewed test/runtime.
   Reject any preexisting conflicting role/binding rather than replacing it.
   Verify the real login can only SET the profile capability and call
   `mde_private.ensure_profile`, cannot select/modify business tables directly,
   cannot SET another role, and cannot assert an unbound issuer. Do not grant
   business/rental readers, admin capability or generic SQL execution. The
   profile adapter refuses unexpected role memberships/flags, direct or PUBLIC
   business table/column/sequence permissions, schema CREATE, extra public or private
   function execution and direct login execution of the provision RPC. Provisioning has NOT been performed by this PR.
4. Configure the trusted ingress to route exactly POST /mde/business/profile
   to that private service (other methods fail 405); other /mde/business/
   paths return 404. All native paths remain with OpenBot. If using the supplied
   candidate, build `docker build -f examples/mde/data/Ingress.Dockerfile .`.
   Set MDE_PUBLIC_HOST to the verified public hostname without scheme,
   MDE_PROFILE_UPSTREAM to the actual private profile service host:port,
   OPENBOT_UPSTREAM to the native service's actual private host:port, PORT to
   the Railway ingress target port. Leave MDE_INGRESS_BIND at the IPv6
   wildcard default for private networking; local tests bind loopback only.
   The ingress runs as a dedicated non-root UID/GID 10001 with writable Caddy
   data and configuration directories. Caddy terminates no TLS itself; this configuration assumes Railway HTTPS
   termination and sets canonical forwarded host/proto. Never use it as a
   public plaintext proxy. Preserve existing public OAuth callback, host,
   native websockets, streaming, attachments, health and service volume.
   Set MDE_TRUSTED_EDGE_CIDRS to the verified immediate Railway edge peer
   CIDRs (space-separated), not all private ranges or 0.0.0.0/0. Railway
   documents X-Real-IP as the client address; Caddy trusts it only from
   configured peers and uses strict right-to-left X-Forwarded-For fallback.
   Both upstream IP headers are rewritten to the resolved address and the
   raw Forwarded header is removed. The candidate also rejects every request
   from a non-allowlisted immediate TCP peer before proxying, including
   native routes and the profile path. Health probes must originate from
   verified allowed peers; do not broadly allow private ranges to make probes
   pass. Confirm the edge overwrites client-
   supplied X-Real-IP and appends X-Forwarded-For before using this path.
   The ingress image validates the explicit list at startup, rejects empty,
   malformed, /0 and private_ranges shortcut values, and will not bind on
   invalid configuration. Valid CIDR syntax is not evidence of edge ownership.
   Railway's published header table documents X-Real-IP but not the immediate
   peer ranges, spoof-overwrite semantics or X-Forwarded-For append behavior;
   obtain that evidence before enabling this ingress.
   No production CIDR is assumed in source. If the edge peer ranges or
   header behavior cannot be independently established, retain the original
   native route. Verify two different genuine client addresses through the
   isolated Railway ingress, forged incoming headers, native session IP
   attribution and login rate limiting before moving the public domain.
   Local loopback tests prove configuration behavior, not Railway edge trust.
   Keep the prior public routing ready to restore. Use existing supported
   same-origin routing if it can provide equivalent isolation and trust; do
   not introduce a separate ingress merely because this image exists.
5. Test the actual isolated deployment before enabling automatic browser sync:
   native health/root, OAuth redirect and login, native API/socket/streaming
   parity, authenticated same-origin POST, denied anonymous and forged actor
   requests, private service not independently public. Test two genuine
   distinct approved native users in separate browser contexts, stable profile
   IDs across reload/re-login, distinct persisted records, wrong scope and
   revoked/logout denial, no orphan/duplicate profiles. If default does not
   contain ordinary users, implement a verified native membership resolution
   path instead of inventing membership or trusting a client-selected scope.
6. Build the native MDE web image with
   `docker build -f examples/mde/Dockerfile --build-arg VITE_MDE_PROFILE_SYNC=1 .`
   only when the route and credential are ready. Default is 0, so ordinary
   OpenBot and existing deployments are unaffected. The sync component mounts
   inside the native authenticated organization boundary, sends a bounded
   no-body same-origin POST, and reports a recoverable failure using the
   native toast with retry. No profile UUID is stored in the browser or used
   as an authorization token. Authorized server-side business entry points
   must reuse the verified provisioning function when needed; do not require
   the browser effect to have succeeded first. That integration belongs to
   SAN-1762/SAN-1779 and must not broaden this profile-only service.
   Profile identity comes solely from a freshly
   verified session on the server; logout or switch aborts the old UI request.
   Browser cancellation does not revoke a transaction that was already
   authenticated; test hosted logout/revocation separately.
7. Rollback: disable the web-build opt-in, restore the previous public routing
   and image, disable the dedicated login and revoke its capability/binding
   through the authorized operator, close its sessions, remove the private
   service credential. Preserve committed profiles and audit history; do not
   drop tables or reset hosted Supabase. Verify legacy and native DBs unchanged.
   No public launch, business approval gates, automatic legacy identity import
   or Mastra authority grant is included.

## SAN-1816 — Same-origin routing release

Read-only audit on December 8, 2026: the existing Railway development domain
points to mde-openbot on port 3001, not an ingress. MDE Profile has no public
domain and runs one replica. Anonymous valid-shape POST /mde/business/profile
returned 404; private /health returned 200 and /ready returned 503.
December 9 release evidence in PR #86 records 17 applied migrations, private
/ready 200 and preserved checked records after PRs #85 and #86. The public
profile POST still returned 404 on December 9; database repair alone does
not activate ingress or browser synchronization. Recheck readiness before
cutover; do not widen grants or bypass readiness.
**First failing boundary (December 15, 2026, pinned v1.2.22 image b2bc2d56…):**
the public hostname is a Railway service domain that targets mde-openbot:3001
directly, and OpenBot cannot serve a tenant path. Evidence: all 532 paths in
`api/openapi.yaml` are under `/api/v2`; the server binary's tenant-package
loader reads only brand, agents, channels, model, knowledge, skills and
directives YAML, with no route, upstream or proxy setting
(`INTELLIGENCE_GATEWAY_PROXY` carries only the Intelligence gateway socket);
`docs/architecture.md` itself splits paths with an Ingress or HTTPRoute in front
of OpenBot. Railway edge rules support allow/block/challenge/redirect/cache,
not forwarding one path to another private service, and a redirect would break
the same-origin session boundary. So an ingress in front is the supported
path. Reuse the existing Caddy candidate rather than create a second auth
system or patch the released server.

**Edge peer measured (read-only, Railway network flow and HTTP logs, iad):**
public requests reach a service over Railway's private IPv6 network from
`fd12:0:8:0:a000:<n>:8000:1`, with n seen as a, b, c, 4f, 50, 9e, 9f, a1, a4,
a5. The project's own services live in `fd12:986d:88b1:1::/64`. Public POST
request SLe6ETWuR0aadoAjAax-fw (22:58:28.992 UTC) matches a flow from n=c
within 1 ms. The candidate range is `fd12:0:8:0:a000::/80`: an observed edge-peer range; the different project subnet does not prove that
other workloads cannot originate from this range. Railway publishes
no ranges and says its specifications may change, so this is an observation,
not a guarantee. Not measured: the health-probe source (flow logs did not record
it) and whether the edge overwrites a client-supplied X-Real-IP. Leave the
ingress service's healthcheck path empty. If the range ever drifts, every
request returns 403 and the rollback below restores service.

**Prepare the existing ingress candidate (local proof first):** use the
pinned Ingress.Dockerfile, same repository root, one stateless replica,
and the existing profile and OpenBot services. Do not attach a database volume.
If a separate ingress service is needed, provision it only for reviewed
development cutover; do not move the existing hostname first. The candidate
forwards only POST /mde/business/profile to the profile service. It rejects
other methods with 405/Allow: POST even when Profile is unavailable, reserves
/mde/business and its descendants, and passes native paths through unchanged.
An unavailable profile upstream returns 502 (never a fabricated success);
the existing browser retry handles non-2xx responses.

**Railway configuration — verify against service settings before staging:**

- Ingress: `RAILWAY_DOCKERFILE_PATH=examples/mde/data/Ingress.Dockerfile`;
  `PORT=8080` (selected ingress port); `MDE_PUBLIC_HOST` is the exact
  verified external hostname; `OPENBOT_UPSTREAM` and
  `MDE_PROFILE_UPSTREAM` are the existing private service DNS names plus
  actual listening ports (OpenBot port 3001 confirmed; verify Profile's
  port from the running service). Use Railway private DNS/reference variables,
  not publicly accessible profile endpoints or client-supplied targets.
- `MDE_TRUSTED_EDGE_CIDRS=fd12:0:8:0:a000::/80` (measured above). Do not
  widen it, whitelist all private networks, or remove the peer rejection.
  Prove it on the canary hostname before cutover: a request through the real
  edge must be accepted, and a request with forged `X-Real-IP` and
  `X-Forwarded-For` must reach OpenBot with the address in Railway's HTTP log
  `src_ip` for the same request id (read the address OpenBot records for the
  session). If the edge does not overwrite the header, keep the native hostname.
- `MDE_PROFILE_UPSTREAM=mde-profile.railway.internal:3002` (the service's
  `PORT`, default 3002) and `OPENBOT_UPSTREAM=mde-openbot.railway.internal:3001`;
  `PORT=8080`; `MDE_INGRESS_BIND` stays at its IPv6 default.
- Hostname: a Railway service domain is created per service and is not
  documented as movable, so the ingress gets a new hostname (expected
  `mde-ingress-development.up.railway.app`). Cutover therefore changes
  `BETTER_AUTH_URL`, `OPENBOT_PUBLIC_URL` and `TRUSTED_ORIGINS` on OpenBot,
  including the exact new HTTPS origin as a comma-separated member of
  `TRUSTED_ORIGINS` (preserve other authorized origins; no wildcard or path),
  `MDE_OPENBOT_ORIGIN` on Profile, and `MDE_PUBLIC_HOST` on ingress,
  and adds the new Google OAuth redirect URI (owner action;
  keep the old URI). Sessions on the old host end. Existing sign-ins on
  mde-openbot-development.up.railway.app keep working until cutover.
- OpenBot: preserve its public OAuth origin, native volume, API/socket paths
  and pinned image. Keep `VITE_MDE_PROFILE_SYNC=0` until live route and
  database readiness are verified; then set it to 1 at Docker build time,
  not only in runtime environment. Verify the resulting browser requests
  the exact POST after native sign-in.
- Profile: preserve the private-only service, dedicated database URL, CA,
  issuer, organization and single replica. Confirm /ready after the reviewed
  ACL migration, and test authorized scope before any real customer write.

**Cutover acceptance:** separate origin-independent ingress checks from
authentication checks. Before cutover, verify untrusted peer rejection (403),
unsupported method (405 with Allow), unknown business paths (404), native
passthrough including /ready, health, SSE and WebSocket, and forwarding-header
overwrite against Railway logs for two genuine client addresses. The canonical
profile path has no trailing slash; the slash variant returns 404.
Do not expect login or a valid-origin POST to succeed on the canary while
OpenBot and Profile still use the old origin.

After the coordinated origin change, verify a valid-origin unauthenticated
POST returns 401 using the following probe (no session cookie):

```bash
origin=https://mde-ingress-development.up.railway.app
curl -i -X POST "$origin/mde/business/profile" \
  -H "Origin: $origin" \
  -H "Sec-Fetch-Site: same-origin" \
  -H "X-MDE-Profile-Request: 1"
```

Also verify wrong origin 403, malformed authenticated body/query 400,
native Google login and OAuth redirects, cookie attribution, and authorized
profile POST 200. Use two genuine authorized QA customer contexts to prove one
stable UUID per customer, no duplicate profiles, logout denial and persisted
audit evidence. Only then enable the opt-in build flag.

**Owner-approved order and rollback (Railway development only):**

1. Create service `mde-ingress` from this repo, `RAILWAY_DOCKERFILE_PATH=examples/mde/data/Ingress.Dockerfile`,
   the ingress variables above, one replica, no volume, no healthcheck path,
   then generate its domain targeting port 8080. Rollback: delete the candidate.
2. Canary on the new hostname: run only the origin-independent ingress checks
   above. OpenBot and Profile origins remain untouched. Stop if edge trust or
   header overwrite cannot be established.
3. Record previous settings securely. Register the new Google callback while
   retaining the old one. In a coordinated development cutover, set
   `BETTER_AUTH_URL`, `OPENBOT_PUBLIC_URL` and `TRUSTED_ORIGINS` on OpenBot,
   ensuring the exact new HTTPS origin is a comma-separated trusted member; set
   `MDE_OPENBOT_ORIGIN` to the exact new HTTPS origin on Profile, and confirm
   `MDE_PUBLIC_HOST` on ingress. Redeploy affected services and verify readiness,
   then run the post-cutover authentication checks above. Rollback: restore
   previous OpenBot and Profile origin settings and images, redeploy, and
   verify login on the original hostname; retain the old OAuth callback.
4. Only after step 3 passes, build OpenBot with `VITE_MDE_PROFILE_SYNC=1`
   and verify browser-triggered profile synchronization. Rollback: build with 0.

**Local testing only:** Do not enable profile sync, alter Railway routing, apply
migrations, or use real credentials merely to run the local test.

Official routing references: [Railway edge rules](https://docs.railway.com/networking/edge-rules),
[private networking](https://docs.railway.com/networking/private-networking/how-it-works),
[Dockerfile selection](https://docs.railway.com/builds/dockerfiles),
[Caddy matchers](https://caddyserver.com/docs/caddyfile/matchers) and
[reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy).
The provider's edge-rule action list does not establish an alternate native
path router or trusted TCP peer ranges.

## Verification

The existing tests cover exact target configuration, malicious client input,
no fake HTTP success, restricted login, extra-role refusal, wrong issuer,
concurrent provisioning, two synthetic identities with the same email, timeout
and revocation/foreign scope denial. The existing identity PostgreSQL runner
also starts the pinned Caddy image on loopback, checks native passthrough including synthetic SSE and WebSocket echo,
rejects unsupported methods even after Profile stops, and sends the real profile HTTP calls through the configured ingress into
the disposable database. Native responses in that test are synthetic.
The local runner builds the actual ingress image and exercises its startup
guard, including missing/invalid configuration and direct column-grant drift
for the login and runtime role. The private readiness probe is checked with
real PostgreSQL and unexpected ACL, invoker/owner/search-path/owner-role
drift; it is not exposed by the ingress. Direct untrusted loopback peers
are denied even with forged forwarded headers. The HTTP limiter tests
cover session rotation, quota reset, concurrent admission, error release
and the real audit receipt count after rejection.
Both private service/ingress images build; do not confuse these results
with the missing live two-user test or hosted service deployment.

```bash
bun test tests/mde-identity.test.ts tests/mde-profile-provision.test.ts tests/mde-package.test.ts api/client-boundary.test.ts
bash supabase/probes/run_identity_local.sh
bun run format:check
bun run lint
bun run typecheck
```

References: [OpenBot architecture](../../../docs/architecture.md),
[Bun SQL TLS and pool settings](https://bun.com/docs/runtime/sql),
[Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy),
[Railway private networking](https://docs.railway.com/networking/private-networking),
[Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

Client IP references: [Railway request headers](https://docs.railway.com/networking/public-networking/specs-and-limits), [Caddy trusted proxies](https://caddyserver.com/docs/caddyfile/options#trusted-proxies).
