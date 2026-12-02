import { expect, test } from "bun:test";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

test.skipIf(process.platform === "win32")(
  "Graphify rejects flag-like questions and forwards normal questions unchanged",
  () => {
    const root = mkdtempSync(join(tmpdir(), "mde-graphify-test-"));
    try {
      const scripts = join(root, "scripts");
      const bin = join(root, ".mde-dev-tools/graphify/bin");
      const graph = join(root, "graphify-out");
      mkdirSync(scripts);
      mkdirSync(bin, { recursive: true });
      mkdirSync(graph);
      const wrapper = join(scripts, "mde-graphify.sh");
      copyFileSync(join(import.meta.dir, "mde-graphify.sh"), wrapper);
      writeFileSync(join(graph, "graph.json"), "{}");
      const calls = join(bin, "calls");
      writeFileSync(
        join(bin, "graphify"),
        '#!/bin/sh\n[ "$GRAPHIFY_NO_AUTO_REFRESH" = 1 ] || exit 99\nprintf "%s\\n" "$@" > "$(dirname "$0")/calls"\n',
        { mode: 0o700 },
      );
      const query = (question: string) =>
        spawnSync("bash", [wrapper, "query", question], { encoding: "utf8" });
      for (const flag of ["--help", "-v", "--"]) {
        const result = query(flag);
        expect(result.status).toBe(2);
        expect(result.stderr).toContain("must not start with a dash");
        expect(existsSync(calls)).toBe(false);
      }
      const question = "managed Mastra adapter callers";
      expect(query(question).status).toBe(0);
      expect(readFileSync(calls, "utf8")).toBe(`query\n${question}\n`);
    } finally {
      rmSync(root, { recursive: true, force: true });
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
