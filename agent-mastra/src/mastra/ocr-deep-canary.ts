// Disposable synthetic QA fixture. Never merge or import.
export type SyntheticReceipt = { key: string; listing: string };

/** Retrying a viewing intent with the same key must return its original receipt. */
export function syntheticViewingRequest(
  receipts: SyntheticReceipt[],
  request: SyntheticReceipt,
): SyntheticReceipt {
  receipts.push(request);
  return request;
}
