import type { SQL } from "bun";
import { assertVerifiedPerson, verifyOpenBotPerson } from "./identity";

type Authority = Parameters<typeof verifyOpenBotPerson>[0];

type Profile = Awaited<ReturnType<typeof verifyOpenBotPerson>>;
export type ProfileStore = (person: Profile) => Promise<string>;

async function assertProfileLogin(tx: SQL): Promise<void> {
  const [login] = await tx`
      select rolcanlogin, rolsuper, rolbypassrls, rolcreaterole,
             rolcreatedb, rolreplication, rolinherit,
             current_user = session_user as original_login,
             pg_has_role(session_user, 'mde_profile_runtime', 'MEMBER') as runtime_member,
             pg_has_role(session_user, 'mde_profile_writer', 'MEMBER') as writer_member,
             exists (
               select 1 from pg_auth_members m
               where m.member = pg_roles.oid
                 and (
                   m.roleid <> 'mde_profile_runtime'::regrole
                   or m.inherit_option or m.admin_option or not m.set_option
                 )
             ) as unexpected_membership,
             exists (
               select 1 from pg_auth_members m
               where m.member = 'mde_profile_runtime'::regrole
             ) as runtime_has_parent,
             exists (
               select 1 from pg_roles r where r.rolname = 'mde_profile_runtime'
                 and (r.rolcanlogin or r.rolinherit or r.rolsuper or r.rolbypassrls
                      or r.rolcreaterole or r.rolcreatedb or r.rolreplication)
             ) as unsafe_runtime
      from pg_roles where rolname = session_user
    `;
  if (
    !login?.rolcanlogin ||
    !login.original_login ||
    !login.runtime_member ||
    login.writer_member ||
    login.unexpected_membership ||
    login.runtime_has_parent ||
    login.unsafe_runtime ||
    login.rolsuper ||
    login.rolbypassrls ||
    login.rolcreaterole ||
    login.rolcreatedb ||
    login.rolreplication ||
    login.rolinherit
  ) {
    throw new Error("Dedicated identity database login required");
  }
}

async function assertProfilePermissions(tx: SQL): Promise<void> {
  // Membership alone is not sufficient: direct and PUBLIC grants also
  // confer privileges. Reject unexpected business ACLs for both roles.
  const [permissions] = await tx`
      with checked_roles as (
        select session_user::regrole::oid as id
        union all select 'mde_profile_runtime'::regrole::oid
      ), expected_rpc as (
        select p.oid from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace join pg_roles owner on owner.oid = p.proowner
        where n.nspname = 'mde_private'
          and (
            (p.proname = 'ensure_profile'
              and p.pronargs = 4
              and oidvectortypes(p.proargtypes) = 'text, text, text, text'
              and p.prorettype = 'uuid'::regtype)
            or
            (p.proname = 'resolve_profile_actor'
              and p.pronargs = 1
              and oidvectortypes(p.proargtypes) = 'text'
              and p.prorettype = 'uuid'::regtype)
          )
          and p.prokind = 'f'
          and p.prosecdef and p.proconfig = array['search_path=""']::text[]
          and owner.rolname = 'mde_profile_writer'
          and not (owner.rolcanlogin or owner.rolinherit or owner.rolsuper
                   or owner.rolbypassrls or owner.rolcreaterole
                   or owner.rolcreatedb or owner.rolreplication)
          and not exists (select 1 from pg_auth_members m where m.member = owner.oid)
      )
      select exists (
        select 1 from checked_roles r cross join pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname in ('public','mde_private') and (
          (c.relkind in ('r','p','v','m','f') and (
            has_any_column_privilege(r.id,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
            or has_table_privilege(r.id,c.oid,'DELETE,TRUNCATE,TRIGGER,MAINTAIN')
          )) or (c.relkind = 'S' and has_sequence_privilege(r.id,c.oid,'USAGE,SELECT,UPDATE'))
        )
      ) or exists (
        select 1 from checked_roles r cross join pg_namespace n
        where n.nspname in ('public','mde_private') and has_schema_privilege(r.id,n.oid,'CREATE')
      ) or exists (
        select 1 from checked_roles r cross join pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public','mde_private')
          and p.oid not in (select oid from expected_rpc) and has_function_privilege(r.id,p.oid,'EXECUTE')
      ) as excessive,
      has_schema_privilege('mde_profile_runtime','mde_private','USAGE')
        and exists (
          select 1 from expected_rpc
          where has_function_privilege('mde_profile_runtime',oid,'EXECUTE')
            and not has_function_privilege('mde_profile_runtime',oid,'EXECUTE WITH GRANT OPTION')
            and not has_function_privilege(session_user,oid,'EXECUTE')
        ) as can_provision
    `;
  if (!permissions?.can_provision || permissions.excessive) {
    throw new Error("Dedicated identity database login required");
  }
}

// Shared bounded role/ACL validation for the write and the private readiness probe.
async function withProfileConnection<T>(
  sql: SQL,
  operation: (tx: SQL) => Promise<T>,
): Promise<T> {
  // Abort a queued reservation rather than racing an unbounded write.
  const connection = await sql.reserve({ signal: AbortSignal.timeout(5000) });
  try {
    return await connection.begin(async (tx) => {
      await tx`set local statement_timeout = '8s'`;
      await tx`set local lock_timeout = '2s'`;
      await tx`set local transaction_timeout = '15s'`;
      await assertProfileLogin(tx);
      await assertProfilePermissions(tx);
      await tx`set local role mde_profile_runtime`;
      return operation(tx);
    });
  } finally {
    await connection.release();
  }
}

/** Non-mutating private readiness: connectivity and business ACLs, not
 * proof of the issuer binding, native membership or successful provisioning.
 */
export async function checkProfileReadiness(sql: SQL): Promise<void> {
  await withProfileConnection(sql, async (tx) => {
    await tx`select 1`;
  });
}

/** Server-only profile store; the subject must already be verified. */
export function profileStore(sql: SQL): ProfileStore {
  return async (person) => {
    assertVerifiedPerson(person);
    return withProfileConnection(sql, async (tx) => {
      const rows = await tx<{ id: string }[]>`
          select mde_private.ensure_profile(
            ${person.issuer}, ${person.subject}, ${person.email}, ${person.name}
          ) as id`;
      const id = rows[0]?.id;
      if (!id) throw new Error("Profile provisioning failed");
      return id;
    });
  };
}

/** For a supported same-origin server handler only. The handler must validate
 * Origin and CSRF before calling this; never expose a generic SQL or actor API.
 * No actor, issuer or role is accepted from the browser or model.
 */
export async function provisionOpenBotProfile(
  authority: Authority,
  cookieHeader: string,
  store: ProfileStore,
  request: typeof fetch = fetch,
): Promise<{ profileId: string }> {
  const person = await verifyOpenBotPerson(authority, cookieHeader, request);
  return { profileId: await store(person) };
}
