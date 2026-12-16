import { describe, expect, test } from "bun:test";
import type { SQL } from "bun";
import {
  actorResolverDatabaseConfig,
  businessDatabaseOptions,
  RentalError,
} from "../../../examples/mde/rentals/db";
import {
  actorTokenKey,
  mintActorToken,
} from "../../../examples/mde/rentals/token";
import { resolvePrivateRunProfile } from "./actor";
import { authorizeInitialPrivateRun } from "./private-run-authority";
import {
  createFixtureWorkflowStore,
  fixtureRunConfig,
  fixtureSignedRun,
} from "./private-run-fixture";

const ref = "gczueoawsjyockieqqqg";
const ca = "-----BEGIN CERTIFICATE-----\nsynthetic\n-----END CERTIFICATE-----";
const env = (url: string) => ({
  MDE_ACTOR_RESOLVER_DATABASE_URL: url,
  MDE_BUSINESS_CA_PEM: ca,
});
const pooler = `postgresql://mde_actor_resolver_login.${ref}:pw@aws-2-us-east-1.pooler.supabase.com:5432/postgres`;

describe("actor resolver connection", () => {
  test("pins the database and verified TLS whatever the environment says", () => {
    const options = businessDatabaseOptions(
      actorResolverDatabaseConfig(env(pooler)),
    );
    expect(options.database).toBe("postgres");
    expect(options.url).toContain("sslmode=verify-full");
    expect(options.tls.rejectUnauthorized).toBe(true);
  });

  test("refuses the business login, a foreign host, a weakened DSN or a missing CA", () => {
    for (const bad of [
      pooler.replace("mde_actor_resolver_login", "mde_business_login"),
      pooler.replace("aws-2-us-east-1.pooler.supabase.com", "evil.example"),
      `${pooler}?sslmode=require`,
      pooler.replace(`.${ref}`, ""),
      pooler.replace("/postgres", "/other"),
    ])
      expect(() => actorResolverDatabaseConfig(env(bad))).toThrow(RentalError);
    expect(() =>
      actorResolverDatabaseConfig({
        MDE_ACTOR_RESOLVER_DATABASE_URL: pooler,
      }),
    ).toThrow(RentalError);
  });
});

describe("actor token contract", () => {
  const key = "k".repeat(40);
  const profile = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const claims = (token: string) =>
    JSON.parse(Buffer.from(token.split(".")[0] ?? "", "hex").toString());

  test("lives at most 55 seconds and never past the run", () => {
    const now = new Date(1_800_000_000_000);
    expect(
      claims(
        mintActorToken({
          profileId: profile,
          key,
          now,
          expiresAtMs: now.getTime() + 600_000,
        }),
      ),
    ).toMatchObject({ iat: 1_800_000_000, exp: 1_800_000_055, sub: profile });
    expect(
      claims(
        mintActorToken({
          profileId: profile,
          key,
          now,
          expiresAtMs: 1_800_000_010_500,
        }),
      ).exp,
    ).toBe(1_800_000_010);
  });

  test("refuses a spent run, a bad key and a non-UUID profile without quoting them", () => {
    const now = new Date(1_800_000_000_000);
    for (const input of [
      { profileId: profile, key, now, expiresAtMs: now.getTime() },
      {
        profileId: profile,
        key: "short",
        now,
        expiresAtMs: now.getTime() + 9_000,
      },
      { profileId: "ana", key, now, expiresAtMs: now.getTime() + 9_000 },
      // A non-integer or infinite expiry must never become a 55 s token.
      { profileId: profile, key, now, expiresAtMs: Number.POSITIVE_INFINITY },
      { profileId: profile, key, now, expiresAtMs: Number.NaN },
      { profileId: profile, key, now, expiresAtMs: now.getTime() + 9_000.5 },
    ])
      expect(() => mintActorToken(input)).toThrow(
        "Invalid MDE actor token input",
      );
  });

  test("reads only a well-formed key from the trusted environment", () => {
    expect(actorTokenKey({ MDE_ACTOR_TOKEN_KEY: key })).toBe(key);
    expect(actorTokenKey({ MDE_ACTOR_TOKEN_KEY: "short" })).toBeNull();
    expect(actorTokenKey({})).toBeNull();
  });
});

describe("private run profile lookup", () => {
  test("concurrent lookups for one run share one resolver transaction", async () => {
    const now = 1_800_000_000_000;
    const store = await createFixtureWorkflowStore();
    const run = await authorizeInitialPrivateRun(
      store,
      fixtureSignedRun("lookup-shared", "ana", "t-shared", now + 60_000),
      fixtureRunConfig,
      () => now,
    );
    expect(run).not.toBeNull();
    let reserves = 0;
    let begins = 0;
    let releases = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const query = async (text: string) => {
      if (text.includes("pg_roles")) return [{ allowed: true }];
      if (text.includes("resolve_profile_actor")) {
        return [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }];
      }
      return [];
    };
    const tx = Object.assign(
      async (strings: TemplateStringsArray, ..._values: unknown[]) =>
        query(strings.join("?")),
      {
        unsafe: async (text: string) => query(text),
      },
    );
    const sql = {
      reserve: async () => {
        reserves += 1;
        return {
          begin: async (work: (t: typeof tx) => unknown) => {
            begins += 1;
            await gate;
            return work(tx);
          },
          close: async () => {},
          release: () => {
            releases += 1;
          },
        };
      },
    } as unknown as SQL;
    const first = resolvePrivateRunProfile(sql, run!, () => now);
    const second = resolvePrivateRunProfile(sql, run!, () => now);
    await Bun.sleep(0);
    // Both callers share the one in-flight lookup; neither starts a second transaction.
    expect(reserves).toBe(1);
    expect(begins).toBe(1);
    release();
    await expect(Promise.all([first, second])).resolves.toEqual([
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    ]);
    expect(reserves).toBe(1);
    expect(begins).toBe(1);
    expect(releases).toBe(1);
  });

  test("a lookup that outlives the run closes its reserved connection and fails closed", async () => {
    const now = 1_800_000_000_000;
    const store = await createFixtureWorkflowStore();
    const run = await authorizeInitialPrivateRun(
      store,
      fixtureSignedRun("lookup-stall", "ana", "t-stall", now + 200),
      fixtureRunConfig,
      () => now,
    );
    expect(run).not.toBeNull();
    let closed = 0;
    let released = 0;
    const never = new Promise<never>(() => {});
    const sql = {
      reserve: async () => ({
        begin: () => never,
        close: async () => {
          closed += 1;
        },
        release: () => {
          released += 1;
        },
      }),
    } as unknown as SQL;
    await expect(
      resolvePrivateRunProfile(sql, run!, () => now),
    ).rejects.toMatchObject({ code: "UNAVAILABLE" });
    // The dropped connection is not returned to the pool while the transaction may still run.
    expect(closed).toBe(1);
    expect(released).toBe(0);
  });
});
