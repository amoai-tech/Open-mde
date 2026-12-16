import { describe, expect, test } from "bun:test";
import { PRUNE_BATCH, pruneExpiredReceipts } from "./prune-receipts";

describe("receipt cleanup", () => {
  test("repeats while batches are full, stops on a short one, only for receipt workflows", async () => {
    const counts = [PRUNE_BATCH, PRUNE_BATCH, 7];
    const calls: unknown[][] = [];
    const pool = {
      query: async (_text: string, values: unknown[]) => {
        calls.push(values);
        return { rowCount: counts.shift() ?? 0 };
      },
    };
    expect(await pruneExpiredReceipts(pool)).toBe(2 * PRUNE_BATCH + 7);
    expect(calls).toHaveLength(3);
    expect(calls[0]?.[0]).toEqual([
      "mde-native-private-run-v1",
      "mde-native-private-refusal-v1",
    ]);
  });

  test("a failing store logs one fixed line and never throws", async () => {
    const pool = {
      query: async () => {
        throw new Error("sensitive-fixture-detail");
      },
    };
    const warnings: unknown[][] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };
    try {
      expect(await pruneExpiredReceipts(pool)).toBe(0);
    } finally {
      console.warn = originalWarn;
    }
    expect(warnings).toEqual([["Private run receipt cleanup unavailable"]]);
  });
});
