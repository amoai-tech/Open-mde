import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  commit,
  createFixtures,
  image,
  json,
  root,
  version,
} from "./fixtures/mde-upstream-upgrade";

const { fixture, cleanup } = createFixtures();
afterEach(cleanup);

function installReleaseCli(dir: string) {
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
}

function verifyRelease(dir: string, mode: string) {
  return spawnSync(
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
}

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
  installReleaseCli(dir);
  const result = verifyRelease(dir, mode);
  expect(result.status).toBe(status);
  if (status === 0) expect(JSON.parse(result.stdout)).toEqual(manifest);
  else {
    expect(result.stderr).toContain(reason);
    expect(result.stdout).toBe("");
  }
});
