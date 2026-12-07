/**
 * The one place a verified OpenBot run becomes an MDE actor.
 *
 * The assertion is verified by `verifyRunAssertion` before this runs. The actor id is the native
 * person id from that signed payload, never a tool argument, model output or caller header. It is
 * mapped to the canonical business profile through the read-only resolver, then a short-lived MDE
 * actor token is minted for the existing database transaction.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { SQL } from "bun";
import {
  type ActorAuthority,
  mintActorToken,
} from "../../../examples/mde/rentals/token";
import type { RunAssertion } from "./verify-run";

export const verifiedRun = new AsyncLocalStorage<RunAssertion>();

let profileDatabaseConnection: SQL | null = null;

function profileDatabase(): SQL {
  if (profileDatabaseConnection) return profileDatabaseConnection;
  const raw = (process.env.MDE_PROFILE_DATABASE_URL ?? "").trim();
  const ca = (process.env.MDE_BUSINESS_CA_PEM ?? "").trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Invalid profile database configuration");
  }
  if (
    !url.password ||
    !/^mde_(?:profile|actor_resolver)_login\.[a-z0-9]{20}$/.test(
      decodeURIComponent(url.username),
    ) ||
    url.port !== "5432" ||
    url.pathname !== "/postgres" ||
    url.search !== "" ||
    !ca.includes("-----BEGIN CERTIFICATE-----")
  ) {
    throw new Error("Invalid profile database configuration");
  }
  url.searchParams.set("sslmode", "verify-full");
  profileDatabaseConnection = new SQL({
    url: url.toString(),
    tls: { ca, rejectUnauthorized: true },
    max: 2,
    connectionTimeout: 5,
    idleTimeout: 30,
  });
  return profileDatabaseConnection;
}

async function resolveProfile(actorId: string): Promise<string | null> {
  const sql = profileDatabase();
  return await sql.begin(async (tx) => {
    await tx`set local statement_timeout = '5s'`;
    await tx`set local role mde_profile_runtime`;
    const rows = await tx<{ id: string | null }[]>`
      select mde_private.resolve_profile_actor(${actorId}::text) as id
    `;
    return rows[0]?.id ?? null;
  });
}

/**
 * Server-owned actor authority. It reads only the current verified run; there is no argument a
 * model or browser can pass to influence it. Any failure yields no token, and the tool fails closed.
 */
export const verifiedActorAuthority: ActorAuthority = Object.freeze({
  async tokenForRun() {
    const run = verifiedRun.getStore();
    const key = (process.env.MDE_ACTOR_TOKEN_KEY ?? "").trim();
    if (!run || !key || run.exp <= Date.now()) return null;
    try {
      const profileId = await resolveProfile(run.actorId);
      if (!profileId) return null;
      return mintActorToken({ profileId, key });
    } catch {
      return null;
    }
  },
});
