import { expect, test } from "bun:test";
import { SQL } from "bun";
import { verifyOpenBotPerson } from "../examples/mde/data/identity";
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
    // Keep connection establishment timeout distinct from the 5s reservation deadline.
    const first = new SQL({ url: url!, max: 1, connectionTimeout: 30 });
    const second = new SQL({ url: url!, max: 1, connectionTimeout: 5 });
    const adminTarget = new URL(target);
    adminTarget.username = "postgres";
    const admin = new SQL(adminTarget.toString());
    const verify = (subject: string, issuer = "qa-openbot") =>
      verifyOpenBotPerson(
        {
          origin: "https://openbot.example.invalid",
          issuer,
          organizationId: "mde",
        },
        "__Secure-better-auth.session_token=synthetic",
        (async () =>
          Response.json({
            person: {
              id: subject,
              email: "same@example.invalid",
              name: "QA",
              revoked: false,
            },
          })) as unknown as typeof fetch,
      );
    const person = await verify("concurrent-a");
    const other = await verify("concurrent-b");
    const wrong = await verify("concurrent-a", "wrong-issuer");
    try {
      const [a, b] = await Promise.all([
        first`select pg_backend_pid() as pid`,
        second`select pg_backend_pid() as pid`,
      ]);
      expect(a[0].pid).not.toBe(b[0].pid);
      await expect(profileStore(first)({ ...person })).rejects.toThrow(
        "Native identity verification required",
      );
      await expect(profileStore(admin)(person)).rejects.toThrow(
        "Dedicated identity database login required",
      );
      await expect(profileStore(first)(wrong)).rejects.toThrow(
        "Profile issuer not authorized",
      );
      const stores = [profileStore(first), profileStore(second)];
      const ids = await Promise.all(
        Array.from({ length: 24 }, (_, i) =>
          stores[i % 2]!(i < 12 ? person : other),
        ),
      );
      expect(new Set(ids.slice(0, 12)).size).toBe(1);
      expect(new Set(ids.slice(12)).size).toBe(1);
      expect(ids[0]).not.toBe(ids[12]);
      expect(await stores[1]!(person)).toBe(ids[0]!);
      await admin.begin(async (tx) => {
        await tx`select id from public.profiles where id = ${ids[0]} for update`;
        await expect(stores[0]!(person)).rejects.toThrow(/lock timeout/i);
      });
      // Occupy the sole pool slot. A queued request must abort before it can write.
      const held = await first.reserve();
      try {
        const start = performance.now();
        await expect(stores[0]!(person)).rejects.toMatchObject({
          name: "TimeoutError",
        });
        const elapsed = performance.now() - start;
        expect(elapsed).toBeGreaterThanOrEqual(4500);
        expect(elapsed).toBeLessThan(9000);
      } finally {
        await held.release();
      }
      // No delayed write from the aborted waiter; the original pool is reusable.
      expect(await stores[0]!(person)).toBe(ids[0]!);
    } finally {
      await Promise.all([first.close(), second.close(), admin.close()]);
    }
  },
  20000,
);
