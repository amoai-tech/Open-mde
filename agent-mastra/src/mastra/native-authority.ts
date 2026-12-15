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
import { RentalError } from "../../../examples/mde/rentals/db";
import {
  type ActorAuthority,
  actorTokenKey,
} from "../../../examples/mde/rentals/token";
import {
  connectActorResolver,
  resolvePrivateRunProfile,
  tokenForPrivateRun,
} from "./actor";
import {
  type AuthorizedPrivateRun,
  authorizeInitialPrivateRun,
  PrivateRunAuthorityError,
  type PrivateRunConfig,
  recordPrivateRunRefusal,
} from "./private-run-authority";
import { decodeRunAssertionKey, verifyPrivateRun } from "./verify-run";

type ClaimStore = Parameters<typeof authorizeInitialPrivateRun>[0];

export type NativeAuthority = Readonly<{
  run: PrivateRunConfig;
  store: ClaimStore;
  resolver: SQL;
  tokenKey: string;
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
export async function requireActorToken(context: {
  requestContext?: unknown;
}): Promise<string> {
  const token = await actorAuthorityFor(context?.requestContext)?.tokenForRun();
  if (!token) throw new RentalError("UNAUTHENTICATED");
  return token;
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
  const tokenKey = actorTokenKey(env);
  // Nothing configured at all is a public-only deployment: quiet. Anything partial or malformed is
  // a misconfiguration worth one fixed line, because otherwise every private call just fails.
  const configured = [
    scopedKey,
    botId,
    previousKey,
    env.MDE_ACTOR_RESOLVER_DATABASE_URL,
    env.MDE_ACTOR_TOKEN_KEY,
  ].some((value) => (value ?? "").trim() !== "");
  if (!configured) return null;
  const disabled = (): null => {
    console.warn("Private customer authority disabled: configuration rejected");
    return null;
  };
  if (
    !store ||
    !tokenKey ||
    !botId ||
    !decodeRunAssertionKey(scopedKey) ||
    (previousKey &&
      (!decodeRunAssertionKey(previousKey) ||
        !Number.isSafeInteger(previousUntil)))
  )
    return disabled();
  try {
    return {
      run: {
        scopedKey,
        botId,
        ...(previousKey
          ? { rotation: { previousKey, previousValidUntil: previousUntil } }
          : {}),
      },
      store,
      resolver: connectActorResolver(env),
      tokenKey,
    };
  } catch {
    return disabled();
  }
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

/** Worst case a slow store adds to one Ask MDE request: this claim, plus this for a refusal row. */
const CLAIM_TIMEOUT_MS = 3_000;

/** Fixed-category line: never a run id, subject, profile, token or error text. */
function refused(category: string): void {
  console.warn(`Private customer authority refused: ${category}`);
}

function errorCategory(error: unknown): string {
  return error instanceof RentalError ? error.code : "error";
}

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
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
): Promise<void> {
  if (!authority || !requestContext || typeof requestContext !== "object")
    return;
  // A reused context object must never keep a previous request's authority.
  authorities.delete(requestContext);
  const identity = identityBody(body);
  const clock = authority.clock ?? Date.now;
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
    if (JSON.stringify(identity ?? "").includes("OpenBot signed run assertion"))
      refused("assertion rejected");
    return;
  }

  let run: AuthorizedPrivateRun | null;
  try {
    run = await within(
      CLAIM_TIMEOUT_MS,
      authorizeInitialPrivateRun(
        authority.store,
        identity,
        authority.run,
        clock,
      ),
    );
  } catch (error) {
    refused(
      `claim unavailable (${error instanceof PrivateRunAuthorityError ? error.code : "error"})`,
    );
    return;
  }
  if (!run) {
    refused("claim denied");
    // Best-effort and bounded: the audit row must never hold the request.
    await within(
      CLAIM_TIMEOUT_MS,
      recordPrivateRunRefusal(authority.store, verified, "claim_denied", clock),
    ).catch(() => false);
    return;
  }

  const claimed = run;
  let profile: Promise<string | null> | undefined;
  authorities.set(requestContext, {
    // Any failure is "no authority" (null), never an exception a tool could mistake for success.
    async tokenForRun() {
      try {
        profile ??= resolvePrivateRunProfile(
          authority.resolver,
          claimed,
          clock,
        );
        const profileId = await profile.catch((error) => {
          // A failed lookup is not remembered as "unknown customer"; the next call may retry.
          profile = undefined;
          throw error;
        });
        if (!profileId) {
          refused("unknown customer");
          return null;
        }
        return await tokenForPrivateRun(
          authority.resolver,
          claimed,
          authority.tokenKey,
          profileId,
          clock,
        );
      } catch (error) {
        refused(`resolver unavailable (${errorCategory(error)})`);
        return null;
      }
    },
  });
}

type RouteContext = {
  req: { method: string; url: string; raw: Request };
  get(key: "requestContext"): unknown;
};

// Mastra's own handler clones `req.raw` to read the body, so consuming it here would lock it
// ("ReadableStream is locked"). Read a clone, and keep that clone alive as long as the request.
const clones = new WeakMap<Request, Request>();

/**
 * The middleware step: call it after the service token is accepted, on every request.
 * Leaves the request body unconsumed for Mastra's handler.
 */
export async function bindRequestAuthority(
  context: RouteContext,
  authority: NativeAuthority | null,
): Promise<void> {
  if (
    !authority ||
    !isNativeRunRoute(new URL(context.req.url).pathname, context.req.method)
  )
    return;
  const clone = context.req.raw.clone();
  clones.set(context.req.raw, clone);
  await bindNativeAuthority(
    context.get("requestContext"),
    await clone.json().catch(() => null),
    authority,
  );
}
