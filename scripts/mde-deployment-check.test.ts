import { expect, test } from "bun:test";
import { parseTarget, verifyDeployment } from "./mde-deployment-check.mjs";

const sha = "a".repeat(40);
const project = "11111111-1111-1111-1111-111111111111";
const environment = "22222222-2222-2222-2222-222222222222";
const openbot = "33333333-3333-3333-3333-333333333333";
const mastra = "44444444-4444-4444-4444-444444444444";
const url = "https://mde.example.invalid";
const args = [
  "--project",
  project,
  "--environment",
  environment,
  "--openbot",
  openbot,
  "--mastra",
  mastra,
  "--url",
  url,
  "--sha",
  sha,
];
const target = { project, environment, openbot, mastra, url, sha };
const expected = { provider: "openai", model: "gpt-6-luna", core: "1.89.0" };
const ids = {
  openbot: "55555555-5555-5555-5555-555555555555",
  mastra: "66666666-6666-6666-6666-666666666666",
};
function fixture() {
  const calls: string[] = [];
  const reports: string[] = [];
  const io = {
    async deployment(role: "openbot" | "mastra") {
      calls.push(`deployment:${role}`);
      return [{ id: ids[role], status: "SUCCESS", meta: { commitHash: sha } }];
    },
    async probe(role: "openbot" | "mastra", deployment: string) {
      calls.push(`probe:${role}:${deployment}`);
      return role === "mastra"
        ? {
            identity: true,
            model: true,
            core: true,
            gateway: true,
            gatewayHealth: true,
            health: true,
            agent: true,
            authorization: true,
            guidance: true,
          }
        : {
            identity: true,
            model: true,
            tenant: true,
            multiuser: true,
            privateHealth: true,
            privateAgent: true,
          };
    },
    async publicHealth() {
      calls.push("public");
      return true;
    },
    report(message: string) {
      reports.push(message);
    },
  };
  return { io, calls, reports };
}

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
});

test("does not accept an old successful deployment behind a new building or failed candidate", async () => {
  const { io, calls } = fixture();
  for (const status of ["BUILDING", "FAILED", "REMOVED"]) {
    io.deployment = async () => [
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
  io.deployment = async () => [
    { id: ids.mastra, status: "SUCCESS", meta: { commitHash: "b".repeat(40) } },
  ];
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra revision mismatch",
  );
  expect(calls).toEqual([]);
});

test("fails closed on each runtime check, including missing booleans and public health", async () => {
  const { io } = fixture();
  const goodProbe = io.probe;
  for (const [role, field] of [
    ["mastra", "identity"],
    ["mastra", "model"],
    ["mastra", "core"],
    ["mastra", "gateway"],
    ["mastra", "gatewayHealth"],
    ["mastra", "health"],
    ["mastra", "agent"],
    ["mastra", "authorization"],
    ["mastra", "guidance"],
    ["openbot", "model"],
    ["openbot", "tenant"],
    ["openbot", "multiuser"],
    ["openbot", "privateHealth"],
    ["openbot", "privateAgent"],
  ] as const) {
    io.probe = async (r, id) => ({
      ...(await goodProbe(r, id)),
      ...(r === role ? { [field]: false } : {}),
    });
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      `${role} ${field}`,
    );
  }
  io.probe = goodProbe;
  io.publicHealth = async () => false;
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "public health",
  );
});

test("rejects a rollout that changes deployment ID during verification", async () => {
  const { io } = fixture();
  const original = io.deployment;
  let mastraReads = 0;
  io.deployment = async (role) => {
    const rows = await original(role);
    if (role === "mastra" && ++mastraReads === 2) rows[0].id = ids.openbot;
    return rows;
  };
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "changed during verification",
  );
});

test("requires true booleans and rejects absent or malformed deployment evidence", async () => {
  const { io } = fixture();
  const deployment = io.deployment;
  io.deployment = async () => [];
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra deployment not ready",
  );
  io.deployment = deployment;
  const probe = io.probe;
  io.probe = async (role, id) => ({
    ...(await probe(role, id)),
    identity: undefined,
  });
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra identity",
  );
  io.probe = async (role, id) => ({
    ...(await probe(role, id)),
    identity: "true",
  });
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra identity",
  );
});

test("CLI rejects credential-bearing inputs without echoing their contents", () => {
  const secret = "qa-secret-do-not-echo";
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
