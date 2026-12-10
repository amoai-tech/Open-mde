import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
  decodeRunAssertionKey,
  isCurrentPrivateRun,
  verifyPrivateRun,
} from "./verify-run";

// Independent synthetic signer modeled on the pinned native binary:
// KEY_ENCRYPTION_KEY is canonical base64 TEXT, not the decoded bytes.
const rootFixture = Buffer.alloc(32, 77).toString("base64");
const scoped = createHmac("sha256", rootFixture)
  .update("openbot:agent-run")
  .digest();
const key = scoped.toString("base64");
const now = 1_800_000_000_000;
const claims = {
  botId: "native-bot-fixture",
  actorId: "qa-native-a",
  runId: "run-a",
  threadId: "thread-a",
  exp: now + 600_000,
  depth: 0,
  initiator: { kind: "person" },
};
function sign(data: unknown) {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  return (
    payload +
    "." +
    createHmac("sha256", scoped).update(payload).digest("base64url")
  );
}
function request(data: Record<string, unknown> = claims) {
  return {
    runId: "run-a",
    memory: { thread: "thread-a", resource: "thread-a" },
    requestContext: {
      "ag-ui": {
        context: [
          { description: "OpenBot Bot id", value: "native-bot-fixture" },
          { description: "OpenBot signed run assertion", value: sign(data) },
        ],
      },
    },
  };
}
describe("native v1.2.14 private-run candidate", () => {
  test("accepts exact native stream contract and binds trusted person", () => {
    const run = verifyPrivateRun(request(), key, claims.botId, now);
    expect(run).toMatchObject({
      actorId: claims.actorId,
      botId: claims.botId,
      threadId: claims.threadId,
      runId: claims.runId,
    });
    expect(isCurrentPrivateRun(run, now)).toBe(true);
    expect(isCurrentPrivateRun({ ...run }, now)).toBe(false);
    expect(isCurrentPrivateRun(run, claims.exp)).toBe(false);
    expect(
      decodeRunAssertionKey(scoped.toString("base64url"))?.equals(scoped),
    ).toBe(true);
    expect(decodeRunAssertionKey(rootFixture)?.equals(scoped)).toBe(false);
    const urlAlphabet = Buffer.alloc(32, 255);
    expect(urlAlphabet.toString("base64url")).toContain("_");
    expect(
      decodeRunAssertionKey(urlAlphabet.toString("base64url"))?.equals(
        urlAlphabet,
      ),
    ).toBe(true);
  });
  test("previous scoped key is accepted only during an explicit bounded overlap", () => {
    const current = Buffer.alloc(32, 11).toString("base64");
    const rotation = { previousKey: key, previousValidUntil: now + 30_000 };
    expect(verifyPrivateRun(request(), current, claims.botId, now)).toBeNull();
    expect(
      verifyPrivateRun(request(), current, claims.botId, now, rotation),
    ).not.toBeNull();
    expect(
      verifyPrivateRun(
        request(),
        current,
        claims.botId,
        now + 30_000,
        rotation,
      ),
    ).toBeNull();
    expect(
      verifyPrivateRun(request(), current, claims.botId, now, {
        ...rotation,
        previousValidUntil: now + 600_001,
      }),
    ).toBeNull();
    expect(
      verifyPrivateRun(
        request(),
        "invalid-current",
        claims.botId,
        now,
        rotation,
      ),
    ).toBeNull();
    expect(
      verifyPrivateRun(request(), current, claims.botId, now, {
        ...rotation,
        previousKey: "invalid-previous",
      }),
    ).toBeNull();
  });

  test("rejects expiry, missing identity, delegated runs and unsigned substitutions", () => {
    for (const patch of [
      { actorId: "" },
      { botId: "other" },
      { runId: "other" },
      { threadId: "other" },
      { exp: now },
      { exp: now + 600_001 },
      { exp: null },
      { exp: Infinity },
      { depth: undefined },
      { depth: 1 },
      { initiator: undefined },
      { initiator: { kind: "routine" } },
      { handoff: { key: "x", owner: "y" } },
    ])
      expect(
        verifyPrivateRun(
          request({ ...claims, ...patch }),
          key,
          claims.botId,
          now,
        ),
      ).toBeNull();
    expect(
      verifyPrivateRun(request(), rootFixture, claims.botId, now),
    ).toBeNull();
    expect(
      verifyPrivateRun(request(), key, "different-configured-bot", now),
    ).toBeNull();
    expect(
      verifyPrivateRun(
        { ...request(), memory: { thread: "other" } },
        key,
        claims.botId,
        now,
      ),
    ).toBeNull();
    expect(
      verifyPrivateRun(
        { ...request(), runId: "snapshot-other" },
        key,
        claims.botId,
        now,
      ),
    ).toBeNull();
  });
  test("rejects duplicate, forged and malformed native contexts", () => {
    const body = request();
    const entries = body.requestContext["ag-ui"].context;
    entries.push({ ...entries[1]! });
    expect(verifyPrivateRun(body, key, claims.botId, now)).toBeNull();
    const invalid = request();
    invalid.requestContext["ag-ui"].context[1]!.value += "x";
    expect(verifyPrivateRun(invalid, key, claims.botId, now)).toBeNull();
    for (const candidate of ["", "!!!!", "a".repeat(40), key + "\\n"])
      expect(decodeRunAssertionKey(candidate)).toBeNull();
    expect(
      verifyPrivateRun(
        { forwardedProps: { openbotRun: sign(claims) } },
        key,
        claims.botId,
        now,
      ),
    ).toBeNull();
  });
});
