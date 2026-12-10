import { describe, expect, test } from "bun:test";
import {
  classifyOperations,
  renderTrace,
} from "../scripts/mde-qa-rendering.mjs";

function newTrace() {
  const value = renderTrace();
  value.join(JSON.stringify(["1", "1", "thread:test", "phx_join", {}]));
  return value;
}

const valid = {
  target: "chat",
  operations: [
    {
      version: "1.0",
      createSurface: {
        surfaceId: "qa",
        catalogId: "openbot/ui@1",
        components: [
          {
            id: "r1",
            component: "EntityCard",
            title: "Synthetic QA",
            description: "Furnished",
          },
        ],
      },
    },
  ],
};
const accepted = { status: "rendered", applied: 1, calls: 1, rejected: [] };
const rejected = { status: "error", applied: 0, calls: 0, rejected: [] };
function event(trace: ReturnType<typeof renderTrace>, value: object) {
  trace.ingest(
    JSON.stringify([null, null, "thread:test", "ag_ui_event", value]),
  );
}
function draw(
  trace: ReturnType<typeof renderTrace>,
  id: string,
  args: object,
  receipt: object,
  end = true,
) {
  event(trace, {
    type: "TOOL_CALL_START",
    toolCallId: id,
    toolCallName: "render_ui",
  });
  const json = JSON.stringify(args);
  event(trace, {
    type: "TOOL_CALL_ARGS",
    toolCallId: id,
    delta: json.slice(0, 10),
  });
  event(trace, {
    type: "TOOL_CALL_ARGS",
    toolCallId: id,
    delta: json.slice(10),
  });
  if (end) event(trace, { type: "TOOL_CALL_END", toolCallId: id });
  event(trace, {
    type: "TOOL_CALL_RESULT",
    toolCallId: id,
    content: JSON.stringify(receipt),
  });
}
describe("Native rendering QA event contract", () => {
  test("collects complete arguments across deltas and counts accepted cards", () => {
    const trace = newTrace();
    draw(trace, "good", valid, accepted);
    event(trace, {
      type: "ACTIVITY_SNAPSHOT",
      activityType: "generative-ui-surface",
    });
    event(trace, { type: "RUN_FINISHED" });
    expect(trace.summarize()).toMatchObject({
      outcome: "finished",
      surfaces: 1,
      accepted: 1,
      invalid: 0,
      titles: ["Synthetic QA"],
    });
  });
  test("missing, stringified, empty and malformed operations are invalid even with a successful receipt", () => {
    const trace = newTrace();
    for (const [i, operations] of [
      undefined,
      JSON.stringify(valid.operations),
      [],
      [null],
      [{ version: "0.9" }],
    ].entries())
      draw(trace, String(i), { target: "chat", operations }, accepted);
    expect(trace.summarize()).toMatchObject({
      accepted: 0,
      invalid: 5,
      titles: [],
    });
  });
  test("a corrective draw cannot hide an earlier rejected draw", () => {
    const trace = newTrace();
    draw(trace, "bad", { target: "chat" }, rejected);
    draw(trace, "good", valid, accepted);
    expect(trace.summarize()).toMatchObject({
      draws: 2,
      invalid: 1,
      accepted: 1,
    });
  });
  test("incomplete, zero-applied and partially rejected receipts are not success", () => {
    const trace = newTrace();
    draw(trace, "incomplete", valid, accepted, false);
    draw(trace, "zero", valid, { ...accepted, applied: 0 });
    draw(trace, "partial", valid, {
      ...accepted,
      rejected: [{ reason: "bad component" }],
    });
    draw(
      trace,
      "short",
      { ...valid, operations: [...valid.operations, ...valid.operations] },
      accepted,
    );
    expect(trace.summarize()).toMatchObject({ accepted: 0, invalid: 4 });
  });
  test("recognizes completed guide and research calls", () => {
    const trace = newTrace();
    for (const [id, name] of [
      ["guide", "read_ui_guide"],
      ["search", "mcp__exa__web_search"],
    ]) {
      event(trace, {
        type: "TOOL_CALL_START",
        toolCallId: id,
        toolCallName: name,
      });
      event(trace, { type: "TOOL_CALL_END", toolCallId: id });
      event(trace, {
        type: "TOOL_CALL_RESULT",
        toolCallId: id,
        content: "result",
      });
    }
    expect(trace.summarize()).toMatchObject({ guide: true, research: true });
  });
  test("recognizes updated native cards and failed outcomes", () => {
    const trace = newTrace();
    draw(
      trace,
      "updated",
      {
        target: "chat",
        operations: [
          {
            version: "1.0",
            updateComponents: {
              surfaceId: "qa",
              components: [
                {
                  id: "r2",
                  component: "EntityCard",
                  title: "Updated QA",
                  description: "Furnished",
                  href: "https://example.com/listing",
                },
              ],
            },
          },
        ],
      },
      accepted,
    );
    event(trace, { type: "RUN_ERROR" });
    expect(trace.summarize()).toMatchObject({
      outcome: "failed",
      titles: ["Updated QA"],
      links: new Map([["Updated QA", "https://example.com/listing"]]),
    });
  });
  test("ignores another topic and replayed event IDs", () => {
    const trace = newTrace();
    const start = {
      type: "TOOL_CALL_START",
      toolCallId: "draw",
      toolCallName: "render_ui",
      metadata: { cpki_event_id: "one" },
    };
    trace.ingest(
      JSON.stringify([
        null,
        null,
        "other",
        "ag_ui_event",
        { type: "RUN_FINISHED" },
      ]),
    );
    event(trace, start);
    const args = {
      type: "TOOL_CALL_ARGS",
      toolCallId: "draw",
      delta: JSON.stringify(valid),
      metadata: { cpki_event_id: "two" },
    };
    event(trace, args);
    event(trace, args);
    event(trace, { type: "TOOL_CALL_END", toolCallId: "draw" });
    event(trace, {
      type: "TOOL_CALL_RESULT",
      toolCallId: "draw",
      content: accepted,
    });
    expect(trace.summarize()).toMatchObject({
      outcome: undefined,
      accepted: 1,
      invalid: 0,
      frames: 6,
    });
  });
  test("a finished run alone is not proof of a rendered surface", () => {
    const trace = newTrace();
    trace.ingest("not JSON");
    event(trace, { type: "RUN_FINISHED" });
    expect(trace.summarize()).toMatchObject({
      outcome: "finished",
      surfaces: 0,
      draws: 0,
      accepted: 0,
    });
  });
  test("reports replay completion separately from surface evidence", () => {
    const trace = newTrace();
    trace.ingest(
      JSON.stringify([null, null, "thread:test", "replay_complete", {}]),
    );
    expect(trace.summarize()).toMatchObject({
      replayComplete: true,
      surfaces: 0,
    });
  });
});

test("classifies the zero-operation incident without leaking argument values", () => {
  expect(classifyOperations("{")).toBe("invalid_outer_json");
  expect(classifyOperations('{"target":"chat"}')).toBe("missing_operations");
  expect(classifyOperations('{"operations":[]}')).toBe("empty_operations");
  expect(classifyOperations('{"operations":{}}')).toBe(
    "invalid_operations_type",
  );
  expect(classifyOperations(JSON.stringify({ operations: "[" }))).toBe(
    "malformed_operations_string",
  );
  expect(classifyOperations(JSON.stringify({ operations: "[]" }))).toBe(
    "encoded_array",
  );
  expect(classifyOperations(JSON.stringify(valid))).toBe("array");
  const trace = newTrace();
  draw(
    trace,
    "bad",
    { target: "chat", privateText: "never-log-this" },
    rejected,
  );
  const summary = trace.summarize();
  expect(summary.diagnostics).toMatchObject([
    {
      argumentShape: "missing_operations",
      ended: true,
      applied: 0,
      rejected: 0,
    },
  ]);
  expect(JSON.stringify(summary.diagnostics)).not.toContain("never-log-this");
});

test("live trace ignores unrelated and subagent terminal events", () => {
  const trace = renderTrace({ live: true });
  trace.join(JSON.stringify(["1", "1", "thread:test", "phx_join", {}]));
  event(trace, { type: "RUN_FINISHED", runId: "old" });
  expect(trace.outcome).toBeUndefined();
  event(trace, { type: "RUN_STARTED", runId: "current" });
  draw(trace, "good", valid, accepted);
  event(trace, { type: "RUN_FINISHED", runId: "old" });
  event(trace, {
    type: "RUN_FINISHED",
    runId: "current",
    subagentRunId: "child",
  });
  expect(trace.outcome).toBeUndefined();
  event(trace, { type: "RUN_FINISHED", runId: "current" });
  expect(trace.outcome).toBe("finished");
  expect(trace.summarize()).toMatchObject({ accepted: 1, invalid: 0 });
});

test("live trace binds snake_case runs and rejects a different run's terminal event", () => {
  const trace = renderTrace({ live: true });
  trace.join(JSON.stringify(["1", "1", "thread:test", "phx_join", {}]));
  event(trace, { type: "RUN_STARTED", run_id: "current" });
  draw(trace, "good", valid, accepted);
  event(trace, { type: "RUN_FINISHED", run_id: "old" });
  expect(trace.outcome).toBeUndefined();
  event(trace, { type: "RUN_FINISHED", run_id: "current" });
  expect(trace.outcome).toBe("finished");
  expect(trace.summarize()).toMatchObject({ accepted: 1, invalid: 0 });
});

test("event-driven completion handles a real terminal and a bounded missing terminal", async () => {
  const trace = renderTrace({ live: true });
  trace.join(JSON.stringify(["1", "1", "thread:test", "phx_join", {}]));
  event(trace, { type: "RUN_STARTED", runId: "current" });
  const waiting = trace.waitForOutcome(1_000);
  event(trace, { type: "RUN_ERROR", runId: "current" });
  expect(await waiting).toBe("failed");
  expect(await trace.waitForOutcome(1_000)).toBe("failed");
  expect(await renderTrace({ live: true }).waitForOutcome(5)).toBeUndefined();
});

test("research links with an agent action are not treated as safe external destinations", () => {
  const trace = newTrace();
  const card = {
    id: "r1",
    component: "EntityCard",
    title: "Synthetic QA",
    description: "Furnished",
    href: "https://example.com/listing",
  };
  const args = (component: object) => ({
    target: "chat",
    operations: [
      {
        version: "1.0",
        updateComponents: { surfaceId: "qa", components: [component] },
      },
    ],
  });
  draw(trace, "first", args(card), accepted);
  draw(
    trace,
    "update",
    args({ ...card, onClick: { event: { name: "some_action" } } }),
    accepted,
  );
  expect(trace.summarize().links.has(card.title)).toBe(false);
});
