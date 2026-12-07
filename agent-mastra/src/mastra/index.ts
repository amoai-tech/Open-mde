/**
 * Mastra as a Bot.
 *
 * Mastra brings its own HTTP server, so unlike the Python harnesses this one is not a FastAPI app
 * with a route bolted on: it is a plain Mastra server, and that is the whole point. Mastra already
 * serves its agents over its own API, and OpenBot dials that API through `@ag-ui/mastra`, the bridge
 * Mastra and AG-UI maintain between them. See `remoteTransport` in server/src/copilot.ts.
 *
 * SO THERE IS NO AG-UI ROUTE HERE, deliberately. An earlier version mounted `registerCopilotKit`
 * from `@ag-ui/mastra/copilotkit`, which serves the CopilotKit Runtime protocol rather than AG-UI:
 * a different wire format that answers a run with a complaint about a missing `method` field. The
 * translation belongs on OpenBot's side, in one place, where every remote Bot is governed the same
 * way — not in each harness.
 */
import "./provider-env";
import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import type { ToolsInput } from "@mastra/core/agent";
import { Agent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { registerApiRoute } from "@mastra/core/server";
import { listenPort } from "../../../shared/listen-port";
import { passFetch, RunPass } from "../../../shared/model-pass";
import {
  apiKeyOrPlaceholder,
  botSettings,
  providerSpec,
  requiresResponsesApi,
} from "../../../shared/model-providers";
import { verifiedRun } from "./actor";
import { signingFetch } from "./gemini-signatures";
import { mdeRentalTools } from "./mde-tools";
import {
  isPrivateWorkflowRoute,
  openPrivateWorkflowStorage,
} from "./private-workflow-storage";
import { progressReminder } from "./progress-reminder";
import { withPromptCache } from "./prompt-cache";
import { withDefaultToolCallIndexes } from "./tool-call-index";
import { verifyRunAssertion } from "./verify-run";

/** The providers this Bot can drive: the ones whose SDK modules it loads below. */
const SUPPORTED_PROVIDERS = new Set(["openai", "anthropic"]);

/**
 * The model this Bot answers with, read from the spec file rather than remembered in this file.
 *
 * `shared/model-providers.json` holds this Bot's `bots.agent-mastra` row and the provider facts
 * around it; `BOT_PROVIDER` and `BOT_MODEL` still win over both, as they always have. The file
 * says which providers exist; this file still decides which of them it can drive, because only two
 * SDK modules are loaded here. Both halves refuse at startup: a provider the file has not heard of,
 * and one it has that this harness has no module for, used to fall through to the OpenAI branch
 * below and answer with a model the deployment never chose.
 */
async function buildModel(runPass?: RunPass) {
  const settings = botSettings("agent-mastra");
  const providerName = settings.provider;
  const spec = providerSpec(providerName);
  if (!spec) {
    // What to use is what this harness answers on, which is narrower than the registry.
    throw new Error(
      `BOT_PROVIDER=${providerName} is not one this Bot knows. Use ${[...SUPPORTED_PROVIDERS].join(" or ")}.`,
    );
  }
  if (!SUPPORTED_PROVIDERS.has(spec.id)) {
    throw new Error(
      `BOT_PROVIDER=${providerName} names ${spec.label}, and this Bot loads no ${spec.label} module. It answers on OpenAI and Anthropic only.`,
    );
  }
  const model = settings.model;
  const baseVariable = spec.baseUrlVariable;
  const baseURL = process.env[baseVariable]?.trim();
  // Provider modules create default clients at import, which reject Compose's empty overrides.
  if (!baseURL) delete process.env[baseVariable];

  // The run's own gateway pass, only where the address is OpenBot's model gateway. Its fetch sends
  // each call on the run's newest pass, and renews it once when the gateway says it ran out
  // (shared/model-pass.ts).
  const pass =
    runPass && baseURL && onTheGateway(baseURL) ? runPass : undefined;
  const key = pass?.token;
  const passing = pass ? passFetch(pass) : undefined;

  if (spec.id === "anthropic") {
    const { createAnthropic } = await import("@ai-sdk/anthropic");
    // Other harnesses accept an Anthropic origin; AI SDK expects the /v1 API prefix.
    const origin = (baseURL || "https://api.anthropic.com").replace(/\/+$/, "");
    // Each step reads the prefix the step before it wrote from Anthropic's prompt cache
    // (prompt-cache.ts).
    return withPromptCache(
      createAnthropic({
        baseURL: origin.endsWith("/v1") ? origin : `${origin}/v1`,
        ...(key ? { apiKey: key } : {}),
        ...(passing ? { fetch: passing } : {}),
      })(model),
      origin,
    );
  }
  const { createOpenAI } = await import("@ai-sdk/openai");
  const compatible =
    Boolean(baseURL) &&
    baseURL?.replace(/\/+$/, "") !== "https://api.openai.com/v1";
  // The native gateway serves both APIs. Select the Responses route for models
  // that require it, without assuming that arbitrary compatible endpoints do.
  const useChat =
    compatible &&
    !(baseURL && onTheGateway(baseURL) && requiresResponsesApi(model));
  const openai = createOpenAI({
    baseURL: baseURL || "https://api.openai.com/v1",
    apiKey:
      key ??
      (compatible
        ? apiKeyOrPlaceholder(process.env[spec.keyVariable])
        : undefined),
    // A compatible address may stream tool calls without the index the SDK requires
    // (tool-call-index.ts), and may serve Gemini, which refuses a handed-back call without its
    // thought signature (gemini-signatures.ts). OpenAI's own Responses path needs neither. The
    // run's pass is the innermost, so a call sent again after a renewal is the signed one.
    ...(useChat
      ? { fetch: withDefaultToolCallIndexes(signingFetch(passing)) }
      : passing
        ? { fetch: passing }
        : {}),
  });
  // Preserve Chat Completions on other compatible endpoints and Gemini routes.
  return useChat ? openai.chat(model) : openai(model);
}
const port = listenPort(process.env.PORT, 4213);
if (!port.ok) throw new Error(port.reason);

export const openbotBaseInstructions =
  "Answer the question you are asked, briefly and correctly.";

const RUN_GUIDANCE_DESCRIPTIONS = [
  "OpenBot standing role",
  "OpenBot granted tools guidance",
] as const;
const RUN_GUIDANCE_CAPABILITIES = {
  custom: { "openbot.runGuidance": { version: 1 } },
} as const;

type OpenBotInstructionArgs = {
  requestContext?: {
    get(key: string): unknown;
  };
};

function agUiContextEntries(
  requestContext?: OpenBotInstructionArgs["requestContext"],
) {
  const agUi = requestContext?.get("ag-ui");
  if (
    typeof agUi !== "object" ||
    agUi === null ||
    !("context" in agUi) ||
    !Array.isArray(agUi.context)
  ) {
    return [];
  }
  return agUi.context;
}

type ContextEntry = { description: string; value: string };

function isContextEntry(entry: unknown): entry is ContextEntry {
  return (
    typeof entry === "object" &&
    entry !== null &&
    "description" in entry &&
    typeof entry.description === "string" &&
    "value" in entry &&
    typeof entry.value === "string"
  );
}

/**
 * What the model is told: the base line, OpenBot's four model-visible entries in a fixed order,
 * then whatever the calling surface sent, as `description: value`.
 * Role and tool guidance come from this request only. Blank or duplicate entries add no guidance.
 *
 * Every other `OpenBot …` entry is for this process, not the model: the Bot id, the deployment's
 * tool list, and the signed run assertion, which is a credential. The server keeps callers out of
 * that namespace (`RESERVED_MASTRA_CONTEXT_DESCRIPTIONS` in server/src/copilot.ts), so the prefix
 * is a safe line to draw. `OpenBot personal memory` is for the model, but as untrusted data, not
 * as an instruction: the server sends the same records as a quoted conversation row
 * (`quotedConversationRow` in server/src/copilot.ts), so it stays out of here too. Caller context
 * used to be dropped here altogether, although the server forwards it and every other harness puts
 * it in front of the model.
 */
export function buildOpenBotInstructions({
  requestContext,
}: OpenBotInstructionArgs = {}) {
  const contextEntries =
    agUiContextEntries(requestContext).filter(isContextEntry);
  const guidance = RUN_GUIDANCE_DESCRIPTIONS.flatMap((description) => {
    const matches = contextEntries.filter(
      (entry) => entry.description === description,
    );
    if (matches.length > 1) {
      console.warn(
        `Ignoring duplicate OpenBot run guidance entry: ${description}`,
      );
      return [];
    }
    const value = matches[0]?.value.trim();
    return value ? [value] : [];
  });
  const nonBlankContext = contextEntries.filter((entry) => entry.value.trim());
  const learnedSkills = nonBlankContext
    .filter((entry) => entry.description === "OpenBot learned skills")
    .map((entry) => entry.value.trim());
  // Who the person is, which every Bot is told so it calls them "you" (`PERSON_CONTEXT`).
  const person = nonBlankContext
    .filter((entry) => entry.description === "OpenBot person")
    .map((entry) => entry.value.trim());
  const callerInstructions = nonBlankContext
    .filter((entry) => !entry.description.startsWith("OpenBot "))
    .map((entry) =>
      entry.description.trim()
        ? `${entry.description.trim()}: ${entry.value.trim()}`
        : entry.value.trim(),
    );

  const instructions = [
    ...guidance,
    ...learnedSkills,
    ...person,
    ...callerInstructions,
  ];
  if (instructions.length === 0) return openbotBaseInstructions;
  return [openbotBaseInstructions, ...instructions].join("\n\n");
}

/** OpenBot's model gateway: its OpenAI and Anthropic wires are under this path on the server. */
const GATEWAY_PATH = "/api/model-provider/";

function onTheGateway(baseURL: string): boolean {
  try {
    return `${new URL(baseURL.trim()).pathname.replace(/\/+$/, "")}/`.includes(
      GATEWAY_PATH,
    );
  } catch {
    return false;
  }
}

/**
 * The run's own gateway token, in its organization, which the server sends a harness it runs as
 * the `OpenBot model route` context entry: `{"via": "openai" | "anthropic", "token": ...}`.
 *
 * One harness serves every organization of an OpenBot, and the key in its environment is the
 * deployment's gateway token, which names one organization. A run with none keeps that key.
 */
export function runKeyFrom(
  requestContext?: OpenBotInstructionArgs["requestContext"],
): string | undefined {
  return runRouteFrom(requestContext)?.token;
}

/**
 * The route's pass and, when the server sent one, the credential that renews it (`"refresh"`).
 */
function runRouteFrom(
  requestContext?: OpenBotInstructionArgs["requestContext"],
): { token: string; refresh: string } | undefined {
  const entry = agUiContextEntries(requestContext).find(
    (candidate): candidate is ContextEntry =>
      isContextEntry(candidate) &&
      candidate.description === "OpenBot model route" &&
      candidate.value.trim().length > 0,
  );
  if (!entry) return undefined;
  try {
    const route = JSON.parse(entry.value) as {
      via?: unknown;
      token?: unknown;
      refresh?: unknown;
    };
    if (route.via !== "openai" && route.via !== "anthropic") return undefined;
    if (typeof route.token !== "string" || !route.token.trim())
      return undefined;
    return {
      token: route.token.trim(),
      refresh: typeof route.refresh === "string" ? route.refresh.trim() : "",
    };
  } catch {
    return undefined;
  }
}

/**
 * Keep renewal state with Mastra's request context, not a client-supplied run ID.
 * The pinned Mastra core (1.87.0) resolves models with the supplied context and
 * prepares the model for the execution. The real tool-loop regression in
 * index.test.ts verifies one renewal and reuse of the fresh pass on the next
 * model step; the concurrency tests cover simultaneous calls sharing a context.
 * A separate native request gets its own context/pass. Recheck on core upgrades.
 */
const runPasses = new WeakMap<object, RunPass>();

function runPassFrom(
  requestContext?: OpenBotInstructionArgs["requestContext"],
): RunPass | undefined {
  const route = runRouteFrom(requestContext);
  if (!route || !requestContext) return undefined;
  let pass = runPasses.get(requestContext);
  if (!pass) {
    // The renewal carries this engine's own secret; an engine without one does not renew.
    pass = new RunPass(
      route.token,
      route.refresh,
      process.env.MANAGED_AGENT_TOKEN ?? "",
    );
    runPasses.set(requestContext, pass);
  }
  return pass;
}

// Built at start, so a provider this Bot cannot drive is refused before it serves anything.
const deploymentModel = await buildModel();

function managedAgent(
  id: string,
  tenantInstructions?: string,
  tools?: ToolsInput,
) {
  return new Agent({
    id,
    name: id,
    // The generic Bot keeps no business tools. The tenant Bot receives only the reviewed rentals.
    ...(tools ? { tools } : {}),
    instructions: tenantInstructions
      ? (args) =>
          [tenantInstructions, buildOpenBotInstructions(args)].join("\n\n")
      : buildOpenBotInstructions,
    // A run that brought its own gateway token answers on a model that calls with it.
    model: async ({ requestContext }) => {
      const pass = runPassFrom(requestContext);
      return pass ? buildModel(pass) : deploymentModel;
    },
    // A line now and then on a long job (progress-reminder.ts). An error processor, so the hook that
    // adds the reminder to a model call also sees that call refused; Mastra keeps its own stability
    // error processors alongside it.
    errorProcessors: [progressReminder],
    // Mastra's own cap once error processors are configured, said here so it is not a warning.
    maxProcessorRetries: 3,
  });
}

// The dedicated MDE deployment may register its versioned tenant agent beside the generic harness.
// Select it by the native remote agent ID, never by user text or caller-supplied context.
// The tenant file is operator-controlled; instructions do not grant business tools.
type MdePackageFailure =
  | "missing_file"
  | "unreadable_file"
  | "invalid_yaml"
  | "invalid_agents"
  | "invalid_prompt";

class MdePackageError extends Error {
  constructor(readonly reason: MdePackageFailure) {
    super(`Ask MDE registration failed: ${reason}`);
  }
}

function mdeTenantPrompt(): string {
  // Resolve from the module, not the working directory. Mastra starts its built
  // entry in .mastra/output; source checkout and packaged layout are relocatable.
  const bundled =
    basename(import.meta.dir) === "output" &&
    basename(dirname(import.meta.dir)) === ".mastra";
  const path = resolve(
    import.meta.dir,
    bundled
      ? "../../examples/mde/agents.yaml"
      : "../../../examples/mde/agents.yaml",
  );
  let contents: string;
  try {
    contents = readFileSync(path, "utf8");
  } catch (error) {
    const code =
      error instanceof Error && "code" in error ? error.code : undefined;
    throw new MdePackageError(
      code === "ENOENT" ? "missing_file" : "unreadable_file",
    );
  }
  let data: unknown;
  try {
    data = Bun.YAML.parse(contents);
  } catch {
    // YAML parser messages may quote the source. Never expose them.
    throw new MdePackageError("invalid_yaml");
  }
  if (
    !data ||
    typeof data !== "object" ||
    !("agents" in data) ||
    !Array.isArray(data.agents)
  ) {
    throw new MdePackageError("invalid_agents");
  }
  const matches = data.agents.filter(
    (agent: unknown) =>
      !!agent &&
      typeof agent === "object" &&
      "id" in agent &&
      agent.id === "ask-mde",
  );
  const prompt: unknown = matches[0]?.system_prompt;
  if (matches.length !== 1 || typeof prompt !== "string" || !prompt.trim()) {
    throw new MdePackageError("invalid_prompt");
  }
  return prompt.trim();
}

const agents: Record<string, Agent> = {};
if (process.env.MDE_ASK_MDE_ENABLED === "true") {
  // Mastra's own /health is registered ahead of custom routes and middleware.
  // Refuse startup if an explicitly enabled tenant cannot register. Disabled
  // mode does not load the tenant; the stock OpenBot agent stays available.
  //
  // A native Mastra connection is a server that runs exactly one agent: OpenBot
  // refuses a server that lists two ("It runs 2 agents. OpenBot connects to a
  // Mastra server that runs one."). The MDE deployment therefore serves Ask MDE
  // only; the stock harness, with its `openbot` agent, is the other mode.
  //
  // The four rental tools are typed service calls over the business database. The two
  // identity-bearing ones fail closed until OpenBot forwards a verified per-run actor; the
  // tool inputs carry no actor and the harness never mints from model output.
  agents["ask-mde"] = managedAgent(
    "ask-mde",
    mdeTenantPrompt(),
    mdeRentalTools,
  );
} else {
  agents.openbot = managedAgent("openbot");
}

/**
 * OpenBot's server token, compared without leaking length through timing.
 *
 * A picked harness gets `x-openbot-agent-token`; a Bot configured with a custom AG-UI or Mastra
 * endpoint is given the deployment key and sends it as `Authorization: Bearer`. Both carry the same
 * `MANAGED_AGENT_TOKEN`, so accept either and never an absent or different one.
 */
function carriesTheServerToken(request: Request): boolean {
  const expected = (process.env.MANAGED_AGENT_TOKEN ?? "").trim();
  // Unset means unconfigured, not open.
  if (!expected) return false;
  const authorization = (request.headers.get("authorization") ?? "").trim();
  const bearer = authorization.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim()
    : "";
  const harness = (request.headers.get("x-openbot-agent-token") ?? "").trim();
  // Both comparisons always run, so a matching harness header is not measurably faster than a
  // matching Bearer header.
  const harnessOk = timingSafeEqual(harness, expected);
  const bearerOk = timingSafeEqual(bearer, expected);
  return harnessOk || bearerOk;
}

function timingSafeEqual(offered: string, expected: string): boolean {
  // Fold the length difference into the accumulator and compare the common prefix, so the work
  // does not reveal how long the expected token is.
  const length = Math.min(offered.length, expected.length);
  let difference = offered.length ^ expected.length;
  for (let index = 0; index < length; index += 1) {
    difference |= offered.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return difference === 0;
}

const privateWorkflowStorage = await openPrivateWorkflowStorage();

export const mastra = new Mastra({
  agents,
  ...(privateWorkflowStorage
    ? {
        storage: privateWorkflowStorage.storage,
        recovery: { workflows: "off", durableAgents: "off" } as const,
      }
    : {}),
  server: {
    port: port.port,
    host: "0.0.0.0",
    middleware: [
      // Everything but `/health`, which Compose polls before any token exists.
      async (context, next) => {
        const pathname = new URL(context.req.url).pathname;
        if (pathname === "/health" && context.req.method === "GET") {
          return next();
        }
        if (!carriesTheServerToken(context.req.raw)) {
          return context.json({ error: "unauthorised" }, 401);
        }
        if (
          privateWorkflowStorage &&
          isPrivateWorkflowRoute(pathname, context.req.method)
        ) {
          return context.json({ error: "actor_required" }, 403);
        }
        // Every native run carries one signed assertion. Verify it before the route reads the
        // body, then bind the verified run to the tools through AsyncLocalStorage.
        if (
          process.env.MDE_ASK_MDE_ENABLED === "true" &&
          context.req.method === "POST" &&
          pathname.startsWith("/api/agents/ask-mde/")
        ) {
          const body = await context.req.raw
            .clone()
            .json()
            .catch(() => null);
          const agUi = body?.requestContext?.["ag-ui"];
          const entries = Array.isArray(agUi?.context) ? agUi.context : [];
          const valuesFor = (description: string) =>
            entries
              .filter(
                (item: unknown) =>
                  item &&
                  typeof item === "object" &&
                  "description" in item &&
                  item.description === description &&
                  "value" in item &&
                  typeof item.value === "string",
              )
              .map((item: { value: string }) => item.value);
          const assertionValues = valuesFor("OpenBot signed run assertion");
          const botValues = valuesFor("OpenBot Bot id");
          // Duplicate or conflicting identity context is refused, not silently resolved by order.
          if (
            new Set(assertionValues).size > 1 ||
            new Set(botValues).size > 1
          ) {
            return context.json({ error: "unverified_actor" }, 401);
          }
          const entry = assertionValues[0]
            ? { value: assertionValues[0] }
            : undefined;
          const botEntry = botValues[0] ? { value: botValues[0] } : undefined;
          const run =
            body?.forwardedProps?.openbotRun ??
            agUi?.forwardedProps?.openbotRun ??
            entry?.value;
          if (typeof run !== "string" || !botEntry?.value) {
            return context.json({ error: "unverified_actor" }, 401);
          }
          if (typeof run === "string") {
            const thread =
              (typeof agUi?.threadId === "string" && agUi.threadId) ||
              (typeof body?.memory?.threadId === "string" &&
                body.memory.threadId) ||
              "";
            if (!thread || typeof botEntry?.value !== "string") {
              return context.json({ error: "unverified_actor" }, 401);
            }
            const allowed = new Set(
              (process.env.MDE_ALLOWED_BOT_IDS ?? "")
                .split(",")
                .map((value) => value.trim())
                .filter(Boolean),
            );
            if (allowed.size === 0 || !allowed.has(botEntry.value)) {
              return context.json({ error: "unverified_actor" }, 401);
            }
            const options = {
              expectedBotId: botEntry.value,
              expectedThreadId: thread,
              maxTtlMs: 600_000,
              requirePerson: true,
            };
            const rawKey = (process.env.MDE_RUN_ASSERTION_KEY ?? "").trim();
            const derived = Buffer.from(rawKey, "base64");
            const canonical =
              derived.length === 32 && derived.toString("base64") === rawKey;
            const claims = canonical
              ? verifyRunAssertion(run, derived, options)
              : null;
            if (
              claims &&
              typeof body?.runId === "string" &&
              body.runId === claims.runId
            ) {
              return verifiedRun.run(claims, next);
            }
            console.warn("MDE run assertion rejected");
            return context.json({ error: "unverified_actor" }, 401);
          }
        }
        return next();
      },
    ],
    apiRoutes: [
      registerApiRoute("/health", {
        method: "GET",
        handler: async (context) =>
          context.json({ ok: true, harness: "mastra" }),
      }),
      // Native Mastra discovery uses a per-agent route outside the built-in `/api` namespace.
      ...Object.values(agents).map((agent) =>
        registerApiRoute(`/${encodeURIComponent(agent.id)}/capabilities`, {
          method: "GET",
          requiresAuth: true,
          handler: async (context) => context.json(RUN_GUIDANCE_CAPABILITIES),
        }),
      ),
    ],
  },
});
