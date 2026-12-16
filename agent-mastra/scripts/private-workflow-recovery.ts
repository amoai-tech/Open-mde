// A real Mastra workflow, intentionally not registered on the customer server.
// Synthetic IDs only. No business mutation, provider or customer credentials.
import assert from "node:assert/strict";
import { Mastra } from "@mastra/core/mastra";
import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import {
  openPrivateWorkflowStorage,
  privateWorkflowPool,
} from "../src/mastra/private-workflow-storage";

import { openSharedFixture } from "./private-workflow-supabase-fixture";

const actor = "qa-actor-a";
const upgradeFixture = process.argv[3] === "upgrade";
const runId = upgradeFixture ? "san-1807-upgrade" : "san-1807-recovery";
const input = z.object({ operationKey: z.string() });
const checkpoint = createStep({
  id: "checkpoint",
  inputSchema: input,
  outputSchema: input,
  suspendSchema: input,
  resumeSchema: z.object({ continue: z.literal(true) }),
  execute: async ({ inputData, resumeData, suspend }) => {
    if (!resumeData) return await suspend(inputData);
    return inputData;
  },
});
const workflow = createWorkflow({
  id: "private-recovery-probe",
  inputSchema: input,
  outputSchema: input,
  ...(upgradeFixture ? { options: { storageVersion: 2 as const } } : {}),
})
  .then(checkpoint)
  .commit();
const mode = process.argv[2];
if (mode === "reject-boundary" || mode === "reject-upgrade") {
  await assert.rejects(
    openPrivateWorkflowStorage(),
    mode === "reject-upgrade"
      ? /Private Mastra storage requires owner initialization/
      : /Private Mastra workflow storage is unavailable or unsafe/,
  );
  console.log("Unsafe runtime boundary rejected");
  process.exit(0);
}
const privateStorage =
  process.argv[3] === "shared"
    ? await openSharedFixture()
    : await openPrivateWorkflowStorage();
assert(privateStorage);
const { storage, pool } = privateStorage;
try {
  await storage.init(); // Explicit runtime lifecycle hook must not perform DDL.
  assert.equal(await storage.getStore("memory"), undefined);
  assert.equal(await storage.getStore("scores"), undefined);
  const mastra = new Mastra({
    storage,
    workflows: { workflow },
    logger: false,
  });
  const current = mastra.getWorkflow("workflow");
  const domain = await storage.getStore("workflows");
  assert(domain);
  if (mode === "idle-disconnect") {
    const peer = privateWorkflowPool(process.env, "runtime");
    try {
      const client = await pool.connect();
      const {
        rows: [row],
      } = await client.query("select pg_backend_pid() as pid");
      client.release();
      const idleError = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error("Idle error not observed")),
          5000,
        );
        pool.once("error", () => {
          clearTimeout(timer);
          resolve();
        });
      });
      const {
        rows: [terminated],
      } = await peer.query("select pg_terminate_backend($1) as terminated", [
        row.pid,
      ]);
      assert.equal(terminated.terminated, true);
      await idleError;
      const {
        rows: [fresh],
      } = await pool.query("select 1 as ok");
      assert.equal(fresh.ok, 1);
      console.log(
        "Idle client disconnected; pool recovered with a fresh connection",
      );
    } finally {
      await peer.end();
    }
  } else if (mode === "start" || mode === "crash") {
    const run = await current.createRun({ runId, resourceId: actor });
    const result = await run.start({
      inputData: { operationKey: "qa-operation-1" },
    });
    assert.equal(result.status, "suspended");
    console.log("PROCESS A: real workflow suspended and persisted");
    if (mode === "crash") process.kill(process.pid, "SIGKILL");
  } else if (["resume", "deny", "revoked", "missing"].includes(mode)) {
    // Fixture-level actor check before calling Mastra. The production caller must
    // derive current actor/authorization server-side; no new HTTP route here.
    const stored = await domain.getWorkflowRunById({
      workflowName: workflow.id,
      runId,
    });
    assert(stored);
    assert.equal(stored.resourceId, actor);
    const requestedActor =
      mode === "missing" ? undefined : mode === "deny" ? "qa-actor-b" : actor;
    if (stored.resourceId !== requestedActor || mode === "revoked") {
      assert.notEqual(mode, "resume");
      console.log(`PROCESS B: fixture actor ${mode} denied before resume`);
    } else {
      const run = await current.createRun({ runId, resourceId: actor });
      const result = await run.resume({
        step: checkpoint,
        resumeData: { continue: true },
      });
      assert.equal(result.status, "success");
      if (result.status === "success")
        assert.deepEqual(result.result, { operationKey: "qa-operation-1" });
      console.log(
        "PROCESS C: restored same run and operation key; workflow completed",
      );
    }
  } else throw new Error("Invalid probe mode");
} finally {
  await pool.end();
}
