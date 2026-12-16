import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

const directory = join(import.meta.dir, "..", "examples", "mde");
const read = (file: string) => readFileSync(join(directory, file), "utf8");
// Mirror the documented native package interpolation for these settings.
const agentsFor = (env: Record<string, string> = {}) =>
  parse(
    read("agents.yaml").replace(
      /\$\{([A-Z_]+):-([^}]*)\}/g,
      (_match, name: string, fallback: string) => env[name] || fallback,
    ),
  ).agents;
const slugs = [
  "rentals",
  "compare",
  "viewing",
  "events",
  "restaurants",
  "explore",
  "trip",
  "investment",
  "venues",
  "bookings",
];

test("MDE seeds exactly one branded Bot and ten linked unique skills", () => {
  expect(parse(read("brand.yaml")).tenant).toEqual({
    id: "mde",
    product_name: "MDE AI",
  });
  const agents = agentsFor();
  const { skills } = parse(read("skills.yaml"));
  expect(agents).toHaveLength(1);
  expect(agents[0]).toMatchObject({
    id: "ask-mde",
    name: "Ask MDE",
    type: "built-in",
    role_description:
      "Discover and manage apartments, events, restaurants, local experiences and bookings.",
  });
  expect(agents[0].system_prompt).not.toBe(agents[0].role_description);
  expect([...agents[0].skills].sort()).toEqual([...slugs].sort());
  expect(skills.map((skill: { slug: string }) => skill.slug).sort()).toEqual(
    [...slugs].sort(),
  );
});

test("native Mastra opt-in retains the same Ask MDE identity, guidance and skills", () => {
  const [baseline] = agentsFor();
  const endpoint = "http://mde-mastra.railway.internal:4213";
  const remote = agentsFor({
    MDE_ASK_MDE_AGENT_TYPE: "remote-mastra",
    PICKED_HARNESS_URL: endpoint,
  });
  expect(remote).toHaveLength(1);
  expect(remote[0]).toMatchObject({
    id: baseline.id,
    name: baseline.name,
    type: "remote-mastra",
    endpoint,
    remote_agent_id: "ask-mde",
    skills: baseline.skills,
    role_description: baseline.role_description,
    system_prompt: baseline.system_prompt,
  });
  expect(remote[0].system_prompt).toContain("Use native render_ui by default");
  expect(remote[0].system_prompt).toContain("Never invent listings");
});

test("MDE package does not declare unconnected business tools or knowledge", () => {
  const { skills } = parse(read("skills.yaml"));
  for (const skill of skills) {
    if (["viewing", "bookings"].includes(skill.slug)) {
      expect(skill.tools).toEqual([]);
    } else {
      for (const tool of skill.tools) {
        expect(["@research/search", "@research/fetch"]).toContain(tool);
      }
    }
  }
  expect(parse(read("channels.yaml"))).toEqual({ channels: [] });
  expect(parse(read("knowledge.yaml"))).toEqual({ sources: [] });
  expect(parse(read("model.yaml")).model).toMatchObject({
    provider: "openai",
    credential_secret_ref: "openai-api-key",
  });
});

test("MDE selects GPT-6 Luna consistently through native deployment settings", () => {
  const model = parse(read("model.yaml")).model;
  expect(model).toMatchObject({
    provider: "openai",
    default_model: "gpt-6-luna",
  });
  expect(read("Dockerfile")).toContain(
    `ENV BOT_PROVIDER=${model.provider} BOT_MODEL=${model.default_model}`,
  );
  expect(read(".env.example")).toContain(
    `BOT_PROVIDER=${model.provider}\nBOT_MODEL=${model.default_model}\n`,
  );
});

test("Railway gateway guidance stays consistent without activating remote tools in local QA", () => {
  const env = read(".env.example");
  const model = parse(read("model.yaml")).model;
  const active = env.split("\n").filter((line) => /^[A-Z_]+=/.test(line));
  expect(active.filter((line) => line.startsWith("BOT_PROVIDER="))).toEqual([
    `BOT_PROVIDER=${model.provider}`,
  ]);
  expect(active.filter((line) => line.startsWith("BOT_MODEL="))).toEqual([
    `BOT_MODEL=${model.default_model}`,
  ]);
  expect(active.filter((line) => line.startsWith("OPENAI_API_KEY="))).toEqual([
    "OPENAI_API_KEY=",
  ]);
  expect(active).toContain("OPENBOT_SINGLE_USER=true");
  expect(
    active.some((line) =>
      /^(OPENAI_BASE_URL|MODEL_GATEWAY_TOKEN|MANAGED_AGENT_TOKEN|PICKED_HARNESS_URL|MDE_ASK_MDE_ENABLED)=/.test(
        line,
      ),
    ),
  ).toBe(false);
  expect(env).toContain(
    "# PICKED_HARNESS_IMAGE=ghcr.io/copilotkit/openbot-agent-mastra",
  );
  expect(env).toContain(
    "# AGENT_ENDPOINT_ALLOWED_HOSTS=mde-mastra.railway.internal:4213",
  );
  expect(env).toContain(
    `# MANAGED_AGENT_TOKEN=\${{mde-openbot.MANAGED_AGENT_TOKEN}}`,
  );
  expect(env).toContain(
    "# PICKED_HARNESS_URL=http://mde-mastra.railway.internal:4213",
  );
  expect(env).toContain(
    "# OPENAI_BASE_URL=http://mde-openbot.railway.internal:3001/api/model-provider/v1",
  );
  expect(env).toContain(
    `# OPENAI_API_KEY=\${{mde-openbot.MODEL_GATEWAY_TOKEN}}`,
  );
  expect(env).toContain(
    `# MODEL_GATEWAY_TOKEN=\${{mde-openbot.MODEL_GATEWAY_TOKEN}}`,
  );
});
test("Ask MDE prefers native visual replies with a text fallback and all ten skill compositions", () => {
  const agents = agentsFor();
  const { skills } = parse(read("skills.yaml"));
  const prompt: string = agents[0].system_prompt;
  expect(prompt).toContain("Use native render_ui by default");
  expect(prompt).toContain(
    "Do not wait for the customer to ask for components",
  );
  expect(prompt).toContain("even for a single recommendation");
  expect(prompt).toContain("Respect an explicit request for text only");
  expect(prompt).toContain("Prefer concise text for simple questions");
  expect(prompt).toMatch(/render_ui is unavailable or rejected/i);
  expect(prompt).toMatch(/source-backed text/i);
  const expected = {
    rentals: ["EntityCard", "Carousel"],
    compare: ["Table"],
    viewing: ["Form", "DateTimeInput"],
    events: ["EntityCard"],
    restaurants: ["EntityCard"],
    explore: ["EntityCard"],
    trip: ["Tabs", "List", "Breakdown"],
    investment: ["Table", "Chart"],
    venues: ["EntityCard", "Table"],
    bookings: ["Table", "Badge"],
  };
  for (const [slug, components] of Object.entries(expected)) {
    const skill = skills.find((entry: { slug: string }) => entry.slug === slug);
    expect(skill).toBeDefined();
    for (const name of components) {
      expect(skill.instructions).toContain(name);
    }
  }
});

test("Ask MDE avoids nonfunctional filters and untrusted inline media", () => {
  const agents = agentsFor();
  const { skills } = parse(read("skills.yaml"));
  const prompt: string = agents[0].system_prompt;
  expect(prompt).toContain("Never embed arbitrary external image URLs");
  expect(prompt).toContain(
    "omit inline images if trusted media is unavailable",
  );
  expect(prompt).toContain(
    "Do not present a search filter as working without a supported Apply action",
  );
  for (const slug of ["rentals", "events"]) {
    const skill = skills.find((entry: { slug: string }) => entry.slug === slug);
    expect(skill.instructions).toContain(
      "Refine with a text follow-up and rerun the connected search",
    );
  }
  for (const slug of [
    "rentals",
    "events",
    "restaurants",
    "explore",
    "trip",
    "venues",
  ]) {
    const skill = skills.find((entry: { slug: string }) => entry.slug === slug);
    expect(skill.instructions).toContain("trusted media");
  }
});

test("MDE image pins upstream and explicitly selects its own tenant", () => {
  const dockerfile = read("Dockerfile");
  expect(dockerfile).toMatch(
    /^FROM ghcr\.io\/copilotkit\/openbot@sha256:[a-f0-9]{64}$/m,
  );
  expect(dockerfile).toContain("COPY examples/mde/ /app/examples/mde/");
  expect(dockerfile).toContain("ENV TENANT_PACKAGE_DIR=../examples/mde");
  expect(dockerfile).toContain("bun run generate:app-config");
  expect(dockerfile).toContain("COPY app/index.html app/artifact-print.html");
  expect(dockerfile).toContain("bun run --filter app build");
  expect(dockerfile).toContain(
    "COPY --from=web-build /src/app/dist/ /app/app/dist/",
  );
});

test("MDE exposes only browser map configuration to the Vite build", () => {
  const dockerfile = read("Dockerfile");
  const stages = [...dockerfile.matchAll(/^FROM\s+[^\r\n]+/gm)];
  expect(stages).toHaveLength(2);
  const [buildStage, runtimeStage] = stages;
  expect(buildStage[0]).toMatch(/ AS web-build$/i);
  expect(runtimeStage[0]).toMatch(
    /^FROM ghcr\.io\/copilotkit\/openbot@sha256:[a-f0-9]{64}$/,
  );
  const build = dockerfile.slice(buildStage.index, runtimeStage.index);
  const runtime = dockerfile.slice(runtimeStage.index);
  const buildIndex = build.indexOf("bun run --filter app build");
  expect(buildIndex).toBeGreaterThanOrEqual(0);
  const frontend = build.slice(0, buildIndex);
  for (const name of ["VITE_GOOGLE_MAPS_API_KEY", "VITE_GOOGLE_MAPS_MAP_ID"]) {
    expect(frontend).toContain(`ARG ${name}\n`);
    expect(frontend).toContain(`ENV ${name}=$${name}\n`);
    expect(runtime).not.toContain(name);
  }
  expect(new Set(build.match(/\w*GOOGLE_MAPS\w*/g) ?? [])).toEqual(
    new Set(["VITE_GOOGLE_MAPS_API_KEY", "VITE_GOOGLE_MAPS_MAP_ID"]),
  );
});

test("MDE requests complete native card operations and checks rejection receipts", () => {
  const [agent] = agentsFor();
  const { skills } = parse(read("skills.yaml"));
  const rentals = skills.find(
    (skill: { slug: string }) => skill.slug === "rentals",
  );
  for (const instruction of [
    "nonempty operations JSON array",
    "Create a populated surface only once",
    "updateComponents or updateDataModel",
    "EntityCard.description must be a string, not an array",
    "never claim cards are visible",
    "Do not retry or",
    "delete surfaces just to hide a warning",
    "explicitly requests retirement",
    "Never reuse a deleted ID or remove interactive forms or receipts",
    "Never retry a viewing, payment, booking, or other transaction merely to repair its visual receipt.",
    "Retrieve the existing transaction result through an authorized read",
  ])
    expect(agent.system_prompt).toContain(instruction);
  expect(rentals.instructions).toContain(
    "EntityCard.description is a single string",
  );
  expect(rentals.instructions).toContain("check rejected operations");
});
