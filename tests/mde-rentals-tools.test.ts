import { beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { createHmac } from "node:crypto";
import { verifyOpenBotPerson } from "../examples/mde/data/identity";
import {
  type MyViewingRow,
  type RentalDatabase,
  RentalError,
  type SearchRentalRow,
} from "../examples/mde/rentals/db";
import {
  ACTOR_TOKEN_TTL_SECONDS,
  type ActorAuthority,
  mintActorToken,
  mintActorTokenForVerifiedPerson,
  unavailableActorAuthority,
} from "../examples/mde/rentals/token";
import {
  createRentalTools,
  ListMyViewingsInputSchema,
  mapMyViewingRow,
  mapRentalRow,
  mapViewingReceipt,
  RequestViewingInputSchema,
  SearchRentalsInputSchema,
} from "../examples/mde/rentals/tools";

const PROFILE_ID = "11111111-1111-4111-8111-111111111111";
const LISTING_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const LEAD_ID = "22222222-2222-4222-8222-222222222222";
const SHOWING_ID = "33333333-3333-4333-8333-333333333333";
const KEY = "0123456789abcdef0123456789abcdef";

function rentalRow(overrides: Partial<SearchRentalRow> = {}): SearchRentalRow {
  return {
    id: LISTING_ID,
    title: "QA Laureles two-bedroom",
    description: "Synthetic listing",
    neighborhood: "Laureles",
    city: "Medellín",
    bedrooms: 2,
    bathrooms: "2.000",
    size_sqm: "80.50",
    furnished: true,
    price_monthly: "2400000.00",
    currency: "COP",
    amenities: ["balcony", "gym"],
    pet_friendly: true,
    latitude: "6.2442",
    longitude: "-75.5812",
    source_url: "https://example.invalid/listing",
    image_paths: ["listings/a.jpg", "listings/b.jpg"],
    updated_at: "2026-12-02T17:00:00.123456Z",
    ...overrides,
  };
}

describe("rental row mapping", () => {
  test("parses PostgreSQL numerics and keeps a stable listing identity", () => {
    const listing = mapRentalRow(rentalRow());
    expect(listing.listingId).toBe(LISTING_ID);
    expect(listing.ref).toEqual({
      provider: "mde",
      kind: "rental",
      recordId: LISTING_ID,
    });
    expect(listing.priceMonthly).toBe(2_400_000);
    expect(listing.bathrooms).toBe(2);
    expect(listing.sizeSqm).toBe(80.5);
    expect(listing.bedrooms).toBe(2);
    expect(listing.location).toEqual({
      latitude: 6.2442,
      longitude: -75.5812,
      accuracy: "unknown",
    });
    // Microseconds survive because the query projects UTC ISO text, not a JS Date.
    expect(listing.updatedAt).toBe("2026-12-02T17:00:00.123456Z");
  });

  test("valid canonical measurements are not rejected by arbitrary adapter limits", () => {
    const listing = mapRentalRow(
      rentalRow({
        bedrooms: 1001,
        bathrooms: "999.9",
        size_sqm: "1000001.25",
      }),
    );
    expect(listing.listingId).toBe(LISTING_ID);
    expect(listing.bedrooms).toBe(1001);
    expect(listing.bathrooms).toBe(999.9);
    expect(listing.sizeSqm).toBe(1000001.25);
  });

  test("unknown stays unknown instead of becoming zero or a guess", () => {
    const listing = mapRentalRow(
      rentalRow({
        bedrooms: null,
        bathrooms: "",
        size_sqm: "not-a-number",
        price_monthly: null,
        currency: null,
        latitude: null,
        longitude: "-75.5812",
        source_url: "http://example.invalid/insecure",
        image_paths: null,
        amenities: null,
      }),
    );
    expect(listing.bedrooms).toBeNull();
    expect(listing.bathrooms).toBeNull();
    expect(listing.sizeSqm).toBeNull();
    expect(listing.priceMonthly).toBeNull();
    expect(listing.currency).toBeNull();
    // One coordinate is not a place.
    expect(listing.location).toBeNull();
    // A renderable source is https with no credentials; anything else is omitted.
    expect(listing.sourceUrl).toBeNull();
    expect(listing.photoCount).toBe(0);
    expect(listing.amenities).toEqual([]);
  });

  test("an unusable currency drops the price with it", () => {
    const listing = mapRentalRow(
      rentalRow({ currency: "cop", price_monthly: "2400000" }),
    );
    expect(listing.currency).toBeNull();
    expect(listing.priceMonthly).toBeNull();
  });

  test("a fractional value in an integer column is unknown, not rounded", () => {
    expect(mapRentalRow(rentalRow({ bedrooms: "2.5" })).bedrooms).toBeNull();
  });

  test("photo count drops blanks and stops at the bound without leaking keys", () => {
    const paths = Array.from({ length: 60 }, (_, index) =>
      index === 3 ? " " : `listings/${index}.jpg`,
    );
    const listing = mapRentalRow(rentalRow({ image_paths: paths }));
    expect(listing.photoCount).toBe(50);
    expect(JSON.stringify(listing)).not.toContain("listings/");
  });

  test("canonical long location names preserve the listing and bounded display fields", () => {
    const listing = mapRentalRow(
      rentalRow({ neighborhood: "N".repeat(201), city: "C".repeat(250) }),
    );
    expect(listing.listingId).toBe(LISTING_ID);
    expect(listing.neighborhood).toHaveLength(200);
    expect(listing.city).toHaveLength(200);
    expect(listing.priceMonthly).toBe(2_400_000);
  });

  test("malformed required titles produce a controlled rental error", () => {
    for (const title of [null, undefined, 42]) {
      expect(() =>
        mapRentalRow(rentalRow({ title: title as unknown as string })),
      ).toThrow(new RentalError("UNAVAILABLE"));
    }
  });

  test("a null record version and long title do not fail a real listing", () => {
    const listing = mapRentalRow(
      rentalRow({ updated_at: null, title: "x".repeat(1200) }),
    );
    expect(listing.updatedAt).toBeNull();
    expect(listing.title).toHaveLength(1000);
  });
});

describe("tool input schemas", () => {
  test("an actor token or profile id cannot be smuggled through tool input", () => {
    expect(
      SearchRentalsInputSchema.safeParse({ actorToken: "forged" }).success,
    ).toBe(false);
    expect(
      SearchRentalsInputSchema.safeParse({ p_actor_token: "forged" }).success,
    ).toBe(false);
    expect(
      RequestViewingInputSchema.safeParse({
        listingId: LISTING_ID,
        scheduledAt: "2026-12-08T15:00:00-05:00",
        requestKey: "rv:1",
        actorId: PROFILE_ID,
      }).success,
    ).toBe(false);
    expect(
      ListMyViewingsInputSchema.safeParse({ limit: 20, actorToken: "forged" })
        .success,
    ).toBe(false);
  });

  test("search filters are bounded and currency is ISO 4217 shape", () => {
    expect(SearchRentalsInputSchema.safeParse({}).success).toBe(true);
    expect(SearchRentalsInputSchema.safeParse({ limit: 51 }).success).toBe(
      false,
    );
    expect(
      SearchRentalsInputSchema.safeParse({ currency: "cop" }).success,
    ).toBe(false);
    expect(SearchRentalsInputSchema.safeParse({ maxMonthly: -1 }).success).toBe(
      false,
    );
    expect(
      SearchRentalsInputSchema.safeParse({ neighborhoodSlug: "Laureles" })
        .success,
    ).toBe(false);
  });

  test("explicit null notes and null cursor are equivalent to omitted optional values", () => {
    expect(
      RequestViewingInputSchema.safeParse({
        listingId: LISTING_ID,
        scheduledAt: "2026-12-08T15:00:00-05:00",
        requestKey: "rv:null-notes",
        renterNotes: null,
      }).success,
    ).toBe(true);
    expect(
      ListMyViewingsInputSchema.safeParse({ beforeAt: null, beforeId: null })
        .success,
    ).toBe(true);
    expect(
      ListMyViewingsInputSchema.safeParse({
        beforeAt: null,
        beforeId: SHOWING_ID,
      }).success,
    ).toBe(false);
  });

  test("the viewing cursor needs both halves", () => {
    expect(
      ListMyViewingsInputSchema.safeParse({
        beforeAt: "2026-12-02T17:00:00Z",
      }).success,
    ).toBe(false);
    expect(
      ListMyViewingsInputSchema.safeParse({
        beforeAt: "2026-12-02T17:00:00Z",
        beforeId: SHOWING_ID,
      }).success,
    ).toBe(true);
  });
});

describe("actor tokens", () => {
  test("a subsecond native expiry cannot mint a positive whole-second database token", () => {
    const now = new Date("2026-12-09T12:00:00.001Z");
    expect(() =>
      mintActorToken({
        profileId: PROFILE_ID,
        key: KEY,
        now,
        expiresAtMs: now.getTime() + 998,
      }),
    ).toThrow();
    const expiry = now.getTime() + 999;
    const token = mintActorToken({
      profileId: PROFILE_ID,
      key: KEY,
      now,
      expiresAtMs: expiry,
    });
    const claims = JSON.parse(
      Buffer.from(token.split(".")[0]!, "hex").toString("utf8"),
    );
    expect(claims.exp - claims.iat).toBe(1);
    expect(claims.exp * 1000).toBe(expiry);
  });

  test("match the database HMAC and stay inside its TTL", () => {
    const token = mintActorToken({
      profileId: PROFILE_ID,
      key: KEY,
      now: new Date("2026-12-06T00:00:00Z"),
    });
    const [encoded, signature] = token.split(".");
    expect(encoded).toMatch(/^[0-9a-f]+$/);
    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    expect(signature).toBe(
      createHmac("sha256", KEY).update(encoded, "utf8").digest("hex"),
    );
    const payload = JSON.parse(
      Buffer.from(encoded, "hex").toString("utf8"),
    ) as {
      sub: string;
      aud: string;
      iss: string;
      iat: number;
      exp: number;
    };
    expect(payload.sub).toBe(PROFILE_ID);
    expect(payload.aud).toBe("mde-mastra");
    expect(payload.iss).toBe("mde-profile");
    expect(payload.exp - payload.iat).toBe(ACTOR_TOKEN_TTL_SECONDS);
    expect(payload.exp - payload.iat).toBeLessThanOrEqual(60);
  });

  test("refuse a weak key without quoting it", () => {
    const weak = "too-short";
    let message = "";
    try {
      mintActorToken({ profileId: PROFILE_ID, key: weak });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toBe("Invalid MDE actor token input");
    expect(message).not.toContain(weak);
  });

  test("a branded verified person is the only way in", async () => {
    const authority = {
      origin: "https://openbot.example.invalid",
      issuer: "qa-issuer",
      organizationId: "default",
    };
    const person = await verifyOpenBotPerson(
      authority,
      "__Secure-better-auth.session_token=synthetic",
      Object.assign(
        async () =>
          Response.json({
            person: {
              id: "native-person-1",
              email: "qa@example.invalid",
              revoked: false,
              name: null,
            },
          }),
        { preconnect: () => {} },
      ),
    );
    const token = await mintActorTokenForVerifiedPerson(
      person,
      async () => PROFILE_ID,
      KEY,
    );
    const encoded = token.split(".")[0] as string;
    const payload = JSON.parse(
      Buffer.from(encoded, "hex").toString("utf8"),
    ) as {
      sub: string;
    };
    expect(payload.sub).toBe(PROFILE_ID);

    // A structurally identical object the verifier never branded is refused.
    const forged = {
      issuer: "qa-issuer",
      subject: "native-person-1",
      email: "qa@example.invalid",
      name: null,
    };
    let message = "";
    try {
      await mintActorTokenForVerifiedPerson(
        forged as never,
        async () => PROFILE_ID,
        KEY,
      );
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toBe("Native identity verification required");
  });

  test("the unavailable authority never invents an actor", async () => {
    expect(await unavailableActorAuthority().tokenForRun()).toBeNull();
  });
});

describe("rental tool services", () => {
  const receipt = {
    lead_id: LEAD_ID,
    showing_id: SHOWING_ID,
    apartment_id: LISTING_ID,
    scheduled_at: "2026-12-08T15:00:00+00:00",
    status: "requested",
    idempotent_replay: false,
  };

  let database: RentalDatabase;
  beforeEach(() => {
    database = {
      searchRentals: mock(async () => [rentalRow()]),
      getRentalDetails: mock(async () => rentalRow()),
      requestViewing: mock(async () => receipt),
      listMyViewings: mock(async () => []),
      close: mock(async () => {}),
    };
  });

  test("search returns the mapped page and labels the count as this page only", async () => {
    const tools = createRentalTools({
      database,
      actorAuthority: unavailableActorAuthority(),
    });
    const output = await tools.searchRentals({ limit: 5 });
    expect(output.returned).toBe(1);
    expect(output.limit).toBe(5);
    expect(output.listings[0]?.priceMonthly).toBe(2_400_000);
    expect(output.filters).toEqual({
      neighborhoodSlug: null,
      maxMonthly: null,
      currency: "COP",
      minBedrooms: null,
      furnished: null,
    });
  });

  test("details are exact-id or absent, never a substitute listing", async () => {
    const tools = createRentalTools({
      database,
      actorAuthority: unavailableActorAuthority(),
    });
    await expect(
      tools.getRentalDetails({ listingId: LISTING_ID }),
    ).resolves.toMatchObject({ found: true });
    database.getRentalDetails = mock(async () => null);
    await expect(
      tools.getRentalDetails({ listingId: LISTING_ID }),
    ).resolves.toEqual({ found: false, listing: null });
  });

  test("viewing is refused before the database when no trusted actor exists", async () => {
    const tools = createRentalTools({
      database,
      actorAuthority: unavailableActorAuthority(),
    });
    let error: unknown;
    try {
      await tools.requestViewing({
        listingId: LISTING_ID,
        scheduledAt: "2026-12-08T15:00:00-05:00",
        requestKey: "rv:1",
      });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(RentalError);
    expect((error as RentalError).code).toBe("UNAUTHENTICATED");
    expect(database.requestViewing).not.toHaveBeenCalled();
  });

  test("actor authority failures preserve safe categories and never log raw errors", async () => {
    const log = spyOn(console, "error").mockImplementation(() => {});
    try {
      const tools = createRentalTools({
        database,
        actorAuthority: {
          tokenForRun: async () => {
            throw new RentalError("CONFIGURATION");
          },
        },
      });
      await expect(tools.listMyViewings({})).rejects.toMatchObject({
        code: "UNAUTHENTICATED",
      });
      expect(log.mock.calls[0]).toEqual([
        "MDE actor authority failed",
        {
          category: "CONFIGURATION",
          traceId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        },
      ]);
      const unexpected = createRentalTools({
        database,
        actorAuthority: {
          tokenForRun: async () => {
            throw new Error("synthetic-sensitive-marker");
          },
        },
      });
      await expect(unexpected.listMyViewings({})).rejects.toMatchObject({
        code: "UNAUTHENTICATED",
      });
      expect(log.mock.calls[1]).toEqual([
        "MDE actor authority failed",
        {
          category: "UNEXPECTED",
          traceId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        },
      ]);
      expect(JSON.stringify(log.mock.calls)).not.toContain(
        "synthetic-sensitive-marker",
      );
      expect(database.listMyViewings).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  test("identity alone cannot authorize a viewing; missing consent never reaches the database", async () => {
    const tools = createRentalTools({
      database,
      actorAuthority: { tokenForRun: async () => "fixture-actor-token" },
    });
    await expect(
      tools.requestViewing({
        listingId: LISTING_ID,
        scheduledAt: "2026-12-08T15:00:00-05:00",
        requestKey: "rv:consent",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(database.requestViewing).not.toHaveBeenCalled();
  });

  test("the actor token reaches the database but never the output or an error", async () => {
    const token = "actor-token-value";
    const authority: ActorAuthority = {
      tokenForRun: async () => token,
    };
    // Explicit test-only consent for the two exact fixture operations.
    const tools = createRentalTools({
      database,
      actorAuthority: authority,
      viewingConsent: {
        allowsViewing: async (op) =>
          op.actorToken === token &&
          op.listingId === LISTING_ID &&
          op.scheduledAt === "2026-12-08T15:00:00-05:00" &&
          op.renterNotes === null &&
          (op.requestKey === "rv:1" || op.requestKey === "rv:2"),
      },
    });
    const output = await tools.requestViewing({
      listingId: LISTING_ID,
      scheduledAt: "2026-12-08T15:00:00-05:00",
      renterNotes: "  ",
      requestKey: "rv:1",
    });
    expect(output).toMatchObject({
      leadId: LEAD_ID,
      showingId: SHOWING_ID,
      listingId: LISTING_ID,
      status: "requested",
      idempotentReplay: false,
    });
    expect(JSON.stringify(output)).not.toContain(token);
    expect(database.requestViewing).toHaveBeenCalledWith(
      expect.objectContaining({
        actorToken: token,
        listingId: LISTING_ID,
        renterNotes: null,
      }),
    );

    database.requestViewing = mock(async () => {
      throw new Error(
        `postgresql://mde_business_login.abcdefghijklmnopqrst:${token}@db host refused: select mde_private.request_viewing(${token})`,
      );
    });
    let message = "";
    try {
      await tools.requestViewing({
        listingId: LISTING_ID,
        scheduledAt: "2026-12-08T15:00:00-05:00",
        requestKey: "rv:2",
      });
    } catch (error) {
      message = (error as Error).message;
    }
    // A write with an unknown failure may have committed; the message tells the caller to retry
    // with the same key rather than reading it as a clean failure.
    expect(message).toBe(
      "The outcome is unknown. Retry with the same request key before assuming it failed.",
    );
    expect(message).not.toContain(token);
    expect(message).not.toContain("postgresql");
    expect(message).not.toContain("select");
  });

  test("altered approved payload, wrong actor and broken consent checks cannot write", async () => {
    const base = {
      listingId: LISTING_ID,
      scheduledAt: "2026-12-08T15:00:00-05:00",
      requestKey: "rv:bound",
      renterNotes: "Balcony",
    };
    const authority = { tokenForRun: async () => "fixture-actor" };
    const consent = {
      allowsViewing: async (
        op: Readonly<{
          actorToken: string;
          listingId: string;
          scheduledAt: string;
          requestKey: string;
          renterNotes: string | null;
        }>,
      ) =>
        op.actorToken === "fixture-actor" &&
        op.listingId === base.listingId &&
        op.scheduledAt === base.scheduledAt &&
        op.requestKey === base.requestKey &&
        op.renterNotes === base.renterNotes,
    };
    const tools = createRentalTools({
      database,
      actorAuthority: authority,
      viewingConsent: consent,
    });
    for (const patch of [
      { renterNotes: "Changed" },
      { scheduledAt: "2026-12-09T15:00:00-05:00" },
      { requestKey: "rv:other" },
      { listingId: "99999999-9999-4999-8999-999999999999" },
    ]) {
      await expect(
        tools.requestViewing({ ...base, ...patch }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    await expect(
      createRentalTools({
        database,
        actorAuthority: { tokenForRun: async () => "other-actor" },
        viewingConsent: consent,
      }).requestViewing(base),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      createRentalTools({
        database,
        actorAuthority: authority,
        viewingConsent: {
          allowsViewing: async () => {
            throw new Error("fixture failure");
          },
        },
      }).requestViewing(base),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(database.requestViewing).not.toHaveBeenCalled();
    await expect(tools.requestViewing(base)).resolves.toMatchObject({
      showingId: SHOWING_ID,
      status: "requested",
    });
    expect(database.requestViewing).toHaveBeenCalledTimes(1);
  });

  test("a malformed committed receipt is unknown, not a clean failure", () => {
    let error: unknown;
    try {
      mapViewingReceipt({ lead_id: LEAD_ID, status: "requested" });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(RentalError);
    expect((error as RentalError).code).toBe("OUTCOME_UNKNOWN");
  });

  test("my viewings maps rows and paginates from the last row", async () => {
    const rows: MyViewingRow[] = [
      {
        viewing_id: SHOWING_ID,
        apartment_id: LISTING_ID,
        scheduled_at: "2026-12-08T15:00:00.000000Z",
        showing_status: "requested",
        lead_status: "new",
        requested_at: "2026-12-06T10:00:00.000000Z",
      },
      {
        viewing_id: "44444444-4444-4444-8444-444444444444",
        apartment_id: LISTING_ID,
        scheduled_at: "2026-12-09T15:00:00.000000Z",
        showing_status: "confirmed",
        lead_status: "qualified",
        requested_at: "2026-12-05T10:00:00.000000Z",
      },
    ];
    database.listMyViewings = mock(async () => rows);
    const authority: ActorAuthority = {
      tokenForRun: async () => "actor-token-value",
    };
    const tools = createRentalTools({ database, actorAuthority: authority });
    const output = await tools.listMyViewings({ limit: 2 });
    expect(output.viewings).toHaveLength(2);
    expect(output.viewings[1]?.showingStatus).toBe("confirmed");
    expect(output.nextCursor).toEqual({
      beforeAt: "2026-12-05T10:00:00.000000Z",
      beforeId: "44444444-4444-4444-8444-444444444444",
    });
    database.listMyViewings = mock(async () => rows.slice(0, 1));
    await expect(tools.listMyViewings({ limit: 2 })).resolves.toMatchObject({
      nextCursor: null,
    });
  });

  test("a row that cannot be a viewing is unavailable, not fabricated", () => {
    let error: unknown;
    try {
      mapMyViewingRow({
        viewing_id: SHOWING_ID,
        apartment_id: LISTING_ID,
        scheduled_at: null,
        showing_status: "requested",
        lead_status: "new",
        requested_at: "2026-12-06T10:00:00Z",
      });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(RentalError);
    expect((error as RentalError).code).toBe("UNAVAILABLE");
  });
});
