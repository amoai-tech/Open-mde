/**
 * Map one verified, once-claimed native person to a canonical business profile, then mint a
 * short-lived actor token. The resolver login can run exactly one function (`resolve_profile_actor`)
 * and read nothing; the provisioner (PR #87) and the rental login stay separate.
 * Nothing here is registered as a tool, and no model, browser or AG-UI field can supply a profile.
 */
import { SQL } from "bun";
import {
  actorResolverDatabaseConfig,
  businessDatabaseOptions,
  toRentalError,
} from "../../../examples/mde/rentals/db";
import { mintActorToken, RentalError } from "../../../shared/authority-kernel";
import {
  type AuthorizedPrivateRun,
  isCurrentAuthorizedRun,
} from "./private-run-authority";

/**
 * One resolver pool per owning runtime, not per request. It lives as long as the process: it
 * connects lazily, idle connections close after 30 s and none outlives 60 s (see
 * `businessDatabaseOptions`); the owning runtime closes it on storage shutdown with
 * `SQL.close({ timeout: 5 })`. Pins `database: "postgres"` and verified TLS, so an inherited
 * PG_DATABASE / PGDATABASE or `sslmode` cannot redirect or weaken it.
 */
export function connectActorResolver(
  env: Record<string, string | undefined>,
): SQL {
  return new SQL({
    ...businessDatabaseOptions(actorResolverDatabaseConfig(env)),
    max: 2,
  });
}

const RESOLVER_LOGIN_AUDIT_SQL = `
    with resolver as (
      select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      join pg_roles o on o.oid = p.proowner
      where n.nspname = 'mde_private' and p.proname = 'resolve_profile_actor'
        and oidvectortypes(p.proargtypes) = 'text' and p.prorettype = 'uuid'::regtype
        and p.prosecdef and p.proconfig = array['search_path=""']::text[]
        and o.rolname = 'mde_actor_resolver_owner'
        and not (o.rolcanlogin or o.rolinherit or o.rolsuper or o.rolbypassrls
          or o.rolcreaterole or o.rolcreatedb or o.rolreplication)
    )
    select session_user = 'mde_actor_resolver_login'
      and current_user = session_user
      and l.rolcanlogin and not (l.rolinherit or l.rolsuper or l.rolbypassrls
        or l.rolcreaterole or l.rolcreatedb or l.rolreplication)
      and not (r.rolcanlogin or r.rolinherit or r.rolsuper or r.rolbypassrls
        or r.rolcreaterole or r.rolcreatedb or r.rolreplication)
      and (select count(*) from pg_auth_members m where m.member = l.oid) = 1
      and exists (select 1 from pg_auth_members m where m.member = l.oid
        and m.roleid = r.oid and m.set_option and not m.inherit_option and not m.admin_option)
      and not exists (select 1 from pg_auth_members m where m.member = r.oid)
      and has_schema_privilege(r.oid, 'mde_private', 'USAGE')
      and not has_function_privilege(l.oid, f.oid, 'EXECUTE')
      and has_function_privilege(r.oid, f.oid, 'EXECUTE')
      and not has_function_privilege(r.oid, f.oid, 'EXECUTE WITH GRANT OPTION')
      and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'mde_private' and p.oid <> f.oid
        and (has_function_privilege(l.oid,p.oid,'EXECUTE')
          or has_function_privilege(r.oid,p.oid,'EXECUTE')))
      -- An explicit grant anywhere else is not hidden by an extension's default PUBLIC access.
      and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
          and p.oid <> f.oid
          and exists (select 1 from aclexplode(coalesce(p.proacl,
              acldefault('f'::"char", p.proowner))) a
            where a.grantee in (l.oid, r.oid)))
      -- A non-extension routine's effective EXECUTE through PUBLIC is also refused.
      and not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
          and p.oid <> f.oid
          and not exists (select 1 from pg_depend d
            where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
          and (
            (has_schema_privilege(l.oid, n.oid, 'USAGE')
              and has_function_privilege(l.oid, p.oid, 'EXECUTE'))
            or (has_schema_privilege(r.oid, n.oid, 'USAGE')
              and has_function_privilege(r.oid, p.oid, 'EXECUTE'))
          ))
      and not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
        and case when exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass
            and d.objid = c.oid and d.deptype = 'e')
          -- Extension scripts grant PUBLIC objects on purpose (pg_stat_statements). Extension
          -- membership alone is not safe: reject explicit grants to either resolver role.
          then (
            (c.relkind in ('r','p','v','m','f') and (
              exists (select 1 from aclexplode(coalesce(c.relacl,
                  acldefault('r'::"char", c.relowner))) a
                where a.grantee in (l.oid, r.oid))
              or exists (select 1 from pg_attribute a
                where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
                and a.attacl is not null
                and exists (select 1 from aclexplode(a.attacl) g
                  where g.grantee in (l.oid, r.oid)))))
            or (c.relkind = 'S' and exists (select 1 from aclexplode(coalesce(c.relacl,
                  acldefault('s'::"char", c.relowner))) a
                where a.grantee in (l.oid, r.oid))))
          else (
            (c.relkind in ('r','p','v','m','f') and (
              has_any_column_privilege(l.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
              or has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
              or has_table_privilege(l.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')
              or has_table_privilege(r.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')))
            or (c.relkind = 'S' and (
              has_sequence_privilege(l.oid,c.oid,'USAGE,SELECT,UPDATE')
              or has_sequence_privilege(r.oid,c.oid,'USAGE,SELECT,UPDATE'))))
        end)
      and not exists (select 1 from pg_namespace n
        where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
        and (has_schema_privilege(l.oid,n.oid,'CREATE') or has_schema_privilege(r.oid,n.oid,'CREATE')))
      and not has_database_privilege(l.oid, current_database(), 'CREATE')
      and not has_database_privilege(r.oid, current_database(), 'CREATE')
      as allowed
    from pg_roles l cross join pg_roles r cross join resolver f
    where l.rolname=session_user and r.rolname='mde_actor_resolver'`;

/**
 * Verify the actual login, owner, membership and grants before the first resolution for an
 * authorized run. That run's resolved profile is cached so concurrent and later tool calls in the
 * same request share one audit/lookup; expiry is rechecked on every token mint.
 */
async function assertResolverLogin(tx: SQL): Promise<void> {
  const [check] = await tx.unsafe<{ allowed: boolean }[]>(
    RESOLVER_LOGIN_AUDIT_SQL,
  );
  if (!check?.allowed) throw new RentalError("CONFIGURATION");
}

const PROFILE_LOOKUP_TIMEOUT_MS = 5_000;
/**
 * One in-flight or resolved lookup per authorized run. Concurrent calls share it. A null result
 * (unknown subject) is removed, so a profile created mid-run is visible to a later call.
 */
const resolvedProfiles = new WeakMap<
  AuthorizedPrivateRun,
  Promise<string | null>
>();

/** Bound one lookup. A timed-out transaction still owns its connection, so discard it. */
function withinLookup<T>(
  ms: number,
  work: Promise<T>,
  onTimeout: () => void,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout();
      reject(new RentalError("UNAVAILABLE"));
    }, ms);
  });
  return Promise.race([work, deadline]).finally(() => {
    clearTimeout(timer);
    // The losing promise can settle after the connection has been closed.
    work.catch(() => undefined);
  });
}

async function lookupPrivateRunProfile(
  sql: SQL,
  run: AuthorizedPrivateRun,
  clock: () => number,
): Promise<string | null> {
  let connection: Awaited<ReturnType<SQL["reserve"]>>;
  try {
    connection = await sql.reserve({
      signal: AbortSignal.timeout(PROFILE_LOOKUP_TIMEOUT_MS),
    });
  } catch (error) {
    throw toRentalError(error);
  }
  let closing: Promise<unknown> | undefined;
  try {
    if (!isCurrentAuthorizedRun(run, clock())) return null;
    const remainingMs = Math.min(PROFILE_LOOKUP_TIMEOUT_MS, run.exp - clock());
    if (remainingMs <= 0) return null;
    const id = await withinLookup(
      remainingMs,
      connection.begin(async (tx) => {
        await tx`set transaction read only`;
        await tx`set local statement_timeout = '5s'`;
        await tx`set local lock_timeout = '2s'`;
        await tx`set local transaction_timeout = '10s'`;
        await assertResolverLogin(tx);
        await tx`set local role mde_actor_resolver`;
        const [row] = await tx<{ id: string | null }[]>`
          select mde_private.resolve_profile_actor(${run.actorId}::text) as id
        `;
        return row?.id ?? null;
      }),
      () => {
        // Closing a reserved client discards its connection instead of returning a busy
        // connection (and any open transaction) to the pool.
        try {
          closing ??= connection.close({ timeout: 0 }).catch(() => undefined);
        } catch {
          closing ??= Promise.resolve();
        }
      },
    );
    return isCurrentAuthorizedRun(run, clock()) ? id : null;
  } catch (error) {
    // Fixed category only; never raw SQL, credentials, the subject or a token.
    throw toRentalError(error);
  } finally {
    if (closing) await closing;
    else connection.release();
  }
}

/** Profile UUID for an authorized run's native subject, or null when unknown or expired. */
export async function resolvePrivateRunProfile(
  sql: SQL,
  run: AuthorizedPrivateRun,
  clock: () => number = Date.now,
): Promise<string | null> {
  if (!isCurrentAuthorizedRun(run, clock())) return null;
  const cached = resolvedProfiles.get(run);
  if (cached) return cached;
  // No await occurs before the set below: the get/set pair is atomic on this JS thread,
  // so concurrent callers share this one in-flight lookup.
  const lookup = lookupPrivateRunProfile(sql, run, clock).then(
    (profile) => {
      if (profile === null) resolvedProfiles.delete(run);
      return profile;
    },
    (error) => {
      resolvedProfiles.delete(run);
      throw error;
    },
  );
  resolvedProfiles.set(run, lookup);
  return lookup;
}

/**
 * Fresh token for the run's own profile, capped at 55 s and at the run's expiry. Expiry is
 * rechecked after the lookup, because the lookup is I/O and the run may have ended meanwhile.
 */
export async function tokenForPrivateRun(
  sql: SQL,
  run: AuthorizedPrivateRun,
  tokenKey: string,
  clock: () => number = Date.now,
): Promise<string | null> {
  const profile = await resolvePrivateRunProfile(sql, run, clock);
  const now = clock();
  // Database tokens carry whole seconds: no positive lifetime left in the final second.
  if (
    !profile ||
    !isCurrentAuthorizedRun(run, now) ||
    Math.floor(run.exp / 1000) <= Math.floor(now / 1000)
  )
    return null;
  return mintActorToken({
    profileId: profile,
    key: tokenKey,
    now: new Date(now),
    expiresAtMs: run.exp,
  });
}
