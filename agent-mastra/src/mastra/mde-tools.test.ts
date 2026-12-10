import { describe, expect, test } from "bun:test";
import type {
  ToolExecuteCallContext,
  ToolExecutionContext,
} from "@mastra/core/tools";
import {
  businessDatabaseConfig,
  connectBusinessDatabase,
  createRentalDatabase,
  type RentalDatabase,
  RentalError,
} from "../../../examples/mde/rentals/db";
import {
  createMdeRentalToolDefinitions,
  createRentalDatabaseAccess,
} from "./mde-tools";

// Explicit empty fixture environment: do not delete or restore process-wide settings.
// Exercise the same configured connection constructor and Mastra tool definitions.
const database = createRentalDatabaseAccess(() =>
  createRentalDatabase(connectBusinessDatabase(businessDatabaseConfig({}))),
);
const { searchRentalsTool, getRentalDetailsTool } =
  createMdeRentalToolDefinitions(database);

const context: ToolExecuteCallContext<ToolExecutionContext> = {};

async function rentalCode(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof RentalError) return error.code;
    throw error;
  }
  throw new Error("expected the tool to reject");
}

describe("MDE rental tools", () => {
  test("invalid input is refused by the tool schema before any database call", async () => {
    for (const result of [
      await searchRentalsTool.execute!({ currency: "COP", limit: 0 }, context),
      await getRentalDetailsTool.execute!({ listingId: "not-a-uuid" }, context),
    ]) {
      expect(result).toMatchObject({ error: true });
      expect(
        (result as { validationErrors?: unknown }).validationErrors,
      ).toBeDefined();
    }
  });

  test("missing configuration answers CONFIGURATION, not a driver error", async () => {
    expect(
      await rentalCode(() =>
        searchRentalsTool.execute!(
          { neighborhoodSlug: "laureles", currency: "COP", limit: 10 },
          context,
        ),
      ),
    ).toBe("CONFIGURATION");
    expect(
      await rentalCode(() =>
        getRentalDetailsTool.execute!(
          { listingId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" },
          context,
        ),
      ),
    ).toBe("CONFIGURATION");
  });
});

test("connection-loss recovery closes the old pool before opening one replacement", async () => {
  const events: string[] = [];
  const closeGate = Promise.withResolvers<void>();
  const closeStarted = Promise.withResolvers<void>();
  let openings = 0;
  function pool(first: boolean): RentalDatabase {
    return {
      searchRentals: async () => {
        if (first) throw new RentalError("UNAVAILABLE", true);
        events.push("search");
        return [];
      },
      getRentalDetails: async () => null,
      close: async () => {
        events.push(first ? "close-start" : "close-new");
        if (first) {
          closeStarted.resolve();
          await closeGate.promise;
          events.push("close-end");
        }
      },
    };
  }
  const access = createRentalDatabaseAccess(() => {
    openings++;
    events.push("open");
    return pool(openings === 1);
  });
  const first = access.getRentalDetails("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
  await first;
  const query = {
    neighborhoodSlug: null,
    maxMonthly: null,
    currency: "COP",
    minBedrooms: null,
    furnished: null,
    limit: 10,
  };
  const failed = rentalCode(() => access.searchRentals(query));
  await closeStarted.promise;
  const retries = [access.searchRentals(query), access.searchRentals(query)];
  expect(openings).toBe(1);
  closeGate.resolve();
  expect(await failed).toBe("UNAVAILABLE");
  expect(await Promise.all(retries)).toEqual([[], []]);
  expect(openings).toBe(2);
  expect(events).toEqual([
    "open",
    "close-start",
    "close-end",
    "open",
    "search",
    "search",
  ]);
  await access.close();
});

test("a failed pool close can recover without opening overlapping pools", async () => {
  let opens = 0;
  let closes = 0;
  let activeCloses = 0;
  const firstCloseStarted = Promise.withResolvers<void>();
  const firstCloseGate = Promise.withResolvers<void>();
  const retryCloseStarted = Promise.withResolvers<void>();
  const retryCloseGate = Promise.withResolvers<void>();
  const access = createRentalDatabaseAccess(() => {
    expect(activeCloses).toBe(0);
    const first = ++opens === 1;
    return {
      searchRentals: async () => {
        if (first) throw new RentalError("UNAVAILABLE", true);
        return [];
      },
      getRentalDetails: async () => null,
      close: async () => {
        if (!first) return;
        const attempt = ++closes;
        activeCloses++;
        try {
          if (attempt === 1) {
            firstCloseStarted.resolve();
            await firstCloseGate.promise;
            throw new Error("fixture close failure");
          }
          retryCloseStarted.resolve();
          await retryCloseGate.promise;
        } finally {
          activeCloses--;
        }
      },
    };
  });
  const query = {
    neighborhoodSlug: null,
    maxMonthly: null,
    currency: "COP",
    minBedrooms: null,
    furnished: null,
    limit: 10,
  };
  const failed = rentalCode(() => access.searchRentals(query));
  await firstCloseStarted.promise;
  const retries = [access.searchRentals(query), access.searchRentals(query)];
  expect(opens).toBe(1);
  expect(activeCloses).toBe(1);
  firstCloseGate.resolve();
  expect(await failed).toBe("UNAVAILABLE");
  await retryCloseStarted.promise;
  expect(opens).toBe(1);
  expect(activeCloses).toBe(1);
  retryCloseGate.resolve();
  expect(await Promise.all(retries)).toEqual([[], []]);
  expect(activeCloses).toBe(0);
  expect(closes).toBe(2);
  expect(opens).toBe(2);
  await access.close();
});

test("explicit shutdown does not reopen a retiring pool", async () => {
  const gate = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  let opens = 0;
  const access = createRentalDatabaseAccess(() => {
    opens++;
    return {
      searchRentals: async () => [],
      getRentalDetails: async () => null,
      close: async () => {
        started.resolve();
        await gate.promise;
      },
    };
  });
  await access.getRentalDetails("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
  const closing = access.close();
  await started.promise;
  const next = rentalCode(() =>
    access.getRentalDetails("dddddddd-dddd-4ddd-8ddd-dddddddddddd"),
  );
  gate.resolve();
  await closing;
  expect(await next).toBe("UNAVAILABLE");
  expect(opens).toBe(1);
});

test("a hung close times out without abandoning an uncertain pool", async () => {
  const gate = Promise.withResolvers<void>();
  let opens = 0;
  const access = createRentalDatabaseAccess(() => {
    opens++;
    return {
      searchRentals: async () => {
        throw new RentalError("UNAVAILABLE", true);
      },
      getRentalDetails: async () => null,
      close: async () => {
        await gate.promise;
      },
    };
  }, 20);
  const query = {
    neighborhoodSlug: null,
    maxMonthly: null,
    currency: "COP",
    minBedrooms: null,
    furnished: null,
    limit: 10,
  };
  try {
    expect(await rentalCode(() => access.searchRentals(query))).toBe(
      "UNAVAILABLE",
    );
    expect(
      await rentalCode(() =>
        access.getRentalDetails("dddddddd-dddd-4ddd-8ddd-dddddddddddd"),
      ),
    ).toBe("UNAVAILABLE");
    expect(opens).toBe(1);
  } finally {
    gate.resolve();
    await access.close();
  }
});
