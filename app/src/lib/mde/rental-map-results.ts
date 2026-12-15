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
  title: z
    .string()
    .max(1000)
    .transform((value) => value.trim() || "Untitled listing"),
  location: z.unknown().optional(),
  neighborhood: z.string().max(200).nullable().optional(),
  city: z.string().max(200).nullable().optional(),
  priceMonthly: z.unknown().optional(),
  currency: z.unknown().optional(),
});
const searchResult = z.object({
  listings: z.array(z.unknown()).max(50),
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
): { results: DiscoveryResult[]; returned: number } | undefined {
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
  const rows = parsed.data.listings.flatMap((raw) => {
    const row = listing.safeParse(raw);
    return row.success ? [row.data] : [];
  });
  // Count stable IDs before validating the rest of the row. A malformed
  // duplicate must not silently select the other copy's coordinates.
  const counts = new Map<string, number>();
  const identity = z.object({ listingId: z.guid() });
  for (const raw of parsed.data.listings) {
    const id = identity.safeParse(raw);
    if (!id.success) continue;
    const key = id.data.listingId.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const row of rows) {
    if (
      row.ref.provider !== "mde" ||
      row.ref.kind !== "rental" ||
      row.ref.recordId.toLowerCase() !== row.listingId.toLowerCase()
    )
      continue;
    // Drop every ambiguous duplicate, but retain unrelated valid rows.
    if (counts.get(row.listingId.toLowerCase()) !== 1) continue;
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
    if (!result.success) continue;
    results.push(result.data);
  }
  // A malformed non-empty page is not an empty successful search.
  if (results.length === 0 && parsed.data.returned > 0) return;
  return { results, returned: parsed.data.returned };
}
