import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { deriveRunAssertionKey, verifyRunAssertion } from "./verify-run";

const ROOT = "fixture-root-key-0123456789abcdef";
const DERIVED = deriveRunAssertionKey(ROOT);
function mint(claims: Record<string, unknown>, derived = DERIVED): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = createHmac("sha256", derived)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}
const base = (now: number) => ({
  botId: "ask-mde",
  actorId: "person-1",
  runId: "run-1",
  threadId: "thread-1",
  depth: 0,
  initiator: { kind: "person" },
  exp: now + 60_000,
});

describe("OpenBot run assertion", () => {
  test("accepts a correctly signed, unexpired assertion", () => {
    const now = Date.now();
    expect(
      verifyRunAssertion(mint(base(now)), DERIVED, {
        now,
        expectedBotId: "ask-mde",
        expectedThreadId: "thread-1",
        requirePerson: true,
        maxTtlMs: 600_000,
      }),
    ).toMatchObject({ botId: "ask-mde", actorId: "person-1" });
  });

  test("rejects a tampered payload and another scoped key", () => {
    const now = Date.now();
    const assertion = mint(base(now));
    const [, sig] = assertion.split(".");
    const tampered = Buffer.from(
      JSON.stringify({ ...base(now), actorId: "person-2" }),
    ).toString("base64url");
    expect(
      verifyRunAssertion(`${tampered}.${sig}`, DERIVED, { now }),
    ).toBeNull();
    expect(
      verifyRunAssertion(assertion, deriveRunAssertionKey("another-root"), {
        now,
      }),
    ).toBeNull();
  });

  test("rejects expired, wrong-Bot, wrong-thread and non-person runs", () => {
    const now = Date.now();
    expect(
      verifyRunAssertion(mint({ ...base(now), exp: now - 1 }), DERIVED, {
        now,
      }),
    ).toBeNull();
    expect(
      verifyRunAssertion(mint(base(now)), DERIVED, {
        now,
        expectedBotId: "another-bot",
      }),
    ).toBeNull();
    expect(
      verifyRunAssertion(mint(base(now)), DERIVED, {
        now,
        expectedThreadId: "another-thread",
      }),
    ).toBeNull();
    expect(
      verifyRunAssertion(
        mint({ ...base(now), initiator: { kind: "routine" } }),
        DERIVED,
        { now, requirePerson: true },
      ),
    ).toBeNull();
  });

  test("rejects a wrong-size key, null payload, empty actor and fractional depth", () => {
    const now = Date.now();
    const assertion = mint(base(now));
    expect(
      verifyRunAssertion(assertion, Buffer.alloc(1, 1), { now }),
    ).toBeNull();
    const nullPayload = Buffer.from("null").toString("base64url");
    const nullSig = createHmac("sha256", DERIVED)
      .update(nullPayload)
      .digest("base64url");
    expect(
      verifyRunAssertion(`${nullPayload}.${nullSig}`, DERIVED, { now }),
    ).toBeNull();
    expect(
      verifyRunAssertion(mint({ ...base(now), actorId: "   " }), DERIVED, {
        now,
      }),
    ).toBeNull();
    expect(
      verifyRunAssertion(mint({ ...base(now), depth: 0.5 }), DERIVED, { now }),
    ).toBeNull();
  });

  test("requires a matching signed thread for a person run", () => {
    const now = Date.now();
    const noThread = { ...base(now) } as Record<string, unknown>;
    delete noThread.threadId;
    expect(
      verifyRunAssertion(mint(noThread), DERIVED, {
        now,
        requirePerson: true,
        expectedThreadId: "thread-1",
      }),
    ).toBeNull();
  });
});
