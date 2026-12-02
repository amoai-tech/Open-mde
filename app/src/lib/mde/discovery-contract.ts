import { z } from "zod";

/**
 * The one shape a discovery result has, wherever it came from.
 *
 * A tool result is untrusted input. Nothing here trusts a payload: the schemas are parsed at the
 * boundary, and the parsed value — not the raw object — is what a card, a pin or a compare table
 * receives. `null` means unknown and stays unknown; it is never coerced to 0, "" or a guess.
 *
 * The rental row schema is the **actual** return type of `mde_private.search_rentals(...)`, read from
 * the live project. It is not the `public.apartments` table, and the difference matters: the function
 * returns `neighborhood`/`city` as text, `image_paths` as storage references, and **no** `updated_at`.
 */

/** A record's identity is provider + kind + id: two providers may both call a record "123". */
export const RECORD_PROVIDERS = [
  "mde",
  "exa",
  "firecrawl",
  "google_places",
  "manual",
] as const;
export type RecordProvider = (typeof RECORD_PROVIDERS)[number];

export const RECORD_KINDS = [
  "rental",
  "restaurant",
  "event",
  "attraction",
  "venue",
  "trip",
] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];

const nonEmpty = z.string().trim().min(1, "must not be empty");

/** An https URL with no embedded credentials, which is the only shape we will render or fetch. */
const httpsUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}, "must be an https URL with no embedded credentials");

export const RecordRefSchema = z
  .object({
    provider: z.enum(RECORD_PROVIDERS),
    kind: z.enum(RECORD_KINDS),
    /** Stable within provider + kind. Never an array index and never a display position. */
    recordId: nonEmpty,
    /**
     * The record's own version, when the source can supply one. `search_rentals` does not return
     * `updated_at` today, so the caller supplies what it has rather than inventing a value.
     */
    recordVersion: nonEmpty,
  })
  .strict();
export type RecordRef = z.infer<typeof RecordRefSchema>;

/** A value that may be unknown, with where and when it came from. */
export const factSchema = <T extends z.ZodType>(value: T) =>
  z
    .object({
      value: value.nullable(),
      asOf: z.string().datetime({ offset: true }).optional(),
      source: z.string().optional(),
    })
    .strict();

export const MONEY_CURRENCIES = z
  .string()
  .regex(/^[A-Z]{3}$/, "ISO 4217, three uppercase letters");

export const PRICE_PERIODS = ["month", "night", "ticket", "event"] as const;

export const PriceSchema = z
  .object({
    amount: z.number().finite().nonnegative(),
    currency: MONEY_CURRENCIES,
    period: z.enum(PRICE_PERIODS),
  })
  .strict();
export type Price = z.infer<typeof PriceSchema>;

export const COORDINATE_PRECISIONS = [
  "exact",
  "street",
  "neighborhood",
] as const;

export const GeoPointSchema = z
  .object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    /** `neighborhood` must never be drawn as an exact property pin. */
    precision: z.enum(COORDINATE_PRECISIONS),
  })
  .strict();
export type GeoPoint = z.infer<typeof GeoPointSchema>;

export const MEDIA_PROVENANCE = ["owner", "imported", "none"] as const;

export const MediaSchema = z
  .object({
    url: httpsUrl,
    provenance: z.enum(MEDIA_PROVENANCE),
    /** Present for imported media, so a card can say where the picture came from. */
    provider: z.enum(RECORD_PROVIDERS).optional(),
    attribution: z.string().optional(),
  })
  .strict();
export type Media = z.infer<typeof MediaSchema>;

export const RESULT_ACTIONS = ["details", "compare", "save", "source"] as const;

export const DiscoveryResultSchema = z
  .object({
    ref: RecordRefSchema,
    title: nonEmpty,
    media: z.array(MediaSchema),
    /**
     * Storage references from a **private** bucket (`listing-photos`). They are not URLs and must
     * never be rendered directly; a resolver turns them into signed URLs (SAN-1768).
     */
    imagePaths: z.array(nonEmpty).optional(),
    price: factSchema(PriceSchema).optional(),
    location: factSchema(GeoPointSchema).optional(),
    facts: z.record(
      z.string(),
      factSchema(z.union([z.string(), z.number(), z.boolean()])),
    ),
    actions: z.array(z.enum(RESULT_ACTIONS)),
  })
  .strict();
export type DiscoveryResult = z.infer<typeof DiscoveryResultSchema>;

export const DiscoveryPageSchema = z
  .object({
    /** Request order. A reply older than the accepted one is discarded, never merged. */
    requestSeq: z.number().int().nonnegative(),
    /** Identifies the accepted result set; bumped only when a page is accepted. */
    resultRevision: nonEmpty,
    results: z.array(DiscoveryResultSchema),
    total: z.number().int().nonnegative(),
    appliedFilters: z.record(z.string(), z.unknown()),
    /** A newer request is in flight; the results on screen are the last safe ones. */
    stale: z.boolean(),
    asOf: z.string().datetime({ offset: true }),
  })
  .strict();
export type DiscoveryPage = z.infer<typeof DiscoveryPageSchema>;

export function parseDiscoveryPage(input: unknown): DiscoveryPage {
  return DiscoveryPageSchema.parse(input);
}

export function parseDiscoveryResult(input: unknown): DiscoveryResult {
  return DiscoveryResultSchema.parse(input);
}

/**
 * Accept a page only when it is newer than the one on screen.
 *
 * Without this, two requests that finish out of order replace good results with older ones. The
 * sequence is compared, not the timestamp, because two replies can share a millisecond.
 */
export function acceptPage(
  accepted: DiscoveryPage | undefined,
  next: DiscoveryPage,
): DiscoveryPage {
  if (!accepted) return next;
  return next.requestSeq > accepted.requestSeq ? next : accepted;
}

/**
 * One row of `mde_private.search_rentals(...)`, exactly as Postgres returns it: numerics arrive as
 * strings, and `image_paths` is a text array of storage paths.
 */
const numeric = z.union([z.number(), z.string()]);

export const SearchRentalRowSchema = z.object({
  id: z.string().uuid(),
  title: nonEmpty,
  description: z.string().nullable(),
  neighborhood: z.string().nullable(),
  city: z.string().nullable(),
  bedrooms: z.number().int().nullable(),
  bathrooms: numeric.nullable(),
  size_sqm: numeric.nullable(),
  furnished: z.boolean().nullable(),
  price_monthly: numeric.nullable(),
  currency: z.string().nullable(),
  amenities: z.array(z.string()).nullable(),
  pet_friendly: z.boolean().nullable(),
  latitude: numeric.nullable(),
  longitude: numeric.nullable(),
  source_url: z.string().nullable(),
  image_paths: z.array(z.string()),
});
export type SearchRentalRow = z.infer<typeof SearchRentalRowSchema>;

/** A placeholder the importer writes when it does not know the area. It is not a neighborhood. */
const UNKNOWN_NEIGHBORHOOD = /^location pending/i;

const toNumber = (value: number | string | null): number | undefined => {
  if (value === null) return undefined;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

/**
 * One canonical search row to one discovery result.
 *
 * Unknown stays unknown: a row without a price has no `price`, and a row without both coordinates
 * has no `location` — it still appears in the list, it just cannot be a pin. Storage paths are kept
 * as paths; turning them into URLs is a resolver's job, not this mapper's.
 */
export function searchRentalToResult(
  row: SearchRentalRow,
  options: { recordVersion: string; media?: Media[] },
): DiscoveryResult {
  const amount = toNumber(row.price_monthly);
  const currency = row.currency;
  const lat = toNumber(row.latitude);
  const lng = toNumber(row.longitude);
  const bedrooms = toNumber(row.bedrooms);
  const bathrooms = toNumber(row.bathrooms);
  const size = toNumber(row.size_sqm);

  const facts: DiscoveryResult["facts"] = {};
  if (
    row.neighborhood !== null &&
    !UNKNOWN_NEIGHBORHOOD.test(row.neighborhood)
  ) {
    facts.neighborhood = { value: row.neighborhood };
  }
  if (row.city !== null) facts.city = { value: row.city };
  if (bedrooms !== undefined) facts.bedrooms = { value: bedrooms };
  if (bathrooms !== undefined) facts.bathrooms = { value: bathrooms };
  if (size !== undefined) facts.sizeSqm = { value: size };
  if (row.furnished !== null) facts.furnished = { value: row.furnished };
  if (row.pet_friendly !== null)
    facts.petFriendly = { value: row.pet_friendly };
  if (row.amenities !== null && row.amenities.length > 0) {
    facts.amenities = { value: row.amenities.join(", ") };
  }
  if (row.description !== null) facts.description = { value: row.description };
  if (row.source_url !== null) facts.sourceUrl = { value: row.source_url };

  const result: DiscoveryResult = {
    ref: {
      provider: "mde",
      kind: "rental",
      recordId: row.id,
      recordVersion: options.recordVersion,
    },
    title: row.title,
    media: options.media ?? [],
    // Price and currency arrive together in the data; a half-price is not representable.
    facts,
    actions: ["details", "compare", "save", "source"],
  };

  if (amount !== undefined && currency !== null) {
    result.price = { value: { amount, currency, period: "month" } };
  }
  // The row is both-or-neither; a single coordinate is treated as absent rather than (0,0).
  if (lat !== undefined && lng !== undefined) {
    result.location = { value: { lat, lng, precision: "exact" } };
  }
  if (row.image_paths.length > 0) {
    result.imagePaths = row.image_paths;
  }
  return result;
}
