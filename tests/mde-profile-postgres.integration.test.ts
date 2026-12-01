import { expect, test } from "bun:test";
import { SQL } from "bun";
import { profileStore } from "../examples/mde/data/provision";

const url = process.env.MDE_PROFILE_QA_URL;

test.skipIf(!url)(
  "restricted database login provisions two stable profiles across concurrent replicas",
  async () => {
    const target = new URL(url!);
    if (
      target.hostname !== "127.0.0.1" ||
      target.pathname !== "/mde_profile_qa" ||
      target.username !== "mde_profile_qa_login"
    ) {
      throw new Error("Only the disposable profile QA database is allowed");
    }
    const first = new SQL(url!);
    const second = new SQL(url!);
    const adminTarget = new URL(target);
    adminTarget.username = "postgres";
    const admin = new SQL(adminTarget.toString());
    const person = {
      issuer: "qa-openbot",
      subject: "concurrent-a",
      email: "same@example.invalid",
      name: "QA",
    };
    try {
      await expect(profileStore(admin)(person)).rejects.toThrow(
        "Dedicated identity database login required",
      );
      await expect(
        profileStore(first)({ ...person, issuer: "wrong-issuer" }),
      ).rejects.toThrow("Profile issuer not authorized");
      const stores = [profileStore(first), profileStore(second)];
      const ids = await Promise.all(
        Array.from({ length: 24 }, (_, i) =>
          stores[i % 2]!({
            ...person,
            subject: i < 12 ? "concurrent-a" : "concurrent-b",
          }),
        ),
      );
      expect(new Set(ids.slice(0, 12)).size).toBe(1);
      expect(new Set(ids.slice(12)).size).toBe(1);
      expect(ids[0]).not.toBe(ids[12]);
      expect(await stores[1]!(person)).toBe(ids[0]!);
    } finally {
      await Promise.all([first.close(), second.close(), admin.close()]);
    }
  },
);
