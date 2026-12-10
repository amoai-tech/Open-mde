import { expect, test } from "bun:test";
import {
  buildProbeProgram,
  parseProbeEvidence,
  parseTarget,
  privateEndpoint,
  railwayFailureHint,
  verifyDeployment,
} from "./mde-deployment-check.mjs";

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
type Deployment = {
  id: string;
  status: string;
  meta?: { commitHash?: string };
};
const ids = {
  openbot: "55555555-5555-5555-5555-555555555555",
  mastra: "66666666-6666-6666-6666-666666666666",
};
function fixture() {
  const calls: string[] = [];
  const reports: string[] = [];
  const io = {
    deployment: (role: "openbot" | "mastra"): Deployment[] => {
      calls.push(`deployment:${role}`);
      return [
        {
          id: role === "mastra" ? ids.mastra : ids.openbot,
          status: "SUCCESS",
          meta: { commitHash: sha },
        },
      ];
    },
    probe: (
      role: "openbot" | "mastra",
      deployment: string,
    ): Record<string, unknown> => {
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
    publicHealth: () => {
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
      "mastra revision mismatch",
    );
  }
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
    ["openbot", "identity"],
    ["openbot", "model"],
    ["openbot", "tenant"],
    ["openbot", "multiuser"],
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
  io.probe = (role, id) => ({
    ...probe(role, id),
    identity: undefined,
  });
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra identity",
  );
  io.probe = (role, id) => ({
    ...probe(role, id),
    identity: "true",
  });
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

// Local HTTP pair implements the pinned Mastra roster/capability contract.
// The actual serialized remote program runs in a fresh Bun subprocess;
// only network routing and the container-specific file mount are substituted.
type Failure =
  | "none"
  | "gateway"
  | "health"
  | "roster"
  | "extra-agent"
  | "denial"
  | "guidance"
  | "bad-json"
  | "core"
  | "core-bug"
  | "core-json"
  | "core-version"
  | "relocated-core"
  | "private-agent"
  | "timeout"
  | "redirect"
  | "harness"
  | "allowlist";
const qaToken = crypto.randomUUID();
const qaGateway = crypto.randomUUID();

function mastraFixture(request: Request, failure: Failure) {
  const path = new URL(request.url).pathname;
  const authorized = request.headers.get("x-openbot-agent-token") === qaToken;
  if (request.method !== "GET") return new Response(null, { status: 405 });
  if (path === "/health") {
    if (request.headers.has("x-openbot-agent-token"))
      return new Response(null, { status: 400 });
    return new Response(null, { status: failure === "health" ? 503 : 200 });
  }
  if (path === "/api/agents") {
    if (!authorized) return new Response(null, { status: 401 });
    if (failure === "roster") return Response.json({ openbot: {} });
    if (failure === "extra-agent")
      return Response.json({ "ask-mde": {}, openbot: {} });
    return Response.json({ "ask-mde": {} });
  }
  if (path !== "/ask-mde/capabilities")
    return new Response(null, { status: 404 });
  if (!authorized)
    return new Response(null, { status: failure === "denial" ? 200 : 401 });
  if (failure === "private-agent") return new Response(null, { status: 403 });
  if (failure === "bad-json") return new Response("invalid JSON");
  return Response.json({
    custom: {
      "openbot.runGuidance": { version: failure === "guidance" ? 2 : 1 },
    },
  });
}

function fixtureEnvironment(role: "mastra" | "openbot", failure: Failure) {
  return {
    ...(failure === "relocated-core"
      ? { MASTRA_PROJECT_ROOT: "/fixture/relocated" }
      : {}),
    RAILWAY_PROJECT_ID: project,
    RAILWAY_ENVIRONMENT_ID: environment,
    RAILWAY_SERVICE_ID: role === "mastra" ? mastra : openbot,
    RAILWAY_DEPLOYMENT_ID: role === "mastra" ? ids.mastra : ids.openbot,
    RAILWAY_GIT_COMMIT_SHA: sha,
    BOT_PROVIDER: expected.provider,
    BOT_MODEL: expected.model,
    MANAGED_AGENT_TOKEN: qaToken,
    MDE_ASK_MDE_ENABLED: "true",
    OPENAI_BASE_URL:
      "http://mde-openbot.railway.internal:3001/api/model-provider/v1",
    MODEL_GATEWAY_TOKEN: qaGateway,
    OPENAI_API_KEY: qaGateway,
    TENANT_PACKAGE_DIR: "../examples/mde",
    MDE_ASK_MDE_AGENT_TYPE: "remote-mastra",
    PICKED_HARNESS_URL: "http://mde-mastra.railway.internal:4213",
    PICKED_HARNESS_IMAGE:
      failure === "harness"
        ? "wrong-harness"
        : "ghcr.io/copilotkit/openbot-agent-mastra",
    AGENT_ENDPOINT_ALLOWED_HOSTS:
      failure === "allowlist"
        ? "mde-mastra.railway.internal:9999"
        : "other.internal:4000, mde-mastra.railway.internal:4213",
    OPENBOT_PUBLIC_URL: url,
    OPENBOT_SINGLE_USER: "false",
  };
}

// Test-only prelude: retain real fetch, real response parsing, exact URL/port
// and exact Core path verification; substitutions stay inside the fixture subprocess.
function fixturePrelude(
  mastraPort: number,
  openbotPort: number,
  failure: Failure,
) {
  const setup = {
    mastraPort,
    openbotPort,
    failure,
    core: expected.core,
  };
  return `const fixture = ${JSON.stringify(setup)};\n${[
    "const originalFetch = globalThis.fetch;",
    "const signals = new Set();",
    "globalThis.fetch = (input, options) => {",
    " const u = new URL(input);",
    " if (signals.has(options.signal)) throw Error('shared timeout'); signals.add(options.signal);",
    " if (options.redirect !== 'error' || !options.signal || options.method !== 'GET') throw Error('unsafe request');",
    " const isMastra = ['http://127.0.0.1:4213','http://mde-mastra.railway.internal:4213'].includes(u.origin);",
    " if (!isMastra && u.origin !== 'http://mde-openbot.railway.internal:3001') throw Error('unexpected origin');",
    " if (!isMastra && fixture.failure === 'timeout') return Promise.reject(new DOMException('fixture timeout','TimeoutError'));",
    " const port = isMastra ? fixture.mastraPort : fixture.openbotPort;",
    " return originalFetch(new URL(u.pathname, 'http://127.0.0.1:'+port), options);",
    "};",
    "globalThis.Bun.file = path => {",
    " if (fixture.failure === 'core-bug') throw new ReferenceError('fixture programming error');",
    " if (path !== (fixture.failure === 'relocated-core' ? '/fixture/relocated' : '/app') + '/.mastra/output/node_modules/@mastra/core/package.json' || fixture.failure === 'core') throw Error('fixture missing manifest');",
    " return {json: () => fixture.failure === 'core-json' ? Promise.reject(new Error('invalid manifest')) : Promise.resolve({version: fixture.failure === 'core-version' ? '0.0.0' : fixture.core})};",
    "};",
    "",
  ].join("\n")}`;
}

async function executeProbe(
  role: "mastra" | "openbot",
  failure: Failure = "none",
) {
  const m = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (req) => mastraFixture(req, failure),
  });
  const o = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (req) => {
      if (req.headers.has("x-openbot-agent-token"))
        return new Response(null, { status: 400 });
      if (failure === "redirect")
        return new Response(null, {
          status: 302,
          headers: { location: "/health" },
        });
      return new Response(null, { status: failure === "gateway" ? 503 : 200 });
    },
  });
  try {
    if (!m.port || !o.port) throw new Error("Fixture HTTP ports unavailable");
    const deployment = role === "mastra" ? ids.mastra : ids.openbot;
    const program = buildProbeProgram(role, target, expected, deployment);
    const child = Bun.spawn(
      [
        process.execPath,
        "-e",
        fixturePrelude(m.port, o.port, failure) + program,
      ],
      {
        env: fixtureEnvironment(role, failure),
        stdout: "pipe",
        stderr: "pipe",
        timeout: 8000,
        killSignal: "SIGKILL",
      },
    );
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    expect(code).toBe(0);
    expect(stdout).not.toContain(qaToken);
    expect(stdout).not.toContain(qaGateway);
    expect(stderr).toBe("");
    return parseProbeEvidence(stdout, role);
  } finally {
    m.stop(true);
    o.stop(true);
  }
}

test("serialized remote probes execute both real HTTP contracts in a clean subprocess", async () => {
  const { io } = fixture();
  expect(await executeProbe("mastra")).toEqual(io.probe("mastra", ids.mastra));
  expect(await executeProbe("mastra", "relocated-core")).toEqual(
    io.probe("mastra", ids.mastra),
  );
  expect(await executeProbe("openbot")).toEqual(
    io.probe("openbot", ids.openbot),
  );
});

test("serialized Mastra probe identifies transport, HTTP, roster, denial, JSON and Core failures independently", async () => {
  const { io } = fixture();
  for (const [failure, check] of [
    ["gateway", "gatewayHealth"],
    ["timeout", "gatewayHealth"],
    ["redirect", "gatewayHealth"],
    ["health", "health"],
    ["roster", "agent"],
    ["extra-agent", "agent"],
    ["denial", "authorization"],
    ["guidance", "guidance"],
    ["bad-json", "guidance"],
    ["core", "core"],
    ["core-json", "core"],
    ["core-version", "core"],
  ] as const) {
    const result = await executeProbe("mastra", failure);
    expect(result).toEqual({
      ...io.probe("mastra", ids.mastra),
      ...Object.fromEntries([[check, false]]),
    });
    io.probe = (role, id) =>
      role === "mastra" ? result : { identity: id === ids.openbot };
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      `mastra ${check} check failed`,
    );
    // Each iteration uses a fresh expected healthy fixture.
    io.probe = fixture().io.probe;
  }
}, 20000);

test("serialized OpenBot probe reports private health and auth failures without mislabeling identity", async () => {
  const { io } = fixture();
  for (const [failure, check] of [
    ["health", "privateHealth"],
    ["private-agent", "privateAgent"],
    ["harness", "tenant"],
    ["allowlist", "tenant"],
  ] as const) {
    const result = await executeProbe("openbot", failure);
    expect(result).toEqual({
      ...fixture().io.probe("openbot", ids.openbot),
      ...Object.fromEntries([[check, false]]),
    });
    const healthy = fixture().io.probe;
    io.probe = (role, id) => (role === "openbot" ? result : healthy(role, id));
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      `openbot ${check} check failed`,
    );
  }
});

test("missing, ambiguous or malformed SSH evidence fails without printing payloads", () => {
  expect(() => parseProbeEvidence("MDE_CHECK:null", "mastra")).toThrow(
    "runtime probe execution failed",
  );
  expect(() => parseProbeEvidence("MDE_CHECK:secret", "mastra")).toThrow(
    "runtime evidence malformed",
  );
  expect(() =>
    parseProbeEvidence("MDE_CHECK:{}\nMDE_CHECK:{}", "mastra"),
  ).toThrow("runtime evidence unavailable");
  expect(() => parseProbeEvidence("MDE_CHECK:{}", "mastra")).toThrow(
    "runtime evidence malformed",
  );
  expect(() =>
    parseProbeEvidence('MDE_CHECK:{"identity":true}', "mastra"),
  ).toThrow("runtime evidence malformed");
  expect(() => parseProbeEvidence("no marker", "mastra")).toThrow(
    "runtime evidence unavailable",
  );
});

test("private probe routes cannot be replaced by caller URLs or prototype keys", () => {
  expect(privateEndpoint("local-health")).toBe("http://127.0.0.1:4213/health");
  expect(privateEndpoint("remote-capabilities")).toBe(
    "http://mde-mastra.railway.internal:4213/ask-mde/capabilities",
  );
  for (const invalid of [
    "https://example.invalid",
    "//example.invalid",
    "local-health/../",
    "constructor",
    "__proto__",
    "",
  ]) {
    expect(privateEndpoint(invalid)).toBeNull();
  }
});

test("pinned Bun timeout terminates a hanging subprocess", async () => {
  const child = Bun.spawn(
    [process.execPath, "-e", "setInterval(() => {}, 1000)"],
    {
      stdout: "ignore",
      stderr: "ignore",
      timeout: 100,
      killSignal: "SIGKILL",
    },
  );
  // Independent watchdog guarantees cleanup even if the native option regresses.
  let watchdogFired = false;
  const watchdog = setTimeout(() => {
    watchdogFired = true;
    child.kill("SIGKILL");
  }, 2000);
  try {
    await child.exited;
    expect(watchdogFired).toBe(false);
    expect(child.signalCode).toBe("SIGKILL");
  } finally {
    clearTimeout(watchdog);
    if (child.exitCode === null && child.signalCode === null)
      child.kill("SIGKILL");
  }
}, 5000);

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

test("unexpected Core probe programming errors are not mistaken for missing manifests", async () => {
  await expect(executeProbe("mastra", "core-bug")).rejects.toThrow(
    "mastra runtime probe execution failed",
  );
});
