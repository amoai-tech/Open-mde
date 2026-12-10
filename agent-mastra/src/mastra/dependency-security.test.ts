import { expect, test } from "bun:test";
import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { finished } from "node:stream/promises";

// Resolve declared dependency edges from the installed CLI, not root hoisting.
function cliRequire() {
  return createRequire(createRequire(import.meta.url).resolve("mastra"));
}

function platformRequire() {
  return createRequire(cliRequire().resolve("@mastra/platform"));
}

function e2bArchiveRequire() {
  const workspace = createRequire(
    platformRequire().resolve("@mastra/platform-workspace"),
  );
  return createRequire(workspace.resolve("e2b"));
}

function mcpRequire() {
  const connect = createRequire(platformRequire().resolve("@mastra/connect"));
  return createRequire(connect.resolve("@mastra/mcp"));
}

function packageVersion(manifest: unknown, name: string): string {
  if (
    typeof manifest !== "object" ||
    manifest === null ||
    !("version" in manifest) ||
    typeof manifest.version !== "string" ||
    manifest.version.trim() === ""
  ) {
    throw new Error(`Missing or invalid package version: ${name}`);
  }
  return manifest.version;
}

function expectPatchedVersion(manifest: unknown, name: string, range: string) {
  expect(Bun.semver.satisfies(packageVersion(manifest, name), range)).toBe(
    true,
  );
}

test("the CLI's E2B archive dependency is patched and can still create archives", async () => {
  const e2bRequire = e2bArchiveRequire();
  // CVE-2026-140240 requires at least 8.0.2; the other reported CVEs need 8.0.0.
  expectPatchedVersion(e2bRequire("tar/package.json"), "E2B tar", ">=8.0.2");
  // Load the exact package resolved by E2B, using a fixed module specifier.
  const { create, extract } = e2bRequire("tar");
  const dir = await mkdtemp(join(tmpdir(), "mastra-tar-qa-"));
  try {
    const archive = join(dir, "fixture.tgz");
    await Bun.write(join(dir, "fixture.txt"), "archive fixture");
    // E2B spools files with these options before uploading a template archive.
    await create(
      {
        gzip: true,
        cwd: dir,
        follow: false,
        noDirRecurse: true,
        file: archive,
      },
      ["fixture.txt"],
    );
    const output = await mkdtemp(join(dir, "output-"));
    await extract({ file: archive, cwd: output });
    expect(await Bun.file(join(output, "fixture.txt")).text()).toBe(
      "archive fixture",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("package version validation rejects malformed metadata", () => {
  for (const manifest of [null, {}, { version: 42 }, { version: "" }]) {
    expect(() => packageVersion(manifest, "fixture")).toThrow(
      "Missing or invalid package version: fixture",
    );
  }
});

test("managed server and build tools resolve patched dependencies", () => {
  const project = createRequire(import.meta.url);
  const core = createRequire(project.resolve("@mastra/core"));
  const client = createRequire(
    mcpRequire().resolve("@modelcontextprotocol/client"),
  );
  for (const parent of [core, cliRequire()]) {
    const execa = createRequire(parent.resolve("execa"));
    expectPatchedVersion(
      execa("cross-spawn/package.json"),
      "execa cross-spawn",
      ">=7.1.1 <8",
    );
  }
  expectPatchedVersion(
    client("cross-spawn/package.json"),
    "MCP cross-spawn",
    ">=7.1.1 <8",
  );
});

test("managed HTTP and websocket dependencies resolve patched versions", () => {
  const deployer = createRequire(cliRequire().resolve("@mastra/deployer"));
  const websocket = createRequire(deployer.resolve("@hono/node-ws"));
  const node = createRequire(
    mcpRequire().resolve("@modelcontextprotocol/node"),
  );
  for (const parent of [websocket, node]) {
    expectPatchedVersion(
      parent("@hono/node-server/package.json"),
      "Hono node server",
      ">=2.1.6 <3",
    );
  }
  expectPatchedVersion(websocket("ws/package.json"), "Hono ws", ">=8.23.0 <9");
});

test("CLI archive globs resolve patched versions through archiver", () => {
  const archiver = createRequire(cliRequire().resolve("archiver"));
  const glob = createRequire(archiver.resolve("readdir-glob"));
  expectPatchedVersion(
    archiver("readdir-glob/package.json"),
    "archiver readdir-glob",
    ">=4.0.0 <5",
  );
  expectPatchedVersion(
    glob("minimatch/package.json"),
    "readdir-glob minimatch",
    ">=11.0.8 <12",
  );
});

test("the CLI archive glob includes only matching files after the dependency upgrade", async () => {
  // Exercise the actual parent of the glob override (CLI build/archive path).
  const { TarArchive } = cliRequire()("archiver");
  const { extract } = e2bArchiveRequire()("tar");
  const dir = await mkdtemp(join(tmpdir(), "mastra-glob-qa-"));
  try {
    const input = await mkdtemp(join(dir, "input-"));
    const output = await mkdtemp(join(dir, "output-"));
    await Bun.write(join(input, "include.txt"), "selected file");
    await Bun.write(join(input, "exclude.json"), "{}");
    const archive = join(dir, "fixture.tar");
    const stream = createWriteStream(archive);
    const writer = new TarArchive();
    writer.on("error", (error: Error) => stream.destroy(error));
    writer.pipe(stream);
    writer.glob("*.txt", { cwd: input });
    await Promise.all([writer.finalize(), finished(stream)]);
    await extract({ file: archive, cwd: output });
    expect(await Bun.file(join(output, "include.txt")).text()).toBe(
      "selected file",
    );
    expect(await Bun.file(join(output, "exclude.json")).exists()).toBe(false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
