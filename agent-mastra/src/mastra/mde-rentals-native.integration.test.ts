import { expect, test } from "bun:test";
import { createOpenAI } from "@ai-sdk/openai";
import { Agent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { RequestContext } from "@mastra/core/request-context";
import { InMemoryStore } from "@mastra/core/storage";
import { createTool } from "@mastra/core/tools";
import { SQL } from "bun";
import { createRentalDatabase } from "../../../examples/mde/rentals/db";
import { mintActorToken } from "../../../examples/mde/rentals/token";
import {
  createRentalTools,
  RequestViewingInputSchema,
  ViewingReceiptSchema,
} from "../../../examples/mde/rentals/tools";
import { createMdeRentalToolDefinitions } from "./mde-tools";
import {
  type AuthorizedViewingResume,
  authorizeInitialPrivateRun,
  authorizeViewingResume,
  viewingConsentFor,
} from "./private-run-authority";
import { fixtureRunConfig, fixtureSignedRun } from "./private-run-fixture";

const url = process.env.MDE_RENTALS_QA_URL;
const listing = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

/**
 * Disposable SQL and a deterministic provider, through the installed Mastra native HTTP
 * adapter and the actual rental tool definitions. This is not a signed-in OpenBot/browser run.
 */
test.skipIf(!url)(
  "native Mastra search and exact details reach the real restricted rental database",
  async () => {
    const target = new URL(url!);
    if (
      target.protocol !== "postgresql:" ||
      target.hostname !== "127.0.0.1" ||
      target.pathname !== "/mde_viewing_qa" ||
      target.username !== "mde_business_login"
    ) {
      throw new Error("Only the disposable rental QA database is permitted");
    }
    const database = createRentalDatabase(
      new SQL({ url: url!, max: 2, connectionTimeout: 5 }),
    );
    const { searchRentalsTool, getRentalDetailsTool } =
      createMdeRentalToolDefinitions(database);
    const results: unknown[] = [];
    let calls = 0;
    const provider = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        const body = await request.json();
        const messages = body.messages as { role: string; content: unknown }[];
        const names = body.tools
          ?.map((t: { function: { name: string } }) => t.function.name)
          .sort();
        expect(names).toEqual(["getRentalDetails", "searchRentals"]);
        const toolMessages = messages.filter((m) => m.role === "tool");
        let message: Record<string, unknown>;
        let finishReason = "tool_calls";
        calls++;
        if (calls === 1) {
          message = {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "fixture-search",
                type: "function",
                function: {
                  name: "searchRentals",
                  arguments: JSON.stringify({
                    neighborhoodSlug: "qa-laureles",
                    currency: "COP",
                    maxMonthly: 3000000,
                    minBedrooms: 2,
                    furnished: true,
                    limit: 20,
                  }),
                },
              },
            ],
          };
        } else if (calls === 2 || calls === 3) {
          const last = toolMessages.at(-1);
          expect(typeof last?.content).toBe("string");
          const result = JSON.parse(last!.content as string);
          results.push(result);
          if (calls === 2) {
            expect(result.returned).toBe(1);
            expect(result.listings[0]).toMatchObject({
              listingId: listing,
              priceMonthly: 2400000,
              currency: "COP",
            });
            message = {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  id: "fixture-detail",
                  type: "function",
                  function: {
                    name: "getRentalDetails",
                    arguments: JSON.stringify({
                      listingId: result.listings[0].listingId,
                    }),
                  },
                },
              ],
            };
          } else {
            expect(result).toMatchObject({
              found: true,
              listing: {
                listingId: listing,
                priceMonthly: 2400000,
                currency: "COP",
              },
            });
            message = {
              role: "assistant",
              content: "Fixture search and exact details completed.",
            };
            finishReason = "stop";
          }
        } else {
          throw new Error("Unexpected fixture provider continuation");
        }
        return Response.json({
          id: "fixture",
          object: "chat.completion",
          created: 0,
          model: body.model,
          choices: [{ index: 0, finish_reason: finishReason, message }],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        });
      },
    });
    try {
      const agent = new Agent({
        id: "ask-mde",
        name: "Ask MDE fixture",
        instructions: "Find rentals, then retrieve the exact result.",
        model: createOpenAI({
          baseURL: new URL("/v1", provider.url).toString(),
          apiKey: "synthetic-fixture-only",
        }).chat("gpt-4o-mini"),
        tools: {
          searchRentals: searchRentalsTool,
          getRentalDetails: getRentalDetailsTool,
        },
      });
      const mastra = new Mastra({ agents: { "ask-mde": agent } });
      const { createHonoServer } = await import(
        Bun.resolveSync("@mastra/deployer/server", import.meta.dir)
      );
      const app = await createHonoServer(mastra, { browserStream: false });
      const response = await app.request("/api/agents/ask-mde/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          messages:
            "Find furnished two-bedroom rentals under COP 3M and open the exact listing.",
          maxSteps: 4,
        }),
      });
      expect(response.status).toBe(200);
      expect((await response.json()).text).toBe(
        "Fixture search and exact details completed.",
      );
      expect(calls).toBe(3);
      expect(results).toHaveLength(2);
    } finally {
      provider.stop(true);
      await database.close();
    }
  },
  30_000,
);

// Actual pinned Mastra suspend/resume engine and restricted disposable SQL. The model and
// operator decision are deterministic fixtures; this does not certify OpenBot session transport.
test.skipIf(!url)(
  "native approval pauses the exact viewing, denial does not write, approval returns persisted receipt",
  async () => {
    const target = new URL(url!);
    if (
      target.protocol !== "postgresql:" ||
      target.hostname !== "127.0.0.1" ||
      target.pathname !== "/mde_viewing_qa" ||
      target.username !== "mde_business_login"
    )
      throw new Error("Only the disposable rental QA database is permitted");
    const database = createRentalDatabase(
      new SQL({ url: url!, max: 2, connectionTimeout: 5 }),
    );
    const actorId = "11111111-1111-4111-8111-111111111111";
    const actorAuthority = {
      tokenForRun: async () =>
        mintActorToken({
          profileId: actorId,
          key: "qa-actor-token-secret-0123456789abcdef",
        }),
    };
    const provider = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      async fetch(request) {
        const body = await request.json();
        const messages = body.messages as { role: string; content: unknown }[];
        const continued = messages.some((m) => m.role === "tool");
        const delta = continued
          ? { role: "assistant", content: "Viewing decision processed." }
          : {
              role: "assistant",
              tool_calls: [
                {
                  index: 0,
                  id: "fixture-viewing",
                  type: "function",
                  function: {
                    name: "requestViewing",
                    arguments: JSON.stringify(payload),
                  },
                },
              ],
            };
        const chunk = (d: unknown, finish: unknown) =>
          "data: " +
          JSON.stringify({
            id: "fixture",
            object: "chat.completion.chunk",
            created: 0,
            model: body.model,
            choices: [{ index: 0, delta: d, finish_reason: finish }],
          }) +
          "\n\n";
        return new Response(
          chunk(delta, null) +
            chunk({}, continued ? "stop" : "tool_calls") +
            "data: [DONE]\n\n",
          { headers: { "content-type": "text/event-stream" } },
        );
      },
    });
    let payload = {
      listingId: listing,
      scheduledAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      requestKey: "",
      renterNotes: "Native QA approval",
    };
    let currentResume: AuthorizedViewingResume | null = null;
    let executions = 0;
    let resumedContext: unknown;
    const service = createRentalTools({ database, actorAuthority });
    const storage = new InMemoryStore({ id: "qa-approval" });
    const store = await storage.getStore("workflows");
    if (!store) throw new Error("Missing approval storage");
    async function approvedService(
      resume: AuthorizedViewingResume | null,
      toolCallId: string | undefined,
    ) {
      const token = await actorAuthority.tokenForRun();
      return createRentalTools({
        database,
        actorAuthority: { tokenForRun: async () => token },
        viewingConsent: viewingConsentFor(resume, toolCallId, token),
      });
    }
    const tool = createTool({
      id: "requestViewing",
      description: "Request a viewing with approval.",
      requireApproval: true,
      inputSchema: RequestViewingInputSchema,
      outputSchema: ViewingReceiptSchema,
      execute: async (input, context) => {
        executions++;
        resumedContext = context.requestContext?.get("qa-phase");
        return (
          await approvedService(currentResume, context.agent?.toolCallId)
        ).requestViewing(input);
      },
    });
    try {
      const agent = new Agent({
        id: "ask-mde",
        name: "QA approval",
        instructions: "Request the viewing.",
        model: createOpenAI({
          baseURL: new URL("/v1", provider.url).toString(),
          apiKey: "synthetic-fixture-only",
        }).chat("gpt-4o-mini"),
        tools: { requestViewing: tool },
      });
      new Mastra({
        agents: { "ask-mde": agent },
        storage,
      });
      for (const approved of [false, true]) {
        currentResume = null;
        payload = {
          ...payload,
          requestKey: `rv:native-approval-${crypto.randomUUID()}`,
        };
        const before = await service.listMyViewings({ limit: 50 });
        const initialCount = executions;
        const requestContext = new RequestContext();
        requestContext.set("qa-phase", "initial");
        const runId = crypto.randomUUID();
        const initial = fixtureSignedRun(runId);
        expect(
          await authorizeInitialPrivateRun(store, initial, fixtureRunConfig),
        ).not.toBeNull();
        expect(
          await authorizeInitialPrivateRun(store, initial, fixtureRunConfig),
        ).toBeNull();
        const stream = await agent.stream(
          "Request the specified fixture viewing.",
          { runId, requestContext, maxSteps: 3 },
        );
        let approval:
          | { runId?: string; toolCallId?: string; args?: unknown }
          | undefined;
        for await (const chunk of stream.fullStream) {
          if (chunk.type === "tool-call-approval") approval = chunk.payload;
        }
        expect(approval).toBeDefined();
        expect(approval?.args).toEqual(payload);
        expect(executions).toBe(initialCount);
        expect(await service.listMyViewings({ limit: 50 })).toEqual(before);
        expect(approval?.runId ?? stream.runId).toBe(runId);
        function resumeBody(
          decision: boolean,
          actor = "qa-native-a",
          thread = "qa-native-thread",
          call = approval?.toolCallId,
        ) {
          return {
            ...fixtureSignedRun(crypto.randomUUID(), actor, thread),
            runId,
            toolCallId: call,
            resumeData: { approved: decision },
          };
        }
        expect(
          await authorizeViewingResume(
            store,
            resumeBody(approved, "qa-native-b"),
            fixtureRunConfig,
          ),
        ).toBeNull();
        expect(
          await authorizeViewingResume(
            store,
            resumeBody(approved, "qa-native-a", "other-thread"),
            fixtureRunConfig,
          ),
        ).toBeNull();
        expect(
          await authorizeViewingResume(
            store,
            resumeBody(
              approved,
              "qa-native-a",
              "qa-native-thread",
              "wrong-call",
            ),
            fixtureRunConfig,
          ),
        ).toBeNull();
        const body = resumeBody(approved);
        currentResume = await authorizeViewingResume(
          store,
          body,
          fixtureRunConfig,
        );
        expect(currentResume).not.toBeNull();
        expect(
          await authorizeViewingResume(store, body, fixtureRunConfig),
        ).toBeNull();
        expect(
          await authorizeViewingResume(
            store,
            resumeBody(!approved),
            fixtureRunConfig,
          ),
        ).toBeNull();
        expect(
          await authorizeViewingResume(
            store,
            resumeBody(approved),
            fixtureRunConfig,
          ),
        ).not.toBeNull();
        await expect(
          (await approvedService(null, approval?.toolCallId)).requestViewing(
            payload,
          ),
        ).rejects.toThrow();
        await expect(
          (await approvedService(currentResume, "wrong-call")).requestViewing(
            payload,
          ),
        ).rejects.toThrow();
        await expect(
          (
            await approvedService(currentResume, approval?.toolCallId)
          ).requestViewing({ ...payload, renterNotes: "altered" }),
        ).rejects.toThrow();
        expect(await service.listMyViewings({ limit: 50 })).toEqual(before);

        const continuation = new RequestContext();
        continuation.set("qa-phase", "resumed");
        const resumed = await agent.resumeStream(
          { approved },
          {
            runId: approval?.runId ?? stream.runId,
            toolCallId: approval?.toolCallId,
            requestContext: continuation,
            maxSteps: 3,
          },
        );
        for await (const _chunk of resumed.fullStream) {
        }
        const after = await service.listMyViewings({ limit: 50 });
        if (approved) {
          expect(executions).toBe(initialCount + 1);
          expect(resumedContext).toBe("resumed");
          const receipt = after.viewings.find(
            (v) => !before.viewings.some((b) => b.viewingId === v.viewingId),
          );
          expect(receipt).toMatchObject({
            listingId: listing,
            showingStatus: "requested",
          });
          const retry = await (
            await approvedService(currentResume, approval?.toolCallId)
          ).requestViewing(payload);
          expect(retry.idempotentReplay).toBe(true);
          if (!receipt) throw new Error("Missing persisted viewing receipt");
          expect(retry.showingId).toBe(receipt.viewingId);
          expect(await service.listMyViewings({ limit: 50 })).toEqual(after);
        } else {
          expect(executions).toBe(initialCount);
          expect(after).toEqual(before);
        }
      }
    } finally {
      provider.stop(true);
      await database.close();
    }
  },
  30_000,
);
