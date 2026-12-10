import { describe, expect, test } from "bun:test";
import {
  actorResolverDatabaseConfig,
  BUSINESS_DATABASE_CA_VARIABLE,
  BUSINESS_DATABASE_POOL_SIZE,
  BUSINESS_DATABASE_URL_VARIABLE,
  businessDatabaseConfig,
  businessDatabaseOptions,
  RentalError,
  type RentalErrorCode,
  toRentalError,
} from "../examples/mde/rentals/db";

const CA = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----";
const HOST = "aws-2-us-east-1.pooler.supabase.com";
const ROLE = "mde_business_login.gczueoawsjyockieqqqg";
const DSN_VALUE = "fixture-dsn-value";

function url(
  overrides: {
    protocol?: string;
    role?: string;
    password?: string;
    host?: string;
    port?: string;
    path?: string;
    query?: string;
  } = {},
) {
  const protocol = overrides.protocol ?? "postgresql:";
  const role = overrides.role ?? ROLE;
  const password = overrides.password ?? DSN_VALUE;
  const host = overrides.host ?? HOST;
  const port = overrides.port ?? "5432";
  const path = overrides.path ?? "/postgres";
  const query = overrides.query ?? "";
  return `${protocol}//${role}:${password}@${host}:${port}${path}${query}`;
}

function env(
  value: string,
  ca: string | undefined = CA,
): Record<string, string | undefined> {
  return {
    [BUSINESS_DATABASE_URL_VARIABLE]: value,
    [BUSINESS_DATABASE_CA_VARIABLE]: ca,
  };
}

describe("business database configuration", () => {
  test("accepts only the restricted login on the business project with a CA", () => {
    const config = businessDatabaseConfig(env(url()));
    expect(config.url.hostname).toBe(HOST);
    expect(config.ca).toContain("BEGIN CERTIFICATE");
    expect(BUSINESS_DATABASE_POOL_SIZE).toBe(4);
    // The bound is applied to the pool, not only exported as a constant.
    expect(businessDatabaseOptions(config).max).toBe(
      BUSINESS_DATABASE_POOL_SIZE,
    );
    expect(businessDatabaseOptions(config).url).toContain(
      "sslmode=verify-full",
    );
  });

  test("resolver configuration accepts only the canonical issuer, host, project and dedicated login", () => {
    const candidate = {
      MDE_IDENTITY_ISSUER: "mde-native-development",
      MDE_BUSINESS_CA_PEM: CA,
      MDE_ACTOR_RESOLVER_DATABASE_URL: url({
        role: "mde_actor_resolver_login.gczueoawsjyockieqqqg",
      }),
    };
    expect(actorResolverDatabaseConfig(candidate).url.hostname).toBe(HOST);
    for (const patch of [
      { MDE_IDENTITY_ISSUER: "another-issuer" },
      { MDE_ACTOR_RESOLVER_DATABASE_URL: url() },
      {
        MDE_ACTOR_RESOLVER_DATABASE_URL: url({
          role: "mde_profile_login.gczueoawsjyockieqqqg",
        }),
      },
      { MDE_ACTOR_RESOLVER_DATABASE_URL: url({ role: "%ZZ" }) },
      {
        MDE_ACTOR_RESOLVER_DATABASE_URL: url({
          host: "untrusted.example.invalid",
        }),
      },
    ])
      expect(() =>
        actorResolverDatabaseConfig({ ...candidate, ...patch }),
      ).toThrow(RentalError);
  });

  test("direct and session pooler hosts require their respective restricted login format", () => {
    const direct = "db.gczueoawsjyockieqqqg.supabase.co";
    const resolver = "mde_actor_resolver_login";
    expect(
      businessDatabaseConfig(
        env(url({ host: direct, role: "mde_business_login" })),
      ).url.hostname,
    ).toBe(direct);
    expect(() => businessDatabaseConfig(env(url({ host: direct })))).toThrow(
      RentalError,
    );
    expect(() =>
      businessDatabaseConfig(env(url({ role: "mde_business_login" }))),
    ).toThrow(RentalError);
    const resolverEnv = (host: string, role: string) => ({
      MDE_IDENTITY_ISSUER: "mde-native-development",
      MDE_BUSINESS_CA_PEM: CA,
      MDE_ACTOR_RESOLVER_DATABASE_URL: url({ host, role }),
    });
    expect(
      actorResolverDatabaseConfig(resolverEnv(direct, resolver)).url.hostname,
    ).toBe(direct);
    expect(() =>
      actorResolverDatabaseConfig(
        resolverEnv(direct, `${resolver}.gczueoawsjyockieqqqg`),
      ),
    ).toThrow(RentalError);
    expect(() =>
      actorResolverDatabaseConfig(resolverEnv(HOST, resolver)),
    ).toThrow(RentalError);
  });

  test("never echoes the DSN or the password when it refuses", () => {
    const cases = [
      env(`not a url ${DSN_VALUE}`),
      env(url({ role: "postgres" })),
      env(url({ role: "mde_profile_login.abcdefghijklmnopqrst" })),
      env(url({ password: "" })),
      env(url({ port: "6543" })),
      env(url({ path: "/mde" })),
      env(url({ query: "?sslmode=require" })),
      env(url({ host: "db.example.invalid" })),
      env(url({ host: "localhost" })),
      // Another Supabase project is still a Supabase host; the project ref is what stops it.
      env(url({ host: "aws-0-us-east-1.pooler.supabase.com" })),
      env(url({ role: "mde_business_login.abcdefghijklmnopqrst" })),
      env(url({ host: "db.otherproject.supabase.co" })),
      env(url({ protocol: "http:" })),
      {
        [BUSINESS_DATABASE_URL_VARIABLE]: url(),
        [BUSINESS_DATABASE_CA_VARIABLE]: undefined,
      },
      env(url(), "not a certificate"),
    ];
    for (const candidate of cases) {
      let error: unknown;
      try {
        businessDatabaseConfig(candidate);
      } catch (caught) {
        error = caught;
      }
      expect(error).toBeInstanceOf(RentalError);
      expect((error as RentalError).code).toBe("CONFIGURATION");
      expect((error as Error).message).not.toContain(DSN_VALUE);
      expect((error as Error).message).not.toContain(HOST);
      expect((error as Error).message).not.toContain("postgresql");
    }
  });
});

function sqlError(code: string, message: string) {
  return Object.assign(new Error(message), { code });
}

describe("rental error sanitization", () => {
  test("database codes become the fixed envelope", () => {
    const expected: [string, RentalErrorCode][] = [
      ["28000", "UNAUTHENTICATED"],
      ["22023", "INVALID_INPUT"],
      ["P0002", "NOT_FOUND"],
      ["P0001", "CONFLICT"],
      ["23505", "CONFLICT"],
      ["MDE05", "NOT_BOOKABLE"],
      ["MDE06", "UNAVAILABLE"],
      ["42501", "FORBIDDEN"],
      ["57014", "UNAVAILABLE"],
      ["25P04", "UNAVAILABLE"],
      ["55P03", "UNAVAILABLE"],
    ];
    for (const [state, code] of expected) {
      const error = toRentalError(sqlError(state, `raw ${state} detail`));
      expect(error).toBeInstanceOf(RentalError);
      expect(error.code).toBe(code);
      expect(error.message).not.toContain(state);
    }
  });

  test("a lost connection during a write is an unknown outcome, not a failure", () => {
    const read = toRentalError(sqlError("08006", "connection lost"));
    expect(read.code).toBe("UNAVAILABLE");
    expect(read.connectionLost).toBe(true);
    const write = toRentalError(sqlError("08006", "connection lost"), {
      write: true,
    });
    expect(write.code).toBe("OUTCOME_UNKNOWN");
    expect(write.connectionLost).toBe(true);
    expect(
      toRentalError(sqlError("ECONNRESET", "reset"), { write: true }).code,
    ).toBe("OUTCOME_UNKNOWN");
    for (const state of ["40003", "08007", "ERR_POSTGRES_CONNECTION_CLOSED"]) {
      const lost = toRentalError(sqlError(state, "lost"), { write: true });
      expect(lost.code).toBe("OUTCOME_UNKNOWN");
      expect(lost.connectionLost).toBe(true);
    }
  });

  test("an unrelated errno cannot hide a real driver connection error", () => {
    const driverError = Object.assign(new Error("synthetic driver failure"), {
      errno: "not-a-sql-state",
      code: "ERR_POSTGRES_CONNECTION_CLOSED",
    });
    expect(toRentalError(driverError, { write: true })).toMatchObject({
      code: "OUTCOME_UNKNOWN",
      connectionLost: true,
    });
  });

  test("a reserved-connection timeout is unavailable", () => {
    for (const name of ["TimeoutError", "AbortError"]) {
      const timeout = new Error("The operation timed out.");
      timeout.name = name;
      const mapped = toRentalError(timeout);
      expect(mapped.code).toBe("UNAVAILABLE");
      // A timeout does not prove the connection is gone, so the pool is kept.
      expect(mapped.connectionLost).toBe(false);
    }
  });

  test("no driver message, SQL or DSN reaches a caller", () => {
    const raw =
      `postgresql://${ROLE}:${DSN_VALUE}@${HOST}:5432/postgres failed: ` +
      "select mde_private.request_viewing($1,$2,$3,$4,$5)";
    const error = toRentalError(sqlError("42601", raw), { write: true });
    // An unrecognised write failure cannot be reported as a clean no.
    expect(error.code).toBe("OUTCOME_UNKNOWN");
    expect(error.message).not.toContain(DSN_VALUE);
    expect(error.message).not.toContain(HOST);
    expect(error.message).not.toContain("select");
    expect(error.message).not.toContain("postgresql");
    // The original object is not attached as a cause either.
    expect(error.cause).toBeUndefined();
  });

  test("an existing rental error is passed through unchanged", () => {
    const original = new RentalError("CONFLICT");
    expect(toRentalError(original)).toBe(original);
  });
});
