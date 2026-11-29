import { expect, test, spyOn } from "bun:test";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { createMdeReader } from "../examples/mde/data/reader";
const actor = "12345678-1234-1234-1234-123456789abc";
const a = "12345678-1234-1234-1234-123456789abd";
const b = "12345678-1234-1234-1234-123456789abe";
const jwt = (role = "authenticated") =>
  `e30.${Buffer.from(JSON.stringify({ role, sub: actor })).toString("base64url")}.test`;
const config = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test",
};
const fixture = {
  id: a,
  title: "Apartment",
  price_monthly: 2400000,
  currency: "COP",
  latitude: null,
  longitude: null,
};
function mock(respond: (url: URL, init?: RequestInit) => Response) {
  const calls: URL[] = [];
  const fetcher = (async (url: URL, init?: RequestInit) => {
    calls.push(url);
    expect(init?.headers).toMatchObject({
      apikey: config.publishableKey,
      Authorization: `Bearer ${jwt()}`,
    });
    expect(init?.redirect).toBe("error");
    if (url.pathname === "/auth/v1/user") return Response.json({ id: actor });
    return respond(url, init);
  }) as typeof fetch;
  return { calls, fetcher };
}
test("reads real projected fields without inventing missing values or business filters", async () => {
  const { fetcher, calls } = mock((url) => {
    const select = url.searchParams.get("select")?.split(",") ?? [];
    expect(select).toEqual([
      "id",
      "title",
      "neighborhood",
      "price_monthly",
      "price_daily",
      "currency",
      "bedrooms",
      "furnished",
      "latitude",
      "longitude",
      "source_url",
    ]);
    return Response.json([
      Object.fromEntries(
        Object.entries(fixture).filter(([key]) => select.includes(key)),
      ),
    ]);
  });
  const reader = await createMdeReader(config, jwt(), fetcher);
  const result = await reader.rentals({ neighborhood: "Laureles", limit: 2 });
  expect(result.rows[0]).toMatchObject({
    id: a,
    price_monthly: 2400000,
    currency: "COP",
    price_daily: null,
    latitude: null,
  });
  expect(result.strategy).toBe("structured");
  expect(calls[1].searchParams.get("neighborhood")).toBe("eq.Laureles");
  expect(calls[1].searchParams.has("status")).toBe(false);
  expect(calls[1].searchParams.get("limit")).toBe("2");
});
test("hybrid rental ranks within neighborhood and returns projected rows without a second read", async () => {
  const second = {
    ...fixture,
    id: b,
    title: "Ranked first",
    neighborhood: "Laureles",
    latitude: 6.24,
    longitude: -75.59,
    source_url: "https://example.invalid/listing",
  };
  const { fetcher, calls } = mock((url, init) => {
    expect(url.pathname).toBe("/rest/v1/rpc/mde_hybrid_search_listings");
    expect(url.searchParams.get("order")).toBe("similarity.desc,id.asc");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toMatchObject({
      query_text: "quiet apartment",
      query_neighborhood: "Laureles",
      match_count: 2,
      query_embedding: JSON.stringify(Array(768).fill(0.1)),
    });
    return Response.json([second, { ...fixture, neighborhood: "Laureles" }]);
  });
  const r = await (await createMdeReader(config, jwt(), fetcher)).rentals({
    text: "quiet apartment",
    neighborhood: "Laureles",
    limit: 2,
    embedding: Array(768).fill(0.1),
  });
  expect(r.strategy).toBe("hybrid");
  expect(r.rows.map((x) => x.id)).toEqual([b, a]);
  expect(r.rows[0]).toMatchObject({
    id: b,
    title: "Ranked first",
    currency: "COP",
    price_monthly: 2400000,
    latitude: 6.24,
    longitude: -75.59,
    source_url: "https://example.invalid/listing",
  });
  expect(calls).toHaveLength(2);
});
test("event hybrid returns ranked projected results in one request", async () => {
  const { fetcher, calls } = mock((url, init) => {
    expect(url.pathname).toBe("/rest/v1/rpc/mde_hybrid_search_events");
    expect(JSON.parse(String(init?.body))).not.toHaveProperty(
      "query_neighborhood",
    );
    return Response.json([
      { id: b, name: "Music", currency: "COP", ticket_price_min: 25000 },
      { id: a, name: "Jazz" },
    ]);
  });
  const r = await (await createMdeReader(config, jwt(), fetcher)).events({
    text: "music",
    embedding: Array(768).fill(1),
  });
  expect(r.strategy).toBe("hybrid");
  expect(r.rows.map((x) => x.id)).toEqual([b, a]);
  expect(r.rows[0]).toMatchObject({
    name: "Music",
    currency: "COP",
    ticket_price_min: 25000,
  });
  expect(calls).toHaveLength(2);
});
test("hybrid outage or no hits returns actual bounded fallback rows and a sanitized diagnostic", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    for (const [response, reason] of [
      [
        () => new Response("private provider error", { status: 500 }),
        "unavailable",
      ],
      [() => Response.json([]), "no_hits"],
    ] as const) {
      const matching = {
        id: b,
        name: "Music event",
        currency: "COP",
        ticket_price_min: 35000,
      };
      const { fetcher, calls } = mock((url) => {
        if (url.pathname.includes("/rpc/")) return response();
        expect(url.pathname).toBe("/rest/v1/events");
        expect(url.searchParams.get("select")?.split(",")).toEqual([
          "id",
          "name",
          "city",
          "event_start_time",
          "ticket_price_min",
          "currency",
          "latitude",
          "longitude",
        ]);
        return Response.json([matching]);
      });
      const reader = await createMdeReader(config, jwt(), fetcher);
      const result = await reader.events({
        text: "music",
        embedding: Array(768).fill(1),
      });
      expect(result).toMatchObject({
        source: "supabase",
        strategy: "structured",
        rows: [matching],
      });
      expect(calls[2].searchParams.get("fts_content")).toBe(
        "wfts(spanish).music",
      );
      expect(calls[2].searchParams.get("limit")).toBe("8");
      expect(warn).toHaveBeenLastCalledWith("MDE data: hybrid fallback", {
        table: "events",
        reason,
      });
    }
    expect(warn).toHaveBeenCalledTimes(2);
  } finally {
    warn.mockRestore();
  }
});
test("rejects malformed runtime search input and embedding-only searches before data requests", async () => {
  const { fetcher, calls } = mock(() => Response.json([]));
  const reader = await createMdeReader(config, jwt(), fetcher);
  const cases: unknown[] = [
    null,
    [],
    1,
    "text",
    { text: 5 },
    { neighborhood: {} },
    { text: null },
    { limit: "2" },
    { limit: null },
    { embedding: Array(768).fill(1) },
    { text: " ", embedding: Array(768).fill(1) },
    { text: "x", embedding: "x".repeat(768) },
    { text: "x", embedding: [1] },
    { text: "x", embedding: Array(768) },
    { text: "x", embedding: Array(768).fill(0) },
    { text: "x", embedding: Array(768).fill(Infinity) },
  ];
  for (const value of cases) {
    await expect(
      reader.rentals(value as Parameters<typeof reader.rentals>[0]),
    ).rejects.toMatchObject({ code: "invalid_input" });
  }
  await expect(
    reader.events({ neighborhood: "Laureles" } as Parameters<
      typeof reader.events
    >[0]),
  ).rejects.toMatchObject({ code: "invalid_input" });
  expect(calls).toHaveLength(1);
});
test("successful empty search stays distinct from fallback transport failure", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    for (const status of [200, 503]) {
      const { fetcher, calls } = mock((url) =>
        url.pathname.includes("/rpc/")
          ? Response.json([])
          : status === 200
            ? Response.json([])
            : new Response("private upstream error", { status }),
      );
      const reader = await createMdeReader(config, jwt(), fetcher);
      const result = reader.rentals({
        text: "no matches",
        neighborhood: "Laureles",
        embedding: Array(768).fill(1),
      });
      if (status === 200)
        await expect(result).resolves.toEqual({
          source: "supabase",
          strategy: "structured",
          rows: [],
        });
      else await expect(result).rejects.toMatchObject({ code: "unavailable" });
      expect(calls[2].searchParams.get("neighborhood")).toBe("eq.Laureles");
      expect(calls[2].searchParams.get("order")).toBe("id.asc");
    }
  } finally {
    warn.mockRestore();
  }
});
test("denied requests never fall back; invalid credentials never call network", async () => {
  const { fetcher, calls } = mock(() => new Response(null, { status: 403 }));
  const reader = await createMdeReader(config, jwt(), fetcher);
  await expect(
    reader.rentals({ text: "test", embedding: Array(768).fill(1) }),
  ).rejects.toMatchObject({ code: "unauthorized" });
  expect(calls).toHaveLength(2);
  await expect(
    createMdeReader(config, jwt("service_role"), fetcher),
  ).rejects.toMatchObject({ code: "unauthorized" });
  await expect(
    createMdeReader(
      { ...config, publishableKey: "sb_secret_no" },
      jwt(),
      fetcher,
    ),
  ).rejects.toMatchObject({ code: "configuration" });
  expect(calls).toHaveLength(2);
});
test("rejects forged subject, invalid limits and malformed results", async () => {
  const forged = (async () =>
    Response.json({ id: b })) as unknown as typeof fetch;
  await expect(createMdeReader(config, jwt(), forged)).rejects.toMatchObject({
    code: "unauthorized",
  });
  const { fetcher, calls } = mock(() => Response.json([{ id: "bad" }]));
  const reader = await createMdeReader(config, jwt(), fetcher);
  await expect(reader.rentals({ limit: 51 })).rejects.toMatchObject({
    code: "invalid_input",
  });
  expect(calls).toHaveLength(1);
  await expect(reader.rentals()).rejects.toMatchObject({ code: "unavailable" });
});

test("isolated MDE compose never inherits business DB credentials or Fintech volumes", () => {
  const compose = parse(
    readFileSync(
      new URL("../examples/mde/compose.yaml", import.meta.url),
      "utf8",
    ),
  );
  const service = compose.services.mde;
  expect(service.environment.EMBEDDED_POSTGRES).toBe("on");
  expect(service.environment.DATABASE_URL).toBe("");
  expect(service.environment.TENANT_PACKAGE_DIR).toBe("../examples/mde");
  expect(service.ports).toEqual([`127.0.0.1:\${MDE_LOCAL_PORT:-13312}:3001`]);
  expect(service.volumes).toEqual(["mde-operational:/var/lib/postgresql"]);
  expect(compose.volumes).toEqual({ "mde-operational": null });
  expect(service.environment.OPENBOT_EDITION).toBe("team");
  expect(service.environment.DEPLOYMENT_ID).toBe(
    `\${MDE_QA_DEPLOYMENT_ID:?set a unique stable QA deployment ID}`,
  );
  expect(service.networks).toEqual(["qa"]);
  expect(compose.networks).toEqual({ qa: { driver: "bridge" } });
  expect(service.env_file).toBeUndefined();
  expect(
    Object.keys(service.environment).some((key) => key.includes("SUPABASE")),
  ).toBe(false);
});
