import { afterEach, expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  commit,
  createFixtures,
  gitIn,
  root,
  saveCommit,
  version,
} from "./fixtures/mde-upstream-upgrade";

const { fixture, cleanup, directories } = createFixtures();
afterEach(cleanup);

type UpgradeWorkflow = {
  concurrency: { group: string };
  jobs: Record<
    string,
    {
      if?: string;
      steps: { name?: string; run?: string; env?: Record<string, string> }[];
    }
  >;
};
const workflow = (file: string) =>
  Bun.YAML.parse(
    readFileSync(join(root, ".github/workflows", file), "utf8"),
  ) as UpgradeWorkflow;

test("scheduled discovery cannot execute candidate or publish; manual review binds exact base", () => {
  const config = workflow("upstream-upgrade.yml");
  expect(config.concurrency.group).toContain("github.event_name");
  for (const job of [config.jobs.integrate, config.jobs.publish]) {
    expect(job?.if).toContain("github.event_name == 'workflow_dispatch'");
    expect(job?.if).toContain("inputs.reviewed &&");
    expect(job?.if).toContain(
      "inputs.reviewed_base == needs.discover.outputs.base",
    );
  }
  const review = config.jobs.discover?.steps.find(
    (step) => step.name === "Require explicit review for manual integration",
  )?.run;
  if (!review) throw new Error("Missing explicit review guard");
  for (const [approved, base, expectedStatus] of [
    ["false", commit, 1],
    ["true", "c".repeat(40), 1],
    ["true", commit, 0],
  ] as const) {
    const result = spawnSync("bash", ["-c", review], {
      encoding: "utf8",
      env: {
        ...process.env,
        REVIEWED: approved,
        REVIEWED_BASE: base,
        VERIFIED_BASE: commit,
      },
    });
    expect(result.status).toBe(expectedStatus);
    if (expectedStatus !== 0)
      expect(result.stdout).toContain("Review the exact upstream candidate");
  }
});

function trustedTenantFixture() {
  const dir = fixture();
  const git = gitIn(dir);
  git("init", "-b", "main");
  mkdirSync(join(dir, "scripts"));
  const manifest = readFileSync(join(dir, "manifest.json"), "utf8");
  writeFileSync(
    join(dir, "scripts/mde-upstream-release.sh"),
    `printf '%s' '${manifest}'\n`,
  );
  writeFileSync(
    join(dir, "scripts/mde-check-upgrade-pins.sh"),
    readFileSync(join(root, "scripts/mde-check-upgrade-pins.sh"), "utf8"),
  );
  const save = (message: string) => saveCommit(git, message);
  const base = save("trusted scripts");
  // A real protected main ref separate from the PR's untrusted working tree.
  const remote = join(dir, "..", `${dir.split("/").at(-1)}-remote.git`);
  directories.push(remote);
  git("clone", "--bare", dir, remote);
  git("remote", "add", "origin", remote);
  // Reproduce actions/checkout fetch-depth: 0 branch history, then remove
  // the remote so any accidental network fallback fails.
  git("fetch", "origin", "+refs/heads/*:refs/remotes/origin/*");
  git("remote", "set-url", "origin", join(dir, "nonexistent-remote"));
  git("cat-file", "-e", `${base}^{commit}`);
  return { dir, base, save };
}

function tenantVerificationStep() {
  const config = workflow("mde-tenant.yml");
  const step = config.jobs.image?.steps.find(
    (step) => step.name === "Verify release provenance and MDE version pins",
  )?.run;
  if (!step) throw new Error("Missing tenant verification");
  return step;
}

function runTenantVerification(dir: string, base: string, baseRef = "main") {
  return spawnSync("bash", ["-c", tenantVerificationStep()], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      BASE_SHA: base,
      BASE_REF: baseRef,
      EVENT_NAME: "pull_request",
      GH_TOKEN: "synthetic-test-token",
    },
  });
}

function replaceCandidateVerifiers(dir: string) {
  // Both PR scripts would lie if invoked; even the read token must not reach them.
  for (const file of ["mde-upstream-release.sh", "mde-check-upgrade-pins.sh"])
    writeFileSync(
      join(dir, "scripts", file),
      "touch executed-untrusted-script\nexit 0\n",
    );
}

test("tenant CI runs only trusted base verifier, rejects changed pins and missing record", () => {
  const { dir, base, save } = trustedTenantFixture();
  const run = (baseRef = "main") => runTenantVerification(dir, base, baseRef);
  replaceCandidateVerifiers(dir);
  save("untrusted verifier edit");
  const stacked = run("stacked-branch");
  expect(stacked.status).toBe(0);
  expect(stacked.stdout).toContain("Release pins unchanged");
  expect(run().stdout).toContain("Release pins unchanged");
  writeFileSync(
    join(dir, "examples/mde/Dockerfile"),
    `ENV OPENBOT_BUILD_VERSION=${version}\nFROM ghcr.io/copilotkit/openbot:latest\n`,
  );
  save("mismatched pin");
  const invalid = run();
  expect(invalid.status).toBe(1);
  expect(invalid.stderr).toContain("backend FROM");
  const stackedInvalid = run("stacked-branch");
  expect(stackedInvalid.status).toBe(1);
  expect(stackedInvalid.stderr).toContain("backend FROM");
  expect(existsSync(join(dir, "executed-untrusted-script"))).toBe(false);
  rmSync(join(dir, ".openbot-upstream.json"));
  save("missing baseline");
  const missing = run();
  expect(missing.status).toBe(1);
  expect(missing.stdout).toContain(
    "Missing regular pin file: .openbot-upstream.json",
  );
});

test("full-history checkout resolves trusted main locally and fails closed when history is missing", () => {
  const { dir, base } = trustedTenantFixture();
  const step = tenantVerificationStep();
  expect(step).not.toContain("git-credential");
  expect(step).not.toMatch(/git[^\n]* fetch /);
  expect(runTenantVerification(dir, base).status).toBe(0);
  const missing = runTenantVerification(dir, "f".repeat(40));
  expect(missing.status).toBe(1);
  expect(missing.stdout).toContain(
    "Cannot resolve trusted main base commit in full checkout history",
  );
  gitIn(dir)("update-ref", "-d", "refs/remotes/origin/main");
  const stacked = runTenantVerification(dir, base, "stacked-branch");
  expect(stacked.status).toBe(1);
  expect(stacked.stdout).toContain(
    "Cannot resolve trusted main base commit in full checkout history",
  );
});
