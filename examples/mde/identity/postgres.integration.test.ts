import { expect, test } from "bun:test";
import { SQL } from "bun";
import { postgresProfileStore } from "./resolve";

const url = process.env.MDE_IDENTITY_QA_URL;
test.skipIf(!url)(
  "two concurrent replicas reuse one profile; different subjects remain distinct",
  async () => {
    const target = new URL(url!);
    if (
      target.hostname !== "127.0.0.1" ||
      target.pathname !== "/mde_identity_qa" ||
      target.username !== "mde_identity_qa_login"
    )
      throw new Error("Only the isolated identity QA database is allowed");
    const sql1 = new SQL(url!);
    const sql2 = new SQL(url!);
    const adminTarget = new URL(url!);
    adminTarget.username = "postgres";
    const admin = new SQL(adminTarget.toString());
    try {
      await expect(
        postgresProfileStore(admin).ensure(
          "https://identity-qa.invalid",
          "admin-refused",
        ),
      ).rejects.toThrow("Dedicated identity database login required");
      const first = postgresProfileStore(sql1);
      const second = postgresProfileStore(sql2);
      const issuer = "https://identity-qa.invalid";
      const subject = crypto.randomUUID();
      const ids = await Promise.all([
        first.ensure(issuer, subject),
        second.ensure(issuer, subject),
        first.ensure(issuer, subject),
      ]);
      expect(new Set(ids).size).toBe(1);
      expect(await second.ensure(issuer, subject)).toBe(ids[0]);
      expect(await first.ensure(issuer, crypto.randomUUID())).not.toBe(ids[0]);
    } finally {
      await sql1.close();
      await sql2.close();
      await admin.close();
    }
  },
);
