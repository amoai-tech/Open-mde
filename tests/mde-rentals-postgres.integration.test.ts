import { expect, test } from "bun:test";
import { SQL } from "bun";
import {
  createRentalTools,
  type RentalTools,
} from "../agent-mastra/src/mastra/rental-contract";
import { createRentalDatabase } from "../examples/mde/rentals/db";
import { disposableRentalTarget } from "./fixtures/mde-rental-read-target";

const url = process.env.MDE_RENTALS_READ_QA_URL;
const listingId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const legacyId = "01234567-89ab-cdef-0123-456789abcdef";

async function verifyRead(service: RentalTools) {
  const result = await service.searchRentals({
    neighborhoodSlug: "qa-laureles",
    maxMonthly: 3000000,
    currency: "COP",
    minBedrooms: 2,
    furnished: true,
  });
  expect(result.listings.map((x) => x.listingId)).toEqual([listingId]);
  expect(result.listings[0]?.priceMonthly).toBe(2400000);
  expect(
    (await service.getRentalDetails({ listingId })).listing?.listingId,
  ).toBe(listingId);
  expect(
    (
      await service.searchRentals({
        neighborhoodSlug: "qa-laureles",
        maxMonthly: 1,
        currency: "COP",
      })
    ).returned,
  ).toBe(0);
  expect(
    (
      await service.searchRentals({
        neighborhoodSlug: "qa-laureles",
        maxMonthly: 3000000,
        currency: "USD",
      })
    ).returned,
  ).toBe(0);
  expect(
    await service.getRentalDetails({
      listingId: "99999999-9999-4999-8999-999999999999",
    }),
  ).toEqual({ found: false, listing: null });
}

test.skipIf(!url)(
  "disposable restricted login reads real rows and rejects grant drift",
  async () => {
    const sql = new SQL({
      url: disposableRentalTarget(url).toString(),
      database: "mde_rental_read_qa",
      max: 2,
      connectionTimeout: 5,
    });
    const db = createRentalDatabase(sql);
    try {
      const service = createRentalTools({ database: db });
      if (process.env.MDE_RENTALS_READ_QA_DRIFT === "1") {
        await expect(service.searchRentals({})).rejects.toMatchObject({
          code: "CONFIGURATION",
        });
      } else if (process.env.MDE_RENTALS_READ_QA_LEGACY === "1") {
        const result = await service.searchRentals({
          neighborhoodSlug: "qa-laureles",
          maxMonthly: 2000000,
          currency: "COP",
        });
        expect(result.listings.map((x) => x.ref.recordId)).toEqual([legacyId]);
        expect(
          (await service.getRentalDetails({ listingId: legacyId })).listing
            ?.listingId,
        ).toBe(legacyId);
      } else {
        await verifyRead(service);
      }
    } finally {
      await db.close();
    }
  },
  15000,
);
