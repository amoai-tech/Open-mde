import { afterEach, expect, test } from "bun:test";
import { setDefaultTimeout } from "bun:test";
setDefaultTimeout(15_000);

import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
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
