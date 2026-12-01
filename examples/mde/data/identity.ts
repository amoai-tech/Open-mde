/** Server-side candidate only. Do not import into the browser or expose as an endpoint.
 * The caller must be a trusted same-origin integration, not an agent/tool argument.
 */
// The scope is deployment-owned native authorization, not business eligibility.
type Authority = { origin: string; issuer: string; organizationId: string };
type VerifiedPerson = {
  issuer: string;
  subject: string;
  email: string;
  name: string | null;
};

export async function verifyOpenBotPerson(
  authority: Authority,
  cookieHeader: string,
  request: typeof fetch = fetch,
): Promise<VerifiedPerson> {
  const url = new URL(authority.origin);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !authority.issuer.trim() ||
    authority.issuer.length > 256 ||
    !/^[A-Za-z0-9_-]{1,200}$/.test(authority.organizationId)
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
    throw new Error("OpenBot session required");
  }
  // Never select the active personal organization or trust a client-selected scope.
  // The native endpoint must validate the session and membership of this configured scope.
  const response = await request(
    new URL(
      `/api/v2/organizations/${encodeURIComponent(authority.organizationId)}/people/me`,
      url,
    ),
    {
      headers: { Cookie: cookies[0] },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!response.ok) throw new Error("OpenBot identity not verified");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("person" in data)) {
    throw new Error("Invalid OpenBot identity response");
  }
  const person = data.person;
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
    (person.name !== null &&
      (typeof person.name !== "string" || [...person.name].length > 100))
  ) {
    throw new Error("Invalid or revoked OpenBot identity");
  }
  return {
    issuer: authority.issuer,
    subject: person.id,
    email: person.email,
    name: person.name,
  };
}
