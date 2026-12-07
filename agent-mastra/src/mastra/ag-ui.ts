/**
 * AG-UI HTTP boundary for the Ask MDE Mastra agent.
 *
 * OpenBot's Bot endpoint is an AG-UI address: it POSTs a `RunAgentInput` and expects a stream of
 * AG-UI events. Mastra's own `/api/agents/...` routes are a different protocol, which is why a Bot
 * pointed at them is discovered and then never runs. `MastraAgent` from `@ag-ui/mastra` is the
 * official bridge; this module only turns its Observable into an SSE response.
 */

import type { RunAgentInput } from "@ag-ui/core";
import { MastraAgent } from "@ag-ui/mastra";
import type { Agent } from "@mastra/core/agent";

type Event = Record<string, unknown> & { type?: string };

export type AgUiResponder = {
  run(request: Request): Promise<Response>;
  capabilities(): Promise<unknown>;
};

function sse(event: Event): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`);
}

export function createAgUiResponder(
  agentId: string,
  getAgent: () => Agent,
): AgUiResponder {
  function bridge(): MastraAgent {
    return new MastraAgent({
      // A local Mastra agent: the harness owns the model and its four rental tools.
      agent: getAgent(),
      resourceId: agentId,
      // OpenBot sends its standing role and granted-tool guidance as context entries on each run.
      // Reading them is the documented receiver behaviour; no identity is taken from them.
      runGuidance: { trusted: true },
    });
  }

  return {
    async run(request: Request): Promise<Response> {
      let input: RunAgentInput;
      try {
        input = (await request.json()) as RunAgentInput;
      } catch {
        return Response.json({ error: "invalid_run_input" }, { status: 400 });
      }
      const agent = bridge();
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          let closed = false;
          const close = () => {
            if (closed) return;
            closed = true;
            controller.close();
          };
          const send = (event: Event) => {
            if (closed) return;
            try {
              controller.enqueue(sse(event));
            } catch {
              closed = true;
            }
          };
          void agent
            .runAgent(input, {
              onEvent: ({ event }: { event: Event }) => send(event),
              onRunError: ({ error }: { error: unknown }) => {
                send({
                  type: "RUN_ERROR",
                  message:
                    error instanceof Error
                      ? "The Ask MDE run failed."
                      : "The Ask MDE run failed.",
                  code: "MDE_RUN_ERROR",
                });
                close();
              },
              onRunFinalized: () => close(),
            })
            .catch(() => {
              send({
                type: "RUN_ERROR",
                message: "The Ask MDE run failed.",
                code: "MDE_RUN_ERROR",
              });
              close();
            });
        },
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-store, no-transform",
          Connection: "keep-alive",
        },
      });
    },

    async capabilities(): Promise<unknown> {
      return await bridge().getCapabilities();
    },
  };
}
