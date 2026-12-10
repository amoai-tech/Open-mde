// Real Postgres/TLS replay test: the shell runner owns a disposable DB.
import assert from "node:assert/strict";
import { authorizeInitialPrivateRun } from "../src/mastra/private-run-authority";
import {
  fixtureRunConfig,
  fixtureSignedRun,
} from "../src/mastra/private-run-fixture";
import { openPrivateWorkflowStorage } from "../src/mastra/private-workflow-storage";

const url = new URL(process.env.MDE_MASTRA_STORAGE_URL ?? "");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/mde_mastra");
assert.equal(url.username, "mde_mastra_runtime");
assert.equal(process.env.MDE_MASTRA_STORAGE_TARGET ?? "dedicated", "dedicated");
const exp = Number(process.env.MDE_QA_RUN_EXP);
assert(exp > Date.now() && exp - Date.now() < 600_000);
const body = fixtureSignedRun("qa-replica-replay", undefined, undefined, exp);
const primary = await openPrivateWorkflowStorage();
assert(primary);
try {
  const store = await primary.storage.getStore("workflows");
  assert(store);
  if (process.argv[2] === "claim") {
    const peer = await openPrivateWorkflowStorage();
    assert(peer);
    try {
      const other = await peer.storage.getStore("workflows");
      assert(other);
      const results = await Promise.all([
        authorizeInitialPrivateRun(store, body, fixtureRunConfig),
        authorizeInitialPrivateRun(other, body, fixtureRunConfig),
      ]);
      assert.equal(results.filter(Boolean).length, 1);
      console.log(
        "PASS: concurrent native assertions, exactly one durable claim",
      );
    } finally {
      await peer.pool.end();
    }
  } else {
    assert.equal(process.argv[2], "replay");
    assert.equal(
      await authorizeInitialPrivateRun(store, body, fixtureRunConfig),
      null,
    );
    console.log("PASS: exact signed assertion denied in fresh process");
  }
} finally {
  await primary.pool.end();
}
