import { describe, expect, setDefaultTimeout, test } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  budgetsWithLimits,
  failingTests,
  flakyAcrossRuns,
  flakyInRun,
  type Issue,
  type Job,
  keeperOf,
  quiet,
} from "./ci-watch";

setDefaultTimeout(15_000);

/**
 * The rules scripts/ci-watch.ts files issues by, held to real CI output: the jobs of a run of this
 * repository's CI whose WebKit job failed and then passed when re-run (run 45545231902), the log
 * of a failed WebKit job, and the log of a desktop build whose Rust test failed and then passed.
 */

const FIXTURES = join(import.meta.dir, "ci-watch.fixtures");
const rerun = JSON.parse(
  readFileSync(join(FIXTURES, "rerun-jobs.json"), "utf8"),
) as Job[];
const webkitLog = readFileSync(join(FIXTURES, "bun-webkit.log"), "utf8");

describe("a flaky job", () => {
  test("is one that failed and then passed when its run was re-run, never the job that adds the others up", () => {
    expect(flakyInRun(rerun, 2).map((job) => job.name)).toEqual([
      "app (real browser, WebKit)",
    ]);
  });

  test("is returned as its failed attempt, whose log names the test", () => {
    const [job] = flakyInRun(rerun, 2);
    expect(job?.run_attempt).toBe(1);
    expect(job?.conclusion).toBe("failure");
  });

  test("is none in a run that was not re-run", () => {
    const firstAttempt = rerun.filter((job) => job.run_attempt === 1);
    expect(flakyInRun(firstAttempt, 1)).toEqual([]);
  });

  test("is also one that failed in an earlier run of the same commit and passes now", () => {
    const failed = rerun.filter((job) => job.run_attempt === 1);
    const passed = rerun.filter((job) => job.run_attempt === 2);
    expect(flakyAcrossRuns(passed, [failed]).map((job) => job.name)).toEqual([
      "app (real browser, WebKit)",
    ]);
  });
});

describe("the tests a failed job's log names", () => {
  test("are Bun's failed tests, each once, by their full name", () => {
    expect(failingTests(webkitLog)).toEqual([
      "the chat and the audit log's filters while the organization is moved or out of reach > each says the server's sentence calmly, in chromium, 1440, light",
    ]);
  });

  test("are cargo's failed tests in the desktop app's log", () => {
    const log = readFileSync(join(FIXTURES, "cargo-desktop.log"), "utf8");
    expect(failingTests(log)).toEqual([
      "windows::tests::a_probe_that_answers_late_is_reported_slow_with_its_duration",
    ]);
  });

  test("leave out the go a retry adds, as the notes of a run name a test", () => {
    expect(
      failingTests(
        "2026-12-04T10:00:00.0000000Z (fail) a group > a test (attempt 2) [12.00ms]\n",
      ),
    ).toEqual(["a group > a test"]);
  });

  test("are none in a log with no failed test", () => {
    expect(
      failingTests(
        "2026-11-25T04:13:47.5963824Z (pass) Routines on the strip > opened directly [949.74ms]\n",
      ),
    ).toEqual([]);
  });
});

test("text from a log pings nobody and closes no code span", () => {
  expect(quiet("@octocat said `hi`")).toBe("@​octocat said 'hi'");
});

describe("one issue per title", () => {
  // Three runs of CI Watch for the runs of 2 December each found no "CI / verify" issue and each
  // opened one: #2740, #2741 and #2742.
  const title = "CI over budget: CI / verify";
  const issues: Issue[] = [
    { number: 2742, title, state: "open" },
    { number: 2739, title: "CI over budget: CI / native types", state: "open" },
    { number: 2741, title, state: "open" },
    { number: 2740, title, state: "open" },
  ];

  test("every run writes to the oldest issue with the title, so runs that raced settle on one", () => {
    expect(keeperOf(issues, title)?.number).toBe(2740);
    expect(keeperOf(issues.slice(0, 1), title)?.number).toBe(2742);
  });

  test("a closed issue with the title is still the one written to, and reopened", () => {
    expect(
      keeperOf([{ number: 12, title, state: "closed" }, ...issues], title),
    ).toEqual({ number: 12, title, state: "closed" });
  });

  test("no issue with the title is none", () => {
    expect(keeperOf(issues, "CI over budget: CI / build")).toBeUndefined();
  });
});

describe("PR workflow data boundaries", () => {
  test("handles missing workflow directories and rejects symlinked budgets, workflow files, and directories", () => {
    const root = mkdtempSync(join(tmpdir(), "ci-watch-paths-"));
    try {
      const github = join(root, ".github");
      const outside = join(root, "outside");
      mkdirSync(outside);
      writeFileSync(
        join(outside, "ci-budgets.json"),
        JSON.stringify({ limits: {} }),
      );
      symlinkSync(outside, github, "dir");
      expect(() => budgetsWithLimits(root)).toThrow(
        "regular .github directory",
      );
      rmSync(github);
      mkdirSync(github);
      expect(budgetsWithLimits(root)).toBeUndefined();
      const budget = join(github, "ci-budgets.json");
      symlinkSync(join(outside, "ci-budgets.json"), budget);
      expect(() => budgetsWithLimits(root)).toThrow("regular budget file");
      rmSync(budget);
      writeFileSync(budget, JSON.stringify({ limits: {} }));
      const workflows = join(github, "workflows");
      expect(budgetsWithLimits(root)).toBeUndefined();
      symlinkSync(outside, workflows, "dir");
      expect(() => budgetsWithLimits(root)).toThrow(
        "regular workflows directory",
      );
      rmSync(workflows);
      mkdirSync(workflows);
      const workflow = join(workflows, "ci.yml");
      symlinkSync(join(outside, "ci-budgets.json"), workflow);
      expect(() => budgetsWithLimits(root)).toThrow("regular workflow files");
      rmSync(workflow);
      writeFileSync(workflow, "name: CI\n");
      expect(budgetsWithLimits(root)?.limits).toEqual(
        expect.objectContaining({}),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

test("manual and automatic CI watch use only the exact same-repository PR head", () => {
  const workflow = Bun.YAML.parse(
    readFileSync(
      join(import.meta.dir, "../.github/workflows/ci-watch.yml"),
      "utf8",
    ),
  ) as {
    jobs: { watch: { steps: { id?: string; run?: string }[] } };
  };
  const command = workflow.jobs.watch.steps.find(
    (step) => step.id === "watched",
  )?.run;
  expect(command).toBeDefined();
  const root = mkdtempSync(join(tmpdir(), "ci-watch-dispatch-"));
  try {
    const output = join(root, "output");
    const event = join(root, "event");
    const fake = join(root, "gh");
    writeFileSync(
      fake,
      [
        "#!/bin/sh",
        'test "$*" = "api repos/example/repo/actions/runs/42" || exit 9',
        'if [ "$MOCK_FAILURE" = rate ]; then echo "HTTP 429 rate limit" >&2; exit 1; fi',
        'if [ "$MOCK_FAILURE" = forbidden ]; then echo "HTTP 403 forbidden" >&2; exit 1; fi',
        'cat "$MOCK_RUN"',
        "",
      ].join("\n"),
    );
    chmodSync(fake, 0o755);
    const sha = "a".repeat(40);
    for (const [
      eventName,
      repository,
      head,
      runId,
      exit,
      expected,
      failure,
    ] of [
      ["workflow_dispatch", "example/repo", sha, "42", 0, `sha=${sha}\n`],
      ["workflow_run", "example/repo", sha, "", 0, `sha=${sha}\n`],
      ["workflow_dispatch", "fork/repo", sha, "42", 0, ""],
      ["workflow_dispatch", "example/repo", "not-a-sha", "42", 1, ""],
      ["workflow_dispatch", "example/repo", sha, "bad", 1, ""],
      [
        "workflow_dispatch",
        "example/repo",
        sha,
        "42",
        0,
        "deferred=true\n",
        "rate",
      ],
      ["workflow_dispatch", "example/repo", sha, "42", 1, "", "forbidden"],
    ] as const) {
      writeFileSync(output, "");
      const run = {
        event: "pull_request",
        head_repository: { full_name: repository },
        head_sha: head,
      };
      const mock = join(root, "run");
      writeFileSync(mock, JSON.stringify(run));
      writeFileSync(event, JSON.stringify({ workflow_run: run }));
      const result = Bun.spawnSync(["bash", "-c", command ?? ""], {
        env: {
          ...process.env,
          PATH: `${root}:${process.env.PATH}`,
          GITHUB_REPOSITORY: "example/repo",
          GITHUB_EVENT_NAME: eventName,
          GITHUB_EVENT_PATH: event,
          GITHUB_OUTPUT: output,
          RUN_ID: runId,
          MOCK_RUN: mock,
          MOCK_FAILURE: failure ?? "",
          GH_REAL_BIN: fake,
          GH_RESERVE_PERCENT: "0",
        },
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(result.exitCode, result.stderr.toString()).toBe(exit);
      expect(readFileSync(output, "utf8")).toBe(expected);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
