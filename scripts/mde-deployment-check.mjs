// Read-only infrastructure verification; run with the repository's pinned Bun.
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { file } from "bun";
import { parse } from "yaml";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fullSha = /^[a-f0-9]{40}$/;
export const EXPECTED_REPO = "amoai-tech/Open-mde";
class CheckFailure extends Error {}
function requireCheck(condition, message) {
  if (!condition) throw new CheckFailure(message);
}

export function parseTarget(args) {
  const options = /** @type {const} */ ({
    project: { type: "string" },
    environment: { type: "string" },
    openbot: { type: "string" },
    mastra: { type: "string" },
    url: { type: "string" },
    sha: { type: "string" },
    "openbot-sha": { type: "string" },
    "mastra-sha": { type: "string" },
    "source-policy-only": { type: "boolean" },
    "runtime-only": { type: "boolean" },
  });
  const { values } = parseArgs({
    args,
    options,
    strict: true,
    allowPositionals: false,
  });
  for (const [name, value] of Object.entries({
    project: values.project,
    environment: values.environment,
    openbot: values.openbot,
    mastra: values.mastra,
  })) {
    requireCheck(uuid.test(value ?? ""), `Invalid or missing --${name} UUID`);
  }
  requireCheck(
    values.openbot !== values.mastra,
    "Use two distinct service UUIDs",
  );
  requireCheck(
    fullSha.test(values.sha ?? ""),
    "Supply the full reviewed Git commit with --sha",
  );
  for (const [flag, value] of [
    ["--openbot-sha", values["openbot-sha"]],
    ["--mastra-sha", values["mastra-sha"]],
  ]) {
    requireCheck(
      value === undefined || fullSha.test(value),
      `Supply a full Git commit with ${flag}`,
    );
  }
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
  requireCheck(
    !(values["source-policy-only"] && values["runtime-only"]),
    "Choose either --source-policy-only or --runtime-only",
  );
  return { ...values, url: url.origin };
}

// A service may run an older revision than --sha only when the operator names
// it with --openbot-sha / --mastra-sha, e.g. after a docs-only skip.
function expectedSha(target, role) {
  return (
    (role === "mastra" ? target["mastra-sha"] : target["openbot-sha"]) ??
    target.sha
  );
}

function latestDeployment(rows, role, sha, reviewed = sha) {
  // Railway lists newest first. A SKIPPED deployment never ran, so it is the
  // only status passed over; BUILDING, FAILED or REMOVED still fail closed, and
  // the running one must match the expected SHA, never an older SUCCESS.
  // https://docs.railway.com/cli/deployment
  const latest = Array.isArray(rows)
    ? rows.find((row) => row?.status !== "SKIPPED")
    : undefined;
  requireCheck(
    latest?.status === "SUCCESS" && uuid.test(latest.id ?? ""),
    `${role} deployment not ready`,
  );
  requireCheck(
    fullSha.test(latest.meta?.commitHash ?? ""),
    `${role} source revision missing or invalid`,
  );
  requireCheck(latest.meta?.commitHash === sha, `${role} revision mismatch`);
  // An older expected revision is only valid when Railway skipped --sha itself.
  requireCheck(
    sha === reviewed ||
      rows
        .slice(0, rows.indexOf(latest))
        .some((row) => row.meta?.commitHash === reviewed),
    `${role} runs an older revision without a skipped deployment of --sha`,
  );
  return latest.id;
}

function serviceId(target, role) {
  return role === "mastra" ? target.mastra : target.openbot;
}

function namedRuntimeChecks(role, result) {
  const common = [
    ["identity", result?.identity],
    ["deploymentIdentity", result?.deploymentIdentity],
    ["revisionIdentity", result?.revisionIdentity],
    ["model", result?.model],
  ];
  const specific =
    role === "mastra"
      ? [
          ["core", result?.core],
          ["gateway", result?.gateway],
          ["gatewayHealth", result?.gatewayHealth],
          ["health", result?.health],
          ["agent", result?.agent],
          ["authorization", result?.authorization],
          ["guidance", result?.guidance],
        ]
      : [
          ["tenant", result?.tenant],
          ["OPENBOT_EDITION", result?.OPENBOT_EDITION],
          [
            "OPENBOT_ORGANIZATION_AUTH_URL",
            result?.OPENBOT_ORGANIZATION_AUTH_URL,
          ],
          ["GOOGLE_OAUTH_CLIENT_ID", result?.GOOGLE_OAUTH_CLIENT_ID],
          ["GOOGLE_OAUTH_CLIENT_SECRET", result?.GOOGLE_OAUTH_CLIENT_SECRET],
          ["BETTER_AUTH_SECRET", result?.BETTER_AUTH_SECRET],
          ["BETTER_AUTH_URL", result?.BETTER_AUTH_URL],
          ["TRUSTED_ORIGINS", result?.TRUSTED_ORIGINS],
          ["INITIAL_ADMIN_EMAILS", result?.INITIAL_ADMIN_EMAILS],
          ["privateHealth", result?.privateHealth],
          ["privateAgent", result?.privateAgent],
        ];
  return [...common, ...specific];
}

function runtimeChecks(role, result) {
  for (const [name, passed] of namedRuntimeChecks(role, result)) {
    const hint =
      name === "core"
        ? "; verify MASTRA_PROJECT_ROOT and .mastra/output/node_modules/@mastra/core/package.json"
        : name === "OPENBOT_ORGANIZATION_AUTH_URL"
          ? "; unset OPENBOT_ORGANIZATION_AUTH_URL for native Google sign-in"
          : "";
    requireCheck(passed === true, `${role} ${name} check failed${hint}`);
  }
}

async function checkedDeployment(target, io, role) {
  const id = latestDeployment(
    await io.deployment(role),
    role,
    expectedSha(target, role),
    target.sha,
  );
  io.report(
    expectedSha(target, role) === target.sha
      ? `${role}: reviewed revision deployed`
      : `${role}: operator-named older revision ${expectedSha(target, role).slice(0, 9)} running; reviewed ${target.sha.slice(0, 9)} was skipped`,
  );
  return id;
}

/** @param {(() => void | Promise<void>) | undefined} [recheckSource] */
export async function verifyDeployment(
  target,
  expected,
  io,
  recheckSource = undefined,
) {
  const mastra = await checkedDeployment(target, io, "mastra");
  const openbot = await checkedDeployment(target, io, "openbot");
  for (const [role, id] of [
    ["mastra", mastra],
    ["openbot", openbot],
  ]) {
    runtimeChecks(role, await io.probe(role, id, expected));
    io.report(`${role}: runtime checks passed`);
  }
  requireCheck(
    (await io.publicHealth()) === true,
    "public health check failed",
  );
  await recheckSource?.();
  for (const [role, id] of [
    ["mastra", mastra],
    ["openbot", openbot],
  ]) {
    requireCheck(
      latestDeployment(
        await io.deployment(role),
        role,
        expectedSha(target, role),
        target.sha,
      ) === id,
      "Deployment changed during verification",
    );
  }
  io.report(
    target["runtime-only"]
      ? "PASS: runtime-only verification for selected instances; source policy not checked; not customer acceptance"
      : "PASS: infrastructure verified for selected instances; not customer acceptance (other replicas, Supabase identity, migrations, RLS, inference and authenticated journeys not verified)",
  );
}

// Only fixed environment-private Railway endpoints or loopback are allowed.
// Railway encrypts private network traffic with WireGuard; public health uses HTTPS.
// https://docs.railway.com/networking/private-networking/how-it-works
// A route name selects a complete repository-owned URL, never a caller URL.
// Unknown names fail before creating a request, including credentials/redirects.
export function privateEndpoint(route) {
  switch (route) {
    case "local-health":
      return "http://127.0.0.1:4213/health";
    case "gateway-health":
      return "http://mde-openbot.railway.internal:3001/health";
    case "local-agents":
      return "http://127.0.0.1:4213/api/agents";
    case "local-capabilities":
      return "http://127.0.0.1:4213/ask-mde/capabilities";
    case "remote-health":
      return "http://mde-mastra.railway.internal:4213/health";
    case "remote-capabilities":
      return "http://mde-mastra.railway.internal:4213/ask-mde/capabilities";
    default:
      return null;
  }
}

async function privateGet(route, token, json = false) {
  const endpoint = privateEndpoint(route);
  if (
    endpoint === null ||
    (token &&
      !["local-agents", "local-capabilities", "remote-capabilities"].includes(
        route,
      ))
  ) {
    return { status: 0, data: null };
  }
  try {
    const response = await fetch(endpoint, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: token ? { "x-openbot-agent-token": token } : {},
    });
    let data = null;
    if (json && response.status === 200) {
      try {
        data = await response.json();
      } catch {
        /* Invalid evidence stays null. */
      }
    }
    return { status: response.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

async function openbotProbe(target) {
  const env = process.env;
  const token = env.MANAGED_AGENT_TOKEN;
  const mastra = "http://mde-mastra.railway.internal:4213";
  const [health, agent] = await Promise.all([
    privateGet("remote-health"),
    privateGet("remote-capabilities", token),
  ]);
  return {
    tenant:
      env.TENANT_PACKAGE_DIR === "../examples/mde" &&
      env.MDE_ASK_MDE_AGENT_TYPE === "remote-mastra" &&
      env.PICKED_HARNESS_URL === mastra &&
      env.PICKED_HARNESS_IMAGE === "ghcr.io/copilotkit/openbot-agent-mastra" &&
      (env.AGENT_ENDPOINT_ALLOWED_HOSTS ?? "")
        .split(",")
        .map((host) => host.trim())
        .includes("mde-mastra.railway.internal:4213") &&
      env.OPENBOT_PUBLIC_URL?.replace(/\/$/, "") === target.url,
    // MDE requires explicit native Google sign-in configuration. Return only
    // named booleans, never credentials, origins or other environment values.
    OPENBOT_EDITION: env.OPENBOT_EDITION !== "personal",
    OPENBOT_ORGANIZATION_AUTH_URL: !env.OPENBOT_ORGANIZATION_AUTH_URL,
    GOOGLE_OAUTH_CLIENT_ID: Boolean(env.GOOGLE_OAUTH_CLIENT_ID?.trim()),
    GOOGLE_OAUTH_CLIENT_SECRET: Boolean(env.GOOGLE_OAUTH_CLIENT_SECRET?.trim()),
    BETTER_AUTH_SECRET: (env.BETTER_AUTH_SECRET?.length ?? 0) >= 32,
    BETTER_AUTH_URL: env.BETTER_AUTH_URL?.replace(/\/$/, "") === target.url,
    TRUSTED_ORIGINS: (env.TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .includes(target.url),
    INITIAL_ADMIN_EMAILS: Boolean(env.INITIAL_ADMIN_EMAILS?.trim()),
    privateHealth: health.status === 200,
    privateAgent: Boolean(token) && agent.status === 200,
  };
}

function bundledCore(expected) {
  // Follow the project root set by the native Mastra Dockerfile.
  const root = process.env.MASTRA_PROJECT_ROOT ?? "/app";
  return Promise.resolve()
    .then(() =>
      globalThis.Bun.file(
        `${root}/.mastra/output/node_modules/@mastra/core/package.json`,
      ).json(),
    )
    .then((manifest) => manifest?.version === expected.core)
    .catch((error) => {
      // Broken probe code must not masquerade as a missing or invalid manifest.
      if (error instanceof ReferenceError || error instanceof TypeError)
        throw error;
      return false;
    });
}

async function mastraProbe(expected) {
  const env = process.env;
  const token = env.MANAGED_AGENT_TOKEN;
  const openbot = "http://mde-openbot.railway.internal:3001";
  const [health, gatewayHealth, agents, capability, denied, core] =
    await Promise.all([
      privateGet("local-health"),
      privateGet("gateway-health"),
      privateGet("local-agents", token, true),
      privateGet("local-capabilities", token, true),
      privateGet("local-capabilities"),
      bundledCore(expected),
    ]);
  return {
    core,
    gateway:
      env.OPENAI_BASE_URL === `${openbot}/api/model-provider/v1` &&
      Boolean(env.MODEL_GATEWAY_TOKEN) &&
      env.OPENAI_API_KEY === env.MODEL_GATEWAY_TOKEN,
    gatewayHealth: gatewayHealth.status === 200,
    health: health.status === 200,
    agent:
      env.MDE_ASK_MDE_ENABLED === "true" &&
      agents.status === 200 &&
      agents.data !== null &&
      typeof agents.data === "object" &&
      Object.keys(agents.data).join(",") === "ask-mde",
    authorization:
      Boolean(token) && capability.status === 200 && denied.status === 401,
    guidance: capability.data?.custom?.["openbot.runGuidance"]?.version === 1,
  };
}

// Only named booleans leave the remote process. No secret or raw response body.
export async function runtimeProbe(role, target, expected, deployment) {
  const env = process.env;
  const identity =
    env.RAILWAY_PROJECT_ID === target.project &&
    env.RAILWAY_ENVIRONMENT_ID === target.environment &&
    env.RAILWAY_SERVICE_ID ===
      (role === "mastra" ? target.mastra : target.openbot);
  const deploymentIdentity = env.RAILWAY_DEPLOYMENT_ID === deployment;
  const revisionIdentity =
    env.RAILWAY_GIT_COMMIT_SHA ===
    ((role === "mastra" ? target["mastra-sha"] : target["openbot-sha"]) ??
      target.sha);
  const model =
    env.BOT_PROVIDER === expected.provider && env.BOT_MODEL === expected.model;
  const probes =
    role === "openbot"
      ? await openbotProbe(target)
      : await mastraProbe(expected);
  return { identity, deploymentIdentity, revisionIdentity, model, ...probes };
}

// A completed probe reports booleans even when a check fails. Unexpected code
// failure is distinct from transport failure; raw exceptions never leave SSH.
export function buildProbeProgram(role, target, expected, deployment) {
  const functions = [
    privateEndpoint,
    privateGet,
    openbotProbe,
    bundledCore,
    mastraProbe,
  ]
    .map((fn) => fn.toString())
    .join("\n");
  const args = [role, target, expected, deployment]
    .map((value) => JSON.stringify(value))
    .join(",");
  return (
    functions +
    "\n(" +
    runtimeProbe.toString() +
    ")(" +
    args +
    ').then(result => console.log("MDE_CHECK:"+JSON.stringify(result))).catch(() => console.log("MDE_CHECK:null"))'
  );
}

export function parseProbeEvidence(output, role) {
  const lines = output
    .split(/\r?\n/)
    .filter((line) => line.startsWith("MDE_CHECK:"));
  requireCheck(lines.length === 1, `${role} runtime evidence unavailable`);
  let result;
  try {
    result = JSON.parse(lines[0].slice("MDE_CHECK:".length));
  } catch {
    throw new CheckFailure(`${role} runtime evidence malformed`);
  }
  requireCheck(
    result !== null && typeof result === "object" && !Array.isArray(result),
    `${role} runtime probe execution failed`,
  );
  const checks = namedRuntimeChecks(role, result);
  requireCheck(
    Object.keys(result).length === checks.length &&
      checks.every(([, value]) => typeof value === "boolean"),
    `${role} runtime evidence malformed`,
  );
  return result;
}

// Only bounded numeric status or known OS error codes are safe to report.
export function railwayFailureHint(error) {
  if (error?.code === "ENOENT") return "CLI executable not found";
  if (error?.code === "ETIMEDOUT") return "CLI request timed out";
  if (error?.code === "EACCES") return "CLI execution permission denied";
  if (
    Number.isInteger(error?.status) &&
    error.status >= 0 &&
    error.status <= 255
  ) {
    return `exit ${error.status}`;
  }
  return "transport error";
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
  } catch (error) {
    // execFile errors may contain stderr/stdout and arguments; never print them.
    throw new CheckFailure(
      `Railway CLI request failed (${railwayFailureHint(error)}); verify authentication, target, SSH and network`,
    );
  }
}

export function parseDeploymentList(output, role) {
  let rows;
  try {
    rows = JSON.parse(output);
  } catch {
    throw new CheckFailure(`${role} Railway deployment JSON invalid`);
  }
  requireCheck(
    Array.isArray(rows),
    `${role} Railway deployment response must be an array`,
  );
  return rows;
}

// The public ServiceSource type exposes only repo/image, not the source pin.
// Read the explicitly scoped EnvironmentConfig scalar and project/trigger
// metadata. The scalar may include secret references; never report raw JSON.
export function verifySourcePolicy(target, output, report) {
  let response;
  try {
    response = JSON.parse(output);
  } catch {
    throw new CheckFailure("Railway source policy JSON invalid");
  }
  requireCheck(
    response?.errors === undefined ||
      (Array.isArray(response.errors) && response.errors.length === 0),
    "Railway source policy API error",
  );
  const data = response?.data;
  const environment = data?.environment;
  requireCheck(
    environment?.id === target.environment &&
      environment?.projectId === target.project,
    "Railway source policy target mismatch or missing evidence",
  );
  let failed = false;
  for (const role of ["mastra", "openbot"]) {
    const id = serviceId(target, role);
    const source = Object.entries(environment.config?.services ?? {}).find(
      ([key]) => key === id,
    )?.[1]?.source;
    const connection = role === "mastra" ? data.mastra : data.openbot;
    const errors = [...sourceErrors(source), ...triggerErrors(connection)];
    if (errors.length) {
      failed = true;
      for (const error of errors) report(`${role} ${error}`);
    } else {
      report(`${role}: source policy passed`);
    }
  }
  requireCheck(!failed, "Railway source policy verification failed");
}

function sourceErrors(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return ["source configuration missing"];
  }
  const errors = [];
  if (source.repo !== EXPECTED_REPO) errors.push("source repository mismatch");
  if (source.branch !== "main") errors.push("source branch must be main");
  if (source.commitSha !== undefined && source.commitSha !== null) {
    errors.push(
      typeof source.commitSha === "string" && fullSha.test(source.commitSha)
        ? "source commit pin present"
        : "source commit pin evidence invalid",
    );
  }
  return errors;
}

function triggerErrors(connection) {
  const edges = connection?.edges;
  if (!Array.isArray(edges) || connection?.pageInfo?.hasNextPage !== false)
    return ["trigger evidence incomplete or ambiguous"];
  if (edges.length === 0)
    return ["trigger evidence missing (absent or not visible)"];
  if (edges.length !== 1) return ["trigger evidence ambiguous"];
  const trigger = edges[0]?.node;
  const errors = [];
  if (trigger?.repository !== EXPECTED_REPO || trigger?.branch !== "main")
    errors.push("trigger repository or branch mismatch");
  if (trigger?.checkSuites === false) errors.push("Wait for CI disabled");
  else if (trigger?.checkSuites !== true)
    errors.push("Wait for CI evidence missing or invalid");
  return errors;
}

function sourcePolicy(target) {
  // Fixed GraphQL document + validated scoped UUID arguments. The environment
  // config scalar can contain variable data; keep it only in process memory.
  // Never log it, query separate variables, or invoke a mutation. Live schema:
  // environment.config, deploymentTriggers and DeploymentTrigger.checkSuites.
  const query =
    "query($e:String!,$p:String!,$o:String!,$m:String!){environment(id:$e){id projectId config} openbot:deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$o,first:2){edges{node{repository branch checkSuites}} pageInfo{hasNextPage}} mastra:deploymentTriggers(projectId:$p,environmentId:$e,serviceId:$m,first:2){edges{node{repository branch checkSuites}} pageInfo{hasNextPage}}}";
  verifySourcePolicy(
    target,
    railway([
      "api",
      query,
      "--raw-var",
      `e=${target.environment}`,
      "--raw-var",
      `p=${target.project}`,
      "--raw-var",
      `o=${target.openbot}`,
      "--raw-var",
      `m=${target.mastra}`,
    ]),
    (message) => console.log(message),
  );
}

function createRailwayIo(target) {
  const scope = (role) => [
    "--project",
    target.project,
    "--environment",
    target.environment,
    "--service",
    serviceId(target, role),
  ];
  return {
    deployment(role) {
      return parseDeploymentList(
        railway([
          "deployment",
          "list",
          ...scope(role),
          "--limit",
          "10",
          "--json",
        ]),
        role,
      );
    },
    probe(role, id, expected) {
      const code = buildProbeProgram(role, target, expected, id);
      return parseProbeEvidence(
        railway(["ssh", ...scope(role), "--", "bun", "-e", code]),
        role,
      );
    },
    async publicHealth() {
      try {
        const response = await fetch(`${target.url}/health`, {
          redirect: "error",
          signal: AbortSignal.timeout(10000),
        });
        return (
          response.status === 200 && (await response.json()).status === "ok"
        );
      } catch {
        return false;
      }
    },
    report: (message) => console.log(message),
  };
}

async function main() {
  const target = parseTarget(process.argv.slice(2));
  if (target["source-policy-only"]) {
    sourcePolicy(target);
    console.log(
      "PASS: source policy verified; runtime and customer acceptance not checked",
    );
    return;
  }
  const { model } = parse(
    await file(new URL("../examples/mde/model.yaml", import.meta.url)).text(),
  );
  const manifest = await file(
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
  await verifyDeployment(
    target,
    expected,
    createRailwayIo(target),
    target["runtime-only"] ? undefined : () => sourcePolicy(target),
  );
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
