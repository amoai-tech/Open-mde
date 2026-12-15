import { expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

import {
  parseDeploymentList,
  parseTarget,
  railwayFailureHint,
  verifyDeployment,
} from "./mde-deployment-check.mjs";
import {
  args,
  expected,
  fixture,
  ids,
  mastra,
  openbot,
  type ProbeResult,
  sha,
  target,
  url,
} from "./mde-deployment-test-fixtures";

test("requires explicit distinct targets, a full reviewed SHA and a clean HTTPS origin", () => {
  expect(parseTarget(args)).toEqual(target);
  expect(() => parseTarget([])).toThrow();
  expect(() => parseTarget([...args.slice(0, -1), "main"])).toThrow();
  expect(() =>
    parseTarget(args.map((v) => (v === mastra ? openbot : v))),
  ).toThrow();
  for (const unsafe of [
    "http://mde.example.invalid",
    "https://user:secret@mde.example.invalid",
    `${url}/path`,
    `${url}?token=secret`,
  ]) {
    expect(() =>
      parseTarget(args.map((v) => (v === url ? unsafe : v))),
    ).toThrow();
  }
});

test("checks both latest deployments, both runtime probes, public health and rechecks the deployment IDs", async () => {
  const { io, calls, reports } = fixture();
  await verifyDeployment(target, expected, io);
  expect(calls).toEqual([
    "deployment:mastra",
    "deployment:openbot",
    `probe:mastra:${ids.mastra}`,
    `probe:openbot:${ids.openbot}`,
    "public",
    "deployment:mastra",
    "deployment:openbot",
  ]);
  expect(reports.at(-1)).toContain("not customer acceptance");
  expect(reports.at(-1)).toContain("selected instances");
  expect(reports.at(-1)).toContain("other replicas");
});

test("does not accept an old successful deployment behind a new building or failed candidate", async () => {
  const { io, calls } = fixture();
  for (const status of ["BUILDING", "FAILED", "REMOVED"]) {
    io.deployment = () => [
      { id: ids.mastra, status, meta: { commitHash: sha } },
      { id: ids.openbot, status: "SUCCESS", meta: { commitHash: sha } },
    ];
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      "mastra deployment not ready",
    );
  }
  expect(calls).toEqual([]);
});

test("fails stale revisions and missing deployment metadata before contacting runtimes", async () => {
  const { io, calls } = fixture();
  io.deployment = () => [
    { id: ids.mastra, status: "SUCCESS", meta: { commitHash: "b".repeat(40) } },
  ];
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra revision mismatch",
  );
  expect(calls).toEqual([]);
  for (const row of [
    { id: ids.mastra, status: "SUCCESS" },
    { id: ids.mastra, status: "SUCCESS", meta: {} },
  ]) {
    io.deployment = () => [row];
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      "mastra source revision missing or invalid",
    );
  }
  expect(calls).toEqual([]);
});

test("fails closed on each runtime check, including missing booleans and public health", async () => {
  const { io } = fixture();
  const goodProbe = io.probe;
  for (const [role, field] of [
    ["mastra", "identity"],
    ["mastra", "deploymentIdentity"],
    ["mastra", "revisionIdentity"],
    ["mastra", "model"],
    ["mastra", "core"],
    ["mastra", "gateway"],
    ["mastra", "gatewayHealth"],
    ["mastra", "health"],
    ["mastra", "agent"],
    ["mastra", "authorization"],
    ["mastra", "guidance"],
    ["openbot", "identity"],
    ["openbot", "deploymentIdentity"],
    ["openbot", "revisionIdentity"],
    ["openbot", "model"],
    ["openbot", "tenant"],
    ["openbot", "OPENBOT_EDITION"],
    ["openbot", "OPENBOT_ORGANIZATION_AUTH_URL"],
    ["openbot", "GOOGLE_OAUTH_CLIENT_ID"],
    ["openbot", "GOOGLE_OAUTH_CLIENT_SECRET"],
    ["openbot", "BETTER_AUTH_SECRET"],
    ["openbot", "BETTER_AUTH_URL"],
    ["openbot", "TRUSTED_ORIGINS"],
    ["openbot", "INITIAL_ADMIN_EMAILS"],
    ["openbot", "privateHealth"],
    ["openbot", "privateAgent"],
  ] as const) {
    io.probe = (r, id) => ({
      ...goodProbe(r, id),
      ...(r === role ? Object.fromEntries([[field, false]]) : {}),
    });
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      `${role} ${field}`,
    );
  }
  io.probe = goodProbe;
  io.publicHealth = () => false;
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "public health",
  );
});

for (const changingRole of ["mastra", "openbot"] as const) {
  test(`rejects a rollout that changes ${changingRole} deployment ID during verification`, async () => {
    const { io } = fixture();
    const original = io.deployment;
    let reads = 0;
    io.deployment = (role) => {
      const rows = original(role);
      if (role === changingRole && ++reads === 2) {
        rows[0].id = changingRole === "mastra" ? ids.openbot : ids.mastra;
      }
      return rows;
    };
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      "changed during verification",
    );
  });
}

test("requires true booleans and rejects absent or malformed deployment evidence", async () => {
  const { io } = fixture();
  const deployment = io.deployment;
  io.deployment = () => [];
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra deployment not ready",
  );
  io.deployment = deployment;
  const probe = io.probe;
  io.probe = (role, id) =>
    ({
      ...probe(role, id),
      identity: undefined,
    }) as unknown as ProbeResult;
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra identity",
  );
  io.probe = (role, id) =>
    ({
      ...probe(role, id),
      identity: "true",
    }) as unknown as ProbeResult;
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra identity",
  );
});

test("CLI rejects credential-bearing inputs without echoing their contents", () => {
  const secret = crypto.randomUUID();
  const result = Bun.spawnSync(
    [
      process.execPath,
      "scripts/mde-deployment-check.mjs",
      ...args.map((v) =>
        v === url ? `https://user:${secret}@mde.example.invalid` : v,
      ),
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  expect(result.exitCode).toBe(1);
  expect(result.stderr.toString()).toContain("FAIL:");
  expect(result.stderr.toString()).not.toContain(secret);
  expect(result.stdout.toString()).not.toContain(secret);
});

test("Railway CLI error diagnostics reveal only bounded status or known OS codes", () => {
  expect(railwayFailureHint({ status: 255 })).toBe("exit 255");
  expect(railwayFailureHint({ code: "ENOENT" })).toBe(
    "CLI executable not found",
  );
  expect(railwayFailureHint({ code: "ETIMEDOUT" })).toBe(
    "CLI request timed out",
  );
  expect(railwayFailureHint({ code: "EACCES" })).toBe(
    "CLI execution permission denied",
  );
  const privateValue = crypto.randomUUID();
  expect(
    railwayFailureHint({
      code: privateValue,
      status: privateValue,
      stderr: privateValue,
    }),
  ).toBe("transport error");
});

test("invalid Railway JSON or response shape fails without leaking raw payload", () => {
  expect(parseDeploymentList("[]", "mastra")).toEqual([]);
  expect(() => parseDeploymentList("not JSON", "mastra")).toThrow(
    "mastra Railway deployment JSON invalid",
  );
  expect(() => parseDeploymentList("{}", "openbot")).toThrow(
    "openbot Railway deployment response must be an array",
  );
});
