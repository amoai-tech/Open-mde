// Synthetic test helpers only. Never import into the customer runtime.
import { createHmac } from "node:crypto";
import { InMemoryStore } from "@mastra/core/storage";

const scoped = Buffer.alloc(32, 77);
export const fixtureRunConfig = {
  scopedKey: scoped.toString("base64"),
  botId: "qa-native-bot",
};

export function fixtureSignedRun(
  runId: string,
  actorId = "qa-native-a",
  threadId = "qa-native-thread",
  exp = Date.now() + 60_000,
) {
  const payload = Buffer.from(
    JSON.stringify({
      botId: fixtureRunConfig.botId,
      actorId,
      runId,
      threadId,
      exp,
      depth: 0,
      initiator: { kind: "person" },
    }),
  ).toString("base64url");
  return {
    runId,
    memory: { thread: threadId },
    requestContext: {
      "ag-ui": {
        context: [
          { description: "OpenBot Bot id", value: fixtureRunConfig.botId },
          {
            description: "OpenBot signed run assertion",
            value:
              payload +
              "." +
              createHmac("sha256", scoped).update(payload).digest("base64url"),
          },
        ],
      },
    },
  };
}

export async function createFixtureWorkflowStore() {
  const storage = new InMemoryStore({ id: "qa-private-run" });
  const domain = await storage.getStore("workflows");
  if (!domain) throw new Error("Missing fixture workflow domain");
  return domain;
}
