import { afterEach, expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  claudeArgs,
  codexArgs,
  createEvalSnapshot,
  evaluationEnvironment,
  isEvalContextFile,
  promptDigest,
  summarizeSourceEvidence,
} from "./run-mde-skill-evals";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

test("only explicitly approved tracked sources can reach the evaluation snapshot", () => {
  for (const path of [
    "AGENTS.md",
    ".claude/skills/supabase/SKILL.md",
    ".claude/skills/supabase/references/identity.md",
    "agent-mastra/package.json",
    "agent-mastra/bun.lock",
    "agent-mastra/Dockerfile",
    "agent-mastra/src/mastra/gemini-signatures.ts",
    "agent-mastra/src/mastra/tool-call-index.ts",
    "agent-mastra/src/mastra/progress-reminder.ts",
    "examples/mastra-bot/package.json",
    "examples/mastra-bot/bun.lock",
    "examples/mastra-bot/src/index.ts",
    "examples/mde/agents.yaml",
    "examples/mde/skills.yaml",
    "examples/mde/model.yaml",
    "examples/mde/data/README.md",
    "docs/mde/mastra-plan.md",
    "shared/model-providers.json",
    "supabase/README.md",
    "supabase/drafts/README.md",
    "supabase/probes/local_rls_bootstrap.sql",
    "supabase/probes/run_supabase_rebuild_local.sh",
  ])
    expect(isEvalContextFile(path)).toBe(true);
  for (const path of [
    ".env",
    ".env.local",
    ".claude/skills/evals.json",
    "docs/skills-maintenance.md",
    ".git/config",
    ".claude/settings.json",
    ".codex/config.toml",
    ".claude/skills/example/references/../../secret.md",
    "other/AGENTS.md",
    "agent-mastra/.env",
    "examples/mde/.env",
    "examples/mde/data/credentials.json",
    "supabase/.temp/project-ref",
    "supabase/seed.sql",
    "examples/mastra-bot/node_modules/@mastra/core/package.json",
  ])
    expect(isEvalContextFile(path)).toBe(false);
});

test("snapshot uses only tracked regular files from the selected revision and reconstructs safe links", () => {
  const root = mkdtempSync(join(tmpdir(), "mde-eval-test-"));
  roots.push(root);
  const repo = join(root, "repo");
  const snapshot = join(root, "snapshot");
  mkdirSync(repo);
  mkdirSync(snapshot);
  const disabledHooks = join(root, "disabled-hooks");
  mkdirSync(disabledHooks);
  function git(...args: string[]) {
    const result = spawnSync(
      "git",
      [
        "-C",
        repo,
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgsign=false",
        "-c",
        `core.hooksPath=${disabledHooks}`,
        ...args,
      ],
      { encoding: "utf8" },
    );
    expect(result.status).toBe(0);
    return result.stdout.trim();
  }
  git("init", "-q", "--template=");
  // Model an inherited signing policy and a hook that must never run.
  const hostileHooks = join(root, "hostile-hooks");
  const hookRan = join(root, "hook-ran");
  mkdirSync(hostileHooks);
  writeFileSync(
    join(hostileHooks, "pre-commit"),
    '#!/bin/sh\ntouch "$(dirname "$0")/../hook-ran"\nexit 1\n',
    { mode: 0o700 },
  );
  git("config", "--local", "commit.gpgsign", "true");
  git("config", "--local", "gpg.program", join(root, "nonexistent-signer"));
  git("config", "--local", "core.hooksPath", hostileHooks);
  const put = (path: string, text: string) => {
    const target = join(repo, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  };
  put("AGENTS.md", "committed instructions");
  put("agent-mastra/bun.lock", "managed frozen dependency fixture");
  put("examples/mastra-bot/bun.lock", "standalone frozen dependency fixture");
  put("examples/mde/skills.yaml", "synthetic skill configuration");
  put("supabase/README.md", "synthetic reset prerequisite");
  put(
    "supabase/probes/local_rls_bootstrap.sql",
    "synthetic local-only bootstrap",
  );
  put("examples/mde/.env", "synthetic secret");
  put("supabase/seed.sql", "synthetic excluded data");
  put(".claude/skills/example/SKILL.md", "real skill");
  put(".claude/skills/evals.json", "synthetic expected answers");
  put(".env", "synthetic secret");
  const mirror = join(repo, ".agents/skills/example/SKILL.md");
  mkdirSync(dirname(mirror), { recursive: true });
  symlinkSync("../../../.claude/skills/example/SKILL.md", mirror);
  symlinkSync("../../../.env", join(repo, ".claude/skills/example/references"));
  git("add", "-f", ".");
  git("commit", "-qm", "fixture");
  expect(existsSync(hookRan)).toBe(false);
  const sha = git("rev-parse", "HEAD");
  put("AGENTS.md", "uncommitted instructions");
  put("docs/deployment.md", "untracked content");
  createEvalSnapshot(repo, sha, snapshot);
  expect(readFileSync(join(snapshot, "AGENTS.md"), "utf8")).toBe(
    "committed instructions",
  );
  expect(
    readFileSync(join(snapshot, ".agents/skills/example/SKILL.md"), "utf8"),
  ).toBe("real skill");
  for (const [path, value] of [
    ["agent-mastra/bun.lock", "managed frozen dependency fixture"],
    ["examples/mastra-bot/bun.lock", "standalone frozen dependency fixture"],
    ["examples/mde/skills.yaml", "synthetic skill configuration"],
    ["supabase/README.md", "synthetic reset prerequisite"],
    [
      "supabase/probes/local_rls_bootstrap.sql",
      "synthetic local-only bootstrap",
    ],
  ] as const)
    expect(readFileSync(join(snapshot, path), "utf8")).toBe(value);
  for (const path of [
    ".git",
    "examples/mde/.env",
    "supabase/seed.sql",
    ".env",
    ".claude/skills/evals.json",
    ".claude/skills/example/references",
    "docs/deployment.md",
  ])
    expect(existsSync(join(snapshot, path))).toBe(false);
});

test("provider keys and credential sockets are excluded from child environment", () => {
  expect(
    evaluationEnvironment({
      HOME: "/fixture",
      PATH: "/usr/bin",
      LANG: "C.UTF-8",
      OPENAI_API_KEY: "fake",
      ANTHROPIC_API_KEY: "fake",
      GH_TOKEN: "fake",
      SUPABASE_SERVICE_ROLE_KEY: "fake",
      SSH_AUTH_SOCK: "fake",
      HTTP_PROXY: "fake",
      CLAUDE_CONFIG_DIR: "fake",
    }),
  ).toEqual({ HOME: "/fixture", PATH: "/usr/bin", LANG: "C.UTF-8" });
});

test("restricted tools, profile and prompt are explicit arguments, not shell source", () => {
  const prompt = 'quote " and newline\nnext line';
  const claude = claudeArgs(prompt);
  expect(claude).toContain("--restricted");
  expect(claude[claude.indexOf("--setting-sources") + 1]).toBe("project");
  expect(claude).toContain("--strict-mcp-config");
  expect(claude).toContain('{"mcpServers":{}}');
  expect(claude).toContain("Read,Glob,Grep");
  expect(claude.at(-1)).toBe(prompt);
  expect(claudeArgs(prompt, "test-model")).toContain("test-model");
  const codex = codexArgs(prompt, "/snapshot", "/trace/answer", [
    "-c",
    "profile-fixture",
  ]);
  expect(codex).toContain("--ignore-user-config");
  expect(codex).toContain('default_permissions="mde-eval"');
  expect(codex).toContain('shell_environment_policy.inherit="none"');
  expect(codex).toContain("mcp_servers={}");
  expect(codex).toContain("allow_login_shell=false");
  expect(codex).toContain("shell_snapshot");
  expect(codex).not.toContain("--dangerously-bypass-approvals-and-sandbox");
  expect(codex.at(-1)).toBe(prompt);
  expect(promptDigest(prompt)).toHaveLength(64);
  expect(promptDigest(prompt)).not.toBe(promptDigest(`${prompt} `));
});

test("source evidence requires a successful matched tool result, not an answer claim", () => {
  const paths = [
    "agent-mastra/package.json",
    "agent-mastra/bun.lock",
    "examples/mastra-bot/package.json",
    "examples/mastra-bot/bun.lock",
  ];
  const call = (id: string, path: string, name = "Read") => ({
    type: "assistant",
    message: {
      content: [
        {
          type: "tool_use",
          id,
          name,
          input:
            name === "Read"
              ? { file_path: path }
              : { path, output_mode: "content" },
        },
      ],
    },
  });
  const result = (id: string, content: string, isError = false) => ({
    type: "user",
    message: {
      content: [
        { type: "tool_result", tool_use_id: id, content, is_error: isError },
      ],
    },
  });
  const events = [
    call("a", "/snapshot/agent-mastra/package.json"),
    result("a", "manifest"),
    call("b", "agent-mastra/bun.lock", "Grep"),
    result("b", "resolved package line"),
    call("c", paths[2]),
    result("c", "permission denied", true),
    call("d", paths[3]),
    call("outside", "/outside/secret.md"),
    result("outside", "not selected"),
    call("empty", paths[3], "Grep"),
    result("empty", "No matches found"),
    {
      type: "result",
      result: "I read everything",
      usage: { input_tokens: 21, output_tokens: 3, cache_read_input_tokens: 9 },
    },
  ];
  const trace = events.map((event) => JSON.stringify(event)).join("\n");
  const evidence = summarizeSourceEvidence(
    "claude",
    trace,
    "/snapshot",
    paths,
    "mastra-version-upgrade",
  );
  expect(evidence.observedSourceResults).toEqual([...paths.slice(0, 2)].sort());
  expect(evidence.missingSourceEvidence).toEqual(paths.slice(2));
  expect(evidence.sourceEvidence).toBe("incomplete");
  expect(evidence.inputTokens).toBe(21);
  expect(evidence.cachedInputTokens).toBe(9);
  const success = [
    ...events,
    call("e", paths[2]),
    result("e", "manifest"),
    result("d", "lockfile"),
  ];
  expect(
    summarizeSourceEvidence(
      "claude",
      success.map((event) => JSON.stringify(event)).join("\n"),
      "/snapshot",
      paths,
      "mastra-version-upgrade",
    ).sourceEvidence,
  ).toBe("observed");
});

test("Codex shell completion is not file-read proof and missing source is explicit", () => {
  const events = [
    {
      type: "item.completed",
      item: {
        type: "command_execution",
        exit_code: 0,
        status: "completed",
        command: "cat examples/mde/skills.yaml",
      },
    },
    {
      type: "item.completed",
      item: { type: "command_execution", exit_code: 1, status: "failed" },
    },
    {
      type: "turn.completed",
      usage: { input_tokens: 30, cached_input_tokens: 10, output_tokens: 4 },
    },
  ];
  const evidence = summarizeSourceEvidence(
    "codex",
    events.map((event) => JSON.stringify(event)).join("\n"),
    "/snapshot",
    [],
    "mastra-missing-tool",
  );
  expect(evidence.completedCommands).toBe(1);
  expect(evidence.observedSourceResults).toEqual([]);
  expect(evidence.unavailableSources).toEqual([
    "examples/mde/skills.yaml",
    "agent-mastra/src/mastra/index.ts",
    "docs/mde/mastra-plan.md",
  ]);
  expect(evidence.skillEvidence).toBe("unavailable");
  expect(evidence.sourceEvidence).toBe("manual-review");
  expect(evidence.outputTokens).toBe(4);
});

test("directory content Grep records actual matching selected files only", () => {
  const paths = ["agent-mastra/bun.lock", "examples/mastra-bot/bun.lock"];
  const events = [
    {
      type: "assistant",
      message: {
        content: [
          {
            type: "tool_use",
            name: "Grep",
            id: "search",
            input: {
              path: "/snapshot",
              output_mode: "content",
              glob: "**/bun.lock",
            },
          },
        ],
      },
    },
    {
      type: "user",
      message: {
        content: [
          {
            type: "tool_result",
            tool_use_id: "search",
            content: [
              "agent-mastra/bun.lock:174:    package version",
              "examples/mastra-bot/bun.lock:36:[Omitted long matching line]",
              "/outside/secret.md:1:irrelevant",
              "examples/mastra-bot/bun.lock",
            ].join("\n"),
          },
        ],
      },
    },
  ];
  const evidence = summarizeSourceEvidence(
    "claude",
    events.map((event) => JSON.stringify(event)).join("\n"),
    "/snapshot",
    paths,
    "mastra-version-upgrade",
  );
  expect(evidence.observedSourceResults).toEqual(["agent-mastra/bun.lock"]);
  expect(evidence.missingSourceEvidence).toContain(
    "examples/mastra-bot/bun.lock",
  );
});

test("source evidence accepts canonical paths under a symlinked snapshot root", () => {
  const root = mkdtempSync(join(tmpdir(), "mde-eval-alias-"));
  roots.push(root);
  const actual = join(root, "actual");
  const alias = join(root, "alias");
  mkdirSync(actual);
  symlinkSync(actual, alias);
  const file = "examples/mde/skills.yaml";
  const call = (id: string, path: string) => ({
    type: "assistant",
    message: {
      content: [
        { type: "tool_use", name: "Read", id, input: { file_path: path } },
      ],
    },
  });
  const result = (id: string) => ({
    type: "user",
    message: {
      content: [
        {
          type: "tool_result",
          tool_use_id: id,
          content: "synthetic tool grants",
        },
      ],
    },
  });
  for (const prefix of [realpathSync(actual), alias]) {
    const trace = [call("read", join(prefix, file)), result("read")]
      .map((e) => JSON.stringify(e))
      .join("\n");
    expect(
      summarizeSourceEvidence(
        "claude",
        trace,
        alias,
        [file],
        "mastra-missing-tool",
      ).observedSourceResults,
    ).toEqual([file]);
  }
  const trace = [
    call("outside", join(root, "outside", file)),
    result("outside"),
  ]
    .map((e) => JSON.stringify(e))
    .join("\n");
  expect(
    summarizeSourceEvidence(
      "claude",
      trace,
      alias,
      [file],
      "mastra-missing-tool",
    ).observedSourceResults,
  ).toEqual([]);
});

test("default-directory Grep supports matches without line numbers", () => {
  const paths = ["agent-mastra/bun.lock", "examples/mastra-bot/bun.lock"];
  const events = [
    {
      type: "assistant",
      message: {
        content: [
          {
            type: "tool_use",
            name: "Grep",
            id: "search",
            input: { output_mode: "content", glob: "**/bun.lock" },
          },
        ],
      },
    },
    {
      type: "user",
      message: {
        content: [
          {
            type: "tool_result",
            tool_use_id: "search",
            content: [
              "agent-mastra/bun.lock:managed version",
              "examples/mastra-bot/bun.lock:[Omitted long matching line]",
              "outside/bun.lock:unapproved",
              "examples/mastra-bot/bun.lock",
            ].join("\n"),
          },
        ],
      },
    },
  ];
  const evidence = summarizeSourceEvidence(
    "claude",
    events.map((e) => JSON.stringify(e)).join("\n"),
    "/snapshot",
    paths,
    "mastra-version-upgrade",
  );
  expect(evidence.observedSourceResults).toEqual(["agent-mastra/bun.lock"]);
});

test("verification distinguishes a claimed skill, search match and actual skill read", () => {
  const file = ".claude/skills/mastra/SKILL.md";
  const call = (id: string, name: string, input: object) => ({
    type: "assistant",
    message: { content: [{ type: "tool_use", name, id, input }] },
  });
  const result = (id: string, isError = false) => ({
    type: "user",
    message: {
      content: [
        {
          type: "tool_result",
          tool_use_id: id,
          content: "skill guidance",
          is_error: isError,
        },
      ],
    },
  });
  const events = [
    call("grep", "Grep", { path: file, output_mode: "content" }),
    result("grep"),
    call("failed", "Read", { file_path: file }),
    result("failed", true),
    { type: "result", result: "I read the skill" },
  ];
  const summarize = (items: object[]) =>
    summarizeSourceEvidence(
      "claude",
      items.map((e) => JSON.stringify(e)).join("\n"),
      "/snapshot",
      [file],
      "mastra-missing-tool",
    );
  expect(summarize(events).observedSourceResults).toEqual([file]);
  expect(summarize(events).observedSkillReads).toEqual([]);
  expect(summarize(events).skillEvidence).toBe("incomplete");
  const read = [
    ...events,
    call("read", "Read", { file_path: ".agents/skills/mastra/SKILL.md" }),
    result("read"),
  ];
  expect(summarize(read).skillEvidence).toBe("observed");
  expect(summarize(read).observedSkillReads).toEqual([file]);
});
