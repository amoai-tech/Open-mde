/**
 * SAN-1780 candidate: map only a verified native person to a business profile.
 * Not yet wired into the runtime or private tool registration. The caller owns
 * this isolated resolver pool; the provisioner and rental login remain separate.
 */
import { SQL } from "bun";
import {
  actorResolverDatabaseConfig,
  businessDatabaseOptions,
  RentalError,
  toRentalError,
} from "../../../examples/mde/rentals/db";
import type { ActorAuthority } from "../../../examples/mde/rentals/token";
import { mintActorToken } from "../../../examples/mde/rentals/token";
import type { ViewingConsentAuthority } from "../../../examples/mde/rentals/tools";
import {
  type AuthorizedPrivateRun,
  type AuthorizedViewingResume,
  authorizedRunExpiresAt,
  isCurrentAuthorizedRun,
  isCurrentViewingResume,
  matchesAuthorizedViewing,
} from "./private-run-authority";
import { isCurrentPrivateRun, type VerifiedPrivateRun } from "./verify-run";

/** Create one resolver pool per owning runtime, not per request.
 * The owner must call SQL.close({ timeout: 5 }) on retirement/shutdown.
 * Do not create a replacement until the previous pool has closed.
 */
export function connectActorResolver(
  env: Record<string, string | undefined>,
): SQL {
  const config = actorResolverDatabaseConfig(env);
  return new SQL({ ...businessDatabaseOptions(config), max: 2 });
}

/** Reuse the dedicated role from PR #86; verify the actual login and grants. */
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
        where n.nspname in ('public','mde_private') and c.relkind in ('r','p','v','m','f')
        and (has_any_column_privilege(l.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
          or has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
          or has_table_privilege(l.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')
          or has_table_privilege(r.oid,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')))
      and not exists (select 1 from pg_namespace n where n.nspname in ('public','mde_private')
        and (has_schema_privilege(l.oid,n.oid,'CREATE') or has_schema_privilege(r.oid,n.oid,'CREATE')))
      as allowed
    from pg_roles l cross join pg_roles r cross join resolver f
    where l.rolname=session_user and r.rolname='mde_actor_resolver'
  `;
  if (!check?.allowed) throw new RentalError("CONFIGURATION");
}

export async function resolvePrivateRunProfile(
  sql: SQL,
  run: VerifiedPrivateRun,
): Promise<string | null> {
  if (!isCurrentPrivateRun(run)) return null;
  let connection: Awaited<ReturnType<SQL["reserve"]>>;
  try {
    connection = await sql.reserve({ signal: AbortSignal.timeout(5_000) });
  } catch (error) {
    throw toRentalError(error);
  }
  try {
    if (!isCurrentPrivateRun(run)) return null;
    const id = await connection.begin(async (tx) => {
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
    return isCurrentPrivateRun(run) ? id : null;
  } catch (error) {
    // Fixed category only; never emit raw SQL, credentials, actor or token.
    throw toRentalError(error);
  } finally {
    connection.release();
  }
}

export async function tokenForPrivateRun(
  sql: SQL,
  run: AuthorizedPrivateRun,
  tokenKey: string,
): Promise<string | null> {
  if (!isCurrentAuthorizedRun(run)) return null;
  const profileId = await resolvePrivateRunProfile(sql, run);
  const now = Date.now();
  const expiry = authorizedRunExpiresAt(run);
  // DB token timestamps are whole seconds; no positive lifetime remains in the same second.
  if (
    !profileId ||
    !isCurrentAuthorizedRun(run, now) ||
    expiry === null ||
    !Number.isSafeInteger(expiry) ||
    Math.floor(expiry / 1000) <= Math.floor(now / 1000)
  )
    return null;
  return mintActorToken({
    profileId,
    key: tokenKey,
    now: new Date(now),
    expiresAtMs: expiry,
  });
}

/** Only this server-owned factory issues the actor token for an approved
 * resume. No opaque caller-supplied token or profile id can establish consent.
 * The token is capped at both native assertion expiries and never persisted.
 */
export async function createViewingActorAuthority(
  sql: SQL,
  resume: AuthorizedViewingResume | null,
  toolCallId: string | undefined,
  tokenKey: string,
): Promise<{
  actorAuthority: ActorAuthority;
  viewingConsent: ViewingConsentAuthority;
}> {
  const token = isCurrentViewingResume(resume, toolCallId)
    ? await tokenForPrivateRun(sql, resume.run, tokenKey)
    : null;
  return {
    actorAuthority: {
      async tokenForRun() {
        return isCurrentViewingResume(resume, toolCallId) ? token : null;
      },
    },
    viewingConsent: {
      async allowsViewing(operation) {
        return (
          token !== null &&
          operation.actorToken === token &&
          matchesAuthorizedViewing(resume, toolCallId, operation)
        );
      },
    },
  };
}
