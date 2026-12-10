import { describe, expect, test } from "bun:test";
import { renderTrace } from "../scripts/mde-qa-rendering.mjs";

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
  trace.ingest(JSON.stringify([null, null, "test", "ag_ui_event", value]));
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
    const trace = renderTrace();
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
    const trace = renderTrace();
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
    const trace = renderTrace();
    draw(trace, "bad", { target: "chat" }, rejected);
    draw(trace, "good", valid, accepted);
    expect(trace.summarize()).toMatchObject({
      draws: 2,
      invalid: 1,
      accepted: 1,
    });
  });
  test("incomplete, zero-applied and partially rejected receipts are not success", () => {
    const trace = renderTrace();
    draw(trace, "incomplete", valid, accepted, false);
    draw(trace, "zero", valid, { ...accepted, applied: 0 });
    draw(trace, "partial", valid, {
      ...accepted,
      rejected: [{ reason: "bad component" }],
    });
    expect(trace.summarize()).toMatchObject({ accepted: 0, invalid: 3 });
  });
  test("a finished run alone is not proof of a rendered surface", () => {
    const trace = renderTrace();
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
    const trace = renderTrace();
    trace.ingest(JSON.stringify([null, null, "test", "replay_complete", {}]));
    expect(trace.summarize()).toMatchObject({
      replayComplete: true,
      surfaces: 0,
    });
  });
});
