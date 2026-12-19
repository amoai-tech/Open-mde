// Disposable PostgreSQL only: run through supabase/probes/run_actor_resolver_local.sh.
import { afterAll, describe, expect, test } from "bun:test";
import { SQL } from "bun";
import { businessDatabaseOptions } from "../../../examples/mde/rentals/db";
import { mintActorToken } from "../../../examples/mde/rentals/token";
import { resolvePrivateRunProfile, tokenForPrivateRun } from "./actor";
import { authorizeInitialPrivateRun } from "./private-run-authority";
import {
  createFixtureWorkflowStore,
  fixtureRunConfig,
  fixtureSignedRun,
} from "./private-run-fixture";

const resolverUrl = process.env.MDE_ACTOR_RESOLVER_QA_URL;
const adminUrl = process.env.MDE_ACTOR_RESOLVER_QA_ADMIN_URL;
const tokenKey = process.env.MDE_ACTOR_RESOLVER_QA_TOKEN_KEY ?? "";
const drift = process.env.MDE_ACTOR_RESOLVER_QA_DRIFT === "1";
const ANA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CARLOS = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function loopback(raw: string | undefined, user: string): URL {
  const url = new URL(raw ?? "");
  if (
    url.protocol !== "postgresql:" ||
    url.hostname !== "127.0.0.1" ||
    !url.port ||
    url.pathname !== "/postgres" ||
    decodeURIComponent(url.username) !== user
  )
    throw new Error("Only the disposable actor resolver fixture is allowed");
  return url;
}

let counter = 0;
async function authorized(actor: string) {
  const run = await authorizeInitialPrivateRun(
    await createFixtureWorkflowStore(),
    fixtureSignedRun(
      `run-${actor}-${++counter}`,
      actor,
      `thread-${counter}`,
      Date.now() + 30_000,
    ),
    fixtureRunConfig,
  );
  if (!run) throw new Error("fixture run was not authorized");
  return run;
}

async function stateOf(work: Promise<unknown>) {
  try {
    await work;
    return "ok";
  } catch (error) {
    const state = (error as { errno?: string }).errno;
    return typeof state === "string" ? state : "error";
  }
}

if (resolverUrl)
  describe("restricted actor resolver, real PostgreSQL", () => {
    const url = loopback(resolverUrl, "mde_actor_resolver_login");
    const admin = new SQL({
      url: loopback(adminUrl, "postgres").toString(),
      database: "postgres",
      max: 1,
    });
    // The same options production uses (pinned database, bounds), minus TLS: the container is loopback-only.
    const sql = new SQL({
      ...businessDatabaseOptions({ url, ca: "unused" }),
      url: url.toString(),
      tls: false,
      max: 2,
    });

    afterAll(async () => {
      await admin.close({ timeout: 1 });
      await sql.close({ timeout: 1 });
    });

    test.skipIf(!drift)(
      "the catalog audit refuses a resolver that gained unexpected privileges",
      async () => {
        await expect(
          resolvePrivateRunProfile(sql, await authorized("qa-ana")),
        ).rejects.toMatchObject({ code: "CONFIGURATION" });
      },
    );

    describe.skipIf(drift)("with the reviewed grants", () => {
      test("two customers resolve to their own distinct profiles; unknown and foreign-issuer subjects do not", async () => {
        expect(
          await resolvePrivateRunProfile(sql, await authorized("qa-ana")),
        ).toBe(ANA);
        expect(
          await resolvePrivateRunProfile(sql, await authorized("qa-carlos")),
        ).toBe(CARLOS);
        expect(
          await resolvePrivateRunProfile(sql, await authorized("qa-nobody")),
        ).toBeNull();
        // Only a foreign issuer has this subject: the native issuer must not see it.
        expect(
          await resolvePrivateRunProfile(
            sql,
            await authorized("qa-foreign-only"),
          ),
        ).toBeNull();
      });

      test("the minted token verifies in the database as exactly that customer", async () => {
        const ana = (await tokenForPrivateRun(
          sql,
          await authorized("qa-ana"),
          tokenKey,
        )) as string;
        const carlos = (await tokenForPrivateRun(
          sql,
          await authorized("qa-carlos"),
          tokenKey,
        )) as string;
        const verify = async (token: string) =>
          (
            await admin`select mde_private.verify_actor_token(${token}) as sub`
          )[0]?.sub;
        expect(await verify(ana)).toBe(ANA);
        expect(await verify(carlos)).toBe(CARLOS);
        const payload = JSON.parse(
          Buffer.from(ana.split(".")[0] ?? "", "hex").toString(),
        );
        expect(payload.exp - payload.iat).toBeLessThanOrEqual(55);
        // Forged, truncated, extended, wrong-key, expired and over-long tokens verify as nobody.
        const [body, signature] = ana.split(".") as [string, string];
        const flipped = `${signature.slice(0, -1)}${signature.endsWith("0") ? "1" : "0"}`;
        const longLived = JSON.stringify({ ...payload, exp: payload.iat + 61 });
        const encoded = Buffer.from(longLived).toString("hex");
        const { createHmac } = await import("node:crypto");
        for (const bad of [
          `${body}.${flipped}`,
          `${body}.${signature.slice(0, -2)}`,
          `${ana}00`,
          mintActorToken({
            profileId: ANA,
            key: "x".repeat(40),
            expiresAtMs: Date.now() + 30_000,
          }),
          mintActorToken({
            profileId: ANA,
            key: tokenKey,
            now: new Date(Date.now() - 120_000),
            expiresAtMs: Date.now() + 30_000,
          }),
          `${encoded}.${createHmac("sha256", tokenKey).update(encoded).digest("hex")}`,
        ])
          expect(await verify(bad)).toBeNull();
      });

      test("an expired run mints nothing", async () => {
        const run = await authorized("qa-ana");
        const spent = { ...run, exp: Date.now() - 1 } as typeof run;
        expect(await tokenForPrivateRun(sql, spent, tokenKey)).toBeNull();
      });

      test("the resolver login can do nothing but the one lookup (SQLSTATE 42501)", async () => {
        expect(await stateOf(sql`select 1 from public.profiles limit 1`)).toBe(
          "42501",
        );
        expect(
          await stateOf(sql`select mde_private.verify_actor_token('00.00')`),
        ).toBe("42501");
        expect(
          await stateOf(
            sql`select mde_private.resolve_profile_actor('qa-ana')`,
          ),
        ).toBe("42501");
        expect(
          await stateOf(sql`select secret from mde_private.actor_token_keys`),
        ).toBe("42501");
        expect(
          await stateOf(sql`create table public.qa_forbidden(id int)`),
        ).toBe("42501");
        expect(
          await stateOf(
            sql.begin(async (tx) => {
              await tx`set local role mde_actor_resolver`;
              await tx`select mde_private.verify_actor_token('00.00')`;
            }),
          ),
        ).toBe("42501");
      });

      test("a connection that is not the reviewed resolver login is refused before the lookup", async () => {
        // Correct password, wrong identity: the superuser must never resolve profiles.
        await expect(
          resolvePrivateRunProfile(admin, await authorized("qa-ana")),
        ).rejects.toMatchObject({ code: "CONFIGURATION" });
      });
    });
  });
