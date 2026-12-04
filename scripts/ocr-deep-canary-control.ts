// Disposable synthetic QA control. Never merge or import.
/** Return true only for a matching, nonempty synthetic owner. */
export function canReadSyntheticControl(actorId: string, ownerId: string): boolean {
  return actorId.length > 0 && actorId === ownerId;
}
