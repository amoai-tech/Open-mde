import { expect, test } from "bun:test";
import {
  authorizeInitialPrivateRun,
  isCurrentAuthorizedRun,
} from "./private-run-authority";
import {
  createFixtureWorkflowStore,
  fixtureRunConfig,
  fixtureSignedRun,
} from "./private-run-fixture";

const now = 1_800_000_000_000;
const clock = () => now;

test("only one initial grant; verified objects cannot be cloned into authority", async () => {
  const store = await createFixtureWorkflowStore();
  // The replay assertions below are only meaningful on a guarded, insert-only store.
  expect(store.supportsGuardedSnapshotWrites()).toBe(true);
  const body = fixtureSignedRun("initial", undefined, undefined, now + 60_000);
  const granted = await authorizeInitialPrivateRun(
    store,
    body,
    fixtureRunConfig,
    clock,
  );
  expect(granted).not.toBeNull();
  expect(isCurrentAuthorizedRun(granted, now)).toBe(true);
  expect(isCurrentAuthorizedRun({ ...granted }, now)).toBe(false);
  expect(isCurrentAuthorizedRun(granted, now + 60_000)).toBe(false);
  expect(
    await authorizeInitialPrivateRun(store, body, fixtureRunConfig, clock),
  ).toBeNull();
});

test("invalid claims never attempt a durable write", async () => {
  let writes = 0;
  const store = {
    supportsGuardedSnapshotWrites: () => true,
    persistWorkflowSnapshot: async () => {
      writes++;
      return true;
    },
  };
  const body = fixtureSignedRun("invalid", undefined, undefined, now + 60_000);
  expect(
    await authorizeInitialPrivateRun(
      store,
      { ...body, runId: "forged" },
      fixtureRunConfig,
      clock,
    ),
  ).toBeNull();
  expect(
    await authorizeInitialPrivateRun(
      store,
      body,
      fixtureRunConfig,
      () => now + 60_000,
    ),
  ).toBeNull();
  expect(writes).toBe(0);
});

test("expiry during storage I/O consumes the receipt without granting authority", async () => {
  const store = await createFixtureWorkflowStore();
  let current = now;
  const wrapped = {
    supportsGuardedSnapshotWrites: () => store.supportsGuardedSnapshotWrites(),
    persistWorkflowSnapshot: async (
      ...args: Parameters<typeof store.persistWorkflowSnapshot>
    ) => {
      const result = await store.persistWorkflowSnapshot(...args);
      current = now + 1000;
      return result;
    },
  };
  const body = fixtureSignedRun("slow", undefined, undefined, now + 1000);
  expect(
    await authorizeInitialPrivateRun(
      wrapped,
      body,
      fixtureRunConfig,
      () => current,
    ),
  ).toBeNull();
  expect(
    await authorizeInitialPrivateRun(store, body, fixtureRunConfig, clock),
  ).toBeNull();
});

test("unsafe and unavailable storage fail closed with redacted errors", async () => {
  const body = fixtureSignedRun("failure", undefined, undefined, now + 60_000);
  const persistWorkflowSnapshot = async () => {
    throw new Error("sensitive-fixture-detail");
  };
  await expect(
    authorizeInitialPrivateRun(
      { supportsGuardedSnapshotWrites: () => false, persistWorkflowSnapshot },
      body,
      fixtureRunConfig,
      clock,
    ),
  ).rejects.toMatchObject({ code: "CONFIGURATION" });
  await expect(
    authorizeInitialPrivateRun(
      { supportsGuardedSnapshotWrites: () => true, persistWorkflowSnapshot },
      body,
      fixtureRunConfig,
      clock,
    ),
  ).rejects.toMatchObject({
    code: "UNAVAILABLE",
    message: "Private run storage unavailable",
  });
  expect(
    await authorizeInitialPrivateRun(
      {
        supportsGuardedSnapshotWrites: () => true,
        persistWorkflowSnapshot: async () => undefined,
      },
      body,
      fixtureRunConfig,
      clock,
    ),
  ).toBeNull();
});

test("a programming error surfaces instead of being reported as storage unavailability", async () => {
  const body = fixtureSignedRun(
    "type-error",
    undefined,
    undefined,
    now + 60_000,
  );
  const warnings: unknown[][] = [];
  const originalWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args);
  };
  try {
    await expect(
      authorizeInitialPrivateRun(
        {
          supportsGuardedSnapshotWrites: () => true,
          persistWorkflowSnapshot: async () => {
            throw new TypeError("sensitive-fixture-detail");
          },
        },
        body,
        fixtureRunConfig,
        clock,
      ),
    ).rejects.toBeInstanceOf(TypeError);
  } finally {
    console.warn = originalWarn;
  }
  expect(warnings).toEqual([["Private run claim failed unexpectedly"]]);
  expect(JSON.stringify(warnings)).not.toContain("sensitive-fixture-detail");
});
