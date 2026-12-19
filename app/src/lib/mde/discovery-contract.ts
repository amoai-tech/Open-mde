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
 * returns `neighborhood`/`city` as text, `image_paths` as storage references, and `updated_at`
 * on the current RPC (optional during migration rollout).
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
const hasControlCharacters = (value: string) =>
  Array.from(value).some((char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127;
  });

/** HTTPS navigation/media syntax only; this is not authorization or an SSRF-safe fetch policy. */
const httpsUrl = z.string().refine((value) => {
  try {
    if (!/^https:\/\//i.test(value) || /[\s\\]/.test(value)) return false;
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}, "must be an https URL with no embedded credentials");

/**
 * One canonical form for a version, whichever access path produced it.
 *
 * PostgREST returns `2026-12-02T17:00:00.123456+00:00`, node-postgres returns a `Date`, and the same
 * moment can arrive with either offset. All three become the same UTC ISO string, so two versions
 * can be compared. A value that is not a timestamp (an ETag, `v1`) is kept verbatim.
 */
const ISO_WITH_PARTS =
  /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/** `...T17:00:00.000Z` and `...T17:00:00Z` are the same moment and must compare equal. */
const stripZeroFraction = (value: string) =>
  value.replace(/(\.\d*?)0+Z$/, "$1Z").replace(/\.Z$/, "Z");

export function normalizeRecordVersion(value: string | Date): string {
  // A Date carries milliseconds only; it is the caller's own value, kept as it is.
  if (value instanceof Date) return stripZeroFraction(value.toISOString());
  const parts = ISO_WITH_PARTS.exec(value);
  if (parts === null) return value;
  const [, base, fraction = "", offset] = parts;
  if (offset === "Z") return stripZeroFraction(value);
  // Convert the offset to UTC, then re-attach the original fractional seconds so a microsecond
  // timestamp is not silently truncated to milliseconds.
  const utc = new Date(`${base}${fraction}${offset}`);
  if (Number.isNaN(utc.getTime())) return value;
  const iso = utc.toISOString();
  return stripZeroFraction(`${iso.slice(0, 19)}${fraction}Z`);
}

const recordVersion = z
  .union([z.string(), z.date()])
  .transform(normalizeRecordVersion)
  .refine((value) => value.trim().length > 0, "must not be empty");

const HTTPS_ONLY = httpsUrl;

// PostgreSQL accepts every UUID bit pattern. Opaque provider IDs may be case-sensitive.
const rentalId = z.guid().toLowerCase();
export function canonicalRecordId(ref: {
  provider: string;
  kind: string;
  recordId: string;
}): string {
  return ref.provider === "mde" && ref.kind === "rental"
    ? ref.recordId.toLowerCase()
    : ref.recordId;
}

export const RecordRefSchema = z
  .object({
    provider: z.enum(RECORD_PROVIDERS),
    kind: z.enum(RECORD_KINDS),
    /** Stable within provider + kind. Never an array index and never a display position. */
    recordId: nonEmpty
      .max(512)
      .refine((id) => !hasControlCharacters(id), "invalid record identity"),
    /**
     * The record's own version, when the source can supply one. Optional, because inventing one is
     * worse than having none: a fetch time makes the same listing a new record on every search,
     * and a constant hides real changes. Older `search_rentals` revisions may omit `updated_at`.
     *
     * Absent means "this source cannot tell you whether the record changed". Identity is still
     * provider + kind + id; only change detection and "changed while open" warnings are unavailable.
     */
    recordVersion: recordVersion.optional(),
  })
  .strict()
  .superRefine((ref, ctx) => {
    if (
      ref.provider === "mde" &&
      ref.kind === "rental" &&
      !rentalId.safeParse(ref.recordId).success
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["recordId"],
        message: "MDE rental identity must be a UUID",
      });
    }
  })
  .transform((ref) => ({ ...ref, recordId: canonicalRecordId(ref) }));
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
  .regex(/^[A-Z]{3}$/, "currency must be three uppercase letters");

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

// A storage reference is an opaque relative object key, not a URL or a filesystem path.
// Authorization against the listing and actor still belongs to the server resolver (SAN-1768).
const imagePath = z
  .string()
  .min(1)
  .max(1024)
  .refine(
    (path) =>
      path === path.trim() &&
      !/[\\:%?#]/.test(path) &&
      !hasControlCharacters(path) &&
      path
        .split("/")
        .every((part) => part !== "" && part !== "." && part !== ".."),
    "invalid private storage reference",
  );

const textLimits = {
  title: 300,
  neighborhood: 500,
  city: 500,
  description: 500,
} as const;
const previewTextField = z.enum([
  "title",
  "neighborhood",
  "city",
  "description",
]);
export const DiscoveryResultSchema = z
  .object({
    ref: RecordRefSchema,
    title: nonEmpty.max(textLimits.title),
    truncatedFields: z.array(previewTextField).max(4).optional(),
    media: z.array(MediaSchema).max(20),
    /**
     * Storage references from a **private** bucket (`listing-photos`). They are not URLs and must
     * never be rendered directly; a resolver turns them into signed URLs (SAN-1768).
     */
    imagePaths: z.array(imagePath).max(50).optional(),
    /** Full source-recorded photo count, not a count of authorized or loadable images. */
    photoCount: z.number().int().nonnegative().optional(),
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
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.photoCount !== undefined &&
      value.photoCount < (value.imagePaths?.length ?? 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["photoCount"],
        message: "photoCount cannot be smaller than the preview",
      });
    }
    // A `source` button with nowhere to go is a dead control.
    if (value.actions.includes("source") && value.sourceUrl === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "the source action requires sourceUrl",
        path: ["actions"],
      });
    }
  });
export type DiscoveryResult = z.infer<typeof DiscoveryResultSchema>;

const DiscoveryResultsSchema = z.array(DiscoveryResultSchema).max(100);

/** Internal helper: individual records have already passed DiscoveryResultsSchema. */
function deduplicateValidatedResults(
  results: DiscoveryResult[],
): DiscoveryResult[] {
  const identities = new Set<string>();
  return results.filter(({ ref }) => {
    const identity = JSON.stringify([
      ref.provider,
      ref.kind,
      canonicalRecordId(ref),
    ]);
    if (identities.has(identity)) return false;
    identities.add(identity);
    return true;
  });
}

/** Validate every record before keeping the first occurrence of each canonical identity.
 * Producers may use this boundary independently; malformed records throw a Zod error.
 */
export function deduplicateDiscoveryResults(input: unknown): DiscoveryResult[] {
  return deduplicateValidatedResults(DiscoveryResultsSchema.parse(input));
}

const paginationFields = {
  returned: z.number().int().min(0).max(50),
  limit: z.number().int().min(1).max(50),
  truncated: z.boolean(),
  mayHaveMore: z.boolean(),
};

const paginationSchemaBase = z.object(paginationFields).strict();
function consistentCounts(p: z.infer<typeof paginationSchemaBase>) {
  return (
    p.returned <= p.limit &&
    (p.mayHaveMore || (!p.truncated && p.returned < p.limit))
  );
}
const paginationSchema = paginationSchemaBase.refine(
  consistentCounts,
  "Inconsistent rental search count",
);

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
    results: DiscoveryResultsSchema,
    /** Global count only when known. Bounded tool pages carry source counts separately. */
    total: z.number().int().nonnegative().nullable(),
    pagination: paginationSchema.optional(),
    appliedFilters: z.record(z.string(), z.unknown()),
    /** A newer request is in flight; the results on screen are the last safe ones. */
    stale: z.boolean(),
    asOf: z.string().datetime({ offset: true }),
  })
  .strict()
  // Every individual result has passed its schema; deduplicate before checking the
  // page-level count invariant. Keep upstream total unchanged: a single page cannot
  // establish the total number of distinct records across all pages.
  .transform((value) => ({
    ...value,
    results: deduplicateValidatedResults(value.results),
  }))
  .superRefine((value, ctx) => {
    // A page cannot report fewer totals than the results it actually carries.
    if (value.total === null && !value.pagination) {
      ctx.addIssue({
        code: "custom",
        path: ["pagination"],
        message: "Unknown totals require page metadata",
      });
    }
    if (value.pagination && value.pagination.returned < value.results.length) {
      ctx.addIssue({
        code: "custom",
        path: ["pagination", "returned"],
        message: "Source count cannot be smaller than unique results",
      });
    }
    if (value.total !== null && value.total < value.results.length) {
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

function checkPageSize(input: unknown): void {
  let size = 0;
  try {
    // Bytes, not characters: one emoji is four UTF-8 bytes and one JS code unit pair.
    size = new TextEncoder().encode(JSON.stringify(input) ?? "").length;
  } catch {
    throw new Error("discovery page is not serialisable");
  }
  if (size > MAX_PAGE_BYTES) {
    throw new Error(`discovery page is too large: ${size} bytes`);
  }
}
export function parseDiscoveryPage(input: unknown): DiscoveryPage {
  checkPageSize(input);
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
  input: unknown,
  latestIssued?: Pick<DiscoveryPage, "searchGeneration" | "requestSeq">,
): DiscoveryPage {
  // Validate even typed/forwarded payloads before they enter rendered state.
  const next = parseDiscoveryPage(input);
  if (
    latestIssued &&
    (next.searchGeneration !== latestIssued.searchGeneration ||
      next.requestSeq !== latestIssued.requestSeq)
  ) {
    if (accepted) return accepted;
    throw new Error("Superseded discovery request");
  }
  if (!accepted) return next;
  // A new search always wins: its sequence restarts, so the generation is compared first.
  if (next.searchGeneration !== accepted.searchGeneration) {
    return next.searchGeneration > accepted.searchGeneration ? next : accepted;
  }
  if (next.requestSeq <= accepted.requestSeq) return accepted;
  // Identical revisions retain results but refresh metadata and the request watermark.
  if (next.resultRevision === accepted.resultRevision) {
    return parseDiscoveryPage({ ...next, results: accepted.results });
  }
  return next;
}

/**
 * One row of `mde_private.search_rentals(...)`, exactly as Postgres returns it: numerics arrive as
 * strings, and `image_paths` is a text array of storage paths.
 */
const numeric = z.union([z.number(), z.string()]);

export const SearchRentalRowSchema = z.object({
  id: rentalId,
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
  image_paths: z
    .array(z.string())
    .nullable()
    .transform((paths) => paths ?? []),
  /**
   * Maintained by the `apartments_updated_at` trigger. Optional so a row from the previous
   * function (which did not return it) still maps while the migration rolls out.
   */
  updated_at: z.string().nullish(),
});
export type SearchRentalRow = z.infer<typeof SearchRentalRowSchema>;

/** A placeholder the importer writes when it does not know the area. It is not a neighborhood. */
const UNKNOWN_NEIGHBORHOOD = /^location pending/i;

const toNumber = (value: number | string | null): number | undefined => {
  if (value === null) return undefined;
  // PostgreSQL numerics are decimal, not JavaScript hex/binary/octal literals.
  if (
    typeof value === "string" &&
    !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())
  )
    return undefined;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

/** Bound text by the schema's UTF-16 length limit without splitting a surrogate pair. */
function boundedText(value: string, limit: number): string {
  return value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, "");
}

/** No identifiers, field values, coordinates, URLs or storage paths leave this diagnostic. */
export type RentalMappingDiagnostics = Partial<
  Record<
    | "invalidPrice"
    | "invalidLocation"
    | "invalidDimensions"
    | "invalidImagePaths"
    | "invalidMedia"
    | "invalidSourceUrl",
    number
  >
>;
function emitDiagnostics(
  counts: RentalMappingDiagnostics,
  onDiagnostic?: (counts: RentalMappingDiagnostics) => void,
) {
  if (!Object.keys(counts).length) return;
  if (onDiagnostic) onDiagnostic(counts);
  else console.warn("mde.discovery.invalid_fields", counts);
}

type ReportInvalid = (
  field: keyof RentalMappingDiagnostics,
  count?: number,
) => void;

/** The facts a rental row contributes, each present only when the row actually has it. */
function rentalFacts(
  row: SearchRentalRow,
  report: ReportInvalid,
): DiscoveryResult["facts"] {
  const facts: DiscoveryResult["facts"] = {};
  if (
    row.neighborhood !== null &&
    row.neighborhood.trim() !== "" &&
    !UNKNOWN_NEIGHBORHOOD.test(row.neighborhood.trim())
  ) {
    facts.neighborhood = {
      value: boundedText(row.neighborhood.trim(), textLimits.neighborhood),
    };
  }
  if (row.city !== null && row.city.trim() !== "")
    facts.city = { value: boundedText(row.city.trim(), textLimits.city) };

  const numbers = [
    ["bedrooms", row.bedrooms],
    ["bathrooms", row.bathrooms],
    ["sizeSqm", row.size_sqm],
  ] as const;
  for (const [key, raw] of numbers) {
    if (raw === null) continue;
    const value = toNumber(raw);
    if (value !== undefined && value >= 0) facts[key] = { value };
    else report("invalidDimensions");
  }

  if (row.furnished !== null) facts.furnished = { value: row.furnished };
  if (row.pet_friendly !== null)
    facts.petFriendly = { value: row.pet_friendly };
  if (row.description !== null) {
    // A long description must not reject the listing; keep a summary.
    facts.description = {
      value: boundedText(row.description, textLimits.description),
    };
  }
  return facts;
}

/** The row's link, only when it is an https destination worth opening. */
function rentalSourceUrl(
  row: SearchRentalRow,
  report: ReportInvalid,
): string | undefined {
  if (row.source_url === null) return undefined;
  if (
    row.source_url.length <= 2048 &&
    HTTPS_ONLY.safeParse(row.source_url).success
  )
    return row.source_url;
  report("invalidSourceUrl");
  return undefined;
}

/** Price and currency arrive together; a half price is not representable. */
function rentalPrice(
  row: SearchRentalRow,
  report: ReportInvalid,
): Price | undefined {
  if (row.price_monthly === null) return undefined;
  const amount = toNumber(row.price_monthly);
  if (amount === undefined || row.currency === null) {
    report("invalidPrice");
    return undefined;
  }
  const parsed = PriceSchema.safeParse({
    amount,
    currency: row.currency,
    period: "month",
  });
  if (parsed.success) return parsed.data;
  report("invalidPrice");
  return undefined;
}

/** Both coordinates or neither; the row carries no accuracy, so the pin is never `exact`. */
function rentalLocation(
  row: SearchRentalRow,
  report: ReportInvalid,
): GeoPoint | undefined {
  const lat = toNumber(row.latitude);
  const lng = toNumber(row.longitude);
  // Missing coordinates are unknown; malformed supplied coordinates are invalid.
  if (
    (row.latitude !== null && (lat === undefined || Math.abs(lat) > 90)) ||
    (row.longitude !== null && (lng === undefined || Math.abs(lng) > 180))
  ) {
    report("invalidLocation");
    return undefined;
  }
  if (lat === undefined || lng === undefined) return undefined;
  const parsed = GeoPointSchema.safeParse({ lat, lng, precision: "unknown" });
  if (parsed.success) return parsed.data;
  report("invalidLocation");
  return undefined;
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
  options: {
    recordVersion?: string | Date;
    media?: Media[];
    /** Server adapter can route this bounded, value-free event to its existing telemetry. */
    onDiagnostic?: (diagnostics: RentalMappingDiagnostics) => void;
  },
): DiscoveryResult {
  const ref: RecordRef = { provider: "mde", kind: "rental", recordId: row.id };
  // Only a version the caller or the row actually has; never a fetch time or a constant.
  const version = options.recordVersion ?? row.updated_at;
  if (version != null) ref.recordVersion = normalizeRecordVersion(version);

  const diagnostics: RentalMappingDiagnostics = {};
  const report: ReportInvalid = (field, count = 1) => {
    diagnostics[field] = (diagnostics[field] ?? 0) + count;
  };
  const sourceUrl = rentalSourceUrl(row, report);
  const price = rentalPrice(row, report);
  const location = rentalLocation(row, report);
  const media: Media[] = [];
  for (const item of options.media ?? []) {
    const parsed = MediaSchema.safeParse(item);
    if (!parsed.success) report("invalidMedia");
    else if (media.length < 20) media.push(parsed.data);
  }
  const result: DiscoveryResult = {
    ref,
    title: boundedText(row.title, textLimits.title),
    media,
    photoCount: row.image_paths.filter((path) => path.trim() !== "").length,
    facts: rentalFacts(row, report),
    actions:
      sourceUrl !== undefined
        ? ["details", "compare", "save", "source"]
        : ["details", "compare", "save"],
  };

  if (price !== undefined) result.price = { value: price };
  if (location !== undefined) result.location = { value: location };
  const imagePaths = row.image_paths.filter(
    (path) => imagePath.safeParse(path).success,
  );
  const invalidPathCount = row.image_paths.length - imagePaths.length;
  if (invalidPathCount > 0) report("invalidImagePaths", invalidPathCount);
  const previewPaths = imagePaths.slice(0, 50);
  if (previewPaths.length > 0) result.imagePaths = previewPaths;
  if (sourceUrl !== undefined) result.sourceUrl = sourceUrl;
  if (row.amenities !== null) {
    const amenities = row.amenities
      .map((item) => item.trim())
      .filter((item) => item !== "")
      .slice(0, 50);
    if (amenities.length > 0) result.amenities = amenities;
  }
  const truncatedFields = previewTextField.options.filter((key) => {
    const value = row[key];
    if (value === null) return false;
    const text =
      key === "city" || key === "neighborhood" ? value.trim() : value;
    return text.length > textLimits[key];
  });
  if (truncatedFields.length) result.truncatedFields = truncatedFields;
  const mapped = DiscoveryResultSchema.parse(result);
  emitDiagnostics(diagnostics, options.onDiagnostic);
  return mapped;
}

// Parse only the fields used by discovery. Mastra owns the full envelope and
// runs in a separate workspace. Never bundle its server dependencies here.
const rentalPreview = SearchRentalRowSchema.pick({
  title: true,
  neighborhood: true,
  city: true,
  bedrooms: true,
  bathrooms: true,
  furnished: true,
  currency: true,
}).extend({
  listingId: SearchRentalRowSchema.shape.id,
  ref: RecordRefSchema,
  contentTrust: z.literal("untrusted_listing_content"),
  amenities: z.array(nonEmpty).max(100),
  amenitiesTruncated: z.boolean(),
  photoCount: z.number().int().nonnegative(),
  updatedAt: z.iso.datetime({ offset: true }).nullable(),
  sizeSqm: numeric.nullable(),
  priceMonthly: numeric.nullable(),
  petFriendly: z.boolean().nullable(),
  sourceUrl: z.string().nullable(),
  location: z
    .object({
      latitude: numeric,
      longitude: numeric,
      accuracy: z.literal("unknown"),
    })
    .nullable(),
});
const rentalPreviewPage = z.object({
  listings: z.array(rentalPreview).max(50),
  ...paginationFields,
  filters: z
    .object({
      neighborhoodSlug: nonEmpty.max(200).nullable(),
      maxMonthly: z
        .number()
        .nonnegative()
        .max(1_000_000_000_000_000)
        .nullable(),
      currency: MONEY_CURRENCIES,
      minBedrooms: z.number().int().min(0).max(50).nullable(),
      furnished: z.boolean().nullable(),
    })
    .strict(),
});

type PreviewOptions = {
  onDiagnostic?: (counts: RentalMappingDiagnostics) => void;
};

/** Keep source pagination separate from deduplicated results. */
export function rentalSearchResults(
  input: unknown,
  options: PreviewOptions = {},
) {
  checkPageSize(input);
  const output = rentalPreviewPage.parse(input);
  if (output.returned !== output.listings.length || !consistentCounts(output))
    throw new Error("Inconsistent rental search count");
  // Count malformed fields across all source rows before identity deduplication.
  const counts: RentalMappingDiagnostics = {};
  const collect = (event: RentalMappingDiagnostics) => {
    for (const field of Object.keys(
      event,
    ) as (keyof RentalMappingDiagnostics)[]) {
      counts[field] = (counts[field] ?? 0) + (event[field] ?? 0);
    }
  };
  const results = output.listings.map((item) => {
    if (
      item.ref.provider !== "mde" ||
      item.ref.kind !== "rental" ||
      item.ref.recordId !== item.listingId ||
      item.contentTrust !== "untrusted_listing_content"
    )
      throw new Error("Inconsistent rental search identity");
    const row = SearchRentalRowSchema.parse({
      ...item,
      id: item.listingId,
      description: null,
      size_sqm: item.sizeSqm,
      price_monthly: item.priceMonthly,
      pet_friendly: item.petFriendly,
      latitude: item.location?.latitude ?? null,
      longitude: item.location?.longitude ?? null,
      source_url: item.sourceUrl,
      image_paths: [],
      updated_at: item.updatedAt,
    });
    const result = searchRentalToResult(row, { onDiagnostic: collect });
    result.photoCount = item.photoCount;
    if (item.amenitiesTruncated || item.amenities.length > 50)
      result.facts.amenitiesTruncated = { value: true };
    return result;
  });
  const unique = deduplicateDiscoveryResults(results);
  emitDiagnostics(counts, options.onDiagnostic);
  const { returned, limit, truncated, mayHaveMore } = output;
  return {
    results: unique,
    returned,
    limit,
    truncated,
    mayHaveMore,
    appliedFilters: output.filters,
  };
}

/** Use request metadata from the workspace, never from an untrusted tool response. */
export function rentalSearchPage(
  input: unknown,
  context: Pick<
    DiscoveryPage,
    "searchGeneration" | "requestSeq" | "resultRevision" | "asOf"
  >,
  options: PreviewOptions = {},
): DiscoveryPage {
  const { results, appliedFilters, ...pagination } = rentalSearchResults(
    input,
    options,
  );
  return parseDiscoveryPage({
    ...context,
    results,
    appliedFilters,
    pagination,
    total: null,
    stale: false,
  });
}
