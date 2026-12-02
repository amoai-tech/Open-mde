import { describe, expect, test } from "bun:test";
import {
  acceptPage,
  DiscoveryPageSchema,
  parseDiscoveryPage,
  SearchRentalRowSchema,
  searchRentalToResult,
} from "../src/lib/mde/discovery-contract";

const page = (overrides: Record<string, unknown> = {}) => ({
  requestSeq: 1,
  resultRevision: "rev-1",
  results: [],
  total: 0,
  appliedFilters: {},
  stale: false,
  asOf: "2026-12-02T18:00:00Z",
  ...overrides,
});

const result = (overrides: Record<string, unknown> = {}) => ({
  ref: {
    provider: "mde",
    kind: "rental",
    recordId: "8f1a6f3e-0000-4000-8000-000000000001",
    recordVersion: "2026-12-02T17:00:00Z",
  },
  title: "Furnished two-bedroom in Laureles",
  media: [],
  facts: {},
  actions: ["details", "save"],
  ...overrides,
});

describe("identity", () => {
  test("the provider is part of the record's identity", () => {
    const fromMde = result({ ref: { ...result().ref, provider: "mde" } });
    const fromExa = result({ ref: { ...result().ref, provider: "exa" } });
    expect(
      DiscoveryPageSchema.parse(page({ results: [fromMde, fromExa] })).results,
    ).toHaveLength(2);
  });

  test("a record without a version is rejected", () => {
    const broken = result();
    delete (broken.ref as Record<string, unknown>).recordVersion;
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });

  test("an unknown provider is rejected", () => {
    const broken = result({ ref: { ...result().ref, provider: "somewhere" } });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });
});

describe("unknown stays unknown", () => {
  test("a result with no price has no price, not zero", () => {
    const parsed = parseDiscoveryPage(page({ results: [result()] }));
    expect(parsed.results[0].price).toBeUndefined();
    expect(JSON.stringify(parsed.results[0])).not.toContain('"amount":0');
  });

  test("an explicit null fact value is preserved", () => {
    const parsed = parseDiscoveryPage(
      page({
        results: [
          result({ price: { value: null, asOf: "2026-12-02T18:00:00Z" } }),
        ],
      }),
    );
    expect(parsed.results[0].price?.value).toBeNull();
  });

  test("a negative amount is rejected", () => {
    const broken = result({
      price: { value: { amount: -1, currency: "COP", period: "month" } },
    });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });

  test("a currency must be three uppercase letters", () => {
    const broken = result({
      price: { value: { amount: 1, currency: "cop", period: "month" } },
    });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });
});

describe("coordinates", () => {
  test("an out-of-range latitude is rejected", () => {
    const broken = result({
      location: { value: { lat: 91, lng: -75, precision: "exact" } },
    });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });

  test("NaN is rejected", () => {
    const broken = result({
      location: { value: { lat: Number.NaN, lng: -75, precision: "exact" } },
    });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });
});

describe("media", () => {
  test("javascript: is not a media URL", () => {
    const broken = result({
      media: [{ url: "javascript:alert(1)", provenance: "none" }],
    });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });

  test("credentials in a URL are rejected", () => {
    const broken = result({
      media: [
        { url: "https://user:pass@example.com/a.jpg", provenance: "imported" },
      ],
    });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });

  test("plain https is accepted", () => {
    const ok = result({
      media: [{ url: "https://example.com/a.jpg", provenance: "owner" }],
    });
    expect(
      parseDiscoveryPage(page({ results: [ok] })).results[0].media,
    ).toHaveLength(1);
  });
});

describe("out-of-order replies", () => {
  test("an older request does not replace the accepted page", () => {
    const accepted = parseDiscoveryPage(
      page({ requestSeq: 2, resultRevision: "rev-2" }),
    );
    const late = parseDiscoveryPage(
      page({ requestSeq: 1, resultRevision: "rev-1" }),
    );
    expect(acceptPage(accepted, late).resultRevision).toBe("rev-2");
  });

  test("a newer request replaces it", () => {
    const accepted = parseDiscoveryPage(
      page({ requestSeq: 2, resultRevision: "rev-2" }),
    );
    const next = parseDiscoveryPage(
      page({ requestSeq: 3, resultRevision: "rev-3" }),
    );
    expect(acceptPage(accepted, next).resultRevision).toBe("rev-3");
  });

  test("a duplicate request number is treated as stale", () => {
    const accepted = parseDiscoveryPage(
      page({ requestSeq: 2, resultRevision: "rev-2" }),
    );
    const same = parseDiscoveryPage(
      page({ requestSeq: 2, resultRevision: "rev-2b" }),
    );
    expect(acceptPage(accepted, same).resultRevision).toBe("rev-2");
  });
});

/**
 * Rows shaped exactly like `mde_private.search_rentals(...)` returns them: numerics as strings,
 * `neighborhood`/`city` as text, `image_paths` as storage paths, and no `updated_at`.
 */
const row = {
  id: "8f1a6f3e-0000-4000-8000-000000000001",
  title: "Furnished two-bedroom in Laureles",
  description: "Tercer piso, ascensor.",
  neighborhood: "Laureles",
  city: "Medellín",
  bedrooms: 2,
  bathrooms: "1.5",
  size_sqm: "78.00",
  furnished: true,
  price_monthly: "3000000.00",
  currency: "COP",
  amenities: ["balcony", "gym"],
  pet_friendly: true,
  latitude: "6.2442000",
  longitude: "-75.5911000",
  source_url: "https://example.com/listing/abc-123",
  image_paths: ["source-review/fincaraiz/8f1a6f3e/1-abc.webp"],
};

describe("search_rentals row mapping", () => {
  test("numeric strings from Postgres become numbers", () => {
    const mapped = searchRentalToResult(SearchRentalRowSchema.parse(row), {
      recordVersion: "2026-12-02T17:00:00Z",
    });
    expect(mapped.price?.value).toEqual({
      amount: 3_000_000,
      currency: "COP",
      period: "month",
    });
    expect(mapped.facts.bedrooms?.value).toBe(2);
    expect(mapped.facts.bathrooms?.value).toBe(1.5);
    expect(mapped.facts.petFriendly?.value).toBe(true);
    expect(mapped.location?.value).toEqual({
      lat: 6.2442,
      lng: -75.5911,
      precision: "exact",
    });
    expect(mapped.ref.provider).toBe("mde");
    expect(mapped.ref.recordVersion).toBe("2026-12-02T17:00:00Z");
  });

  test("a row without a price has no price", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({
        ...row,
        price_monthly: null,
        currency: "COP",
      }),
      { recordVersion: "v1" },
    );
    expect(mapped.price).toBeUndefined();
  });

  test("a single coordinate is absent, not (0,0)", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, longitude: null }),
      { recordVersion: "v1" },
    );
    expect(mapped.location).toBeUndefined();
  });

  test("storage paths are paths, never media URLs", () => {
    const mapped = searchRentalToResult(SearchRentalRowSchema.parse(row), {
      recordVersion: "v1",
    });
    expect(mapped.media).toEqual([]);
    expect(mapped.imagePaths).toEqual([
      "source-review/fincaraiz/8f1a6f3e/1-abc.webp",
    ]);
  });

  test("an unknown-neighborhood placeholder is not a neighborhood", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({
        ...row,
        neighborhood: "Location pending verification",
      }),
      { recordVersion: "v1" },
    );
    expect(mapped.facts.neighborhood).toBeUndefined();
    expect(mapped.facts.city?.value).toBe("Medellín");
  });

  test("a non-numeric price string is unknown, not NaN", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, price_monthly: "not-a-number" }),
      { recordVersion: "v1" },
    );
    expect(mapped.price).toBeUndefined();
  });

  test("two rows with the same title stay distinct records", () => {
    const first = searchRentalToResult(SearchRentalRowSchema.parse(row), {
      recordVersion: "v1",
    });
    const second = searchRentalToResult(
      SearchRentalRowSchema.parse({
        ...row,
        id: "9a2b7f4e-0000-4000-8000-000000000002",
      }),
      { recordVersion: "v1" },
    );
    expect(first.ref.recordId).not.toBe(second.ref.recordId);
    expect(
      parseDiscoveryPage(page({ results: [first, second] })).results,
    ).toHaveLength(2);
  });
});
