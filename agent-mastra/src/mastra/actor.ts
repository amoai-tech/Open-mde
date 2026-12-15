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
  RentalError,
  toRentalError,
} from "../../../examples/mde/rentals/db";
import { mintActorToken } from "../../../examples/mde/rentals/token";
import {
  type AuthorizedPrivateRun,
  isCurrentAuthorizedRun,
} from "./private-run-authority";

/**
 * One resolver pool per owning runtime, not per request. It lives as long as the process: it
 * connects lazily, idle connections close after 30 s and none outlives 60 s (see
 * `businessDatabaseOptions`), so no signal handler is needed; a test owner closes it with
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

/** Verify the actual login, owner, membership and grants before every resolution. */
async function assertResolverLogin(tx: SQL): Promise<void> {
  const [check] = await tx<{ allowed: boolean }[]>`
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
      and not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
        -- Extension scripts grant PUBLIC objects on purpose (pg_stat_statements); skip only members.
        and not exists (select 1 from pg_depend d where d.classid = 'pg_class'::regclass
          and d.objid = c.oid and d.deptype = 'e')
        and ((c.relkind in ('r','p','v','m','f')
          and (has_any_column_privilege(l.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
            or has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
            or has_table_privilege(l.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')
            or has_table_privilege(r.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')))
          or (c.relkind = 'S'
          and (has_sequence_privilege(l.oid,c.oid,'USAGE,SELECT,UPDATE')
            or has_sequence_privilege(r.oid,c.oid,'USAGE,SELECT,UPDATE')))))
      and not exists (select 1 from pg_namespace n
        where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
        and (has_schema_privilege(l.oid,n.oid,'CREATE') or has_schema_privilege(r.oid,n.oid,'CREATE')))
      as allowed
    from pg_roles l cross join pg_roles r cross join resolver f
    where l.rolname=session_user and r.rolname='mde_actor_resolver'
  `;
  if (!check?.allowed) throw new RentalError("CONFIGURATION");
}

/** Profile UUID for an authorized run's native subject, or null when unknown or expired. */
export async function resolvePrivateRunProfile(
  sql: SQL,
  run: AuthorizedPrivateRun,
  clock: () => number = Date.now,
): Promise<string | null> {
  if (!isCurrentAuthorizedRun(run, clock())) return null;
  let connection: Awaited<ReturnType<SQL["reserve"]>>;
  try {
    connection = await sql.reserve({ signal: AbortSignal.timeout(5_000) });
  } catch (error) {
    throw toRentalError(error);
  }
  try {
    const id = await connection.begin(async (tx) => {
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
    });
    return isCurrentAuthorizedRun(run, clock()) ? id : null;
  } catch (error) {
    // Fixed category only; never raw SQL, credentials, the subject or a token.
    throw toRentalError(error);
  } finally {
    connection.release();
  }
}

/**
 * Fresh token for the run's own profile, capped at 55 s and at the run's expiry. Expiry is
 * rechecked after the lookup, because the lookup is I/O and the run may have ended meanwhile.
 */
export async function tokenForPrivateRun(
  sql: SQL,
  run: AuthorizedPrivateRun,
  tokenKey: string,
  profileId?: string | null,
  clock: () => number = Date.now,
): Promise<string | null> {
  const profile =
    profileId ?? (await resolvePrivateRunProfile(sql, run, clock));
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
