import { afterEach, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { authKeys } from "@/lib/auth/queries";
import {
  createRecoveryScope,
  finishCreateRecovery,
  recoverableCreate,
  resolveCreateRecovery,
  runRecoverableStart,
} from "@/lib/channels/create-recovery";
import { ClientError } from "@/lib/client";
import { newId } from "@/lib/new-id";
import {
  currentOrganizationId,
  setCurrentOrganization,
} from "@/lib/organizations/current";

const originalOrganization = currentOrganizationId();
afterEach(() => setCurrentOrganization(originalOrganization));

function fixture() {
  const scope = newId();
  const keys: string[] = [];
  const request = (
    botIds: string[],
    create: (key: string) => Promise<string>,
    isCurrent = () => true,
  ) =>
    recoverableCreate({
      scope,
      isCurrent,
      botIds,
      create: async (key, body) => {
        keys.push(key);
        expect(body).toEqual(botIds);
        return create(key);
      },
    });
  return { request, keys, scope };
}
const lost = async () => {
  throw new TypeError("lost response");
};
const done = async () => "channel";

test("uncertain create replays the original key and later fresh starts get a new key", async () => {
  const { request, keys } = fixture();
  await expect(request(["ask"], lost)).rejects.toThrow("Couldn't confirm");
  await expect(request(["ask"], done)).resolves.toBe("channel");
  expect(keys[0]).toBe(keys[1]);
  await request(["ask"], done);
  expect(keys[2]).not.toBe(keys[0]);
});

test("different recipient and simultaneous starts never issue another POST", async () => {
  const { request, keys } = fixture();
  let release!: (id: string) => void;
  const first = request(
    ["ask"],
    () =>
      new Promise<string>((resolve) => {
        release = resolve;
      }),
  );
  await expect(request(["ask"], done)).rejects.toThrow("still starting");
  release("channel");
  await first;
  await expect(request(["ask"], lost)).rejects.toThrow("Couldn't confirm");
  await expect(request(["other"], done)).rejects.toThrow("unconfirmed");
  expect(keys).toHaveLength(2);
  await request(["ask"], done);
  expect(keys[1]).toBe(keys[2]);
});

test("definite first refusal releases its key; denial during replay retains it", async () => {
  const { request, keys } = fixture();
  const denied = async () => {
    throw new ClientError("permission denied", 403);
  };
  await expect(request(["ask"], denied)).rejects.toThrow("permission denied");
  await expect(request(["ask"], lost)).rejects.toThrow("Couldn't confirm");
  expect(keys[1]).not.toBe(keys[0]);
  await expect(request(["ask"], denied)).rejects.toThrow("permission denied");
  await expect(request(["other"], done)).rejects.toThrow("unconfirmed");
  await request(["ask"], done);
  expect(keys[1]).toBe(keys[2]);
  expect(keys[2]).toBe(keys[3]);
});

test("expired replay needs explicit resolution before a new key", async () => {
  const { request, keys, scope } = fixture();
  const now = Date.now;
  const start = now();
  try {
    Date.now = () => start;
    await expect(request(["ask"], lost)).rejects.toThrow("Couldn't confirm");
    Date.now = () => start + 24 * 60 * 60 * 1000;
    await expect(request(["ask"], done)).rejects.toThrow("unconfirmed");
    expect(keys).toHaveLength(1);
    resolveCreateRecovery(scope, () => true);
    await request(["other"], done);
    expect(keys[0]).not.toBe(keys[1]);
  } finally {
    Date.now = now;
  }
});

test("recovery scope is caller and organization specific and unknown identity never writes", async () => {
  const client = new QueryClient();
  setCurrentOrganization("org-a");
  expect(createRecoveryScope(client, "home")).toBeUndefined();
  client.setQueryData(authKeys.currentUser(), { id: "person-a" });
  const a = createRecoveryScope(client, "home");
  expect(a).toBeTruthy();
  setCurrentOrganization("org-b");
  expect(createRecoveryScope(client, "home")).not.toBe(a);
  setCurrentOrganization("org-a");
  client.setQueryData(authKeys.currentUser(), { id: "person-b" });
  expect(createRecoveryScope(client, "home")).not.toBe(a);
  let calls = 0;
  await expect(
    recoverableCreate({
      scope: undefined,
      isCurrent: () => false,
      botIds: ["ask"],
      create: async () => {
        calls++;
        return "channel";
      },
    }),
  ).rejects.toThrow("workspace changed");
  expect(calls).toBe(0);
  const { request, keys } = fixture();
  await expect(request(["ask"], done, () => false)).rejects.toThrow(
    "workspace changed",
  );
  expect(keys).toHaveLength(0);
  client.clear();
});

test("a response arriving after workspace switch cannot be handed to the new workspace", async () => {
  const { request, keys } = fixture();
  let current = true;
  await expect(
    request(
      ["ask"],
      async () => {
        current = false;
        return "channel";
      },
      () => current,
    ),
  ).rejects.toThrow("Couldn't confirm");
  current = true;
  await request(["ask"], done, () => current);
  expect(keys[0]).toBe(keys[1]);
});

test("full start stays locked after create until message handoff; deferred recovery survives downstream failure", async () => {
  const { scope, keys } = fixture();
  let release!: () => void;
  let entered!: () => void;
  const gap = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const run = () =>
    recoverableCreate({
      scope,
      isCurrent: () => true,
      botIds: ["ask"],
      deferCompletion: true,
      create: async (key) => {
        keys.push(key);
        return "channel";
      },
    });
  const first = runRecoverableStart(scope, async () => {
    await run();
    entered();
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    throw new Error("handoff failed");
  });
  await gap;
  await expect(runRecoverableStart(scope, run)).rejects.toThrow(
    "still starting",
  );
  expect(() => resolveCreateRecovery(scope, () => true)).toThrow(
    "still starting",
  );
  expect(keys).toHaveLength(1);
  release();
  await expect(first).rejects.toThrow("handoff failed");
  await runRecoverableStart(scope, async () => {
    await run();
    finishCreateRecovery(scope);
  });
  expect(keys[0]).toBe(keys[1]);
  await runRecoverableStart(scope, async () => {
    await run();
    finishCreateRecovery(scope);
  });
  expect(keys[2]).not.toBe(keys[1]);
});
