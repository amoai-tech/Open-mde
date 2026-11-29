import { expect, test } from "bun:test";
import { pendingBusinessMigrations } from "../scripts/prepare-mde-business-migrations";
import manifest from "../supabase/legacy-history.json";

const history = ["20261122193000_previous.sql"];
const owned = ["20261129031604_new.sql"];
const ledger = [{ version: "20261122193000", name: "previous" }];
test("historical ledger matches pinned manifest; only transferred version is pending", () => {
  expect(manifest.history).toHaveLength(260);
  expect(
    pendingBusinessMigrations(
      manifest.history.map((x) => x.file),
      ["20261129031604_san1718_atomic_hybrid_projection.sql"],
      manifest.observedLedger,
    ),
  ).toEqual(["20261129031604_san1718_atomic_hybrid_projection.sql"]);
});
test("already recorded migration never becomes pending again", () => {
  expect(pendingBusinessMigrations(history, owned, ledger)).toEqual(owned);
  expect(
    pendingBusinessMigrations(history, owned, [
      ...ledger,
      { version: "20261129031604", name: "new" },
    ]),
  ).toEqual([]);
});
test("rejects missing history, unknown or renamed versions, duplicates and out-of-order history", () => {
  for (const invalid of [
    [],
    [{ version: "20261122193000", name: "wrong" }],
    [...ledger, { version: "20261129031605", name: "unknown" }],
    [...ledger, ...ledger],
    [{ version: "20261129031604", name: "new" }, ...ledger],
  ]) {
    expect(() => pendingBusinessMigrations(history, owned, invalid)).toThrow();
  }
  expect(() =>
    pendingBusinessMigrations(
      history,
      [...owned, "20261129031604_duplicate.sql"],
      ledger,
    ),
  ).toThrow();
  expect(() =>
    pendingBusinessMigrations(history, ["20261121000000_older.sql"], ledger),
  ).toThrow();
});
