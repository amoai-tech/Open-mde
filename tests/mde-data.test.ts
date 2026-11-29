import { expect, test } from "bun:test";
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
  const { fetcher, calls } = mock(() => Response.json([fixture]));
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
test("hybrid ranks IDs then hydrates through same scoped client; does not fabricate missing rows", async () => {
  const { fetcher, calls } = mock((url, init) => {
    if (url.pathname.includes("/rpc/")) {
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body)).match_count).toBe(8);
      return Response.json([{ id: b }, { id: a }]);
    }
    return Response.json([fixture]);
  });
  const r = await (await createMdeReader(config, jwt(), fetcher)).rentals({
    text: "Laureles",
    limit: 2,
    embedding: Array(768).fill(0.1),
  });
  expect(r.strategy).toBe("hybrid");
  expect(r.rows.map((x) => x.id)).toEqual([a]);
  expect(calls[2].searchParams.get("id")).toBe(`in.(${b},${a})`);
});
test("hybrid outage or no hits uses bounded structured query; empty differs from error", async () => {
  for (const response of [
    () => new Response(null, { status: 500 }),
    () => Response.json([]),
  ]) {
    const { fetcher, calls } = mock((url) =>
      url.pathname.includes("/rpc/") ? response() : Response.json([]),
    );
    const reader = await createMdeReader(config, jwt(), fetcher);
    expect(
      await reader.events({ text: "music", embedding: Array(768).fill(1) }),
    ).toEqual({ source: "supabase", strategy: "structured", rows: [] });
    expect(calls[2].searchParams.get("fts_content")).toBe(
      "wfts(spanish).music",
    );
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
    `\${DEPLOYMENT_ID:?set a unique stable QA deployment ID}`,
  );
  expect(service.networks).toEqual(["qa"]);
  expect(compose.networks).toEqual({ qa: { driver: "bridge" } });
  expect(service.env_file).toBeUndefined();
  expect(
    Object.keys(service.environment).some((key) => key.includes("SUPABASE")),
  ).toBe(false);
});
