import { z } from "zod";
import {
  COORDINATE_PRECISIONS,
  type DiscoveryResult,
  DiscoveryResultSchema,
  GeoPointSchema,
  PriceSchema,
  RecordRefSchema,
} from "./discovery-contract";

// Only the completed, canonical Mastra search result supplies map coordinates.
// Neither model-written prose nor render_ui arguments are a source of pins.
const location = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.enum(COORDINATE_PRECISIONS),
});
const listing = z.object({
  listingId: z.guid(),
  ref: RecordRefSchema,
  title: z
    .string()
    .max(1000)
    .transform((value) => value.trim() || "Untitled listing"),
  location: location.optional().catch(undefined),
  neighborhood: z.string().max(200).nullable().optional(),
  city: z.string().max(200).nullable().optional(),
  priceMonthly: PriceSchema.shape.amount.optional().catch(undefined),
  currency: PriceSchema.shape.currency.optional().catch(undefined),
});
// Decode each row independently while retaining its raw identity for duplicate detection.
const decodedListing = z.unknown().transform((raw) => ({
  identity: z.object({ listingId: z.guid() }).safeParse(raw),
  listing: listing.safeParse(raw),
}));
const searchResult = z.object({
  listings: z.array(decodedListing).max(50),
  returned: z.number().int().min(0).max(50),
  truncated: z.boolean(),
  mayHaveMore: z.boolean(),
});

function decodeSearchResult(answer: unknown) {
  let data = answer;
  // The native transport may carry a JSON-encoded result string.
  for (let i = 0; i < 2 && typeof data === "string"; i++) {
    if (data.length > 1_000_000) {
      console.warn("Rental map result exceeded the character limit");
      return;
    }
    try {
      data = JSON.parse(data);
    } catch {
      return;
    }
  }
  const parsed = searchResult.safeParse(data);
  if (!parsed.success || parsed.data.returned !== parsed.data.listings.length)
    return;
  return parsed.data;
}

function countListingIds(listings: readonly z.infer<typeof decodedListing>[]) {
  // Count stable IDs before validating the rest of the row. A malformed
  // duplicate must not silently select the other copy's coordinates.
  const counts = new Map<string, number>();
  for (const { identity: id } of listings) {
    if (!id.success) continue;
    const key = id.data.listingId.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function mapListing(row: z.infer<typeof listing>): DiscoveryResult | undefined {
  const point = location.safeParse(row.location);
  const geo = point.success
    ? GeoPointSchema.safeParse({
        lat: point.data.latitude,
        lng: point.data.longitude,
        precision: point.data.accuracy,
      })
    : undefined;
  const price = PriceSchema.safeParse({
    amount: row.priceMonthly,
    currency: row.currency,
    period: "month",
  });
  const result = DiscoveryResultSchema.safeParse({
    ref: { ...row.ref, recordId: row.listingId.toLowerCase() },
    title: row.title.slice(0, 300),
    media: [],
    facts: {
      ...(row.neighborhood?.trim() &&
      row.neighborhood.trim().toLowerCase() !== "unknown"
        ? { neighborhood: { value: row.neighborhood.trim() } }
        : {}),
      ...(row.city?.trim() && row.city.trim().toLowerCase() !== "unknown"
        ? { city: { value: row.city.trim() } }
        : {}),
    },
    actions: [],
    ...(geo?.success ? { location: { value: geo.data } } : {}),
    ...(price.success ? { price: { value: price.data } } : {}),
  });
  return result.success ? result.data : undefined;
}

export function rentalMapResults(answer: unknown):
  | {
      results: DiscoveryResult[];
      returned: number;
      truncated: boolean;
      mayHaveMore: boolean;
    }
  | undefined {
  const page = decodeSearchResult(answer);
  if (!page) return;
  const counts = countListingIds(page.listings);
  const results: DiscoveryResult[] = [];
  for (const { listing: parsed } of page.listings) {
    if (!parsed.success) continue;
    const row = parsed.data;
    const id = row.listingId.toLowerCase();
    // Exclude ambiguous duplicates, but retain unrelated valid rows.
    if (
      row.ref.provider !== "mde" ||
      row.ref.kind !== "rental" ||
      row.ref.recordId.toLowerCase() !== id ||
      counts.get(id) !== 1
    )
      continue;
    const result = mapListing(row);
    if (result) results.push(result);
  }
  // A malformed non-empty page is not an empty successful search.
  if (results.length === 0 && page.returned > 0) return;
  return {
    results,
    returned: page.returned,
    truncated: page.truncated,
    mayHaveMore: page.mayHaveMore,
  };
}
