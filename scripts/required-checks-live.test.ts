/** Recorded MDE effective branch rule (15 Dec 2026), plus synthetic drift and disabled-rule cases. */
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  differences,
  LIST,
  type Listed,
  type Ruleset,
  requiredByRuleset,
} from "./required-checks";

// It starts real processes (scripts/test-timeouts.ts): at least 15 s, not bun's default 5 s.
setDefaultTimeout(15_000);

const ROOT = join(import.meta.dir, "..");
const RULESET = JSON.parse(
  readFileSync(
    join(import.meta.dir, "required-checks-mde.fixture.json"),
    "utf8",
  ),
) as Ruleset;
const OWN = JSON.parse(readFileSync(join(ROOT, LIST), "utf8")) as Listed;
const work = mkdtempSync(join(tmpdir(), "required-checks-"));
afterAll(() => rmSync(work, { recursive: true, force: true }));

/** The script's `check`, with a `gh` that answers the ruleset as given. */
function check(ruleset: Ruleset, listed: Listed) {
  const dir = mkdtempSync(join(work, "run-"));
  mkdirSync(join(dir, "bin"));
  mkdirSync(join(dir, ".github"));
  writeFileSync(join(dir, "ruleset.json"), JSON.stringify(ruleset));
  writeFileSync(
    join(dir, "bin", "gh"),
    `#!/bin/sh\ncat "${dir}/ruleset.json"\n`,
  );
  chmodSync(join(dir, "bin", "gh"), 0o755);
  writeFileSync(join(dir, LIST), JSON.stringify(listed));
  const run = Bun.spawnSync(
    ["bun", join(import.meta.dir, "required-checks.ts"), "check"],
    {
      env: {
        ...process.env,
        PATH: `${join(dir, "bin")}:${process.env.PATH}`,
        GITHUB_REPOSITORY: "amoai-tech/Open-mde",
        RULESET_ID: String(RULESET.id),
        CI_ROOT: dir,
      },
    },
  );
  return { exit: run.exitCode, out: run.stdout.toString() };
}

const requiring = (contexts: string[]): Ruleset => ({
  ...RULESET,
  rules: (RULESET.rules ?? []).map((rule) =>
    rule.type === "required_status_checks"
      ? {
          ...rule,
          parameters: {
            required_status_checks: contexts.map((context) => ({ context })),
          },
        }
      : rule,
  ),
});

test("the ruleset, as GitHub reports it, requires what this repository's list names", () => {
  expect(requiredByRuleset(RULESET)).toEqual([
    "MDE branded image",
    "Static analysis (zizmor)",
    "verify",
  ]);
  expect(differences(OWN, requiredByRuleset(RULESET))).toEqual({
    notListed: [],
    notRequired: [],
  });
  const result = check(RULESET, OWN);
  expect(result.exit).toBe(0);
  expect(result.out).toContain("matches ruleset");
});

test("a check the ruleset requires that the list does not name fails, and names it", () => {
  const result = check(
    requiring([
      "verify",
      "MDE branded image",
      "Static analysis (zizmor)",
      "verify (desktop)",
    ]),
    OWN,
  );
  expect(result.exit).toBe(1);
  expect(result.out).toContain("Required but not listed: verify (desktop).");
});

test("a check the list names that the ruleset no longer requires fails, and names it", () => {
  const result = check(requiring(["verify"]), OWN);
  expect(result.exit).toBe(1);
  expect(result.out).toMatch(
    /Listed but not required: [^\n]*MDE branded image/,
  );
});

test("a ruleset that is not enforced fails, since main then requires nothing", () => {
  const result = check({ ...RULESET, enforcement: "disabled" }, OWN);
  expect(result.exit).toBe(1);
  expect(result.out).toContain("is disabled");
});
