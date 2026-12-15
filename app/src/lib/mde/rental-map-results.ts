import { z } from "zod";
import {
  type DiscoveryResult,
  DiscoveryResultSchema,
  GeoPointSchema,
  PriceSchema,
  RecordRefSchema,
} from "./discovery-contract";

// Only the completed, canonical Mastra search result supplies map coordinates.
// Neither model-written prose nor render_ui arguments are a source of pins.
const listing = z.object({
  listingId: z.guid(),
  ref: RecordRefSchema,
  title: z.string().trim().min(1).max(1000),
  location: z.unknown().optional(),
  neighborhood: z.string().max(200).nullable().optional(),
  city: z.string().max(200).nullable().optional(),
  priceMonthly: z.unknown().optional(),
  currency: z.unknown().optional(),
});
const searchResult = z.object({
  listings: z.array(listing).max(50),
  returned: z.number().int().min(0).max(50),
  truncated: z.boolean(),
  mayHaveMore: z.boolean(),
});
const location = z.object({
  latitude: z.number(),
  longitude: z.number(),
  accuracy: z.literal("unknown"),
});

export function rentalMapResults(
  answer: unknown,
): DiscoveryResult[] | undefined {
  let data = answer;
  // The native transport may carry a JSON-encoded result string.
  for (let i = 0; i < 2 && typeof data === "string"; i++) {
    if (data.length > 1_000_000) return;
    try {
      data = JSON.parse(data);
    } catch {
      return;
    }
  }
  const parsed = searchResult.safeParse(data);
  if (!parsed.success || parsed.data.returned !== parsed.data.listings.length)
    return;
  const results: DiscoveryResult[] = [];
  const ids = new Set<string>();
  for (const row of parsed.data.listings) {
    if (
      row.ref.provider !== "mde" ||
      row.ref.kind !== "rental" ||
      row.ref.recordId !== row.listingId
    )
      return;
    // A duplicate stable ID is ambiguous: do not silently choose its location.
    if (ids.has(row.listingId)) return;
    ids.add(row.listingId);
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
      ref: row.ref,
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
    if (!result.success) return;
    results.push(result.data);
  }
  return results;
}
