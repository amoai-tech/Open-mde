import { describe, expect, test } from "bun:test";
import type {
  ToolExecuteCallContext,
  ToolExecutionContext,
} from "@mastra/core/tools";
import { z } from "zod";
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
import { SearchRentalsInputSchema } from "./rental-contract";

// Explicit empty fixture environment: do not delete or restore process-wide settings.
// Exercise the same configured connection constructor and Mastra tool definitions.
const database = createRentalDatabaseAccess(() =>
  createRentalDatabase(connectBusinessDatabase(businessDatabaseConfig({}))),
);
const { searchRentalsTool, getRentalDetailsTool } =
  createMdeRentalToolDefinitions(database);

const context: ToolExecuteCallContext<ToolExecutionContext> = {};
function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Missing tool execution");
  return value;
}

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
    let opens = 0;
    const invalidDatabase = createRentalDatabaseAccess(() => {
      opens++;
      throw new Error("invalid input must not open the database");
    });
    const { searchRentalsTool, getRentalDetailsTool } =
      createMdeRentalToolDefinitions(invalidDatabase);
    for (const result of [
      await required(searchRentalsTool.execute?.bind(searchRentalsTool))(
        { currency: "COP", limit: 0 },
        context,
      ),
      await required(searchRentalsTool.execute?.bind(searchRentalsTool))(
        { maxMonthly: 500, limit: 20 },
        context,
      ),
      await required(getRentalDetailsTool.execute?.bind(getRentalDetailsTool))(
        { listingId: "not-a-uuid" },
        context,
      ),
    ]) {
      expect(result).toMatchObject({ error: true });
      expect(
        (result as { validationErrors?: unknown }).validationErrors,
      ).toBeDefined();
    }
    expect(opens).toBe(0);
  });

  test("missing configuration answers CONFIGURATION, not a driver error", async () => {
    expect(
      await rentalCode(() =>
        required(searchRentalsTool.execute?.bind(searchRentalsTool))(
          { neighborhoodSlug: "laureles", currency: "COP", limit: 10 },
          context,
        ),
      ),
    ).toBe("CONFIGURATION");
    expect(
      await rentalCode(() =>
        required(getRentalDetailsTool.execute?.bind(getRentalDetailsTool))(
          { listingId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" },
          context,
        ),
      ),
    ).toBe("CONFIGURATION");
  });
});

test("connection-loss recovery closes the old pool before opening one replacement", async () => {
  const events: string[] = [];
  const closeGate = Promise.withResolvers<number>();
  const closeStarted = Promise.withResolvers<number>();
  let openings = 0;
  function pool(first: boolean): RentalDatabase {
    return {
      searchRentals: () => {
        if (first) return Promise.reject(new RentalError("UNAVAILABLE", true));
        events.push("search");
        return Promise.resolve([]);
      },
      getRentalDetails: () => Promise.resolve(null),
      close: async () => {
        events.push(first ? "close-start" : "close-new");
        if (first) {
          closeStarted.resolve(0);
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
  closeGate.resolve(0);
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
  const firstCloseStarted = Promise.withResolvers<number>();
  const firstCloseGate = Promise.withResolvers<number>();
  const retryCloseStarted = Promise.withResolvers<number>();
  const retryCloseGate = Promise.withResolvers<number>();
  const access = createRentalDatabaseAccess(() => {
    expect(activeCloses).toBe(0);
    const first = ++opens === 1;
    return {
      searchRentals: () =>
        first
          ? Promise.reject(new RentalError("UNAVAILABLE", true))
          : Promise.resolve([]),
      getRentalDetails: () => Promise.resolve(null),
      close: async () => {
        if (!first) return;
        const attempt = ++closes;
        activeCloses++;
        try {
          if (attempt === 1) {
            firstCloseStarted.resolve(0);
            await firstCloseGate.promise;
            throw new Error("fixture close failure");
          }
          retryCloseStarted.resolve(0);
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
  firstCloseGate.resolve(0);
  expect(await failed).toBe("UNAVAILABLE");
  await retryCloseStarted.promise;
  expect(opens).toBe(1);
  expect(activeCloses).toBe(1);
  retryCloseGate.resolve(0);
  expect(await Promise.all(retries)).toEqual([[], []]);
  expect(activeCloses).toBe(0);
  expect(closes).toBe(2);
  expect(opens).toBe(2);
  await access.close();
});

test("explicit shutdown does not reopen a retiring pool", async () => {
  const gate = Promise.withResolvers<number>();
  const started = Promise.withResolvers<number>();
  let opens = 0;
  const access = createRentalDatabaseAccess(() => {
    opens++;
    return {
      searchRentals: () => Promise.resolve([]),
      getRentalDetails: () => Promise.resolve(null),
      close: async () => {
        started.resolve(0);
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
  gate.resolve(0);
  await closing;
  expect(await next).toBe("UNAVAILABLE");
  expect(opens).toBe(1);
});

test("a hung close times out without abandoning an uncertain pool", async () => {
  const gate = Promise.withResolvers<number>();
  let opens = 0;
  const access = createRentalDatabaseAccess(() => {
    opens++;
    return {
      searchRentals: () => Promise.reject(new RentalError("UNAVAILABLE", true)),
      getRentalDetails: () => Promise.resolve(null),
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
    gate.resolve(0);
    await access.close();
  }
});

test("closing one access owner leaves an independent owner usable", async () => {
  const make = () =>
    createRentalDatabaseAccess(() => ({
      searchRentals: () => Promise.resolve([]),
      getRentalDetails: () => Promise.resolve(null),
      close: () => Promise.resolve(),
    }));
  const first = make();
  const second = make();
  const id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  try {
    expect(await first.getRentalDetails(id)).toBeNull();
    expect(await second.getRentalDetails(id)).toBeNull();
    await first.close();
    expect(await rentalCode(() => first.getRentalDetails(id))).toBe(
      "UNAVAILABLE",
    );
    expect(await second.getRentalDetails(id)).toBeNull();
  } finally {
    await first.close();
    await second.close();
  }
});
test("the provider-facing slug schema retains a bounded character pattern", () => {
  const schema = z.toJSONSchema(SearchRentalsInputSchema);
  expect(schema.properties?.neighborhoodSlug).toMatchObject({
    pattern: "^[a-z0-9-]+$",
    maxLength: 200,
  });
});

test("raw driver failures retire only on confirmed loss, never on admission failures", async () => {
  const id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  let opens = 0;
  let closes = 0;
  let nextError: Error | undefined;
  const access = createRentalDatabaseAccess(() => {
    opens++;
    return {
      searchRentals: () => Promise.resolve([]),
      getRentalDetails: () =>
        nextError ? Promise.reject(nextError) : Promise.resolve(null),
      close: () => {
        closes++;
        return Promise.resolve();
      },
    };
  });
  try {
    expect(await access.getRentalDetails(id)).toBeNull();
    for (const code of ["53300", "08004", "57P03", "42601"]) {
      nextError = Object.assign(new Error("fixture"), { code });
      expect(await rentalCode(() => access.getRentalDetails(id))).toBe(
        "UNAVAILABLE",
      );
      expect(opens).toBe(1);
      expect(closes).toBe(0);
    }
    nextError = Object.assign(new Error("fixture"), { code: "57P02" });
    expect(await rentalCode(() => access.getRentalDetails(id))).toBe(
      "UNAVAILABLE",
    );
    expect(opens).toBe(1);
    expect(closes).toBe(1);
    nextError = undefined;
    expect(await access.getRentalDetails(id)).toBeNull();
    expect(opens).toBe(2);
  } finally {
    await access.close();
  }
});
