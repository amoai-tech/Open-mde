import type { SQL } from "bun";
import { assertVerifiedPerson, verifyOpenBotPerson } from "./identity";

type Authority = Parameters<typeof verifyOpenBotPerson>[0];

type Profile = Awaited<ReturnType<typeof verifyOpenBotPerson>>;
export type ProfileStore = (person: Profile) => Promise<string>;

/** Server-only store. The connection must use a dedicated login with only
 * mde_profile_runtime membership, never postgres or service_role.
 * The database checks the login-to-issuer binding; the server verifies the subject.
 */
export function profileStore(sql: SQL): ProfileStore {
  return async (person) => {
    assertVerifiedPerson(person);
    // Abort a queued reservation rather than racing an unbounded write.
    const connection = await sql.reserve({ signal: AbortSignal.timeout(5000) });
    try {
      return await connection.begin(async (tx) => {
        await tx`set local statement_timeout = '8s'`;
        await tx`set local lock_timeout = '2s'`;
        await tx`set local transaction_timeout = '15s'`;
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
                 ) as runtime_has_parent
          from pg_roles where rolname = session_user
        `;
        if (
          !login?.rolcanlogin ||
          !login.original_login ||
          !login.runtime_member ||
          login.writer_member ||
          login.unexpected_membership ||
          login.runtime_has_parent ||
          login.rolsuper ||
          login.rolbypassrls ||
          login.rolcreaterole ||
          login.rolcreatedb ||
          login.rolreplication ||
          login.rolinherit
        ) {
          throw new Error("Dedicated identity database login required");
        }
        await tx`set local role mde_profile_runtime`;
        const rows = await tx<{ id: string }[]>`
          select mde_private.ensure_profile(
            ${person.issuer}, ${person.subject}, ${person.email}, ${person.name}
          ) as id`;
        const id = rows[0]?.id;
        if (!id) throw new Error("Profile provisioning failed");
        return id;
      });
    } finally {
      await connection.release();
    }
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
