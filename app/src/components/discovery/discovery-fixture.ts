import type { DiscoveryResult } from "@/lib/mde/discovery-contract";
import type {
  DiscoveryDomain,
  DiscoveryFilters,
} from "@/lib/mde/discovery-domains";

/**
 * Synthetic records in the discovery contract's shape, for tests and the development build only.
 * Not inventory: every title says "Sample", the page says so too, and no production build loads it.
 * Two rentals share a title on purpose, so selection is proven to follow the id.
 */
const cop = (amount: number, period: "month" | "ticket") => ({
  value: { amount, currency: "COP", period },
});

export const SAMPLE_RESULTS: Record<DiscoveryDomain["id"], DiscoveryResult[]> =
  {
    rentals: [
      {
        ref: {
          provider: "mde",
          kind: "rental",
          recordId: "00000000-0000-4000-8000-000000000001",
        },
        title: "Sample loft in Laureles",
        media: [],
        price: cop(3_200_000, "month"),
        facts: {
          neighborhood: { value: "Laureles" },
          bedrooms: { value: 1 },
          furnished: { value: true },
        },
        actions: ["details", "compare", "save"],
      },
      {
        ref: {
          provider: "mde",
          kind: "rental",
          recordId: "00000000-0000-4000-8000-000000000002",
        },
        title: "Sample loft in Laureles",
        media: [],
        price: cop(3_800_000, "month"),
        facts: {
          neighborhood: { value: "Laureles" },
          bedrooms: { value: 2 },
          furnished: { value: false },
        },
        actions: ["details", "compare", "save"],
      },
      {
        ref: {
          provider: "mde",
          kind: "rental",
          recordId: "00000000-0000-4000-8000-000000000003",
        },
        title: "Sample studio in El Poblado",
        media: [],
        facts: { neighborhood: { value: "El Poblado" } },
        actions: ["details", "compare", "save"],
      },
    ],
    events: [
      {
        ref: { provider: "manual", kind: "event", recordId: "sample-event-1" },
        title: "Sample salsa night",
        media: [],
        price: cop(40_000, "ticket"),
        facts: { venue: { value: "Sample venue" } },
        actions: ["details", "save"],
      },
      {
        ref: { provider: "manual", kind: "event", recordId: "sample-event-2" },
        title: "Sample street food market",
        media: [],
        facts: { venue: { value: "Sample park" } },
        actions: ["details", "save"],
      },
    ],
  };

const price = (result: DiscoveryResult) => result.price?.value?.amount;

/** The sample records of one domain, without a computed lookup on the id. */
function resultsFor(id: DiscoveryDomain["id"]): DiscoveryResult[] {
  return id === "rentals" ? SAMPLE_RESULTS.rentals : SAMPLE_RESULTS.events;
}

/** A page as a fetcher would return it, with the filters and sort applied. */
export function samplePage(
  id: DiscoveryDomain["id"],
  filters: DiscoveryFilters,
  results: DiscoveryResult[] = resultsFor(id),
) {
  const { max, sort } = filters;
  // An unknown price stays in the list: it is not known to be over the limit.
  const kept = results.filter((result) => {
    const amount = price(result);
    return max === undefined || amount === undefined || amount <= max;
  });
  if (sort === "price-asc" || sort === "price-desc") {
    const sign = sort === "price-asc" ? 1 : -1;
    // Unknown prices go last either way.
    kept.sort(
      (a, b) =>
        (price(a) === undefined ? 1 : 0) - (price(b) === undefined ? 1 : 0) ||
        sign * ((price(a) ?? 0) - (price(b) ?? 0)),
    );
  }
  return {
    searchGeneration: 0,
    requestSeq: 0,
    resultRevision: `sample-${id}`,
    results: kept,
    total: kept.length,
    appliedFilters: { ...filters },
    stale: false,
    asOf: "2026-12-08T00:00:00Z",
  };
}
