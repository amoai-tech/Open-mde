/**
 * The four MDE rental tools, as validated service operations.
 *
 * These are not Mastra objects: each one is a plain async function with a Zod input schema and a Zod
 * output schema, so the same deterministic code serves a model tool, a same-origin button and a
 * test. `agent-mastra/src/mastra/mde-tools.ts` is the thin `createTool` wrapper.
 *
 * Rules this module keeps:
 * - Inputs are the model's only lever. There is no actor, role, profile id or token field, and the
 *   schemas are strict so an extra `actorToken` is refused rather than ignored.
 * - The database owns the viewing transaction and the idempotency receipt. Nothing here retries a
 *   write, invents a status or claims availability.
 * - Numbers arrive from PostgreSQL as text. They are parsed and range-checked here; a value that
 *   cannot be parsed stays `null` (unknown) instead of becoming `0` or `NaN`.
 * - Unknown values stay unknown: no price without a currency, no half a coordinate pair, no
 *   timestamp invented from a fetch time.
 * - Errors are the fixed `RentalError` envelope from `db.ts`; no SQL, DSN or driver text escapes.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  type MyViewingRow,
  type RentalDatabase,
  RentalError,
  type SearchRentalRow,
  toRentalError,
} from "./db";
import type { ActorAuthority } from "./token";

const SHOWING_STATUSES = [
  "requested",
  "confirmed",
  "completed",
  "cancelled",
] as const;
const LEAD_STATUSES = [
  "new",
  "contacted",
  "qualified",
  "converted",
  "closed",
  "cancelled",
] as const;

const nonEmpty = z.string().trim().min(1);
const currencyCode = z.string().regex(/^[A-Z]{3}$/);
const isoDateTime = z.iso.datetime({ offset: true });
/** A private storage path is not a URL, and an https URL with credentials is not renderable. */
const httpsUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}, "must be an https URL with no embedded credentials");

/* -------------------------------------------------------------------------- */
/* Inputs                                                                      */
/* -------------------------------------------------------------------------- */

export const SearchRentalsInputSchema = z
  .object({
    /** Canonical neighborhood slug, e.g. `laureles`. Omit to search every area. */
    neighborhoodSlug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(200)
      .describe("Canonical MDE neighborhood slug, for example laureles.")
      .optional(),
    /** Monthly budget ceiling. It is a hard filter only for `currency`. */
    maxMonthly: z
      .number()
      .finite()
      .nonnegative()
      .max(1_000_000_000_000_000)
      .describe(
        "The person's stated monthly budget as a number. Always pass it when they state one; omitting it returns listings above their budget.",
      )
      .optional(),
    currency: currencyCode
      .describe(
        "ISO 4217 code of the stated budget. MDE Medellín prices are COP, so a COP budget is COP.",
      )
      .default("COP"),
    minBedrooms: z.number().int().min(0).max(50).optional(),
    furnished: z.boolean().optional(),
    limit: z.number().int().min(1).max(50).default(20),
  })
  .strict();
export type SearchRentalsInput = z.infer<typeof SearchRentalsInputSchema>;

export const GetRentalDetailsInputSchema = z
  .object({ listingId: z.uuid() })
  .strict();
export type GetRentalDetailsInput = z.infer<typeof GetRentalDetailsInputSchema>;

export const RequestViewingInputSchema = z
  .object({
    listingId: z.uuid(),
    /** A requested slot with an explicit offset. It is not confirmed availability. */
    scheduledAt: isoDateTime,
    renterNotes: z.string().trim().max(2000).nullable().optional(),
    /**
     * Idempotency key for this confirmed intent. Reusing it replays the committed receipt; a new
     * intent needs a new key. The database owns the conflict check.
     */
    requestKey: z.string().trim().min(1).max(200),
  })
  .strict();
export type RequestViewingInput = z.infer<typeof RequestViewingInputSchema>;

export const ListMyViewingsInputSchema = z
  .object({
    limit: z.number().int().min(1).max(50).default(20),
    beforeAt: isoDateTime.nullable().optional(),
    beforeId: z.uuid().nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      (value.beforeAt !== null && value.beforeAt !== undefined) !==
      (value.beforeId !== null && value.beforeId !== undefined)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "beforeAt and beforeId are both required for a page cursor",
        path: ["beforeAt"],
      });
    }
  });
export type ListMyViewingsInput = z.infer<typeof ListMyViewingsInputSchema>;

/* -------------------------------------------------------------------------- */
/* Outputs                                                                     */
/* -------------------------------------------------------------------------- */

/** Stable identity of one MDE rental, independent of display position. */
export const RentalRefSchema = z
  .object({
    provider: z.literal("mde"),
    kind: z.literal("rental"),
    recordId: z.uuid(),
  })
  .strict();

export const RentalListingSchema = z
  .object({
    listingId: z.uuid(),
    ref: RentalRefSchema,
    /** The database has no title length; truncate rather than fail a real listing. */
    title: z.string().max(1000),
    description: z.string().max(20_000).nullable(),
    neighborhood: z.string().max(200).nullable(),
    city: z.string().max(200).nullable(),
    bedrooms: z.number().int().min(0).nullable(),
    bathrooms: z.number().min(0).nullable(),
    sizeSqm: z.number().min(0).nullable(),
    furnished: z.boolean().nullable(),
    priceMonthly: z.number().nonnegative().nullable(),
    currency: currencyCode.nullable(),
    amenities: z.array(nonEmpty).max(100),
    petFriendly: z.boolean().nullable(),
    /**
     * Both coordinates or none. The row carries no accuracy, so `accuracy` is always `unknown`:
     * the model must not present these as a verified exact pin.
     */
    location: z
      .object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        accuracy: z.literal("unknown"),
      })
      .strict()
      .nullable(),
    sourceUrl: httpsUrl.nullable(),
    /**
     * How many trusted photos the listing has. The private `listing-photos` object keys never leave
     * the server: only an authorized media resolver may turn them into signed URLs.
     */
    photoCount: z.number().int().min(0).max(50),
    updatedAt: isoDateTime.nullable(),
  })
  .strict();
export type RentalListing = z.infer<typeof RentalListingSchema>;

export const SearchRentalsOutputSchema = z
  .object({
    listings: z.array(RentalListingSchema).max(50),
    /** The number of rows on this page. `search_rentals` has no total, so this is not one. */
    returned: z.number().int().min(0).max(50),
    limit: z.number().int().min(1).max(50),
    filters: z
      .object({
        neighborhoodSlug: z.string().nullable(),
        maxMonthly: z.number().nullable(),
        currency: currencyCode,
        minBedrooms: z.number().int().nullable(),
        furnished: z.boolean().nullable(),
      })
      .strict(),
  })
  .strict();
export type SearchRentalsOutput = z.infer<typeof SearchRentalsOutputSchema>;

export const GetRentalDetailsOutputSchema = z
  .object({
    found: z.boolean(),
    listing: RentalListingSchema.nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.found !== (value.listing !== null)) {
      ctx.addIssue({
        code: "custom",
        message: "found must agree with whether a listing is present",
        path: ["found"],
      });
    }
  });
export type GetRentalDetailsOutput = z.infer<
  typeof GetRentalDetailsOutputSchema
>;

export const ViewingReceiptSchema = z
  .object({
    leadId: z.uuid(),
    showingId: z.uuid(),
    listingId: z.uuid(),
    scheduledAt: isoDateTime,
    /** The persisted showing status. `requested` is not a confirmation. */
    status: z.enum(SHOWING_STATUSES),
    /** True when this call returned an existing receipt for the same key and payload. */
    idempotentReplay: z.boolean(),
  })
  .strict();
export type ViewingReceipt = z.infer<typeof ViewingReceiptSchema>;

export const ViewingSummarySchema = z
  .object({
    viewingId: z.uuid(),
    listingId: z.uuid(),
    scheduledAt: isoDateTime,
    showingStatus: z.enum(SHOWING_STATUSES),
    leadStatus: z.enum(LEAD_STATUSES),
    requestedAt: isoDateTime,
  })
  .strict();
export type ViewingSummary = z.infer<typeof ViewingSummarySchema>;

export const ListMyViewingsOutputSchema = z
  .object({
    viewings: z.array(ViewingSummarySchema).max(50),
    /** Null when this page is not full; otherwise the cursor for the next older page. */
    nextCursor: z
      .object({ beforeAt: isoDateTime, beforeId: z.uuid() })
      .strict()
      .nullable(),
  })
  .strict();
export type ListMyViewingsOutput = z.infer<typeof ListMyViewingsOutputSchema>;

/* -------------------------------------------------------------------------- */
/* Row mapping                                                                 */
/* -------------------------------------------------------------------------- */

/** `null` for anything the database did not supply or that is not a finite number. */
function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text === "") return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function toInteger(value: unknown): number | null {
  const parsed = toNumber(value);
  return parsed !== null && Number.isInteger(parsed) ? parsed : null;
}

function toLocation(
  latitude: unknown,
  longitude: unknown,
): RentalListing["location"] {
  const lat = toNumber(latitude);
  const lng = toNumber(longitude);
  // A half pair is not a place, and an out-of-range value is not a coordinate.
  if (lat === null || lng === null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  // The inventory has no verified precision, so a coordinate is never presented as exact.
  return { latitude: lat, longitude: lng, accuracy: "unknown" as const };
}

function toSourceUrl(value: string | null): string | null {
  if (value === null) return null;
  return httpsUrl.safeParse(value).success ? value : null;
}

/** A count only: the private storage keys stay server-side until a resolver signs them. */
const MAX_PHOTOS = 50;
function toPhotoCount(value: string[] | null): number {
  if (!Array.isArray(value)) return 0;
  return value
    .filter(
      (path): path is string => typeof path === "string" && path.trim() !== "",
    )
    .slice(0, MAX_PHOTOS).length;
}

function toAmenities(value: string[] | null): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is string => typeof item === "string" && item.trim() !== "",
    )
    .slice(0, 100);
}

/**
 * One database row to one listing.
 *
 * Price and currency travel together: a price with no usable currency is not money, so both become
 * null. An invalid `source_url` is dropped rather than handed to a renderer. A numeric value that
 * cannot be parsed becomes null (unknown) instead of 0. Throws a Zod error only when the row itself
 * is structurally impossible (e.g. no id or no title), which the caller reports as UNAVAILABLE.
 */
export function mapRentalRow(row: SearchRentalRow): RentalListing {
  // The canonical apartments.title is NOT NULL; a malformed RPC result is an outage, not a nullable listing.
  if (typeof row.title !== "string") throw new RentalError("UNAVAILABLE");
  const price = toNumber(row.price_monthly);
  const currency =
    row.currency !== null && currencyCode.safeParse(row.currency).success
      ? row.currency
      : null;
  const listing = {
    listingId: row.id,
    ref: {
      provider: "mde" as const,
      kind: "rental" as const,
      recordId: row.id,
    },
    title: row.title.slice(0, 1000),
    description:
      row.description === null ? null : row.description.slice(0, 20_000),
    neighborhood: row.neighborhood?.slice(0, 200) ?? null,
    city: row.city?.slice(0, 200) ?? null,
    bedrooms: toInteger(row.bedrooms),
    bathrooms: toNumber(row.bathrooms),
    sizeSqm: toNumber(row.size_sqm),
    furnished: row.furnished,
    priceMonthly: price === null || currency === null ? null : price,
    currency: price === null ? null : currency,
    amenities: toAmenities(row.amenities),
    petFriendly: row.pet_friendly,
    location: toLocation(row.latitude, row.longitude),
    sourceUrl: toSourceUrl(row.source_url),
    photoCount: toPhotoCount(row.image_paths),
    updatedAt: row.updated_at ?? null,
  };
  return RentalListingSchema.parse(listing);
}

const RawViewingReceiptSchema = z
  .object({
    lead_id: z.uuid(),
    showing_id: z.uuid(),
    apartment_id: z.uuid(),
    scheduled_at: isoDateTime,
    status: z.enum(SHOWING_STATUSES),
    idempotent_replay: z.boolean(),
  })
  .strict();

/**
 * Validate the `jsonb` receipt before anyone sees it.
 *
 * A malformed receipt arrives after a write that may have committed, so the caller is told the
 * outcome is unknown and to retry with the same key. It is never silently reported as a failure.
 */
export function mapViewingReceipt(raw: unknown): ViewingReceipt {
  const parsed = RawViewingReceiptSchema.safeParse(raw);
  if (!parsed.success) throw new RentalError("OUTCOME_UNKNOWN");
  return ViewingReceiptSchema.parse({
    leadId: parsed.data.lead_id,
    showingId: parsed.data.showing_id,
    listingId: parsed.data.apartment_id,
    scheduledAt: parsed.data.scheduled_at,
    status: parsed.data.status,
    idempotentReplay: parsed.data.idempotent_replay,
  });
}

const RawMyViewingSchema = z
  .object({
    viewing_id: z.uuid(),
    apartment_id: z.uuid(),
    scheduled_at: isoDateTime,
    showing_status: z.enum(SHOWING_STATUSES),
    lead_status: z.enum(LEAD_STATUSES),
    requested_at: isoDateTime,
  })
  .strict();

export function mapMyViewingRow(row: MyViewingRow): ViewingSummary {
  const parsed = RawMyViewingSchema.safeParse(row);
  if (!parsed.success) throw new RentalError("UNAVAILABLE");
  return ViewingSummarySchema.parse({
    viewingId: parsed.data.viewing_id,
    listingId: parsed.data.apartment_id,
    scheduledAt: parsed.data.scheduled_at,
    showingStatus: parsed.data.showing_status,
    leadStatus: parsed.data.lead_status,
    requestedAt: parsed.data.requested_at,
  });
}

/* -------------------------------------------------------------------------- */
/* Service                                                                     */
/* -------------------------------------------------------------------------- */

export type RentalTools = {
  searchRentals(input: unknown): Promise<SearchRentalsOutput>;
  getRentalDetails(input: unknown): Promise<GetRentalDetailsOutput>;
  requestViewing(input: unknown): Promise<ViewingReceipt>;
  listMyViewings(input: unknown): Promise<ListMyViewingsOutput>;
};

/** A trusted server checks a specific approved operation, independently of actor identity.
 * No consent flag, actor ID or token is accepted from the model. Implementations must bind
 * the approved native actor and exact normalized payload to a durable operation receipt.
 */
export interface ViewingConsentAuthority {
  allowsViewing(
    operation: Readonly<{
      actorToken: string;
      listingId: string;
      scheduledAt: string;
      renterNotes: string | null;
      requestKey: string;
    }>,
  ): Promise<boolean>;
}

export type RentalToolDependencies = {
  database: RentalDatabase;
  /** Server-owned. Never constructed from tool input. */
  actorAuthority: ActorAuthority;
  /** Missing consent authority always denies private writes. */
  viewingConsent?: ViewingConsentAuthority;
};

function parseInput<S extends z.ZodType>(
  schema: S,
  value: unknown,
): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new RentalError("INVALID_INPUT");
  return result.data;
}

/**
 * The actor token comes from the server-owned authority, never from the arguments.
 *
 * Any failure — no authority, a rejected verification, an oversized value — is one fixed
 * UNAUTHENTICATED result. The token itself is never logged and never returned.
 */
/** The database's verifier rejects a token above 4096 characters; refuse it here first. */
const MAX_ACTOR_TOKEN_LENGTH = 4096;
async function requireActorToken(authority: ActorAuthority): Promise<string> {
  let token: string | null;
  try {
    token = await authority.tokenForRun();
  } catch (error) {
    // Preserve only a known operational category and a correlation reference.
    // Never log the original error, cause, message or stack: these may contain credentials.
    const category = error instanceof RentalError ? error.code : "UNEXPECTED";
    console.error("MDE actor authority failed", {
      category,
      traceId: randomUUID(),
    });
    token = null;
  }
  if (
    typeof token !== "string" ||
    token.length === 0 ||
    token.length > MAX_ACTOR_TOKEN_LENGTH
  ) {
    throw new RentalError("UNAUTHENTICATED");
  }
  return token;
}

export function createRentalTools({
  database,
  actorAuthority,
  viewingConsent,
}: RentalToolDependencies): RentalTools {
  return {
    async searchRentals(raw) {
      const input = parseInput(SearchRentalsInputSchema, raw);
      try {
        const rows = await database.searchRentals({
          neighborhoodSlug: input.neighborhoodSlug ?? null,
          maxMonthly: input.maxMonthly ?? null,
          currency: input.currency,
          minBedrooms: input.minBedrooms ?? null,
          furnished: input.furnished ?? null,
          limit: input.limit,
        });
        const listings = rows.map(mapRentalRow);
        return SearchRentalsOutputSchema.parse({
          listings,
          returned: listings.length,
          limit: input.limit,
          filters: {
            neighborhoodSlug: input.neighborhoodSlug ?? null,
            maxMonthly: input.maxMonthly ?? null,
            currency: input.currency,
            minBedrooms: input.minBedrooms ?? null,
            furnished: input.furnished ?? null,
          },
        });
      } catch (error) {
        throw toRentalError(error);
      }
    },

    async getRentalDetails(raw) {
      const input = parseInput(GetRentalDetailsInputSchema, raw);
      try {
        const row = await database.getRentalDetails(input.listingId);
        return GetRentalDetailsOutputSchema.parse({
          found: row !== null,
          listing: row === null ? null : mapRentalRow(row),
        });
      } catch (error) {
        throw toRentalError(error);
      }
    },

    async requestViewing(raw) {
      const input = parseInput(RequestViewingInputSchema, raw);
      try {
        const token = await requireActorToken(actorAuthority);
        const operation = Object.freeze({
          actorToken: token,
          listingId: input.listingId,
          scheduledAt: input.scheduledAt,
          // Zod already trimmed it; an empty note is absent, not an empty string.
          renterNotes: input.renterNotes ? input.renterNotes : null,
          requestKey: input.requestKey,
        });
        let consent = false;
        try {
          consent = (await viewingConsent?.allowsViewing(operation)) === true;
        } catch {
          // The check failed before the transaction. Never leak raw approval or token details.
          consent = false;
        }
        if (!consent) throw new RentalError("FORBIDDEN");
        const receipt = await database.requestViewing(operation);
        return mapViewingReceipt(receipt);
      } catch (error) {
        throw toRentalError(error, { write: true });
      }
    },

    async listMyViewings(raw) {
      const input = parseInput(ListMyViewingsInputSchema, raw);
      try {
        const token = await requireActorToken(actorAuthority);
        const rows = await database.listMyViewings({
          actorToken: token,
          limit: input.limit,
          beforeAt: input.beforeAt ?? null,
          beforeId: input.beforeId ?? null,
        });
        const viewings = rows.map(mapMyViewingRow);
        const last = viewings.at(-1);
        return ListMyViewingsOutputSchema.parse({
          viewings,
          nextCursor:
            viewings.length === input.limit && last
              ? { beforeAt: last.requestedAt, beforeId: last.viewingId }
              : null,
        });
      } catch (error) {
        throw toRentalError(error);
      }
    },
  };
}
