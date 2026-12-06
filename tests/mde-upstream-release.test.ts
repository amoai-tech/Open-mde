import { afterEach, expect, test } from "bun:test";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scratch: string[] = [];
afterEach(() => {
  for (const directory of scratch.splice(0))
    rmSync(directory, { recursive: true, force: true });
});
const previous = "a".repeat(40);
const next = "b".repeat(40);
const image = `ghcr.io/copilotkit/openbot@sha256:${"c".repeat(64)}`;
const oldImage = `ghcr.io/copilotkit/openbot@sha256:${"d".repeat(64)}`;

function fixture(
  options: {
    upgrade?: boolean;
    mismatch?: boolean;
    latest?: string;
    attestation?: boolean;
    openPR?: boolean;
    priorRun?: boolean;
    activeRun?: boolean;
    wrongCommit?: boolean;
    ancestor?: boolean;
  } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "mde-upgrade-"));
  scratch.push(dir);
  for (const path of ["scripts", "examples/mde", "bin"])
    mkdirSync(join(dir, path), { recursive: true });
  const version = options.upgrade ? "1.2.11" : "1.2.7";
  const baseline = options.upgrade ? next : previous;
  writeFileSync(join(dir, "package.json"), JSON.stringify({ version }));
  writeFileSync(
    join(dir, ".openbot-upstream.json"),
    JSON.stringify({
      upstreamRepository: "CopilotKit/OpenBot",
      upstreamCommit: baseline,
    }),
  );
  writeFileSync(
    join(dir, "backend-images.env"),
    `OPENBOT_BACKEND_TAG=v${version}\n`,
  );
  writeFileSync(
    join(dir, "examples/mde/Dockerfile"),
    "ENV OPENBOT_BUILD_VERSION=v" +
      (options.mismatch ? "1.2.7" : version) +
      "\nFROM " +
      (options.mismatch ? oldImage : image) +
      "\n",
  );
  copyFileSync(
    join(import.meta.dir, "../scripts/mde-upstream-release.sh"),
    join(dir, "scripts/mde-upstream-release.sh"),
  );
  const tag = options.latest ?? `v${version}`;
  const tagCommit = tag === "v1.2.7" ? previous : next;
  writeFileSync(
    join(dir, "manifest.json"),
    JSON.stringify({
      schemaVersion: 1,
      version: tag,
      distribution: {
        id: "CopilotKit/OpenBot",
        repository: "CopilotKit/OpenBot",
        channel: "stable",
      },
      source: {
        commit: options.wrongCommit ? "e".repeat(40) : tagCommit,
        upstreamCommit: tagCommit,
        upstreamRepository: "CopilotKit/openbot",
        modified: false,
      },
      artifacts: { images: { openbot: { reference: image } } },
      compatibility: { database: { to: "migration" } },
      upgrade: { recovery: "restore-backup" },
    }),
  );
  const mockGh = [
    "#!/bin/bash",
    "set -eu",
    'case "$1 $2" in',
    '  "release download") for last in "$@"; do :; done; cp "$FIXTURE/manifest.json" "$last/release-manifest.json";;',
    '  "attestation verify") exit "$ATTESTATION_EXIT";;',
    '  "api repos/CopilotKit/OpenBot/releases/latest") echo "$LATEST";;',
    '  "api repos/CopilotKit/OpenBot/compare/"*) echo ahead;;',
    '  "api --paginate") case "$3" in *"/pulls?"*) echo "$PRS";; *"/runs?"*) echo "$RUNS";; *) exit 3;; esac;;',
    '  "workflow run") echo "$*" >> "$FIXTURE/dispatch";;',
    '  *) echo "unexpected gh call: $*" >&2; exit 3;;',
    "esac",
  ].join("\n");
  writeFileSync(join(dir, "bin/gh"), mockGh);
  writeFileSync(
    join(dir, "bin/git"),
    '#!/bin/bash\nif [[ "$1" == merge-base ]]; then exit "$ANCESTOR_EXIT"; fi\nprintf "%s\\trefs/tags/%s\\n" "$TAG_COMMIT" "$LATEST"\n',
  );
  for (const executable of ["gh", "git"])
    chmodSync(join(dir, "bin", executable), 0o755);
  const env = {
    ...process.env,
    PATH: `${join(dir, "bin")}:${process.env.PATH}`,
    FIXTURE: dir,
    GITHUB_STEP_SUMMARY: "",
    GITHUB_REPOSITORY: "test/fork",
    LATEST: tag,
    TAG_COMMIT: tagCommit,
    ATTESTATION_EXIT: options.attestation === false ? "1" : "0",
    ANCESTOR_EXIT: options.ancestor === false ? "1" : "0",
    PRS: JSON.stringify(
      options.openPR
        ? [
            {
              head: { ref: "upgrade/upstream-1" },
              title: `Integrate upstream ${tag}`,
            },
          ]
        : [],
    ),
    RUNS: JSON.stringify({
      workflow_runs: options.priorRun
        ? [
            {
              status: "completed",
              display_title: `Integrate upstream ${tag} (${tagCommit})`,
            },
          ]
        : options.activeRun
          ? [{ status: "in_progress", display_title: "another release" }]
          : [],
    }),
  };
  return {
    dir,
    run(mode: string, dry = true) {
      const result = Bun.spawnSync(
        ["bash", join(dir, "scripts/mde-upstream-release.sh"), mode],
        { env: { ...env, MDE_UPSTREAM_DRY_RUN: String(dry) } },
      );
      return {
        code: result.exitCode,
        text: result.stdout.toString() + result.stderr.toString(),
      };
    },
  };
}

test("verified manifest matches existing source and image pins", () => {
  expect(fixture().run("check").code).toBe(0);
});
test("stale MDE pin fails until explicitly synchronized", () => {
  const f = fixture({ upgrade: true, mismatch: true });
  expect(f.run("check").code).not.toBe(0);
  expect(f.run("sync").code).toBe(0);
  expect(f.run("check").code).toBe(0);
  expect(
    readFileSync(join(f.dir, "examples/mde/Dockerfile"), "utf8"),
  ).toContain(`FROM ${image}`);
});
test("wrong manifest commit, invalid attestation, and missing ancestry are refused", () => {
  for (const options of [
    { wrongCommit: true },
    { attestation: false },
    { ancestor: false },
  ])
    expect(fixture(options).run("check").code).not.toBe(0);
});
test("stable newer version is detected without dispatching in dry run", () => {
  const f = fixture({ latest: "v1.2.11" });
  expect(f.run("discover").text).toContain("Dry run: would dispatch");
  expect(existsSync(join(f.dir, "dispatch"))).toBe(false);
});
test("scheduled discovery dispatches exactly the existing upgrade workflow", () => {
  const f = fixture({ latest: "v1.2.11" });
  expect(f.run("discover", false).code).toBe(0);
  expect(readFileSync(join(f.dir, "dispatch"), "utf8")).toContain(
    "workflow run upstream-upgrade.yml --repo test/fork --ref main -f tag=v1.2.11 -f commit=" +
      next,
  );
});
test("discovery skips current, open proposals, and attempted or active integrations", () => {
  for (const options of [
    {},
    { latest: "v1.2.11", openPR: true },
    { latest: "v1.2.11", priorRun: true },
    { latest: "v1.2.11", activeRun: true },
  ]) {
    const f = fixture(options);
    expect(f.run("discover", false).code).toBe(0);
    expect(existsSync(join(f.dir, "dispatch"))).toBe(false);
  }
});
test("discovery refuses downgrade and prerelease", () => {
  for (const latest of ["v1.2.6", "v1.2.11-rc.1"]) {
    const f = fixture({ latest });
    expect(f.run("discover", false).code).not.toBe(0);
    expect(existsSync(join(f.dir, "dispatch"))).toBe(false);
  }
});

// Real Git merge: documentation travels with the selected tag, not a separate main download.
test("upstream release docs merge while MDE-only docs are preserved", async () => {
  const dir = mkdtempSync(join(tmpdir(), "mde-upgrade-docs-"));
  scratch.push(dir, `${dir}-candidate`);
  const git = (...args: string[]) => {
    const result = Bun.spawnSync(
      [
        "git",
        "-c",
        "user.name=Upgrade Test",
        "-c",
        "user.email=upgrade@example.test",
        ...args,
      ],
      { cwd: dir },
    );
    if (result.exitCode !== 0) throw new Error(result.stderr.toString());
    return result.stdout.toString().trim();
  };
  git("init", "-b", "main");
  mkdirSync(join(dir, "docs"));
  writeFileSync(join(dir, "docs/upstream.md"), "old docs\n");
  writeFileSync(join(dir, "docs/removed.md"), "obsolete\n");
  git("add", ".");
  git("commit", "-m", "baseline");
  const baseline = git("rev-parse", "HEAD");
  git("switch", "-c", "upstream");
  writeFileSync(join(dir, "docs/upstream.md"), "release docs\n");
  writeFileSync(join(dir, "docs/new.md"), "new feature guide\n");
  rmSync(join(dir, "docs/removed.md"));
  git("add", ".");
  git("commit", "-m", "release");
  git("tag", "v1.2.11");
  const upstream = git("rev-parse", "HEAD");
  git("switch", "main");
  writeFileSync(join(dir, "docs/mde.md"), "MDE-specific guide\n");
  git("add", ".");
  git("commit", "-m", "MDE docs");
  const { integrateUpstream } = await import("../scripts/integrate-upstream");
  const output = `${dir}-candidate`;
  const report = await integrateUpstream({
    repositoryRoot: dir,
    outputDirectory: output,
    branch: "upgrade/docs",
    baselineCommit: baseline,
    upstreamRepository: dir,
    upstreamRef: "refs/tags/v1.2.11",
    upstreamCommit: upstream,
    checks: [[process.execPath, "-e", "0"]],
  });
  expect(report.status).toBe("ready");
  expect(readFileSync(join(output, "docs/upstream.md"), "utf8")).toBe(
    "release docs\n",
  );
  expect(existsSync(join(output, "docs/new.md"))).toBe(true);
  expect(existsSync(join(output, "docs/removed.md"))).toBe(false);
  expect(readFileSync(join(output, "docs/mde.md"), "utf8")).toBe(
    "MDE-specific guide\n",
  );
});
