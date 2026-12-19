import { describe, expect, test } from "bun:test";
import {
  acceptPage,
  DiscoveryPageSchema,
  deduplicateDiscoveryResults,
  parseDiscoveryPage,
  rentalSearchResults,
  SearchRentalRowSchema,
  searchRentalToResult,
} from "../src/lib/mde/discovery-contract";
import {
  formatSelected,
  parseSelected,
  sameRecord,
} from "../src/lib/mde/discovery-domains";
import {
  RENTAL_RPC_ROW,
  RENTAL_TOOL_SEARCH_OUTPUT,
} from "./fixtures/mde-rental-rpc";

const page = (overrides: Record<string, unknown> = {}) => {
  const merged: Record<string, unknown> = {
    searchGeneration: 0,
    requestSeq: 1,
    resultRevision: "rev-1",
    results: [],
    appliedFilters: {},
    stale: false,
    asOf: "2026-12-02T18:00:00Z",
    ...overrides,
  };
  // `total` defaults to the page it carries; the contract rejects a smaller total.
  if (overrides.total === undefined) {
    merged.total = (merged.results as unknown[]).length;
  }
  return merged;
};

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
    const parsed = DiscoveryPageSchema.parse(
      page({ results: [fromMde, fromExa] }),
    ).results;
    expect(parsed.map((item) => item.ref.provider)).toEqual(["mde", "exa"]);
  });

  test("a record without a version is accepted, and says so", () => {
    // Absence is the honest state when the source cannot version a record; inventing one is worse.
    const bare = result();
    delete (bare.ref as Record<string, unknown>).recordVersion;
    const parsed = parseDiscoveryPage(page({ results: [bare] }));
    expect(parsed.results[0].ref.recordVersion).toBeUndefined();
  });

  test("a Date and an offset timestamp normalize to one version", () => {
    const asDate = result({
      ref: {
        ...result().ref,
        recordVersion: new Date("2026-12-02T17:00:00Z"),
      },
    });
    const asOffset = result({
      ref: {
        ...result().ref,
        recordVersion: "2026-12-02T12:00:00-05:00",
      },
    });
    const a = parseDiscoveryPage(page({ results: [asDate] })).results[0].ref;
    const b = parseDiscoveryPage(page({ results: [asOffset] })).results[0].ref;
    expect(a.recordVersion).toBe("2026-12-02T17:00:00Z");
    expect(a.recordVersion).toBe(b.recordVersion);
  });

  test("an opaque token is kept verbatim", () => {
    const tagged = result({
      ref: { ...result().ref, recordVersion: "etag-abc" },
    });
    expect(
      parseDiscoveryPage(page({ results: [tagged] })).results[0].ref
        .recordVersion,
    ).toBe("etag-abc");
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
        {
          url: "https://user:pass@example.com/a.jpg",
          provenance: "imported",
          provider: "exa",
        },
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

const pageWith = (seq: number, revision: string, title: string) =>
  parseDiscoveryPage(
    page({
      requestSeq: seq,
      resultRevision: revision,
      results: [result({ title })],
      total: 1,
    }),
  );

describe("out-of-order replies", () => {
  test("an older request does not replace the accepted page", () => {
    const accepted = pageWith(2, "rev-2", "accepted");
    const late = pageWith(1, "rev-1", "late");
    expect(acceptPage(accepted, late)).toEqual(accepted);
    expect(acceptPage(accepted, late).results[0].title).toBe("accepted");
  });

  test("a newer request replaces it", () => {
    const accepted = pageWith(2, "rev-2", "accepted");
    const next = pageWith(3, "rev-3", "next");
    expect(acceptPage(accepted, next)).toEqual(next);
    expect(acceptPage(accepted, next).results[0].title).toBe("next");
  });

  test("a new search wins even though its sequence restarts", () => {
    const previous = pageWith(9, "rev-9", "previous search");
    const nextSearch = parseDiscoveryPage(
      page({
        searchGeneration: 1,
        requestSeq: 1,
        resultRevision: "rev-new",
        results: [result({ title: "new search" })],
      }),
    );
    expect(acceptPage(previous, nextSearch).results[0].title).toBe(
      "new search",
    );
  });

  test("a duplicate request number is treated as stale", () => {
    const accepted = pageWith(2, "rev-2", "accepted");
    const same = pageWith(2, "rev-2b", "same");
    expect(acceptPage(accepted, same)).toEqual(accepted);
    expect(acceptPage(accepted, same).results[0].title).toBe("accepted");
  });
});

/**
 * Rows shaped exactly like `mde_private.search_rentals(...)` returns them: numerics as strings,
 * `neighborhood`/`city` as text, `image_paths` as storage paths, and optional `updated_at` during rollout.
 */
const row = Object.freeze({
  ...RENTAL_RPC_ROW,
  amenities: [...RENTAL_RPC_ROW.amenities],
  image_paths: [...RENTAL_RPC_ROW.image_paths],
});
Object.freeze(row.amenities);
Object.freeze(row.image_paths);

describe("search_rentals row mapping", () => {
  test("a row mapped without an override carries its own updated_at", () => {
    const mapped = searchRentalToResult(SearchRentalRowSchema.parse(row), {});
    expect(mapped.ref.recordVersion).toBe("2026-12-02T17:00:00Z");
    expect(mapped.ref.recordId).toBe(row.id);
  });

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
      precision: "unknown",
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

  test("a null neighbourhood produces no neighbourhood fact", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, neighborhood: null }),
      { recordVersion: "v1" },
    );
    expect(mapped.facts.neighborhood).toBeUndefined();
    expect(mapped.facts.city?.value).toBe("Medellín");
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

describe("review corrections", () => {
  test("a blank numeric string is unknown, not zero", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, price_monthly: "   " }),
      { recordVersion: "v1" },
    );
    expect(mapped.price).toBeUndefined();
  });

  test("coordinates without accuracy metadata are not labelled exact", () => {
    const mapped = searchRentalToResult(SearchRentalRowSchema.parse(row), {
      recordVersion: "v1",
    });
    expect(mapped.location?.value?.precision).toBe("unknown");
  });

  test("the source action exists only when there is a destination", () => {
    const withUrl = searchRentalToResult(SearchRentalRowSchema.parse(row), {
      recordVersion: "v1",
    });
    expect(withUrl.sourceUrl).toBe("https://example.com/listing/abc-123");
    expect(withUrl.actions).toContain("source");

    const withoutUrl = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, source_url: null }),
      { recordVersion: "v1" },
    );
    expect(withoutUrl.actions).not.toContain("source");
  });

  test("a non-https source URL is accepted as data and dropped as a link", () => {
    expect(() =>
      SearchRentalRowSchema.parse({
        ...row,
        source_url: "http://example.com/x",
      }),
    ).not.toThrow();
  });

  test("amenities stay a list", () => {
    const mapped = searchRentalToResult(SearchRentalRowSchema.parse(row), {
      recordVersion: "v1",
    });
    expect(mapped.amenities).toEqual(["balcony", "gym"]);
  });

  test("an empty amenities list is omitted, not blank", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, amenities: [] }),
      { recordVersion: "v1" },
    );
    expect(mapped.amenities).toBeUndefined();
    expect(mapped.facts.amenities).toBeUndefined();
  });

  test("imported media must name its provider", () => {
    const broken = result({
      media: [{ url: "https://example.com/a.jpg", provenance: "imported" }],
    });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();

    const ok = result({
      media: [
        {
          url: "https://example.com/a.jpg",
          provenance: "imported",
          provider: "exa",
        },
      ],
    });
    expect(parseDiscoveryPage(page({ results: [ok] }))).toBeTruthy();
  });

  test("an infinite fact is rejected", () => {
    const broken = result({
      facts: { rating: { value: Number.POSITIVE_INFINITY } },
    });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });

  test("a total smaller than the page is rejected", () => {
    const bad = page({ requestSeq: 1, results: [result()], total: 0 });
    expect(() => parseDiscoveryPage(bad)).toThrow();
  });

  test("an oversized page is rejected before parsing", () => {
    const huge = page({
      requestSeq: 1,
      appliedFilters: { blob: "x".repeat(1_100_000) },
    });
    expect(() => parseDiscoveryPage(huge)).toThrow(/too large/);
  });
});

describe("deployment and data tolerance", () => {
  test("a row from the previous function, without updated_at, still maps", () => {
    const legacy = { ...row };
    delete (legacy as Record<string, unknown>).updated_at;
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse(legacy),
      {},
    );
    expect(mapped.ref.recordVersion).toBeUndefined();
    expect(mapped.ref.recordId).toBe(row.id);
  });

  test("microseconds survive version normalization", () => {
    const micro = result({
      ref: {
        ...result().ref,
        recordVersion: "2026-12-02T17:00:00.123456+00:00",
      },
    });
    expect(
      parseDiscoveryPage(page({ results: [micro] })).results[0].ref
        .recordVersion,
    ).toBe("2026-12-02T17:00:00.123456Z");
  });

  test("a long description is truncated, not fatal", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, description: "x".repeat(900) }),
      { recordVersion: "v1" },
    );
    expect(String(mapped.facts.description?.value)).toHaveLength(500);
  });

  test("an unsafe source URL drops the link but keeps the listing", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({
        ...row,
        source_url: "http://example.com/x",
      }),
      { recordVersion: "v1" },
    );
    expect(mapped.sourceUrl).toBeUndefined();
    expect(mapped.actions).not.toContain("source");
    expect(mapped.ref.recordId).toBe(row.id);
  });

  test("the page cap counts UTF-8 bytes, not characters", () => {
    // 600k characters of a two-byte character is ~1.2 MB, over the 1 MB cap.
    const heavy = page({ appliedFilters: { blob: "é".repeat(600_000) } });
    expect(() => parseDiscoveryPage(heavy)).toThrow(/too large/);
  });
});

describe("edge cases from the final review", () => {
  test("a long title is truncated, not fatal", () => {
    const title = "Laureles ".repeat(45);
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, title }),
      { recordVersion: "v1" },
    );
    expect(mapped.title).toBe(title.slice(0, 300).trim());
  });

  test("title and description limits do not split an emoji", () => {
    const title = `${"a".repeat(299)}🏠tail`;
    const description = `${"b".repeat(499)}🏠tail`;
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, title, description }),
      {},
    );
    expect(mapped.title).toBe("a".repeat(299));
    expect(mapped.facts.description?.value).toBe("b".repeat(499));
  });

  test("more than 50 photos are bounded", () => {
    const paths = Array.from({ length: 80 }, (_, i) => `a/${i}.webp`);
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, image_paths: paths }),
      { recordVersion: "v1" },
    );
    expect(mapped.imagePaths).toHaveLength(50);
  });

  test("amenities are bounded and blanks removed", () => {
    const amenities = ["  ", ...Array.from({ length: 80 }, (_, i) => `a${i}`)];
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, amenities }),
      { recordVersion: "v1" },
    );
    expect(mapped.amenities).toHaveLength(50);
    expect(mapped.amenities).not.toContain("");
  });

  test("a source action without a destination is invalid", () => {
    const broken = result({ actions: ["details", "source"] });
    expect(() => parseDiscoveryPage(page({ results: [broken] }))).toThrow();
  });

  test("acceptPage rejects a forwarded result with no source destination", () => {
    const valid = parseDiscoveryPage(page({ results: [result()] }));
    const forwarded = {
      ...valid,
      results: valid.results.map((item) => ({
        ...item,
        actions: ["source" as const],
      })),
    };
    expect(() => acceptPage(undefined, forwarded)).toThrow();
    expect(() => acceptPage(valid, forwarded)).toThrow();
  });

  test("a zero fraction does not create a second version", () => {
    const withFraction = result({
      ref: { ...result().ref, recordVersion: "2026-12-02T17:00:00.000Z" },
    });
    const without = result({
      ref: { ...result().ref, recordVersion: "2026-12-02T17:00:00Z" },
    });
    const a = parseDiscoveryPage(page({ results: [withFraction] })).results[0]
      .ref;
    const b = parseDiscoveryPage(page({ results: [without] })).results[0].ref;
    expect(a.recordVersion).toBe(b.recordVersion);
  });
});

describe("fractional version normalization", () => {
  test(".12Z and .120Z are the same version", () => {
    const a = result({
      ref: { ...result().ref, recordVersion: "2026-12-02T17:00:00.12Z" },
    });
    const b = result({
      ref: { ...result().ref, recordVersion: "2026-12-02T17:00:00.120Z" },
    });
    const left = parseDiscoveryPage(page({ results: [a] })).results[0].ref
      .recordVersion;
    const right = parseDiscoveryPage(page({ results: [b] })).results[0].ref
      .recordVersion;
    expect(left).toBe(right);
    expect(left).toBe("2026-12-02T17:00:00.12Z");
  });

  test("significant microseconds are preserved and still distinguish", () => {
    const a = result({
      ref: { ...result().ref, recordVersion: "2026-12-02T17:00:00.123456Z" },
    });
    const b = result({
      ref: { ...result().ref, recordVersion: "2026-12-02T17:00:00.123457Z" },
    });
    const left = parseDiscoveryPage(page({ results: [a] })).results[0].ref
      .recordVersion;
    const right = parseDiscoveryPage(page({ results: [b] })).results[0].ref
      .recordVersion;
    expect(left).toBe("2026-12-02T17:00:00.123456Z");
    expect(left).not.toBe(right);
  });
});

describe("optional field and boundary hardening", () => {
  const map = (patch: Partial<typeof row>) =>
    searchRentalToResult(SearchRentalRowSchema.parse({ ...row, ...patch }), {});

  test("invalid price and currency preserve the listing", () => {
    for (const patch of [{ price_monthly: "-1" }, { currency: "cop" }]) {
      const item = map(patch);
      expect(item.price).toBeUndefined();
      expect(item.ref.recordId).toBe(row.id);
    }
  });

  test("invalid coordinates preserve the listing without a pin", () => {
    for (const patch of [{ latitude: "91" }, { longitude: "-181" }]) {
      const item = map(patch);
      expect(item.location).toBeUndefined();
      expect(item.ref.recordId).toBe(row.id);
    }
  });

  test("non-decimal numeric strings are not silently converted", () => {
    for (const price_monthly of ["0x10", "0b11", "0o17", "Infinity", "1,000"]) {
      expect(map({ price_monthly }).price).toBeUndefined();
    }
    expect(map({ price_monthly: "0" }).price?.value?.amount).toBe(0);
  });

  test("negative dimensions are unknown, not facts", () => {
    const item = map({ bedrooms: -1, bathrooms: "-1", size_sqm: "-10" });
    expect(item.facts.bedrooms).toBeUndefined();
    expect(item.facts.bathrooms).toBeUndefined();
    expect(item.facts.sizeSqm).toBeUndefined();
  });

  test("long city and neighborhood preserve valid Unicode", () => {
    const item = map({
      city: `${"x".repeat(499)}🏠`,
      neighborhood: "y".repeat(501),
    });
    expect(item.facts.city?.value).toBe("x".repeat(499));
    expect(item.facts.neighborhood?.value).toBe("y".repeat(500));
    expect(
      map({ neighborhood: " Location pending verification " }).facts
        .neighborhood,
    ).toBeUndefined();
  });

  test("duplicate identity keeps the first result and preserves distinct listings", () => {
    const first = map({});
    const duplicate = {
      ...first,
      title: "Duplicate should not replace the original",
      ref: {
        ...first.ref,
        recordId: first.ref.recordId.toUpperCase(),
        recordVersion: "v2",
      },
    };
    const distinct = map({ id: "9a2b7f4e-0000-4000-8000-000000000002" });
    const input = page({ results: [first, duplicate, distinct], total: 2 });
    const parsed = parseDiscoveryPage(input);
    expect(parsed.results).toEqual([first, distinct]);
    expect(parsed.total).toBe(2);
    expect(acceptPage(undefined, input).results).toEqual([first, distinct]);
    expect(
      parseDiscoveryPage(
        page({ results: [first, duplicate, distinct], total: 10 }),
      ).total,
    ).toBe(10);
  });

  test("an invalid duplicate cannot bypass validation", () => {
    const first = map({});
    const invalid = { ...first, actions: ["source"], sourceUrl: undefined };
    expect(() =>
      parseDiscoveryPage(page({ results: [first, invalid] })),
    ).toThrow();
  });

  test("malformed MDE rental identity is rejected", () => {
    expect(() =>
      parseDiscoveryPage(
        page({
          results: [
            result({ ref: { ...result().ref, recordId: "not-a-uuid" } }),
          ],
        }),
      ),
    ).toThrow();
  });

  test("unsafe storage references are dropped by the mapper and rejected in forwarded data", () => {
    const bad = [
      "../secret",
      "/absolute",
      "a/../secret",
      "https://example.com/a",
      "a/%2e%2e/b",
      "a//b",
      "a\\b",
      "a?token=x",
      " a.jpg",
    ];
    const item = map({ image_paths: [...bad, "a/valid.webp"] });
    expect(item.imagePaths).toEqual(["a/valid.webp"]);
    for (const path of bad) {
      expect(() =>
        parseDiscoveryPage(page({ results: [result({ imagePaths: [path] })] })),
      ).toThrow();
    }
  });

  test("ambiguous or credential-bearing URLs are not exposed as source actions", () => {
    for (const source_url of [
      "https://user:pass@example.com/x",
      "https:example.com/x",
      "https://example.com/a b",
      "https://example.com/\\x",
    ]) {
      const item = map({ source_url });
      expect(item.sourceUrl).toBeUndefined();
      expect(item.actions).not.toContain("source");
    }
  });
});

describe("audited photo count and data quality", () => {
  test("76 stored references retain full count and first 50 ordered preview references", () => {
    const paths = Array.from({ length: 76 }, (_, index) => `qa/${index}.webp`);
    const diagnostics: unknown[] = [];
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, image_paths: paths }),
      {
        onDiagnostic: (event) => diagnostics.push(event),
      },
    );
    expect(mapped.photoCount).toBe(76);
    expect(mapped.imagePaths).toEqual(paths.slice(0, 50));
    expect(mapped.media).toEqual([]);
    expect(diagnostics).toEqual([]);
    expect(
      parseDiscoveryPage(page({ results: [mapped] })).results[0].photoCount,
    ).toBe(76);
  });

  test("zero recorded photos is explicit without invented media", () => {
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({ ...row, image_paths: [] }),
      {},
    );
    expect(mapped.photoCount).toBe(0);
    expect(mapped.imagePaths).toBeUndefined();
    expect(mapped.media).toEqual([]);
  });

  test("forwarded photo count cannot be smaller than preview", () => {
    expect(() =>
      parseDiscoveryPage(
        page({
          results: [result({ photoCount: 0, imagePaths: ["qa/1.webp"] })],
        }),
      ),
    ).toThrow(/photoCount/);
  });

  test("one value-free diagnostic counts malformed optional fields and preserves the listing", () => {
    const diagnostics: unknown[] = [];
    const mapped = searchRentalToResult(
      SearchRentalRowSchema.parse({
        ...row,
        price_monthly: "0x10",
        latitude: "91",
        bedrooms: -1,
        bathrooms: "-1",
        image_paths: ["../private", "qa/valid.webp"],
        source_url: "https://user:password@example.com",
      }),
      {
        media: [
          { url: "http://invalid.example/a", provenance: "owner" },
          { url: "https://example.com/good.webp", provenance: "owner" },
        ],
        onDiagnostic: (event) => diagnostics.push(event),
      },
    );
    expect(mapped.ref.recordId).toBe(row.id);
    expect(mapped.price).toBeUndefined();
    expect(mapped.location).toBeUndefined();
    expect(mapped.photoCount).toBe(2);
    expect(mapped.imagePaths).toEqual(["qa/valid.webp"]);
    expect(mapped.media).toEqual([
      { url: "https://example.com/good.webp", provenance: "owner" },
    ]);
    expect(mapped.facts.bedrooms).toBeUndefined();
    expect(mapped.facts.bathrooms).toBeUndefined();
    // One diagnostic count per invalid non-null dimension.
    expect(diagnostics).toEqual([
      {
        invalidPrice: 1,
        invalidLocation: 1,
        invalidDimensions: 2,
        invalidImagePaths: 1,
        invalidMedia: 1,
        invalidSourceUrl: 1,
      },
    ]);
  });

  test("missing coordinate pairs are unknown, but malformed present values are invalid", () => {
    for (const [latitude, longitude, invalid] of [
      ["6.2", null, false],
      [null, "-75.5", false],
      ["91", "-75.5", true],
      ["bad", null, true],
      [null, "181", true],
    ] as const) {
      const diagnostics: unknown[] = [];
      const mapped = searchRentalToResult(
        SearchRentalRowSchema.parse({ ...row, latitude, longitude }),
        { onDiagnostic: (event) => diagnostics.push(event) },
      );
      expect(mapped.location).toBeUndefined();
      expect(diagnostics).toEqual(
        invalid ? [expect.objectContaining({ invalidLocation: 1 })] : [],
      );
    }
  });

  test("unknown optional facts are not reported as invalid", () => {
    const diagnostics: unknown[] = [];
    searchRentalToResult(
      SearchRentalRowSchema.parse({
        ...row,
        price_monthly: null,
        currency: null,
        latitude: null,
        longitude: null,
        bedrooms: null,
        bathrooms: null,
        size_sqm: null,
        source_url: null,
        image_paths: [],
      }),
      {
        onDiagnostic: (event) => diagnostics.push(event),
      },
    );
    expect(diagnostics).toEqual([]);
  });
});

test("shared RPC fixture agrees with the rental search preview", () => {
  const mapped = searchRentalToResult(
    SearchRentalRowSchema.parse(RENTAL_RPC_ROW),
    {},
  );
  const wire = RENTAL_TOOL_SEARCH_OUTPUT.listings[0];
  expect(mapped.ref.recordId).toBe(wire.listingId);
  expect(mapped.ref.recordId).toBe(wire.ref.recordId);
  expect(mapped.price?.value).toEqual({
    amount: wire.priceMonthly,
    currency: wire.currency,
    period: "month",
  });
  expect(mapped.location?.value).toEqual({
    lat: wire.location.latitude,
    lng: wire.location.longitude,
    precision: wire.location.accuracy,
  });
  expect(mapped.photoCount).toBe(wire.photoCount);
  expect(mapped.ref.recordVersion).toBe("2026-12-02T17:00:00Z");
  expect(RENTAL_TOOL_SEARCH_OUTPUT.returned).toBe(
    RENTAL_TOOL_SEARCH_OUTPUT.listings.length,
  );
  expect(wire).not.toHaveProperty("imagePaths");
  expect(wire).not.toHaveProperty("image_paths");
  expect(wire).not.toHaveProperty("media");
});

test("producer deduplication boundary validates malformed records before deduplicating", () => {
  const mapped = searchRentalToResult(
    SearchRentalRowSchema.parse(RENTAL_RPC_ROW),
    {},
  );
  expect(deduplicateDiscoveryResults([mapped, mapped])).toEqual([mapped]);
  expect(() =>
    deduplicateDiscoveryResults([mapped, { ...mapped, ref: null }]),
  ).toThrow("ref");
  expect(() =>
    deduplicateDiscoveryResults([
      mapped,
      { ...mapped, ref: { ...mapped.ref, recordId: null } },
    ]),
  ).toThrow("recordId");
});

test("preview preserves order and incomplete amenities without forwarding private fields", () => {
  const first = RENTAL_TOOL_SEARCH_OUTPUT.listings[0];
  const id = "8f1a6f3e-0000-4000-8000-000000000002";
  const second = {
    ...first,
    listingId: id,
    ref: { ...first.ref, recordId: id },
    image_paths: ["private/key"],
    updatedAt: null,
    amenitiesTruncated: true,
  };
  const input = {
    ...RENTAL_TOOL_SEARCH_OUTPUT,
    returned: 2,
    listings: [first, second],
  };
  const { results } = rentalSearchResults(input);
  expect(results.map((item) => item.ref.recordId)).toEqual([
    first.listingId,
    id,
  ]);
  expect(results[1].facts.amenitiesTruncated).toEqual({ value: true });
  expect(results[1].imagePaths).toBeUndefined();
  expect(results[1].ref.recordVersion).toBeUndefined();
  expect(() => rentalSearchResults({ ...input, truncated: true })).toThrow();
  expect(() =>
    rentalSearchResults({
      ...input,
      listings: [first, { ...first, photoCount: -1 }],
    }),
  ).toThrow();
});

test("rental previews report one value-free diagnostic per page and ignore missing facts", () => {
  const listing = RENTAL_TOOL_SEARCH_OUTPUT.listings[0];
  const diagnostics: unknown[] = [];
  const onDiagnostic = (event: unknown) => diagnostics.push(event);
  const invalid = { ...listing, sourceUrl: "http://invalid.example/private" };
  const page = {
    ...RENTAL_TOOL_SEARCH_OUTPUT,
    returned: 2,
    listings: [invalid, { ...invalid, priceMonthly: -1 }],
  };
  expect(rentalSearchResults(page, { onDiagnostic }).results).toHaveLength(1);
  expect(diagnostics).toEqual([{ invalidSourceUrl: 2, invalidPrice: 1 }]);
  rentalSearchResults(
    {
      ...RENTAL_TOOL_SEARCH_OUTPUT,
      listings: [
        { ...listing, sourceUrl: null, priceMonthly: null, location: null },
      ],
    },
    { onDiagnostic },
  );
  expect(diagnostics).toHaveLength(1);
});

test("partial search keeps source page counts separate from unique results", () => {
  const first = RENTAL_TOOL_SEARCH_OUTPUT.listings[0];
  const page = rentalSearchResults({
    ...RENTAL_TOOL_SEARCH_OUTPUT,
    listings: [first, first],
    returned: 2,
    truncated: true,
    mayHaveMore: true,
  });
  expect(page).toMatchObject({
    returned: 2,
    limit: 20,
    truncated: true,
    mayHaveMore: true,
  });
  expect(page.results).toHaveLength(1);
  expect(page).not.toHaveProperty("listings");
});

test("rental UUIDs round trip through selection while opaque external IDs retain case", () => {
  const ref = parseDiscoveryPage(page({ results: [result()] })).results[0].ref;
  const upper = { ...ref, recordId: ref.recordId.toUpperCase() };
  const selected = parseSelected(`mde:rental:${upper.recordId}`);
  expect(selected?.recordId).toBe(ref.recordId);
  expect(sameRecord(upper, ref)).toBe(true);
  expect(formatSelected(upper)).toBe(formatSelected(ref));
  const external = { ...ref, provider: "exa" as const };
  expect(sameRecord(external, { ...external, recordId: upper.recordId })).toBe(
    false,
  );
  expect(
    deduplicateDiscoveryResults([
      result({ ref: external }),
      result({ ref: { ...external, recordId: upper.recordId } }),
    ]),
  ).toHaveLength(2);
});

test("oversized preview is rejected before mapping, long optional URLs drop safely", () => {
  const listing = RENTAL_TOOL_SEARCH_OUTPUT.listings[0];
  const input = (n: number) => ({
    ...RENTAL_TOOL_SEARCH_OUTPUT,
    listings: [
      { ...listing, sourceUrl: `https://example.com/${"x".repeat(n)}` },
    ],
  });
  expect(() => rentalSearchResults(input(1000000))).toThrow(/too large/);
  const issues: unknown[] = [];
  const mapped = rentalSearchResults(input(2049), {
    onDiagnostic: (event) => issues.push(event),
  });
  expect(mapped.results[0].sourceUrl).toBeUndefined();
  expect(issues).toEqual([{ invalidSourceUrl: 1 }]);
});

test("shortened listing fields are explicitly marked", () => {
  const mapped = searchRentalToResult(
    {
      ...row,
      title: "x".repeat(301),
      city: "y".repeat(501),
      description: "z".repeat(501),
    },
    {},
  );
  expect(mapped.truncatedFields?.sort()).toEqual([
    "city",
    "description",
    "title",
  ]);
  expect(searchRentalToResult(row, {}).truncatedFields).toBeUndefined();
});

test("same-revision replies advance the watermark without superseding newer pending requests", () => {
  const old = pageWith(1, "r1", "old");
  const advanced = acceptPage(old, pageWith(3, "r1", "reused"));
  expect(advanced.requestSeq).toBe(3);
  expect(advanced.results).toEqual(old.results);
  expect(acceptPage(advanced, pageWith(2, "r2", "late"))).toEqual(advanced);
  expect(
    acceptPage(old, pageWith(2, "r2", "late"), {
      searchGeneration: 0,
      requestSeq: 3,
    }),
  ).toEqual(old);
  expect(
    acceptPage(old, pageWith(3, "r3", "current"), {
      searchGeneration: 0,
      requestSeq: 3,
    }).resultRevision,
  ).toBe("r3");
});

test("same revision refreshes page metadata without replacing results", () => {
  const old = { ...pageWith(1, "r1", "old"), stale: true };
  const next = parseDiscoveryPage(
    page({
      requestSeq: 3,
      resultRevision: "r1",
      results: [result({ title: "reused" })],
      total: 4,
      pagination: { returned: 1, limit: 2, truncated: true, mayHaveMore: true },
      appliedFilters: { budget: 3000000 },
      asOf: "2026-12-02T19:00:00Z",
    }),
  );
  expect(acceptPage(old, next)).toEqual({ ...next, results: old.results });
});

test("same revision cannot combine inconsistent counts with retained results", () => {
  const old = pageWith(1, "r1", "old");
  const next = page({ requestSeq: 3, resultRevision: "r1" });
  expect(() => acceptPage(old, next)).toThrow(/total must be at least/);
});
