import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";

const script = readFileSync(
  join(
    import.meta.dir,
    "../.claude/skills/impeccable/scripts/live-browser-ignores.js",
  ),
  "utf8",
);
const context = runInNewContext(`${script}\n__IMPECCABLE_LIVE_IGNORES__`) as {
  resolveDetectIgnores(options: {
    ignores: { ignoreFiles: string[]; roots?: string[] };
    pathname: string;
  }): { skipScan: boolean };
};
const matches = (pattern: string, pathname: string, roots?: string[]) =>
  context.resolveDetectIgnores({
    ignores: { ignoreFiles: [pattern], roots },
    pathname,
  }).skipScan;

describe("Impeccable developer ignore matching", () => {
  test("preserves literal paths, wildcards, recursive directories and brace alternatives", () => {
    expect(matches("src/**/*.html", "/page.html", ["src"])).toBe(true);
    expect(matches("src/**/*.html", "/nested/page.html", ["src"])).toBe(true);
    expect(matches("src/*.html", "/nested/page.html", ["src"])).toBe(false);
    expect(matches("a?.{html,css}", "/a1.css")).toBe(true);
    expect(matches("a?.{html,css}", "/a12.css")).toBe(false);
    expect(matches("literal+name.html", "/literal+name.html")).toBe(true);
    expect(matches("literal+name.html", "/literalname.html")).toBe(false);
    expect(matches("x{a*,b}.html", "/xa*.html")).toBe(true);
    expect(matches("x{a*,b}.html", "/xaaaa.html")).toBe(false);
  });

  test("complex nonmatching wildcards cannot stall a browser scan", () => {
    const result = runInNewContext(
      `${script}\n__IMPECCABLE_LIVE_IGNORES__.resolveDetectIgnores(options)`,
      {
        options: {
          ignores: { ignoreFiles: [`${Array(14).fill("*a").join("")}b`] },
          pathname: `/${"a".repeat(36)}`,
        },
      },
      { timeout: 500 },
    ) as { skipScan: boolean };
    expect(result.skipScan).toBe(false);
    expect(matches("*".repeat(1025), "/example.html")).toBe(false);
  });
});
