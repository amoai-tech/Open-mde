import { afterEach, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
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
    json({ upstreamCommit: commit }),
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
    json({ upstreamCommit: "c".repeat(40) }),
    "Recorded upstream commit",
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
test("scheduled discovery skips an already open upstream PR", () => {
  const { result, dir } = discovery("v1.2.12", [
    { headRefName: "upgrade/upstream-1", title: "Integrate upstream v1.2.12" },
  ]);
  expect(result.status).toBe(0);
  expect(readFileSync(join(dir, "summary"), "utf8")).toContain("already open");
});
test("scheduled discovery refuses downgrade and prerelease", () => {
  expect(discovery("v1.2.7", []).result.status).not.toBe(0);
  expect(discovery("v1.2.12-rc.1", []).result.status).not.toBe(0);
});
test("stale baseline override is refused before network calls", () => {
  const { result } = discovery(version, [], "c".repeat(40));
  expect(result.status).toBe(1);
  expect(result.stdout).toContain("Remove stale OPENBOT_UPSTREAM_COMMIT");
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
