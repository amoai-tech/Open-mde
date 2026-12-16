import { z } from "zod";
import {
  canonicalRecordId,
  type RecordKind,
  type RecordRef,
  RecordRefSchema,
} from "@/lib/mde/discovery-contract";

/**
 * The discovery domains MDE offers (`/rentals`, `/events`), one shared page each.
 *
 * A domain that is not `enabled` is not in the menu and its route sends the person home: there is
 * no placeholder page. Restaurants and Explore join this list when their owners enable them.
 */
export const MDE_TENANT_ID = "mde";
export const SEARCH_RENTALS_TOOL = "searchRentals";

export function isDiscoveryEnabled(
  tenantId: string,
  domain: DiscoveryDomain,
): boolean {
  return tenantId === MDE_TENANT_ID && domain.enabled;
}

export const DISCOVERY_SORTS = [
  "relevance",
  "price-asc",
  "price-desc",
] as const;
export type DiscoverySort = (typeof DISCOVERY_SORTS)[number];

export type DiscoveryFilters = { max?: number; sort?: DiscoverySort };

export type DiscoveryDomain = {
  id: "rentals" | "events";
  label: string;
  /** Every result on the page must be this kind. */
  kind: RecordKind;
  description: string;
  enabled: boolean;
  /** Says on the page that these are not real listings. */
  sample: boolean;
  /** Returns an untrusted page; the query hook parses it against the contract. */
  fetchPage: (
    filters: DiscoveryFilters,
    signal: AbortSignal,
  ) => Promise<unknown>;
};

// shortcut: development sample data until SAN-1762 connects the real fetcher; then set
// `enabled: true, sample: false` and point `fetchPage` at it. Production builds keep both hidden.
const sampleFetcher =
  (id: DiscoveryDomain["id"]): DiscoveryDomain["fetchPage"] =>
  async (filters) =>
    (await import("@/components/discovery/discovery-fixture")).samplePage(
      id,
      filters,
    );

export const DISCOVERY_DOMAINS: Record<DiscoveryDomain["id"], DiscoveryDomain> =
  {
    rentals: {
      id: "rentals",
      label: "Rentals",
      kind: "rental",
      description: "Apartments to rent in Medellín.",
      // Optional: the browser test harness has no Vite `import.meta.env`, and the
      // app is imported there before any build-time replacement happens.
      enabled: import.meta.env?.DEV === true,
      sample: true,
      fetchPage: sampleFetcher("rentals"),
    },
    events: {
      id: "events",
      label: "Events",
      kind: "event",
      description: "What is on in Medellín.",
      // Optional: the browser test harness has no Vite `import.meta.env`, and the
      // app is imported there before any build-time replacement happens.
      enabled: import.meta.env?.DEV === true,
      sample: true,
      fetchPage: sampleFetcher("events"),
    },
  };

/**
 * The page's address: `/rentals?max=3000000&sort=price-asc&selected=mde:rental:<id>`.
 *
 * `selected` is the record's provider, kind and id, never its title or position, so two listings
 * with the same name open the right one. Invalid selection is dropped; invalid filters are rejected
 * rather than silently widening a search. The address is not authorization.
 */
export const discoverySearchSchema = z.object({
  max: z.number().int().positive().optional(),
  sort: z.enum(DISCOVERY_SORTS).optional(),
  selected: z.string().optional().catch(undefined),
});
export type DiscoverySearch = z.infer<typeof discoverySearchSchema>;

type SelectedRef = Pick<RecordRef, "provider" | "kind" | "recordId">;

export function formatSelected(ref: SelectedRef): string {
  return `${ref.provider}:${ref.kind}:${canonicalRecordId(ref)}`;
}

/** The id itself may hold colons, so only the first two separate. */
export function parseSelected(
  value: string | undefined,
): SelectedRef | undefined {
  if (value === undefined) return undefined;
  const [provider, kind, ...rest] = value.split(":");
  const parsed = RecordRefSchema.safeParse({
    provider,
    kind,
    recordId: rest.join(":"),
  });
  return parsed.success ? parsed.data : undefined;
}

export function sameRecord(a: SelectedRef, b: SelectedRef): boolean {
  return (
    a.provider === b.provider &&
    a.kind === b.kind &&
    canonicalRecordId(a) === canonicalRecordId(b)
  );
}
