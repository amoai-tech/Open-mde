// Read-only infrastructure verification; run with the repository's pinned Bun.
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { parse } from "yaml";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fullSha = /^[a-f0-9]{40}$/;
const roles = ["mastra", "openbot"];
const checks = {
  mastra: [
    "identity",
    "model",
    "core",
    "gateway",
    "gatewayHealth",
    "health",
    "agent",
    "authorization",
    "guidance",
  ],
  openbot: [
    "identity",
    "model",
    "tenant",
    "multiuser",
    "privateHealth",
    "privateAgent",
  ],
};
class CheckFailure extends Error {}
function requireCheck(condition, message) {
  if (!condition) throw new CheckFailure(message);
}

export function parseTarget(args) {
  const options = Object.fromEntries(
    ["project", "environment", "openbot", "mastra", "url", "sha"].map(
      (name) => [name, { type: "string" }],
    ),
  );
  const { values } = parseArgs({
    args,
    options,
    strict: true,
    allowPositionals: false,
  });
  for (const name of ["project", "environment", ...roles]) {
    requireCheck(
      uuid.test(values[name] ?? ""),
      `Invalid or missing --${name} UUID`,
    );
  }
  requireCheck(
    values.openbot !== values.mastra,
    "Use two distinct service UUIDs",
  );
  requireCheck(
    fullSha.test(values.sha ?? ""),
    "Supply the full reviewed Git commit with --sha",
  );
  let url;
  try {
    url = new URL(values.url);
  } catch {
    throw new CheckFailure("Supply a clean HTTPS origin with --url");
  }
  requireCheck(
    url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      /^[a-z0-9.-]+$/.test(url.hostname) &&
      !url.port &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash,
    "Supply a clean HTTPS origin with --url",
  );
  return { ...values, url: url.origin };
}

function latestDeployment(rows, role, sha) {
  // Railway returns newest first. Never search backwards for an older SUCCESS.
  const latest = Array.isArray(rows) ? rows[0] : undefined;
  requireCheck(
    latest?.status === "SUCCESS" && uuid.test(latest.id ?? ""),
    `${role} deployment not ready`,
  );
  requireCheck(latest.meta?.commitHash === sha, `${role} revision mismatch`);
  return latest.id;
}

export async function verifyDeployment(target, expected, io) {
  const ids = {};
  for (const role of roles) {
    ids[role] = latestDeployment(await io.deployment(role), role, target.sha);
    io.report(`${role}: reviewed revision deployed`);
  }
  for (const role of roles) {
    const result = await io.probe(role, ids[role], expected);
    for (const check of checks[role]) {
      requireCheck(result?.[check] === true, `${role} ${check} check failed`);
    }
    io.report(`${role}: runtime checks passed`);
  }
  requireCheck(
    (await io.publicHealth()) === true,
    "public health check failed",
  );
  for (const role of roles) {
    requireCheck(
      latestDeployment(await io.deployment(role), role, target.sha) ===
        ids[role],
      "Deployment changed during verification",
    );
  }
  io.report(
    "PASS: infrastructure verified; not customer acceptance (run authenticated journey tests separately)",
  );
}

// This function runs inside the explicitly selected service via Railway SSH.
// It returns only named booleans, never the environment, token, response body,
// arbitrary error text, customer data or model output. Endpoints are fixed.
async function runtimeProbe(role, target, expected, deployment) {
  const env = process.env;
  const identity =
    env.RAILWAY_PROJECT_ID === target.project &&
    env.RAILWAY_ENVIRONMENT_ID === target.environment &&
    env.RAILWAY_SERVICE_ID === target[role] &&
    env.RAILWAY_DEPLOYMENT_ID === deployment &&
    env.RAILWAY_GIT_COMMIT_SHA === target.sha;
  const model =
    env.BOT_PROVIDER === expected.provider && env.BOT_MODEL === expected.model;
  const probes =
    role === "openbot"
      ? await openbotProbe(target)
      : await mastraProbe(expected);
  return { identity, model, ...probes };
}

async function openbotProbe(target) {
  const env = process.env;
  const options = { redirect: "error", signal: AbortSignal.timeout(5000) };
  const token = env.MANAGED_AGENT_TOKEN;
  const headers = token ? { "x-openbot-agent-token": token } : {};
  const askMde = "http://mde-mastra.railway.internal:4213";
  const tenant =
    env.TENANT_PACKAGE_DIR === "../examples/mde" &&
    env.MDE_ASK_MDE_AGENT_TYPE === "remote-mastra" &&
    env.PICKED_HARNESS_URL === askMde &&
    env.OPENBOT_PUBLIC_URL?.replace(/\/$/, "") === target.url;
  const health = await fetch(`${askMde}/health`, options);
  const agent = await fetch(`${askMde}/ask-mde/capabilities`, {
    ...options,
    headers,
  });
  return {
    tenant,
    multiuser: env.OPENBOT_SINGLE_USER === "false",
    privateHealth: health.status === 200,
    privateAgent: Boolean(token) && agent.status === 200,
  };
}

async function mastraProbe(expected) {
  const env = process.env;
  const options = { redirect: "error", signal: AbortSignal.timeout(5000) };
  const token = env.MANAGED_AGENT_TOKEN;
  const headers = token ? { "x-openbot-agent-token": token } : {};
  const base = "http://127.0.0.1:4213";
  const health = await fetch(`${base}/health`, options);
  const gatewayHealth = await fetch(
    "http://mde-openbot.railway.internal:3001/health",
    options,
  );
  const agents = await fetch(`${base}/api/agents`, { ...options, headers });
  const roster = agents.ok ? await agents.json() : {};
  const capability = await fetch(`${base}/ask-mde/capabilities`, {
    ...options,
    headers,
  });
  const denied = await fetch(`${base}/ask-mde/capabilities`, options);
  const guidance = capability.ok
    ? (await capability.json()).custom?.["openbot.runGuidance"]?.version === 1
    : false;
  const core = await Bun.file(
    "/app/.mastra/output/node_modules/@mastra/core/package.json",
  ).json();
  return {
    core: core.version === expected.core,
    gateway:
      env.OPENAI_BASE_URL ===
        "http://mde-openbot.railway.internal:3001/api/model-provider/v1" &&
      Boolean(env.MODEL_GATEWAY_TOKEN) &&
      env.OPENAI_API_KEY === env.MODEL_GATEWAY_TOKEN,
    gatewayHealth: gatewayHealth.status === 200,
    health: health.status === 200,
    agent:
      env.MDE_ASK_MDE_ENABLED === "true" &&
      agents.status === 200 &&
      Object.keys(roster).join(",") === "ask-mde",
    authorization:
      Boolean(token) && capability.status === 200 && denied.status === 401,
    guidance,
  };
}

function railway(args) {
  try {
    return execFileSync("railway", args, {
      encoding: "utf8",
      timeout: 45000,
      maxBuffer: 262144,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
    });
  } catch {
    // execFile errors may contain stderr/stdout and arguments; never print them.
    throw new CheckFailure(
      "Railway CLI request failed; verify authentication, target, SSH and network",
    );
  }
}

function createRailwayIo(target) {
  const scope = (role) => [
    "--project",
    target.project,
    "--environment",
    target.environment,
    "--service",
    target[role],
  ];
  return {
    async deployment(role) {
      return JSON.parse(
        railway([
          "deployment",
          "list",
          ...scope(role),
          "--limit",
          "1",
          "--json",
        ]),
      );
    },
    async probe(role, id, expected) {
      // All interpolated parameters are validated UUIDs, commit, HTTPS origin,
      // and reviewed model/version strings. The remote program is repository code.
      const code = `${openbotProbe.toString()}\n${mastraProbe.toString()}\n(${runtimeProbe.toString()})(${JSON.stringify(role)},${JSON.stringify(target)},${JSON.stringify(expected)},${JSON.stringify(id)}).then(result => console.log("MDE_CHECK:"+JSON.stringify(result))).catch(() => { console.log("MDE_CHECK:{}"); process.exitCode=1; })`;
      const lines = railway(["ssh", ...scope(role), "--", "bun", "-e", code])
        .split(/\r?\n/)
        .filter((line) => line.startsWith("MDE_CHECK:"));
      requireCheck(lines.length === 1, `${role} runtime evidence unavailable`);
      return JSON.parse(lines[0].slice("MDE_CHECK:".length));
    },
    async publicHealth() {
      const response = await fetch(`${target.url}/health`, {
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      return response.status === 200 && (await response.json()).status === "ok";
    },
    report: (message) => console.log(message),
  };
}

async function main() {
  const target = parseTarget(process.argv.slice(2));
  const { model } = parse(
    await Bun.file(
      new URL("../examples/mde/model.yaml", import.meta.url),
    ).text(),
  );
  const manifest = await Bun.file(
    new URL("../agent-mastra/package.json", import.meta.url),
  ).json();
  const expected = {
    provider: model?.provider,
    model: model?.default_model,
    core: manifest.dependencies?.["@mastra/core"],
  };
  requireCheck(
    expected.provider === "openai" &&
      /^[a-zA-Z0-9._-]+$/.test(expected.model ?? "") &&
      /^\d+\.\d+\.\d+$/.test(expected.core ?? ""),
    "Invalid reviewed tenant model or Core pin",
  );
  await verifyDeployment(target, expected, createRailwayIo(target));
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(
      `FAIL: ${error instanceof CheckFailure ? error.message : "Invalid input or unavailable verification evidence; check CLI access and endpoint configuration"}`,
    );
    process.exitCode = 1;
  }
}
