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
  createFixtures,
  gitIn,
  json,
  root,
  saveCommit,
  version,
} from "./fixtures/mde-upstream-upgrade";

const { fixture, cleanup } = createFixtures();
afterEach(cleanup);

function prepareDiscovery(dir: string) {
  const git = gitIn(dir);
  git("init", "-b", "main");
  const baseline = saveCommit(git, "baseline", "package.json");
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
}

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
  prepareDiscovery(dir);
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

function prepareProposals() {
  const dir = fixture();
  const git = gitIn(dir);
  git("init", "-b", "main");
  const save = (message: string) => saveCommit(git, message);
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
  return { dir, baseline, target, genuine, reverted };
}

test("deduplication requires actual upstream ancestry and recorded metadata, not just a title", () => {
  const { dir, baseline, target, genuine, reverted } = prepareProposals();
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

test.each([
  ["v1.2.7", "Refusing downgrade"],
  ["v1.2.12-rc.1", "Expected a stable vX.Y.Z release tag"],
])("scheduled discovery refuses %s with failure status", (tag, reason) => {
  const { result, dir } = discovery(tag, []);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(reason);
  expect(existsSync(join(dir, "out"))).toBe(false);
});
test("stale baseline override is refused before network calls", () => {
  const { result } = discovery(version, [], "c".repeat(40));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Remove stale OPENBOT_UPSTREAM_COMMIT");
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
