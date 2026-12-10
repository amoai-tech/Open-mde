import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";

const surfaceSelector = "[data-generative-ui-chat-surface]";
const editorSelector = '[data-slot="composer-input"] [role="textbox"]';

// Only retain native events for the fresh QA conversation. Raw arguments and
// receipts are ephemeral; summaries and assertion messages never expose them.
export function classifyOperations(argsText) {
  let args;
  try {
    args = JSON.parse(argsText);
  } catch {
    return "invalid_outer_json";
  }
  if (args?.operations === undefined) return "missing_operations";
  if (typeof args.operations === "string") {
    try {
      return Array.isArray(JSON.parse(args.operations))
        ? "encoded_array"
        : "invalid_operations_type";
    } catch {
      return "malformed_operations_string";
    }
  }
  if (!Array.isArray(args.operations)) return "invalid_operations_type";
  return args.operations.length ? "array" : "empty_operations";
}

function collectToolEvent(calls, event) {
  const id = event.toolCallId;
  if (event.type === "TOOL_CALL_START" && typeof id === "string") {
    calls.set(id, { name: event.toolCallName, args: "", ended: false });
  }
  const call = calls.get(id);
  if (
    event.type === "TOOL_CALL_ARGS" &&
    call &&
    typeof event.delta === "string"
  )
    call.args += event.delta;
  if (event.type === "TOOL_CALL_END" && call) call.ended = true;
  if (event.type === "TOOL_CALL_RESULT" && call)
    call.result = event.content ?? event.result;
}

function parseJson(value) {
  try {
    return typeof value === "string" ? JSON.parse(value) : value;
  } catch {
    return undefined;
  }
}

function drawDiagnostic(draw, ops, receipt) {
  return {
    argumentShape: classifyOperations(draw.args),
    argumentBytes: Buffer.byteLength(draw.args),
    ended: draw.ended,
    operationCount: Array.isArray(ops) ? ops.length : null,
    receiptStatus: ["rendered", "error"].includes(receipt?.status)
      ? receipt.status
      : "unknown",
    applied: Number.isInteger(receipt?.applied) ? receipt.applied : null,
    rejected: Array.isArray(receipt?.rejected) ? receipt.rejected.length : null,
  };
}

function acceptedDraw(draw, ops, receipt) {
  return (
    draw.ended &&
    Array.isArray(ops) &&
    ops.length > 0 &&
    ops.every(
      (op) =>
        op &&
        typeof op === "object" &&
        !Array.isArray(op) &&
        op.version === "1.0",
    ) &&
    receipt?.status === "rendered" &&
    Number.isInteger(receipt.applied) &&
    receipt.applied === ops.length &&
    Array.isArray(receipt.rejected) &&
    receipt.rejected.length === 0
  );
}

function collectCards(ops, titles, links) {
  for (const op of ops) {
    const components =
      op.createSurface?.components ?? op.updateComponents?.components;
    if (!Array.isArray(components)) continue;
    for (const card of components) {
      if (
        card?.component !== "EntityCard" ||
        typeof card.title !== "string" ||
        typeof card.description !== "string"
      )
        continue;
      titles.add(card.title);
      if (typeof card.href === "string" && card.onClick === undefined)
        links.set(card.title, card.href);
      else links.delete(card.title);
    }
  }
}

function summarizeDraws(calls) {
  const draws = [...calls.values()].filter((c) => c.name === "render_ui");
  const titles = new Set();
  const links = new Map();
  const diagnostics = [];
  let accepted = 0;
  for (const draw of draws) {
    const receipt = parseJson(draw.result);
    const ops = parseJson(draw.args)?.operations;
    diagnostics.push(drawDiagnostic(draw, ops, receipt));
    if (!acceptedDraw(draw, ops, receipt)) continue;
    accepted++;
    collectCards(ops, titles, links);
  }
  return {
    draws: draws.length,
    titles: [...titles],
    links,
    accepted,
    invalid: draws.length - accepted,
    diagnostics,
  };
}

export function renderTrace({ live = false } = {}) {
  const calls = new Map();
  const seen = new Set();
  let topic;
  let frames = 0;
  let outcome;
  let runId;
  let surfaces = 0;
  let replayComplete = false;
  let finish;
  const completion = new Promise((resolve) => {
    finish = resolve;
  });
  return {
    join(frame) {
      try {
        const envelope = JSON.parse(frame.toString());
        if (
          !topic &&
          envelope[3] === "phx_join" &&
          typeof envelope[2] === "string" &&
          envelope[2].startsWith("thread:")
        )
          topic = envelope[2];
      } catch {
        // Ignore non-Phoenix sockets.
      }
    },
    ingest(frame) {
      let event;
      frames++;
      try {
        const envelope = JSON.parse(frame.toString());
        if (!topic || envelope[2] !== topic) return;
        if (envelope[3] === "replay_complete") replayComplete = true;
        if (envelope[3] !== "ag_ui_event") return;
        event = envelope[4];
      } catch {
        return;
      }
      if (!event || typeof event !== "object") return;
      const eventId = event.metadata?.cpki_event_id;
      if (typeof eventId === "string") {
        if (seen.has(eventId)) return;
        seen.add(eventId);
      }
      const eventRunId = event.runId ?? event.run_id;
      if (live) {
        if (
          event.type === "RUN_STARTED" &&
          !event.subagentRunId &&
          typeof eventRunId === "string" &&
          eventRunId &&
          !runId
        )
          runId = eventRunId;
        if (!runId || outcome) return;
        if (eventRunId && eventRunId !== runId) return;
        if (
          event.subagentRunId &&
          ["RUN_STARTED", "RUN_FINISHED", "RUN_ERROR"].includes(event.type)
        )
          return;
        if (event.type === "RUN_FINISHED" && eventRunId !== runId) return;
      }
      collectToolEvent(calls, event);
      if (
        event.type === "ACTIVITY_SNAPSHOT" &&
        event.activityType === "generative-ui-surface"
      )
        surfaces++;
      if (event.type === "RUN_FINISHED") outcome = "finished";
      if (event.type === "RUN_ERROR") outcome = "failed";
      if (outcome) finish(outcome);
    },
    async waitForOutcome(timeout = 120_000) {
      let timer;
      try {
        await Promise.race([
          completion,
          new Promise((resolve) => {
            timer = setTimeout(resolve, timeout);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
      return outcome;
    },
    get outcome() {
      return outcome;
    },
    summarize() {
      const { draws, titles, links, accepted, invalid, diagnostics } =
        summarizeDraws(calls);
      return {
        outcome,
        frames,
        topicBound: Boolean(topic),
        surfaces,
        replayComplete,
        draws,
        accepted,
        invalid,
        diagnostics,
        guide: [...calls.values()].some(
          (c) => c.name === "read_ui_guide" && c.ended && c.result != null,
        ),
        research: [...calls.values()].some(
          (c) =>
            typeof c.name === "string" &&
            c.name.startsWith("mcp__exa__web_search") &&
            c.ended &&
            c.result != null,
        ),
        titles,
        links,
      };
    },
  };
}

async function waitForOutcome(trace) {
  await trace.waitForOutcome();
  const { outcome, frames, topicBound, replayComplete, diagnostics } =
    trace.summarize();
  assert(
    outcome === "finished",
    `Native rendering run did not finish successfully: ${JSON.stringify({ frames, topicBound, outcome, replayComplete, diagnostics })}`,
  );
}

// The pinned EntityCard is a div with role=link; Enter calls window.open, not an anchor href.
// Capture the requested destination synchronously without visiting the external site.
export async function verifyCardDestination(card, expected) {
  const destination = await card.evaluate((element) => {
    const original = window.open;
    const opened = [];
    try {
      window.open = (url) => {
        opened.push(String(url));
        return null;
      };
      element.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true,
        }),
      );
      return opened.length === 1 ? opened[0] : null;
    } finally {
      window.open = original;
    }
  });
  let matches = false;
  try {
    matches =
      typeof destination === "string" &&
      new URL(destination).href === new URL(expected).href;
  } catch {
    /* malformed destinations fail closed */
  }
  assert(
    matches,
    "Research card destination does not match its rendered source URL",
  );
}

export async function verifyCards(page, titles, links) {
  const surface = page.locator(surfaceSelector);
  await surface.first().waitFor({ timeout: 20_000 });
  for (const title of titles) {
    const card = surface
      .locator("[data-a2ui-entity-card]")
      .filter({ has: page.getByText(title, { exact: true }) });
    await card.first().waitFor({ timeout: 10_000 });
    assert((await card.count()) === 1, "Native card missing or duplicated");
    if (links) {
      let url;
      try {
        url = new URL(links.get(title));
      } catch {
        // Missing or malformed source URL is a failed research card.
      }
      assert(
        url &&
          ["http:", "https:"].includes(url.protocol) &&
          (await card.getAttribute("role")) === "link",
        "Research card missing an external source link",
      );
      await verifyCardDestination(card, url.href);
    }
  }
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "Native rendering caused horizontal overflow",
  );
}

async function discoverBot(ctx, org, setStep) {
  setStep("rendering: native bot discovery");
  const roster = await ctx.request.get(`${org}/bots?search=Ask%20MDE`, {
    maxRedirects: 0,
    timeout: 15_000,
  });
  assert(roster.ok(), "Native bot list unavailable");
  const bots = (await roster.json()).bots.filter(
    (bot) => bot.name === "Ask MDE",
  );
  assert(bots.length === 1, "Expected exactly one Ask MDE bot");

  return bots[0].id;
}

function renderingCases(research, selection) {
  assert(
    !research || !selection || selection === "research",
    "--research can only be combined with --scenario research or no scenario",
  );

  const cases = [1, 10].map((count) => ({
    key: count === 1 ? "one" : "ten",
    name: `${count} synthetic cards`,
    titles: Array.from(
      { length: count },
      (_, i) => `Synthetic QA apartment ${i + 1}`,
    ),
    prompt:
      "QA only: read the native UI guide, then draw " +
      count +
      " native EntityCards for fictional apartments titled Synthetic QA apartment 1 through " +
      "Synthetic QA apartment " +
      count +
      ". Each description is Furnished · 2 bedrooms. No search, image or transaction.",
  }));
  if (research || selection === "research")
    cases.push({
      key: "research",
      name: "public research continuation",
      prompt:
        "QA read-only: search public web listings for furnished two-bedroom apartments " +
        "in Laureles, Medellín, under COP 3 million, using current dates. Use at most three grounded " +
        "results with validated original listing links; do not claim availability without evidence. " +
        "Read the native UI guide and show actual native EntityCards, omit untrusted images. " +
        "Do not book or contact anyone.",
    });

  return selection ? cases.filter((entry) => entry.key === selection) : cases;
}

async function createConversation(ctx, org, botId, scenario, setStep) {
  setStep(`rendering: ${scenario.name} create fresh QA conversation`);
  const created = await ctx.request.post(`${org}/conversations`, {
    data: { botIds: [botId] },
    headers: { "Idempotency-Key": randomUUID() },
    maxRedirects: 0,
    timeout: 15_000,
  });
  assert(created.status() === 201, "Could not create fresh QA conversation");
  const { conversation } = await created.json();
  assert(
    typeof conversation?.id === "string" &&
      /^channel_[a-f0-9-]+$/.test(conversation.id),
    "Invalid native conversation identifier",
  );
  return conversation.id;
}

async function submitScenario(
  page,
  base,
  conversationId,
  scenario,
  trace,
  setStep,
) {
  setStep(`rendering: ${scenario.name} open conversation`);
  await page.goto(`${base}/channel/${conversationId}`, {
    waitUntil: "domcontentloaded",
    timeout: 20_000,
  });
  await page.locator(editorSelector).waitFor({ timeout: 20_000 });
  assert(
    new URL(page.url()).origin === base &&
      new URL(page.url()).pathname === `/channel/${conversationId}`,
    "Unexpected QA conversation destination",
  );
  setStep(`rendering: ${scenario.name} fill native prompt`);
  await page.locator(editorSelector).fill(scenario.prompt, { timeout: 20_000 });
  setStep(`rendering: ${scenario.name} submit native prompt`);
  await page.locator('[data-slot="composer-send"]').click({ timeout: 15_000 });
  setStep(`rendering: ${scenario.name} wait for gateway run outcome`);
  await waitForOutcome(trace);
}

function validateSummary(trace, scenario) {
  const summary = trace.summarize();
  console.log(
    scenario.name +
      ": " +
      JSON.stringify({
        outcome: summary.outcome,
        draws: summary.draws,
        accepted: summary.accepted,
        invalid: summary.invalid,
        surfaces: summary.surfaces,
        cards: summary.titles.length,
        diagnostics: summary.diagnostics,
      }),
  );
  // A later successful call must not conceal the original malformed call.
  assert(
    summary.guide &&
      summary.draws > 0 &&
      summary.invalid === 0 &&
      summary.accepted === summary.draws &&
      summary.surfaces > 0,
    "Native rendering contract failed",
  );
  const titles = scenario.titles ?? summary.titles;
  if (scenario.titles) {
    assert(
      summary.titles.length === titles.length &&
        titles.every((title) => summary.titles.includes(title)),
      "Unexpected synthetic card count or titles",
    );
  } else {
    assert(
      summary.research && titles.length >= 1 && titles.length <= 3,
      "Public research did not produce grounded candidate cards",
    );
  }
  return { titles, links: scenario.titles ? null : summary.links };
}

async function verifyRefresh(
  page,
  base,
  conversationId,
  scenario,
  trace,
  titles,
  links,
  setStep,
) {
  await page.reload({ waitUntil: "domcontentloaded", timeout: 20_000 });
  setStep(`rendering: ${scenario.name} restored composer`);
  await page.locator(editorSelector).waitFor({ timeout: 20_000 });
  assert(
    new URL(page.url()).origin === base &&
      new URL(page.url()).pathname === `/channel/${conversationId}`,
    "Conversation changed after refresh",
  );
  setStep(`rendering: ${scenario.name} restored native cards`);
  try {
    await verifyCards(page, titles, links);
  } catch (error) {
    const replay = trace.summarize();
    console.log(
      `Replay evidence: ${JSON.stringify({
        replayComplete: replay.replayComplete,
        replaySnapshots: replay.surfaces,
        nativeSurfaceCount: await page.locator(surfaceSelector).count(),
      })}`,
    );
    throw error;
  }
}

async function runScenario(ctx, base, conversationId, scenario, setStep) {
  const page = await ctx.newPage();
  let trace = renderTrace({ live: true });
  let phase = "initial render";
  const pageErrors = new Map([
    ["initial render", 0],
    ["refresh", 0],
    ["mobile", 0],
  ]);
  page.on("pageerror", () =>
    pageErrors.set(phase, (pageErrors.get(phase) ?? 0) + 1),
  );
  page.on("websocket", (ws) => {
    ws.on("framesent", ({ payload }) => trace.join(payload));
    ws.on("framereceived", ({ payload }) => trace.ingest(payload));
  });
  try {
    await submitScenario(page, base, conversationId, scenario, trace, setStep);
    const { titles, links } = validateSummary(trace, scenario);
    setStep(`rendering: ${scenario.name} verify actual cards`);
    await verifyCards(page, titles, links);
    setStep(`rendering: ${scenario.name} refresh conversation`);
    phase = "refresh";
    trace = renderTrace();
    await verifyRefresh(
      page,
      base,
      conversationId,
      scenario,
      trace,
      titles,
      links,
      setStep,
    );
    setStep(`rendering: ${scenario.name} mobile layout`);
    phase = "mobile";
    await page.setViewportSize({ width: 390, height: 900 });
    await verifyCards(page, titles, links);
    assert(
      [...pageErrors.values()].every((count) => count === 0),
      `Browser errors during native rendering: ${JSON.stringify(Object.fromEntries(pageErrors))}`,
    );
    console.log(
      `${scenario.name}: visible native cards, refresh and 390px PASS`,
    );
  } finally {
    await page.close();
  }
}

export async function verifyNativeRendering(
  ctx,
  base,
  { research, scenario: selection, repeat },
  setStep,
) {
  const cases = renderingCases(research, selection);
  const org = `${base}/api/v2/organizations/default`;
  const botId = await discoverBot(ctx, org, setStep);
  for (const scenario of Array.from({ length: repeat }, () => cases).flat()) {
    const conversationId = await createConversation(
      ctx,
      org,
      botId,
      scenario,
      setStep,
    );
    await runScenario(ctx, base, conversationId, scenario, setStep);
  }
}
