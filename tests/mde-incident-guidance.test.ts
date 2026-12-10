import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

function readPrompt() {
  const parsed = parse(
    readFileSync(join(import.meta.dir, "../examples/mde/agents.yaml"), "utf8"),
  );
  const agents = parsed?.agents;
  if (!Array.isArray(agents) || agents.length === 0)
    throw new Error("agents.yaml must define a non-empty agents array");
  const matches = agents.filter(
    (agent) => agent?.id === "ask-mde" && agent?.name === "Ask MDE",
  );
  if (matches.length !== 1)
    throw new Error("agents.yaml must define exactly one Ask MDE agent");
  const prompt = matches[0].system_prompt;
  if (typeof prompt !== "string")
    throw new Error("Ask MDE system_prompt must be a string");
  return prompt;
}

test("rental discovery preserves original source units and availability", () => {
  const prompt = readPrompt();
  for (const instruction of [
    "Search connected MDE rental inventory first",
    "consume all available parts of a split search result",
    "direct original listing URL",
    "original currency and rental period",
    "convert square feet to square meters only when the source unit is known",
    "clarify past move-in dates",
    "show fewer results rather than inventing matches",
  ]) {
    expect(prompt).toContain(instruction);
  }
});

test("zero-operation read-only drawing has bounded recovery without duplicate answers", () => {
  const prompt = readPrompt();
  for (const instruction of [
    "Missing trusted photos do not prevent EntityCards",
    "applied: 0",
    "calls: 0 and no rejected operations",
    "retry only the read-only drawing once",
    "fresh surface ID if no surface was created",
    "Do not repeat the search or any business action",
    "do not repeat the table as Markdown",
  ]) {
    expect(prompt).toContain(instruction);
  }
});
