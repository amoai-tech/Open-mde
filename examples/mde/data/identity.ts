/** Server-side candidate only. Do not import into the browser or expose the raw verifier as an endpoint.
 * The caller must be a trusted same-origin integration, not an agent/tool argument.
 */
// The scope is deployment-owned native authorization, not business eligibility.
type Authority = { origin: string; issuer: string; organizationId: string };

export class NativeIdentityError extends Error {
  constructor(
    public readonly status: 401 | 403 | 503,
    message: string,
  ) {
    super(message);
    this.name = "NativeIdentityError";
  }
}
declare const verified: unique symbol;
type VerifiedPerson = Readonly<{
  [verified]: true;
  issuer: string;
  subject: string;
  email: string;
  name: string | null;
}>;
const verifiedPeople = new WeakSet<object>();
export function assertVerifiedPerson(person: VerifiedPerson): void {
  if (!verifiedPeople.has(person))
    throw new Error("Native identity verification required");
}

export async function verifyOpenBotPerson(
  authority: Authority,
  cookieHeader: string,
  request: typeof fetch = fetch,
): Promise<VerifiedPerson> {
  const url = new URL(authority.origin);
  const issuer = authority.issuer.trim();
  const organization = authority.organizationId;
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !issuer ||
    issuer.length > 256 ||
    !organization.trim() ||
    organization === "." ||
    organization === ".." ||
    organization.includes("/") ||
    organization.includes("\\") ||
    [...organization].some(
      (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127,
    )
  ) {
    throw new Error("Invalid OpenBot authority or organization");
  }
  const cookies = cookieHeader
    .split(";")
    .map((value) => value.trim())
    .filter((value) =>
      /^(?:__Secure-)?better-auth\.session_token=/.test(value),
    );
  if (
    cookies.length !== 1 ||
    !/^__Secure-better-auth\.session_token=[^;\s,]+$/.test(cookies[0])
  ) {
    throw new NativeIdentityError(401, "OpenBot session required");
  }
  // Never select the active personal organization or trust a client-selected scope.
  // The native endpoint must validate the session and membership of this configured scope.
  const response = await request(
    new URL(
      `/api/v2/organizations/${encodeURIComponent(organization)}/people/me`,
      url,
    ),
    {
      headers: { Cookie: cookies[0] },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!response.ok) {
    const status =
      response.status === 401
        ? 401
        : response.status === 403 || response.status === 404
          ? 403
          : 503;
    throw new NativeIdentityError(status, "OpenBot identity not verified");
  }
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("person" in data)) {
    throw new NativeIdentityError(503, "Invalid OpenBot identity response");
  }
  const person = data.person;
  if (
    person &&
    typeof person === "object" &&
    "revoked" in person &&
    person.revoked === true
  ) {
    throw new NativeIdentityError(403, "Invalid or revoked OpenBot identity");
  }
  if (
    !person ||
    typeof person !== "object" ||
    !("id" in person) ||
    typeof person.id !== "string" ||
    !person.id.trim() ||
    person.id.length > 512 ||
    !("email" in person) ||
    typeof person.email !== "string" ||
    !person.email.trim() ||
    person.email.length > 320 ||
    !("revoked" in person) ||
    person.revoked !== false ||
    !("name" in person) ||
    (person.name !== null && typeof person.name !== "string")
  ) {
    throw new NativeIdentityError(503, "Invalid or revoked OpenBot identity");
  }
  // A provider display name may exceed the local editable-name constraint.
  // Do not block identity creation or silently truncate a person's name.
  const result = Object.freeze({
    issuer,
    subject: person.id,
    email: person.email,
    name:
      person.name !== null && [...person.name].length > 100
        ? null
        : person.name,
  }) as VerifiedPerson;
  verifiedPeople.add(result);
  return result;
}
