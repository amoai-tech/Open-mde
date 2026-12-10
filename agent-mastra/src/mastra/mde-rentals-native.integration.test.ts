import { expect, test } from "bun:test";
import { createOpenAI } from "@ai-sdk/openai";
import { Agent } from "@mastra/core/agent";
import { Mastra } from "@mastra/core/mastra";
import { SQL } from "bun";
import { createRentalDatabase } from "../../../examples/mde/rentals/db";
import { createMdeRentalToolDefinitions } from "./mde-tools";

const url = process.env.MDE_RENTALS_READ_QA_URL;
const listing = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

/**
 * Disposable SQL and a deterministic provider, through the installed Mastra native HTTP
 * adapter and the actual rental tool definitions. This is not a signed-in OpenBot/browser run.
 */
test.skipIf(!url)(
  "native Mastra search and exact details reach the real restricted rental database",
  async () => {
    let target: URL;
    try {
      target = new URL(url!);
      if (
        target.protocol !== "postgresql:" ||
        target.hostname !== "127.0.0.1" ||
        !target.port ||
        target.pathname !== "/mde_rental_read_qa" ||
        decodeURIComponent(target.username) !== "mde_business_login" ||
        target.search ||
        target.hash
      )
        throw new Error();
    } catch {
      throw new Error("Only the disposable rental QA database is permitted");
    }
    const database = createRentalDatabase(
      new SQL({
        url: target.toString(),
        database: "mde_rental_read_qa",
        max: 2,
        connectionTimeout: 5,
      }),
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
