// Disposable synthetic QA fixture. Never merge or import.
export type SyntheticCard = { id: string; price: number };

/** Replace old results and marker IDs together, including an empty result. */
export function syntheticSearchResult(
  previousMarkerIds: string[],
  cards: SyntheticCard[],
): { cards: SyntheticCard[]; markerIds: string[] } {
  return { cards, markerIds: previousMarkerIds };
}
