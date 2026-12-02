import { expect, spyOn, test } from "bun:test";
import {
  syncMdeProfile,
  withProfileSyncTimeout,
} from "../app/src/lib/mde/profile-sync";
import {
  createProfileHandler,
  PROFILE_PATH,
} from "../examples/mde/data/profile-http";
import { createProfileLimits } from "../examples/mde/data/profile-limits";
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

function profileRequest(token = "a") {
  return new Request(authority.origin + PROFILE_PATH, {
    method: "POST",
    headers: {
      Origin: authority.origin,
      "Sec-Fetch-Site": "same-origin",
      "X-MDE-Profile-Request": "1",
      Cookie: `__Secure-better-auth.session_token=${token}`,
    },
  });
}

test("profile requests limit the verified subject, not the session token, and recover", async () => {
  let now = 0;
  let writes = 0;
  const native = (async (_url: URL, init: RequestInit) => {
    const token = new Headers(init.headers).get("Cookie")?.split("=")[1];
    return nativeResponse(token === "b" ? "person-b" : "person-a")(_url, init);
  }) as unknown as typeof fetch;
  const handler = createProfileHandler(
    authority,
    async () => {
      writes++;
      return "profile";
    },
    native,
    () => {},
    createProfileLimits(() => now),
  );
  for (let i = 0; i < 6; i++) {
    expect((await handler(profileRequest(`session-${i}`))).status).toBe(200);
  }
  const denied = await handler(profileRequest("different-cookie"));
  expect(denied.status).toBe(429);
  expect(denied.headers.get("Retry-After")).toBe("60");
  expect(denied.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await denied.json()).toEqual({ error: "rate_limited" });
  expect(writes).toBe(6);
  expect((await handler(profileRequest("b"))).status).toBe(200);
  now = 60_000;
  expect((await handler(profileRequest())).status).toBe(200);
  expect(writes).toBe(8);
});

test("profile route limits rejected sessions before native verification", async () => {
  let now = 0;
  let nativeCalls = 0;
  const handler = createProfileHandler(
    authority,
    async () => {
      throw new Error("must not write");
    },
    (async () => {
      nativeCalls++;
      return new Response(null, { status: 401 });
    }) as unknown as typeof fetch,
    () => {},
    createProfileLimits(() => now),
  );
  for (let i = 0; i < 120; i++) {
    expect((await handler(profileRequest())).status).toBe(401);
  }
  const denied = await handler(profileRequest());
  expect(denied.status).toBe(429);
  expect(denied.headers.get("Retry-After")).toBe("60");
  expect(nativeCalls).toBe(120);
  now = 60_000;
  expect((await handler(profileRequest())).status).toBe(401);
  expect(nativeCalls).toBe(121);
});

test("bounded concurrent native requests recover after errors", async () => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const handler = createProfileHandler(
    authority,
    async () => {
      throw new Error("must not write");
    },
    (async () => {
      calls++;
      await held;
      return new Response(null, { status: 401 });
    }) as unknown as typeof fetch,
  );
  const requests = Array.from({ length: 8 }, () => handler(profileRequest()));
  try {
    const denied = await handler(profileRequest());
    expect(denied.status).toBe(429);
    expect(denied.headers.get("Retry-After")).toBe("1");
    expect(calls).toBe(8);
  } finally {
    release();
    await Promise.all(requests);
  }
  expect((await handler(profileRequest())).status).toBe(401);
  expect(calls).toBe(9);
});

function concurrentSessionFixtures(verified: string[]): typeof fetch {
  // Synthetic session fixtures, not production credential verification.
  const sessions = new Map<string, typeof fetch>([
    ["tab-a", nativeResponse("person-a")],
    ["tab-a-reloaded", nativeResponse("person-a")],
    ["b", nativeResponse("person-b")],
    [
      "revoked",
      (async () => Response.json({}, { status: 403 })) as typeof fetch,
    ],
  ]);
  return (async (url: URL, init: RequestInit) => {
    const token = new Headers(init.headers).get("Cookie")?.split("=")[1] ?? "";
    verified.push(token);
    const session = sessions.get(token);
    return session ? session(url, init) : Response.json({}, { status: 401 });
  }) as unknown as typeof fetch;
}

test("two tabs share the verified actor's in-flight result without a false sync failure", async () => {
  const aId = "10000000-0000-4000-8000-000000000001";
  const bId = "10000000-0000-4000-8000-000000000002";
  let release!: () => void;
  let started!: () => void;
  const entered = new Promise<void>((resolve) => {
    started = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const verified: string[] = [];
  const writes: string[] = [];
  const native = concurrentSessionFixtures(verified);
  const handler = createProfileHandler(
    authority,
    async (person) => {
      writes.push(person.subject);
      if (person.subject === "person-b") return bId;
      started();
      await held;
      return aId;
    },
    native,
  );
  const browser = (token: string) =>
    syncMdeProfile(new AbortController().signal, () =>
      handler(profileRequest(token)),
    );
  const first = browser("tab-a");
  await entered;
  const second = browser("tab-a-reloaded").then(
    () => true,
    () => false,
  );
  try {
    const other = await handler(profileRequest("b"));
    expect(await other.json()).toEqual({ profileId: bId });
    expect((await handler(profileRequest("revoked"))).status).toBe(403);
    expect((await handler(profileRequest("unknown"))).status).toBe(401);
    expect((await handler(profileRequest(""))).status).toBe(401);
    expect(writes).toEqual(["person-a", "person-b"]);
  } finally {
    release();
    await first;
  }
  expect(await second).toBe(true);
  expect(verified).toEqual([
    "tab-a",
    "tab-a-reloaded",
    "b",
    "revoked",
    "unknown",
  ]);
  expect(writes).toEqual(["person-a", "person-b"]);
});

test("concurrent same-actor failure is shared and a later retry can succeed", async () => {
  let release!: () => void;
  let started!: () => void;
  const entered = new Promise<void>((resolve) => {
    started = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let writes = 0;
  const handler = createProfileHandler(
    authority,
    async () => {
      writes++;
      if (writes === 1) {
        started();
        await held;
        throw new Error("database failed");
      }
      return "profile";
    },
    nativeResponse("person-a"),
    () => {},
  );
  const first = handler(profileRequest());
  await entered;
  const second = handler(profileRequest("new-session"));
  try {
    // Yield through an independent request so the second verification completes.
    expect((await handler(profileRequest(""))).status).toBe(401);
    expect(writes).toBe(1);
  } finally {
    release();
  }
  for (const response of await Promise.all([first, second])) {
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "profile_unavailable" });
  }
  expect((await handler(profileRequest())).status).toBe(200);
  expect(writes).toBe(2);
});
