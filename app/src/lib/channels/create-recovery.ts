import type { QueryClient } from "@tanstack/react-query";
import { idempotencyKey } from "@/lib/api/request";
import { type AuthenticatedUser, authKeys } from "@/lib/auth/queries";
import { ClientError } from "@/lib/client";
import { currentOrganizationId } from "@/lib/organizations/current";

// The native API promises same-key, same-body replay for 24 hours (common.yaml).
const REPLAY_MS = 24 * 60 * 60 * 1000;
const PREFIX = "openbot:conversation-create:";
type Attempt = { key: string; botIds: string[]; startedAt: number };
const memory = new Map<string, Attempt>();
const active = new Set<string>();
const starting = new Set<string>();

export class CreateRecoveryError extends Error {}

/** Keep the lock through model/file preparation and first-message handoff. */
export function assertRecoveryIdle(scope: string) {
  if (starting.has(scope) || active.has(scope))
    throw new Error("Your previous conversation is still starting.");
}

export async function runRecoverableStart<T>(
  scope: string,
  work: () => Promise<T>,
): Promise<T> {
  assertRecoveryIdle(scope);
  starting.add(scope);
  try {
    return await work();
  } finally {
    starting.delete(scope);
  }
}

export function createRecoveryScope(
  client: QueryClient,
  draft: string,
): string | undefined {
  const organization = currentOrganizationId();
  const person = client.getQueryData<AuthenticatedUser>(
    authKeys.currentUser(),
  )?.id;
  if (!organization || !person) return undefined;
  return `${PREFIX}${encodeURIComponent(organization)}:${encodeURIComponent(person)}:${encodeURIComponent(draft)}`;
}

function read(scope: string): Attempt | undefined {
  const cached = memory.get(scope);
  if (cached) return cached;
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(scope);
  } catch {
    return undefined;
  }
  if (!raw) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new CreateRecoveryError(
      "A previous conversation start needs checking. Check your conversation history before starting another.",
    );
  }
  if (
    !value ||
    typeof value !== "object" ||
    !("key" in value) ||
    typeof value.key !== "string" ||
    !value.key ||
    value.key.length > 128 ||
    !("botIds" in value) ||
    !Array.isArray(value.botIds) ||
    !value.botIds.every((id) => typeof id === "string") ||
    !("startedAt" in value) ||
    typeof value.startedAt !== "number" ||
    !Number.isFinite(value.startedAt)
  )
    throw new CreateRecoveryError(
      "A previous conversation start needs checking. Check your conversation history before starting another.",
    );
  return { key: value.key, botIds: value.botIds, startedAt: value.startedAt };
}

function keep(scope: string, attempt: Attempt) {
  memory.set(scope, attempt);
  try {
    sessionStorage.setItem(scope, JSON.stringify(attempt));
  } catch {
    /* Keep the same key in this visit if browser storage is unavailable. */
  }
}

export function finishCreateRecovery(scope: string) {
  memory.delete(scope);
  try {
    sessionStorage.removeItem(scope);
  } catch {
    /* Nothing else to clear. */
  }
}

/** A definite refusal of a first attempt is different from an uncertain response. */
function refused(error: unknown) {
  return (
    error instanceof ClientError &&
    [400, 401, 403, 404, 429].includes(error.status)
  );
}

function attemptFor(scope: string, botIds: readonly string[]) {
  const previous = read(scope);
  if (
    previous &&
    (Date.now() - previous.startedAt >= REPLAY_MS ||
      Date.now() < previous.startedAt ||
      JSON.stringify(previous.botIds) !== JSON.stringify(botIds))
  ) {
    throw new CreateRecoveryError(
      "A previous conversation start is unconfirmed. Check your conversation history. Retry with the original Bot within 24 hours, or open the existing conversation if it was created.",
    );
  }
  const attempt = previous ?? {
    key: idempotencyKey(),
    botIds: [...botIds],
    startedAt: Date.now(),
  };
  return { previous, attempt };
}

/** Only recover the same create body in the original caller's tab; never generate a replacement key for an uncertain write. */
export async function recoverableCreate<T>(input: {
  scope: string | undefined;
  isCurrent: () => boolean;
  botIds: readonly string[];
  create: (key: string, botIds: string[]) => Promise<T>;
  deferCompletion?: boolean;
}): Promise<T> {
  const { scope, isCurrent, botIds, create } = input;
  if (!scope || !isCurrent())
    throw new Error(
      "Your workspace changed. Return to the original workspace to retry.",
    );
  if (active.has(scope))
    throw new Error("Your previous conversation is still starting.");
  const { previous, attempt } = attemptFor(scope, botIds);
  keep(scope, attempt);
  active.add(scope);
  try {
    const result = await create(attempt.key, attempt.botIds);
    if (!isCurrent())
      throw new Error(
        "Your workspace changed. Return to the original workspace to recover the conversation.",
      );
    if (!input.deferCompletion) finishCreateRecovery(scope);
    return result;
  } catch (error) {
    // A refusal on replay cannot prove that the first request never committed.
    if (!previous && refused(error)) {
      finishCreateRecovery(scope);
      throw error;
    }
    // Keep the original key on all uncertain outcomes. In particular a refusal after an
    // uncertain create does not tell us whether the earlier request committed.
    if (refused(error))
      throw new CreateRecoveryError(
        `${error instanceof Error ? error.message : "The request was refused."} Check your conversation history before starting another.`,
        { cause: error },
      );
    throw new CreateRecoveryError(
      "Couldn't confirm the conversation. Check your connection and retry with the same Bot to recover it, or check your conversation history.",
      { cause: error },
    );
  } finally {
    active.delete(scope);
  }
}

/** Explicitly abandon local recovery only after the person has checked history; never send or delete here. */
export function resolveCreateRecovery(
  scope: string | undefined,
  isCurrent: () => boolean,
) {
  if (!scope || !isCurrent())
    throw new Error(
      "Your workspace changed. Return to the original workspace.",
    );
  assertRecoveryIdle(scope);
  finishCreateRecovery(scope);
}
