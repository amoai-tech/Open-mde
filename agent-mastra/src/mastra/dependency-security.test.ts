import { expect, test } from "bun:test";
import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { finished } from "node:stream/promises";

test("the CLI's E2B archive dependency is patched and can still create archives", async () => {
  const require = createRequire(import.meta.url);
  const e2bRequire = createRequire(require.resolve("e2b"));
  const { version } = e2bRequire("tar/package.json") as { version: string };
  // CVE-2026-140240 requires at least 8.0.2; the other reported CVEs need 8.0.0.
  expect(Bun.semver.satisfies(version, ">=8.0.2")).toBe(true);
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

test("managed server and build tools resolve patched dependencies", () => {
  const require = createRequire(import.meta.url);
  const versionFrom = (parent: string, dependency: string) => {
    const from = createRequire(require.resolve(parent));
    return (from(`${dependency}/package.json`) as { version: string }).version;
  };
  for (const parent of ["execa", "@modelcontextprotocol/client"]) {
    expect(
      Bun.semver.satisfies(versionFrom(parent, "cross-spawn"), ">=7.1.1 <8"),
    ).toBe(true);
  }
  for (const parent of ["@hono/node-ws", "@modelcontextprotocol/node"]) {
    expect(
      Bun.semver.satisfies(
        versionFrom(parent, "@hono/node-server"),
        ">=2.1.6 <3",
      ),
    ).toBe(true);
  }
  expect(
    Bun.semver.satisfies(versionFrom("@hono/node-ws", "ws"), ">=8.23.0 <9"),
  ).toBe(true);
  expect(
    Bun.semver.satisfies(versionFrom("archiver", "readdir-glob"), ">=4.0.0 <5"),
  ).toBe(true);
  expect(
    Bun.semver.satisfies(
      versionFrom("readdir-glob", "minimatch"),
      ">=11.0.8 <12",
    ),
  ).toBe(true);
});

test("the CLI archive glob includes only matching files after the dependency upgrade", async () => {
  const require = createRequire(import.meta.url);
  // Exercise the actual parent of the glob override (CLI build/archive path).
  const { TarArchive } = require("archiver");
  const { extract } = require("tar");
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
