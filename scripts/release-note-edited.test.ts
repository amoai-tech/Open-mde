import { describe, expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Job, releaseNote, rerunsOnEdit } from "./release-note-edited";

// Editing a pull request's description re-runs CI's failed jobs when its release note check did not
// pass (.github/workflows/release-note-edited.yml). A failing check stops its own run
// (.github/actions/stop-on-failure), and the stop cancels the check's job too, so the check most
// often ends "cancelled", not "failure". Re-running only on "failure" left #2787 red after its
// description was fixed, until someone re-ran the run by hand.

// CI's run 46889202538 on #2787, its first attempt: the jobs as the API reported them, less two
// skipped matrix jobs.
const RUN_46889202538: Job[] = [
  { name: "changes", conclusion: "success" },
  { name: "app (real browser, WebKit) (shard 3 of 3)", conclusion: "success" },
  { name: "app (real browser, WebKit) (shard 1 of 3)", conclusion: "success" },
  { name: "format, lint, types", conclusion: "success" },
  { name: "build", conclusion: "success" },
  { name: "API spec", conclusion: "success" },
  { name: "app (real browser)", conclusion: "success" },
  {
    name: "app (real browser, desktop setup window)",
    conclusion: "success",
  },
  { name: "startup (macos-latest)", conclusion: "success" },
  { name: "startup (windows-latest)", conclusion: "success" },
  { name: "app (real browser, WebKit) (shard 2 of 3)", conclusion: "success" },
  { name: "tests (shard 5 of 5)", conclusion: "success" },
  { name: "tests (shard 4 of 5)", conclusion: "success" },
  { name: "tests (shard 1 of 5)", conclusion: "success" },
  { name: "tests (shard 3 of 5)", conclusion: "success" },
  { name: "tests (shard 2 of 5)", conclusion: "success" },
  { name: "tests (changed files)", conclusion: "skipped" },
  { name: "native types", conclusion: "skipped" },
  { name: "compose config", conclusion: "skipped" },
  { name: "typescript langgraph engine", conclusion: "skipped" },
  { name: "component list", conclusion: "skipped" },
  { name: "tests", conclusion: "success" },
  { name: "release note", conclusion: "cancelled" },
  { name: "verify", conclusion: "failure" },
];

const ROOT = join(import.meta.dir, "..");
const WORKFLOW = ".github/workflows/release-note-edited.yml";

describe("editing the description revalidates a completed release note", () => {
  test("a check its own stop cancelled is re-run: CI's run on #2787", () => {
    expect(releaseNote(RUN_46889202538)).toBe("cancelled");
    expect(rerunsOnEdit(releaseNote(RUN_46889202538))).toBe(true);
  });

  test("a successful, failed or cancelled note is re-run; skipped or absent is not", () => {
    expect(rerunsOnEdit("failure")).toBe(true);
    expect(rerunsOnEdit("cancelled")).toBe(true);
    expect(rerunsOnEdit("success")).toBe(true);
    for (const conclusion of ["skipped", ""])
      expect(rerunsOnEdit(conclusion)).toBe(false);
    // Not in the run at all, or not finished: the API's conclusion is null.
    expect(releaseNote([])).toBe("");
    expect(releaseNote([{ name: "release note", conclusion: null }])).toBe("");
  });

  test("the workflow decides with this script", () => {
    const workflow = Bun.YAML.parse(
      readFileSync(join(ROOT, WORKFLOW), "utf8"),
    ) as {
      jobs: Record<string, { steps: { run?: string; with?: object }[] }>;
    };
    const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);
    expect(
      steps.some(
        (step) =>
          (step.with as { ref?: string } | undefined)?.ref ===
          ["$", "{{ github.event.pull_request.base.sha }}"].join(""),
      ),
    ).toBe(true);
    expect(steps.some((step) => step.run?.includes("gh run rerun"))).toBe(
      false,
    );
    expect(
      steps.some((step) =>
        step.run?.includes("bun scripts/release-note-edited.ts"),
      ),
    ).toBe(true);
    expect(
      steps.some(
        (step) =>
          (step.with as { "sparse-checkout"?: string } | undefined)?.[
            "sparse-checkout"
          ]
            ?.trim()
            .split("\n")
            .sort()
            .join(",") ===
          ["scripts/gh.sh", "scripts/gh.ts", "scripts/release-note-edited.ts"]
            .sort()
            .join(","),
      ),
    ).toBe(true);
  });
});

test("a previously green release note re-runs the exact job and its dependents, not full CI", () => {
  const directory = mkdtempSync(join(tmpdir(), "release-note-edit-"));
  try {
    const fake = join(directory, "gh");
    const log = join(directory, "requests");
    writeFileSync(
      fake,
      [
        "#!/bin/sh",
        'printf "%s\n" "$*" >> "$REQUEST_LOG"',
        'case "$*" in',
        `*actions/workflows/ci.yml/runs*) echo '[{"workflow_runs":[{"id":41,"status":"completed","head_sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","pull_requests":[{"number":8}]},{"id":99,"status":"completed","head_sha":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","pull_requests":[{"number":7}]},{"id":42,"status":"completed","head_sha":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","pull_requests":[{"number":7}]}]}]' ;;`,
        `*actions/runs/42/jobs*) echo '[{"jobs":[{"id":123,"name":"release note","conclusion":"success"},{"id":456,"name":"verify","conclusion":"success"}]}]' ;;`,
        '"api --method POST repos/example/repo/actions/jobs/123/rerun") echo "{}" ;;',
        "*) exit 1 ;;",
        "esac",
        "",
      ].join("\n"),
    );
    chmodSync(fake, 0o755);
    const result = Bun.spawnSync(["bun", "scripts/release-note-edited.ts"], {
      cwd: ROOT,
      env: {
        ...process.env,
        PATH: `${directory}:${process.env.PATH}`,
        REPOSITORY: "example/repo",
        HEAD_SHA: "a".repeat(40),
        PR_NUMBER: "7",
        REQUEST_LOG: log,
      },
      stdout: "pipe",
      stderr: "pipe",
    });
    expect(result.exitCode, result.stderr.toString()).toBe(0);
    const requests = readFileSync(log, "utf8").trim().split("\n");
    expect(requests).toHaveLength(3);
    expect(requests.at(-1)).toBe(
      "api --method POST repos/example/repo/actions/jobs/123/rerun",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
