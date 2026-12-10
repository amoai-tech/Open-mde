import { expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { SQL } from "bun";
import {
  resolvePrivateRunProfile,
  tokenForPrivateRun,
} from "../agent-mastra/src/mastra/actor";
import {
  type AuthorizedPrivateRun,
  authorizeInitialPrivateRun,
} from "../agent-mastra/src/mastra/private-run-authority";
import { createFixtureWorkflowStore } from "../agent-mastra/src/mastra/private-run-fixture";
import { verifyPrivateRun } from "../agent-mastra/src/mastra/verify-run";
import { RentalError } from "../examples/mde/rentals/db";

const resolverUrl = process.env.MDE_ACTOR_RESOLVER_QA_URL;
const businessUrl = process.env.MDE_RENTALS_QA_URL;
const scoped = createHmac("sha256", Buffer.alloc(32, 77).toString("base64"))
  .update("openbot:agent-run")
  .digest();
const tokenKey = "qa-actor-token-secret-0123456789abcdef";
const a = "11111111-1111-4111-8111-111111111112";
const b = "22222222-2222-4222-8222-222222222223";

function signedBody(actorId: string, expiresAt = Date.now() + 60_000) {
  const payload = Buffer.from(
    JSON.stringify({
      botId: "qa-bot",
      actorId,
      runId: "qa-run",
      threadId: "qa-thread",
      exp: expiresAt,
      depth: 0,
      initiator: { kind: "person" },
    }),
  ).toString("base64url");
  const assertion =
    payload +
    "." +
    createHmac("sha256", scoped).update(payload).digest("base64url");
  return {
    runId: "qa-run",
    memory: { thread: "qa-thread" },
    requestContext: {
      "ag-ui": {
        context: [
          { description: "OpenBot Bot id", value: "qa-bot" },
          { description: "OpenBot signed run assertion", value: assertion },
        ],
      },
    },
  };
}
function verified(actorId: string, expiresAt = Date.now() + 60_000) {
  const result = verifyPrivateRun(
    signedBody(actorId, expiresAt),
    scoped.toString("base64"),
    "qa-bot",
  );
  if (!result) throw new Error("Synthetic fixture assertion rejected");
  return result;
}
function disposable(url: string, user: string) {
  const target = new URL(url);
  if (
    target.protocol !== "postgresql:" ||
    target.hostname !== "127.0.0.1" ||
    target.pathname !== "/mde_viewing_qa" ||
    target.username !== user
  ) {
    throw new Error("Only the disposable QA database is permitted");
  }
  return new SQL({ url, max: 2, connectionTimeout: 5 });
}
test.skipIf(!resolverUrl || !businessUrl)(
  "dedicated resolver maps two verified native actors without provisioning privileges",
  async () => {
    const resolver = disposable(resolverUrl!, "mde_actor_resolver_login");
    const business = disposable(businessUrl!, "mde_business_login");
    try {
      const runA = verified("qa-native-a");
      const runB = verified("qa-native-b");
      expect(
        await Promise.all([
          resolvePrivateRunProfile(resolver, runA),
          resolvePrivateRunProfile(resolver, runB),
        ]),
      ).toEqual([a, b]);
      expect(
        await resolvePrivateRunProfile(resolver, verified("qa-native-foreign")),
      ).toBeNull();
      expect(
        await resolvePrivateRunProfile(resolver, verified("missing")),
      ).toBeNull();
      expect(await resolvePrivateRunProfile(resolver, { ...runA })).toBeNull();
      // Advance the verifier clock past a genuinely signed grant without a real wait.
      const past = Date.now() - 2_000;
      const expired = verifyPrivateRun(
        signedBody("qa-native-a", past + 1_000),
        scoped.toString("base64"),
        "qa-bot",
        past,
      );
      if (!expired) throw new Error("Missing expired fixture");
      expect(await resolvePrivateRunProfile(resolver, expired)).toBeNull();
      const expiredGrant = await authorizeInitialPrivateRun(
        await createFixtureWorkflowStore(),
        signedBody("qa-native-a", past + 1_000),
        { scopedKey: scoped.toString("base64"), botId: "qa-bot" },
        () => past,
      );
      if (!expiredGrant) throw new Error("Missing expired grant fixture");
      expect(
        await tokenForPrivateRun(resolver, expiredGrant, tokenKey),
      ).toBeNull();
      // Saturate the actual pool. A bounded reservation fails rather than queuing
      // forever; releasing the slots restores the same resolver.
      const firstSlot = await resolver.reserve();
      const secondSlot = await resolver.reserve();
      const release = setTimeout(() => {
        firstSlot.release();
        secondSlot.release();
      }, 6_000);
      try {
        await expect(
          resolvePrivateRunProfile(resolver, runA),
        ).rejects.toMatchObject({ code: "UNAVAILABLE" });
      } finally {
        clearTimeout(release);
        firstSlot.release();
        secondSlot.release();
      }
      expect(await resolvePrivateRunProfile(resolver, runA)).toBe(a);
      await expect(
        resolvePrivateRunProfile(business, runA),
      ).rejects.toBeInstanceOf(RentalError);
      await expect(
        resolver`select email from public.profiles`,
      ).rejects.toThrow();
      await expect(
        resolver`select mde_private.resolve_profile_actor('qa-native-a')`,
      ).rejects.toThrow();
      const expiry = Date.now() + 15_000;
      const unclaimed = verified("qa-native-a", expiry);
      expect(
        await tokenForPrivateRun(
          resolver,
          unclaimed as AuthorizedPrivateRun,
          tokenKey,
        ),
      ).toBeNull();
      const shortRun = await authorizeInitialPrivateRun(
        await createFixtureWorkflowStore(),
        signedBody("qa-native-a", expiry),
        { scopedKey: scoped.toString("base64"), botId: "qa-bot" },
      );
      if (!shortRun) throw new Error("Fixture authorization failed");
      const token = await tokenForPrivateRun(resolver, shortRun, tokenKey);
      expect(token).not.toBeNull();
      const [encoded] = token!.split(".");
      const payload = JSON.parse(Buffer.from(encoded!, "hex").toString("utf8"));
      expect(payload.sub).toBe(a);
      expect(payload.exp * 1000).toBeLessThanOrEqual(shortRun.exp);
      const own =
        await business`select * from mde_private.list_my_viewings(${token}::text,10,null::timestamptz,null::uuid)`;
      expect(own).toEqual([]);
    } finally {
      await Promise.all([
        resolver.close({ timeout: 5 }),
        business.close({ timeout: 5 }),
      ]);
    }
  },
  30_000,
);

// The disposable runner revokes only the resolver capability's schema USAGE.
test.skipIf(!resolverUrl || process.env.MDE_ACTOR_QA_SCHEMA_DRIFT !== "1")(
  "resolver denies missing schema USAGE as configuration drift",
  async () => {
    const resolver = disposable(resolverUrl!, "mde_actor_resolver_login");
    try {
      await expect(
        resolvePrivateRunProfile(resolver, verified("qa-native-a")),
      ).rejects.toMatchObject({ code: "CONFIGURATION" });
    } finally {
      await resolver.close({ timeout: 5 });
    }
  },
);
