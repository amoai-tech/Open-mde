/**
 * AG-UI HTTP boundary for the Ask MDE Mastra agent.
 *
 * OpenBot's Bot endpoint is an AG-UI address: it POSTs a `RunAgentInput` and expects a stream of
 * AG-UI events. Mastra's own `/api/agents/...` routes are a different protocol, which is why a Bot
 * pointed at them is discovered and then never runs. `MastraAgent` from `@ag-ui/mastra` is the
 * official bridge; this module only turns its Observable into an SSE response.
 */

import { createHmac } from "node:crypto";
import type { RunAgentInput } from "@ag-ui/core";
import { MastraAgent } from "@ag-ui/mastra";
import type { Agent } from "@mastra/core/agent";

type Event = Record<string, unknown> & { type?: string };

export type AgUiResponder = {
  run(request: Request): Promise<Response>;
  capabilities(): Promise<unknown>;
};

/**
 * The shape of the signed run assertion, never its value: length, segment count, header and claim
 * names, and whether it is an HMAC of the managed token. Enabled only by MDE_DEBUG_ASSERTION.
 */
function assertionShape(value: string) {
  const parts = value.split(".");
  const shape: Record<string, unknown> = {
    length: value.length,
    segments: parts.length,
  };
  const key = process.env.MANAGED_AGENT_TOKEN ?? "";
  const decodePayload = (text: string) => {
    for (const encoding of ["hex", "base64url"] as const) {
      try {
        const decoded = Buffer.from(text, encoding).toString("utf8");
        if (!decoded.startsWith("{")) continue;
        const payload = JSON.parse(decoded) as Record<string, unknown>;
        shape.encoding = encoding;
        shape.claimKeys = Object.keys(payload);
        shape.iss = payload.iss;
        shape.aud = payload.aud;
        shape.exp = payload.exp;
        shape.subLength =
          typeof payload.sub === "string" ? payload.sub.length : undefined;
        return { encoding, decoded };
      } catch {}
    }
    return null;
  };
  if (parts.length === 2) {
    shape.signatureLength = parts[1].length;
    const decoded = decodePayload(parts[0]);
    if (decoded && key) {
      for (const [label, data] of [
        ["raw", parts[0]],
        ["decoded", decoded.decoded],
      ] as const) {
        for (const [encoding, digest] of [
          [
            "hex",
            (d: string) => createHmac("sha256", key).update(d).digest("hex"),
          ],
          [
            "base64url",
            (d: string) =>
              createHmac("sha256", key).update(d).digest("base64url"),
          ],
        ] as const) {
          if (digest(data) === parts[1]) shape.hmac = `${label}-${encoding}`;
        }
      }
    }
  }
  if (parts.length === 3) {
    try {
      const header = JSON.parse(Buffer.from(parts[0], "base64url").toString());
      shape.headerKeys = Object.keys(header);
      shape.alg = header.alg;
    } catch {}
    decodePayload(parts[1]);
    if (key) {
      shape.hmacManaged =
        createHmac("sha256", key)
          .update(`${parts[0]}.${parts[1]}`)
          .digest("base64url") === parts[2];
    }
  }
  return shape;
}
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
      if (process.env.MDE_DEBUG_ASSERTION === "1") {
        for (const entry of input.context ?? []) {
          if (entry.description === "OpenBot signed run assertion") {
            console.log(
              "MDE assertion shape",
              JSON.stringify(assertionShape(entry.value)),
            );
          }
        }
        const forwarded = input.forwardedProps as
          | Record<string, unknown>
          | undefined;
        const run = forwarded?.openbotRun;
        console.log(
          "MDE forwarded run",
          JSON.stringify({
            keys: forwarded ? Object.keys(forwarded) : [],
            present: typeof run === "string",
            shape: typeof run === "string" ? assertionShape(run) : null,
          }),
        );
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
