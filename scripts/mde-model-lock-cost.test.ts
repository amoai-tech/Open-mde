import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  EXPRESSION,
  evaluate,
  pullRequestContext,
  pullRequestJobs,
  readBudgets,
  truth,
} from "./ci-budget";

const ROOT = join(import.meta.dir, "..");
const MDE = "amoai-tech/Open-mde";
const workflows = join(ROOT, ".github/workflows");
const workflow = Bun.YAML.parse(
  readFileSync(join(workflows, "model-lock.yml"), "utf8"),
) as {
  jobs: Record<
    string,
    {
      if: string;
      steps: { name?: string; run?: string; env?: Record<string, string> }[];
    }
  >;
};

test("MDE pull requests cannot start a paid model lock job, including full-ci", () => {
  expect(
    pullRequestJobs(workflows, MDE, readBudgets(ROOT)).jobs.filter(
      (job) => job.workflow === "Model lock",
    ),
  ).toEqual([]);
  const context = pullRequestContext(MDE);
  for (const job of ["changed", "mde-smoke"]) {
    expect(truth(evaluate(workflow.jobs[job]!.if, context))).toBe(false);
  }
  expect(
    truth(
      evaluate(
        workflow.jobs.changed!.if,
        pullRequestContext("CopilotKit/OpenBot"),
      ),
    ),
  ).toBe(true);
});

test("only an explicit MDE main dispatch can run the scoped paid smoke", () => {
  const gate = workflow.jobs["mde-smoke"]!.if;
  for (const [repository, event, ref, confirmed, expected] of [
    [MDE, "workflow_dispatch", "refs/heads/main", true, true],
    [MDE, "workflow_dispatch", "refs/heads/main", false, false],
    [MDE, "workflow_dispatch", "refs/heads/feature", true, false],
    [MDE, "pull_request", "refs/heads/main", true, false],
    [MDE, "schedule", "refs/heads/main", true, false],
    ["CopilotKit/OpenBot", "workflow_dispatch", "refs/heads/main", true, false],
  ] as const) {
    const context = {
      github: { repository, event_name: event, ref },
      inputs: { confirm_mde_paid: confirmed },
    };
    expect(truth(evaluate(gate, context))).toBe(expected);
    if (repository === MDE)
      expect(truth(evaluate(workflow.jobs.changed!.if, context))).toBe(false);
  }
});

test("the MDE paid step uses only the dedicated secret and rejects absent or failed proof", () => {
  const step = workflow.jobs["mde-smoke"]!.steps.find(
    (s) => s.name === "Run one bounded Mastra model smoke",
  )!;
  const script = step.run!;
  const defaultModel = (
    Bun.YAML.parse(
      readFileSync(join(ROOT, "examples/mde/model.yaml"), "utf8"),
    ) as { model: { default_model: string } }
  ).model.default_model;
  expect(step.env).toEqual({
    OPENAI_API_KEY: `${EXPRESSION} secrets.MDE_MODEL_TEST_OPENAI_API_KEY }}`,
  });
  expect(script).toContain(`--model '^${defaultModel}$'`);
  expect(script).toContain("--harness agent-mastra --provider openai");
  expect(script).toContain("--tags source --concurrency 1 --max-probes 2");
  const dir = mkdtempSync(join(tmpdir(), "mde-paid-model-"));
  try {
    // Execute the actual shell step. A fake runner writes the same artifact shape
    // as model-compat, but never contacts a provider or starts a container.
    const valid = {
      harness: "agent-mastra",
      providerId: "openai",
      tag: "source",
      model: defaultModel,
      status: "pass",
    };
    for (const [key, rows, expected] of [
      ["", [valid], 1],
      ["test-only", [], 1],
      ["test-only", [{ ...valid, status: "fail" }], 1],
      ["test-only", [{ ...valid, model: "gpt-5-pro" }], 1],
      ["test-only", [valid, valid], 1],
      ["test-only", [valid], 0],
    ] as const) {
      const result = Bun.spawnSync(
        [
          "bash",
          "-c",
          `bun() { printf '%s' "$TEST_RESULT" > "$RUNNER_TEMP/mde-model-smoke.json"; }\n${script}`,
        ],
        {
          env: {
            PATH: process.env.PATH,
            RUNNER_TEMP: dir,
            GITHUB_STEP_SUMMARY: join(dir, "summary"),
            OPENAI_API_KEY: key,
            TEST_RESULT: JSON.stringify({ results: rows }),
          },
        },
      );
      expect(result.exitCode === 0).toBe(expected === 0);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
