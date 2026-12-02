// Explicit tenant-extension boundary; see api/client-boundary.allow.ts.
function defaultRequest(input: RequestInfo | URL, init?: RequestInit) {
  // biome-ignore lint/style/noRestrictedGlobals: exact MDE same-origin tenant endpoint, not the native generated API
  return fetch(input, init);
}

// The browser provides no identity or role. Only the native session cookie
// reaches the same-origin handler; the returned UUID is not an authorization
// token and is deliberately not stored in client state or local storage.
export async function syncMdeProfile(
  signal: AbortSignal,
  request: (
    input: string,
    init: RequestInit,
  ) => Promise<Response> = defaultRequest,
) {
  const response = await request("/mde/business/profile", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    headers: { "X-MDE-Profile-Request": "1" },
    signal,
  });
  if (!response.ok) throw new Error("Business profile unavailable");
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    !("profileId" in result) ||
    typeof result.profileId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      result.profileId,
    )
  ) {
    throw new Error("Business profile unavailable");
  }
}
