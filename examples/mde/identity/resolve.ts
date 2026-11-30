// Server-side only. Never bundle this module into the browser or pass cookies to a model.
import type { SQL } from "bun";

type RecordValue = Record<string, unknown>;
function record(value: unknown): RecordValue {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid OpenBot response");
  return value as RecordValue;
}

function identifier(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(value))
    throw new Error("Invalid OpenBot identity");
  return value;
}

function sessionCookie(request: Request): string {
  const entries = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => /^(?:__Secure-)?better-auth\.session_token=/.test(part));
  // In the hosted HTTPS deployment, only accept the secure session cookie.
  if (
    entries.length !== 1 ||
    !/^__Secure-better-auth\.session_token=[^;\s,]+$/.test(entries[0])
  )
    throw new Error("OpenBot session required");
  return entries[0];
}

// All destinations are derived from trusted server configuration, never the request.
async function nativeActor(
  request: Request,
  configuredOrigin: string,
  fetcher: typeof fetch,
): Promise<{ issuer: string; subject: string }> {
  const origin = new URL(configuredOrigin);
  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  )
    throw new Error("Invalid OpenBot origin");
  const cookie = sessionCookie(request);
  async function read(path: string): Promise<RecordValue> {
    const response = await fetcher(new URL(path, origin), {
      headers: { cookie, accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("OpenBot session refused");
    return record(await response.json());
  }
  // Resolve the active workspace from the caller's own server-verified membership list.
  let active: string | undefined;
  let cursor: string | null = null;
  const seen = new Set<string>();
  for (let page = 0; page < 20; page++) {
    const path = new URL("/api/v2/people/me/organizations", origin);
    if (cursor !== null) path.searchParams.set("cursor", cursor);
    const result = await read(path.pathname + path.search);
    if (!Array.isArray(result.organizations))
      throw new Error("Invalid OpenBot membership response");
    for (const value of result.organizations) {
      const organization = record(value);
      if (organization.active === true) {
        if (active !== undefined)
          throw new Error("Ambiguous active organization");
        active = identifier(organization.id);
      }
    }
    if (result.nextCursor === null) break;
    if (
      typeof result.nextCursor !== "string" ||
      !/^[A-Za-z0-9_-]{1,4096}$/.test(result.nextCursor) ||
      seen.has(result.nextCursor) ||
      page === 19
    )
      throw new Error("Invalid OpenBot membership pagination");
    cursor = result.nextCursor;
    seen.add(cursor);
  }
  if (!active) throw new Error("OpenBot membership required");
  const result = await read(`/api/v2/organizations/${active}/people/me`);
  const person = record(result.person);
  if (person.revoked !== false) throw new Error("OpenBot access revoked");
  return { issuer: origin.origin, subject: identifier(person.id) };
}

export type ProfileStore = {
  ensure(issuer: string, subject: string): Promise<string>;
};

// Only this function links the current native session to a business profile.
// No browser-supplied user ID, organization, role, email or token exchange.
export async function ensureCurrentProfile(
  request: Request,
  configuredOrigin: string,
  store: ProfileStore,
  fetcher: typeof fetch = fetch,
): Promise<{ profileId: string }> {
  const actor = await nativeActor(request, configuredOrigin, fetcher);
  const profileId = await store.ensure(actor.issuer, actor.subject);
  return { profileId };
}

// Supply a dedicated server connection with membership of mde_identity_writer.
// Never use postgres, service_role, or OpenBot's operational DATABASE_URL.
export function postgresProfileStore(sql: SQL): ProfileStore {
  return {
    ensure: (issuer, subject) =>
      sql.begin(async (tx) => {
        await tx`set transaction isolation level read committed`;
        // Refuse a migration/administrative connection before switching roles.
        const [login] = await tx`
          select rolcanlogin, rolsuper, rolbypassrls, rolcreaterole,
                 rolcreatedb, rolreplication
          from pg_roles where rolname = current_user
        `;
        if (
          !login?.rolcanlogin ||
          login.rolsuper ||
          login.rolbypassrls ||
          login.rolcreaterole ||
          login.rolcreatedb ||
          login.rolreplication
        )
          throw new Error("Dedicated identity database login required");
        await tx`set local role mde_identity_writer`;
        await tx`
          insert into mde_identity.profiles (issuer, subject)
          values (${issuer}, ${subject})
          on conflict (issuer, subject) do nothing
        `;
        // A second statement sees the winner of a concurrent insert at READ COMMITTED.
        const rows = await tx`
          select id from mde_identity.profiles
          where issuer = ${issuer} and subject = ${subject}
        `;
        const id = rows[0]?.id;
        if (rows.length !== 1 || typeof id !== "string")
          throw new Error("Business identity provisioning failed");
        return id;
      }),
  };
}
