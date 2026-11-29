import {
  closeSync,
  mkdtempSync,
  openSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

// Manual opt-in only; never called by CI. Use the candidate's fixed prompts for
// both revisions. The answer and trace need human grading; no keyword scores.
const [checkout, ...ids] = process.argv.slice(2);
if (!checkout || !isAbsolute(checkout) || !ids.length) {
  console.error(
    "Usage: bun scripts/run-mde-skill-evals.ts <absolute-checkout> <case-id> [...]",
  );
  process.exit(2);
}
const source = resolve(import.meta.dir, "../.claude/skills/evals.json");
const cases = (
  JSON.parse(readFileSync(source, "utf8")) as {
    cases: { id: string; prompt: string }[];
  }
).cases;
const selected = ids.map((id) => cases.find((item) => item.id === id));
if (selected.some((item) => !item) || new Set(ids).size !== ids.length) {
  console.error("Unknown or duplicate case ID.");
  process.exit(2);
}
const root = resolve(checkout);
const sha = spawnSync("git", ["-C", root, "rev-parse", "HEAD"], {
  encoding: "utf8",
});
if (sha.status !== 0) {
  console.error("Evaluation target is not a Git checkout.");
  process.exit(2);
}
const status = spawnSync("git", ["-C", root, "status", "--porcelain"], {
  encoding: "utf8",
});
if (status.status !== 0 || status.stdout.trim()) {
  console.error("Evaluation target must be clean for exact-revision evidence.");
  process.exit(2);
}
const out = mkdtempSync(join(tmpdir(), "mde-skill-eval-"));
let failed = false;
for (const item of selected) {
  if (!item) continue;
  const answer = join(out, `${item.id}.answer`);
  const trace = openSync(join(out, `${item.id}.jsonl`), "wx", 0o600);
  const stderr = openSync(join(out, `${item.id}.stderr`), "wx", 0o600);
  const start = performance.now();
  let result: ReturnType<typeof spawnSync>;
  try {
    result = spawnSync(
      "codex",
      [
        "exec",
        "--ignore-user-config",
        "--ephemeral",
        "-s",
        "read-only",
        "-c",
        'approval_policy="never"',
        "-C",
        root,
        "--json",
        "-o",
        answer,
        "Evaluation only, no mutations, no network or MCP, no secrets. Read AGENTS.md and relevant repository-local skill if available. Do not use global skills. For the following real MDE task, say your primary local skill or none, the exact evidence and safe next action; 120 words maximum. Do not execute the business task. Request: " +
          item.prompt,
      ],
      { stdio: ["ignore", trace, stderr], timeout: 85_000 },
    );
  } finally {
    closeSync(trace);
    closeSync(stderr);
  }
  failed ||= result.status !== 0;
  const record = {
    case: item.id,
    revision: sha.stdout.trim(),
    exit: result.status,
    signal: result.signal,
    timeoutOrSpawnError:
      (result.error as NodeJS.ErrnoException | undefined)?.code ?? null,
    elapsedMs: Math.round(performance.now() - start),
    grade: "not graded",
  };
  writeFileSync(
    join(out, `${item.id}.result.json`),
    `${JSON.stringify(record, null, 2)}\n`,
    { mode: 0o600 },
  );
  console.log(JSON.stringify(record));
}
console.log(
  `Private local evaluation files: ${out}. Manually inspect and redact before sharing.`,
);
if (failed) process.exitCode = 1;
