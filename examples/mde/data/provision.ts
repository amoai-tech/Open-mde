import type { SQL } from "bun";
import { verifyOpenBotPerson } from "./identity";

type Authority = Parameters<typeof verifyOpenBotPerson>[0];

type Profile = Awaited<ReturnType<typeof verifyOpenBotPerson>>;
export type ProfileStore = (person: Profile) => Promise<string>;

/** Server-only store. The connection must use a dedicated login with only
 * mde_profile_runtime membership, never postgres or service_role.
 * The database checks the login-to-issuer binding; the server verifies the subject.
 */
export function profileStore(sql: SQL): ProfileStore {
  return (person) =>
    sql.begin(async (tx) => {
      await tx`set local role mde_profile_runtime`;
      const rows = await tx<{ id: string }[]>`
        select mde_private.ensure_profile(
          ${person.issuer}, ${person.subject}, ${person.email}, ${person.name}
        ) as id`;
      const id = rows[0]?.id;
      if (!id) throw new Error("Profile provisioning failed");
      return id;
    });
}

/** For a supported same-origin server handler only. The handler must validate
 * Origin and CSRF before calling this; never expose a generic SQL or actor API.
 * No actor, issuer or role is accepted from the browser or model.
 */
export async function provisionOpenBotProfile(
  authority: Authority,
  cookieHeader: string,
  organization: string,
  store: ProfileStore,
  request: typeof fetch = fetch,
): Promise<{ profileId: string }> {
  const person = await verifyOpenBotPerson(
    authority,
    cookieHeader,
    organization,
    request,
  );
  return { profileId: await store(person) };
}
