/* eslint-disable security/detect-non-literal-fs-filename -- Test-only paths come from mkdtempSync and fixed fixture names (or the checked-out skill index); no external path input. */
import { expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function seedFixture(root: string) {
  const file = (relative: string, contents: string) => {
    writeFixtureFile(root, relative, contents);
  };
  file("agent-mastra/source.ts", "export const model = 1;");
  file("supabase/schemas/example.sql", "select 1;");
  file("supabase/.temp/local.sql", "select 2;");
  file("supabase/SEED.SQL", "select 3;");
  file("app/src/lib/mde/example.ts", "export const result = 1;");
  file("agent-langgraph-ts/source.ts", "export const other = 1;");
  file("app/src/lib/mdextra/example.ts", "export const other = 2;");
  file("app/src/lib/mde-extra/example.ts", "export const other = 6;");
  file("app/tests/mdextra/example.ts", "export const other = 3;");
  file("tests/mdextra/example.ts", "export const other = 4;");
  file("app/src/lib/apps/discovery.ts.bak.ts", "export const other = 5;");
  file("app/src/lib/apps/discovery.ts", "export const discovery = 4;");
  file("app/src/lib/mde-discovery.ts", "export const discovery = 1;");
  file("app/tests/mde-discovery.test.tsx", "export const discovery = 2;");
  file("app/tests/discovery-contract.test.ts", "export const discovery = 3;");
  file("tests/mde-identity.test.ts", "export const identity = 1;");
  file(
    "app/src/lib/api/generated/agents/agents.ts",
    "export const generated = 1;",
  );
  file("app/src/lib/mde/generated/example.ts", "export const generated = 2;");
  file("mobile/src/api/Generated/client.ts", "export const generated = 3;");
  file("app/src/lib/api/handwritten.ts", "export const client = 1;");
  file(".gitignore", ".mde-dev-tools/\ngraphify-out/\n");
}

function writeFakeCli(bin: string) {
  writeFileSync(
    join(bin, "graphify"),
    `${[
      "#!/bin/sh",
      '[ "$GRAPHIFY_NO_AUTO_REFRESH" = 1 ] && [ "$GRAPHIFY_BACKEND" = none ] && [ "$GRAPHIFY_QUERY_LOG_DISABLE" = 1 ] || exit 99',
      'printf "%s\\n" "$@" > "$(dirname "$0")/calls"',
      'if [ "$1" = extract ]; then',
      '  find . -type f | sort > "$(dirname "$0")/scan"',
      '  [ ! -e "$(dirname "$0")/fail" ] || exit 9',
      "  mkdir -p graphify-out",
      '  printf \'%s\' \'{"nodes":[{"id":"example"}],"links":[]}\' > graphify-out/graph.json',
      '  if [ -e "$(dirname "$0")/partial" ]; then printf "%s\\n" "[graphify extract] AST extraction incomplete for 1 source(s): example.sql; failed sources will not replace saved AST records and remain pending for retry." >&2; fi',
      "fi",
    ].join("\n")}\n`,
    { mode: 0o700 },
  );
}

function writeFixtureFile(root: string, relative: string, contents: string) {
  const target = join(root, relative);
  mkdirSync(join(target, ".."), { recursive: true });
  writeFileSync(target, contents);
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "mde-graphify-test-"));
  const scripts = join(root, "scripts");
  const bin = join(root, ".mde-dev-tools/graphify/bin");
  const calls = join(bin, "calls");
  const scan = join(bin, "scan");
  const fail = join(bin, "fail");
  const graph = join(root, "graphify-out/graph.json");
  const git = (...args: string[]) => {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    if (result.status !== 0) throw new Error(result.stderr);
  };
  const file = (path: string, contents: string) => {
    writeFixtureFile(root, path, contents);
  };
  mkdirSync(scripts);
  mkdirSync(bin, { recursive: true });
  for (const name of ["mde-graphify.sh", "mde-graphify.py"]) {
    copyFileSync(join(import.meta.dir, name), join(scripts, name));
  }
  const python = spawnSync("which", ["python3"], { encoding: "utf8" });
  symlinkSync(python.stdout.trim(), join(bin, "python"));
  seedFixture(root);
  const hooks = join(root, "empty-hooks");
  mkdirSync(hooks);
  git("init", "-q");
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "-c",
    `core.hooksPath=${hooks}`,
    "commit",
    "-qm",
    "fixture",
  );
  file("agent-mastra/untracked.ts", "export const local = 1;");
  writeFakeCli(bin);
  const run = (...args: string[]) =>
    spawnSync("bash", [join(scripts, "mde-graphify.sh"), ...args], {
      cwd: root,
      encoding: "utf8",
    });
  return { root, calls, scan, fail, graph, run, file };
}

test.skipIf(process.platform === "win32")(
  "Graphify builds scoped tracked source, checks freshness and preserves the last graph",
  () => {
    const f = fixture();
    try {
      for (const result of [f.run("status"), f.run("query", "managedAgent")]) {
        expect(result.status).not.toBe(0);
        expect(result.stderr).toContain("Build the local graph first");
      }
      for (const flag of ["--help", "-v", "--"]) {
        const result = f.run("query", flag);
        expect(result.status).toBe(2);
        expect(result.stderr).toContain("must not start with a dash");
        expect(existsSync(f.calls)).toBe(false);
      }
      for (const flag of ["full", "--ful"]) {
        const result = f.run("build", flag);
        expect(result.status).toBe(2);
        expect(result.stderr).toContain("build [--full]");
      }
      expect(f.run("build").status).toBe(0);
      expect(readFileSync(f.calls, "utf8")).toBe("extract\n.\n--code-only\n");
      const scan = readFileSync(f.scan, "utf8");
      expect(scan).toContain("agent-mastra/source.ts");
      expect(scan).toContain("supabase/schemas/example.sql");
      expect(scan).toContain("app/src/lib/mde/example.ts");
      expect(scan).not.toContain("app/src/lib/mde/generated/");
      expect(scan).not.toContain("untracked.ts");
      expect(scan).not.toContain("supabase/.temp");
      expect(scan).not.toContain("agent-langgraph-ts/");
      expect(scan).not.toContain("mdextra/");
      expect(scan).not.toContain("mde-extra/");
      expect(scan).not.toContain("discovery.ts.bak.ts");
      expect(scan).toContain("app/src/lib/apps/discovery.ts\n");
      expect(scan).toContain("app/src/lib/mde-discovery.ts");
      expect(scan).toContain("app/tests/mde-discovery.test.tsx");
      expect(scan).toContain("app/tests/discovery-contract.test.ts");
      expect(scan).toContain("tests/mde-identity.test.ts");
      expect(statSync(f.graph).mode & 0o777).toBe(0o600);
      expect(f.run("status").status).toBe(0);
      const question = "managed Mastra adapter callers";
      expect(f.run("query", question).status).toBe(0);
      expect(readFileSync(f.calls, "utf8")).toBe(`query\n${question}\n`);
      const literalQuestion = "managedAgent; echo NOT_A_COMMAND";
      expect(f.run("query", literalQuestion).status).toBe(0);
      expect(readFileSync(f.calls, "utf8")).toBe(`query
${literalQuestion}
`);
      const before = readFileSync(f.graph, "utf8");
      f.file("agent-mastra/source.ts", "export const model = 2;");
      expect(f.run("status").stderr).toContain("stale");
      expect(f.run("query", question).status).not.toBe(0);
      writeFileSync(f.fail, "");
      expect(f.run("build").status).not.toBe(0);
      expect(readFileSync(f.graph, "utf8")).toBe(before);
      rmSync(f.fail);
      const partial = join(f.root, ".mde-dev-tools/graphify/bin/partial");
      writeFileSync(partial, "");
      const incomplete = f.run("build");
      expect(incomplete.status).not.toBe(0);
      expect(incomplete.stderr).toContain("previous graph retained");
      expect(readFileSync(f.graph, "utf8")).toBe(before);
      rmSync(partial);
      expect(f.run("build", "--full").status).toBe(0);
      const fullScan = readFileSync(f.scan, "utf8");
      expect(fullScan).not.toContain("supabase/SEED.SQL");
      expect(fullScan).not.toContain("app/src/lib/api/generated/");
      expect(fullScan).not.toContain("app/src/lib/mde/generated/");
      expect(fullScan).not.toContain("mobile/src/api/Generated/");
      expect(fullScan).toContain("app/src/lib/api/handwritten.ts");
      expect(readFileSync(f.scan, "utf8")).toContain(
        "agent-langgraph-ts/source.ts",
      );
      expect(f.run("status").status).toBe(0);
      const valid = JSON.parse(readFileSync(f.graph, "utf8"));
      writeFileSync(
        f.graph,
        JSON.stringify({ ...valid, nodes: [], links: [] }),
      );
      expect(f.run("status").stderr).toContain("Graph has no nodes");
      expect(f.run("query", question).status).not.toBe(0);
      writeFileSync(f.graph, "{}");
      expect(f.run("query", question).status).not.toBe(0);
    } finally {
      rmSync(f.root, { recursive: true, force: true });
    }
  },
);

test.skipIf(process.platform === "win32")(
  "Graphify rejects concurrent work in one checkout without blocking another",
  () => {
    const first = fixture();
    const second = fixture();
    try {
      const abandoned = join(
        first.root,
        ".mde-dev-tools/graphify-build-abandoned",
      );
      mkdirSync(abandoned);
      writeFileSync(join(abandoned, "old-source.ts"), "export const old = 1;");
      const link = join(first.root, ".mde-dev-tools/graphify-build-link");
      symlinkSync(second.root, link);
      const locked = spawnSync(
        "python3",
        [
          "-c",
          "import fcntl, subprocess, sys; f = open(sys.argv[1], 'w'); fcntl.flock(f, fcntl.LOCK_EX); sys.exit(subprocess.call(['bash', sys.argv[2], 'build']))",
          join(first.root, ".mde-dev-tools/graphify.lock"),
          join(first.root, "scripts/mde-graphify.sh"),
        ],
        { encoding: "utf8" },
      );
      expect(locked.status).not.toBe(0);
      expect(locked.stderr).toContain("busy");
      expect(existsSync(first.graph)).toBe(false);
      expect(existsSync(abandoned)).toBe(true);
      expect(second.run("build").status).toBe(0);
      expect(first.run("build").status).toBe(0);
      expect(existsSync(abandoned)).toBe(false);
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
      expect(readlinkSync(link)).toBe(second.root);
      expect(existsSync(second.graph)).toBe(true);
      const before = readFileSync(second.graph, "utf8");
      first.file("agent-mastra/source.ts", "export const model = 3;");
      expect(first.run("build").status).toBe(0);
      expect(readFileSync(second.graph, "utf8")).toBe(before);
      expect(second.run("status").status).toBe(0);
    } finally {
      rmSync(first.root, { recursive: true, force: true });
      rmSync(second.root, { recursive: true, force: true });
    }
  },
);

test.skipIf(process.platform === "win32")(
  "Graphify rejects tracked source links and linked graph files",
  () => {
    const f = fixture();
    const outside = fixture();
    try {
      const source = join(outside.root, "agent-mastra/source.ts");
      const linkedSource = join(f.root, "agent-mastra/external.ts");
      symlinkSync(source, linkedSource);
      const added = spawnSync("git", ["add", "agent-mastra/external.ts"], {
        cwd: f.root,
        encoding: "utf8",
      });
      expect(added.status).toBe(0);
      expect(f.run("build").status).toBe(0);
      expect(readFileSync(f.scan, "utf8")).not.toContain("external.ts");
      expect(lstatSync(linkedSource).isSymbolicLink()).toBe(true);
      expect(outside.run("build").status).toBe(0);
      const original = readFileSync(outside.graph, "utf8");
      rmSync(f.graph);
      symlinkSync(outside.graph, f.graph);
      expect(f.run("status").stderr).toContain("Refusing symlink graph");
      expect(f.run("query", "managedAgent").status).not.toBe(0);
      expect(readFileSync(outside.graph, "utf8")).toBe(original);
      expect(lstatSync(f.graph).isSymbolicLink()).toBe(true);
    } finally {
      rmSync(f.root, { recursive: true, force: true });
      rmSync(outside.root, { recursive: true, force: true });
    }
  },
);

test.skipIf(process.platform === "win32")(
  "Graphify uses an installed Git on an absolute PATH but skips repo-local executables",
  () => {
    const f = fixture();
    const bin = mkdtempSync(join(tmpdir(), "mde-graphify-git-"));
    try {
      const marker = join(bin, "used");
      const realGit = spawnSync("which", ["git"], {
        encoding: "utf8",
      }).stdout.trim();
      writeFileSync(join(f.root, "git"), "#!/bin/sh\nexit 99\n", {
        mode: 0o700,
      });
      writeFileSync(
        join(bin, "git"),
        '#!/bin/sh\nprintf used > "$MDE_TEST_GIT_MARKER"\nexec "$MDE_TEST_REAL_GIT" "$@"\n',
        { mode: 0o700 },
      );
      const result = spawnSync(
        "bash",
        [join(f.root, "scripts/mde-graphify.sh"), "build"],
        {
          cwd: f.root,
          encoding: "utf8",
          env: {
            ...process.env,
            PATH: [".", f.root, bin, process.env.PATH].join(":"),
            MDE_TEST_GIT_MARKER: marker,
            MDE_TEST_REAL_GIT: realGit,
          },
        },
      );
      expect(result.status).toBe(0);
      expect(readFileSync(marker, "utf8")).toBe("used");
    } finally {
      rmSync(bin, { recursive: true, force: true });
      rmSync(f.root, { recursive: true, force: true });
    }
  },
);

test("optional developer skills remain rows in the skill index table", () => {
  const index = readFileSync(
    join(import.meta.dir, "../.claude/skills/INDEX.md"),
    "utf8",
  );
  const html = Bun.markdown.html(index);
  const table = html.match(/<table>[\s\S]*?<\/table>/)?.[0];
  expect(table).toContain('href="ponytail/SKILL.md"');
  expect(table).toContain('href="graphify/SKILL.md"');
});
