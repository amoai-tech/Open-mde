import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
  deriveRunAssertionKey,
  verifyRunAssertion,
  verifyRunAssertionWithDerived,
} from "./verify-run";

const KEY = "fixture-key-encryption-value-0123456789";
function mint(claims: Record<string, unknown>, key = KEY): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const derived = createHmac("sha256", key)
    .update("openbot:agent-run")
    .digest();
  const signature = createHmac("sha256", derived)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

describe("OpenBot run assertion", () => {
  test("accepts a correctly signed, unexpired assertion", () => {
    const now = Date.now();
    const assertion = mint({
      botId: "ask-mde",
      actorId: "person-1",
      runId: "run-1",
      threadId: "thread-1",
      depth: 0,
      initiator: { kind: "person" },
      exp: now + 60_000,
    });
    expect(verifyRunAssertion(assertion, KEY, now)).toMatchObject({
      botId: "ask-mde",
      actorId: "person-1",
      runId: "run-1",
    });
  });

  test("rejects a tampered payload, another key and an expired assertion", () => {
    const now = Date.now();
    const claims = {
      botId: "ask-mde",
      actorId: "person-1",
      runId: "run-1",
      depth: 0,
      exp: now + 60_000,
    };
    const assertion = mint(claims);
    const [, signature] = assertion.split(".");
    const tampered = Buffer.from(
      JSON.stringify({ ...claims, actorId: "person-2" }),
    ).toString("base64url");
    expect(verifyRunAssertion(`${tampered}.${signature}`, KEY, now)).toBeNull();
    expect(verifyRunAssertion(assertion, "another-key", now)).toBeNull();
    expect(
      verifyRunAssertion(mint({ ...claims, exp: now - 1 }), KEY, now),
    ).toBeNull();
  });

  test("refuses another Bot and an unbounded lifetime", () => {
    const now = Date.now();
    const assertion = mint({
      botId: "another-bot",
      actorId: "person-1",
      runId: "run-1",
      depth: 0,
      exp: now + 60_000,
    });
    expect(
      verifyRunAssertion(assertion, KEY, now, { expectedBotId: "ask-mde" }),
    ).toBeNull();
    expect(
      verifyRunAssertion(assertion, KEY, now, {
        expectedBotId: "another-bot",
        maxTtlMs: 30_000,
      }),
    ).toBeNull();
    expect(
      verifyRunAssertion(assertion, KEY, now, {
        expectedBotId: "another-bot",
        maxTtlMs: 120_000,
      }),
    ).not.toBeNull();
  });

  test("a scoped derived key verifies without the root key", () => {
    const now = Date.now();
    const root = Buffer.alloc(32, 7).toString("base64");
    const assertion = mint(
      {
        botId: "ask-mde",
        actorId: "person-1",
        runId: "run-1",
        exp: now + 60_000,
      },
      root,
    );
    const derived = deriveRunAssertionKey(root);
    expect(
      verifyRunAssertionWithDerived(assertion, derived, now, {
        expectedBotId: "ask-mde",
      }),
    ).not.toBeNull();
  });
});
