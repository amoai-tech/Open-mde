# OpenBot → MDE business identity (SAN-1760)

This is the first identity work package, not a second authentication system. Native OpenBot remains the authority for the development workspace. The private business profile ID is assigned from the verified OpenBot person ID and stable deployment namespace (the configured canonical HTTPS origin). Keep that namespace immutable; an origin/installation migration requires an explicit identity reconciliation, not automatic email linking.

## What is implemented

- A server-only resolver forwards only the HTTPS Better Auth session cookie to the fixed trusted OpenBot origin. It reads the caller's organizations and resolves the active organization's current person with the native API; missing, revoked, malformed and refused sessions fail closed. Browser-supplied IDs, roles, authorization headers and organization headers are ignored.
- A private Supabase schema stores a stable UUID for each unique issuer + subject. It stores no Google token, password or email. The restricted writer can only insert or read identity keys, not change or delete them. Data API roles receive no access.
- PostgreSQL uniqueness and a transaction make repeated/concurrent provisioning across replicas return the same UUID.

## Runtime integration still required

The MDE Dockerfile uses a released backend image, not server source in this checkout. This module is not wired into that image, and it is not an HTTP endpoint. Do not import it into the browser or expose a generic identity-writing service.

1. Confirm the authenticated response contract on the pinned live deployment using two approved test accounts. The public unauthenticated organization and person routes returned 401; this does not prove authenticated compatibility.
2. Identify a supported server-side request integration for the native session. If a same-origin server adapter is required, review its routing and CSRF protection first; only accept the authenticated browser session, never model or browser-supplied actor IDs. Keep cookies server-side, restrict fixed upstream origin, do not log credentials, recheck current actor on each protected request. Return sanitized failures and audit provisioning/denial at that boundary. Do not reuse desktop/mobile OAuth client IDs for a new web client.
3. After SAN-1758/SAN-1759 prerequisites and independent review, apply the new migration only to the new MDE Supabase business target. Provision a dedicated non-admin database login with membership of `mde_identity_writer` (SET ROLE allowed), server-only credentials and verified TLS. Do not use the migration or service-role credential at runtime. Invoke `ensureCurrentProfile(request, canonicalOrigin, postgresProfileStore(sql))` from the supported trusted adapter. No deployment/startup wiring in this PR.
4. Verify real first/repeated login, two users, logout/revocation and native user isolation. Preserve existing UUIDs or use explicit migration/recovery mapping when importing legacy accounts; no real imports in this PR.
5. Coordinate richer business profile attributes, organization membership and per-resource RLS with SAN-1761; do not duplicate the identity table. The group writer is a trusted server boundary, not a per-user data role. Do not grant it business-table access or authorize user operations from its credentials. Mastra actor exchange and tool authorization are separate work packages.

## Tests

From the repository root:

```sh
bash supabase/probes/run_identity_local.sh
```

The script creates a fresh disposable PostgreSQL 17 container, seeds only simulated Supabase API roles, applies the identity migration, checks ACL/RLS and rollback, runs the real Bun SQL adapter against two connections and confirms exactly two synthetic profiles. It uses a random local test password, a loopback-only ephemeral port and no existing volumes. It is not a complete Supabase CLI rebuild or a live sign-in test.

References: [OpenBot organization API](../../../api/openapi/organizations.yaml), [people API](../../../api/openapi/accounts.yaml), [Supabase Postgres roles](https://supabase.com/docs/guides/database/postgres/roles), [connection options](https://supabase.com/docs/guides/database/connecting-to-postgres), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).
