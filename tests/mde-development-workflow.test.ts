import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("MDE workflow documents and templates exist", () => {
  for (const path of [
    "REVIEW.md",
    "docs/development-workflow.md",
    "docs/mde-architecture.md",
    "docs/mde-skills.md",
    "docs/testing/mde-user-journeys.md",
    ...["intent", "spec", "plan", "verification", "adr", "handoff"].map(
      (name) => `docs/templates/${name}.md`,
    ),
  ]) {
    expect(existsSync(join(root, path))).toBe(true);
  }
});

test("MDE documentation local links resolve", () => {
  for (const path of [
    "AGENTS.md",
    "README.md",
    "docs/development-workflow.md",
    "docs/mde-architecture.md",
    "docs/mde-skills.md",
    "REVIEW.md",
  ]) {
    const content =
      path === "README.md"
        ? read(path).split("---\n\n<div align=")[0]
        : read(path);
    for (const match of content.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = match[1].split("#")[0];
      if (!target || /^[a-z]+:/i.test(target)) continue;
      expect(existsSync(resolve(root, dirname(path), target))).toBe(true);
    }
  }
});

test("shared instructions and requirement traceability remain documented", () => {
  expect(read("CLAUDE.md")).toContain("@AGENTS.md");
  expect(read("AGENTS.md")).toContain("docs/api-and-migrations.md");
  expect(read("AGENTS.md")).toContain("12 months");
  expect(read("docs/templates/spec.md")).toContain("REQ-01");
  expect(read("docs/templates/plan.md")).toContain("REQ-01");
  expect(read("docs/templates/verification.md")).toContain("REQ-01");
  expect(read("docs/templates/verification.md")).toContain("Pending");
});

test("MDE scenario and diagram guidance is present", () => {
  expect(read("README.md")).toContain("Planned product ecosystem");
  expect(read("AGENTS.md")).toContain("docs/testing/mde-user-journeys.md");
  const journeys = read("docs/testing/mde-user-journeys.md");
  for (const requirement of ["REQ-03", "SEC-01", "TXN-01", "EVT-02"]) {
    expect(journeys).toContain(requirement);
  }
  expect(read("docs/templates/spec.md")).toContain("Recovery (TXN-01)");
  expect(read("docs/templates/verification.md")).toContain(
    "Scenario evidence matrix",
  );
  for (const path of [
    "docs/mde-architecture.md",
    "docs/testing/mde-user-journeys.md",
    "docs/templates/plan.md",
    "REVIEW.md",
  ]) {
    expect(read(path)).toContain("```mermaid");
  }
});
