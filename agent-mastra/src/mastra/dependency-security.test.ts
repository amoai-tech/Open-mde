import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("the CLI's E2B archive dependency is patched and can still create archives", async () => {
  const require = createRequire(import.meta.url);
  const e2bRequire = createRequire(require.resolve("e2b"));
  const { version } = e2bRequire("tar/package.json") as { version: string };
  // CVE-2026-140240 requires at least 8.0.2; the other reported CVEs need 8.0.0.
  expect(Bun.semver.satisfies(version, ">=8.0.2")).toBe(true);
  const { create, extract } = await import(e2bRequire.resolve("tar"));
  const dir = await mkdtemp(join(tmpdir(), "mastra-tar-qa-"));
  try {
    const archive = join(dir, "fixture.tgz");
    const output = join(dir, "output");
    await writeFile(join(dir, "fixture.txt"), "archive fixture");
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
    await mkdir(output);
    await extract({ file: archive, cwd: output });
    expect(await readFile(join(output, "fixture.txt"), "utf8")).toBe(
      "archive fixture",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
