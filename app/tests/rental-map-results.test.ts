import { expect, spyOn, test } from "bun:test";
import { rentalMapResults } from "../src/lib/mde/rental-map-results";

const row = (number: number, point: unknown) => {
  const id = `8f1a6f3e-0000-4000-8000-${String(number).padStart(12, "0")}`;
  return {
    listingId: id,
    ref: { provider: "mde", kind: "rental", recordId: id },
    title: "Furnished apartment",
    location: point,
    priceMonthly: 2400000,
    currency: "COP",
  };
};
const point = { latitude: 6.245, longitude: -75.59, accuracy: "unknown" };
const response = (...listings: ReturnType<typeof row>[]) => ({
  listings,
  returned: listings.length,
  truncated: false,
  mayHaveMore: false,
});

test("real rental wire shape maps exact IDs and source coordinates, not guessed precision", () => {
  const input = response(row(1, point), row(2, null));
  const page = rentalMapResults(JSON.stringify(JSON.stringify(input)));
  const results = page?.results;
  expect(page?.returned).toBe(2);
  expect(results).toHaveLength(2);
  expect(results?.[0].ref.recordId).toBe(input.listings[0].listingId);
  expect(results?.[0].location?.value).toEqual({
    lat: 6.245,
    lng: -75.59,
    precision: "unknown",
  });
  expect(results?.[0].price?.value?.currency).toBe("COP");
  expect(results?.[1].location).toBeUndefined();
});

test("invalid, partial and invented accuracy coordinates remain unmapped", () => {
  const results = rentalMapResults(
    response(
      row(1, { ...point, latitude: 91 }),
      row(2, { latitude: 6.2 }),
      row(3, { ...point, accuracy: "invented" }),
      row(4, { ...point, longitude: "−75.59" }),
    ),
  )?.results;
  expect(results).toHaveLength(4);
  expect(results?.every((result) => result.location === undefined)).toBe(true);
});

test("rejects duplicate or mismatched IDs, incomplete answers and non-search payloads", () => {
  expect(
    rentalMapResults(response(row(1, point), row(1, null))),
  ).toBeUndefined();
  const mismatch = row(1, point);
  mismatch.ref.recordId = row(2, point).listingId;
  expect(rentalMapResults(response(mismatch))).toBeUndefined();
  expect(
    rentalMapResults({ ...response(row(1, point)), returned: 2 }),
  ).toBeUndefined();
  expect(rentalMapResults("Refused.")).toBeUndefined();
  expect(rentalMapResults({ coordinates: [6.245, -75.59] })).toBeUndefined();
  expect(rentalMapResults(response())).toEqual({
    results: [],
    returned: 0,
    truncated: false,
    mayHaveMore: false,
  });
});

test("blank title, malformed rows and bad identities do not hide valid rentals", () => {
  const blank = { ...row(1, point), title: " \t " };
  const wrongProvider = row(2, point);
  wrongProvider.ref.provider = "google";
  const mismatch = row(3, point);
  mismatch.ref.recordId = row(4, point).listingId;
  const good = row(5, point);
  const input = response(
    blank,
    wrongProvider,
    mismatch,
    good,
    row(6, point),
    row(6, null),
  );
  const page = rentalMapResults({
    ...input,
    listings: [...input.listings, null],
    returned: input.returned + 1,
  });
  expect(page?.returned).toBe(7);
  const results = page?.results;
  expect(results?.map((item) => item.ref.recordId)).toEqual([
    blank.listingId,
    good.listingId,
  ]);
  expect(results?.[0].title).toBe("Untitled listing");
  expect(results?.[0].location?.value?.lat).toBe(6.245);
});

test("malformed duplicate identity excludes both copies, not the unrelated rental", () => {
  const duplicate = row(1, point);
  const good = row(2, point);
  const input = response(duplicate, good);
  const page = rentalMapResults({
    ...input,
    returned: 3,
    listings: [
      ...input.listings,
      { listingId: duplicate.listingId, title: null },
    ],
  });
  expect(page?.returned).toBe(3);
  expect(page?.results.map((item) => item.ref.recordId)).toEqual([
    good.listingId,
  ]);
});

test("case variants of the same rental UUID resolve to the canonical identity", () => {
  const listing = row(1, point);
  listing.ref.recordId = listing.listingId.toUpperCase();
  expect(rentalMapResults(response(listing))?.results[0]?.ref.recordId).toBe(
    listing.listingId,
  );
});

test("preserves the producer's partial-page flags separately from accepted rows", () => {
  const input = response(row(1, point));
  expect(
    rentalMapResults({ ...input, truncated: true, mayHaveMore: true }),
  ).toMatchObject({ returned: 1, truncated: true, mayHaveMore: true });
  expect(rentalMapResults({ ...input, mayHaveMore: true })).toMatchObject({
    returned: 1,
    truncated: false,
    mayHaveMore: true,
  });
});

test("invalid optional price fields retain the rental without a price", () => {
  const result = rentalMapResults(
    response({ ...row(1, point), priceMonthly: -1, currency: "invalid" }),
  );
  expect(result?.results[0]?.location?.value?.lat).toBe(6.245);
  expect(result?.results[0]?.price).toBeUndefined();
});

test("oversized encoded result emits a diagnostic without payload data", () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    expect(rentalMapResults("x".repeat(1_000_001))).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      "Rental map result exceeded the character limit",
    );
  } finally {
    warn.mockRestore();
  }
});

test.each(["exact", "street", "neighborhood", "unknown"] as const)(
  "preserves canonical source precision %s",
  (accuracy) => {
    const result = rentalMapResults(response(row(1, { ...point, accuracy })));
    expect(result?.results[0]?.location?.value).toEqual({
      lat: 6.245,
      lng: -75.59,
      precision: accuracy,
    });
  },
);
