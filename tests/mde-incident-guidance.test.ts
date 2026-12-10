import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

const { agents } = parse(
  readFileSync(join(import.meta.dir, "../examples/mde/agents.yaml"), "utf8"),
);
const prompt: string = agents[0].system_prompt;

test("rental discovery preserves original source units and availability", () => {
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
  for (const instruction of [
    "Missing trusted photos do not prevent EntityCards",
    "applied: 0",
    "retry only the read-only drawing once",
    "fresh surface ID if no surface was created",
    "Do not repeat the search or any business action",
    "do not repeat the table as Markdown",
  ]) {
    expect(prompt).toContain(instruction);
  }
});
