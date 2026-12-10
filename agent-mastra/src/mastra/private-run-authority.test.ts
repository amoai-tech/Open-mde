import { expect, test } from "bun:test";
import {
  authorizeInitialPrivateRun,
  authorizeViewingResume,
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

test("storage failure is unavailable, not an authentication denial", async () => {
  const store = await createFixtureWorkflowStore();
  const failing = {
    supportsGuardedSnapshotWrites: () => true,
    loadWorkflowSnapshot: store.loadWorkflowSnapshot.bind(store),
    persistWorkflowSnapshot: async () => {
      throw new Error("fixture-private-storage-detail");
    },
  };
  await expect(
    authorizeInitialPrivateRun(
      failing,
      fixtureSignedRun("failed-storage"),
      fixtureRunConfig,
    ),
  ).rejects.toMatchObject({ code: "UNAVAILABLE" });
});

test("a malformed persisted suspended snapshot reports configuration drift", async () => {
  const store = await createFixtureWorkflowStore();
  const initial = fixtureSignedRun("initial-snapshot");
  expect(
    await authorizeInitialPrivateRun(store, initial, fixtureRunConfig),
  ).not.toBeNull();
  const wrapped = {
    supportsGuardedSnapshotWrites: () => store.supportsGuardedSnapshotWrites(),
    persistWorkflowSnapshot: store.persistWorkflowSnapshot.bind(store),
    loadWorkflowSnapshot: async (
      ...args: Parameters<typeof store.loadWorkflowSnapshot>
    ) => {
      if (args[0].workflowName === "agentic-loop") {
        // Deliberately malformed fixture crossing the storage boundary.
        return {
          runId: "initial-snapshot",
          status: "suspended",
          resumeLabels: null,
        } as unknown as Awaited<ReturnType<typeof store.loadWorkflowSnapshot>>;
      }
      return store.loadWorkflowSnapshot(...args);
    },
  };
  const resumed = {
    ...fixtureSignedRun("continuation-snapshot"),
    runId: "initial-snapshot",
    toolCallId: "fixture-call",
    resumeData: { approved: true },
  };
  await expect(
    authorizeViewingResume(wrapped, resumed, fixtureRunConfig),
  ).rejects.toMatchObject({ code: "CONFIGURATION" });
});

test("other suspended steps and invalid viewing proposals are ordinary denials", async () => {
  const store = await createFixtureWorkflowStore();
  const initial = fixtureSignedRun("other-snapshot");
  expect(
    await authorizeInitialPrivateRun(store, initial, fixtureRunConfig),
  ).not.toBeNull();
  for (const suspendPayload of [
    null,
    {
      __agentId: "ask-mde",
      requireToolApproval: {
        toolName: "requestViewing",
        toolCallId: "fixture-call",
        args: { scheduledAt: "invalid" },
      },
    },
  ]) {
    const wrapped = {
      supportsGuardedSnapshotWrites: () =>
        store.supportsGuardedSnapshotWrites(),
      persistWorkflowSnapshot: store.persistWorkflowSnapshot.bind(store),
      loadWorkflowSnapshot: async (
        ...args: Parameters<typeof store.loadWorkflowSnapshot>
      ) => {
        if (args[0].workflowName === "agentic-loop") {
          return {
            runId: "other-snapshot",
            status: "suspended",
            resumeLabels: { "fixture-call": { stepId: "fixture-step" } },
            context: {
              "fixture-step": { status: "suspended", suspendPayload },
            },
          } as unknown as Awaited<
            ReturnType<typeof store.loadWorkflowSnapshot>
          >;
        }
        return store.loadWorkflowSnapshot(...args);
      },
    };
    for (const approved of [true, false]) {
      const body = {
        ...fixtureSignedRun(crypto.randomUUID()),
        runId: "other-snapshot",
        toolCallId: "fixture-call",
        resumeData: { approved },
      };
      expect(
        await authorizeViewingResume(wrapped, body, fixtureRunConfig),
      ).toBeNull();
    }
  }
});
