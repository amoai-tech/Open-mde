import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const root = join(import.meta.dir, "../..");
export const commit = "a".repeat(40);
export const image = `ghcr.io/copilotkit/openbot@sha256:${"b".repeat(64)}`;
export const version = "v1.2.11";
export const json = (value: unknown) => JSON.stringify(value);

export function gitIn(dir: string) {
  return (...args: string[]) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
}

export function saveCommit(
  git: ReturnType<typeof gitIn>,
  message: string,
  path = ".",
) {
  git("add", path);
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
}

export function createFixtures() {
  const directories: string[] = [];
  const cleanup = () => {
    for (const dir of directories.splice(0))
      rmSync(dir, { recursive: true, force: true });
  };
  function fixture() {
    const dir = mkdtempSync(join(tmpdir(), "mde-upgrade-test-"));
    directories.push(dir);
    mkdirSync(join(dir, "examples/mde"), { recursive: true });
    writeFileSync(
      join(dir, "package.json"),
      json({ version: version.slice(1) }),
    );
    writeFileSync(
      join(dir, ".openbot-upstream.json"),
      json({
        upstreamRepository: "CopilotKit/OpenBot",
        upstreamCommit: commit,
      }),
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

  return { directories, cleanup, fixture };
}
