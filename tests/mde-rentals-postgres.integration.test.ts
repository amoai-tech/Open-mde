import { expect, test } from "bun:test";
import { SQL } from "bun";
import { createRentalDatabase } from "../examples/mde/rentals/db";
import { createRentalTools } from "../examples/mde/rentals/tools";

const url = process.env.MDE_RENTALS_READ_QA_URL;
const listingId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
test.skipIf(!url)(
  "disposable restricted login reads real rows and rejects grant drift",
  async () => {
    let parsed: URL;
    try {
      parsed = new URL(url!);
      if (
        parsed.protocol !== "postgresql:" ||
        parsed.hostname !== "127.0.0.1" ||
        !parsed.port ||
        parsed.pathname !== "/mde_rental_read_qa" ||
        decodeURIComponent(parsed.username) !== "mde_business_login" ||
        parsed.search ||
        parsed.hash
      )
        throw new Error();
    } catch {
      throw new Error("Only the disposable rental read fixture is allowed");
    }
    const sql = new SQL({
      url: parsed.toString(),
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
        return;
      }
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
    } finally {
      await db.close();
    }
  },
  15000,
);
