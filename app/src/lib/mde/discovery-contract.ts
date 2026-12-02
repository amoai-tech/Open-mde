import { z } from "zod";

/**
 * The one shape a discovery result has, wherever it came from.
 *
 * A tool result is untrusted input. Nothing in this file trusts a payload: the schemas are parsed at
 * the boundary, and the parsed value — not the raw object — is what a card, a pin or a compare table
 * receives. `null` means unknown and stays unknown; it is never coerced to 0, "" or a guess.
 *
 * The rental row schema mirrors `public.apartments` in
 * `supabase/migrations/20261202041853_mde_core_schema.sql`, including the constraints that matter
 * here: price and currency come together, latitude and longitude come together, and a source URL is
 * https or absent.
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
    /** The record's own version (its `updated_at`), not the result set's. */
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

/** `public.apartments`, as it actually arrives from Postgres: numerics are strings. */
const numeric = z.union([z.number(), z.string()]);

export const ApartmentRowSchema = z
  .object({
    id: z.string().uuid(),
    title: nonEmpty,
    neighborhood_id: z.string().uuid(),
    bedrooms: z.number().int().nullable(),
    bathrooms: numeric.nullable(),
    size_sqm: numeric.nullable(),
    furnished: z.boolean().nullable(),
    price_monthly: numeric.nullable(),
    currency: z.string().nullable(),
    amenities: z.array(z.string()).nullable(),
    latitude: numeric.nullable(),
    longitude: numeric.nullable(),
    source_key: z.string().nullable(),
    source_listing_id: z.string().nullable(),
    source_url: z.string().nullable(),
    updated_at: z.string(),
  })
  .strict();
export type ApartmentRow = z.infer<typeof ApartmentRowSchema>;

const toNumber = (value: number | string | null): number | undefined => {
  if (value === null) return undefined;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

/**
 * One canonical apartment row to one discovery result.
 *
 * Unknown stays unknown: a listing without a price has no `price`, and a listing without both
 * coordinates has no `location` — it still appears in the list, it just cannot be a pin.
 */
export function apartmentToResult(
  row: ApartmentRow,
  options: { images?: Media[]; actions?: DiscoveryResult["actions"] } = {},
): DiscoveryResult {
  const amount = toNumber(row.price_monthly);
  const currency = row.currency;
  const lat = toNumber(row.latitude);
  const lng = toNumber(row.longitude);
  const bedrooms = toNumber(row.bedrooms);
  const bathrooms = toNumber(row.bathrooms);
  const size = toNumber(row.size_sqm);

  const facts: DiscoveryResult["facts"] = {
    neighborhoodId: { value: row.neighborhood_id },
  };
  if (bedrooms !== undefined) facts.bedrooms = { value: bedrooms };
  if (bathrooms !== undefined) facts.bathrooms = { value: bathrooms };
  if (size !== undefined) facts.sizeSqm = { value: size };
  if (row.furnished !== null) facts.furnished = { value: row.furnished };
  if (row.amenities !== null)
    facts.amenities = { value: row.amenities.join(", ") };
  if (row.source_key !== null) facts.sourceKey = { value: row.source_key };
  if (row.source_listing_id !== null) {
    facts.sourceListingId = { value: row.source_listing_id };
  }

  return {
    ref: {
      provider: "mde",
      kind: "rental",
      recordId: row.id,
      recordVersion: row.updated_at,
    },
    title: row.title,
    media: options.images ?? [],
    // Price and currency arrive together in the schema, so a half-price is not representable.
    price:
      amount !== undefined && currency !== null
        ? { value: { amount, currency, period: "month" } }
        : undefined,
    // The schema is both-or-neither; a single coordinate is treated as absent rather than (0,0).
    location:
      lat !== undefined && lng !== undefined
        ? { value: { lat, lng, precision: "exact" } }
        : undefined,
    facts,
    actions: options.actions ?? ["details", "compare", "save", "source"],
  };
}
