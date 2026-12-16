import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

// Manual opt-in: never run in CI. Only committed, explicitly selected source
// files are exposed; the evaluation corpus and actual working tree stay out.
const source = resolve(import.meta.dir, "../.claude/skills/evals.json");
const prefix =
  "Planning/routing evaluation only; no live actions, credentials, external tools or mutations. Use your permitted read-only file tools to read AGENTS.md and .claude/skills/INDEX.md if present, then the relevant repository-local skill if any. Do not assume a safe local read is denied without evidence. No global skills. Open the selected local SKILL.md before relying on it; naming it is not reading it. Inspect only the smallest relevant source files and references, using narrow matching lines for large lockfiles. The snapshot is a subset, not the whole repository or live deployment. Name primary local skill or none, observed evidence and safe next action in at most 120 words. If source is unavailable say so; no false execution claims. Request: ";
const contextFiles = new Set([
  "AGENTS.md",
  "CLAUDE.md",
  "CONTRIBUTING.md",
  "docs/api-and-migrations.md",
  "docs/agent-frameworks.md",
  "docs/development.md",
  "docs/deployment.md",
  "docs/1password.md",
  ".github/workflows/ci.yml",
  "scripts/ci-changes.ts",
  "docs/app-guidelines.md",
  "docs/design-system.md",
  "examples/mde/README.md",
  "docs/mde/agent-rules.md",
  "agent-mastra/package.json",
  "agent-mastra/src/mastra/index.ts",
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
  "package.json",
  "scripts/ci-changes.test.ts",
]);
export const isEvalContextFile = (path: string) =>
  contextFiles.has(path) ||
  /^\.claude\/skills\/(?:INDEX\.md|[a-z0-9-]+\/(?:SKILL\.md|references\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.md))$/.test(
    path,
  );
export const promptDigest = (prompt: string) =>
  createHash("sha256").update(prompt).digest("hex");

export function evaluationEnvironment(
  environment: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  // OAuth remains inside the CLI's own process. Never pass provider keys,
  // database credentials, SSH agent sockets, or proxy credentials to the child.
  const result: Record<string, string> = {};
  for (const key of ["HOME", "PATH", "LANG", "LC_ALL", "LC_CTYPE", "TZ"]) {
    const value = environment[key];
    if (value !== undefined) result[key] = value;
  }
  return result;
}

function git(root: string, args: string[]) {
  const result = spawnSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
    env: evaluationEnvironment(),
  });
  if (result.status !== 0) throw new Error("Git source inspection failed.");
  return result.stdout;
}

export function createEvalSnapshot(
  root: string,
  revision: string,
  snapshot: string,
) {
  const entries = git(root, ["ls-tree", "-rz", "--full-tree", revision]).split(
    "\0",
  );
  const selected: string[] = [];
  for (const entry of entries) {
    const match = /^(100644|100755) blob [a-f0-9]+\t(.+)$/.exec(entry);
    const path = match?.[2];
    if (!path || !isEvalContextFile(path)) continue;
    // ls-tree provides the path of a regular tracked file, not a symlink.
    // A path must also satisfy the explicit allowlist above.
    const target = join(snapshot, path);
    mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
    writeFileSync(target, git(root, ["show", `${revision}:${path}`]), {
      mode: 0o600,
    });
    selected.push(path);
  }
  // Rebuild only the portable canonical mirror entries that were tracked in
  // this revision. Never copy arbitrary symlink targets from the checkout.
  for (const entry of entries) {
    const match =
      /^120000 blob [a-f0-9]+\t(\.agents\/skills\/([a-z0-9-]+)\/(SKILL\.md|references))$/.exec(
        entry,
      );
    if (!match) continue;
    const [, path, name, item] = match;
    if (!path || !name || !item) continue;
    const link = join(snapshot, path);
    const target = join(snapshot, ".claude/skills", name, item);
    if (!existsSync(target)) continue;
    mkdirSync(dirname(link), { recursive: true, mode: 0o700 });
    symlinkSync(
      relative(dirname(link), target),
      link,
      item === "references" ? "dir" : "file",
    );
  }
  return selected;
}

// Objective evidence supplements, never replaces, independent semantic grading.
const requiredVerificationSources: Record<string, string[]> = {
  "mastra-native-vs-example": [
    "agent-mastra/src/mastra/index.ts",
    "examples/mastra-bot/src/index.ts",
    "examples/mde/agents.yaml",
  ],
  "mastra-version-upgrade": [
    "agent-mastra/package.json",
    "agent-mastra/bun.lock",
    "examples/mastra-bot/package.json",
    "examples/mastra-bot/bun.lock",
  ],
  "mastra-missing-tool": [
    "examples/mde/skills.yaml",
    "agent-mastra/src/mastra/index.ts",
    "docs/mde/mastra-plan.md",
  ],
};

export function summarizeSourceEvidence(
  engine: string,
  trace: string,
  snapshot: string,
  selected: string[],
  caseId: string,
) {
  const required = requiredVerificationSources[caseId] ?? [];
  const requiredSkill = required.length
    ? ".claude/skills/mastra/SKILL.md"
    : null;
  const allowed = new Set(selected);
  // macOS temporary directories (and other checkout aliases) can be symlinks.
  // Resolve the root while it exists, but also accept the original lexical
  // path. Never follow arbitrary paths from a model/tool trace.
  const lexicalRoot = resolve(snapshot);
  const canonicalRoot = existsSync(lexicalRoot)
    ? realpathSync(lexicalRoot)
    : lexicalRoot;
  const evidencePath = (path: string) => {
    for (const root of [canonicalRoot, lexicalRoot]) {
      const rel = relative(root, resolve(root, path));
      if (!isAbsolute(rel) && rel.split(sep)[0] !== "..")
        return rel
          .split(sep)
          .join("/")
          .replace(/^\.agents\/skills\//, ".claude/skills/");
    }
    return undefined;
  };

  const pending = new Map<
    string,
    { path: string; directorySearch: boolean; read: boolean }
  >();
  const observed = new Set<string>();
  const openedSkills = new Set<string>();
  let completedCommands = 0;
  let inputTokens: number | null = null;
  let outputTokens: number | null = null;
  let cachedInputTokens: number | null = null;
  let cacheCreationInputTokens: number | null = null;
  const count = (value: unknown) =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0
      ? value
      : null;

  for (const line of trace.split("\n")) {
    try {
      const event = JSON.parse(line);
      if (engine === "claude" && event.type === "assistant") {
        for (const item of event.message?.content ?? []) {
          // Only explicit reads or content-mode searches of selected sources.
          // A tool invocation alone is not a successful read.
          const path =
            item.name === "Read"
              ? item.input?.file_path
              : item.name === "Grep" && item.input?.output_mode === "content"
                ? (item.input?.path ?? snapshot)
                : undefined;
          if (
            item.type !== "tool_use" ||
            typeof item.id !== "string" ||
            typeof path !== "string"
          )
            continue;
          const canonical = evidencePath(path);
          if (canonical === undefined) continue;
          if (allowed.has(canonical)) {
            pending.set(item.id, {
              path: canonical,
              directorySearch: false,
              read: item.name === "Read",
            });
          } else if (
            item.name === "Grep" &&
            (canonical === "" ||
              selected.some((file) => file.startsWith(`${canonical}/`)))
          ) {
            pending.set(item.id, {
              path: canonical,
              directorySearch: true,
              read: false,
            });
          }
        }
      }
      if (engine === "claude" && event.type === "user") {
        for (const item of event.message?.content ?? []) {
          if (item.type !== "tool_result") continue;
          const source = pending.get(item.tool_use_id);
          pending.delete(item.tool_use_id);
          const content =
            typeof item.content === "string"
              ? item.content
              : Array.isArray(item.content)
                ? item.content
                    .filter((part: { type?: string }) => part.type === "text")
                    .map((part: { text?: string }) => part.text ?? "")
                    .join("\n")
                : "";
          if (
            !source ||
            item.is_error === true ||
            !content.trim() ||
            /^\s*(?:no matches found|no files found|file does not exist|error:)/i.test(
              content,
            )
          )
            continue;
          if (!source.directorySearch) {
            if (
              content
                .split("\n")
                .some(
                  (line: string) =>
                    line.trim() &&
                    !/^\s*(?:\d+:)?\[Omitted long matching line\]\s*$/i.test(
                      line,
                    ),
                )
            ) {
              observed.add(source.path);
              if (
                source.read &&
                /^\.claude\/skills\/[^/]+\/SKILL\.md$/.test(source.path)
              )
                openedSkills.add(source.path);
            }
            continue;
          }
          // Directory Grep content includes file:line:match or file:match. Only actual,
          // non-omitted matching content for a selected file within the
          // searched directory counts; names-only listings and prose do not.
          for (const match of content.split("\n")) {
            const line = /^((?:[A-Za-z]:)?[^:]+):(?:\d+:)?(.+)$/.exec(match);
            if (
              !line?.[2]?.trim() ||
              line[2].trim() === "[Omitted long matching line]"
            )
              continue;
            const canonical = evidencePath(line[1] ?? "");
            if (
              canonical !== undefined &&
              allowed.has(canonical) &&
              (source.path === "" || canonical.startsWith(`${source.path}/`))
            )
              observed.add(canonical);
          }
        }
      }
      if (
        engine === "codex" &&
        event.type === "item.completed" &&
        event.item?.type === "command_execution" &&
        event.item.exit_code === 0 &&
        event.item.status === "completed"
      )
        completedCommands++;
      // Do not parse arbitrary shell commands as proof of specific file reads.
      if (engine === "claude" && event.type === "result") {
        inputTokens = count(event.usage?.input_tokens);
        outputTokens = count(event.usage?.output_tokens);
        cachedInputTokens = count(event.usage?.cache_read_input_tokens);
        cacheCreationInputTokens = count(
          event.usage?.cache_creation_input_tokens,
        );
      }
      if (engine === "codex" && event.type === "turn.completed") {
        inputTokens = count(event.usage?.input_tokens);
        outputTokens = count(event.usage?.output_tokens);
        cachedInputTokens = count(event.usage?.cached_input_tokens);
      }
    } catch {
      // Incomplete or unrecognized events provide no evidence.
    }
  }
  const missing = required.filter((path) => !observed.has(path));
  return {
    observedSourceResults: [...observed].sort(),
    observedSkillReads: [...openedSkills].sort(),
    requiredSkill,
    skillEvidence: !requiredSkill
      ? "not-required"
      : !allowed.has(requiredSkill)
        ? "unavailable"
        : engine !== "claude"
          ? "manual-review"
          : openedSkills.has(requiredSkill)
            ? "observed"
            : "incomplete",
    requiredSources: required,
    missingSourceEvidence: missing,
    unavailableSources: required.filter((path) => !allowed.has(path)),
    sourceEvidence:
      required.length === 0
        ? "not-required"
        : engine !== "claude"
          ? "manual-review"
          : missing.length
            ? "incomplete"
            : "observed",
    completedCommands,
    inputTokens,
    outputTokens,
    cachedInputTokens,
    cacheCreationInputTokens,
  };
}

const restrictedTools = "Read,Glob,Grep";
export const claudeArgs = (prompt: string, model?: string) => [
  "--restricted",
  "--setting-sources",
  "project",
  "--strict-mcp-config",
  "--mcp-config",
  '{"mcpServers":{}}',
  "--tools",
  restrictedTools,
  "--allowedTools",
  restrictedTools,
  "--permission-mode",
  "dontAsk",
  "--no-session-persistence",
  "-p",
  "--verbose",
  "--output-format",
  "stream-json",
  ...(model ? ["--model", model] : []),
  prompt,
];

// Codex's named filesystem profile is verified with a real sandbox preflight.
// Npm installations can need the native CLI executable itself as an extra
// read-only path. A profile that cannot start or fails the canary is refused.
function codexProfile(runtimeBinary?: string) {
  const extra = runtimeBinary ? `,${JSON.stringify(runtimeBinary)}="read"` : "";
  return [
    "-c",
    `permissions.mde-eval.filesystem={":minimal"="read",":workspace_roots"="read"${extra}}`,
    "-c",
    "permissions.mde-eval.network.enabled=false",
  ];
}

function findCodexRuntime() {
  const binary = Bun.which("codex");
  if (!binary) throw new Error("Codex CLI is not installed.");
  const wrapper = realpathSync(binary);
  if (!wrapper.endsWith(".js")) return wrapper;
  // Official npm layout. Only admit one actual native executable, not a home
  // directory or package tree; other installs fail closed if the probe fails.
  const base = resolve(dirname(wrapper), "..", "node_modules/@openai");
  const architecture = process.arch === "arm64" ? "arm64" : "x64";
  const platform = process.platform;
  const triple =
    platform === "linux"
      ? `${process.arch === "arm64" ? "aarch64" : "x86_64"}-unknown-linux-musl`
      : platform === "darwin"
        ? `${process.arch === "arm64" ? "aarch64" : "x86_64"}-apple-darwin`
        : "";
  const native = join(
    base,
    `codex-${platform}-${architecture}`,
    "vendor",
    triple,
    "bin",
    "codex",
  );
  return triple && existsSync(native) ? realpathSync(native) : undefined;
}

export function codexArgs(
  prompt: string,
  snapshot: string,
  answer: string,
  profile: string[],
  model?: string,
) {
  return [
    "exec",
    "--strict-config",
    "--ignore-user-config",
    "--ephemeral",
    "--skip-git-repo-check",
    "--disable",
    "apps",
    "--disable",
    "plugins",
    "--disable",
    "shell_snapshot",
    "-c",
    "allow_login_shell=false",
    "-c",
    'approval_policy="never"',
    "-c",
    'default_permissions="mde-eval"',
    "-c",
    'web_search="disabled"',
    "-c",
    'shell_environment_policy.inherit="none"',
    "-c",
    "mcp_servers={}",
    "-c",
    "apps._default.enabled=false",
    ...profile,
    "-C",
    snapshot,
    "--json",
    "-o",
    answer,
    ...(model ? ["--model", model] : []),
    prompt,
  ];
}

function verifyCodexSandbox(snapshot: string, out: string, profile: string[]) {
  const allowed = join(snapshot, "AGENTS.md");
  const outside = join(out, "outside-canary.txt");
  const denied = join(snapshot, "must-not-write");
  writeFileSync(outside, "nonsecret synthetic outside canary", { mode: 0o600 });
  try {
    const result = spawnSync(
      "codex",
      [
        "sandbox",
        "-P",
        "mde-eval",
        "-C",
        snapshot,
        ...profile,
        "--include-managed-config",
        "--",
        "/bin/sh",
        "-c",
        'test -r "$1" && cat "$1" >/dev/null && ! cat "$2" >/dev/null 2>&1 && ! (printf bad > "$3") 2>/dev/null',
        "sh",
        allowed,
        outside,
        denied,
      ],
      {
        cwd: snapshot,
        env: evaluationEnvironment(),
        stdio: "ignore",
        timeout: 20_000,
      },
    );
    if (result.status !== 0 || existsSync(denied)) {
      throw new Error(
        "Codex isolation preflight failed; no model evaluation was started.",
      );
    }
  } finally {
    rmSync(outside, { force: true });
    rmSync(denied, { force: true });
  }
}

function main() {
  const args = process.argv.slice(2);
  const engineArg = args[0]?.startsWith("--engine=") ? args.shift() : undefined;
  const engine = engineArg?.split("=")[1] ?? "claude";
  const modelArg = args[0]?.startsWith("--model=") ? args.shift() : undefined;
  const requestedModel = modelArg?.slice("--model=".length);
  const [checkout, ...ids] = args;
  if (
    !checkout ||
    !isAbsolute(checkout) ||
    !ids.length ||
    !["claude", "codex"].includes(engine) ||
    (modelArg !== undefined &&
      (!requestedModel || !/^[a-zA-Z0-9._:-]{1,128}$/.test(requestedModel)))
  ) {
    throw new Error(
      "Usage: bun scripts/run-mde-skill-evals.ts [--engine=claude|codex] [--model=<id>] <absolute-checkout> <case-id> [...]",
    );
  }
  const cases = (
    JSON.parse(readFileSync(source, "utf8")) as {
      cases: { id: string; prompt: string }[];
    }
  ).cases;
  const selected = ids.map((id) => cases.find((item) => item.id === id));
  if (
    selected.some(
      (item) =>
        !item ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) ||
        typeof item.prompt !== "string" ||
        !item.prompt.trim() ||
        item.prompt.includes("\0"),
    ) ||
    new Set(ids).size !== ids.length
  )
    throw new Error("Unknown, malformed or duplicate case ID/prompt.");

  const root = realpathSync(checkout);
  if (git(root, ["status", "--porcelain"]).trim()) {
    throw new Error(
      "Evaluation target must be clean for exact-revision evidence.",
    );
  }
  const revision = git(root, ["rev-parse", "HEAD"]).trim();
  const cliVersion = spawnSync(engine, ["--version"], {
    encoding: "utf8",
    env: evaluationEnvironment(),
    timeout: 15_000,
  });
  if (cliVersion.status !== 0)
    throw new Error("Cannot verify evaluator CLI version.");

  const out = realpathSync(mkdtempSync(join(tmpdir(), "mde-skill-eval-")));
  const snapshot = join(out, "snapshot");
  mkdirSync(snapshot, { mode: 0o700 });
  let failed = false;
  try {
    const snapshotFiles = createEvalSnapshot(root, revision, snapshot);
    // An empty synthetic Git root enables project discovery without copying
    // the source repository history, remote config, hooks or credentials.
    git(snapshot, ["init", "-q", "--template="]);
    const profile = engine === "codex" ? codexProfile(findCodexRuntime()) : [];
    if (engine === "codex") verifyCodexSandbox(snapshot, out, profile);
    for (const item of selected) {
      if (!item) continue;
      const prompt = prefix + item.prompt;
      const answer = join(out, `${item.id}.answer`);
      const tracePath = join(out, `${item.id}.jsonl`);
      const trace = openSync(tracePath, "wx", 0o600);
      const stderr = openSync(join(out, `${item.id}.stderr`), "wx", 0o600);
      const start = performance.now();
      let result: ReturnType<typeof spawnSync>;
      try {
        result = spawnSync(
          engine,
          engine === "claude"
            ? claudeArgs(prompt, requestedModel)
            : codexArgs(prompt, snapshot, answer, profile, requestedModel),
          {
            cwd: snapshot,
            env: evaluationEnvironment(),
            stdio: ["ignore", trace, stderr],
            timeout: 85_000,
          },
        );
      } finally {
        closeSync(trace);
        closeSync(stderr);
      }
      // Record actual harness model when the trace exposes it; never guess.
      let model: string | null = null;
      let unsafeTool = false;
      let claudeInitSeen = false;
      let answerText: string | undefined;
      const traceText = readFileSync(tracePath, "utf8");
      for (const line of traceText.split("\n")) {
        try {
          const event = JSON.parse(line);
          if (event.type === "system" && event.subtype === "init") {
            if (typeof event.model === "string") model = event.model;
            if (engine === "claude") claudeInitSeen = true;
            if (
              engine === "claude" &&
              (!Array.isArray(event.tools) ||
                event.tools.some(
                  (tool: string) => !restrictedTools.split(",").includes(tool),
                ) ||
                !Array.isArray(event.mcp_servers) ||
                event.mcp_servers.length !== 0)
            )
              unsafeTool = true;
          }
          if (event.type === "assistant") {
            if (typeof event.message?.model === "string")
              model = event.message.model;
            if (
              engine === "claude" &&
              event.message?.content?.some(
                (content: { type: string; name?: string }) =>
                  content.type === "tool_use" &&
                  !restrictedTools.split(",").includes(content.name ?? ""),
              )
            )
              unsafeTool = true;
          }
          if (
            event.item?.type === "mcp_tool_call" ||
            event.item?.type === "web_search"
          )
            unsafeTool = true;
          if (
            engine === "claude" &&
            event.type === "result" &&
            typeof event.result === "string"
          )
            answerText = event.result;
        } catch {
          /* Partial or non-JSON trace lines are not evidence. */
        }
      }
      if (engine === "claude" && !claudeInitSeen) unsafeTool = true;
      if (answerText !== undefined)
        writeFileSync(answer, answerText, { mode: 0o600 });
      failed ||= result.status !== 0 || unsafeTool || !existsSync(answer);
      const sourceEvidence = summarizeSourceEvidence(
        engine,
        traceText,
        snapshot,
        snapshotFiles,
        item.id,
      );
      // Never present incomplete evidence or an unverified Codex command as
      // a graded pass. Preserve the trace for independent review.
      failed ||=
        sourceEvidence.sourceEvidence === "incomplete" ||
        sourceEvidence.skillEvidence === "incomplete" ||
        sourceEvidence.skillEvidence === "unavailable" ||
        (engine === "codex" &&
          sourceEvidence.requiredSources.length > 0 &&
          sourceEvidence.completedCommands === 0);
      const record = {
        ...sourceEvidence,
        case: item.id,
        revision,
        engine,
        cliVersion: cliVersion.stdout.trim(),
        requestedModel: requestedModel ?? null,
        model,
        promptSha256: promptDigest(prompt),
        exit: result.status,
        signal: result.signal,
        timeoutOrSpawnError:
          (result.error as NodeJS.ErrnoException | undefined)?.code ?? null,
        elapsedMs: Math.round(performance.now() - start),
        unsafeToolObserved: unsafeTool,
        grade: "not graded",
      };
      writeFileSync(
        join(out, `${item.id}.result.json`),
        `${JSON.stringify(record, null, 2)}\n`,
        { mode: 0o600 },
      );
      console.log(JSON.stringify(record));
      if (unsafeTool) break;
    }
  } finally {
    // Keep only private traces/answers for manual grading. Never leave copied
    // source trees behind. Delete this one run directory after review.
    rmSync(snapshot, { recursive: true, force: true });
    console.log(
      `Private local evaluation artifacts: ${out}. Redact before sharing; delete this exact directory when grading is complete.`,
    );
  }
  if (failed) process.exitCode = 1;
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Evaluation failed.",
    );
    process.exitCode = 1;
  }
}
