import { expect, setDefaultTimeout, test } from "bun:test";

setDefaultTimeout(15_000);

import {
  buildProbeProgram,
  parseProbeEvidence,
  privateEndpoint,
  verifyDeployment,
} from "./mde-deployment-check.mjs";
import {
  environment,
  expected,
  fixture,
  ids,
  mastra,
  openbot,
  project,
  sha,
  target,
  url,
} from "./mde-deployment-test-fixtures";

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
  | "allowlist"
  | "wrong-deployment"
  | "wrong-revision"
  | "no-provider"
  | "no-google-secret"
  | "org-auth-url"
  | "no-admin-emails"
  | "no-trusted-origins"
  | "wrong-trusted-origin"
  | "origin-lookalike"
  | "multiple-trusted-origins"
  | "wrong-auth-origin"
  | "short-auth-secret"
  | "personal"
  | "single-user-with-provider";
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

function fixtureAuthEnvironment(failure: Failure) {
  return {
    OPENBOT_SINGLE_USER:
      failure === "single-user-with-provider" ? "true" : "false",
    OPENBOT_EDITION: failure === "personal" ? "personal" : "team",
    GOOGLE_OAUTH_CLIENT_ID:
      failure === "no-provider" ? "" : crypto.randomUUID(),
    GOOGLE_OAUTH_CLIENT_SECRET:
      failure === "no-google-secret" ? "" : crypto.randomUUID(),
    OPENBOT_ORGANIZATION_AUTH_URL:
      failure === "org-auth-url" ? "https://org.example.invalid" : "",
    BETTER_AUTH_SECRET:
      failure === "short-auth-secret" ? "short" : crypto.randomUUID(),
    BETTER_AUTH_URL:
      failure === "wrong-auth-origin" ? "https://other.example.invalid" : url,
    TRUSTED_ORIGINS:
      failure === "no-trusted-origins"
        ? ""
        : failure === "wrong-trusted-origin"
          ? "http://localhost:3010"
          : failure === "origin-lookalike"
            ? `${url}.other.invalid`
            : failure === "multiple-trusted-origins"
              ? `https://other.example.invalid, ${url} `
              : url,
    INITIAL_ADMIN_EMAILS:
      failure === "no-admin-emails" ? "" : "admin@example.invalid",
  };
}

function fixtureEnvironment(role: "mastra" | "openbot", failure: Failure) {
  return {
    ...(failure === "relocated-core"
      ? { MASTRA_PROJECT_ROOT: "/fixture/relocated" }
      : {}),
    RAILWAY_PROJECT_ID: project,
    RAILWAY_ENVIRONMENT_ID: environment,
    RAILWAY_SERVICE_ID: role === "mastra" ? mastra : openbot,
    RAILWAY_DEPLOYMENT_ID:
      failure === "wrong-deployment"
        ? "wrong"
        : role === "mastra"
          ? ids.mastra
          : ids.openbot,
    RAILWAY_GIT_COMMIT_SHA: failure === "wrong-revision" ? "b".repeat(40) : sha,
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
    ...fixtureAuthEnvironment(failure),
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

function expectRedactedProbeOutput(
  stdout: string,
  env: ReturnType<typeof fixtureEnvironment>,
) {
  for (const value of [
    qaToken,
    qaGateway,
    env.GOOGLE_OAUTH_CLIENT_ID,
    env.GOOGLE_OAUTH_CLIENT_SECRET,
    env.BETTER_AUTH_SECRET,
  ]) {
    if (value) expect(stdout).not.toContain(value);
  }
}

async function executeProbe(
  role: "mastra" | "openbot",
  failure: Failure = "none",
  probeTarget: object = target,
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
    const program = buildProbeProgram(role, probeTarget, expected, deployment);
    const env = fixtureEnvironment(role, failure);
    const child = Bun.spawn(
      [
        process.execPath,
        "-e",
        fixturePrelude(m.port, o.port, failure) + program,
      ],
      {
        env,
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
    expectRedactedProbeOutput(stdout, env);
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
  expect(await executeProbe("openbot", "single-user-with-provider")).toEqual(
    io.probe("openbot", ids.openbot),
  );
  expect(await executeProbe("openbot", "multiple-trusted-origins")).toEqual(
    io.probe("openbot", ids.openbot),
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
      role === "mastra" ? result : fixture().io.probe(role, id);
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      `mastra ${check} check failed`,
    );
    // Each iteration uses a fresh expected healthy fixture.
    io.probe = fixture().io.probe;
  }
}, 20000);

test("serialized probes compare the runtime revision with the per-service expected SHA", async () => {
  for (const role of ["mastra", "openbot"] as const) {
    const key = `${role}-sha`;
    // The wrong-revision fixture runs "b"x40, which is correct when named.
    const named = await executeProbe(role, "wrong-revision", {
      ...target,
      [key]: "b".repeat(40),
    });
    expect(named.revisionIdentity).toBe(true);
    // The runtime is at --sha, but another revision is expected for this service.
    const other = await executeProbe(role, "none", {
      ...target,
      [key]: "c".repeat(40),
    });
    expect(other.revisionIdentity).toBe(false);
  }
}, 20000);

test("serialized OpenBot probe reports private health and auth failures without mislabeling identity", async () => {
  const { io } = fixture();
  for (const [failure, check] of [
    ["health", "privateHealth"],
    ["private-agent", "privateAgent"],
    ["harness", "tenant"],
    ["allowlist", "tenant"],
    ["wrong-deployment", "deploymentIdentity"],
    ["wrong-revision", "revisionIdentity"],
    ["no-provider", "GOOGLE_OAUTH_CLIENT_ID"],
    ["no-google-secret", "GOOGLE_OAUTH_CLIENT_SECRET"],
    ["org-auth-url", "OPENBOT_ORGANIZATION_AUTH_URL"],
    ["wrong-auth-origin", "BETTER_AUTH_URL"],
    ["short-auth-secret", "BETTER_AUTH_SECRET"],
    ["personal", "OPENBOT_EDITION"],
    ["no-admin-emails", "INITIAL_ADMIN_EMAILS"],
    ["no-trusted-origins", "TRUSTED_ORIGINS"],
    ["wrong-trusted-origin", "TRUSTED_ORIGINS"],
    ["origin-lookalike", "TRUSTED_ORIGINS"],
  ] as const) {
    const result = await executeProbe("openbot", failure);
    expect(result).toEqual({
      ...fixture().io.probe("openbot", ids.openbot),
      ...Object.fromEntries([[check, false]]),
    });
    const healthy = fixture().io.probe;
    io.probe = (role, id) => (role === "openbot" ? result : healthy(role, id));
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      failure === "org-auth-url"
        ? "openbot OPENBOT_ORGANIZATION_AUTH_URL check failed; unset OPENBOT_ORGANIZATION_AUTH_URL for native Google sign-in"
        : `openbot ${check} check failed`,
    );
  }
}, 20000);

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
  const healthy = fixture().io.probe("openbot", ids.openbot);
  for (const evidence of [
    { ...healthy, TRUSTED_ORIGINS: undefined },
    { ...healthy, BETTER_AUTH_SECRET: crypto.randomUUID() },
  ]) {
    expect(() =>
      parseProbeEvidence(`MDE_CHECK:${JSON.stringify(evidence)}`, "openbot"),
    ).toThrow("openbot runtime evidence malformed");
  }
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

test("unexpected Core probe programming errors are not mistaken for missing manifests", async () => {
  await expect(executeProbe("mastra", "core-bug")).rejects.toThrow(
    "mastra runtime probe execution failed",
  );
});
