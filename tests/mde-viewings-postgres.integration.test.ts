/**
 * The viewing adapter and tools against a real disposable PostgreSQL (SAN-1782).
 * Run by supabase/probes/run_viewing_adapter_local.sh; skipped otherwise. Never a hosted database.
 */

import { expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { connect, createServer, type Socket } from "node:net";
import { SQL } from "bun";
import {
  createViewingTools,
  normalizeViewingProposal,
  type ViewingAuthority,
  viewingProposalDigest,
} from "../agent-mastra/src/mastra/rental-contract";
import {
  createActorResolver,
  createViewingDatabase,
  RentalError,
  type RentalErrorCode,
} from "../examples/mde/rentals/db";

const loginUrl = process.env.MDE_VIEWINGS_QA_URL;
const resolverUrl = process.env.MDE_VIEWINGS_QA_RESOLVER_URL;
const adminUrl = process.env.MDE_VIEWINGS_QA_ADMIN_URL;
const DATABASE = "mde_viewing_adapter_qa";
const SECRET = "qa-actor-token-secret-0123456789abcdef";
const ANA = "11111111-1111-4111-8111-111111111111";
const CARLOS = "22222222-2222-4222-8222-222222222222";
const OWNER_BROKER = "33333333-3333-4333-8333-333333333333";
const LISTING = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const FUTURE = "2040-12-20T14:00:00-05:00";

/** Only a loopback container with the disposable database name is ever accepted. */
function disposable(raw: string | undefined, user: string): URL {
  const url = new URL(raw ?? "");
  if (
    url.protocol !== "postgresql:" ||
    url.hostname !== "127.0.0.1" ||
    !url.port ||
    url.pathname !== `/${DATABASE}` ||
    decodeURIComponent(url.username) !== user ||
    url.search ||
    url.hash
  ) {
    throw new Error("Only the disposable viewing adapter fixture is allowed");
  }
  return url;
}

function pool(url: URL, max = 4): SQL {
  return new SQL({
    url: url.toString(),
    database: DATABASE,
    max,
    connectionTimeout: 5,
  });
}

/** Signs exactly what `mde_private.verify_actor_token` verifies, with the disposable key. */
function sign(sub: string, lifetimeSeconds = 55, issuedAgo = 0): string {
  const iat = Math.floor(Date.now() / 1000) - issuedAgo;
  const payload = Buffer.from(
    JSON.stringify({
      sub,
      aud: "mde-mastra",
      iss: "mde-profile",
      iat,
      exp: iat + lifetimeSeconds,
    }),
  ).toString("hex");
  return `${payload}.${createHmac("sha256", SECRET).update(payload).digest("hex")}`;
}

/** Trusted state: approvals are recorded by digest for one customer, as the server would. */
function authority(): ViewingAuthority<string> & {
  approve(actor: string, raw: unknown): void;
} {
  const approvals = new Map<string, string>();
  return {
    approve(actor, raw) {
      approvals.set(
        viewingProposalDigest(normalizeViewingProposal(raw)),
        actor,
      );
    },
    async authorizeRequest(_proposal, digest, actor) {
      if (approvals.get(digest) !== actor) throw new RentalError("FORBIDDEN");
      return sign(actor);
    },
    async authorizeRead(actor) {
      return sign(actor);
    },
  };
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

/** Forwards to PostgreSQL; once the request has been sent and its COMMIT forwarded, drops the reply and the socket. */
async function lossyProxy(target: URL) {
  const sockets = new Set<Socket>();
  let armed = false;
  let dropping = false;
  const server = createServer((client) => {
    const upstream = connect(Number(target.port), target.hostname);
    sockets.add(client).add(upstream);
    client.on("data", (chunk) => {
      if (chunk.includes("select mde_private.request_viewing(")) armed = true;
      // Let the COMMIT reach the server, then lose everything it answers.
      if (armed && chunk.includes("COMMIT")) dropping = true;
      upstream.write(chunk);
    });
    upstream.on("data", (chunk) => {
      if (dropping) {
        client.destroy();
        upstream.destroy();
      } else client.write(chunk);
    });
    for (const s of [client, upstream]) s.on("error", () => s.destroy());
    client.on("close", () => upstream.destroy());
    upstream.on("close", () => client.destroy());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  return {
    url: new URL(target.toString().replace(`:${target.port}/`, `:${port}/`)),
    stop: () => {
      for (const s of sockets) s.destroy();
      server.close();
    },
  };
}

test.skipIf(!loginUrl || !adminUrl)(
  "the restricted login saves one atomic requested viewing and isolates customers",
  async () => {
    const login = disposable(loginUrl, "mde_business_login");
    const admin = pool(disposable(adminUrl, "postgres"), 2);
    const sql = pool(login);
    const database = createViewingDatabase(sql);
    const approved = authority();
    const tools = createViewingTools({ database, authority: approved });
    const truth = async () => ({
      leads: Number((await admin`select count(*) from public.leads`)[0].count),
      showings: Number(
        (await admin`select count(*) from public.showings`)[0].count,
      ),
      receipts: Number(
        (await admin`select count(*) from public.idempotency_keys`)[0].count,
      ),
    });
    try {
      const proposal = {
        listingId: LISTING,
        scheduledAt: FUTURE,
        notes: "  Ring twice  ",
        requestKey: "rv:int-ana-1",
      };

      // No recorded approval, forged and expired tokens: zero business writes.
      expect(await code(() => tools.requestViewing(proposal, ANA))).toBe(
        "FORBIDDEN",
      );
      expect(await truth()).toEqual({ leads: 0, showings: 0, receipts: 0 });
      for (const actorToken of [`${sign(ANA)}x`, sign(ANA, 10, 30)]) {
        expect(
          await code(() =>
            database.requestViewing({
              actorToken,
              listingId: LISTING,
              scheduledAt: new Date(FUTURE).toISOString(),
              notes: null,
              requestKey: "rv:int-bad-token",
            }),
          ),
        ).toBe("UNAUTHENTICATED");
      }
      expect(await truth()).toEqual({ leads: 0, showings: 0, receipts: 0 });

      const permissions = await admin`
        select p.proname as name,
          has_function_privilege('mde_business_login',p.oid,'EXECUTE') as allowed,
          has_function_privilege('mde_rental_reader',p.oid,'EXECUTE') as reader
        from pg_proc p where p.pronamespace='mde_private'::regnamespace
          and p.proname in ('request_viewing','list_my_viewings') order by p.proname`;
      expect([...permissions]).toEqual([
        { name: "list_my_viewings", allowed: true, reader: false },
        { name: "request_viewing", allowed: true, reader: false },
      ]);

      // Corrupt only the final return in this disposable database, after all three inserts.
      const [rpc] = await admin`select pg_get_functiondef(p.oid) as definition
        from pg_proc p where p.pronamespace='mde_private'::regnamespace and p.proname='request_viewing'`;
      const original = String(rpc.definition);
      const end =
        "return v_response || jsonb_build_object('idempotent_replay', false);";
      expect(original).toContain(end);
      approved.approve(ANA, proposal);
      try {
        for (const expression of [
          "to_jsonb('broken'::text)",
          "'[]'::jsonb",
          "v_response",
          "v_response || jsonb_build_object('idempotent_replay', false, 'lead_id', 'invalid')",
          "v_response || jsonb_build_object('idempotent_replay', false, 'apartment_id', gen_random_uuid())",
          "v_response || jsonb_build_object('idempotent_replay', false, 'scheduled_at', v_scheduled + interval '1 microsecond')",
          "v_response || jsonb_build_object('idempotent_replay', false, 'status', 'confirmed')",
        ]) {
          await admin.unsafe(original.replace(end, `return ${expression};`));
          expect(await code(() => tools.requestViewing(proposal, ANA))).toBe(
            "INVALID_RESPONSE",
          );
          expect(await truth()).toEqual({ leads: 0, showings: 0, receipts: 0 });
        }
      } finally {
        await admin.unsafe(original);
      }

      // Approved: one lead + showing + receipt, status requested, routed to the listing's broker.
      approved.approve(ANA, proposal);
      const first = await tools.requestViewing(proposal, ANA);
      expect(first.status).toBe("requested");
      expect(first.replayed).toBe(false);
      expect(await truth()).toEqual({ leads: 1, showings: 1, receipts: 1 });
      const [stored] = await admin`
        select l.id as lead_id, l.user_id, l.assigned_agent_id, l.status as lead_status,
               s.id as showing_id, s.status, s.renter_notes, s.scheduled_at
        from public.leads l join public.showings s on s.lead_id = l.id`;
      expect(stored.showing_id).toBe(first.receipt.showingId);
      expect(stored.lead_id).toBe(first.receipt.leadId);
      expect(stored.status).toBe("requested");
      expect(stored.user_id).toBe(ANA);
      expect(stored.assigned_agent_id).toBe(OWNER_BROKER);
      expect(stored.renter_notes).toBe("Ring twice");
      expect(new Date(stored.scheduled_at).toISOString()).toBe(
        first.receipt.scheduledAt,
      );

      // Same key, same instant at another offset: the same receipt, no new rows.
      const sameInstant = {
        ...proposal,
        scheduledAt: new Date(FUTURE).toISOString(),
      };
      approved.approve(ANA, sameInstant);
      const replay = await tools.requestViewing(sameInstant, ANA);
      expect(replay.replayed).toBe(true);
      expect(replay.receipt).toEqual(first.receipt);
      expect(await truth()).toEqual({ leads: 1, showings: 1, receipts: 1 });

      // A changed payload under the same key conflicts.
      const changed = { ...proposal, notes: "Different" };
      approved.approve(ANA, changed);
      expect(await code(() => tools.requestViewing(changed, ANA))).toBe(
        "CONFLICT",
      );

      // Unknown listing and a past time are refused with their own codes.
      const missing = {
        ...proposal,
        listingId: "99999999-9999-4999-8999-999999999999",
        requestKey: "rv:int-missing",
      };
      approved.approve(ANA, missing);
      expect(await code(() => tools.requestViewing(missing, ANA))).toBe(
        "NOT_FOUND",
      );
      const past = {
        ...proposal,
        scheduledAt: "2001-01-01T00:00:00Z",
        requestKey: "rv:int-past",
      };
      approved.approve(ANA, past);
      expect(await code(() => tools.requestViewing(past, ANA))).toBe(
        "INVALID_INPUT",
      );
      expect(await truth()).toEqual({ leads: 1, showings: 1, receipts: 1 });

      // Two concurrent calls with one key commit exactly one request.
      const race = { ...proposal, requestKey: "rv:int-race" };
      approved.approve(ANA, race);
      const both = await Promise.all([
        tools.requestViewing(race, ANA),
        tools.requestViewing(race, ANA),
      ]);
      expect(both.map((r) => r.replayed).sort()).toEqual([false, true]);
      expect(both[0].receipt).toEqual(both[1].receipt);
      expect(await truth()).toEqual({ leads: 2, showings: 2, receipts: 2 });

      // Carlos: his own empty history, his own request, and nothing of Ana's anywhere.
      expect((await tools.listMyViewings({}, CARLOS)).empty).toBe(true);
      const carlosProposal = { ...proposal, requestKey: "rv:int-carlos-1" };
      approved.approve(CARLOS, carlosProposal);
      const carlos = await tools.requestViewing(carlosProposal, CARLOS);
      expect(await code(() => tools.requestViewing(carlosProposal, ANA))).toBe(
        "FORBIDDEN",
      );
      const carlosHistory = await tools.listMyViewings({}, CARLOS);
      expect(carlosHistory.viewings.map((v) => v.viewingId)).toEqual([
        carlos.receipt.showingId,
      ]);
      // The same key belongs to one customer: Carlos reusing Ana's key with a different
      // payload is neither her receipt nor a conflict between customers.
      const sharedKey = {
        ...proposal,
        notes: "Carlos with the same key",
        requestKey: "rv:int-ana-1",
      };
      approved.approve(CARLOS, sharedKey);
      const carlosWithSharedKey = await tools.requestViewing(sharedKey, CARLOS);
      expect(carlosWithSharedKey.replayed).toBe(false);
      expect(carlosWithSharedKey.receipt.showingId).not.toBe(
        first.receipt.showingId,
      );
      // Ana's own key still replays her original receipt, not Carlos's.
      const anaReplay = await tools.requestViewing(proposal, ANA);
      expect(anaReplay.replayed).toBe(true);
      expect(anaReplay.receipt).toEqual(first.receipt);
      expect(await truth()).toEqual({ leads: 4, showings: 4, receipts: 4 });
      // Ana's token cannot be re-pointed at Carlos: swapping the signed subject is a forgery.
      const forged = `${Buffer.from(JSON.stringify({ sub: CARLOS }), "utf8").toString("hex")}.${sign(ANA).split(".")[1]}`;
      expect(
        await code(() =>
          database.listMyViewings({
            actorToken: forged,
            limit: 5,
            before: null,
          }),
        ),
      ).toBe("UNAUTHENTICATED");

      // Ana's history: own rows only, newest first, two pages with no repeat and no gap.
      const page1 = await tools.listMyViewings({ limit: 1 }, ANA);
      expect(page1.viewings).toHaveLength(1);
      expect(page1.nextCursor).not.toBeNull();
      const page2 = await tools.listMyViewings(
        { limit: 1, cursor: page1.nextCursor ?? "" },
        ANA,
      );
      const page3 = await tools.listMyViewings(
        { limit: 1, cursor: page2.nextCursor ?? "" },
        ANA,
      );
      const ids = [...page1.viewings, ...page2.viewings, ...page3.viewings].map(
        (v) => v.viewingId,
      );
      expect(new Set(ids).size).toBe(2);
      expect(page3.viewings).toHaveLength(0);
      expect(ids).not.toContain(carlos.receipt.showingId);
      expect(ids).toContain(first.receipt.showingId);
    } finally {
      await database.close();
      await admin.close();
    }
  },
);

test.skipIf(!loginUrl || !adminUrl)(
  "a response lost after the commit is an unknown outcome that the same key reads back",
  async () => {
    const login = disposable(loginUrl, "mde_business_login");
    const admin = pool(disposable(adminUrl, "postgres"), 2);
    const proxy = await lossyProxy(login);
    const lossy = createViewingDatabase(pool(proxy.url, 1));
    const direct = createViewingDatabase(pool(login, 2));
    const approved = authority();
    const lossyTools = createViewingTools({
      database: lossy,
      authority: approved,
    });
    const directTools = createViewingTools({
      database: direct,
      authority: approved,
    });
    try {
      const proposal = {
        listingId: LISTING,
        scheduledAt: FUTURE,
        requestKey: "rv:int-lost-response",
      };
      approved.approve(ANA, proposal);
      expect(await code(() => lossyTools.requestViewing(proposal, ANA))).toBe(
        "OUTCOME_UNKNOWN",
      );
      // The write committed: it can be read back, and the same key returns that very receipt.
      const [{ count }] =
        await admin`select count(*) from public.leads where idempotency_key = 'rv:int-lost-response'`;
      expect(Number(count)).toBe(1);
      const retry = await directTools.requestViewing(proposal, ANA);
      expect(retry.replayed).toBe(true);
      const history = await directTools.listMyViewings({ limit: 50 }, ANA);
      expect(history.viewings.map((v) => v.viewingId)).toContain(
        retry.receipt.showingId,
      );
      const [{ count: after }] =
        await admin`select count(*) from public.leads where idempotency_key = 'rv:int-lost-response'`;
      expect(Number(after)).toBe(1);
    } finally {
      proxy.stop();
      await lossy.close().catch(() => undefined);
      await direct.close();
      await admin.close();
    }
  },
);

test.skipIf(!resolverUrl)(
  "the resolver login maps a verified native identity to one profile and nothing else",
  async () => {
    const resolver = createActorResolver(
      pool(disposable(resolverUrl, "mde_actor_resolver_login"), 2),
    );
    try {
      expect(await resolver.resolveProfileActor("native-customer-ana")).toBe(
        "66666666-6666-4666-8666-666666666666",
      );
      expect(await resolver.resolveProfileActor("native-nobody")).toBeNull();
    } finally {
      await resolver.close();
    }
  },
);

test.skipIf(!resolverUrl || !adminUrl)(
  "resolver privilege drift fails closed as a configuration fault, not a denial",
  async () => {
    const admin = pool(disposable(adminUrl, "postgres"), 1);
    const resolver = createActorResolver(
      pool(disposable(resolverUrl, "mde_actor_resolver_login"), 1),
    );
    const widened =
      "mde_private.request_viewing(text, uuid, timestamptz, text, text)";
    try {
      await admin.unsafe(
        `grant execute on function ${widened} to mde_actor_resolver`,
      );
      expect(
        await code(() => resolver.resolveProfileActor("native-customer-ana")),
      ).toBe("CONFIGURATION");
    } finally {
      await admin.unsafe(
        `revoke execute on function ${widened} from mde_actor_resolver`,
      );
      await resolver.close();
      await admin.close();
    }
    const again = createActorResolver(
      pool(disposable(resolverUrl, "mde_actor_resolver_login"), 1),
    );
    try {
      expect(await again.resolveProfileActor("native-customer-ana")).toBe(
        "66666666-6666-4666-8666-666666666666",
      );
    } finally {
      await again.close();
    }
  },
);
