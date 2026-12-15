import { expect, test } from "bun:test";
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
  const results = rentalMapResults(JSON.stringify(JSON.stringify(input)));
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
      row(3, { ...point, accuracy: "exact" }),
      row(4, { ...point, longitude: "−75.59" }),
    ),
  );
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
  expect(rentalMapResults(response())).toEqual([]);
});
