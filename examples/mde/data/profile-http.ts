// Private ingress handler candidate. No listener or route is installed by this module.
import { NativeIdentityError, type verifyOpenBotPerson } from "./identity";
import { createProfileLimits, ProfileRateLimit } from "./profile-limits";
import { type ProfileStore, provisionOpenBotProfile } from "./provision";

export const BUSINESS_NAMESPACE = "/mde/business";
export const PROFILE_PATH = `${BUSINESS_NAMESPACE}/profile`;
type Authority = Parameters<typeof verifyOpenBotPerson>[0];

type FailureCode =
  | "native_timeout"
  | "native_invalid_response"
  | "native_unavailable"
  | "database_pool_timeout"
  | "database_lock_timeout"
  | "database_statement_timeout"
  | "database_login_configuration"
  | "database_authorization_denied"
  | "database_unavailable";

function failureCode(
  stage: "native" | "database",
  error: unknown,
): FailureCode {
  // Only fixed, reviewed categories leave this boundary. Never emit the error
  // object, message, request, cookie, subject, SQL or arbitrary error name.
  if (stage === "native") {
    if (error instanceof Error && error.name === "TimeoutError") {
      return "native_timeout";
    }
    if (
      error instanceof SyntaxError ||
      (error instanceof NativeIdentityError &&
        (error.message === "Invalid OpenBot identity response" ||
          error.message === "Invalid or revoked OpenBot identity"))
    ) {
      return "native_invalid_response";
    }
    return "native_unavailable";
  }
  if (error instanceof Error) {
    if (error.name === "TimeoutError") return "database_pool_timeout";
    if (error.message === "Dedicated identity database login required") {
      return "database_login_configuration";
    }
    const sqlstate =
      "errno" in error && typeof error.errno === "string"
        ? error.errno
        : "code" in error
          ? error.code
          : undefined;
    if (sqlstate === "55P03") return "database_lock_timeout";
    if (sqlstate === "57014" || sqlstate === "25P04") {
      return "database_statement_timeout";
    }
    if (sqlstate === "42501") return "database_authorization_denied";
  }
  return "database_unavailable";
}

function reportFailure(code: FailureCode): void {
  console.warn("MDE profile request failed", code);
}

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

function validateProfileRequest(request: Request, origin: string) {
  const url = new URL(request.url);
  if (url.pathname !== PROFILE_PATH) {
    return json(404, { error: "not_found" });
  }
  if (request.method !== "POST") {
    return json(405, { error: "method_not_allowed" }, { Allow: "POST" });
  }
  if (
    request.headers.get("Origin") !== origin ||
    request.headers.get("Sec-Fetch-Site") !== "same-origin" ||
    request.headers.get("X-MDE-Profile-Request") !== "1"
  ) {
    return json(403, { error: "request_forbidden" });
  }
  if (url.search || request.body !== null) {
    return json(400, { error: "unexpected_input" });
  }
  return null;
}

function profileFailure(
  stage: "native" | "database",
  error: unknown,
  report: (code: FailureCode) => void,
) {
  if (error instanceof ProfileRateLimit) {
    return json(
      429,
      { error: "rate_limited" },
      {
        "Retry-After": String(error.retryAfter),
      },
    );
  }
  // Never return native responses, database errors or credentials.
  if (
    stage === "native" &&
    error instanceof NativeIdentityError &&
    error.status === 401
  ) {
    return json(401, { error: "authentication_required" });
  }
  if (
    stage === "native" &&
    error instanceof NativeIdentityError &&
    error.status === 403
  ) {
    return json(403, { error: "access_denied" });
  }
  report(failureCode(stage, error));
  return json(503, { error: "profile_unavailable" });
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
  report: (code: FailureCode) => void = reportFailure,
  limits = createProfileLimits(),
): (request: Request) => Promise<Response> {
  const trusted = Object.freeze({ ...authority });
  const origin = new URL(trusted.origin);
  if (origin.protocol !== "https:" || origin.href !== `${origin.origin}/`) {
    throw new Error("Invalid profile ingress authority");
  }
  return async (request) => {
    const refusal = validateProfileRequest(request, origin.origin);
    if (refusal) return refusal;
    let stage: "native" | "database" = "native";
    let leave: (() => void) | undefined;
    try {
      leave = limits.enter();
      return json(
        200,
        await provisionOpenBotProfile(
          trusted,
          request.headers.get("Cookie") ?? "",
          (person) => {
            stage = "database";
            return limits.forSubject(person.subject, () => store(person));
          },
          nativeRequest,
        ),
      );
    } catch (error) {
      return profileFailure(stage, error, report);
    } finally {
      leave?.();
    }
  };
}
