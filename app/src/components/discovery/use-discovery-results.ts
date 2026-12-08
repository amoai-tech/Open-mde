import { useQuery } from "@tanstack/react-query";
import { currentUserQueryOptions } from "@/lib/auth/queries";
import {
  type DiscoveryPage,
  parseDiscoveryPage,
} from "@/lib/mde/discovery-contract";
import type {
  DiscoveryDomain,
  DiscoveryFilters,
} from "@/lib/mde/discovery-domains";

/** The part of a query the placeholder rule needs: its cache key. */
type QueryKeyOnly = { queryKey: readonly unknown[] };

/**
 * The previous page, but only from the same domain and the same signed-in person.
 *
 * A placeholder page may be shown while new filters load; it must never cross a
 * domain or an account, or one person's results would flash on another's screen.
 */
function previousPageInScope(
  previous: DiscoveryPage | undefined,
  previousQuery: QueryKeyOnly | undefined,
  domainId: DiscoveryDomain["id"],
  actor: string | undefined,
): DiscoveryPage | undefined {
  if (previous === undefined || previousQuery === undefined) return undefined;
  const [scope, id, who] = previousQuery.queryKey;
  return scope === "discovery" && id === domainId && who === actor
    ? previous
    : undefined;
}

/**
 * One domain's results for these filters, parsed against the discovery contract.
 *
 * Keyed by domain, the signed-in person and the filters, so one person's results are never served
 * to another from the cache and a reply for older filters never lands on newer ones. Selecting a
 * record is not in the key: opening a detail reads what is already loaded and asks nothing.
 */
export function useDiscoveryResults(
  domain: DiscoveryDomain,
  filters: DiscoveryFilters,
) {
  const { data: user } = useQuery(currentUserQueryOptions());
  const actor = user?.id;
  return useQuery<DiscoveryPage, Error, DiscoveryPage, readonly unknown[]>({
    queryKey: [
      "discovery",
      domain.id,
      actor,
      { max: filters.max, sort: filters.sort },
    ],
    enabled: actor !== undefined,
    // Keep the last page on screen while new filters load, but never across domains or people.
    placeholderData: (previous, previousQuery) =>
      previousPageInScope(previous, previousQuery, domain.id, actor),
    queryFn: async ({ signal }) => {
      const page = parseDiscoveryPage(await domain.fetchPage(filters, signal));
      if (page.results.some((result) => result.ref.kind !== domain.kind)) {
        throw new Error(`${domain.label} results held another kind of record`);
      }
      return page;
    },
  });
}
