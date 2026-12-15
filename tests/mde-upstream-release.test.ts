import { afterEach, expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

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
    '#!/bin/sh\ncase "$1" in\nrelease) case "$2" in\nview) printf "%s\\n" "$FAKE_RELEASE";;\ndownload) while [ "$#" -gt 0 ]; do if [ "$1" = -D ]; then shift; cp "$FAKE_MANIFEST" "$1/release-manifest.json"; touch "$1/release-provenance.sigstore.json"; exit 0; fi; shift; done; exit 98;;\nesac;;\nattestation) [ "$#" -eq 9 ] && [ "$2" = verify ] && [ "$4" = --repo ] && [ "$5" = CopilotKit/OpenBot ] && [ "$6" = --signer-workflow ] && [ "$7" = CopilotKit/OpenBot/.github/workflows/publish-release.yml ] && [ "$8" = --bundle ] && [ "$9" = "$(dirname "$3")/release-provenance.sigstore.json" ] || exit 97; [ "$FAKE_MODE" != bad-attestation ] || exit 1; printf "verified\\n";;\n*) exit 99;;\nesac\n',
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

function validManifest() {
  return {
    version,
    source: { commit },
    distribution: {
      repository: "CopilotKit/OpenBot",
      id: "CopilotKit/OpenBot",
      channel: "stable",
    },
    artifacts: { images: { openbot: { reference: image } } },
  };
}

test.each([
  ["valid", 0, ""],
  ["bad-attestation", 1, "Official release attestation could not be verified"],
  ["wrong-tag", 1, "Official tag commit differs"],
  ["prerelease", 1, "Release is not the requested official stable tag"],
] as const)("release manifest verification: %s", (mode, status, reason) => {
  const dir = fixture();
  mkdirSync(join(dir, "bin"));
  const manifest = validManifest();
  writeFileSync(join(dir, "signed.json"), json(manifest));
  installReleaseCli(dir);
  const result = verifyRelease(dir, mode);
  expect(result.status).toBe(status);
  if (status === 0) expect(JSON.parse(result.stdout)).toEqual(manifest);
  else {
    expect(result.stderr).toContain(reason);
    expect(result.stdout).toBe("");
  }
});

type Manifest = ReturnType<typeof validManifest>;
const invalidManifests: [string, (manifest: Manifest) => void][] = [
  [
    "version",
    (m) => {
      m.version = "v1.2.7";
    },
  ],
  [
    "source commit",
    (m) => {
      m.source.commit = "c".repeat(40);
    },
  ],
  [
    "distribution repository",
    (m) => {
      m.distribution.repository = "other/OpenBot";
    },
  ],
  [
    "distribution id",
    (m) => {
      m.distribution.id = "other/OpenBot";
    },
  ],
  [
    "distribution channel",
    (m) => {
      m.distribution.channel = "preview";
    },
  ],
  [
    "image repository",
    (m) => {
      m.artifacts.images.openbot.reference = image.replace(
        "copilotkit",
        "other",
      );
    },
  ],
  [
    "image digest",
    (m) => {
      m.artifacts.images.openbot.reference = image.slice(0, -1);
    },
  ],
  [
    "mutable image tag",
    (m) => {
      m.artifacts.images.openbot.reference =
        "ghcr.io/copilotkit/openbot:latest";
    },
  ],
];

test.each(invalidManifests)(
  "rejects attested manifest with invalid %s",
  (_field, mutate) => {
    const dir = fixture();
    mkdirSync(join(dir, "bin"));
    const manifest = validManifest();
    mutate(manifest);
    writeFileSync(join(dir, "signed.json"), json(manifest));
    installReleaseCli(dir);
    const result = verifyRelease(dir, "valid");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Authenticated manifest has inconsistent");
    expect(result.stdout).toBe("");
  },
);
