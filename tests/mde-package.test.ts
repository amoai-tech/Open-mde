import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

const directory = join(import.meta.dir, "..", "examples", "mde");
const read = (file: string) => readFileSync(join(directory, file), "utf8");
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
  const { agents } = parse(read("agents.yaml"));
  const { skills } = parse(read("skills.yaml"));
  expect(agents).toHaveLength(1);
  expect(agents[0]).toMatchObject({
    id: "ask-mde",
    name: "Ask MDE",
    type: "built-in",
  });
  expect([...agents[0].skills].sort()).toEqual([...slugs].sort());
  expect(skills.map((skill: { slug: string }) => skill.slug).sort()).toEqual(
    [...slugs].sort(),
  );
});

test("MDE package does not declare unconnected business tools or knowledge", () => {
  const { skills } = parse(read("skills.yaml"));
  for (const skill of skills) {
    if (["viewing", "bookings"].includes(skill.slug)) {
      expect(skill.tools).toEqual([]);
    } else {
      for (const tool of skill.tools) {
        expect(["exa/web_search_exa", "firecrawl/firecrawl_scrape"]).toContain(
          tool,
        );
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

test("Ask MDE prefers native visual replies with a text fallback and all ten skill compositions", () => {
  const { agents } = parse(read("agents.yaml"));
  const { skills } = parse(read("skills.yaml"));
  const prompt: string = agents[0].system_prompt;
  expect(prompt).toContain("render_ui");
  expect(prompt).toMatch(/simple questions.*text/i);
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
