import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../.claude/skills/linear-task/references");

for (const file of [
  "template.md",
  "example-san-1758.md",
  "example-rental-journey.md",
]) {
  test(`Linear task fixture: ${file}`, () => {
    const text = readFileSync(join(root, file), "utf8");
    expect(text.match(/^## Implementation plan$/gm)).toHaveLength(1);
    expect(text.match(/^## Acceptance criteria$/gm)).toHaveLength(1);
    const plan = text.split("## Implementation plan\n")[1];
    const phases = plan
      .split("## Acceptance criteria\n")[0]
      .split(/^### Step (\d+) — .+$/m);
    const steps = new Set<string>();
    for (let i = 1; i < phases.length; i += 2) {
      const phase = Number(phases[i]);
      expect(phase).toBe((i + 1) / 2);
      const body = phases[i + 1];
      const ids = [...body.matchAll(/^\*\*(\d+\.\d+)\*\* /gm)].map(
        (match) => match[1],
      );
      expect(ids.length).toBeGreaterThan(0);
      expect(ids).toEqual(ids.map((_, n) => `${phase}.${n + 1}`));
      for (const id of ids) steps.add(id);
      expect(body.match(/^\*\*References:\*\*/gm)).toHaveLength(1);
      expect(body.match(/^\*\*Expected output:\*\*/gm)).toHaveLength(1);
    }
    expect(phases.length).toBeGreaterThan(1);
    expect(phases.length % 2).toBe(1);
    const diagrams = [...text.matchAll(/^```mermaid\n([\s\S]*?)\n```$/gm)];
    expect(diagrams.length).toBeGreaterThan(0);
    expect(text.match(/^```mermaid$/gm)).toHaveLength(diagrams.length);
    for (const diagram of diagrams) {
      for (const match of diagram[1].matchAll(/\["(\d+\.\d+) /g)) {
        expect(steps.has(match[1])).toBe(true);
      }
    }
    for (const match of text.matchAll(
      /^\| (?:REQ|SEC|REC|AI|UI)-\d+ \| ([\d., ]+) \|/gm,
    )) {
      for (const id of match[1].split(",").map((value) => value.trim())) {
        expect(steps.has(id)).toBe(true);
      }
    }
  });
}

test("authenticated journey fixture includes real agent and safe QA proof", () => {
  const text = readFileSync(join(root, "example-rental-journey.md"), "utf8");
  for (const marker of [
    "1password/SKILL.md",
    "op run",
    "separate browser contexts",
    "AI-01",
    "SEC-01",
    "REC-01",
    "390px",
    "persisted",
  ]) {
    expect(text).toContain(marker);
  }
});
