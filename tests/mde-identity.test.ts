import { expect, test } from "bun:test";
import { verifyOpenBotPerson } from "../examples/mde/data/identity";

const authority = {
  origin: "https://openbot.example.invalid",
  issuer: "qa-openbot",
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
    expect(init.headers).toEqual({ Cookie: cookie });
    expect(init.redirect).toBe("error");
    expect(init.cache).toBe("no-store");
    return Response.json({ person });
  }) as unknown as typeof fetch;
  expect(
    await verifyOpenBotPerson(
      authority,
      `other=ignored; ${cookie}`,
      "business-a",
      request,
    ),
  ).toEqual({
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
  for (const value of ["", `${cookie}; ${cookie}`]) {
    await expect(
      verifyOpenBotPerson(authority, value, "business-a", request),
    ).rejects.toThrow("session required");
  }
});

test("denies invalid session and unauthorized organization", async () => {
  for (const status of [401, 403, 404, 500]) {
    await expect(
      verifyOpenBotPerson(
        authority,
        cookie,
        "business-b",
        response(status, {}),
      ),
    ).rejects.toThrow("not verified");
  }
});

test("denies revoked and malformed identity responses", async () => {
  for (const value of [
    { ...person, revoked: true },
    { ...person, id: "" },
    { ...person, name: "x".repeat(101) },
    { ...person, revoked: undefined },
  ]) {
    await expect(
      verifyOpenBotPerson(
        authority,
        cookie,
        "business-a",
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
      verifyOpenBotPerson({ ...authority, origin }, cookie, "business-a"),
    ).rejects.toThrow("Invalid OpenBot authority");
  }
  await expect(verifyOpenBotPerson(authority, cookie, "..")).rejects.toThrow(
    "Invalid OpenBot authority",
  );
});

test("accepts the native 100-character name boundary and null", async () => {
  for (const name of ["😀".repeat(100), null]) {
    expect(
      (
        await verifyOpenBotPerson(
          authority,
          cookie,
          "business-a",
          response(200, { person: { ...person, name } }),
        )
      ).name,
    ).toBe(name);
  }
});
