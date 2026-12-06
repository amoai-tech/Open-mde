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

function discovery(
  tag: string,
  open: unknown[],
  override = "",
  opts: {
    apiFail?: boolean;
    missingOutput?: boolean;
    packageVersion?: string;
  } = {},
) {
  const dir = fixture();
  if (opts.packageVersion)
    writeFileSync(
      join(dir, "package.json"),
      json({ version: opts.packageVersion }),
    );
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
    '#!/bin/sh\ncase "$1" in api) [ "$FAKE_API_FAIL" != 1 ] || exit 22; echo "$FAKE_TAG";; pr) printf "%s\\n" "$FAKE_OPEN";; *) exit 99;; esac\n',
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
        GITHUB_OUTPUT: opts.missingOutput ? "" : join(dir, "out"),
        FAKE_API_FAIL: opts.apiFail ? "1" : "0",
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
  rmSync(join(dir, "upstream.txt"));
  const reverted = save("revert upstream content but retain record");
  git("update-ref", "refs/pull/3/head", reverted);
  git("switch", "--detach", baseline);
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
  const rollback = run([[candidate(3, reverted)]]);
  expect(rollback.status).toBe(1);
  expect(rollback.stderr).toContain("contains no upstream delta");
  expect(rollback.stdout).toBe("");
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

test.each([
  [
    "backend-images.env",
    `OPENBOT_BACKEND_TAG=${version}\nOPENBOT_BACKEND_TAG=v1.2.7\n`,
    "backend-images.env",
  ],
  [
    "examples/mde/Dockerfile",
    `ENV OPENBOT_BUILD_VERSION=${version}\nENV OPENBOT_BUILD_VERSION=v1.2.7\nFROM ${image}\n`,
    "frontend version",
  ],
  [
    "examples/mde/Dockerfile",
    `ENV OPENBOT_BUILD_VERSION=${version}\nFROM ${image}\nFROM ghcr.io/copilotkit/openbot:latest\n`,
    "backend FROM",
  ],
  [
    "backend-images.env",
    `export OPENBOT_BACKEND_TAG=${version}\n`,
    "backend-images.env",
  ],
  [
    "backend-images.env",
    `OPENBOT_BACKEND_TAG=${version} # comment\n`,
    "backend-images.env",
  ],
  [
    "examples/mde/Dockerfile",
    `env OPENBOT_BUILD_VERSION ${version}\nFROM ${image}\n`,
    "frontend version",
  ],
  [
    "examples/mde/Dockerfile",
    `ENV OPENBOT_BUILD_VERSION=${version} # comment\nFROM ${image}\n`,
    "frontend version",
  ],
  [
    "package.json",
    json({ version }),
    "Expected canonical package.json version",
  ],
  ["package.json", "{}", "Missing package.json version"],
  [
    ".openbot-upstream.json",
    json({ upstreamRepository: "CopilotKit/OpenBot" }),
    "Missing recorded upstream commit",
  ],
  ["manifest.json", "{}", "Missing manifest backend image"],
])(
  "rejects invalid or noncanonical pins in %s (%s)",
  (file, contents, reason) => {
    const dir = fixture();
    writeFileSync(join(dir, file), contents);
    const result = pins(dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(reason);
  },
);

test("missing baseline fails with actionable message", () => {
  const dir = fixture();
  rmSync(join(dir, ".openbot-upstream.json"));
  expect(pins(dir).stderr).toContain("Missing regular .openbot-upstream.json");
});

test.each([
  ["bad-json", {}, "Expected a stable vX.Y.Z release tag"],
  [version, { apiFail: true }, "Cannot discover official stable release"],
  [
    version,
    { missingOutput: true },
    "Missing required environment variable: GITHUB_OUTPUT",
  ],
  [
    version,
    { packageVersion: version },
    "Expected canonical package.json version",
  ],
] as const)(
  "discovery rejects invalid metadata/configuration (%s, %j)",
  (tag, opts, reason) => {
    const { result, dir } = discovery(tag, [], "", opts);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(reason);
    expect(existsSync(join(dir, "out"))).toBe(false);
  },
);

test.each([
  ["valid", 0, ""],
  ["bad-attestation", 1, "Official release attestation could not be verified"],
  ["bad-manifest", 1, "Authenticated manifest has inconsistent"],
  ["wrong-tag", 1, "Official tag commit differs"],
  ["prerelease", 1, "Release is not the requested official stable tag"],
] as const)("release manifest verification: %s", (mode, status, reason) => {
  const dir = fixture();
  mkdirSync(join(dir, "bin"));
  const manifest = {
    version,
    source: { commit },
    distribution: {
      repository: "CopilotKit/OpenBot",
      id: "CopilotKit/OpenBot",
      channel: "stable",
    },
    artifacts: { images: { openbot: { reference: image } } },
  };
  writeFileSync(
    join(dir, "signed.json"),
    json(
      mode === "bad-manifest" ? { ...manifest, version: "v1.2.7" } : manifest,
    ),
  );
  writeFileSync(
    join(dir, "bin/gh"),
    '#!/bin/sh\ncase "$1" in\nrelease) case "$2" in\nview) printf "%s\\n" "$FAKE_RELEASE";;\ndownload) while [ "$#" -gt 0 ]; do if [ "$1" = -D ]; then shift; cp "$FAKE_MANIFEST" "$1/release-manifest.json"; touch "$1/release-provenance.sigstore.json"; exit 0; fi; shift; done; exit 98;;\nesac;;\nattestation) [ "$FAKE_MODE" != bad-attestation ] || exit 1; printf "verified\\n";;\n*) exit 99;;\nesac\n',
    { mode: 0o755 },
  );
  writeFileSync(
    join(dir, "bin/git"),
    '#!/bin/sh\nprintf "%s\\trefs/tags/v1.2.11\\n" "$FAKE_COMMIT"\n',
    { mode: 0o755 },
  );
  const result = spawnSync(
    "bash",
    [join(root, "scripts/mde-upstream-release.sh"), version, commit],
    {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${join(dir, "bin")}:${process.env.PATH}`,
        FAKE_RELEASE: json({
          tagName: version,
          isDraft: false,
          isPrerelease: mode === "prerelease",
        }),
        FAKE_MANIFEST: join(dir, "signed.json"),
        FAKE_MODE: mode,
        FAKE_COMMIT: mode === "wrong-tag" ? "c".repeat(40) : commit,
      },
    },
  );
  expect(result.status).toBe(status);
  if (status === 0) expect(JSON.parse(result.stdout)).toEqual(manifest);
  else {
    expect(result.stderr).toContain(reason);
    expect(result.stdout).toBe("");
  }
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
  // A real protected main ref separate from the PR's untrusted working tree.
  const remote = join(dir, "..", `${dir.split("/").at(-1)}-remote.git`);
  directories.push(remote);
  git("clone", "--bare", dir, remote);
  git("remote", "add", "origin", remote);
  const step = workflow("mde-tenant.yml").jobs.image?.steps.find(
    (step) => step.name === "Verify release provenance and MDE version pins",
  )?.run;
  if (!step) throw new Error("Missing tenant verification");
  const run = (baseRef = "main") =>
    spawnSync("bash", ["-c", step], {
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
  // Both PR scripts would lie if invoked; even the read token must not reach them.
  for (const file of ["mde-upstream-release.sh", "mde-check-upgrade-pins.sh"])
    writeFileSync(
      join(dir, "scripts", file),
      "touch executed-untrusted-script\nexit 0\n",
    );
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
