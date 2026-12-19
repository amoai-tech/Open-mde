import { describe, expect, test } from "bun:test";
import { RequestContext } from "@mastra/core/request-context";
import type { ToolExecutionContext } from "@mastra/core/tools";
import {
  createMdeViewingToolDefinitions,
  mdeRentalTools,
  mdeViewingTools,
  PRIVATE_VIEWING_TOOLS_ENABLED,
  selectViewingTools,
} from "../agent-mastra/src/mastra/mde-tools";
import {
  normalizeViewingProposal,
  type ViewingAuthority,
  viewingProposalDigest,
} from "../agent-mastra/src/mastra/rental-contract";
import {
  createViewingDatabase,
  RentalError,
  type RentalErrorCode,
  type ViewingDatabase,
  type ViewingReceiptRow,
  type ViewingRow,
} from "../examples/mde/rentals/db";

const LISTING = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const KEY = "rv:ana-friday-2pm";
// Friday 2 pm in Bogotá (UTC-5) and the same instant in UTC.
const BOGOTA = "2030-12-20T14:00:00-05:00";
const UTC = "2030-12-20T19:00:00Z";

/**
 * The same rules as `mde_private.request_viewing` that matter to the tool: a token names exactly
 * one customer, a key is per customer, the same normalized payload replays the stored receipt, a
 * changed payload conflicts, and one request writes lead + showing together.
 */
class FakeViewingDatabase implements ViewingDatabase {
  receipts = new Map<string, { hash: string; row: ViewingReceiptRow }>();
  viewings: (ViewingRow & { actor: string })[] = [];
  calls = 0;
  /** Commit the write, then lose the response, like a dropped connection. */
  loseNextResponse = false;
  private seq = 0;

  private actor(token: string): string {
    if (!token.startsWith("tok:")) throw new RentalError("UNAUTHENTICATED");
    return token.slice(4);
  }

  async requestViewing(call: Parameters<ViewingDatabase["requestViewing"]>[0]) {
    this.calls++;
    const actor = this.actor(call.actorToken);
    const hash = [call.listingId, call.scheduledAt, call.notes].join("|");
    const id = `${actor}/${call.requestKey}`;
    const stored = this.receipts.get(id);
    let row: ViewingReceiptRow;
    if (stored) {
      if (stored.hash !== hash) throw new RentalError("CONFLICT");
      row = { ...stored.row, idempotent_replay: true };
    } else {
      const n = ++this.seq;
      row = {
        lead_id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
        showing_id: `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
        apartment_id: call.listingId,
        scheduled_at: call.scheduledAt,
        status: "requested",
        idempotent_replay: false,
      };
      this.receipts.set(id, { hash, row });
      this.viewings.push({
        actor,
        viewing_id: row.showing_id,
        apartment_id: row.apartment_id,
        scheduled_at: row.scheduled_at,
        showing_status: "requested",
        lead_status: "new",
        requested_at: `2030-01-01T00:00:0${n}.000000Z`,
      });
    }
    if (this.loseNextResponse) {
      this.loseNextResponse = false;
      throw new RentalError("OUTCOME_UNKNOWN", true);
    }
    return row;
  }

  async listMyViewings(call: Parameters<ViewingDatabase["listMyViewings"]>[0]) {
    const actor = this.actor(call.actorToken);
    return this.viewings
      .filter((v) => v.actor === actor)
      .filter(
        (v) =>
          call.before === null ||
          `${v.requested_at}|${v.viewing_id}` <
            `${call.before.at}|${call.before.id}`,
      )
      .sort((a, b) => b.requested_at.localeCompare(a.requested_at))
      .slice(0, call.limit);
  }

  async close() {}
}

/**
 * Trusted server state: the customer comes from the verified run and an approval exists only
 * because the server recorded the customer's decision on exactly one digest. Nothing here reads
 * the tool input for identity or consent.
 */
class FakeAuthority implements ViewingAuthority<ToolExecutionContext> {
  approvals = new Map<string, string>();
  approve(actor: string, raw: unknown) {
    this.approvals.set(
      `${actor}:${viewingProposalDigest(normalizeViewingProposal(raw))}`,
      actor,
    );
  }
  private actor(context: ToolExecutionContext): string {
    const actor = context.requestContext?.get("verifiedActor");
    if (typeof actor !== "string") throw new RentalError("UNAUTHENTICATED");
    return actor;
  }
  async authorizeRequest(
    _proposal: unknown,
    digest: string,
    context: ToolExecutionContext,
  ) {
    const actor = this.actor(context);
    if (this.approvals.get(`${actor}:${digest}`) !== actor)
      throw new RentalError("FORBIDDEN");
    return `tok:${actor}`;
  }
  async authorizeRead(context: ToolExecutionContext) {
    return `tok:${this.actor(context)}`;
  }
}

function as(actor?: string): ToolExecutionContext {
  const requestContext = new RequestContext();
  if (actor) requestContext.set("verifiedActor", actor);
  return { requestContext } as ToolExecutionContext;
}

function setup() {
  const database = new FakeViewingDatabase();
  const authority = new FakeAuthority();
  const { requestViewingTool, listMyViewingsTool } =
    createMdeViewingToolDefinitions(database, authority);
  const request = (input: unknown, actor?: string) =>
    requestViewingTool.execute?.(input as never, as(actor)) as Promise<{
      status: string;
      replayed: boolean;
      receipt: { leadId: string; showingId: string; scheduledAt: string };
    }>;
  const list = (input: unknown, actor?: string) =>
    listMyViewingsTool.execute?.(input as never, as(actor)) as Promise<{
      viewings: { viewingId: string }[];
      empty: boolean;
      nextCursor: string | null;
    }>;
  return { database, authority, request, list, requestViewingTool };
}

async function code(run: () => Promise<unknown>): Promise<RentalErrorCode> {
  try {
    await run();
  } catch (error) {
    if (error instanceof RentalError) return error.code;
    throw error;
  }
  throw new Error("expected a rejection");
}

/** A schema-invalid call comes back as the tool's validation error; the service is never reached. */
async function expectValidationError(
  run: () => Promise<unknown>,
): Promise<void> {
  const result = await run();
  expect(result).toMatchObject({
    error: true,
    validationErrors: expect.anything(),
  });
}

const proposal = { listingId: LISTING, scheduledAt: BOGOTA, requestKey: KEY };

describe("private viewing tools stay off", () => {
  test("customers get only the two read tools until the switch is turned on", () => {
    expect(PRIVATE_VIEWING_TOOLS_ENABLED).toBe(false);
    expect(Object.keys(mdeRentalTools).sort()).toEqual([
      "getRentalDetails",
      "searchRentals",
    ]);
    expect(mdeViewingTools).toEqual({});
  });

  test("turning the switch on without a verified authority fails closed", () => {
    expect(() => selectViewingTools(true, undefined)).toThrow();
  });

  test("the tools have their stable ids and ask for native approval", () => {
    const { database, authority } = setup();
    const tools = createMdeViewingToolDefinitions(database, authority);
    expect(tools.requestViewingTool.id).toBe("requestViewing");
    expect(tools.requestViewingTool.requireApproval).toBe(true);
    expect(tools.listMyViewingsTool.id).toBe("listMyViewings");
  });
});

describe("requestViewing: consent comes from trusted state", () => {
  test("no recorded approval means no business write", async () => {
    const t = setup();
    expect(await code(() => t.request(proposal, "ana"))).toBe("FORBIDDEN");
    expect(t.database.calls).toBe(0);
  });

  test("a model or client flag in the input is not consent", async () => {
    const t = setup();
    for (const extra of [
      { approved: true },
      { consent: "yes" },
      { actor: "ana" },
    ]) {
      await expectValidationError(() =>
        t.request({ ...proposal, ...extra }, "ana"),
      );
    }
    expect(t.database.calls).toBe(0);
  });

  test("an unauthenticated run and another customer's approval write nothing", async () => {
    const t = setup();
    t.authority.approve("ana", proposal);
    expect(await code(() => t.request(proposal))).toBe("UNAUTHENTICATED");
    expect(await code(() => t.request(proposal, "carlos"))).toBe("FORBIDDEN");
    expect(t.database.calls).toBe(0);
  });

  test("an altered proposal cannot ride on the approved one", async () => {
    const t = setup();
    t.authority.approve("ana", proposal);
    for (const altered of [
      { ...proposal, scheduledAt: "2030-12-20T15:00:00-05:00" },
      { ...proposal, listingId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" },
      { ...proposal, notes: "Please call first" },
      { ...proposal, requestKey: "rv:another-key" },
    ]) {
      expect(await code(() => t.request(altered, "ana"))).toBe("FORBIDDEN");
    }
    expect(t.database.calls).toBe(0);
  });

  test("invalid input is refused before authority or database", async () => {
    const t = setup();
    for (const bad of [
      { ...proposal, scheduledAt: "2030-12-20T14:00:00" },
      { ...proposal, listingId: "not-a-uuid" },
      { ...proposal, requestKey: "short" },
      { ...proposal, notes: "x".repeat(2001) },
    ]) {
      expect(await code(async () => normalizeViewingProposal(bad))).toBe(
        "INVALID_INPUT",
      );
      await expectValidationError(() => t.request(bad, "ana"));
    }
    expect(t.database.calls).toBe(0);
  });
});

describe("requestViewing: receipt, replay and conflict", () => {
  test("an approved proposal saves one requested receipt, never a confirmation", async () => {
    const t = setup();
    t.authority.approve("ana", proposal);
    const result = await t.request(proposal, "ana");
    expect(result.status).toBe("requested");
    expect(result.replayed).toBe(false);
    expect(result.receipt.scheduledAt).toBe("2030-12-20T19:00:00.000Z");
    expect(t.database.viewings).toHaveLength(1);
  });

  test("the same key replays the same receipt, also at another offset", async () => {
    const t = setup();
    t.authority.approve("ana", proposal);
    const first = await t.request(proposal, "ana");
    const again = await t.request(proposal, "ana");
    const sameInstant = await t.request(
      { ...proposal, scheduledAt: UTC },
      "ana",
    );
    // The UTC spelling is the same instant, so it hits the same approval digest and receipt.
    expect(sameInstant.receipt).toEqual(first.receipt);
    expect(again.receipt).toEqual(first.receipt);
    expect(again.replayed).toBe(true);
    expect(t.database.viewings).toHaveLength(1);
  });

  test("a changed payload under the same key conflicts and writes nothing new", async () => {
    const t = setup();
    t.authority.approve("ana", proposal);
    await t.request(proposal, "ana");
    const changed = { ...proposal, notes: "Different note" };
    t.authority.approve("ana", changed);
    expect(await code(() => t.request(changed, "ana"))).toBe("CONFLICT");
    expect(t.database.viewings).toHaveLength(1);
  });

  test("a request key belongs to one customer, never to another's receipt", async () => {
    const t = setup();
    const carlosProposal = { ...proposal, notes: "Carlos note" };
    t.authority.approve("ana", proposal);
    t.authority.approve("carlos", carlosProposal);
    const ana = await t.request(proposal, "ana");
    // Same key and same time as Ana, but a different customer and note: no conflict or replay.
    const carlos = await t.request(carlosProposal, "carlos");
    expect(carlos.status).toBe("requested");
    expect(carlos.replayed).toBe(false);
    expect(carlos.receipt.showingId).not.toBe(ana.receipt.showingId);
    expect(carlos.receipt.leadId).not.toBe(ana.receipt.leadId);
    // Same key and same payload for a third customer still writes their own request.
    t.authority.approve("dana", proposal);
    const dana = await t.request(proposal, "dana");
    expect(dana.replayed).toBe(false);
    expect(dana.receipt.showingId).not.toBe(ana.receipt.showingId);
    // Each customer's history and replay stay on their own contract.
    expect((await t.list({}, "ana")).viewings.map((v) => v.viewingId)).toEqual([
      ana.receipt.showingId,
    ]);
    expect(
      (await t.list({}, "carlos")).viewings.map((v) => v.viewingId),
    ).toEqual([carlos.receipt.showingId]);
    const again = await t.request(proposal, "ana");
    expect(again.replayed).toBe(true);
    expect(again.receipt).toEqual(ana.receipt);
    expect(t.database.viewings).toHaveLength(3);
  });

  test("a lost response is an unknown outcome, readable back and retryable with the same key", async () => {
    const t = setup();
    t.authority.approve("ana", proposal);
    t.database.loseNextResponse = true;
    expect(await code(() => t.request(proposal, "ana"))).toBe(
      "OUTCOME_UNKNOWN",
    );
    // Read back: the saved request is there.
    const history = await t.list({}, "ana");
    expect(history.viewings).toHaveLength(1);
    // Retry: the same receipt, not a second request.
    const retry = await t.request(proposal, "ana");
    expect(retry.replayed).toBe(true);
    expect(retry.receipt.showingId).toBe(history.viewings[0]?.viewingId ?? "");
    expect(t.database.viewings).toHaveLength(1);
  });

  test("a receipt that disagrees with the proposal is never presented as a success", async () => {
    const t = setup();
    t.authority.approve("ana", proposal);
    const real = t.database.requestViewing.bind(t.database);
    t.database.requestViewing = async (call) => ({
      ...(await real(call)),
      status: "confirmed",
    });
    expect(await code(() => t.request(proposal, "ana"))).toBe(
      "INVALID_RESPONSE",
    );
  });
});

describe("listMyViewings: own records, bounded pages", () => {
  async function twoCustomers() {
    const t = setup();
    for (const [actor, key] of [
      ["ana", "rv:ana-one"],
      ["ana", "rv:ana-two"],
      ["ana", "rv:ana-three"],
      ["carlos", "rv:carlos-one"],
    ] as const) {
      const p = { ...proposal, requestKey: key };
      t.authority.approve(actor, p);
      await t.request(p, actor);
    }
    return t;
  }

  test("a customer sees only their own, and no history is an honest empty state", async () => {
    const t = await twoCustomers();
    expect((await t.list({}, "ana")).viewings).toHaveLength(3);
    expect((await t.list({}, "carlos")).viewings).toHaveLength(1);
    const none = await t.list({}, "dana");
    expect(none).toMatchObject({ viewings: [], empty: true, nextCursor: null });
    expect(await code(() => t.list({}))).toBe("UNAUTHENTICATED");
  });

  test("pages are bounded, ordered and never repeat a row", async () => {
    const t = await twoCustomers();
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
      const result = await t.list({ limit: 2, cursor }, "ana");
      seen.push(...result.viewings.map((v) => v.viewingId));
      if (result.nextCursor === null) break;
      cursor = result.nextCursor;
    }
    expect(seen).toHaveLength(3);
    expect(new Set(seen).size).toBe(3);
  });

  test("a hand-made cursor is refused, and another customer's cursor shows only own rows", async () => {
    const t = await twoCustomers();
    expect(await code(() => t.list({ cursor: "garbage" }))).toBe(
      "UNAUTHENTICATED",
    );
    expect(await code(() => t.list({ cursor: "garbage" }, "ana"))).toBe(
      "INVALID_INPUT",
    );
    const anasAll = (await t.list({}, "ana")).viewings.map((v) => v.viewingId);
    const carlosOwn = (await t.list({}, "carlos")).viewings.map(
      (v) => v.viewingId,
    );
    // Ana's oldest row as the cursor position: Carlos has older rows to page into than Ana's cursor.
    const anas = await t.list({ limit: 3 }, "ana");
    const shortPage = await t.list({ limit: 2 }, "ana");
    for (const cursor of [anas.nextCursor, shortPage.nextCursor]) {
      if (cursor === null) continue;
      const crossed = await t.list({ cursor }, "carlos");
      // Whatever the position, Carlos only ever gets his own rows, never one of Ana's.
      expect(
        crossed.viewings.every((v) => carlosOwn.includes(v.viewingId)),
      ).toBe(true);
      expect(crossed.viewings.some((v) => anasAll.includes(v.viewingId))).toBe(
        false,
      );
    }
    expect(shortPage.nextCursor).not.toBeNull();
    await expectValidationError(() => t.list({ limit: 51 }, "ana"));
  });
});

describe("input precision", () => {
  test("sub-millisecond time and impossible cursor dates are refused before any database call", async () => {
    const t = setup();
    t.authority.approve("ana", proposal);
    await expectValidationError(() =>
      t.request(
        { ...proposal, scheduledAt: "2030-12-20T14:00:00.123456-05:00" },
        "ana",
      ),
    );
    const impossible = Buffer.from(
      JSON.stringify(["2026-02-30T00:00:00.000000Z", LISTING]),
    ).toString("base64url");
    expect(await code(() => t.list({ cursor: impossible }, "ana"))).toBe(
      "INVALID_INPUT",
    );
    expect(t.database.calls).toBe(0);
  });
});

test("incomplete cursors fail before reserving a database connection", async () => {
  let reservations = 0;
  const db = createViewingDatabase({
    reserve() {
      reservations++;
      throw new Error("unexpected SQL");
    },
  } as unknown as import("bun").SQL);
  for (const before of [
    { at: UTC },
    { id: LISTING },
    {},
    undefined,
    { at: UTC, id: null },
  ]) {
    expect(
      await code(() =>
        db.listMyViewings({
          actorToken: "tok:ana",
          limit: 1,
          before: before as never,
        }),
      ),
    ).toBe("INVALID_INPUT");
  }
  expect(reservations).toBe(0);
});
