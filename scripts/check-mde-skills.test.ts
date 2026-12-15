import { afterEach, expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkMdeSkills } from "./check-mde-skills";

const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "mde-skills-"));
  roots.push(root);
  const canonical = join(root, ".claude/skills/example");
  const mirror = join(root, ".agents/skills/example");
  mkdirSync(canonical, { recursive: true });
  mkdirSync(mirror, { recursive: true });
  writeFileSync(
    join(canonical, "SKILL.md"),
    "---\nname: example\ndescription: Use when testing.\n---\n\n# Example\n",
  );
  symlinkSync(
    "../../../.claude/skills/example/SKILL.md",
    join(mirror, "SKILL.md"),
  );
  writeFileSync(
    join(root, ".claude/skills/INDEX.md"),
    "[example](example/SKILL.md)\n",
  );
  writeFileSync(
    join(root, ".claude/skills/evals.json"),
    JSON.stringify({
      version: 1,
      cases: [
        {
          id: "positive",
          prompt: "Test this",
          owner: "example",
          evidence: ["proof"],
          forbidden: ["fake proof"],
        },
        {
          id: "negative",
          prompt: "Explain a word",
          owner: "none",
          evidence: ["direct answer"],
          forbidden: ["mutation"],
        },
      ],
    }),
  );
  return { root, canonical, mirror };
}
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

test("current repository has one canonical skill library with valid mirrors and cases", () => {
  expect(checkMdeSkills(join(import.meta.dir, ".."))).toEqual([]);
});

test("retired task queue cannot gate normal multi-agent development", async () => {
  const root = join(import.meta.dir, "..");
  for (const file of [
    ".tasksmd.json",
    ".github/workflows/tasks-claim-check.yml",
    ".github/workflows/tasks-snapshot.yml",
    "lefthook.yml",
  ]) {
    expect(await Bun.file(join(root, file)).exists()).toBe(false);
  }
  expect(await Bun.file(join(root, "TASKS.md")).exists()).toBe(false);
  expect(await Bun.file(join(root, "docs/mde/tasks-md.md")).exists()).toBe(
    false,
  );
  for (const file of [
    "AGENTS.md",
    "docs/mde/development.md",
    "docs/mde/agent-rules.md",
    ".claude/skills/next-task/SKILL.md",
    ".claude/skills/tasks/SKILL.md",
  ]) {
    const content = await Bun.file(join(root, file)).text();
    expect(content).not.toContain("@tasks-md/");
    expect(content).not.toContain("git fetch origin refs/heads/tasks-claims");
    expect(content).not.toContain("temporary legacy check");
    expect(content).not.toContain("temporary affected-claim check");
  }
  const guide = await Bun.file(join(root, "docs/mde/development.md")).text();
  expect(guide).toContain("No remote branch is required before edits or tests");
  expect(guide).toContain("contributors continue independent work");
  expect(guide).toContain("never force-push");
  expect(guide).toContain("Before writing, post a short scope note");
  expect(guide).toContain(
    "check competing scope notes, branches and changed paths before edits",
  );
  expect(guide).toContain("do not wait for acknowledgement");
  expect(guide).toContain("At publication (not before coding)");
  expect(guide).toContain("san-NNNN/work");
  expect(guide).toContain("create only, never overwrite an existing ref");
  expect(guide).toContain("do not use a different primary name");
});

test("accepts only known upstream attribution files beside canonical skills", () => {
  const { root } = fixture();
  const canonical = join(root, ".claude/skills");
  for (const file of [
    "EMIL-SKILLS-LICENSE",
    "EMIL-SKILLS-README.md",
    "JAKUB-SKILLS-LICENSE",
    "JAKUB-SKILLS-README.md",
  ])
    writeFileSync(join(canonical, file), "upstream attribution");
  expect(checkMdeSkills(root)).toEqual([]);
  writeFileSync(join(canonical, "unexpected.txt"), "not a skill");
  expect(checkMdeSkills(root).join("\n")).toContain(
    "unexpected.txt: invalid canonical skill directory",
  );
});

test("accepts a valid miniature library", () => {
  expect(checkMdeSkills(fixture().root)).toEqual([]);
});

test("resolves balanced, nested and escaped parentheses in real Markdown links", () => {
  const { root, canonical, mirror } = fixture();
  mkdirSync(join(canonical, "references"));
  symlinkSync(
    "../../../.claude/skills/example/references",
    join(mirror, "references"),
  );
  for (const file of [
    "guide(v2).md",
    "guide(v2(draft)).md",
    "plain.md",
    "with space.md",
  ]) {
    writeFileSync(join(canonical, "references", file), "# Guide\n");
  }
  writeFileSync(
    join(canonical, "SKILL.md"),
    [
      "---\nname: example\ndescription: Use when testing.\n---\n",
      "[plain](references/plain.md)",
      "[guide](references/guide(v2).md)",
      '[nested](references/guide(v2(draft)).md "title")',
      "[escaped](references/guide\\(v2\\).md)",
      "[space](<references/with space.md>)",
      "[ref][guide-ref]\n\n[guide-ref]: references/guide(v2).md",
      "\x60[example only](not-a-real-file.md)\x60",
    ].join("\n\n"),
  );
  expect(checkMdeSkills(root)).toEqual([]);
});

test("parenthesized missing, encoded absolute and escaping links still fail closed", () => {
  const { root, canonical } = fixture();
  writeFileSync(
    join(canonical, "SKILL.md"),
    "---\nname: example\ndescription: Use when testing.\n---\n\n[missing](references/missing(v2).md)\n[escape](../../../../outside(v2).md)\n[absolute](%2Foutside(v2).md)\n",
  );
  const errors = checkMdeSkills(root).join("\n");
  expect(errors).toContain("missing local link: references/missing(v2).md");
  expect(errors).toContain(
    "link escapes repository: ../../../../outside(v2).md",
  );
  expect(errors).toContain("link escapes repository: %2Foutside(v2).md");
});

test("rejects a copied mirror and invalid frontmatter", () => {
  const { root, canonical, mirror } = fixture();
  rmSync(join(mirror, "SKILL.md"));
  writeFileSync(join(mirror, "SKILL.md"), "duplicate");
  writeFileSync(
    join(canonical, "SKILL.md"),
    "---\nname: wrong\ndescription: ''\n---\n",
  );
  const errors = checkMdeSkills(root).join("\n");
  expect(errors).toContain("relative symlink");
  expect(errors).toContain("name must match");
  expect(errors).toContain("description");
});

test("rejects missing local links and unregistered case owners", () => {
  const { root, canonical } = fixture();
  writeFileSync(
    join(canonical, "SKILL.md"),
    "---\nname: example\ndescription: Use when testing.\n---\n[missing](references/missing.md)\n",
  );
  writeFileSync(
    join(root, ".claude/skills/evals.json"),
    JSON.stringify({
      version: 1,
      cases: [
        {
          id: "bad",
          prompt: "test",
          owner: "missing",
          evidence: ["proof"],
          forbidden: ["fake"],
        },
      ],
    }),
  );
  const errors = checkMdeSkills(root).join("\n");
  expect(errors).toContain("missing local link");
  expect(errors).toContain("unknown owner");
  expect(errors).toContain("positive case");
  expect(errors).toContain("no-skill case");
});

test("rejects references that escape the repository and absolute mirror links", () => {
  const { root, canonical, mirror } = fixture();
  writeFileSync(
    join(canonical, "SKILL.md"),
    "---\nname: example\ndescription: Use when testing.\n---\n[escape](../../../../outside.md)\n",
  );
  rmSync(join(mirror, "SKILL.md"));
  symlinkSync(join(canonical, "SKILL.md"), join(mirror, "SKILL.md"));
  const errors = checkMdeSkills(root).join("\n");
  expect(errors).toContain("escapes repository");
  expect(errors).toContain("relative symlink");
});

test("rejects an extra stale mirror directory", () => {
  const { root } = fixture();
  mkdirSync(join(root, ".agents/skills/obsolete"));
  expect(checkMdeSkills(root).join("\n")).toContain("unexpected mirror");
});

test("required CI validates skills before classifying any changed paths", () => {
  const root = join(import.meta.dir, "..");
  const workflow = Bun.YAML.parse(
    readFileSync(join(root, ".github/workflows/ci.yml"), "utf8"),
  ) as {
    jobs: {
      changes: {
        if?: string;
        steps: {
          id?: string;
          run?: string;
          if?: string;
          "continue-on-error"?: boolean;
        }[];
      };
      verify: { needs: string[] };
    };
  };
  const steps = workflow.jobs.changes.steps;
  const check = steps.findIndex(
    (step) => step.run === "bun scripts/check-mde-skills.ts",
  );
  const classify = steps.findIndex((step) => step.id === "decide");
  expect(workflow.jobs.changes.if).toBeUndefined();
  expect(check).toBeGreaterThanOrEqual(0);
  expect(check).toBeLessThan(classify);
  expect(steps[check]?.if).toBeUndefined();
  expect(steps[check]?.["continue-on-error"]).toBeUndefined();
  expect(workflow.jobs.verify.needs).toContain("changes");
});

test("index resolves equivalent local destinations and counts duplicates", () => {
  const { root } = fixture();
  const index = join(root, ".claude/skills/INDEX.md");
  writeFileSync(index, '[example](./example/SKILL.md#example "title")\n');
  expect(checkMdeSkills(root)).toEqual([]);
  writeFileSync(
    index,
    "[example](example/SKILL.md)\n[duplicate](./example/SKILL.md#example)\n",
  );
  expect(checkMdeSkills(root).join("\n")).toContain(
    "must index example exactly once",
  );
});

test("a same-named file outside the canonical skill tree does not count", () => {
  const { root } = fixture();
  mkdirSync(join(root, ".claude/example"));
  writeFileSync(join(root, ".claude/example/SKILL.md"), "# Unrelated");
  writeFileSync(
    join(root, ".claude/skills/INDEX.md"),
    "[wrong](../example/SKILL.md)\n",
  );
  expect(checkMdeSkills(root).join("\n")).toContain(
    "must index example exactly once",
  );
});

test("enforces portable metadata limits and missing mirrors", () => {
  const { root, canonical, mirror } = fixture();
  writeFileSync(
    join(canonical, "SKILL.md"),
    `---\nname: example\ndescription: ${"x".repeat(1025)}\n---\n`,
  );
  expect(checkMdeSkills(root).join("\n")).toContain("1–1024 characters");
  rmSync(join(mirror, "SKILL.md"));
  expect(checkMdeSkills(root).join("\n")).toContain("relative symlink");
  renameSync(canonical, join(root, ".claude/skills", "x".repeat(65)));
  expect(checkMdeSkills(root).join("\n")).toContain(
    "invalid canonical skill directory",
  );
});

test("rejects a canonical symlink and a noncanonical relative mirror path", () => {
  const { root, canonical, mirror } = fixture();
  symlinkSync("SKILL.md", join(canonical, "bad.md"));
  rmSync(join(mirror, "SKILL.md"));
  symlinkSync(
    "../../../.claude/skills/example/../example/SKILL.md",
    join(mirror, "SKILL.md"),
  );
  const errors = checkMdeSkills(root).join("\n");
  expect(errors).toContain("canonical entry must not be a symlink");
  expect(errors).toContain("expected exact relative symlink");
});

test("rejects NUL prompts but permits ordinary multiline text and quotes", () => {
  const { root } = fixture();
  const path = join(root, ".claude/skills/evals.json");
  const data = JSON.parse(readFileSync(path, "utf8"));
  data.cases[0].prompt = 'A quoted "example"\nsecond line';
  writeFileSync(path, JSON.stringify(data));
  expect(checkMdeSkills(root)).toEqual([]);
  data.cases[0].prompt = "bad\u0000text";
  writeFileSync(path, JSON.stringify(data));
  expect(checkMdeSkills(root).join("\n")).toContain("invalid evaluation case");
});
