import { expect, test } from "bun:test";
import { ensureCurrentProfile, type ProfileStore } from "./resolve";

const origin = "https://openbot.example";
const request = (cookie = "__Secure-better-auth.session_token=synthetic") =>
  new Request(`${origin}/mde/profile`, { headers: { cookie } });
const reply = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status });
const membership = (id = "org-1") => ({
  organizations: [{ id, active: true }],
  nextCursor: null,
});
function mockNative(subject: string, revoked = false): typeof fetch {
  return (async (url: URL, init: RequestInit) => {
    expect(url.origin).toBe(origin);
    expect(new Headers(init.headers).get("cookie")).toBe(
      "__Secure-better-auth.session_token=synthetic",
    );
    expect(init.redirect).toBe("error");
    if (url.pathname === "/api/v2/people/me/organizations")
      return reply(membership());
    expect(url.pathname).toBe("/api/v2/organizations/org-1/people/me");
    return reply({ person: { id: subject, revoked } });
  }) as unknown as typeof fetch;
}
function memoryStore() {
  const rows = new Map<string, string>();
  const store: ProfileStore = {
    async ensure(issuer, subject) {
      const key = JSON.stringify([issuer, subject]);
      if (!rows.has(key)) rows.set(key, crypto.randomUUID());
      return rows.get(key)!;
    },
  };
  return { rows, store };
}

test("verified users map to stable distinct profiles; caller identity fields ignored", async () => {
  const { rows, store } = memoryStore();
  const req = new Request(`${origin}/mde/profile?user=other`, {
    headers: {
      cookie: "__Secure-better-auth.session_token=synthetic",
      "OpenBot-Organization": "other",
      authorization: "Bearer forged",
    },
  });
  const a = await ensureCurrentProfile(
    req,
    origin,
    store,
    mockNative("user-a"),
  );
  expect(
    await ensureCurrentProfile(req, origin, store, mockNative("user-a")),
  ).toEqual(a);
  const b = await ensureCurrentProfile(
    req,
    origin,
    store,
    mockNative("user-b"),
  );
  expect(b.profileId).not.toBe(a.profileId);
  expect(rows.size).toBe(2);
});
test("missing, ambiguous or non-secure sessions never provision", async () => {
  const { rows, store } = memoryStore();
  for (const cookie of [
    "",
    "better-auth.session_token=x",
    "__Secure-better-auth.session_token=x; __Secure-better-auth.session_token=y",
  ]) {
    await expect(
      ensureCurrentProfile(request(cookie), origin, store, mockNative("a")),
    ).rejects.toThrow();
  }
  expect(rows.size).toBe(0);
});
test("native denial, invalid membership and revoked user never provision", async () => {
  const { rows, store } = memoryStore();
  const denied = (async () => reply({}, 401)) as unknown as typeof fetch;
  const noMembership = (async () =>
    reply({ organizations: [], nextCursor: null })) as unknown as typeof fetch;
  const invalid = (async () =>
    reply({
      organizations: [{ id: "../other", active: true }],
      nextCursor: null,
    })) as unknown as typeof fetch;
  for (const f of [denied, noMembership, invalid, mockNative("a", true)]) {
    await expect(
      ensureCurrentProfile(request(), origin, store, f),
    ).rejects.toThrow();
  }
  expect(rows.size).toBe(0);
});
test("rejects untrusted HTTP origin before sending a cookie", async () => {
  const { rows, store } = memoryStore();
  await expect(
    ensureCurrentProfile(
      request(),
      "http://openbot.example",
      store,
      mockNative("a"),
    ),
  ).rejects.toThrow();
  expect(rows.size).toBe(0);
});
