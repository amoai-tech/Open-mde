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
  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error("Business profile unavailable");
  }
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

// Use the baseline AbortController API, including on older Safari/Chromium.
// Each retry owns a fresh timer; cleanup removes both the timer and listener.
export async function withProfileSyncTimeout(
  lifetime: AbortSignal,
  operation: (signal: AbortSignal) => Promise<void> = syncMdeProfile,
  timeoutMs = 30000,
) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (lifetime.aborted) abort();
  else lifetime.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, timeoutMs);
  try {
    if (!controller.signal.aborted) await operation(controller.signal);
  } finally {
    clearTimeout(timer);
    lifetime.removeEventListener("abort", abort);
  }
}
