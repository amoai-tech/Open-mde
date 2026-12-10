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

test("authorization uses the injected clock before and after durable claim", async () => {
  const clockTime = 1_600_000_000_000;
  const store = await createFixtureWorkflowStore();
  const request = fixtureSignedRun(
    "clock",
    undefined,
    undefined,
    clockTime + 60_000,
  );
  const run = await authorizeInitialPrivateRun(
    store,
    request,
    fixtureRunConfig,
    () => clockTime,
  );
  expect(run).not.toBeNull();
  expect(isCurrentAuthorizedRun(run, clockTime)).toBe(true);
  expect(
    await authorizeInitialPrivateRun(
      store,
      request,
      fixtureRunConfig,
      () => clockTime,
    ),
  ).toBeNull();
});

test("authorization expiring during durable insertion cannot grant a token", async () => {
  const started = 1_600_000_000_000;
  let now = started;
  const store = await createFixtureWorkflowStore();
  const wrapped = {
    supportsGuardedSnapshotWrites: () => store.supportsGuardedSnapshotWrites(),
    loadWorkflowSnapshot: store.loadWorkflowSnapshot.bind(store),
    persistWorkflowSnapshot: async (
      ...args: Parameters<typeof store.persistWorkflowSnapshot>
    ) => {
      const result = await store.persistWorkflowSnapshot(...args);
      now = started + 1000;
      return result;
    },
  };
  const request = fixtureSignedRun(
    "slow-claim",
    undefined,
    undefined,
    started + 1000,
  );
  expect(
    await authorizeInitialPrivateRun(
      wrapped,
      request,
      fixtureRunConfig,
      () => now,
    ),
  ).toBeNull();
  // The attempted claim is conservatively consumed; a fresh signed run is required.
  expect(
    await authorizeInitialPrivateRun(
      store,
      request,
      fixtureRunConfig,
      () => started,
    ),
  ).toBeNull();
});
