import { describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CACHE_WRITERS,
  type Change,
  CI_RULES,
  DESKTOP_RULES,
  type Deps,
  decide,
  decideMainPush,
  isBunTest,
  isCode,
  isDocs,
  isTestFile,
  type PullRequest,
  PYTHON_HARNESSES,
  SHARDS,
  SUITE_RULE,
} from "./ci-changes";
import type { CiRun } from "./release-ci-gate";

const ROOT = join(import.meta.dir, "..");

/** Every check a full CI run passes, by the job names the Actions API reports. */
const ALL_CI = [...CI_RULES, SUITE_RULE].flatMap((rule) => rule.checks);

const PR: PullRequest = {
  labels: [],
  headRef: "fix/a-thing",
  headRepository: "CopilotKit/OpenBot",
  repository: "CopilotKit/OpenBot",
  head: "c3",
  base: "main",
};

/**
 * A pull request's history: `c3` pushed, `c2` and `c1` its earlier pushes, `m0` the main commit it
 * branched from. `changes[sha]` is what changed from that commit to `c3`.
 */
function deps(options: {
  passed: Record<string, string[]>;
  changes: Record<string, string[]>;
  prChanges?: string[];
  deleted?: string[];
  mentions?: Record<string, string[]>;
  files?: Record<string, string>;
  violations?: string[];
}): Deps {
  return {
    ancestors: () => ["c3", "c2", "c1", "m0"],
    passed: (sha) => new Set(options.passed[sha] ?? []),
    prDiff: () => options.prChanges?.map((path) => ({ path, deleted: false })),
    diff: (from): Change[] =>
      (options.changes[from] ?? []).map((path) => ({
        path,
        deleted: options.deleted?.includes(path) ?? false,
      })),
    mentions: (paths) => [
      ...new Set(paths.flatMap((path) => options.mentions?.[path] ?? [])),
    ],
    read: (path) => options.files?.[path] ?? "",
    releaseViolations: () => options.violations ?? [],
  };
}

const running = (decision: ReturnType<typeof decide>) =>
  Object.entries(decision.run)
    .filter(([, run]) => run)
    .map(([output]) => output)
    .sort();

describe("what a changed file is", () => {
  test("documents, tests and code, on paths from this tree", () => {
    for (const path of [
      "README.md",
      "CHANGELOG.md",
      "docs/ci.md",
      "docs/release/process.md",
      "desktop/TELEMETRY.md",
      ".claude/skills/openbot-copy/SKILL.md",
      ".agents/skills/tasks/SKILL.md",
      ".agents/skills/tasks/references",
      "LICENSE",
    ]) {
      expect(isDocs(path)).toBe(true);
    }
    for (const path of [
      "app/tests/maths-rendering.test.tsx",
      "scripts/release-ci-gate.test.ts",
      "desktop/src/setupLayout.browser.test.ts",
      "agent-mastra/src/receiver.test.ts",
    ]) {
      expect(isBunTest(path)).toBe(true);
      expect(isCode(path)).toBe(false);
    }
    // Node's tests and the harnesses' pytest files are tests, but not the suite's.
    for (const path of [
      "agent-langgraph-ts/src/run.test.ts",
      "agent-crewai/tests/test_provider_boundary.py",
    ]) {
      expect(isBunTest(path)).toBe(false);
      expect(isTestFile(path)).toBe(true);
    }
    for (const path of [
      "app/src/lib/marks.ts",
      "release-policy.json",
      "package.json",
      "bun.lock",
      ".github/workflows/ci.yml",
      "app/tests/preload.ts",
      "app/tests/fixtures/composio-key-apps.json",
      "agent-crewai/src/agent.py",
    ]) {
      expect(isCode(path)).toBe(true);
    }
  });
});

describe("a pull request push", () => {
  test("managed Mastra upgrades require the real Docker startup check", () => {
    for (const path of [
      "agent-mastra/package.json",
      "agent-mastra/bun.lock",
      "agent-mastra/Dockerfile",
      "agent-mastra/src/mastra/provider-env.ts",
      "examples/mde/agents.yaml",
      "renovate.json",
      "scripts/mde-mastra-docker-smoke.sh",
    ]) {
      const decision = decide(
        "ci",
        PR,
        deps({ passed: { c2: ALL_CI }, changes: { c2: [path] } }),
      );
      expect(decision.run.mde_mastra_docker).toBe(true);
    }
  });

  test("identity SQL and adapter changes require the real PostgreSQL check", () => {
    for (const path of [
      "examples/mde/data/identity.ts",
      "supabase/drafts/20261130221355_mde_business_identity.sql",
      "supabase/probes/run_viewing_local.sh",
      "supabase/probes/rental_viewing.sql",
      "tests/mde-profile-postgres.integration.test.ts",
    ]) {
      const decision = decide(
        "ci",
        PR,
        deps({ passed: { c2: ALL_CI }, changes: { c2: [path] } }),
      );
      expect(decision.run.mde_identity_postgres).toBe(true);
    }
  });

  test("one test file changed since a green push runs that test and the lint, nothing else", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: ALL_CI, m0: ALL_CI },
        changes: { c2: ["app/tests/task-line.test.ts"] },
      }),
    );
    expect(running(decision)).toEqual(["partial", "static"]);
    expect(decision.tests).toEqual(["app/tests/task-line.test.ts"]);
  });

  test("a test fixed after a red push runs only that test when the rest passed there", () => {
    // c2 ran only its changed test and that failed; the suite last passed on c1.
    const others = ALL_CI.filter((name) => !SUITE_RULE.checks.includes(name));
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: others, c1: ALL_CI },
        changes: {
          c2: ["app/tests/task-line.test.ts"],
          c1: ["app/tests/task-line.test.ts"],
        },
      }),
    );
    expect(running(decision)).toEqual(["partial", "static"]);
    expect(decision.tests).toEqual(["app/tests/task-line.test.ts"]);
  });

  test("a source change since the suite last passed runs the whole suite", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: {
          c2: ALL_CI.filter((name) => !name.startsWith("tests (")),
          m0: ALL_CI,
        },
        changes: {
          c2: ["app/tests/task-line.test.ts"],
          m0: ["app/src/lib/task-line.ts", "app/tests/task-line.test.ts"],
        },
      }),
    );
    expect(decision.run.suite).toBe(true);
    expect(decision.run.partial).toBe(false);
  });

  test("an app change runs the app's jobs, not the native app, the TypeScript engine or the harnesses", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: ALL_CI },
        changes: { c2: ["app/src/lib/marks.ts"] },
      }),
    );
    expect(running(decision)).toEqual([
      "api",
      "app_browser",
      "build",
      "startup",
      "static",
      "suite",
    ]);
  });

  test("a Recorder change runs the code jobs, not the native app, the TypeScript engine or the harnesses", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: ALL_CI },
        changes: { c2: ["extension/src/background/offscreen-document.ts"] },
      }),
    );
    expect(running(decision)).toEqual([
      "api",
      "app_browser",
      "build",
      "startup",
      "static",
      "suite",
    ]);
  });

  test("docs only run nothing but the tests that name them", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: ALL_CI },
        changes: { c2: ["docs/ci.md", "CHANGELOG.md"] },
        mentions: { "CHANGELOG.md": ["tests/release-policy.test.ts"] },
      }),
    );
    expect(running(decision)).toEqual(["partial"]);
    expect(decision.tests).toEqual(["tests/release-policy.test.ts"]);
  });

  test("a document nothing names runs nothing at all", () => {
    const decision = decide(
      "ci",
      PR,
      deps({ passed: { c2: ALL_CI }, changes: { c2: ["docs/ci.md"] } }),
    );
    expect(running(decision)).toEqual([]);
  });

  test("a job with no commit where it passed runs", () => {
    const decision = decide("ci", PR, deps({ passed: {}, changes: {} }));
    expect(running(decision)).toEqual(
      [...CI_RULES.map((rule) => rule.output), "suite"].sort(),
    );
  });

  test("a skipped job is not a pass: the walk goes on to where it last ran", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        // c2 skipped the harnesses; they last passed on m0, and the harness changed since.
        passed: {
          c2: ALL_CI.filter((name) => !name.startsWith("python harness (")),
          m0: ALL_CI,
        },
        changes: { c2: [], m0: ["agent-crewai/src/agent.py"] },
      }),
    );
    expect(decision.run.python_harness).toBe(true);
  });

  test("a harness test runs the harnesses, not the suite", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: ALL_CI },
        changes: { c2: ["agent-crewai/tests/test_provider_boundary.py"] },
      }),
    );
    expect(running(decision)).toEqual(["python_harness", "static"]);
  });

  test("a TypeScript engine test runs that engine's job, not the suite", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: ALL_CI },
        changes: { c2: ["agent-langgraph-ts/src/run.test.ts"] },
      }),
    );
    expect(running(decision)).toEqual(["langgraph_ts", "static"]);
    expect(decision.tests).toEqual([]);
  });

  test("a changed browser test runs in a browser, with WebKit when it asks for it", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: ALL_CI },
        changes: {
          c2: [
            "app/tests/maths-rendering.test.tsx",
            "app/tests/composer-dictation-language.test.tsx",
            "desktop/src/setupLayout.browser.test.ts",
          ],
        },
        files: {
          "app/tests/maths-rendering.test.tsx":
            'const asked = process.env.OPENBOT_APP_BROWSER === "1";',
          "app/tests/composer-dictation-language.test.tsx":
            "process.env.OPENBOT_APP_BROWSER; process.env.OPENBOT_APP_ENGINES",
        },
      }),
    );
    expect(running(decision)).toEqual(["partial", "static"]);
    expect(decision.tests).toEqual([]);
    expect(decision.browserTests).toEqual([
      "app/tests/composer-dictation-language.test.tsx",
      "app/tests/maths-rendering.test.tsx",
    ]);
    expect(decision.webkitTests).toEqual([
      "app/tests/composer-dictation-language.test.tsx",
    ]);
    expect(decision.desktopBrowserTests).toEqual([
      "desktop/src/setupLayout.browser.test.ts",
    ]);
  });

  test("a deleted test is not run, a test that names it is", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: ALL_CI },
        changes: { c2: ["tests/old.test.ts"] },
        deleted: ["tests/old.test.ts"],
        mentions: { "tests/old.test.ts": ["scripts/test-floor.test.ts"] },
      }),
    );
    expect(decision.tests).toEqual(["scripts/test-floor.test.ts"]);
  });

  test("a change to CI itself runs every job", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed: { c2: ALL_CI },
        changes: { c2: [".github/workflows/ci.yml"] },
      }),
    );
    expect(running(decision)).toEqual(
      [...CI_RULES.map((rule) => rule.output), "suite"].sort(),
    );
  });

  test("a path with a control character runs the job rather than being reasoned about", () => {
    const decision = decide(
      "ci",
      PR,
      deps({ passed: { c2: ALL_CI }, changes: { c2: ["docs/a\nb.md"] } }),
    );
    expect(decision.run.static).toBe(true);
    expect(decision.run.suite).toBe(true);
  });
});

describe("manual Workbench changes", () => {
  const passed = {
    c2: [...ALL_CI, ...DESKTOP_RULES.flatMap((rule) => rule.checks)],
  };
  test("Workbench-only changes and fixture unit tests schedule no production jobs or partial tests", () => {
    for (const path of [
      "app/workbench/frameBoot.ts",
      "desktop/workbench/Workbench.tsx",
      "app/workbench/session.test.ts",
      "desktop/workbench/motion.browser.test.ts",
      "app/vite.workbench.config.ts",
      "desktop/vite.workbench.config.ts",
      "desktop/src/fakeNative/control.test.ts",
    ]) {
      for (const workflow of ["ci", "desktop"] as const) {
        const decision = decide(
          workflow,
          PR,
          deps({
            passed,
            changes: { c2: [path] },
            mentions: { [path]: ["tests/production.test.ts"] },
          }),
        );
        expect({ path, workflow, running: running(decision) }).toEqual({
          path,
          workflow,
          running: [],
        });
        expect([
          ...decision.tests,
          ...decision.browserTests,
          ...decision.desktopBrowserTests,
        ]).toEqual([]);
      }
    }
  });
  test("mentioned manual tests stay out of changed-file jobs while production tests remain", () => {
    const decision = decide(
      "ci",
      PR,
      deps({
        passed,
        changes: { c2: ["docs/a-guide.md"] },
        mentions: {
          "docs/a-guide.md": [
            "app/workbench/session.test.ts",
            "desktop/workbench/motion.browser.test.ts",
            "desktop/src/fakeNative/control.test.ts",
            "tests/production.test.ts",
          ],
        },
      }),
    );
    expect(decision.tests).toEqual(["tests/production.test.ts"]);
    expect(decision.browserTests).toEqual([]);
    expect(decision.desktopBrowserTests).toEqual([]);
  });
  test("real app, native, shared, dependency and production-fixture changes still require checks", () => {
    for (const path of [
      "app/src/main.tsx",
      "desktop/src/App.tsx",
      "desktop/src-tauri/src/main.rs",
      "shared/app-storage-keys.ts",
      "app/package.json",
      "bun.lock",
      "desktop/src/fakeNative/states.ts",
    ]) {
      const decision = decide(
        "ci",
        PR,
        deps({ passed, changes: { c2: [path] } }),
      );
      expect({
        path,
        suite: decision.run.suite,
        browser: decision.run.app_browser,
        build: decision.run.build,
      }).toEqual({ path, suite: true, browser: true, build: true });
    }
    for (const path of [
      "desktop/src/App.tsx",
      "desktop/src-tauri/src/main.rs",
      "package.json",
    ]) {
      const decision = decide(
        "desktop",
        PR,
        deps({ passed, changes: { c2: [path] } }),
      );
      expect({ path, build: decision.run.app }).toEqual({ path, build: true });
    }
  });
});

describe("MDE hosted PR compatibility scope", () => {
  const scope = (paths: string[], files: Record<string, string> = {}) =>
    decide(
      "ci",
      PR,
      deps({ passed: {}, changes: {}, prChanges: paths, files }),
    );

  test("native Rust fixture changes keep core CI but skip unrelated compatibility jobs", () => {
    const decision = scope(["desktop/src-tauri/src/deployment.rs"]);
    expect(decision.compatibility).toEqual({
      webkit: false,
      desktopBrowser: false,
    });
    for (const output of ["static", "api", "build", "suite", "app_browser"]) {
      expect(decision.run[output]).toBe(true);
    }
    for (const output of [
      "mobile",
      "startup",
      "langgraph_ts",
      "python_harness",
    ]) {
      expect(decision.run[output]).toBe(false);
    }
  });

  test("changing CI inputs requires full validation even with a green ancestor", () => {
    for (const path of [
      ".github/workflows/ci.yml",
      ".github/actions/test-shard/action.yml",
      "scripts/ci-changes.ts",
      "scripts/ci-run-tests.ts",
    ]) {
      const decision = decide(
        "ci",
        PR,
        deps({
          passed: { c2: ALL_CI },
          changes: { c2: [] },
          prChanges: [path],
        }),
      );
      expect(decision.compatibility).toBeUndefined();
      expect(running(decision)).toEqual(
        [...CI_RULES.map((rule) => rule.output), "suite"].sort(),
      );
    }
  });

  test("shared browser helpers retain complete browser coverage", () => {
    for (const path of [
      "app/tests/renderer-crash.ts",
      "app/tests/organization-notices-browser.ts",
      "app/tests/example.fixture.tsx",
      "app/tests/example-api.ts",
      "app/tests/fixtures/example.json",
    ]) {
      expect(scope([path]).compatibility?.webkit).toBe(true);
      expect(scope([path]).run.app_browser).toBe(true);
    }
    for (const path of [
      "desktop/tests/setup-helper.ts",
      "desktop/src/setup-fixture.ts",
      "desktop/scripts/setup-helper.ts",
    ]) {
      expect(scope([path]).compatibility?.desktopBrowser).toBe(true);
      expect(scope([path]).run.app_browser).toBe(true);
    }
  });

  test("browser test changes retain focused Chromium and WebKit coverage", () => {
    const file = "app/tests/organization-moving.test.tsx";
    const decision = scope([file], {
      [file]: "OPENBOT_APP_BROWSER OPENBOT_APP_ENGINES",
    });
    expect(decision.compatibility?.webkit).toBe(false);
    expect(decision.run.partial).toBe(true);
    expect(decision.browserTests).toEqual([file]);
    expect(decision.webkitTests).toEqual([file]);
  });

  test("changed mixed-shard browser tests remain selected alongside app, token or CI changes", () => {
    const file = "app/tests/sign-in-returns-there.test.tsx";
    const files = { [file]: readFileSync(join(ROOT, file), "utf8") };
    for (const path of [
      "app/src/main.tsx",
      "tokens/theme.css",
      ".github/workflows/ci.yml",
    ]) {
      const decision = scope([path, file], files);
      expect(decision.run.app_browser).toBe(true);
      expect(decision.run.partial).toBe(true);
      expect(decision.browserTests).toEqual([file]);
    }
    const full = decide(
      "ci",
      { ...PR, labels: ["full-ci"] },
      deps({ passed: {}, changes: {}, prChanges: [file], files }),
    );
    expect(full.browserTests).toEqual([file]);
    expect(full.run.partial).toBe(true);
  });

  test("relevant production browser, mobile, startup and engine changes retain their checks", () => {
    expect(scope(["app/src/main.tsx"]).compatibility?.webkit).toBe(true);
    expect(scope(["desktop/src/App.tsx"]).compatibility?.desktopBrowser).toBe(
      true,
    );
    expect(scope(["mobile/src/App.tsx"]).run.mobile).toBe(true);
    expect(scope(["app/scripts/build-cache.ts"]).run.startup).toBe(true);
    expect(scope(["agent-langgraph-ts/src/run.ts"]).run.langgraph_ts).toBe(
      true,
    );
    expect(
      scope(["agent-crewai/tests/test_provider_boundary.py"]).run
        .python_harness,
    ).toBe(true);
    expect(scope(["agent-mastra/src/receiver.ts"]).run.python_harness).toBe(
      false,
    );
    expect(scope(["shared/harnesses.json"]).run.python_harness).toBe(true);
  });

  test("unknown or unusual scope and explicit full-ci retain all compatibility coverage", () => {
    const unknown = decide("ci", PR, deps({ passed: {}, changes: {} }));
    const unusual = scope(["app/\nsource.ts"]);
    const full = decide(
      "ci",
      { ...PR, labels: ["full-ci"] },
      deps({
        passed: {},
        changes: {},
        prChanges: ["scripts/ci-changes.ts"],
      }),
    );
    for (const decision of [unknown, unusual, full]) {
      expect(decision.compatibility).toBeUndefined();
      expect(decision.run.python_harness).toBe(true);
      expect(decision.run.mobile).toBe(true);
      expect(decision.run.startup).toBe(true);
    }
  });

  test("viewing isolation runs unconditionally in the required database job", () => {
    const workflow = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
    ) as {
      jobs: Record<
        string,
        {
          if?: string;
          needs?: string[];
          steps?: { name?: string; run?: string }[];
        }
      >;
    };
    const job = workflow.jobs["mde-identity-postgres"];
    expect(job?.if).toContain("needs.changes.outputs.mde_identity_postgres");
    expect(
      job?.steps?.filter((step) =>
        step.run?.includes("supabase/probes/run_viewing_local.sh"),
      ),
    ).toEqual([
      {
        name: "Verify restricted rental viewing isolation and transactions",
        run: "bash supabase/probes/run_viewing_local.sh",
      },
    ]);
    expect(workflow.jobs.verify?.needs).toContain("mde-identity-postgres");
  });

  test("workflow gates exhaustive jobs but preserves manual and reusable full CI", () => {
    const workflow = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
    ) as {
      on: {
        pull_request: { types: string[] };
        workflow_dispatch: unknown;
        workflow_call: {
          inputs: { full_ci: { type: string; default: boolean } };
        };
      };
      jobs: Record<string, { if?: string; needs?: string[] }>;
    };
    expect(workflow.on).toHaveProperty("workflow_dispatch");
    expect(workflow.on.pull_request.types).toEqual([
      "opened",
      "synchronize",
      "reopened",
    ]);
    expect(workflow.on.workflow_call.inputs.full_ci).toEqual(
      expect.objectContaining({ type: "boolean", default: true }),
    );
    expect(workflow.jobs["app-browser-webkit"]?.if).toContain(
      "needs.changes.outputs.full_webkit",
    );
    expect(workflow.jobs["app-browser-webkit"]?.if).toContain(
      "github.event_name == 'workflow_dispatch' || inputs.full_ci == true",
    );
    const source = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8");
    expect(source).toContain(
      `webkit_tests: \${{ (github.event_name == 'workflow_dispatch' || inputs.full_ci == true) && steps.decide.outputs.webkit_tests || '[]' }}`,
    );
    expect(workflow.jobs["app-browser-desktop"]?.if).toContain(
      "needs.changes.outputs.desktop_browser",
    );
    for (const job of ["app-browser-desktop", "startup", "python-harness"]) {
      expect(workflow.jobs[job]?.if).toContain(
        "github.event_name == 'workflow_dispatch' || inputs.full_ci == true",
      );
      expect(workflow.jobs.verify?.needs).toContain(job);
    }
    expect(source).toContain(
      `desktop_browser_tests: \${{ (github.event_name == 'workflow_dispatch' || inputs.full_ci == true) && steps.decide.outputs.desktop_browser_tests || '[]' }}`,
    );
    expect(workflow.jobs["python-harness-compose"]?.if).toBe(
      "needs.changes.outputs.python_harness == 'true'",
    );
    for (const job of [
      "changes",
      "static",
      "api",
      "app-browser",
      "test-total",
      "changed-tests",
      "build",
    ]) {
      expect(workflow.jobs.verify?.needs).toContain(job);
    }
  });
});

test("Docker matrix defers exactly the requested alternative frameworks, preserving certification", () => {
  const workflow = Bun.YAML.parse(
    readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
  ) as {
    jobs: Record<
      string,
      { steps?: { id?: string; run?: string; env?: Record<string, string> }[] }
    >;
  };
  const step = workflow.jobs["component-list"]?.steps?.find(
    (step) => step.id === "list",
  );
  expect(step?.env?.FULL_CERTIFICATION).toBe(
    `\${{ github.event_name == 'workflow_dispatch' || inputs.full_ci == true || (github.event_name == 'pull_request' && contains(github.event.pull_request.labels.*.name, 'full-ci')) }}`,
  );
  const manifest = JSON.parse(
    readFileSync(join(ROOT, ".github/published-images.json"), "utf8"),
  );
  const select = (certification: boolean) => {
    const dir = mkdtempSync(join(tmpdir(), "mde-docker-matrix-"));
    const output = join(dir, "output");
    try {
      const result = Bun.spawnSync(["bash", "-c", step?.run ?? "exit 1"], {
        cwd: ROOT,
        env: {
          ...process.env,
          FULL_CERTIFICATION: String(certification),
          GITHUB_OUTPUT: output,
        },
      });
      expect({
        exitCode: result.exitCode,
        stderr: result.stderr.toString(),
      }).toEqual({ exitCode: 0, stderr: "" });
      return JSON.parse(
        readFileSync(output, "utf8")
          .trim()
          .replace(/^components=/, ""),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  expect(select(false)).toEqual([
    "agent-langgraph-agui",
    "agent-langgraph-ts",
    "agent-adk",
    "agent-claude-sdk",
    "agent-openai-agents",
    "agent-mastra",
  ]);
  expect(select(true)).toEqual(manifest);
  expect(manifest).toHaveLength(15);
  const deferred = JSON.parse(
    readFileSync(join(ROOT, ".github/deferred-agent-images.json"), "utf8"),
  );
  expect(deferred).toHaveLength(9);
  expect(new Set(deferred).size).toBe(9);
  expect(
    manifest.filter((name: string) => deferred.includes(name)).sort(),
  ).toEqual([...deferred].sort());
  const release = readFileSync(
    join(ROOT, ".github/workflows/publish-release.yml"),
    "utf8",
  );
  expect(release).toContain('OPENBOT_REQUIRE_FULL_RELEASE_CI: "true"');
});

test("Model Lock retains plan dependencies and validates changed deferred lock records", () => {
  const workflow = Bun.YAML.parse(
    readFileSync(join(ROOT, ".github/workflows/model-lock.yml"), "utf8"),
  ) as {
    jobs: Record<
      string,
      {
        if?: string;
        steps?: { id?: string; run?: string; env?: Record<string, string> }[];
      }
    >;
  };
  const step = workflow.jobs.changed?.steps?.find((step) => step.id === "list");
  expect(workflow.jobs.changed?.if).toContain(
    "github.event.pull_request.head.repo.full_name == github.repository",
  );
  expect(workflow.jobs.changed?.if).toContain(
    "github.ref == 'refs/heads/main'",
  );
  expect(step?.env?.FULL_CERTIFICATION).toContain("'full-ci'");
  const lock = JSON.parse(
    readFileSync(join(ROOT, "shared/model-lock.json"), "utf8"),
  );
  const run = (
    certification: boolean,
    changed: string[],
    changedEngine?: string,
  ) => {
    const dir = mkdtempSync(join(tmpdir(), "mde-model-lock-"));
    const output = join(dir, "output");
    try {
      // Stub only the diff input: execute the actual selector with the real lock,
      // harness discovery and shared deferred policy, without calling providers.
      const result = Bun.spawnSync(
        [
          "bash",
          "-c",
          `git() {
            case "$1" in
              diff) printf '%s\\n' "$TEST_CHANGED" ;;
              merge-base) printf '%s\\n' base ;;
              show) if [ "$2" = base:shared/model-lock.json ]; then printf '%s' "$TEST_BEFORE"; else printf '%s' "$TEST_AFTER"; fi ;;
              *) return 1 ;;
            esac
          }\n${step?.run ?? "exit 1"}`,
        ],
        {
          cwd: ROOT,
          env: {
            ...process.env,
            FULL_CERTIFICATION: String(certification),
            BASE_SHA: "base",
            HEAD_SHA: "head",
            TEST_CHANGED: changed.join("\n"),
            TEST_AFTER: JSON.stringify(lock),
            TEST_BEFORE: JSON.stringify(
              changedEngine
                ? {
                    ...lock,
                    engines: {
                      ...lock.engines,
                      [changedEngine]: {
                        ...lock.engines[changedEngine],
                        clients: {},
                      },
                    },
                  }
                : lock,
            ),
            GITHUB_OUTPUT: output,
          },
        },
      );
      expect({
        exitCode: result.exitCode,
        stderr: result.stderr.toString(),
      }).toEqual({ exitCode: 0, stderr: "" });
      return JSON.parse(
        readFileSync(output, "utf8")
          .trim()
          .replace(/^harnesses=/, ""),
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  expect(run(false, ["shared/model-lock.json"])).toEqual([
    "agent-adk",
    "agent-claude-sdk",
    "agent-langgraph-agui",
    "agent-langgraph-ts",
    "agent-mastra",
  ]);
  expect(run(false, ["shared/model-lock.json"], "agent-ag2")).toEqual([
    "agent-adk",
    "agent-ag2",
    "agent-claude-sdk",
    "agent-langgraph-agui",
    "agent-langgraph-ts",
    "agent-mastra",
  ]);
  expect(run(false, ["agent-claude-sdk/Dockerfile"])).toEqual([
    "agent-claude-sdk",
  ]);
  expect(run(false, ["agent-adk/Dockerfile", "agent-ag2/Dockerfile"])).toEqual([
    "agent-adk",
  ]);
  expect(run(false, ["agent-mastra/bun.lock"])).toEqual(["agent-mastra"]);
  expect(run(false, ["agent-ag2/Dockerfile"])).toEqual([]);
  expect(run(false, ["README.md"])).toEqual([]);
  expect(run(true, [])).toEqual(
    Object.keys(
      JSON.parse(readFileSync(join(ROOT, "shared/model-lock.json"), "utf8"))
        .engines,
    ).sort(),
  );
});

test("native signing and upgrade certification are opt-in for PRs", () => {
  for (const name of [
    "desktop-signing.yml",
    "desktop-macos-signing.yml",
    "desktop-upgrade.yml",
  ]) {
    const workflow = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows", name), "utf8"),
    ) as {
      on: {
        pull_request: { types: string[] };
        workflow_dispatch: unknown;
        schedule?: unknown;
        push?: unknown;
      };
      jobs: Record<string, { if?: string; needs?: string | string[] }>;
    };
    expect(workflow.on).toHaveProperty("workflow_dispatch");
    if (name === "desktop-signing.yml") {
      expect(workflow.on.pull_request.types).toContain("labeled");
    } else {
      expect(workflow.on.pull_request.types).toEqual([
        "opened",
        "synchronize",
        "reopened",
      ]);
    }
    const condition =
      workflow.jobs[name === "desktop-upgrade.yml" ? "upgrade" : "checks"]?.if;
    expect(condition).toContain("desktop-certification");
    expect(condition).toContain("full-ci");
    expect(condition).toContain("github.event_name != 'pull_request'");
    if (name === "desktop-upgrade.yml") {
      expect(workflow.on).toHaveProperty("schedule");
      expect(condition).toContain("needs.legs.result == 'success'");
      const source = readFileSync(
        join(ROOT, ".github/workflows", name),
        "utf8",
      );
      expect(source).toContain("RELEASE=v1.2.2");
      expect(source).toContain("bf3c31dacafc23a3c93dc7776ccb673890c45921");
      expect(source).toContain("OPENBOT_UPGRADE_FROM_REPOSITORY:");
      expect(source).toContain("OPENBOT_RELEASE_REPOSITORY:");
    } else {
      expect(workflow.jobs.sign?.needs).toBe("checks");
      if (name === "desktop-signing.yml")
        expect(condition).toContain(
          "github.event.label.name == 'windows-signing'",
        );
      else expect(workflow.on).toHaveProperty("push");
    }
  }
});

describe("everything runs", () => {
  test("on any event but a pull request: main, the release's call, a schedule", () => {
    const decision = decide("ci", undefined, deps({ passed: {}, changes: {} }));
    expect(running(decision)).toEqual(
      [...CI_RULES.map((rule) => rule.output), "suite"].sort(),
    );
  });

  test("on a pull request labelled full-ci, even with nothing changed", () => {
    const decision = decide(
      "ci",
      { ...PR, labels: ["full-ci"] },
      deps({ passed: { c3: ALL_CI }, changes: { c3: [] } }),
    );
    expect(decision.run.suite).toBe(true);
    expect(decision.run.static).toBe(true);
  });
});

describe("main's run of a push", () => {
  const SHA = "cad6dc08eb158054ed3fc37c0aa7b9d0cb3dc4eb";
  const REPOSITORY = "CopilotKit/OpenBot";
  /** CI's runs at a commit, as the Actions API lists them; the merge queue's by default. */
  const ciRun = (overrides: Partial<CiRun> = {}): CiRun => ({
    id: 46561913641,
    html_url: "https://github.com/CopilotKit/OpenBot/actions/runs/46561913641",
    path: ".github/workflows/ci.yml",
    event: "merge_group",
    head_branch:
      "gh-readonly-queue/main/pr-2581-bff854d1ab9cc25580bd3efa3308a7f954069c5c",
    head_sha: SHA,
    status: "completed",
    conclusion: "success",
    head_repository: { full_name: REPOSITORY },
    ...overrides,
  });
  const everyJob = [...CI_RULES.map((rule) => rule.output), "suite"].sort();

  test("a commit the merge queue passed runs none of the checks again, and names the queue's run", () => {
    const decision = decideMainPush([ciRun()], SHA, REPOSITORY, [
      "app/src/lib/marks.ts",
    ]);
    expect(running(decision)).toEqual([]);
    expect(decision.queueRun?.html_url).toBe(
      "https://github.com/CopilotKit/OpenBot/actions/runs/46561913641",
    );
    expect(decision.reasons[0]).toContain(
      "Tested in the merge queue: https://github.com/CopilotKit/OpenBot/actions/runs/46561913641",
    );
  });

  test("a commit whose queue run failed, was cancelled or is still going runs everything", () => {
    for (const run of [
      ciRun({ conclusion: "failure" }),
      ciRun({ conclusion: "cancelled" }),
      ciRun({ status: "in_progress", conclusion: null }),
    ]) {
      const decision = decideMainPush([run], SHA, REPOSITORY, []);
      expect(running(decision)).toEqual(everyJob);
      expect(decision.queueRun).toBeUndefined();
    }
  });

  test("a commit the queue never tested (an admin's merge, a direct push) runs everything", () => {
    for (const runs of [
      [],
      // main's own run, a queue run of another commit or of another branch's queue: none stands in.
      [ciRun({ event: "push", head_branch: "main" })],
      [ciRun({ head_sha: "b".repeat(40) })],
      [ciRun({ head_branch: "gh-readonly-queue/release/1.2/pr-7-abc" })],
      [ciRun({ head_repository: { full_name: "someone/OpenBot" } })],
      [ciRun({ path: ".github/workflows/desktop.yml" })],
    ]) {
      const decision = decideMainPush(runs, SHA, REPOSITORY, []);
      expect(running(decision)).toEqual(everyJob);
      expect(decision.queueRun).toBeUndefined();
    }
  });

  test("a queue-tested push still runs the jobs whose cache key it changed", () => {
    expect(
      running(
        decideMainPush([ciRun()], SHA, REPOSITORY, [
          "mobile/package-lock.json",
        ]),
      ),
    ).toEqual(["mobile"]);
    expect(
      running(
        decideMainPush([ciRun()], SHA, REPOSITORY, [
          "agent-crewai/requirements.txt",
        ]),
      ),
    ).toEqual(["python_harness"]);
    // Files it could not read run every job that writes a cache, never a check it can skip less.
    expect(
      running(decideMainPush([ciRun()], SHA, REPOSITORY, undefined)),
    ).toEqual(["mobile", "python_harness", "startup"]);
  });

  test("ci.yml: every job that writes an Actions cache is one main keeps when it skips", () => {
    // A cache written by a merge group is read only by its own ref, gone once it merges, so main
    // writes them. `changes` writes Bun's on Linux itself, and `component dockerfile` the images'.
    const parsed = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
    ) as {
      jobs: Record<
        string,
        {
          if?: string;
          "runs-on"?: string;
          strategy?: { matrix?: { os?: string[] } };
          steps?: { uses?: string; with?: Record<string, unknown> }[];
        }
      >;
    };
    const keptBy = new Map(
      CACHE_WRITERS.map((writer) => [writer.output, writer]),
    );
    for (const [id, job] of Object.entries(parsed.jobs)) {
      if (id === "changes" || !job.if?.includes("needs.changes.outputs."))
        continue;
      const output = /needs\.changes\.outputs\.(\w+)/.exec(job.if)?.[1] ?? "";
      for (const step of job.steps ?? []) {
        const caches =
          (step.uses?.startsWith("actions/setup-") &&
            typeof step.with?.cache === "string") ||
          (step.uses?.startsWith("oven-sh/setup-bun") &&
            step.with?.["no-cache"] !== true &&
            (job.strategy?.matrix?.os ?? []).some((os) =>
              os.startsWith("macos"),
            ));
        if (caches) {
          expect({ id, kept: keptBy.has(output) }).toEqual({ id, kept: true });
        }
      }
    }
  });
});

describe("a release PR", () => {
  // Release v1.1.2 (#1905): what Create release PR wrote.
  const RELEASE: PullRequest = {
    ...PR,
    labels: ["release"],
    headRef: "release/publish/v1.1.2",
  };
  const RELEASE_FILES = [
    "CHANGELOG.md",
    "backend-images.env",
    "desktop/src-tauri/Cargo.lock",
    "desktop/src-tauri/Cargo.toml",
    "package.json",
  ];
  const RELEASE_TESTS = [
    "scripts/release-ci-gate.test.ts",
    "tests/release-policy.test.ts",
  ];

  test("of only the release files runs the lint and the tests that read them", () => {
    const decision = decide(
      "ci",
      RELEASE,
      deps({
        passed: {},
        changes: { m0: RELEASE_FILES },
        mentions: {
          "CHANGELOG.md": RELEASE_TESTS,
          "release-policy.json": ["tests/release-policy.test.ts"],
        },
      }),
    );
    expect(running(decision)).toEqual(["partial", "static"]);
    expect(decision.tests).toEqual(RELEASE_TESTS);
  });

  test("builds no Desktop app", () => {
    const decision = decide(
      "desktop",
      RELEASE,
      deps({ passed: {}, changes: {} }),
    );
    expect(running(decision)).toEqual([]);
  });

  test("that changes more than the release files is checked like any pull request", () => {
    const decision = decide(
      "ci",
      RELEASE,
      deps({
        passed: {},
        changes: {},
        violations: ["app/src/lib/marks.ts is not a release file"],
      }),
    );
    expect(decision.run.suite).toBe(true);
    expect(decision.run.build).toBe(true);
  });

  test("from a fork, or unlabelled, is not one", () => {
    for (const pr of [
      { ...RELEASE, headRepository: "someone/OpenBot" },
      { ...RELEASE, labels: [] },
      { ...RELEASE, headRef: "release/publish/latest" },
    ]) {
      const decision = decide("ci", pr, deps({ passed: {}, changes: {} }));
      expect(decision.run.suite).toBe(true);
    }
  });
});

describe("the Desktop workflow", () => {
  const ALL_DESKTOP = DESKTOP_RULES.flatMap((rule) => rule.checks);

  test("a web-only PR needs no native builds even without a previous green desktop run", () => {
    const decision = decide(
      "desktop",
      PR,
      deps({
        passed: {},
        changes: {},
        prChanges: [
          "examples/mde/agents.yaml",
          "app/src/main.tsx",
          "shared/app-storage-keys.ts",
        ],
      }),
    );
    expect(running(decision)).toEqual([]);
  });

  test("desktop changes earlier in the PR remain in scope when the latest push is web-only", () => {
    for (const path of [
      "desktop/src-tauri/src/main.rs",
      "shared/security-floor.json",
      "shared/agent-orb.ts",
      "package.json",
      "scripts/ci-changes.ts",
      ".github/workflows/desktop-build.yml",
    ]) {
      const decision = decide(
        "desktop",
        PR,
        deps({
          passed: {},
          changes: { c2: ["examples/mde/brand.yaml"] },
          prChanges: [path, "examples/mde/brand.yaml"],
        }),
      );
      expect({ path, app: decision.run.app }).toEqual({ path, app: true });
    }
  });

  test("unknown scope and unusual paths fail closed; full-ci and manual runs retain all desktop checks", () => {
    for (const [pr, prChanges] of [
      [PR, undefined],
      [PR, ["bad\npath"]],
      [{ ...PR, labels: ["full-ci"] }, ["examples/mde/brand.yaml"]],
      [undefined, []],
    ] as const) {
      const decision = decide(
        "desktop",
        pr,
        deps({
          passed: {},
          changes: {},
          prChanges: prChanges ? [...prChanges] : undefined,
        }),
      );
      expect(running(decision)).toEqual(["app", "core"]);
    }
  });

  test("a setup window test alone builds no app; a Rust change builds and lints", () => {
    const testOnly = decide(
      "desktop",
      PR,
      deps({
        passed: { c2: ALL_DESKTOP },
        changes: { c2: ["desktop/src/App.test.tsx"] },
      }),
    );
    expect(running(testOnly)).toEqual([]);
    const rust = decide(
      "desktop",
      PR,
      deps({
        passed: { c2: ALL_DESKTOP },
        changes: { c2: ["desktop/src-tauri/src/harness.rs"] },
      }),
    );
    expect(running(rust)).toEqual(["app", "core"]);
  });
});

/** A GitHub Actions expression, written so the linter does not read it as a template literal. */
const expression = (value: string) => ["$", "{{ ", value, " }}"].join("");

/** The job names a workflow's runs report, with the two matrix forms ci.yml uses expanded. */
function jobNames(workflow: string): string[] {
  const parsed = Bun.YAML.parse(
    readFileSync(join(ROOT, ".github/workflows", workflow), "utf8"),
  ) as {
    jobs: Record<
      string,
      {
        name?: string;
        uses?: string;
        strategy?: { matrix?: Record<string, unknown[]> };
      }
    >;
  };
  const names: string[] = [];
  for (const [id, job] of Object.entries(parsed.jobs)) {
    const name = job.name ?? id;
    const matrix = job.strategy?.matrix ?? {};
    const [key, values] = Object.entries(matrix)[0] ?? [];
    if (!key || !name.includes("${{")) {
      names.push(name);
      continue;
    }
    for (const value of values as unknown[]) {
      names.push(
        name
          .replace(expression(`matrix.${key}`), String(value))
          .replace(expression("strategy.job-total"), String(values?.length)),
      );
    }
  }
  return names;
}

describe("the rules name the jobs the workflows run", () => {
  test("ci.yml: every check a rule waits on is a job, and the shards are the matrix's", () => {
    const names = jobNames("ci.yml");
    for (const check of ALL_CI) expect(names).toContain(check);
    expect(
      names.filter((name) => name.startsWith("tests (shard")),
    ).toHaveLength(SHARDS);
  });

  test("ci.yml: the harness matrix is every harness with tests, and the rule waits on each", () => {
    const names = jobNames("ci.yml");
    const withTests = readdirSync(ROOT)
      .filter(
        (dir) =>
          dir.startsWith("agent-") &&
          existsSync(join(ROOT, dir, "requirements-test.txt")),
      )
      .sort();
    expect([...PYTHON_HARNESSES].sort()).toEqual(withTests);
    expect(names.filter((name) => name.startsWith("python harness ("))).toEqual(
      PYTHON_HARNESSES.map((harness) => `python harness (${harness})`),
    );
  });

  test("ci.yml: each real-browser job's Playwright image is the playwright-core the root pins", () => {
    // The image's browsers are the builds of its own Playwright version, and playwright-core
    // launches only its own builds, so a bump of one without the other fails the job.
    const parsed = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
    ) as { jobs: Record<string, { env?: Record<string, string> }> };
    const root = JSON.parse(
      readFileSync(join(ROOT, "package.json"), "utf8"),
    ) as { dependencies?: Record<string, string> };
    const version = root.dependencies?.["playwright-core"];
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    for (const job of [
      "app-browser",
      "app-browser-webkit",
      "app-browser-desktop",
    ]) {
      expect(parsed.jobs[job]?.env?.PLAYWRIGHT_IMAGE ?? "").toMatch(
        new RegExp(
          `^mcr\\.microsoft\\.com/playwright:v${version?.replaceAll(".", "\\.")}-noble@sha256:[0-9a-f]{64}$`,
        ),
      );
    }
  });

  test("ci.yml: runs for main's merge queue, where `verify` is the check it waits on", () => {
    // main merges through a merge queue, which waits for `verify` on each merge group. Without the
    // merge_group trigger no run reports it there, and every queued pull request waits until the
    // queue's timeout removes it.
    const parsed = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
    ) as {
      on: Record<string, unknown>;
      jobs: Record<string, { name?: string; if?: string }>;
    };
    expect(Object.keys(parsed.on)).toContain("merge_group");
    expect(parsed.jobs.verify?.name).toBe("verify");
    expect(parsed.jobs.verify?.if).toBe("always()");
  });

  test("ci.yml: every download from github.com is retried on any error", () => {
    // github.com's release downloads answered some runs HTTP 618 on 30 November. curl's plain
    // --retry counts only a few status codes as transient, so it failed the job at once, and in
    // the merge queue a failed run removes every pull request in its group.
    const parsed = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
    ) as { jobs: Record<string, { steps?: { run?: string }[] }> };
    const downloads = Object.values(parsed.jobs)
      .flatMap((job) => job.steps ?? [])
      .flatMap((step) => (step.run ?? "").split("\n"))
      .filter((line) => /\bcurl\b.*https:\/\/github\.com\//.test(line));
    expect(downloads.length).toBeGreaterThan(0);
    for (const line of downloads)
      expect(line).toMatch(/--retry \d+ --retry-all-errors/);
  });

  test("ci.yml: each real-browser job runs its files side by side, in one step", () => {
    // The WebKit job began with one file and no --parallel. Files were added to its list, and as
    // steps of their own, until it ran 30 files in two engines one after another: 35 minutes, the
    // whole length of a run. A run narrowed to some of a file's tests (-t) is the one exception.
    const parsed = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
    ) as { jobs: Record<string, { steps?: { run?: string }[] }> };
    for (const job of [
      "app-browser",
      "app-browser-webkit",
      "app-browser-desktop",
    ]) {
      const lists = (parsed.jobs[job]?.steps ?? [])
        .map((step) => step.run ?? "")
        .filter((run) => /\bbun test\b/.test(run) && !/\s-t\s/.test(run));
      expect({ job, steps: lists.length }).toEqual({ job, steps: 1 });
      const files = lists[0]?.match(/\S+\.test\.tsx?\b/g) ?? [];
      if (files.length > 1) {
        expect({
          job,
          parallel: /\bbun test --parallel\b/.test(lists[0] ?? ""),
        }).toEqual({
          job,
          parallel: true,
        });
      }
    }
  });

  test("ci.yml: WebKit shards keep every file once and isolate timing-sensitive tests", () => {
    const parsed = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8"),
    ) as {
      jobs: Record<
        string,
        {
          strategy: { matrix: { shard: number[] } };
          steps: { run?: string; if?: string }[];
        }
      >;
    };
    const job = parsed.jobs["app-browser-webkit"];
    expect(job?.strategy.matrix.shard).toEqual([1, 2, 3, 4]);
    const run =
      job?.steps.find((step) => step.run?.includes("case "))?.run ?? "";
    const files = run.match(/app\/tests\/[^\s]+\.test\.tsx?\b/g) ?? [];
    expect(files).toHaveLength(57);
    expect(new Set(files).size).toBe(files.length);
    for (const file of files) expect(existsSync(join(ROOT, file))).toBe(true);
    expect(run).toContain("workers=2");
    expect(run).toContain('--timeout="$TEST_TIMEOUT_MS"');
    const timing = run.match(/4\)\s+files=\(([\s\S]*?)\)\s+workers=1/)?.[1];
    expect(timing?.trim().split(/\s+/)).toEqual([
      "app/tests/organization-moving.test.tsx",
      "app/tests/first-message-thinking.test.tsx",
    ]);
    expect(
      job?.steps.find((step) => step.run?.includes("copies with one press"))
        ?.if,
    ).toBe("matrix.shard == 1");
    const budgets = JSON.parse(
      readFileSync(join(ROOT, ".github/ci-budgets.json"), "utf8"),
    ) as { CI: { jobs: Record<string, number> } };
    for (const shard of [1, 2, 3, 4]) {
      expect(budgets.CI.jobs[`app (real browser, WebKit ${shard})`]).toBe(12);
    }
  });

  test("desktop.yml limits automatic PRs to native inputs and makes certification explicit", () => {
    const workflow = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/desktop.yml"), "utf8"),
    ) as {
      on: {
        pull_request: { paths: string[] };
        workflow_call: {
          inputs: {
            native_certification: { type: string; default: boolean };
          };
        };
        workflow_dispatch: {
          inputs: {
            native_certification: { type: string; default: boolean };
          };
        };
      };
      concurrency: { group: string; "cancel-in-progress": string };
      jobs: {
        core: { if?: string; steps: { if?: string; run?: string }[] };
        app: { if: string };
        live: { if: string };
      };
    };
    expect(Object.keys(workflow.on).sort()).toEqual([
      "pull_request",
      "workflow_call",
      "workflow_dispatch",
    ]);
    // Compare the ordered list: a broad glob or later negation changes the policy.
    expect(workflow.on.pull_request.paths).toEqual([
      "desktop/**",
      "shared/harnesses.json",
      "shared/marks/**",
      "shared/recorder-extension.json",
      "shared/fixtures/client-version/**",
      "shared/redaction-cases.json",
      "shared/security-floor.json",
      "shared/security-floor.ts",
      "shared/desktop-updates.ts",
      "shared/openbot-for-business.ts",
      "shared/agent-orb.ts",
      "package.json",
      "release-policy.json",
      "backend-images.env",
      ".github/workflows/desktop.yml",
      ".github/workflows/desktop-build.yml",
    ]);
    for (const trigger of ["workflow_call", "workflow_dispatch"] as const) {
      expect(workflow.on[trigger].inputs.native_certification).toMatchObject({
        type: "boolean",
        default: true,
      });
    }
    expect(workflow.concurrency.group).toBe(
      expression(
        "github.event_name == 'pull_request' && inputs.native_certification != true && (github.event.pull_request.head.repo.full_name != github.repository && 'desktop-forks' || format('desktop-pr-{0}', github.ref)) || format('desktop-request-{0}', github.run_id)",
      ),
    );
    expect(workflow.concurrency["cancel-in-progress"]).toBe(
      expression(
        "github.event_name == 'pull_request' && inputs.native_certification != true && github.event.pull_request.head.repo.full_name == github.repository",
      ),
    );
    const gate = "inputs.native_certification == true";
    expect(workflow.jobs.app.if).toBe(gate);
    expect(workflow.jobs.live.if).toBe(gate);
    expect(workflow.jobs.core.if).toBeUndefined();
    for (const run of [
      "cargo test --locked --lib --bins",
      "cargo test --locked --test recorder_host",
    ]) {
      expect(
        workflow.jobs.core.steps.find((step) => step.run === run)?.if,
      ).toBe("inputs.native_certification != true");
    }
  });

  test("desktop.yml: core, each platform the shared build makes, and the live tests beside them", () => {
    const names = jobNames("desktop.yml");
    expect(names).toContain("core");
    const parsed = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/desktop.yml"), "utf8"),
    ) as {
      jobs: {
        app: { with: { platforms: string } };
        live: { if: string };
      };
    };
    const platforms = JSON.parse(parsed.jobs.app.with.platforms) as string[];
    const live = names.filter((name) => name.startsWith("live ("));
    expect(live.length).toBeGreaterThan(0);
    expect(DESKTOP_RULES.find((rule) => rule.output === "app")?.checks).toEqual(
      [...platforms.map((platform) => `app / app (${platform})`), ...live],
    );
    // Live tests and installer builds share the explicit certification gate.
    expect(parsed.jobs.live.if).toBe("inputs.native_certification == true");
  });

  // The Docker regression tests moved out of the Linux build into desktop.yml's live jobs. Every
  // suite still runs, and runs once.
  test("desktop.yml's live jobs run every Docker regression suite once", () => {
    const parsed = Bun.YAML.parse(
      readFileSync(join(ROOT, ".github/workflows/desktop.yml"), "utf8"),
    ) as {
      jobs: {
        live: {
          strategy: { matrix: { suite: string[] } };
          steps: { if?: string; run?: string }[];
        };
      };
    };
    const { suite } = parsed.jobs.live.strategy.matrix;
    const runs = parsed.jobs.live.steps.filter((step) =>
      step.run?.includes("--ignored"),
    );
    expect(
      runs.map((step) => step.run?.match(/--lib (\S+) --/)?.[1]).sort(),
    ).toEqual([
      "ai_connection::tests::real_engine",
      "host_access::live",
      "local_eval::stack_lost_live::engine",
      "local_images::live",
      "netavark_rules::live",
      "update_ready::live",
    ]);
    for (const step of runs) {
      expect(suite.map((name) => `matrix.suite == '${name}'`)).toContain(
        step.if,
      );
    }
    for (const name of suite) {
      expect(runs.some((step) => step.if === `matrix.suite == '${name}'`)).toBe(
        true,
      );
    }
  });
});
