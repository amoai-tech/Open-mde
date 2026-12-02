// Private ingress handler candidate. No listener or route is installed by this module.
import { NativeIdentityError, type verifyOpenBotPerson } from "./identity";
import { type ProfileStore, provisionOpenBotProfile } from "./provision";

export const PROFILE_PATH = "/mde/business/profile";
type Authority = Parameters<typeof verifyOpenBotPerson>[0];

function json(status: number, body: object, headers?: HeadersInit) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

/**
 * Route only this exact path behind the trusted HTTPS application ingress.
 * No client-supplied identity, organization, role, arbitrary RPC or CORS.
 * A private service must not be exposed on its own public address.
 */
export function createProfileHandler(
  authority: Authority,
  store: ProfileStore,
  nativeRequest: typeof fetch = fetch,
): (request: Request) => Promise<Response> {
  const trusted = Object.freeze({ ...authority });
  const origin = new URL(trusted.origin);
  if (origin.protocol !== "https:" || origin.href !== `${origin.origin}/`) {
    throw new Error("Invalid profile ingress authority");
  }
  return async (request) => {
    const url = new URL(request.url);
    if (url.pathname !== PROFILE_PATH) {
      return json(404, { error: "not_found" });
    }
    if (request.method !== "POST") {
      return json(405, { error: "method_not_allowed" }, { Allow: "POST" });
    }
    if (
      request.headers.get("Origin") !== origin.origin ||
      request.headers.get("Sec-Fetch-Site") !== "same-origin" ||
      request.headers.get("X-MDE-Profile-Request") !== "1"
    ) {
      return json(403, { error: "request_forbidden" });
    }
    if (url.search || request.body !== null) {
      return json(400, { error: "unexpected_input" });
    }
    try {
      return json(
        200,
        await provisionOpenBotProfile(
          trusted,
          request.headers.get("Cookie") ?? "",
          store,
          nativeRequest,
        ),
      );
    } catch (error) {
      // Never return native responses, database errors or credentials.
      if (error instanceof NativeIdentityError && error.status === 401) {
        return json(401, { error: "authentication_required" });
      }
      if (error instanceof NativeIdentityError && error.status === 403) {
        return json(403, { error: "access_denied" });
      }
      return json(503, { error: "profile_unavailable" });
    }
  };
}
