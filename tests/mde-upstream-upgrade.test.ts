import { afterEach, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const directories: string[] = [];
const commit = "a".repeat(40);
const image = `ghcr.io/copilotkit/openbot@sha256:${"b".repeat(64)}`;
const version = "v1.2.11";
const json = (value: unknown) => JSON.stringify(value);

afterEach(() => {
  for (const dir of directories.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "mde-upgrade-test-"));
  directories.push(dir);
  mkdirSync(join(dir, "examples/mde"), { recursive: true });
  writeFileSync(join(dir, "package.json"), json({ version: version.slice(1) }));
  writeFileSync(
    join(dir, ".openbot-upstream.json"),
    json({ upstreamRepository: "CopilotKit/OpenBot", upstreamCommit: commit }),
  );
  writeFileSync(
    join(dir, "backend-images.env"),
    `OPENBOT_BACKEND_TAG=${version}\n`,
  );
  writeFileSync(
    join(dir, "examples/mde/Dockerfile"),
    `ENV OPENBOT_BUILD_VERSION=${version}\nFROM ${image}\n`,
  );
  writeFileSync(
    join(dir, "manifest.json"),
    json({
      version,
      source: { commit },
      artifacts: { images: { openbot: { reference: image } } },
    }),
  );
  return dir;
}

function pins(dir: string) {
  return spawnSync(
    "bash",
    [
      join(root, "scripts/mde-check-upgrade-pins.sh"),
      join(dir, "manifest.json"),
      dir,
    ],
    { encoding: "utf8" },
  );
}

test("matching upstream source, manifest, frontend and backend pass", () => {
  expect(pins(fixture()).status).toBe(0);
});

test.each([
  ["package.json", json({ version: "1.2.7" }), "Source version"],
  [
    ".openbot-upstream.json",
    json({
      upstreamRepository: "CopilotKit/OpenBot",
      upstreamCommit: "c".repeat(40),
    }),
    "Recorded upstream commit",
  ],
  [
    ".openbot-upstream.json",
    json({ upstreamRepository: "other/OpenBot", upstreamCommit: commit }),
    "Recorded upstream repository",
  ],
  ["backend-images.env", "OPENBOT_BACKEND_TAG=v1.2.7\n", "backend-images.env"],
  [
    "examples/mde/Dockerfile",
    `ENV OPENBOT_BUILD_VERSION=v1.2.7\nFROM ${image}\n`,
    "frontend version",
  ],
  [
    "examples/mde/Dockerfile",
    "ENV OPENBOT_BUILD_VERSION=" +
      version +
      "\nFROM ghcr.io/copilotkit/openbot@sha256:" +
      "d".repeat(64) +
      "\n",
    "backend FROM",
  ],
])("rejects mismatched %s before building", (file, contents, reason) => {
  const dir = fixture();
  writeFileSync(join(dir, file), contents);
  const result = pins(dir);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(reason);
});

function discovery(tag: string, open: unknown[], override = "") {
  const dir = fixture();
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  git("init", "-b", "main");
  git("add", "package.json");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "commit",
    "-m",
    "baseline",
  );
  const baseline = git("rev-parse", "HEAD");
  writeFileSync(
    join(dir, ".openbot-upstream.json"),
    json({
      upstreamRepository: "CopilotKit/OpenBot",
      upstreamCommit: baseline,
    }),
  );
  mkdirSync(join(dir, "bin"));
  writeFileSync(
    join(dir, "bin/gh"),
    '#!/bin/sh\ncase "$1" in api) echo "$FAKE_TAG";; pr) printf "%s\\n" "$FAKE_OPEN";; *) exit 99;; esac\n',
    { mode: 0o755 },
  );
  const result = spawnSync(
    "bash",
    [join(root, "scripts/mde-discover-upstream.sh")],
    {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${join(dir, "bin")}:${process.env.PATH}`,
        GITHUB_REPOSITORY: "fixture/repo",
        GITHUB_OUTPUT: join(dir, "out"),
        GITHUB_STEP_SUMMARY: join(dir, "summary"),
        UPSTREAM_TAG: "",
        UPSTREAM_COMMIT: "",
        UPSTREAM_BASELINE: override,
        FAKE_TAG: tag,
        FAKE_OPEN: json(open),
      },
    },
  );
  return { result, dir };
}
test("scheduled discovery skips installed version", () => {
  const { result, dir } = discovery(version, []);
  expect(result.status).toBe(0);
  expect(readFileSync(join(dir, "out"), "utf8")).toContain("needed=false");
});
test("deduplication requires actual upstream ancestry and recorded metadata, not just a title", () => {
  const dir = fixture();
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  git("init", "-b", "main");
  const save = (message: string) => {
    git("add", ".");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.test",
      "commit",
      "-m",
      message,
    );
    return git("rev-parse", "HEAD");
  };
  const baseline = save("baseline");
  writeFileSync(join(dir, "upstream.txt"), "official change");
  const target = save("upstream");
  writeFileSync(
    join(dir, ".openbot-upstream.json"),
    json({
      upstreamRepository: "CopilotKit/OpenBot",
      upstreamCommit: target,
      previousUpstreamCommit: baseline,
    }),
  );
  const genuine = save("record integration");
  git("update-ref", "refs/pull/1/head", baseline);
  git("update-ref", "refs/pull/2/head", genuine);
  git("config", `url.${dir}.insteadOf`, "https://github.com/fixture/repo.git");
  mkdirSync(join(dir, "bin"));
  writeFileSync(
    join(dir, "bin/gh"),
    '#!/bin/sh\nprintf "%s\\n" "$FAKE_PAGES"\n',
    { mode: 0o755 },
  );
  const candidate = (number: number, sha: string) => ({
    number,
    head: {
      sha,
      ref: "upgrade/upstream-test",
      repo: { full_name: "fixture/repo" },
    },
    title: "Integrate upstream v1.2.12",
    html_url: `https://github.com/fixture/repo/pull/${number}`,
  });
  const run = (pages: unknown) =>
    spawnSync(
      "bash",
      [join(root, "scripts/mde-find-upgrade-pr.sh"), target, baseline],
      {
        cwd: dir,
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${join(dir, "bin")}:${process.env.PATH}`,
          GITHUB_REPOSITORY: "fixture/repo",
          FAKE_PAGES: json(pages),
        },
      },
    );
  const unrelated = run([[candidate(1, baseline)]]);
  expect(unrelated.status).toBe(0);
  expect(unrelated.stdout).toBe("");
  const duplicate = run([[candidate(1, baseline)], [candidate(2, genuine)]]);
  expect(duplicate.status).toBe(0);
  expect(duplicate.stdout.trim()).toBe(
    "https://github.com/fixture/repo/pull/2",
  );
});
test("scheduled discovery refuses downgrade and prerelease", () => {
  expect(discovery("v1.2.7", []).result.stderr).toContain("Refusing downgrade");
  expect(discovery("v1.2.12-rc.1", []).result.stderr).toContain(
    "Expected a stable vX.Y.Z release tag",
  );
});
test("stale baseline override is refused before network calls", () => {
  const { result } = discovery(version, [], "c".repeat(40));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Remove stale OPENBOT_UPSTREAM_COMMIT");
});

test("rejects conflicting duplicate version pins and a different final image", () => {
  let dir = fixture();
  writeFileSync(
    join(dir, "backend-images.env"),
    `OPENBOT_BACKEND_TAG=${version}\nOPENBOT_BACKEND_TAG=v1.2.7\n`,
  );
  expect(pins(dir).status).toBe(1);
  dir = fixture();
  writeFileSync(
    join(dir, "examples/mde/Dockerfile"),
    "ENV OPENBOT_BUILD_VERSION=" +
      version +
      "\nENV OPENBOT_BUILD_VERSION=v1.2.7\nFROM " +
      image +
      "\n",
  );
  expect(pins(dir).status).toBe(1);
  dir = fixture();
  writeFileSync(
    join(dir, "examples/mde/Dockerfile"),
    "ENV OPENBOT_BUILD_VERSION=" +
      version +
      "\nFROM " +
      image +
      "\nFROM ghcr.io/copilotkit/openbot:latest\n",
  );
  expect(pins(dir).status).toBe(1);
});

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

test("tenant CI runs only trusted base verifier, rejects changed pins and missing record", () => {
  const dir = fixture();
  const git = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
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
  const save = (message: string) => {
    git("add", ".");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.test",
      "commit",
      "-m",
      message,
    );
    return git("rev-parse", "HEAD");
  };
  const base = save("trusted scripts");
  const step = workflow("mde-tenant.yml").jobs.image?.steps.find(
    (step) => step.name === "Verify release provenance and MDE version pins",
  )?.run;
  if (!step) throw new Error("Missing tenant verification");
  const run = () =>
    spawnSync("bash", ["-c", step], {
      cwd: dir,
      encoding: "utf8",
      env: { ...process.env, BASE_SHA: base, GH_TOKEN: "synthetic-test-token" },
    });
  // Both PR scripts would lie if invoked; even the read token must not reach them.
  for (const file of ["mde-upstream-release.sh", "mde-check-upgrade-pins.sh"])
    writeFileSync(
      join(dir, "scripts", file),
      "touch executed-untrusted-script\nexit 0\n",
    );
  save("untrusted verifier edit");
  expect(run().stdout).toContain("Release pins unchanged");
  writeFileSync(
    join(dir, "examples/mde/Dockerfile"),
    `ENV OPENBOT_BUILD_VERSION=${version}\nFROM ghcr.io/copilotkit/openbot:latest\n`,
  );
  save("mismatched pin");
  const invalid = run();
  expect(invalid.status).toBe(1);
  expect(invalid.stderr).toContain("backend FROM");
  expect(existsSync(join(dir, "executed-untrusted-script"))).toBe(false);
  rmSync(join(dir, ".openbot-upstream.json"));
  save("missing baseline");
  const missing = run();
  expect(missing.status).toBe(1);
  expect(missing.stdout).toContain(
    "Missing regular pin file: .openbot-upstream.json",
  );
});
