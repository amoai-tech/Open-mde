import { expect, test } from "bun:test";
import mapping from "../docs/mde-open/data/san-1759/import_map.json";
import applied from "../docs/mde-open/data/san-1759/legacy_applied_versions.json";
import coverage from "../docs/mde-open/data/san-1759/legacy_coverage.json";
import counts from "../docs/mde-open/data/san-1759/source_counts.json";
import integrity from "../docs/mde-open/data/san-1759/source_integrity_counts.json";
import catalog from "../docs/mde-open/data/san-1759-rentals-catalog.json";

test("every applied migration has pinned source provenance; candidates never imply completion", () => {
  const versions = coverage.history.map((entry) => entry.version);
  expect(versions).toEqual(applied.versions);
  expect(new Set(versions).size).toBe(260);
  for (const entry of coverage.history) {
    expect(entry.file.startsWith(`${entry.version}_`)).toBe(true);
    expect(entry.blob).toMatch(/^[a-f0-9]{40}$/);
    expect(entry.review_state).toBe(
      entry.rental_table_mentions.length
        ? "candidate_only"
        : "unclassified_for_later_review",
    );
    expect(entry.candidate_packages).toEqual(
      [
        ...new Set(
          entry.rental_table_mentions.map(
            (name) => mapping.tables.find((row) => row.table === name)?.package,
          ),
        ),
      ].sort(),
    );
  }
});

test("all source tables and FK dispositions are covered in dependency order", () => {
  const names = mapping.tables.map((row) => row.table);
  expect(new Set(names).size).toBe(16);
  expect([...names].sort()).toEqual(
    [
      ...catalog.tables.map((row) => row.name),
      "rental_runtime_settings",
    ].sort(),
  );
  expect(
    mapping.tables.reduce((n, row) => n + row.foreign_keys.length, 0),
  ).toBe(26);
  for (const [i, row] of mapping.tables.entries()) {
    expect(row.whole_source_count).toBe(
      counts.tables.find((x) => x.table_name === row.table)?.source_count,
    );
    expect(row.authorized_selection).toBe("pending");
    expect(row.target_digest).toBe("pending");
    const source = catalog.tables.find((x) => x.name === row.table);
    expect(
      row.foreign_keys.map((fk) => [fk.constraint, fk.source_target]),
    ).toEqual((source?.foreign_keys ?? []).map((fk) => [fk.name, fk.target]));
    for (const fk of row.foreign_keys) {
      if (fk.source_target === "auth.users") {
        expect(fk.decision).toBe("map_canonical_profile");
        expect(names.indexOf("profiles")).toBeLessThan(i);
      } else if (
        ["trips", "sponsor.organizations"].includes(fk.source_target)
      ) {
        expect(fk.decision).toBe("defer_non_null_reference");
      } else {
        expect(fk.decision).toBe("preserve_or_map");
        expect(names.indexOf(fk.source_target)).toBeGreaterThanOrEqual(0);
        expect(names.indexOf(fk.source_target)).toBeLessThan(i);
      }
    }
  }
  expect(mapping.tables.find((x) => x.table === "profiles")?.decision).toBe(
    "identity_reconcile",
  );
  expect(
    mapping.tables.find((x) => x.table === "idempotency_keys")?.decision,
  ).toBe("archive");
  expect(
    mapping.tables.find((x) => x.table === "embedding_jobs")?.decision,
  ).toBe("regenerate");
  expect(
    integrity.checks.find((x) => x.check_name === "profiles_missing_auth_user")
      ?.affected,
  ).toBe(1385);
});
