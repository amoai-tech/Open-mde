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
  return useQuery({
    queryKey: [
      "discovery",
      domain.id,
      actor,
      { max: filters.max, sort: filters.sort },
    ],
    enabled: actor !== undefined,
    // Keep the last page on screen while new filters load, but never across domains or people.
    placeholderData: (previous: DiscoveryPage | undefined, previousQuery) =>
      previousQuery?.queryKey[1] === domain.id &&
      previousQuery.queryKey[2] === actor
        ? previous
        : undefined,
    queryFn: async ({ signal }) => {
      const page = parseDiscoveryPage(await domain.fetchPage(filters, signal));
      if (page.results.some((result) => result.ref.kind !== domain.kind)) {
        throw new Error(`${domain.label} results held another kind of record`);
      }
      return page;
    },
  });
}
