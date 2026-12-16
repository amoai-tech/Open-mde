/**
 * The native Mastra request boundary for private customer authority.
 *
 * The service-token middleware in index.ts has already proved the request came from OpenBot's server.
 * Here a request's signed run assertion is verified (verify-run.ts) and the verified identity is
 * attached to Mastra's per-request `RequestContext` in a module-private WeakMap, never in a context
 * key, so a client-supplied `requestContext` body cannot forge, carry or overwrite it, and the model
 * never sees it. The one durable claim (private-run-authority.ts) is made here, eagerly, so a
 * copied request is spent on first use; the profile lookup (actor.ts) and the 55 s token stay lazy.
 * Public rental discovery never depends on any of this: every failure attaches nothing and moves on.
 */
import type { SQL } from "bun";
import {
  type ActorAuthority,
  actorTokenKey,
  RentalError,
} from "../../../shared/authority-kernel";
import { connectActorResolver, tokenForPrivateRun } from "./actor";
import {
  type AuthorizedPrivateRun,
  authorizeInitialPrivateRun,
  isCurrentAuthorizedRun,
  PrivateRunAuthorityError,
  type PrivateRunConfig,
  schedulePrivateRunRefusal,
  waitForPrivateRunRefusalAudits,
} from "./private-run-authority";
import {
  decodeRunAssertionKey,
  isValidBotId,
  MAX_RUN_TTL_MS,
  verifyPrivateRun,
} from "./verify-run";

type ClaimStore = Parameters<typeof authorizeInitialPrivateRun>[0];

export type NativeAuthority = Readonly<{
  run: PrivateRunConfig;
  store: ClaimStore;
  resolver: SQL;
  tokenKey: string;
  close?: () => Promise<void>;
  clock?: () => number;
}>;

const authorities = new WeakMap<object, ActorAuthority>();

/** The one native run route that may carry a signed assertion. */
export function isNativeRunRoute(pathname: string, method: string): boolean {
  return (
    method === "POST" &&
    /^\/api\/agents\/ask-mde\/(?:stream|generate)$/.test(pathname)
  );
}

/** The request-local authority for tool execution; null for public or unverified requests. */
export function actorAuthorityFor(
  requestContext: unknown,
): ActorAuthority | null {
  return requestContext && typeof requestContext === "object"
    ? (authorities.get(requestContext) ?? null)
    : null;
}

/**
 * What a private tool's authority needs from this boundary: a fresh actor token (at most 55 s)
 * for the verified customer of this request, or a thrown `UNAUTHENTICATED`. Consent for a specific
 * action is separate and belongs to the caller (SAN-1782); this proves only who is signed in.
 */
export async function requireActorToken(
  context?: {
    requestContext?: unknown;
  } | null,
): Promise<string> {
  const token = await actorAuthorityFor(context?.requestContext)?.tokenForRun();
  if (!token) throw new RentalError("UNAUTHENTICATED");
  return token;
}

function configurationRejected(): null {
  console.warn("Private customer authority disabled: configuration rejected");
  return null;
}

function validRotation(
  previousKey: string,
  previousUntilRaw: string | undefined,
  now: number,
): boolean {
  if (!previousKey) return (previousUntilRaw ?? "").trim() === "";
  const until = Number(previousUntilRaw);
  return (
    decodeRunAssertionKey(previousKey) !== null &&
    Number.isSafeInteger(until) &&
    until > 0 &&
    until - now <= MAX_RUN_TTL_MS
  );
}

/**
 * Build from trusted deployment environment only. Anything missing or malformed leaves private
 * authority off (null) with a fixed log line, and public discovery untouched; it never throws.
 * `MDE_NATIVE_RUN_KEY` is the scoped 32-byte run key, not OpenBot's root key.
 */
export function createNativeAuthority(
  env: Record<string, string | undefined>,
  store: ClaimStore | undefined,
): NativeAuthority | null {
  const scopedKey = (env.MDE_NATIVE_RUN_KEY ?? "").trim();
  const botId = (env.MDE_NATIVE_BOT_ID ?? "").trim();
  const previousKey = (env.MDE_NATIVE_RUN_KEY_PREVIOUS ?? "").trim();
  const previousUntil = Number(env.MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL);
  const now = Date.now();
  const tokenKey = actorTokenKey(env);
  // Nothing configured at all is a public-only deployment: quiet. Anything partial or malformed is
  // a misconfiguration worth one fixed line, because otherwise every private call just fails.
  const configured = [
    scopedKey,
    botId,
    previousKey,
    env.MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL,
    env.MDE_ACTOR_RESOLVER_DATABASE_URL,
    env.MDE_ACTOR_TOKEN_KEY,
  ].some((value) => (value ?? "").trim() !== "");
  if (!configured) return null;
  if (
    !store ||
    !tokenKey ||
    !isValidBotId(botId) ||
    !decodeRunAssertionKey(scopedKey) ||
    !validRotation(previousKey, env.MDE_NATIVE_RUN_KEY_PREVIOUS_UNTIL, now)
  )
    return configurationRejected();
  try {
    const resolver = connectActorResolver(env);
    let closing: Promise<void> | undefined;
    return {
      run: {
        scopedKey,
        botId,
        ...(previousKey && previousUntil > now
          ? { rotation: { previousKey, previousValidUntil: previousUntil } }
          : {}),
      },
      store,
      resolver,
      tokenKey,
      close: () => {
        if (!closing) {
          closing = Promise.resolve(resolver.close({ timeout: 5 }))
            .then(() => undefined)
            .catch(() => {
              console.warn("Private customer authority shutdown incomplete");
            });
        }
        return closing;
      },
    };
  } catch {
    return configurationRejected();
  }
}

/**
 * Release the resolver pool through the runtime that owns it, after giving queued best-effort
 * refusal audits a bounded chance to use the still-open storage pool.
 */
export async function closeNativeAuthority(
  authority: NativeAuthority | null | undefined,
): Promise<void> {
  if (!authority?.close) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      waitForPrivateRunRefusalAudits(),
      new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, 2_000);
        timer = timeout;
        timeout.unref();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
  await authority.close();
}

/** Subset of the request that carries identity; copied so later mutation cannot change it. */
function identityBody(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const request = body as {
    runId?: unknown;
    memory?: { thread?: unknown };
    requestContext?: { "ag-ui"?: { context?: unknown } };
  };
  const context = request.requestContext?.["ag-ui"]?.context;
  const thread = request.memory?.thread;
  if (
    typeof request.runId !== "string" ||
    typeof thread !== "string" ||
    !Array.isArray(context)
  )
    return null;
  try {
    return structuredClone({
      runId: request.runId,
      memory: { thread },
      requestContext: { "ag-ui": { context } },
    });
  } catch {
    return null;
  }
}

/** Worst case a slow store adds to one Ask MDE request: this claim. */
const CLAIM_TIMEOUT_MS = 3_000;

/** Fixed-category line: never a run id, subject, profile, token or error text. */
function refused(category: string): void {
  console.warn(`Private customer authority refused: ${category}`);
}

function errorCategory(error: unknown): string {
  return error instanceof RentalError ? error.code : "error";
}

class ClaimDeadlineExceeded extends Error {
  constructor() {
    super("Private run claim deadline exceeded");
    this.name = "ClaimDeadlineExceeded";
  }
}

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  let timedOut = false;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      reject(new ClaimDeadlineExceeded());
    }, ms);
  });
  return Promise.race([work, late]).finally(() => {
    clearTimeout(timer);
    // A late rejection after the deadline must not become an unhandled rejection.
    work.catch(() => {
      // The deadline already decided this request; a fixed line still helps on-call tell a late
      // failure from a slow commit. Never log the raw error.
      if (timedOut)
        console.warn(
          "Private customer authority claim failed after the deadline",
        );
    });
  });
}

/** Whether the request actually presented a signed-run assertion entry (including a malformed one). */
function presentsSignedAssertion(identity: unknown): boolean {
  const context = (
    identity as {
      requestContext?: { "ag-ui"?: { context?: unknown } };
    } | null
  )?.requestContext?.["ag-ui"]?.context;
  if (!Array.isArray(context)) return false;
  return context.some((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const { description, value } = entry as {
      description?: unknown;
      value?: unknown;
    };
    return (
      description === "OpenBot signed run assertion" ||
      (typeof value === "string" &&
        value.includes("OpenBot signed run assertion"))
    );
  });
}

function verifiedNativeRun(
  body: unknown,
  authority: NativeAuthority,
  clock: () => number,
) {
  const identity = identityBody(body);
  const verified = identity
    ? verifyPrivateRun(
        identity,
        authority.run.scopedKey,
        authority.run.botId,
        clock(),
        authority.run.rotation,
      )
    : null;
  if (!identity || !verified) {
    // A request with no assertion is a normal public one; one that carried a bad one is worth a line.
    if (presentsSignedAssertion(identity ?? body))
      refused("assertion rejected");
    return null;
  }
  return { identity, verified };
}

/**
 * Attach request-local authority for a verified native run; do nothing otherwise.
 * An invalid, expired, mismatched or foreign-bot assertion attaches nothing, so every later private
 * call is denied while the same request can still search and read public rentals.
 *
 * The assertion is claimed here, once, before the request reaches any tool, so a copied request
 * body is spent on first use whether or not it ever calls a private tool. A replayed, spent or
 * unclaimable (storage down) assertion attaches nothing; it never blocks the request itself.
 */
export async function bindNativeAuthority(
  requestContext: unknown,
  body: unknown,
  authority: NativeAuthority | null,
  claimTimeoutMs: number = CLAIM_TIMEOUT_MS,
): Promise<void> {
  if (!requestContext || typeof requestContext !== "object") return;
  // A reused context object must never keep a previous request's authority.
  authorities.delete(requestContext);
  if (!authority) return;
  const clock = authority.clock ?? Date.now;
  const resolved = verifiedNativeRun(body, authority, clock);
  if (!resolved) return;
  const { identity, verified } = resolved;

  let run: AuthorizedPrivateRun | null;
  try {
    run = await within(
      claimTimeoutMs,
      authorizeInitialPrivateRun(
        authority.store,
        identity,
        authority.run,
        clock,
      ),
    );
  } catch (error) {
    // A deadline does not prove the transaction failed: the receipt may still commit after the
    // response. Never grant authority, delete the receipt, or retry this signed run; a fresh
    // native signed run is required.
    if (error instanceof ClaimDeadlineExceeded) {
      refused("claim timeout (outcome uncertain)");
      // A timeout can hide a late receipt; keep a best-effort breadcrumb without changing authority.
      schedulePrivateRunRefusal(
        authority.store,
        verified,
        "claim_timeout",
        clock,
      );
    } else
      refused(
        `claim unavailable (${error instanceof PrivateRunAuthorityError ? error.code : "error"})`,
      );
    return;
  }
  if (!run) {
    refused("claim denied");
    // Best-effort and off the request path; the bounded queue drops audits rather than grow.
    schedulePrivateRunRefusal(authority.store, verified, "claim_denied", clock);
    return;
  }

  const claimed = run;
  authorities.set(requestContext, {
    // Any failure is "no authority" (null), never an exception a tool could mistake for success.
    async tokenForRun() {
      try {
        const token = await tokenForPrivateRun(
          authority.resolver,
          claimed,
          authority.tokenKey,
          clock,
        );
        if (!token) {
          const now = clock();
          if (
            isCurrentAuthorizedRun(claimed, now) &&
            Math.floor(claimed.exp / 1000) > Math.floor(now / 1000)
          )
            refused("unknown customer");
        }
        return token;
      } catch (error) {
        refused(`resolver unavailable (${errorCategory(error)})`);
        return null;
      }
    },
  });
}

type RouteContext = {
  req?: { method?: string; url?: string; raw?: Request };
  // eslint-disable-next-line no-unused-vars -- method signature names the only key read
  get?(key: "requestContext"): unknown;
};

// Mastra's own handler clones `req.raw` to read the body, so consuming it here would lock it
// ("ReadableStream is locked"). Read a clone, and keep that clone alive as long as the request.
const clones = new WeakMap<Request, Request>();

/**
 * The middleware step: call it after the service token is accepted, on every request.
 * Leaves the request body unconsumed for Mastra's handler.
 */
export async function bindRequestAuthority(
  context: RouteContext | null | undefined,
  authority: NativeAuthority | null,
): Promise<void> {
  if (!authority || !context) return;
  const req = context.req;
  if (
    !req ||
    typeof req.url !== "string" ||
    typeof req.method !== "string" ||
    !req.raw ||
    typeof req.raw.clone !== "function" ||
    typeof context.get !== "function"
  )
    return;
  let pathname: string;
  try {
    pathname = new URL(req.url).pathname;
  } catch {
    return;
  }
  if (!isNativeRunRoute(pathname, req.method)) return;
  let clone: Request;
  try {
    clone = req.raw.clone();
  } catch {
    return;
  }
  clones.set(req.raw, clone);
  let requestContext: unknown;
  try {
    requestContext = context.get("requestContext");
  } catch {
    return;
  }
  await bindNativeAuthority(
    requestContext,
    await clone.json().catch(() => null),
    authority,
  );
}
