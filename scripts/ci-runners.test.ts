import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// MDE uses available standard GitHub-hosted Linux runners. No organization runner pool is assumed.

const ROOT = join(import.meta.dir, "..");
type Job = {
  "runs-on"?: string;
  if?: string;
  needs?: string[];
  strategy?: { matrix?: Record<string, unknown> };
};
const jobs = (file: string) =>
  (
    Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows", file), "utf8"),
    ) as { jobs: Record<string, Job> }
  ).jobs;

const STANDARD: Record<string, string[]> = {
  "ci.yml": [
    "changes",
    "test-total",
    "verify",
    "static",
    "api",
    "mobile",
    "changed-tests",
    "langgraph-ts",
    "python-harness",
    "python-harness-compose",
  ],
  "desktop.yml": ["core"],
  "contributor-ci.yml": ["yield"],
};

const LARGER: Record<string, string[]> = {
  "ci.yml": [
    "app-browser",
    "app-browser-webkit",
    "app-browser-desktop",
    "test",
    "build",
  ],
  "desktop.yml": ["live"],
};

describe("MDE uses available standard runners", () => {
  for (const [file, ids] of Object.entries(STANDARD))
    for (const id of ids)
      test(`${file}: ${id} runs on a standard runner`, () => {
        expect(jobs(file)[id]?.["runs-on"]).toBe("ubuntu-latest");
      });

  for (const [file, ids] of Object.entries(LARGER))
    for (const id of ids)
      test(`${file}: ${id} uses the standard runner`, () => {
        expect(jobs(file)[id]?.["runs-on"]).toBe("ubuntu-latest");
      });

  test("ci.yml: verify still runs on a cancelled run and waits on every other job", () => {
    const all = jobs("ci.yml");
    expect(all.verify.if).toBe("always()");
    expect([...(all.verify.needs ?? [])].sort()).toEqual(
      Object.keys(all)
        .filter((id) => id !== "verify")
        .sort(),
    );
  });

  // About two macOS runners serve the organization, and every merge group waited on one.
  test("ci.yml: a merge group runs startup on Windows only; a pull request and main run macOS too", () => {
    const matrix = jobs("ci.yml").startup.strategy?.matrix;
    expect(matrix?.os).toEqual(["macos-latest", "windows-latest"]);
    expect(matrix?.exclude).toEqual([
      {
        os: `\${{ github.event_name == 'merge_group' && 'macos-latest' || 'none' }}`,
      },
    ]);
  });
});
