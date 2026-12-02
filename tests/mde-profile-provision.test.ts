import { expect, spyOn, test } from "bun:test";
import {
  syncMdeProfile,
  withProfileSyncTimeout,
} from "../app/src/lib/mde/profile-sync";
import { provisionOpenBotProfile } from "../examples/mde/data/provision";
import { profileRuntimeConfig } from "../examples/mde/data/server";

const authority = {
  origin: "https://openbot.example.invalid",
  issuer: "qa-openbot",
  organizationId: "business-a",
};
const session = "__Secure-better-auth.session_token=synthetic";
const nativeResponse = (id: string) =>
  (async () =>
    Response.json({
      person: { id, email: "same@example.invalid", name: null, revoked: false },
    })) as unknown as typeof fetch;

test("provision only the actor verified by native OpenBot", async () => {
  const store = async (person: { issuer: string; subject: string }) => {
    expect(person).toMatchObject({
      issuer: "qa-openbot",
      subject: "native-person-a",
    });
    return "profile-a";
  };
  expect(
    await provisionOpenBotProfile(
      authority,
      session,

      store,
      nativeResponse("native-person-a"),
    ),
  ).toEqual({ profileId: "profile-a" });
});

test("never provision an anonymous or unauthorized person", async () => {
  let writes = 0;
  const store = async () => {
    writes++;
    return "unexpected";
  };
  const denied = (async () =>
    Response.json({}, { status: 403 })) as unknown as typeof fetch;
  await expect(
    provisionOpenBotProfile(authority, session, store, denied),
  ).rejects.toThrow("not verified");
  await expect(
    provisionOpenBotProfile(authority, "", store, denied),
  ).rejects.toThrow("session required");
  expect(writes).toBe(0);
});

test("database failure never returns a fake success", async () => {
  await expect(
    provisionOpenBotProfile(
      authority,
      session,

      async () => {
        throw new Error("database offline");
      },
      nativeResponse("native-person-a"),
    ),
  ).rejects.toThrow("database offline");
});

test("private profile service accepts only its dedicated hosted connection", () => {
  const env = {
    MDE_OPENBOT_ORIGIN: "https://openbot.example.invalid",
    MDE_IDENTITY_ISSUER: "mde-native-development",
    MDE_OPENBOT_ORGANIZATION_ID: "default",
    MDE_PROFILE_DATABASE_URL:
      "postgresql://mde_profile_login.gczueoawsjyockieqqqg:synthetic@aws-2-us-east-1.pooler.supabase.com:5432/postgres",
    MDE_PROFILE_CA_PEM:
      "-----BEGIN CERTIFICATE-----\nsynthetic\n-----END CERTIFICATE-----",
  };
  expect(profileRuntimeConfig(env).port).toBe(3002);
  for (const MDE_PROFILE_DATABASE_URL of [
    env.MDE_PROFILE_DATABASE_URL.replace("mde_profile_login.", "postgres."),
    env.MDE_PROFILE_DATABASE_URL.replace(
      "gczueoawsjyockieqqqg",
      "zkwcbyxiwklihegjhuql",
    ),
    env.MDE_PROFILE_DATABASE_URL.replace(":5432", ":6543"),
    `${env.MDE_PROFILE_DATABASE_URL}?sslmode=disable`,
  ]) {
    expect(() =>
      profileRuntimeConfig({ ...env, MDE_PROFILE_DATABASE_URL }),
    ).toThrow("Dedicated MDE profile session pooler required");
  }
  expect(() =>
    profileRuntimeConfig({
      ...env,
      MDE_OPENBOT_ORIGIN: "http://openbot.example.invalid",
    }),
  ).toThrow();
  expect(() =>
    profileRuntimeConfig({ ...env, MDE_OPENBOT_ORGANIZATION_ID: "../default" }),
  ).toThrow();
});

test("browser profile sync sends no actor data and rejects fake success", async () => {
  const signal = new AbortController().signal;
  const request = spyOn(globalThis, "fetch").mockImplementation(
    async (url, init) => {
      expect(url).toBe("/mde/business/profile");
      expect(init?.method).toBe("POST");
      expect(init?.credentials).toBe("same-origin");
      expect(init?.cache).toBe("no-store");
      expect(init?.redirect).toBe("error");
      expect(init?.body).toBeUndefined();
      expect(init?.signal).toBe(signal);
      expect(init?.headers).toEqual({ "X-MDE-Profile-Request": "1" });
      return Response.json({
        profileId: "10000000-0000-4000-8000-000000000001",
      });
    },
  );
  try {
    await syncMdeProfile(signal);
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    request.mockRestore();
  }
  for (const result of [
    Response.json({ error: "profile_unavailable" }, { status: 503 }),
    Response.json({ profileId: "invalid" }),
    new Response("<html>native fallback</html>"),
  ]) {
    await expect(syncMdeProfile(signal, async () => result)).rejects.toThrow(
      "Business profile unavailable",
    );
  }
});

test("profile sync works without AbortSignal.any or timeout", async () => {
  const originalAny = Object.getOwnPropertyDescriptor(AbortSignal, "any");
  const originalTimeout = Object.getOwnPropertyDescriptor(
    AbortSignal,
    "timeout",
  );
  try {
    Object.defineProperty(AbortSignal, "any", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(AbortSignal, "timeout", {
      configurable: true,
      value: undefined,
    });
    const lifetime = new AbortController();
    let calls = 0;
    await withProfileSyncTimeout(lifetime.signal, async (signal) => {
      expect(signal.aborted).toBe(false);
      calls++;
    });
    await expect(
      withProfileSyncTimeout(lifetime.signal, () => {
        throw new Error("synchronous failure");
      }),
    ).rejects.toThrow("synchronous failure");
    await withProfileSyncTimeout(
      lifetime.signal,
      async (signal) => {
        await new Promise<void>((resolve) =>
          signal.addEventListener("abort", () => resolve(), { once: true }),
        );
        expect(signal.aborted).toBe(true);
      },
      5,
    );
    await withProfileSyncTimeout(lifetime.signal, async (signal) => {
      lifetime.abort();
      expect(signal.aborted).toBe(true);
    });
    await withProfileSyncTimeout(lifetime.signal, async () => {
      calls++;
    });
    expect(calls).toBe(1);
  } finally {
    if (originalAny) Object.defineProperty(AbortSignal, "any", originalAny);
    if (originalTimeout)
      Object.defineProperty(AbortSignal, "timeout", originalTimeout);
  }
});
