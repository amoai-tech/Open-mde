import { execFileSync } from "node:child_process";
import {
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

type LedgerEntry = { version: string; name: string };
type HistoryEntry = { file: string; blob: string };
const filename = /^(\d{14})_([a-zA-Z0-9_]+)\.sql$/;
function entries(files: string[]): LedgerEntry[] {
  const seen = new Set<string>();
  return [...files].sort().map((file) => {
    const match = filename.exec(file);
    if (!match?.[1] || !match[2] || seen.has(match[1]))
      throw new Error(`Invalid or duplicate migration: ${file}`);
    seen.add(match[1]);
    return { version: match[1], name: match[2] };
  });
}

/** No database I/O: a real ledger must match the complete ordered prefix. */
export function pendingBusinessMigrations(
  history: string[],
  owned: string[],
  ledger: unknown,
): string[] {
  const historical = entries(history);
  const expected = entries([...history, ...owned]);
  if (historical.some((row, i) => row.version !== expected[i]?.version))
    throw new Error("New migration must follow the historical cutoff.");
  if (
    !Array.isArray(ledger) ||
    ledger.length < historical.length ||
    ledger.length > expected.length
  )
    throw new Error(
      "Ledger does not contain exactly the historical baseline plus a valid applied prefix.",
    );
  for (const [i, row] of ledger.entries()) {
    if (
      !row ||
      typeof row !== "object" ||
      row.version !== expected[i]?.version ||
      row.name !== expected[i]?.name
    )
      throw new Error(
        `Ledger mismatch at entry ${i + 1}; reconcile before release.`,
      );
  }
  return expected
    .slice(ledger.length)
    .map((row) => `${row.version}_${row.name}.sql`);
}

function git(root: string, args: string[]) {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  });
}
const topLevelSql = (root: string, revision: string) =>
  git(root, ["ls-tree", "-r", "--name-only", revision, "supabase/migrations"])
    .trim()
    .split("\n")
    .filter((path) => /^supabase\/migrations\/[^/]+\.sql$/.test(path))
    .map((path) => path.slice("supabase/migrations/".length))
    .sort();

function main() {
  const [legacyArg, ledgerArg, ...extra] = process.argv.slice(2);
  if (!legacyArg || !ledgerArg || extra.length)
    throw new Error(
      "Usage: bun scripts/prepare-mde-business-migrations.ts <legacy-checkout> <ledger.json>",
    );
  const root = resolve(import.meta.dir, "..");
  const legacy = resolve(legacyArg);
  const manifest = JSON.parse(
    readFileSync(join(root, "supabase/legacy-history.json"), "utf8"),
  ) as {
    legacyRevision: string;
    history: HistoryEntry[];
    observedLedger: LedgerEntry[];
  };
  const historical = manifest.history.map((entry) => entry.file);
  if (
    git(legacy, ["rev-parse", "origin/main"]).trim() !== manifest.legacyRevision
  )
    throw new Error(
      "Legacy main moved: reconcile its migration history before staging.",
    );
  if (
    JSON.stringify(topLevelSql(legacy, manifest.legacyRevision)) !==
    JSON.stringify([...historical].sort())
  )
    throw new Error("Historical migration filenames differ from the manifest.");
  for (const entry of manifest.history) {
    if (
      git(legacy, [
        "rev-parse",
        `${manifest.legacyRevision}:supabase/migrations/${entry.file}`,
      ]).trim() !== entry.blob
    )
      throw new Error("Historical blob changed.");
  }
  // Require all SQL inputs (including ignored files) to match the reviewed commit.
  if (git(root, ["status", "--porcelain", "--", "supabase"]).trim())
    throw new Error("Commit migration and manifest changes before staging.");
  const owned = topLevelSql(root, "HEAD");
  const disk = readdirSync(join(root, "supabase/migrations"))
    .filter((file) => /^\d+_.*\.sql$/.test(file))
    .sort();
  if (
    JSON.stringify(disk) !== JSON.stringify(owned) ||
    disk.some(
      (file) => !lstatSync(join(root, "supabase/migrations", file)).isFile(),
    )
  )
    throw new Error(
      "Migration directory includes untracked, ignored or nonregular SQL.",
    );
  pendingBusinessMigrations(historical, [], manifest.observedLedger);
  const pending = pendingBusinessMigrations(
    historical,
    owned,
    JSON.parse(readFileSync(resolve(ledgerArg), "utf8")),
  );
  const out = mkdtempSync(join(tmpdir(), "mde-business-release-"));
  try {
    const dir = join(out, "supabase/migrations");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    for (const entry of manifest.history) {
      writeFileSync(
        join(dir, entry.file),
        git(legacy, [
          "show",
          `${manifest.legacyRevision}:supabase/migrations/${entry.file}`,
        ]),
        { mode: 0o600 },
      );
    }
    for (const file of owned) {
      writeFileSync(
        join(dir, file),
        git(root, ["show", `HEAD:supabase/migrations/${file}`]),
        { mode: 0o600 },
      );
    }
    writeFileSync(
      join(out, "supabase/config.toml"),
      'project_id = "mde-business-release"\n[db]\nmajor_version = 17\n[db.seed]\nenabled = false\n',
      { mode: 0o600 },
    );
    console.log(
      JSON.stringify(
        {
          stagingDirectory: out,
          historical: historical.length,
          pending,
          revision: git(root, ["rev-parse", "HEAD"]).trim(),
          databaseWrites: false,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    rmSync(out, { recursive: true, force: true });
    throw error;
  }
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Migration preparation failed.",
    );
    process.exitCode = 1;
  }
}
