import { describe, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { createOpenAI } from "@ai-sdk/openai";
import { Agent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { RequestContext } from "@mastra/core/request-context";
import { createTool } from "@mastra/core/tools";
import { createHonoServer } from "@mastra/deployer/server";
import type { SQL } from "bun";
import { z } from "zod";
import {
  actorAuthorityFor,
  bindNativeAuthority,
  bindRequestAuthority,
  closeNativeAuthority,
  createNativeAuthority,
  type NativeAuthority,
  requireActorToken,
} from "./native-authority";
import {
  authorizeInitialPrivateRun,
  waitForPrivateRunRefusalAudits,
} from "./private-run-authority";
import {
  createFixtureWorkflowStore,
  fixtureRunConfig,
  fixtureSignedRun,
} from "./private-run-fixture";
import { ACTOR_TOKEN_KEY_VARIABLE } from "../../../shared/authority-kernel";

const ANA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CARLOS = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
// Synthetic test key; generated so no token-looking literal is committed.
const tokenKey = Buffer.alloc(32, 65).toString("hex");
const profiles: Record<string, string> = { ana: ANA, carlos: CARLOS };

function refusalAuditId(runId: string, category: string): string {
  return createHash("sha256")
    .update(JSON.stringify([fixtureRunConfig.botId, runId, category]))
    .digest("hex");
}

test("shared authority files do not import the MDE examples", async () => {
  for (const file of [
    "./native-authority.ts",
    "../../../shared/authority-kernel.ts",
  ]) {
    const source = await Bun.file(new URL(file, import.meta.url)).text();
    expect(source).not.toMatch(/from\s+["'][^"']*examples\//);
  }
});

/** Stand-in for the restricted resolver pool: answers the audit and the one lookup, nothing else. */
function fakeResolver(options: { audit?: boolean; fail?: boolean } = {}) {
  const lookups: unknown[] = [];
  const run = async (text: string, values: unknown[]) => {
    if (text.includes("pg_roles")) return [{ allowed: options.audit ?? true }];
    if (text.includes("resolve_profile_actor")) {
      if (options.fail) throw new Error("sensitive-fixture-detail");
      lookups.push(values[0]);
      return [{ id: profiles[String(values[0])] ?? null }];
    }
    return [];
  };
  const tx = Object.assign(
    async (strings: TemplateStringsArray, ...values: unknown[]) =>
      run(strings.join("?"), values),
    {
      unsafe: async (text: string, values: unknown[] = []) => run(text, values),
    },
  );
  const sql = {
    reserve: async () => ({
      begin: async (work: (t: typeof tx) => unknown) => work(tx),
      release() {},
    }),
  } as unknown as SQL;
  return { sql, lookups };
}

async function authority(
  overrides: Partial<NativeAuthority> = {},
  now = 1_800_000_000_000,
) {
  const store = await createFixtureWorkflowStore();
  const writes: unknown[] = [];
  const counting = {
    supportsGuardedSnapshotWrites: () => store.supportsGuardedSnapshotWrites(),
    persistWorkflowSnapshot: (
      ...args: Parameters<typeof store.persistWorkflowSnapshot>
    ) => {
      writes.push(args[0].runId);
      return store.persistWorkflowSnapshot(...args);
    },
  };
  const resolver = fakeResolver();
  const value: NativeAuthority = {
    run: fixtureRunConfig,
    store: counting,
    resolver: resolver.sql,
    tokenKey,
    clock: () => now,
    ...overrides,
  };
  return { value, writes, lookups: resolver.lookups, now };
}

function payloadOf(token: string) {
  return JSON.parse(
    Buffer.from(token.split(".")[0] ?? "", "hex").toString("utf8"),
  );
}

describe("native request authority", () => {
  test("a verified run yields its own profile's short-lived token, claimed once per request", async () => {
    const { value, writes, lookups, now } = await authority();
    const context = new RequestContext();
    await bindNativeAuthority(
      context,
      fixtureSignedRun("run-1", "ana", "t-1", now + 20_000),
      value,
    );
    const first = await actorAuthorityFor(context)?.tokenForRun();
    const second = await actorAuthorityFor(context)?.tokenForRun();
    expect(first).toBeString();
    expect(second).toBeString();
    expect(writes).toHaveLength(1);
    const claims = payloadOf(first as string);
    expect(claims).toMatchObject({
      sub: ANA,
      aud: "mde-mastra",
      iss: "mde-profile",
    });
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(55);
    // Never beyond the signed run's own expiry.
    expect(claims.exp * 1000).toBeLessThanOrEqual(now + 20_000);
    // The profile is resolved once per request, not once per tool call.
    expect(lookups).toEqual(["ana"]);
  });

  test("a token never outlives the 55 s ceiling even for a 10 minute run", async () => {
    const { value, now } = await authority();
    const context = new RequestContext();
    await bindNativeAuthority(
      context,
      fixtureSignedRun("run-long", "ana", "t-1", now + 600_000),
      value,
    );
    const claims = payloadOf(
      (await actorAuthorityFor(context)?.tokenForRun()) as string,
    );
    expect(claims.exp - claims.iat).toBe(55);
  });

  test("two customers resolve to two distinct profiles; neither gets the other's", async () => {
    const { value, now } = await authority();
    const a = new RequestContext();
    const c = new RequestContext();
    await bindNativeAuthority(
      a,
      fixtureSignedRun("run-a", "ana", "t-a", now + 30_000),
      value,
    );
    await bindNativeAuthority(
      c,
      fixtureSignedRun("run-c", "carlos", "t-c", now + 30_000),
      value,
    );
    expect(
      payloadOf((await actorAuthorityFor(a)?.tokenForRun()) as string).sub,
    ).toBe(ANA);
    expect(
      payloadOf((await actorAuthorityFor(c)?.tokenForRun()) as string).sub,
    ).toBe(CARLOS);
  });

  test("forged, expired, wrong-bot, wrong-thread, replayed-elsewhere and unsigned runs get no authority and write nothing", async () => {
    const { value, writes, lookups, now } = await authority();
    const good = fixtureSignedRun("run-x", "ana", "t-x", now + 30_000);
    const withContext = (mutate: (entries: { value: string }[]) => void) => {
      const copy = structuredClone(good);
      mutate(copy.requestContext["ag-ui"].context);
      return copy;
    };
    const cases: unknown[] = [
      // Carlos signs nothing: his own claim of Ana's identity is just a different payload.
      withContext((entries) => {
        const [payload, signature] = entries[1]?.value.split(".") ?? [];
        const claims = JSON.parse(
          Buffer.from(payload ?? "", "base64url").toString(),
        );
        claims.actorId = "carlos";
        entries[1]!.value = `${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${signature}`;
      }),
      withContext((entries) => {
        entries[1]!.value = `${entries[1]!.value}x`;
      }),
      withContext((entries) => {
        entries[0]!.value = "another-bot";
      }),
      { ...good, memory: { thread: "someone-elses-thread" } },
      { ...good, runId: "different-run" },
      fixtureSignedRun("run-old", "ana", "t-x", now - 1),
      { runId: "run-x", memory: { thread: "t-x" } },
      { requestContext: { "ag-ui": { context: "not-an-array" } } },
      null,
      "not a body",
    ];
    for (const body of cases) {
      const context = new RequestContext();
      await bindNativeAuthority(context, body, value);
      expect(actorAuthorityFor(context)).toBeNull();
    }
    expect(writes).toHaveLength(0);
    expect(lookups).toHaveLength(0);
  });

  test("a copied signed request is denied the second time, even from a fresh request context", async () => {
    const { value, writes, now } = await authority();
    const body = fixtureSignedRun("run-r", "ana", "t-r", now + 30_000);
    const original = new RequestContext();
    await bindNativeAuthority(original, body, value);
    expect(await actorAuthorityFor(original)?.tokenForRun()).toBeString();
    // Carlos (or anyone) replays Ana's copied request: verification passes, the durable claim does not.
    const replay = new RequestContext();
    await bindNativeAuthority(replay, structuredClone(body), value);
    expect(actorAuthorityFor(replay)).toBeNull();
    await waitForPrivateRunRefusalAudits();
    // One claim, one refused claim, one audit row for the refusal; nothing else.
    expect(writes).toHaveLength(3);
  });

  test("a signed request that never calls a private tool is still spent on first use", async () => {
    const { value, writes, now } = await authority();
    const copied = fixtureSignedRun("run-unused", "ana", "t-u", now + 30_000);
    await bindNativeAuthority(new RequestContext(), copied, value);
    expect(writes).toHaveLength(1);
    const replay = new RequestContext();
    await bindNativeAuthority(replay, structuredClone(copied), value);
    expect(actorAuthorityFor(replay)).toBeNull();
  });

  test("refusals log fixed categories only, never an id, subject or token", async () => {
    const lines: string[] = [];
    const warn = spyOn(console, "warn").mockImplementation((line) => {
      lines.push(String(line));
    });
    try {
      const { value, now } = await authority();
      const body = fixtureSignedRun("run-log", "ana", "t-log", now + 30_000);
      await bindNativeAuthority(new RequestContext(), body, value);
      await bindNativeAuthority(
        new RequestContext(),
        structuredClone(body),
        value,
      );
      const forged = structuredClone(body);
      forged.requestContext["ag-ui"].context[1]!.value += "x";
      await bindNativeAuthority(new RequestContext(), forged, value);
      const unknown = new RequestContext();
      await bindNativeAuthority(
        unknown,
        fixtureSignedRun("run-nobody", "nobody", "t-n", now + 30_000),
        value,
      );
      await actorAuthorityFor(unknown)?.tokenForRun();
      const broken = await authority({
        resolver: fakeResolver({ fail: true }).sql,
      });
      const down = new RequestContext();
      await bindNativeAuthority(
        down,
        fixtureSignedRun("run-down", "ana", "t-d", now + 30_000),
        broken.value,
      );
      await actorAuthorityFor(down)?.tokenForRun();
      await waitForPrivateRunRefusalAudits();
    } finally {
      warn.mockRestore();
    }
    expect(lines).toEqual([
      "Private customer authority refused: claim denied",
      "Private customer authority refused: assertion rejected",
      "Private customer authority refused: unknown customer",
      "Private customer authority refused: resolver unavailable (UNAVAILABLE)",
    ]);
  });

  test("a client-supplied requestContext cannot carry or forge authority", async () => {
    const { value, now } = await authority();
    const hostile = new RequestContext();
    for (const key of ["authority", "actor", "mde-private", "actorId", "ag-ui"])
      hostile.set(key, {
        tokenForRun: async () => "forged",
        profileId: CARLOS,
      });
    expect(actorAuthorityFor(hostile)).toBeNull();
    // A context object reused after a valid run must not keep that run's authority.
    const reused = new RequestContext();
    await bindNativeAuthority(
      reused,
      fixtureSignedRun("run-k", "ana", "t-k", now + 30_000),
      value,
    );
    expect(actorAuthorityFor(reused)).not.toBeNull();
    await bindNativeAuthority(reused, { runId: "run-k" }, value);
    expect(actorAuthorityFor(reused)).toBeNull();
    expect(actorAuthorityFor({})).toBeNull();
    expect(actorAuthorityFor(undefined)).toBeNull();
  });

  test("disabling authority clears a reused request context", async () => {
    const { value, now } = await authority();
    const context = new RequestContext();
    await bindNativeAuthority(
      context,
      fixtureSignedRun("run-disable", "ana", "t-disable", now + 30_000),
      value,
    );
    expect(actorAuthorityFor(context)).not.toBeNull();
    await bindNativeAuthority(context, {}, null);
    expect(actorAuthorityFor(context)).toBeNull();
  });

  test("storage, resolver and unknown-customer failures fail closed without throwing", async () => {
    const { now } = await authority();
    const body = (id: string, actor = "ana") =>
      fixtureSignedRun(id, actor, `t-${id}`, now + 30_000);
    const unavailable = await authority({
      store: {
        supportsGuardedSnapshotWrites: () => true,
        persistWorkflowSnapshot: async () => {
          throw new Error("sensitive-fixture-detail");
        },
      },
    });
    const unsafe = await authority({
      store: {
        supportsGuardedSnapshotWrites: () => false,
        persistWorkflowSnapshot: async () => true,
      },
    });
    const broken = await authority({
      resolver: fakeResolver({ fail: true }).sql,
    });
    const weakGrants = await authority({
      resolver: fakeResolver({ audit: false }).sql,
    });
    const unknown = await authority();
    for (const [name, fixture, actor] of [
      ["storage", unavailable, "ana"],
      ["unsafe", unsafe, "ana"],
      ["resolver", broken, "ana"],
      ["grants", weakGrants, "ana"],
      ["unknown", unknown, "nobody"],
    ] as const) {
      const context = new RequestContext();
      await bindNativeAuthority(
        context,
        body(`fail-${name}`, actor),
        fixture.value,
      );
      expect(
        (await actorAuthorityFor(context)?.tokenForRun()) ?? null,
      ).toBeNull();
    }
  });

  test("a run that ends before the token is minted yields nothing", async () => {
    let current = 1_800_000_000_000;
    const { value } = await authority({ clock: () => current });
    const context = new RequestContext();
    const lines: string[] = [];
    const warn = spyOn(console, "warn").mockImplementation((line) => {
      lines.push(String(line));
    });
    try {
      await bindNativeAuthority(
        context,
        fixtureSignedRun("run-e", "ana", "t-e", current + 1_000),
        value,
      );
      current += 1_000;
      expect(await actorAuthorityFor(context)?.tokenForRun()).toBeNull();
    } finally {
      warn.mockRestore();
    }
    // Expiry is not an unknown customer.
    expect(lines).toEqual([]);
  });

  test("the final second of a run mints nothing, by the injected clock", async () => {
    let current = 1_800_000_000_000;
    const { value } = await authority({ clock: () => current });
    const context = new RequestContext();
    await bindNativeAuthority(
      context,
      fixtureSignedRun("run-f", "ana", "t-f", current + 1_900),
      value,
    );
    current += 1_100; // still before exp, but in its final whole second
    expect(await actorAuthorityFor(context)?.tokenForRun()).toBeNull();
  });

  test("requireActorToken gives the customer's token or throws UNAUTHENTICATED", async () => {
    const { value, now } = await authority();
    const ana = new RequestContext();
    await bindNativeAuthority(
      ana,
      fixtureSignedRun("run-t", "ana", "t-t", now + 30_000),
      value,
    );
    expect(
      payloadOf(await requireActorToken({ requestContext: ana })).sub,
    ).toBe(ANA);
    for (const context of [
      { requestContext: new RequestContext() },
      { requestContext: undefined },
      {},
      undefined,
      null,
    ])
      await expect(requireActorToken(context)).rejects.toMatchObject({
        code: "UNAUTHENTICATED",
      });
    // A replayed run is denied at the claim, so the tool call is UNAUTHENTICATED, not a write.
    const replay = new RequestContext();
    await bindNativeAuthority(
      replay,
      fixtureSignedRun("run-t", "ana", "t-t", now + 30_000),
      value,
    );
    await expect(
      requireActorToken({ requestContext: replay }),
    ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    await waitForPrivateRunRefusalAudits();
  });

  test("incomplete trusted configuration leaves private authority off", async () => {
    const store = await createFixtureWorkflowStore();
    expect(createNativeAuthority({}, store)).toBeNull();
    expect(
      createNativeAuthority(
        {
          MDE_NATIVE_RUN_KEY: fixtureRunConfig.scopedKey,
          MDE_NATIVE_BOT_ID: "qa-native-bot",
          [ACTOR_TOKEN_KEY_VARIABLE]: tokenKey,
        },
        undefined,
      ),
    ).toBeNull();
    // Complete variables but a resolver URL that is not the one reviewed project: off, not a crash.
    expect(
      createNativeAuthority(
        {
          MDE_NATIVE_RUN_KEY: fixtureRunConfig.scopedKey,
          MDE_NATIVE_BOT_ID: "qa-native-bot",
          [ACTOR_TOKEN_KEY_VARIABLE]: tokenKey,
          MDE_ACTOR_RESOLVER_DATABASE_URL:
            "postgresql://mde_actor_resolver_login:x@evil.example:5432/postgres",
          MDE_BUSINESS_CA_PEM: "-----BEGIN CERTIFICATE-----",
        },
        store,
      ),
    ).toBeNull();
    // Partial or malformed configuration is refused with a fixed log line, never a half-working authority.
    const complete = {
      MDE_NATIVE_RUN_KEY: fixtureRunConfig.scopedKey,
      MDE_NATIVE_BOT_ID: "qa-native-bot",
      [ACTOR_TOKEN_KEY_VARIABLE]: tokenKey,
      MDE_ACTOR_RESOLVER_DATABASE_URL:
        "postgresql://mde_actor_resolver_login.gczueoawsjyockieqqqg:pw@aws-2-us-east-1.pooler.supabase.com:5432/postgres",
      MDE_BUSINESS_CA_PEM:
        "-----BEGIN CERTIFICATE-----\nx\n-----END CERTIFICATE-----",
    };
    const created = createNativeAuthority(complete, store);
    expect(created).not.toBeNull();
    // Resolver shutdown is idempotent; a lazy pool closes without a connection.
    await created?.close?.();
    await created?.close?.();
    await closeNativeAuthority(created);
    for (const bad of [
      { MDE_NATIVE_RUN_KEY: "not-a-key" },
      { MDE_NATIVE_BOT_ID: "" },
      { MDE_NATIVE_BOT_ID: "x".repeat(257) },
      { [ACTOR_TOKEN_KEY_VARIABLE]: "short" },
      {
        MDE_NATIVE_RUN_KEY_PREVIOUS: "not-a-key",
        MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL: "1",
      },
      {
        MDE_NATIVE_RUN_KEY_PREVIOUS: fixtureRunConfig.scopedKey,
        MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL: "soon",
      },
      {
        MDE_NATIVE_RUN_KEY_PREVIOUS: fixtureRunConfig.scopedKey,
        MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL: "",
      },
      {
        MDE_NATIVE_RUN_KEY_PREVIOUS: fixtureRunConfig.scopedKey,
        MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL: "0",
      },
      {
        MDE_NATIVE_RUN_KEY_PREVIOUS: fixtureRunConfig.scopedKey,
        MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL: String(Date.now() + 700_000),
      },
      {
        MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL: String(Date.now() + 60_000),
      },
    ])
      expect(createNativeAuthority({ ...complete, ...bad }, store)).toBeNull();
    expect(
      createNativeAuthority(
        {
          ...complete,
          MDE_NATIVE_RUN_KEY_PREVIOUS: fixtureRunConfig.scopedKey,
          MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL: String(Date.now() + 60_000),
        },
        store,
      ),
    ).not.toBeNull();
    const expired = createNativeAuthority(
      {
        ...complete,
        MDE_NATIVE_RUN_KEY_PREVIOUS: fixtureRunConfig.scopedKey,
        MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL: String(Date.now() - 1),
      },
      store,
    );
    expect(expired).not.toBeNull();
    expect(expired?.run.rotation).toBeUndefined();
    await closeNativeAuthority(expired);
    const none = new RequestContext();
    await bindNativeAuthority(none, fixtureSignedRun("run-n"), null);
    expect(actorAuthorityFor(none)).toBeNull();
  });

  test("a malformed route context degrades to public without throwing", async () => {
    const { value } = await authority();
    const route = "http://127.0.0.1/api/agents/ask-mde/stream";
    const raw = new Request(route, {
      method: "POST",
      body: "{}",
    });
    const contexts = [
      undefined,
      null,
      {},
      { req: { url: "not a url", method: "POST", raw } },
      { req: { url: route, method: "POST", raw } },
      { req: { url: route, method: "POST", raw }, get: undefined },
      {
        req: { url: route, method: "POST", raw },
        get: () => {
          throw new Error("malformed context");
        },
      },
    ];
    for (const context of contexts)
      await expect(
        bindRequestAuthority(context as never, value),
      ).resolves.toBeUndefined();
  });

  test("two concurrent binds of the same signed run grant authority to only one", async () => {
    const { value, now } = await authority();
    const body = fixtureSignedRun("run-race", "ana", "t-race", now + 30_000);
    const a = new RequestContext();
    const b = new RequestContext();
    await Promise.all([
      bindNativeAuthority(a, structuredClone(body), value),
      bindNativeAuthority(b, structuredClone(body), value),
    ]);
    expect(
      [actorAuthorityFor(a), actorAuthorityFor(b)].filter(Boolean),
    ).toHaveLength(1);
    await waitForPrivateRunRefusalAudits();
  });

  test("a claim deadline grants nothing; the late commit spends the run and a fresh run succeeds", async () => {
    const now = 1_800_000_000_000;
    const base = await createFixtureWorkflowStore();
    let release!: () => void;
    let persisted!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const firstPersist = new Promise<void>((resolve) => {
      persisted = resolve;
    });
    let calls = 0;
    const store = {
      supportsGuardedSnapshotWrites: () => base.supportsGuardedSnapshotWrites(),
      persistWorkflowSnapshot: async (
        ...args: Parameters<typeof base.persistWorkflowSnapshot>
      ) => {
        calls += 1;
        if (calls === 1) {
          await gate;
          const result = await base.persistWorkflowSnapshot(...args);
          persisted();
          return result;
        }
        return base.persistWorkflowSnapshot(...args);
      },
    };
    const { value } = await authority({ store }, now);
    const body = fixtureSignedRun(
      "run-claim-late",
      "ana",
      "t-late",
      now + 30_000,
    );
    const lines: string[] = [];
    const warn = spyOn(console, "warn").mockImplementation((line) => {
      lines.push(String(line));
    });
    try {
      const timedOut = new RequestContext();
      await bindNativeAuthority(timedOut, body, value, 20);
      expect(actorAuthorityFor(timedOut)).toBeNull();
      release();
      await firstPersist;
      expect(actorAuthorityFor(timedOut)).toBeNull();
      // The receipt committed after the deadline, so the same signed run is spent.
      const replay = new RequestContext();
      await bindNativeAuthority(replay, structuredClone(body), value);
      expect(actorAuthorityFor(replay)).toBeNull();
      await waitForPrivateRunRefusalAudits();
      const timeoutAudit = await base.loadWorkflowSnapshot({
        workflowName: "mde-native-private-refusal-v1",
        runId: refusalAuditId("run-claim-late", "claim_timeout"),
      });
      expect(timeoutAudit?.value).toMatchObject({
        category: "claim_timeout",
      });
      // Only a fresh native signed run may authorize another private action.
      const fresh = new RequestContext();
      await bindNativeAuthority(
        fresh,
        fixtureSignedRun("run-claim-fresh", "ana", "t-late", now + 30_000),
        value,
      );
      expect(actorAuthorityFor(fresh)).not.toBeNull();
    } finally {
      warn.mockRestore();
    }
    expect(lines).toEqual([
      "Private customer authority refused: claim timeout (outcome uncertain)",
      "Private customer authority refused: claim denied",
    ]);
  });

  test("a claim deadline followed by a storage failure grants nothing and a fresh run succeeds", async () => {
    const now = 1_800_000_000_000;
    const base = await createFixtureWorkflowStore();
    let release!: () => void;
    let failed!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const firstFailure = new Promise<void>((resolve) => {
      failed = resolve;
    });
    let calls = 0;
    const store = {
      supportsGuardedSnapshotWrites: () => base.supportsGuardedSnapshotWrites(),
      persistWorkflowSnapshot: async (
        ...args: Parameters<typeof base.persistWorkflowSnapshot>
      ) => {
        calls += 1;
        if (calls === 1) {
          await gate;
          failed();
          throw new Error("sensitive-fixture-detail");
        }
        return base.persistWorkflowSnapshot(...args);
      },
    };
    const { value } = await authority({ store }, now);
    const lines: string[] = [];
    const warn = spyOn(console, "warn").mockImplementation((line) => {
      lines.push(String(line));
    });
    try {
      const timedOut = new RequestContext();
      await bindNativeAuthority(
        timedOut,
        fixtureSignedRun("run-claim-fail", "ana", "t-fail", now + 30_000),
        value,
        20,
      );
      expect(actorAuthorityFor(timedOut)).toBeNull();
      release();
      await firstFailure;
      // Give the late rejection a chance to settle through the attached handler.
      await Bun.sleep(0);
      await waitForPrivateRunRefusalAudits();
      const timeoutAudit = await base.loadWorkflowSnapshot({
        workflowName: "mde-native-private-refusal-v1",
        runId: refusalAuditId("run-claim-fail", "claim_timeout"),
      });
      expect(timeoutAudit?.value).toMatchObject({
        category: "claim_timeout",
      });
      const fresh = new RequestContext();
      await bindNativeAuthority(
        fresh,
        fixtureSignedRun("run-claim-fail-fresh", "ana", "t-fail", now + 30_000),
        value,
      );
      expect(actorAuthorityFor(fresh)).not.toBeNull();
    } finally {
      warn.mockRestore();
    }
    expect(lines).toEqual([
      "Private customer authority refused: claim timeout (outcome uncertain)",
      "Private customer authority claim failed after the deadline",
    ]);
  });

  test("a malformed signed assertion is logged; an unsigned public request is not", async () => {
    const { value, now } = await authority();
    const lines: string[] = [];
    const warn = spyOn(console, "warn").mockImplementation((line) => {
      lines.push(String(line));
    });
    try {
      const unsigned = new RequestContext();
      await bindNativeAuthority(
        unsigned,
        {
          runId: "run-public",
          memory: { thread: "t-public" },
          requestContext: {
            "ag-ui": {
              context: [
                {
                  description: "OpenBot Bot id",
                  value: fixtureRunConfig.botId,
                },
              ],
            },
          },
        },
        value,
      );
      expect(actorAuthorityFor(unsigned)).toBeNull();
      const malformed = fixtureSignedRun(
        "run-malformed",
        "ana",
        "t-malformed",
        now + 30_000,
      );
      const context = malformed.requestContext["ag-ui"].context as Array<{
        description?: unknown;
        value?: unknown;
      }>;
      context[1]!.value = 42;
      await bindNativeAuthority(new RequestContext(), malformed, value);
      // The assertion marker is present even though the request body has no usable thread shape.
      const brokenShape = fixtureSignedRun(
        "run-broken-shape",
        "ana",
        "t-broken-shape",
        now + 30_000,
      );
      (brokenShape as { memory?: unknown }).memory = {};
      await bindNativeAuthority(new RequestContext(), brokenShape, value);
    } finally {
      warn.mockRestore();
    }
    expect(lines).toEqual([
      "Private customer authority refused: assertion rejected",
      "Private customer authority refused: assertion rejected",
    ]);
  });
});

/** The real Mastra Hono adapter, the real middleware step, a fixture model, one probe tool. */
describe("through the real Mastra server", () => {
  function provider(seen: unknown[]) {
    let calls = 0;
    return Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        const body = (await request.json()) as {
          messages: { role: string; content: unknown }[];
          stream?: boolean;
        };
        calls++;
        const reply =
          calls % 2 === 1
            ? {
                role: "assistant",
                content: null,
                tool_calls: [
                  {
                    id: `call-${calls}`,
                    type: "function",
                    function: { name: "probeAuthority", arguments: "{}" },
                  },
                ],
              }
            : { role: "assistant", content: "done" };
        if (calls % 2 === 0)
          seen.push(body.messages.filter((m) => m.role === "tool").at(-1));
        if (body.stream) {
          const chunks =
            calls % 2 === 1
              ? [
                  {
                    id: "fixture",
                    object: "chat.completion.chunk",
                    created: 0,
                    model: "fixture",
                    choices: [
                      {
                        index: 0,
                        delta: {
                          role: "assistant",
                          tool_calls: [
                            {
                              index: 0,
                              id: `call-${calls}`,
                              type: "function",
                              function: {
                                name: "probeAuthority",
                                arguments: "{}",
                              },
                            },
                          ],
                        },
                        finish_reason: null,
                      },
                    ],
                  },
                  {
                    id: "fixture",
                    object: "chat.completion.chunk",
                    created: 0,
                    model: "fixture",
                    choices: [
                      { index: 0, delta: {}, finish_reason: "tool_calls" },
                    ],
                  },
                ]
              : [
                  {
                    id: "fixture",
                    object: "chat.completion.chunk",
                    created: 0,
                    model: "fixture",
                    choices: [
                      {
                        index: 0,
                        delta: { role: "assistant", content: "done" },
                        finish_reason: null,
                      },
                    ],
                  },
                  {
                    id: "fixture",
                    object: "chat.completion.chunk",
                    created: 0,
                    model: "fixture",
                    choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
                  },
                ];
          return new Response(
            `${chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("")}data: [DONE]\n\n`,
            { headers: { "content-type": "text/event-stream" } },
          );
        }
        return Response.json({
          id: "fixture",
          object: "chat.completion",
          created: 0,
          model: "fixture",
          choices: [
            {
              index: 0,
              finish_reason: calls % 2 === 1 ? "tool_calls" : "stop",
              message: reply,
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        });
      },
    });
  }

  async function build(value: NativeAuthority | null, seen: unknown[]) {
    const server = provider(seen);
    const probe = createTool({
      id: "probeAuthority",
      description: "Report whether the request holds private authority.",
      inputSchema: z.object({}),
      execute: async (_input, context) => {
        const token = await actorAuthorityFor(
          context?.requestContext,
        )?.tokenForRun();
        return { granted: typeof token === "string" };
      },
    });
    const agent = new Agent({
      id: "ask-mde",
      name: "fixture",
      instructions: "x",
      model: createOpenAI({
        baseURL: new URL("/v1", server.url).toString(),
        apiKey: "synthetic",
      }).chat("fixture"),
      tools: { probeAuthority: probe },
    });
    const mastra = new Mastra({
      agents: { "ask-mde": agent },
      server: {
        middleware: [
          async (context, next) => {
            await bindRequestAuthority(context, value);
            return next();
          },
        ],
      },
    });
    const app = await createHonoServer(mastra, {
      browserStream: false,
      tools: {},
    });
    return { app, server };
  }

  test("only a verified, unreplayed request reaches the tool as authority; public requests are unaffected", async () => {
    const seen: unknown[] = [];
    const { value, now } = await authority({ clock: Date.now });
    const { app, server } = await build(value, seen);
    const call = async (body: Record<string, unknown>) => {
      const response = await app.request("/api/agents/ask-mde/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: "hi", maxSteps: 3, ...body }),
      });
      expect(response.status, await response.clone().text()).toBe(200);
    };
    const exp = Date.now() + 30_000;
    const signed = fixtureSignedRun("run-http", "ana", "t-http", exp);
    const granted = (index: number) =>
      JSON.parse((seen.at(index) as { content: string }).content) as {
        granted?: boolean;
      };
    const request = (run: ReturnType<typeof fixtureSignedRun>) => ({
      runId: run.runId,
      memory: { ...run.memory, resource: run.memory.thread },
      requestContext: run.requestContext,
    });
    const replayed = fixtureSignedRun("run-replayed", "ana", "t-rp", exp);
    const forged = fixtureSignedRun("run-forged", "ana", "t-fg", exp);
    try {
      // The native request shape: identity travels in requestContext["ag-ui"], thread in memory.
      await call(request(signed));
      // Another replica (or an earlier request) already claimed this signed run.
      await authorizeInitialPrivateRun(value.store, replayed, value.run);
      await call(request(replayed));
      // Forged: a valid signed context presented on someone else's thread.
      await call({
        ...request(forged),
        memory: { thread: "other-thread", resource: "other-thread" },
      });
      // Public request with no identity at all.
      await call({});
      // Hostile client body claiming authority-shaped keys.
      await call({
        requestContext: { authority: { profileId: CARLOS }, "ag-ui": {} },
      });
    } finally {
      server.stop(true);
    }
    expect(seen.map((_, index) => granted(index).granted)).toEqual([
      true, // first use of the signed run
      false, // already claimed elsewhere: replay
      false, // wrong thread
      false, // no identity
      false, // client-supplied keys
    ]);
    expect(now).toBeGreaterThan(0);
  });

  test("the stream route binds authority for a verified run and denies spent or forged runs", async () => {
    const seen: unknown[] = [];
    const { value, now } = await authority({ clock: Date.now });
    const { app, server } = await build(value, seen);
    const call = async (body: Record<string, unknown>) => {
      const response = await app.request("/api/agents/ask-mde/stream", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: "hi", maxSteps: 3, ...body }),
      });
      const text = await response.text();
      expect(response.status, text).toBe(200);
    };
    const exp = Date.now() + 30_000;
    const signed = fixtureSignedRun("run-stream", "ana", "t-stream", exp);
    const replayed = fixtureSignedRun(
      "run-stream-replayed",
      "ana",
      "t-stream-rp",
      exp,
    );
    const forged = fixtureSignedRun(
      "run-stream-forged",
      "ana",
      "t-stream-fg",
      exp,
    );
    const request = (run: ReturnType<typeof fixtureSignedRun>) => ({
      runId: run.runId,
      memory: { ...run.memory, resource: run.memory.thread },
      requestContext: run.requestContext,
    });
    const granted = (index: number) =>
      JSON.parse((seen.at(index) as { content: string }).content) as {
        granted?: boolean;
      };
    try {
      await call(request(signed));
      await authorizeInitialPrivateRun(value.store, replayed, value.run);
      await call(request(replayed));
      await call({
        ...request(forged),
        memory: { thread: "other-thread", resource: "other-thread" },
      });
    } finally {
      server.stop(true);
    }
    expect(seen.map((_, index) => granted(index).granted)).toEqual([
      true,
      false,
      false,
    ]);
    expect(now).toBeGreaterThan(0);
  });

  test("public requests still complete when private authority is unavailable or off", async () => {
    const run = fixtureSignedRun(
      "run-down",
      "ana",
      "t-down",
      Date.now() + 30_000,
    );
    const down = await authority({
      clock: Date.now,
      store: {
        supportsGuardedSnapshotWrites: () => true,
        persistWorkflowSnapshot: async () => {
          throw new Error("sensitive-fixture-detail");
        },
      },
    });
    for (const value of [down.value, null]) {
      const seen: unknown[] = [];
      const { app, server } = await build(value, seen);
      try {
        const response = await app.request("/api/agents/ask-mde/generate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            messages: "hi",
            maxSteps: 3,
            runId: run.runId,
            memory: { ...run.memory, resource: run.memory.thread },
            requestContext: run.requestContext,
          }),
        });
        expect(response.status).toBe(200);
        expect((await response.json()).text).toBe("done");
        expect(
          JSON.parse((seen[0] as { content: string }).content).granted,
        ).toBe(false);
      } finally {
        server.stop(true);
      }
    }
  });
});
