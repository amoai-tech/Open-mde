import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type {
  ToolExecuteCallContext,
  ToolExecutionContext,
} from "@mastra/core/tools";
import {
  type RentalDatabase,
  RentalError,
} from "../../../examples/mde/rentals/db";
import {
  createRentalDatabaseAccess,
  getRentalDetailsTool,
  listMyViewingsTool,
  requestViewingTool,
  searchRentalsTool,
} from "./mde-tools";

/**
 * The tools are registered by a module-level service. Without a business database configuration
 * every query path must still produce the fixed rental envelope, never a driver message.
 */
const saved = {
  url: process.env.MDE_BUSINESS_DATABASE_URL,
  ca: process.env.MDE_BUSINESS_CA_PEM,
};

beforeEach(() => {
  delete process.env.MDE_BUSINESS_DATABASE_URL;
  delete process.env.MDE_BUSINESS_CA_PEM;
});

afterEach(() => {
  if (saved.url === undefined) delete process.env.MDE_BUSINESS_DATABASE_URL;
  else process.env.MDE_BUSINESS_DATABASE_URL = saved.url;
  if (saved.ca === undefined) delete process.env.MDE_BUSINESS_CA_PEM;
  else process.env.MDE_BUSINESS_CA_PEM = saved.ca;
});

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

  test("the identity tools fail closed without a trusted actor", async () => {
    expect(
      await rentalCode(() =>
        requestViewingTool.execute!(
          {
            listingId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
            requestKey: "rv:test",
          },
          context,
        ),
      ),
    ).toBe("UNAUTHENTICATED");
    expect(
      await rentalCode(() =>
        listMyViewingsTool.execute!({ limit: 20 }, context),
      ),
    ).toBe("UNAUTHENTICATED");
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
    expect(
      await rentalCode(() =>
        requestViewingTool.execute!(
          {
            listingId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
            requestKey: "rv:test",
          },
          context,
        ),
      ),
    ).toBe("UNAUTHENTICATED");
    expect(
      await rentalCode(() =>
        listMyViewingsTool.execute!({ limit: 20 }, context),
      ),
    ).toBe("UNAUTHENTICATED");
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
      requestViewing: async () => {
        throw new Error("unexpected write");
      },
      listMyViewings: async () => [],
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
