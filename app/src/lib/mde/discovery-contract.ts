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

/** A full timestamp, as opposed to an opaque token such as an ETag. */
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;

/**
 * One canonical form for a version, whichever access path produced it.
 *
 * PostgREST returns `2026-12-02T17:00:00.123456+00:00`, node-postgres returns a `Date`, and the same
 * moment can arrive with either offset. All three become the same UTC ISO string, so two versions
 * can be compared. A value that is not a timestamp (an ETag, `v1`) is kept verbatim.
 */
export function normalizeRecordVersion(value: string | Date): string {
  if (value instanceof Date) return value.toISOString();
  if (!ISO_TIMESTAMP.test(value)) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
}

const recordVersion = z
  .union([z.string(), z.date()])
  .transform(normalizeRecordVersion)
  .refine((value) => value.trim().length > 0, "must not be empty");

export const RecordRefSchema = z
  .object({
    provider: z.enum(RECORD_PROVIDERS),
    kind: z.enum(RECORD_KINDS),
    /** Stable within provider + kind. Never an array index and never a display position. */
    recordId: nonEmpty,
    /**
     * The record's own version, when the source can supply one. Optional, because inventing one is
     * worse than having none: a fetch time makes the same listing a new record on every search,
     * and a constant hides real changes. `search_rentals` does not return `updated_at` today.
     *
     * Absent means "this source cannot tell you whether the record changed". Identity is still
     * provider + kind + id; only change detection and "changed while open" warnings are unavailable.
     */
    recordVersion: recordVersion.optional(),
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
  /** The source carries no accuracy metadata, so the pin must not claim to be exact. */
  "unknown",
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
  .strict()
  .superRefine((media, ctx) => {
    // An imported picture without its provider cannot be attributed, so it is not acceptable.
    if (media.provenance === "imported" && media.provider === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "imported media must name its provider",
        path: ["provider"],
      });
    }
  });
export type Media = z.infer<typeof MediaSchema>;

export const RESULT_ACTIONS = ["details", "compare", "save", "source"] as const;

export const DiscoveryResultSchema = z
  .object({
    ref: RecordRefSchema,
    title: nonEmpty.max(300),
    media: z.array(MediaSchema).max(20),
    /**
     * Storage references from a **private** bucket (`listing-photos`). They are not URLs and must
     * never be rendered directly; a resolver turns them into signed URLs (SAN-1768).
     */
    imagePaths: z.array(nonEmpty).max(50).optional(),
    /** Where an external listing lives, so the `source` action has a destination. */
    sourceUrl: httpsUrl.optional(),
    /** Amenities stay a list; a joined string loses which comma separated which item. */
    amenities: z.array(nonEmpty).max(50).optional(),
    price: factSchema(PriceSchema).optional(),
    location: factSchema(GeoPointSchema).optional(),
    facts: z.record(
      z.string(),
      factSchema(
        z.union([z.string().max(500), z.number().finite(), z.boolean()]),
      ),
    ),
    actions: z.array(z.enum(RESULT_ACTIONS)),
  })
  .strict();
export type DiscoveryResult = z.infer<typeof DiscoveryResultSchema>;

export const DiscoveryPageSchema = z
  .object({
    /**
     * Which search this page belongs to. A new search gets a higher generation, so its first
     * request is newer than every request from the previous search, even though it restarts at 1.
     */
    searchGeneration: z.number().int().nonnegative(),
    /** Request order within the generation. An older reply is discarded, never merged. */
    requestSeq: z.number().int().nonnegative(),
    /** Identifies the accepted result set; bumped only when a page is accepted. */
    resultRevision: nonEmpty,
    results: z.array(DiscoveryResultSchema).max(100),
    total: z.number().int().nonnegative(),
    appliedFilters: z.record(z.string(), z.unknown()),
    /** A newer request is in flight; the results on screen are the last safe ones. */
    stale: z.boolean(),
    asOf: z.string().datetime({ offset: true }),
  })
  .strict()
  .superRefine((value, ctx) => {
    // A page cannot report fewer totals than the results it actually carries.
    if (value.total < value.results.length) {
      ctx.addIssue({
        code: "custom",
        message: "total must be at least the number of results on the page",
        path: ["total"],
      });
    }
  });
export type DiscoveryPage = z.infer<typeof DiscoveryPageSchema>;

/** A cheap ceiling before Zod walks the whole tree. */
export const MAX_PAGE_BYTES = 1_000_000;

export function parseDiscoveryPage(input: unknown): DiscoveryPage {
  let size = 0;
  try {
    size = JSON.stringify(input)?.length ?? 0;
  } catch {
    throw new Error("discovery page is not serialisable");
  }
  if (size > MAX_PAGE_BYTES) {
    throw new Error(`discovery page is too large: ${size} bytes`);
  }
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
  // A new search always wins: its sequence restarts, so the generation is compared first.
  if (next.searchGeneration !== accepted.searchGeneration) {
    return next.searchGeneration > accepted.searchGeneration ? next : accepted;
  }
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
  source_url: httpsUrl.nullable(),
  image_paths: z.array(z.string()),
  /** Maintained by the `apartments_updated_at` trigger, so it is a real record version. */
  updated_at: z.string(),
});
export type SearchRentalRow = z.infer<typeof SearchRentalRowSchema>;

/** A placeholder the importer writes when it does not know the area. It is not a neighborhood. */
const UNKNOWN_NEIGHBORHOOD = /^location pending/i;

const toNumber = (value: number | string | null): number | undefined => {
  if (value === null) return undefined;
  // Number("") is 0, which would turn an unknown price into a free one.
  if (typeof value === "string" && value.trim() === "") return undefined;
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
/** The facts a rental row contributes, each present only when the row actually has it. */
function rentalFacts(row: SearchRentalRow): DiscoveryResult["facts"] {
  const facts: DiscoveryResult["facts"] = {};
  if (
    row.neighborhood !== null &&
    !UNKNOWN_NEIGHBORHOOD.test(row.neighborhood)
  ) {
    facts.neighborhood = { value: row.neighborhood };
  }
  if (row.city !== null) facts.city = { value: row.city };

  const numbers: [string, number | undefined][] = [
    ["bedrooms", toNumber(row.bedrooms)],
    ["bathrooms", toNumber(row.bathrooms)],
    ["sizeSqm", toNumber(row.size_sqm)],
  ];
  for (const [key, value] of numbers) {
    if (value !== undefined) facts[key] = { value };
  }

  if (row.furnished !== null) facts.furnished = { value: row.furnished };
  if (row.pet_friendly !== null)
    facts.petFriendly = { value: row.pet_friendly };
  if (row.description !== null) facts.description = { value: row.description };
  return facts;
}

/**
 * One canonical search row to one discovery result.
 *
 * Unknown stays unknown: a row without a price has no `price`, and a row without both coordinates
 * has no `location` — it still appears in the list, it just cannot be a pin. Storage paths are kept
 * as paths; turning them into URLs is a resolver's job, not this mapper's.
 */
export function searchRentalToResult(
  row: SearchRentalRow,
  options: { recordVersion?: string | Date; media?: Media[] },
): DiscoveryResult {
  const ref: RecordRef = { provider: "mde", kind: "rental", recordId: row.id };
  // The row's own updated_at is the real version; a caller may override it, but nothing may
  // substitute a fetch time or a constant.
  ref.recordVersion = normalizeRecordVersion(
    options.recordVersion ?? row.updated_at,
  );

  const result: DiscoveryResult = {
    ref,
    title: row.title,
    media: options.media ?? [],
    facts: rentalFacts(row),
    // Advertise `source` only when there is somewhere to go.
    actions:
      row.source_url !== null
        ? ["details", "compare", "save", "source"]
        : ["details", "compare", "save"],
  };

  const amount = toNumber(row.price_monthly);
  if (amount !== undefined && row.currency !== null) {
    result.price = {
      value: { amount, currency: row.currency, period: "month" },
    };
  }

  // The row is both-or-neither; a single coordinate is absent rather than (0,0). It also carries
  // no accuracy metadata, so the pin is `unknown`, never `exact`.
  const lat = toNumber(row.latitude);
  const lng = toNumber(row.longitude);
  if (lat !== undefined && lng !== undefined) {
    result.location = { value: { lat, lng, precision: "unknown" } };
  }

  if (row.image_paths.length > 0) result.imagePaths = row.image_paths;
  if (row.source_url !== null) result.sourceUrl = row.source_url;
  if (row.amenities !== null && row.amenities.length > 0) {
    // Kept as a list; a joined string cannot be split back reliably.
    result.amenities = row.amenities;
  }

  // The mapper's output is validated too: a mapped result cannot violate its own contract.
  return DiscoveryResultSchema.parse(result);
}
