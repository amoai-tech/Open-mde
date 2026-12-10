// Real Postgres/TLS replay test: the shell runner owns a disposable DB.
import assert from "node:assert/strict";
import { authorizeInitialPrivateRun } from "../src/mastra/private-run-authority";
import {
  fixtureRunConfig,
  fixtureSignedRun,
} from "../src/mastra/private-run-fixture";
import { openPrivateWorkflowStorage } from "../src/mastra/private-workflow-storage";

const rawUrl = process.env.MDE_MASTRA_STORAGE_URL;
if (!rawUrl) throw new Error("MDE_MASTRA_STORAGE_URL is required");
let url: URL;
try {
  url = new URL(rawUrl);
} catch {
  throw new Error("MDE_MASTRA_STORAGE_URL must be a valid URL");
}
if (
  url.protocol !== "postgresql:" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mde_mastra" ||
  url.username !== "mde_mastra_runtime" ||
  (process.env.MDE_MASTRA_STORAGE_TARGET ?? "dedicated") !== "dedicated"
)
  throw new Error("Only the disposable dedicated QA database is permitted");
const rawExp = process.env.MDE_QA_RUN_EXP;
const exp = Number(rawExp);
const now = Date.now();
if (!rawExp || !Number.isSafeInteger(exp) || exp <= now || exp - now >= 600_000)
  throw new Error(
    "MDE_QA_RUN_EXP must be a future integer timestamp within ten minutes",
  );
const mode = process.argv[2];
if (mode !== "claim" && mode !== "replay")
  throw new Error("Expected claim or replay mode");
const body = fixtureSignedRun("qa-replica-replay", undefined, undefined, exp);
const primary = await openPrivateWorkflowStorage();
if (!primary) throw new Error("Private QA workflow storage is disabled");
try {
  const store = await primary.storage.getStore("workflows");
  if (!store) throw new Error("Missing primary QA workflow store");
  if (mode === "claim") {
    const peer = await openPrivateWorkflowStorage();
    if (!peer) throw new Error("Private peer QA workflow storage is disabled");
    try {
      const other = await peer.storage.getStore("workflows");
      if (!other) throw new Error("Missing peer QA workflow store");
      // Wait for both replicas even if one fails. Never treat a rejected query as denial.
      const results = await Promise.allSettled([
        authorizeInitialPrivateRun(store, body, fixtureRunConfig),
        authorizeInitialPrivateRun(other, body, fixtureRunConfig),
      ]);
      assert.equal(
        results.filter((result) => result.status === "rejected").length,
        0,
        "Both replicas must finish successfully",
      );
      assert.equal(
        results.filter(
          (result) => result.status === "fulfilled" && result.value !== null,
        ).length,
        1,
      );
      assert.equal(
        results.filter(
          (result) => result.status === "fulfilled" && result.value === null,
        ).length,
        1,
      );
      console.log(
        "PASS: concurrent native assertions, exactly one durable claim",
      );
    } finally {
      await peer.pool.end();
    }
  } else {
    assert.equal(
      await authorizeInitialPrivateRun(store, body, fixtureRunConfig),
      null,
    );
    console.log("PASS: exact signed assertion denied in fresh process");
  }
} finally {
  await primary.pool.end();
}
