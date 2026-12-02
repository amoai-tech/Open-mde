import { expect, test } from "bun:test";
import { verifyOpenBotPerson } from "../examples/mde/data/identity";

const authority = {
  origin: "https://openbot.example.invalid",
  issuer: "qa-openbot",
  organizationId: "business-a",
};
const cookie = "__Secure-better-auth.session_token=synthetic";
const person = {
  id: "person-a",
  email: "a@example.invalid",
  name: "A",
  revoked: false,
};
const response = (status: number, body: unknown) =>
  (async () => Response.json(body, { status })) as unknown as typeof fetch;

test("resolves the caller, never a supplied user id, and sends only the native session", async () => {
  const request = (async (url: URL, init: RequestInit) => {
    expect(url.href).toBe(
      "https://openbot.example.invalid/api/v2/organizations/business-a/people/me",
    );
    expect(init.headers).toMatchObject({ Cookie: cookie });
    expect(init.redirect).toBe("error");
    expect(init.cache).toBe("no-store");
    return Response.json({ person });
  }) as unknown as typeof fetch;
  expect(
    await verifyOpenBotPerson(
      authority,
      `other=ignored; ${cookie}`,

      request,
    ),
  ).toMatchObject({
    issuer: "qa-openbot",
    subject: "person-a",
    email: "a@example.invalid",
    name: "A",
  });
});

test("denies missing or ambiguous sessions before fetching", async () => {
  const request = (() => {
    throw new Error("unexpected fetch");
  }) as unknown as typeof fetch;
  for (const value of [
    "",
    `${cookie}; ${cookie}`,
    `${cookie}; better-auth.session_token=x`,
    "better-auth.session_token=x",
    "__Secure-better-auth.session_token=bad value",
  ]) {
    await expect(
      verifyOpenBotPerson(authority, value, request),
    ).rejects.toThrow("session required");
  }
});

test("denies invalid session and unauthorized organization", async () => {
  for (const status of [401, 403, 404, 500]) {
    await expect(
      verifyOpenBotPerson(
        authority,
        cookie,

        response(status, {}),
      ),
    ).rejects.toThrow("not verified");
  }
});

test("denies revoked and malformed identity responses", async () => {
  for (const value of [
    { ...person, revoked: true },
    { ...person, id: "" },
    { ...person, revoked: undefined },
  ]) {
    await expect(
      verifyOpenBotPerson(
        authority,
        cookie,

        response(200, { person: value }),
      ),
    ).rejects.toThrow("Invalid or revoked");
  }
});

test("rejects untrusted origin shape and path traversal", async () => {
  for (const origin of [
    "http://openbot.example.invalid",
    "https://openbot.example.invalid/path",
  ]) {
    await expect(
      verifyOpenBotPerson({ ...authority, origin }, cookie),
    ).rejects.toThrow("Invalid OpenBot authority");
  }
  await expect(
    verifyOpenBotPerson({ ...authority, organizationId: ".." }, cookie),
  ).rejects.toThrow("Invalid OpenBot authority");
});

test("accepts the native 100-character name boundary and null", async () => {
  for (const name of ["😀".repeat(100), null]) {
    expect(
      (
        await verifyOpenBotPerson(
          authority,
          cookie,

          response(200, { person: { ...person, name } }),
        )
      ).name,
    ).toBe(name);
  }
});

test("personal workspace cannot substitute for the configured MDE scope", async () => {
  const fetcher = (async (url: URL) => {
    expect(url.pathname).toBe("/api/v2/organizations/business-a/people/me");
    return Response.json({ person: { ...person, revoked: true } });
  }) as unknown as typeof fetch;
  await expect(
    verifyOpenBotPerson(
      authority,
      `activeOrganization=personal; ${cookie}`,
      fetcher,
    ),
  ).rejects.toThrow("Invalid or revoked");
});

test("canonical issuer and encoded configured organization; oversized provider name does not block identity", async () => {
  const fetcher = (async (url: URL) => {
    expect(url.pathname).toBe(
      "/api/v2/organizations/mde%20workspace.1/people/me",
    );
    return Response.json({ person: { ...person, name: "x".repeat(101) } });
  }) as unknown as typeof fetch;
  const result = await verifyOpenBotPerson(
    { ...authority, issuer: "qa-openbot ", organizationId: "mde workspace.1" },
    cookie,
    fetcher,
  );
  expect(result.issuer).toBe("qa-openbot");
  expect(result.name).toBeNull();
  expect(Object.isFrozen(result)).toBe(true);
});
