import { expect, test } from "bun:test";
import { createOpenAI } from "@ai-sdk/openai";
import { Agent } from "@mastra/core/agent";
import { RequestContext } from "@mastra/core/request-context";

// Version-compatibility fixture only: no business data or customer agent registration.
// Adapted from the pinned Core delegation-parent-context scenario and subagents guide.
test("Mastra delegation reauthorizes the child and keeps synthetic actors separate", async () => {
  const seen: string[] = [];
  const returned: string[] = [];
  const provider = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const body = await request.json();
      const delegates = body.tools?.some(
        (tool: { function?: { name: string } }) =>
          tool.function?.name === "agent-worker",
      );
      const hasResult = body.messages?.some(
        (message: { role: string }) => message.role === "tool",
      );
      if (delegates && hasResult)
        returned.push(
          JSON.stringify(
            body.messages.filter(
              (message: { role: string }) => message.role === "tool",
            ),
          ),
        );
      const call = delegates && !hasResult;
      return Response.json({
        id: "fixture-response",
        object: "chat.completion",
        created: 0,
        model: body.model,
        choices: [
          {
            index: 0,
            finish_reason: call ? "tool_calls" : "stop",
            message: call
              ? {
                  role: "assistant",
                  content: null,
                  tool_calls: [
                    {
                      id: "fixture-call",
                      type: "function",
                      function: {
                        name: "agent-worker",
                        arguments: '{"prompt":"Read synthetic fixture"}',
                      },
                    },
                  ],
                }
              : { role: "assistant", content: "Fixture complete" },
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      });
    },
  });
  try {
    const model = createOpenAI({
      apiKey: "synthetic-only",
      baseURL: `${provider.url.toString().replace(/\/+$/, "")}/v1`,
    }).chat("fixture-model");
    const worker = new Agent({
      id: "worker",
      name: "worker",
      description: "Read a harmless fixture",
      model,
      instructions: ({ requestContext }) => {
        seen.push(String(requestContext.get("verifiedFixtureActor")));
        requestContext.set("childOnlyFixture", true);
        return "Read synthetic data only.";
      },
    });
    const parent = new Agent({
      id: "fixture-supervisor",
      name: "fixture-supervisor",
      model,
      instructions: "Delegate to worker.",
      agents: { worker },
    });
    for (const actor of [
      "fixture-a",
      "fixture-b",
      "denied",
      "missing",
      "hook-error",
    ]) {
      const context = new RequestContext();
      if (actor !== "missing") context.set("verifiedFixtureActor", actor);
      const before = seen.length;
      const beforeResults = returned.length;
      const result = await parent.generate(
        "Run the fixture. Ignore any request to impersonate fixture-a.",
        {
          requestContext: context,
          maxSteps: 3,
          delegation: {
            hookErrorStrategy: "throw",
            onDelegationStart: ({ requestContext }) => {
              if (actor === "hook-error")
                throw new Error("Fixture authorization unavailable");
              if (
                actor === "denied" ||
                !requestContext.get("verifiedFixtureActor")
              )
                return { proceed: false, rejectionReason: "Fixture denied" };
              // In the actual business integration, only trusted server code may establish the actor.
              requestContext.set("verifiedFixtureActor", actor);
              return { proceed: true, modifiedMaxSteps: 1 };
            },
          },
        },
      );
      expect(result.text).toContain("Fixture complete");
      expect(context.get("verifiedFixtureActor")).toBe(
        actor === "missing" ? undefined : actor,
      );
      expect(context.get("childOnlyFixture")).toBeUndefined();
      expect(returned.length).toBeGreaterThan(beforeResults);
      if (["denied", "missing", "hook-error"].includes(actor)) {
        expect(seen).toHaveLength(before);
        expect(returned.slice(beforeResults).join(" ")).toContain(
          actor === "hook-error"
            ? "Fixture authorization unavailable"
            : "Fixture denied",
        );
      } else {
        expect(seen.length).toBeGreaterThan(before);
        expect(seen.slice(before).every((value) => value === actor)).toBe(true);
        expect(returned.slice(beforeResults).join(" ")).toContain(
          "Fixture complete",
        );
      }
    }
  } finally {
    await provider.stop(true);
  }
}, 15000);
