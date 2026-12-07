import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { RentalError } from "../../../examples/mde/rentals/db";
import {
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

const context = {} as never;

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
      await searchRentalsTool.execute({ limit: 0 }, context),
      await getRentalDetailsTool.execute({ listingId: "not-a-uuid" }, context),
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
        requestViewingTool.execute(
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
      await rentalCode(() => listMyViewingsTool.execute({}, context)),
    ).toBe("UNAUTHENTICATED");
  });

  test("missing configuration answers CONFIGURATION, not a driver error", async () => {
    expect(
      await rentalCode(() =>
        searchRentalsTool.execute({ neighborhoodSlug: "laureles" }, context),
      ),
    ).toBe("CONFIGURATION");
    expect(
      await rentalCode(() =>
        getRentalDetailsTool.execute(
          { listingId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" },
          context,
        ),
      ),
    ).toBe("CONFIGURATION");
    expect(
      await rentalCode(() =>
        requestViewingTool.execute(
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
      await rentalCode(() => listMyViewingsTool.execute({}, context)),
    ).toBe("UNAUTHENTICATED");
  });
});
