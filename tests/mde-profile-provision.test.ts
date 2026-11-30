import { expect, test } from "bun:test";
import { provisionOpenBotProfile } from "../examples/mde/data/provision";

const authority = {
  origin: "https://openbot.example.invalid",
  issuer: "qa-openbot",
};
const session = "__Secure-better-auth.session_token=synthetic";
const nativeResponse = (id: string) =>
  (async () =>
    Response.json({
      person: { id, email: "same@example.invalid", name: null, revoked: false },
    })) as unknown as typeof fetch;

test("provision only the actor verified by native OpenBot", async () => {
  const store = async (person: { issuer: string; subject: string }) => {
    expect(person).toMatchObject({
      issuer: "qa-openbot",
      subject: "native-person-a",
    });
    return "profile-a";
  };
  expect(
    await provisionOpenBotProfile(
      authority,
      session,
      "business-a",
      store,
      nativeResponse("native-person-a"),
    ),
  ).toEqual({ profileId: "profile-a" });
});

test("never provision an anonymous or unauthorized person", async () => {
  let writes = 0;
  const store = async () => {
    writes++;
    return "unexpected";
  };
  const denied = (async () =>
    Response.json({}, { status: 403 })) as unknown as typeof fetch;
  await expect(
    provisionOpenBotProfile(authority, session, "business-b", store, denied),
  ).rejects.toThrow("not verified");
  await expect(
    provisionOpenBotProfile(authority, "", "business-b", store, denied),
  ).rejects.toThrow("session required");
  expect(writes).toBe(0);
});

test("database failure never returns a fake success", async () => {
  await expect(
    provisionOpenBotProfile(
      authority,
      session,
      "business-a",
      async () => {
        throw new Error("database offline");
      },
      nativeResponse("native-person-a"),
    ),
  ).rejects.toThrow("database offline");
});
