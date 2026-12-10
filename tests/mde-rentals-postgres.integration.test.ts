import { expect, test } from "bun:test";
import { SQL } from "bun";
import { createRentalDatabase, RentalError } from "../examples/mde/rentals/db";
import {
  type ActorAuthority,
  mintActorToken,
  unavailableActorAuthority,
} from "../examples/mde/rentals/token";
import { createRentalTools } from "../examples/mde/rentals/tools";

/**
 * Real disposable PostgreSQL only, and only when `MDE_RENTALS_QA_URL` names it.
 *
 * The existing run_viewing_local.sh runner starts the pinned disposable image, replays
 * migrations, loads the synthetic SQL fixture, exercises role revocation, and then invokes
 * this adapter test with its generated loopback-only restricted login. Never use hosted data.
 */
const url = process.env.MDE_RENTALS_QA_URL;

const QA_KEY = "qa-actor-token-secret-0123456789abcdef";
const CUSTOMER_A = "11111111-1111-4111-8111-111111111111";
const CUSTOMER_B = "22222222-2222-4222-8222-222222222222";
const LISTING = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function authorityFor(profileId: string, now?: Date): ActorAuthority {
  return {
    tokenForRun: async () => mintActorToken({ profileId, key: QA_KEY, now }),
  };
}

function assertTarget(): void {
  const target = new URL(url!);
  if (
    target.protocol !== "postgresql:" ||
    target.hostname !== "127.0.0.1" ||
    target.pathname !== "/mde_viewing_qa" ||
    decodeURIComponent(target.username) !== "mde_business_login"
  ) {
    throw new Error(
      "Only the disposable loopback rental QA database is allowed",
    );
  }
}

async function searchAndDetails(
  customerA: ReturnType<typeof createRentalTools>,
): Promise<void> {
  const page = await customerA.searchRentals({
    neighborhoodSlug: "qa-laureles",
    currency: "COP",
  });
  expect(page.returned).toBe(2);
  expect(page.listings[0]?.currency).toBe("COP");
  expect(typeof page.listings[0]?.priceMonthly).toBe("number");
  expect(page.listings[0]?.updatedAt).toMatch(/Z$/);

  const filtered = await customerA.searchRentals({
    neighborhoodSlug: "qa-laureles",
    currency: "COP",
    minBedrooms: 2,
    maxMonthly: 3_000_000,
    furnished: true,
  });
  expect(filtered.listings.map((listing) => listing.listingId)).toEqual([
    LISTING,
  ]);
  expect(filtered.listings[0]?.priceMonthly).toBe(2_400_000);
  expect(
    (
      await customerA.searchRentals({
        neighborhoodSlug: "qa-laureles",
        maxMonthly: 1,
        currency: "COP",
      })
    ).returned,
  ).toBe(0);
  const details = await customerA.getRentalDetails({ listingId: LISTING });
  expect(details.found).toBe(true);
  expect(details.listing?.listingId).toBe(LISTING);
  await expect(
    customerA.getRentalDetails({
      listingId: "99999999-9999-4999-8999-999999999999",
    }),
  ).resolves.toEqual({ found: false, listing: null });
}

async function viewingJourney(
  customerA: ReturnType<typeof createRentalTools>,
  customerB: ReturnType<typeof createRentalTools>,
  database: ReturnType<typeof createRentalDatabase>,
  approved: { scheduledAt: string; requestKey: string },
): Promise<void> {
  const { scheduledAt, requestKey } = approved;
  const first = await customerA.requestViewing({
    listingId: LISTING,
    scheduledAt,
    renterNotes: "Integration receipt",
    requestKey,
  });
  expect(first.status).toBe("requested");
  expect(first.idempotentReplay).toBe(false);
  const replay = await customerA.requestViewing({
    listingId: LISTING,
    scheduledAt,
    renterNotes: "Integration receipt",
    requestKey,
  });
  expect(replay.idempotentReplay).toBe(true);
  expect(replay.showingId).toBe(first.showingId);

  const mine = await customerA.listMyViewings({ limit: 50 });
  expect(mine.viewings.some((v) => v.viewingId === first.showingId)).toBe(true);
  const theirs = await customerB.listMyViewings({ limit: 50 });
  expect(theirs.viewings.some((v) => v.viewingId === first.showingId)).toBe(
    false,
  );

  let expired: unknown;
  try {
    await createRentalTools({
      database,
      actorAuthority: authorityFor(CUSTOMER_A, new Date(Date.now() - 120_000)),
    }).listMyViewings({ limit: 1 });
  } catch (error) {
    expired = error;
  }
  expect(expired).toBeInstanceOf(RentalError);
  expect((expired as RentalError).code).toBe("UNAUTHENTICATED");
}

test.skipIf(!url)(
  "restricted login searches, requests and reads back only its own viewings",
  async () => {
    assertTarget();
    const sql = new SQL({ url: url!, max: 2, connectionTimeout: 30 });
    const database = createRentalDatabase(sql);
    // Fixture consent binds the one generated operation in viewingJourney; actual native
    // customer approval is tested separately, never inferred from the token.
    const scheduledAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const requestKey = `rv:integration-${crypto.randomUUID()}`;
    const approved = {
      listingId: LISTING,
      scheduledAt,
      requestKey,
      renterNotes: "Integration receipt",
    };
    const customerA = createRentalTools({
      database,
      actorAuthority: authorityFor(CUSTOMER_A),
      viewingConsent: {
        allowsViewing: async (op) => {
          const claims = JSON.parse(
            Buffer.from(op.actorToken.split(".")[0]!, "hex").toString("utf8"),
          );
          return (
            claims.sub === CUSTOMER_A &&
            op.listingId === approved.listingId &&
            op.scheduledAt === approved.scheduledAt &&
            op.requestKey === approved.requestKey &&
            op.renterNotes === approved.renterNotes
          );
        },
      },
    });
    const customerB = createRentalTools({
      database,
      actorAuthority: authorityFor(CUSTOMER_B),
    });
    try {
      await searchAndDetails(
        createRentalTools({
          database,
          actorAuthority: unavailableActorAuthority(),
        }),
      );
      const before = await customerA.listMyViewings({ limit: 50 });
      await expect(
        createRentalTools({
          database,
          actorAuthority: authorityFor(CUSTOMER_A),
        }).requestViewing(approved),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        customerA.requestViewing({ ...approved, renterNotes: "Altered" }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(await customerA.listMyViewings({ limit: 50 })).toEqual(before);
      await viewingJourney(customerA, customerB, database, approved);
    } finally {
      await database.close();
    }
  },
  30_000,
);

// The disposable runner deliberately disables the SET option for this test.
test.skipIf(!url || process.env.MDE_RENTALS_QA_EXPECT_DRIFT !== "1")(
  "runtime refuses a drifted restricted login",
  async () => {
    assertTarget();
    const database = createRentalDatabase(
      new SQL({ url: url!, max: 1, connectionTimeout: 5 }),
    );
    const tools = createRentalTools({
      database,
      actorAuthority: unavailableActorAuthority(),
    });
    try {
      await expect(
        tools.searchRentals({
          neighborhoodSlug: "qa-laureles",
          currency: "COP",
        }),
      ).rejects.toMatchObject({ code: "CONFIGURATION" });
    } finally {
      await database.close();
    }
  },
);
