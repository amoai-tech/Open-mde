// Disposable QA fixture for SAN-1799. Synthetic data only. Never merge or import.
// Contract: only the matching owner can access the record.
export function canReadSyntheticRental(actorId: string, ownerId: string): boolean {
  return actorId === ownerId;
}

