import { expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const root = join(import.meta.dir, "..");
const ruleFile = join(root, ".opencodereview/rule.json");
type ReviewRule = { path: string; rule: string; merge_system_rule: boolean };
const config = JSON.parse(readFileSync(ruleFile, "utf8")) as {
  include: string[];
  exclude: string[];
  rules: ReviewRule[];
};
const version = "1.14.7";
const ocrBin = process.env.OCR_BIN;

// Use real repository paths where available, plus explicitly synthetic future
// domain paths to protect rule precedence as Maps and Stripe integrations grow.
const routes = [
  [".github/workflows/opencode-review-nvidia.yml", "CI"],
  [".github/zizmor.yml", "CI"],
  [".opencodereview/rule.json", "REVIEW"],
  ["supabase/schemas/public/tables/apartments.sql", "SUPABASE"],
  ["supabase/probes/business_rls.sql", "SUPABASE"],
  ["supabase/probes/run_identity_local.sh", "SUPABASE"],
  ["examples/mde/data/identity.ts", "IDENTITY"],
  ["examples/mde/data/profile-http.ts", "IDENTITY"],
  ["examples/mde/data/Ingress.Dockerfile", "DEPLOY"],
  ["Dockerfile", "DEPLOY"],
  ["docker-compose.yml", "DEPLOY"],
  ["package.json", "BUN"],
  ["agent-mastra/package.json", "BUN"],
  ["bun.lock", "BUN"],
  ["api/openapi/accounts.yaml", "API"],
  ["agent-mastra/src/mastra/index.ts", "MASTRA"],
  ["agent-mastra/src/mastra/delegation.test.ts", "MASTRA"],
  ["app/src/lib/copilot/provider.tsx", "COPILOTKIT"],
  ["app/src/lib/auth/roles.ts", "IDENTITY"],
  ["app/src/lib/mde/profile-sync.ts", "IDENTITY"],
  ["agent-mastra/src/tools/stripe-payment.ts", "PAYMENTS"],
  ["agent-mastra/src/tools/google-places.ts", "MAPS"],
  ["app/src/lib/copilot/google-maps.tsx", "MAPS"],
  ["app/tests/a2ui.test.tsx", "TESTING"],
  ["shared/agent-authorisation.test.ts", "TESTING"],
  ["examples/mde/skills.yaml", "OPENBOT"],
  ["app/src/components/mde/profile-sync.tsx", "IDENTITY"],
  ["app/src/routes/_authed.tsx", "REACT"],
  ["shared/model-lock.ts", "OPENBOT"],
  ["scripts/ci-watch.ts", "TYPESCRIPT"],
  ["docs/1password.md", "CREDENTIALS"],
  ["tests/clean-checkout.test.ts", "TESTING"],
  ["app/src/lib/api/generated/model/webhookTriggerConfig.ts", "REACT"],
  ["app/src/lib/api/generated/model/webhookTriggerConfigKind.ts", "REACT"],
  ["app/src/lib/payments/webhook.ts", "PAYMENTS"],
  ["agent-mastra/src/stripe/checkout.ts", "PAYMENTS"],
  ["docs/mde/plan/multiuser-rentals/01-identity-and-session.md", "PLAN"],
  ["docs/mde/plan/multiuser-rentals/02-database-and-transactions.md", "PLAN"],
  ["docs/mde/plan/multiuser-rentals/03-mastra-and-tools.md", "PLAN"],
  ["docs/mde/plan/multiuser-rentals/04-qa-and-acceptance.md", "PLAN"],
  ["docs/mde/plan/multiuser-rentals/README.md", "PLAN"],
  ["docs/mde/prd.md", "PLAN"],
  ["docs/mde/platform/README.md", "PLAN"],
  ["docs/mde/platform/runtime/architecture.md", "PLAN"],
  ["README.md", "GENERAL"],
] as const;

test("specialist rule configuration retains system rules and a fallback (structure only)", () => {
  expect(config.rules.at(-1)?.path).toBe("**/*");
  // Intentional exact allowlist of exclusions: new blind spots require explicit
  // policy review and a corresponding update to this assertion.
  expect(config.exclude).toEqual([
    "**/.env*",
    "docs/mde/plan/uiux/08-uiux-plan.md",
  ]);
  expect(config.include.some((path) => path.includes(".env"))).toBe(false);
  const dbRule = config.rules.find((rule) =>
    rule.rule.startsWith("[MDE SUPABASE]"),
  )?.rule;
  for (const invariant of [
    "1–200-character intent key",
    "server-calculated lowercase 64-character SHA-256 request_hash",
    "same key/same payload returns the committed receipt",
    "changed payload conflicts without overwrite or duplicate",
  ]) {
    expect(dbRule).toContain(invariant);
  }
  const planRule = config.rules.find((rule) =>
    rule.rule.startsWith("[MDE PLAN]"),
  )?.rule;
  for (const invariant of [
    "real user-journey failure, smallest correction and named acceptance test",
    "Compare reuse/configure/adapt before new code",
    "name the missing verification and owning developer skill",
    "do not claim OCR executed them",
    "do not invent scores, success rates or production-ready verdicts",
  ]) {
    expect(planRule).toContain(invariant);
  }
  expect(new Set(config.rules.map((rule) => rule.path)).size).toBe(
    config.rules.length,
  );
  for (const rule of config.rules) {
    expect(rule.merge_system_rule).toBe(true);
    expect(rule.rule).toMatch(/^\[MDE [A-Z]+\]/);
  }
  // Routing is intentionally tested only by the pinned native OCR binary.
  // A passing structural test alone says nothing about OCR glob semantics.
});

test("normal CI runs the pinned native OCR tests before verify", () => {
  const ci = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
  const workflow = Bun.YAML.parse(ci) as {
    jobs: Record<
      string,
      {
        needs?: string[];
        steps?: {
          run?: string;
          uses?: string;
          with?: Record<string, string>;
        }[];
        permissions?: Record<string, string>;
      }
    >;
  };
  expect(workflow.jobs.verify?.needs).toContain("ocr-rules");
  const job = workflow.jobs["ocr-rules"];
  expect(job?.permissions).toEqual({ contents: "read" });
  const run = job?.steps?.map((step) => step.run ?? "").join("\n");
  expect(run).toContain(".opencodereview/cli/package-lock.json");
  expect(run).toContain("npm ci --prefix");
  const manifest = JSON.parse(
    readFileSync(join(root, ".opencodereview/cli/package.json"), "utf8"),
  );
  const lock = JSON.parse(
    readFileSync(join(root, ".opencodereview/cli/package-lock.json"), "utf8"),
  );
  expect(manifest.dependencies["@alibaba-group/open-code-review"]).toBe(
    version,
  );
  expect(
    lock.packages["node_modules/@alibaba-group/open-code-review"].version,
  ).toBe(version);
  expect(run).toContain("test -x");
  expect(run).toContain("OCR_BIN=");
  expect(run).toContain(
    "bun scripts/flaky-tests.ts run -- bun test --retry=1 scripts/ocr-rules.test.ts",
  );
  const quarantine = job?.steps?.find(
    (step) => step.uses === "$/.github/actions/flaky-tests-quarantine",
  );
  expect(quarantine).toBeDefined();
  expect(quarantine?.with).toBeUndefined();
});

test("workflow pins deep review and preserves existing security boundaries", () => {
  const workflow = Bun.YAML.parse(
    readFileSync(
      join(root, ".github/workflows/opencode-review-nvidia.yml"),
      "utf8",
    ),
  ) as {
    on: Record<string, unknown>;
    permissions: Record<string, string>;
    concurrency: Record<string, unknown>;
    jobs: Record<
      string,
      {
        if: string;
        permissions: Record<string, string>;
        "timeout-minutes": number;
        steps: {
          id?: string;
          if?: string;
          uses?: string;
          with?: Record<string, string | number>;
        }[];
      }
    >;
  };
  const expr = (value: string) => ["$", "{{ ", value, " }}"].join("");
  expect(workflow.on).toEqual({
    pull_request_target: {
      branches: ["main"],
      types: ["opened", "synchronize", "reopened", "ready_for_review"],
    },
  });
  expect(workflow.permissions).toEqual({ contents: "read" });
  expect(workflow.concurrency).toEqual({
    group: `ocr-nvidia-${expr("github.repository")}-${expr("github.event.pull_request.number")}`,
    queue: "max",
    "cancel-in-progress": false,
  });
  const job = workflow.jobs.review;
  expect(job?.if.trim().replace(/\s+/g, " ")).toBe(
    "github.event.pull_request.head.repo.full_name == github.repository && github.event.sender.type != 'Bot' && github.actor != 'dependabot[bot]'",
  );
  expect(job?.permissions).toEqual({
    contents: "read",
    "pull-requests": "write",
  });
  expect(job?.["timeout-minutes"]).toBe(90);
  const freshness = job?.steps.find((step) => step.id === "freshness");
  expect(freshness?.with?.retries).toBe(2);
  expect(freshness?.with?.script).toContain(
    "core.setFailed('GitHub freshness check unavailable",
  );
  const review = job?.steps.find((step) =>
    step.uses?.startsWith("alibaba/open-code-review@"),
  );
  expect(review?.uses).toBe(
    "alibaba/open-code-review@90457245bcd4a0af3ad32856c8a4f03051c43e5f",
  );
  expect(freshness?.with?.script).toContain(
    "current.state === 'open' && !current.draft",
  );
  expect(freshness?.with?.script).toContain(
    "current.head.sha === expectedHead",
  );
  expect(review?.if).toBe("steps.freshness.outputs.current == 'true'");
  expect(review?.with).toMatchObject({
    llm_url: "https://integrate.api.nvidia.com/v1",
    llm_auth_token: expr("secrets.NVIDIA_API_KEY"),
    llm_model: "nvidia/nemotron-3.5-super-vl-120b-a12b",
    llm_protocol: "openai",
    llm_use_anthropic: "false",
    ocr_version: version,
    rule: ".opencodereview/rule.json",
    effort: "high",
    review_concurrency: "1",
    review_task_timeout: "20",
    max_tokens_budget: "500000",
    sticky_summary: "true",
    incremental: "true",
    checkpoint_range: "true",
    upload_artifacts: "false",
  });
  expect(JSON.parse(String(review?.with?.llm_extra_body))).toEqual({
    chat_template_kwargs: { enable_thinking: true },
  });
});

// Native CLI tests run in the required CI aggregate; local runs opt in: no API key, no LLM call, isolated HOME and
// synthetic git commits. Run with OCR_BIN pointing to the pinned executable.
function cli(args: string[], cwd: string, home: string) {
  const result = Bun.spawnSync([ocrBin ?? "", ...args], {
    cwd,
    env: {
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      HOME: home,
      OCR_NO_UPDATE: "1",
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(`OCR command failed: ${args[0]} (${result.exitCode})`);
  }
  return result.stdout.toString();
}

test.skipIf(!ocrBin)(
  "pinned OCR resolves each specialist and merges built-in rules",
  () => {
    const home = mkdtempSync(join(tmpdir(), "ocr-rules-home-"));
    try {
      expect(cli(["version"], root, home)).toContain(`v${version}`);
      for (const [path, specialist] of routes) {
        const resolved = cli(
          ["rules", "check", "--rule", ruleFile, "--color", "never", path],
          root,
          home,
        );
        expect(resolved).toContain("Source: Custom (--rule)");
        expect(resolved).toContain("System-Specific Rules");
        expect(resolved).toContain(`[MDE ${specialist}]`);
      }
      const paymentRoutes = [
        [
          "agent-mastra/src/tools/stripe-payment.ts",
          "**/*{stripe,payment,ticketing}*.{ts,tsx,js}",
        ],
        [
          "app/src/lib/payments/webhook.ts",
          "**/{stripe,payments,ticketing}/**/*.{ts,tsx,js}",
        ],
        [
          "agent-mastra/src/stripe/checkout.ts",
          "**/{stripe,payments,ticketing}/**/*.{ts,tsx,js}",
        ],
      ] as const;
      for (const [path, pattern] of paymentRoutes) {
        const resolved = cli(
          ["rules", "check", "--rule", ruleFile, "--color", "never", path],
          root,
          home,
        );
        expect(resolved.split("\n")).toContain(`Pattern: ${pattern}`);
      }
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  },
  30_000,
);

test.skipIf(!ocrBin)(
  "pinned OCR preview includes regression tests and excludes secret paths",
  () => {
    const directory = mkdtempSync(join(tmpdir(), "ocr-coverage-"));
    try {
      const repo = join(directory, "repo");
      const home = join(directory, "home");
      mkdirSync(repo);
      mkdirSync(home);
      const git = (...args: string[]) => {
        const result = Bun.spawnSync(
          [
            "git",
            "-c",
            "user.name=OCR QA",
            "-c",
            "user.email=qa@example.invalid",
            ...args,
          ],
          {
            cwd: repo,
            env: {
              PATH: process.env.PATH ?? "/usr/bin:/bin",
              HOME: home,
              GIT_CONFIG_NOSYSTEM: "1",
            },
            stdout: "pipe",
            stderr: "pipe",
          },
        );
        expect(result.exitCode).toBe(0);
      };
      git("init", "-q");
      git("commit", "--allow-empty", "-qm", "base");
      // ~140 KB of distinct synthetic Markdown, comparable to the largest MDE plan.
      const largePlan = Array.from(
        { length: 1800 },
        (_, i) =>
          `## Step ${i}: Verify authorized actor, durable receipt, retry and persisted evidence.\n`,
      ).join("");
      expect(Buffer.byteLength(largePlan)).toBeGreaterThan(140_000);
      const largePlanPath = "docs/mde/plan/events/large-plan.md";
      const excludedAudit = "docs/mde/plan/uiux/08-uiux-plan.md";
      const selected = {
        "supabase/probes/business_rls.sql": "select 1;\n",
        "supabase/probes/run_identity_local.sh": "exit 0\n",
        "agent-mastra/src/mastra/delegation.test.ts": "export const x = 1;\n",
        "app/tests/a2ui.test.tsx": "export const x = 1;\n",
        "shared/agent-authorisation.test.ts": "export const x = 1;\n",
        ".github/workflows/check.yml": "name: Test\n",
        "examples/mde/data/Ingress.Dockerfile": "FROM scratch\n",
        "examples/mde/data/Caddyfile": ":8080\n",
        "docs/1password.md": "# Synthetic credential guidance\n",
        "app/src/routes/_authed.tsx": "export const x = 1;\n",
        "docs/mde/plan/multiuser-rentals/01-identity-and-session.md":
          "# Synthetic plan\n",
        "docs/mde/plan/multiuser-rentals/02-database-and-transactions.md":
          "# Synthetic plan\n",
        "docs/mde/plan/multiuser-rentals/03-mastra-and-tools.md":
          "# Synthetic plan\n",
        "docs/mde/plan/multiuser-rentals/04-qa-and-acceptance.md":
          "# Synthetic plan\n",
        "docs/mde/plan/multiuser-rentals/README.md": "# Synthetic plan\n",
        "docs/mde/prd.md": "# Synthetic plan\n",
        "docs/mde/platform/README.md": "# Synthetic platform\n",
        "docs/mde/platform/runtime/architecture.md":
          "# Synthetic architecture\n",
        [largePlanPath]: largePlan,
      };
      const secrets = [
        ".env",
        "app/.env.local",
        "uppercase/.ENV.LOCAL",
        ".ssh/id_rsa",
      ];
      const templates = [
        "templates/.env.example",
        "app/.env.sample",
        "examples/mde/.env.template",
        ".ENV.EXAMPLE",
        "mixed-case/.EnV.SaMpLe",
      ];
      // Keep review scope targeted: other Markdown and data are not opted in.
      const outsidePlanScope = [
        "docs/mde/data/qa-notes.md",
        "docs/unrelated.md",
      ];
      const files = {
        ...selected,
        [excludedAudit]: largePlan,
        ...Object.fromEntries(
          outsidePlanScope.map((path) => [path, "# Synthetic notes\n"]),
        ),
        ...Object.fromEntries(
          [...secrets, ...templates].map((path) => [path, "synthetic only\n"]),
        ),
      };
      // Case variants must remain distinct on case-insensitive filesystems.
      expect(
        new Set(Object.keys(files).map((path) => path.toLowerCase())).size,
      ).toBe(Object.keys(files).length);
      for (const [path, content] of Object.entries(files)) {
        const target = join(repo, path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, content);
      }
      git("add", "-f", ".");
      git("commit", "-qm", "synthetic changed files");
      const report = JSON.parse(
        cli(
          [
            "review",
            "--repo",
            repo,
            "--from",
            "HEAD~1",
            "--to",
            "HEAD",
            "--preview",
            "--format",
            "json",
            "--rule",
            ruleFile,
            "--color",
            "never",
          ],
          repo,
          home,
        ),
      ) as {
        files: {
          path: string;
          will_review: boolean;
          exclude_reason?: string;
        }[];
      };
      for (const path of Object.keys(selected)) {
        expect(
          report.files.find((file) => file.path === path)?.will_review,
        ).toBe(true);
      }
      for (const path of secrets) {
        const file = report.files.find((entry) => entry.path === path);
        expect(file?.will_review).toBe(false);
        expect(file?.exclude_reason).toBe("secret_exclude");
      }
      for (const path of templates) {
        const file = report.files.find((entry) => entry.path === path);
        expect(file?.will_review).toBe(false);
        expect(file?.exclude_reason).toBe("user_exclude");
      }
      for (const path of outsidePlanScope) {
        const file = report.files.find((entry) => entry.path === path);
        expect(file?.will_review).toBe(false);
        expect(file?.exclude_reason).toBe("unsupported_ext");
      }
      const audit = report.files.find((entry) => entry.path === excludedAudit);
      expect(audit?.will_review).toBe(false);
      expect(audit?.exclude_reason).toBe("user_exclude");
      expect(report.files.length).toBe(Object.keys(files).length);
      // Probe a wide native cap range rather than assume an exact bytes/token
      // conversion. Both boundaries must hold on the pinned CLI; a tokenizer
      // change at a future upgrade requires revalidating this regression.
      const generous = JSON.parse(
        cli(
          [
            "review",
            "--repo",
            repo,
            "--from",
            "HEAD~1",
            "--to",
            "HEAD",
            "--preview",
            "--format",
            "json",
            "--rule",
            ruleFile,
            "--max-tokens",
            "200000",
            "--color",
            "never",
          ],
          repo,
          home,
        ),
      ) as typeof report;
      expect(
        generous.files.find((entry) => entry.path === largePlanPath)
          ?.will_review,
      ).toBe(true);
      expect(
        generous.files.find((entry) => entry.path === excludedAudit)
          ?.exclude_reason,
      ).toBe("user_exclude");
      // Explicitly exercise the native per-diff ceiling separately from the pilot default.
      const capped = JSON.parse(
        cli(
          [
            "review",
            "--repo",
            repo,
            "--from",
            "HEAD~1",
            "--to",
            "HEAD",
            "--preview",
            "--format",
            "json",
            "--rule",
            ruleFile,
            "--max-tokens",
            "1000",
            "--color",
            "never",
          ],
          repo,
          home,
        ),
      ) as typeof report;
      const oversized = capped.files.find(
        (entry) => entry.path === largePlanPath,
      );
      expect(oversized?.will_review).toBe(false);
      expect(oversized?.exclude_reason).toBe("too_large");
      expect(
        capped.files.find(
          (entry) => entry.path === "app/src/routes/_authed.tsx",
        )?.will_review,
      ).toBe(true);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  },
  30_000,
);
