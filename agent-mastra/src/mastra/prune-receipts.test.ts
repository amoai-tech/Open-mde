import { describe, expect, test } from "bun:test";
import {
  PRUNE_BATCH,
  pruneExpiredReceipts,
  startReceiptCleanup,
} from "./prune-receipts";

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

  test("cleanup passes never overlap and stop waits for the in-flight pass", async () => {
    let calls = 0;
    let active = 0;
    let mostActive = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pool = {
      query: async () => {
        calls += 1;
        active += 1;
        mostActive = Math.max(mostActive, active);
        await gate;
        active -= 1;
        return { rowCount: 0 };
      },
    };
    const stop = startReceiptCleanup(pool, 1);
    try {
      while (calls === 0) await Bun.sleep(1);
      // Many intervals fire while the first pass is still in flight.
      await Bun.sleep(10);
      expect(calls).toBe(1);
      expect(mostActive).toBe(1);
      let stopDone = false;
      const stopping = stop().then(() => {
        stopDone = true;
      });
      await Bun.sleep(10);
      // The in-flight pass still holds the gate, so stop has not finished.
      expect(stopDone).toBe(false);
      release();
      await stopping;
      expect(stopDone).toBe(true);
      expect(calls).toBe(1);
      // No new pass starts after stop, even if the interval would have fired.
      await Bun.sleep(10);
      expect(calls).toBe(1);
      expect(mostActive).toBe(1);
    } finally {
      release();
      await stop();
    }
  });
});
