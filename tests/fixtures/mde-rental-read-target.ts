export function disposableRentalTarget(raw: string | undefined): URL {
  try {
    if (!raw) throw new Error();
    const target = new URL(raw);
    if (
      target.protocol !== "postgresql:" ||
      target.hostname !== "127.0.0.1" ||
      !target.port ||
      target.pathname !== "/mde_rental_read_qa" ||
      decodeURIComponent(target.username) !== "mde_business_login" ||
      target.search ||
      target.hash
    )
      throw new Error();
    return target;
  } catch {
    throw new Error("Only the disposable rental read fixture is allowed");
  }
}
