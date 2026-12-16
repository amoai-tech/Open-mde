import { expect, test } from "bun:test";
import { SQL } from "bun";
import { verifyOpenBotPerson } from "../examples/mde/data/identity";
import {
  BUSINESS_NAMESPACE,
  createProfileHandler,
  PROFILE_PATH,
} from "../examples/mde/data/profile-http";
import {
  checkProfileReadiness,
  profileStore,
} from "../examples/mde/data/provision";
import { serveProfile } from "../examples/mde/data/server";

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
      // Bun SQL exposes the server SQLSTATE as errno, while code is a
      // driver category. Preserve the real error contract used by diagnostics.
      await expect(profileStore(first)(wrong)).rejects.toMatchObject({
        message: expect.stringContaining("Profile issuer not authorized"),
        code: "ERR_POSTGRES_SERVER_ERROR",
        errno: "42501",
      });
      // A dedicated profile login must not gain a broader business capability.
      await admin`grant mde_rental_reader to mde_profile_qa_login with inherit false, set true`;
      try {
        await expect(profileStore(first)(person)).rejects.toThrow(
          "Dedicated identity database login required",
        );
      } finally {
        await admin`revoke mde_rental_reader from mde_profile_qa_login`;
      }
      await checkProfileReadiness(first);
      await expect(checkProfileReadiness(admin)).rejects.toThrow(
        "Dedicated identity database login required",
      );
      // Reproduce the historical resolver grant that broke profile readiness.
      await admin`grant execute on function mde_private.resolve_profile_actor(text) to mde_profile_runtime`;
      try {
        await expect(checkProfileReadiness(first)).rejects.toThrow(
          "Dedicated identity database login required",
        );
        await expect(profileStore(first)(person)).rejects.toThrow(
          "Dedicated identity database login required",
        );
      } finally {
        await admin`revoke execute on function mde_private.resolve_profile_actor(text) from mde_profile_runtime`;
      }
      await checkProfileReadiness(first);
      // A direct column grant is independent of role membership.
      await admin`grant select (id) on public.profiles to mde_profile_qa_login`;
      try {
        await expect(checkProfileReadiness(first)).rejects.toThrow(
          "Dedicated identity database login required",
        );
        await expect(profileStore(first)(person)).rejects.toThrow(
          "Dedicated identity database login required",
        );
      } finally {
        await admin`revoke select (id) on public.profiles from mde_profile_qa_login`;
      }
      await admin`grant select (id) on public.profiles to mde_profile_runtime`;
      try {
        await expect(checkProfileReadiness(first)).rejects.toThrow(
          "Dedicated identity database login required",
        );
        await expect(profileStore(first)(person)).rejects.toThrow(
          "Dedicated identity database login required",
        );
      } finally {
        await admin`revoke select (id) on public.profiles from mde_profile_runtime`;
      }
      // Metadata drift must deny both readiness and writes even with unchanged EXECUTE.
      const metadataDrift = [
        {
          break: () =>
            admin`alter function mde_private.ensure_profile(text, text, text, text) security invoker`,
          restore: () =>
            admin`alter function mde_private.ensure_profile(text, text, text, text) security definer`,
        },
        {
          break: () =>
            admin`alter function mde_private.ensure_profile(text, text, text, text) set search_path = public`,
          restore: () =>
            admin`alter function mde_private.ensure_profile(text, text, text, text) set search_path = ''`,
        },
        {
          break: () => admin`alter role mde_profile_writer bypassrls`,
          restore: () => admin`alter role mde_profile_writer nobypassrls`,
        },
        {
          break: () =>
            admin`alter function mde_private.ensure_profile(text, text, text, text) owner to postgres`,
          restore: async () => {
            await admin`grant create on schema mde_private to mde_profile_writer`;
            try {
              await admin`alter function mde_private.ensure_profile(text, text, text, text) owner to mde_profile_writer`;
            } finally {
              await admin`revoke create on schema mde_private from mde_profile_writer`;
            }
          },
        },
      ];
      for (const drift of metadataDrift) {
        await drift.break();
        try {
          await expect(checkProfileReadiness(first)).rejects.toThrow(
            "Dedicated identity database login required",
          );
          await expect(profileStore(first)(person)).rejects.toThrow(
            "Dedicated identity database login required",
          );
          const [counts] = await admin`select
            (select count(*)::int from public.profiles) as profiles,
            (select count(*)::int from mde_private.profile_provision_audit) as receipts`;
          expect(counts).toEqual({ profiles: 0, receipts: 0 });
        } finally {
          await drift.restore();
        }
        await checkProfileReadiness(first);
      }
      // A public RPC can expose business data even without a table grant.
      // Use the same name/signature as the private allowlisted RPC to prove
      // that the exception is tied to its schema and OID, not its name.
      await admin`create function public.ensure_profile(text, text, text, text)
        returns integer language sql security definer set search_path = ''
        as 'select 1'`;
      try {
        await admin`revoke all on function public.ensure_profile(text, text, text, text) from public`;
        await checkProfileReadiness(first);
        const grants = [
          {
            grant: () =>
              admin`grant execute on function public.ensure_profile(text, text, text, text) to mde_profile_qa_login`,
            revoke: () =>
              admin`revoke execute on function public.ensure_profile(text, text, text, text) from mde_profile_qa_login`,
          },
          {
            grant: () =>
              admin`grant execute on function public.ensure_profile(text, text, text, text) to mde_profile_runtime`,
            revoke: () =>
              admin`revoke execute on function public.ensure_profile(text, text, text, text) from mde_profile_runtime`,
          },
          {
            grant: () =>
              admin`grant execute on function public.ensure_profile(text, text, text, text) to public`,
            revoke: () =>
              admin`revoke execute on function public.ensure_profile(text, text, text, text) from public`,
          },
        ];
        for (const { grant, revoke } of grants) {
          await grant();
          try {
            await expect(checkProfileReadiness(first)).rejects.toThrow(
              "Dedicated identity database login required",
            );
            await expect(profileStore(first)(person)).rejects.toThrow(
              "Dedicated identity database login required",
            );
          } finally {
            await revoke();
          }
          await checkProfileReadiness(first);
        }
        const [counts] = await admin`select
          (select count(*)::int from public.profiles) as profiles,
          (select count(*)::int from mde_private.profile_provision_audit) as receipts`;
        expect(counts).toEqual({ profiles: 0, receipts: 0 });
      } finally {
        await admin`drop function public.ensure_profile(text, text, text, text)`;
      }
      const stores = [profileStore(first), profileStore(second)];
      const ids = await Promise.all(
        Array.from({ length: 24 }, (_, i) =>
          stores[i % 2]!(i < 12 ? person : other),
        ),
      );
      expect(new Set(ids.slice(0, 12)).size).toBe(1);
      expect(new Set(ids.slice(12)).size).toBe(1);
      expect(ids[0]).not.toBe(ids[12]);

      await admin.begin(async (tx) => {
        await tx`select id from public.profiles where id = ${ids[0]} for update`;
        await expect(stores[0]!(person)).rejects.toThrow(/lock timeout/i);
      });
      // Occupy the sole pool slot. A queued request must abort before it can write.
      const held = await first.reserve();
      try {
        const [before] =
          await admin`select count(*)::int as count from mde_private.profile_provision_audit`;
        const start = performance.now();
        await expect(stores[0]!(person)).rejects.toMatchObject({
          name: "TimeoutError",
        });
        const elapsed = performance.now() - start;
        expect(elapsed).toBeGreaterThanOrEqual(4500);
        expect(elapsed).toBeLessThan(9000);
        const [after] =
          await admin`select count(*)::int as count from mde_private.profile_provision_audit`;
        expect(after).toEqual(before);
      } finally {
        await held.release();
      }
      // Real HTTP + real database; the native identity provider is synthetic here.
      const origin = "https://openbot.example.invalid";
      const native = (async (_url: URL, init: RequestInit) => {
        const cookie = new Headers(init.headers).get("Cookie");
        const token = cookie?.split("=")[1];
        if (token === "foreign") return Response.json({}, { status: 404 });
        if (token === "unavailable") {
          return Response.json({ internal: "not public" }, { status: 500 });
        }
        if (token === "malformed") return Response.json({ person: {} });
        if (!["a", "b", "revoked"].includes(token ?? "")) {
          return Response.json({}, { status: 401 });
        }
        return Response.json({
          person: {
            id: token === "b" ? "concurrent-b" : "concurrent-a",
            email: "same@example.invalid",
            name: "QA",
            revoked: token === "revoked",
          },
        });
      }) as unknown as typeof fetch;
      const diagnostics: string[] = [];
      const report = (code: string) => diagnostics.push(code);
      const server = serveProfile(
        createProfileHandler(
          { origin, issuer: "qa-openbot", organizationId: "mde" },
          stores[0]!,
          native,
          report,
        ),
        "127.0.0.1",
        0,
        () => checkProfileReadiness(first),
      );
      // Exercise the same ingress configuration intended for deployment, with
      // the actual HTTP handler and database behind it. The native upstream is
      // deliberately a synthetic test authority; no live service is contacted.
      let releaseNativeStream: () => void = () => {};
      const nativeStreamRelease = new Promise<void>((resolve) => {
        releaseNativeStream = resolve;
      });
      const silentSockets = new Set<object>();
      let observeSilentClose: () => void = () => {};
      const silentClosed = new Promise<void>((resolve) => {
        observeSilentClose = resolve;
      });
      const nativeUpstream = Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch(request, nativeServer) {
          const path = new URL(request.url).pathname;
          if (path === "/qa-native-socket") {
            if (nativeServer.upgrade(request)) return;
            return new Response("Upgrade required", { status: 426 });
          }
          if (path === "/qa-native-stream") {
            const encoder = new TextEncoder();
            return new Response(
              new ReadableStream({
                start(controller) {
                  controller.enqueue(encoder.encode("data: first\n\n"));
                },
                async pull(controller) {
                  await nativeStreamRelease;
                  controller.enqueue(encoder.encode("data: second\n\n"));
                  controller.close();
                },
              }),
              { headers: { "Content-Type": "text/event-stream" } },
            );
          }
          return Response.json({
            path: new URL(request.url).pathname,
            host: request.headers.get("host"),
            proto: request.headers.get("x-forwarded-proto"),
            ip: request.headers.get("x-forwarded-for"),
            realIp: request.headers.get("x-real-ip"),
            forwarded: request.headers.get("forwarded"),
          });
        },
        websocket: {
          message(socket, message) {
            if (message === "qa-no-echo") silentSockets.add(socket);
            else socket.send(message);
          },
          close(socket) {
            if (silentSockets.delete(socket)) observeSilentClose();
          },
        },
      });
      const ingress = `mde-profile-ingress-qa-${process.pid}`;
      let proxy!: URL;
      let started = false;
      try {
        expect((await fetch(new URL("/health", server.url))).status).toBe(200);
        expect(
          (
            await fetch(
              new URL("/api/v2/organizations/mde/people/me", server.url),
            )
          ).status,
        ).toBe(404);
        const image = process.env.MDE_INGRESS_QA_IMAGE;
        if (!image?.startsWith("mde-ingress-qa:"))
          throw new Error("Run the existing identity QA runner");
        const user = Bun.spawnSync([
          "docker",
          "run",
          "--rm",
          "--network",
          "none",
          "--entrypoint",
          "id",
          image,
          "-u",
        ]);
        expect(user.exitCode).toBe(0);
        expect(user.stdout.toString().trim()).toBe("10001");

        expect((await fetch(new URL("/ready", server.url))).status).toBe(200);
        await admin`grant select (id) on public.profiles to mde_profile_qa_login`;
        try {
          const failure = await fetch(new URL("/ready", server.url));
          expect(failure.status).toBe(503);
          expect(await failure.text()).toBe("unavailable");
        } finally {
          await admin`revoke select (id) on public.profiles from mde_profile_qa_login`;
        }
        for (const ranges of [
          "",
          "   ",
          "private_ranges",
          "0.0.0.0/0",
          "::/0",
          "127.0.0.1/99",
          "not-an-ip/24",
          "127.0.0.1",
        ]) {
          const invalid = Bun.spawnSync([
            "docker",
            "run",
            "--rm",
            "--network",
            "none",
            "-e",
            `MDE_TRUSTED_EDGE_CIDRS=${ranges}`,
            "-e",
            "MDE_PUBLIC_HOST=openbot.example.invalid",
            "-e",
            "MDE_PROFILE_UPSTREAM=127.0.0.1:3002",
            "-e",
            "OPENBOT_UPSTREAM=127.0.0.1:3001",
            image,
            "caddy",
            "validate",
            "--config",
            "/etc/caddy/Caddyfile",
            "--adapter",
            "caddyfile",
          ]);
          expect(invalid.exitCode).toBe(1);
          expect(invalid.stderr.toString()).toContain(
            "MDE ingress requires valid",
          );
        }
        // Synthetic IPv6 /80 fixture; validation does not establish edge ownership.
        const ipv6Fixture = Bun.spawnSync([
          "docker",
          "run",
          "--rm",
          "--network",
          "none",
          "-e",
          "MDE_TRUSTED_EDGE_CIDRS=2001:db8:1234:5678:9abc::/80",
          "-e",
          "MDE_PUBLIC_HOST=openbot.example.invalid",
          "-e",
          "MDE_PROFILE_UPSTREAM=127.0.0.1:3002",
          "-e",
          "OPENBOT_UPSTREAM=127.0.0.1:3001",
          image,
          "caddy",
          "validate",
          "--config",
          "/etc/caddy/Caddyfile",
          "--adapter",
          "caddyfile",
        ]);
        expect(ipv6Fixture.exitCode).toBe(0);
        let ready = false;
        // Host networking ignores Docker port publishing. Retry startup only
        // on a confirmed bind collision, never on an application failure.
        for (let attempt = 0; attempt < 3; attempt++) {
          const reservation = Bun.serve({
            hostname: "127.0.0.1",
            port: 0,
            fetch: () => new Response(null, { status: 503 }),
          });
          const port = reservation.port;
          await reservation.stop(true);
          proxy = new URL(`http://127.0.0.1:${port}`);
          const docker = Bun.spawnSync([
            "docker",
            "run",
            "-d",
            "--network",
            "host",
            "--name",
            ingress,
            "-e",
            `PORT=${port}`,
            "-e",
            "MDE_INGRESS_BIND=127.0.0.1",
            "-e",
            "MDE_TRUSTED_EDGE_CIDRS=127.0.0.1/32",
            "-e",
            "MDE_PUBLIC_HOST=openbot.example.invalid",
            "-e",
            `MDE_PROFILE_UPSTREAM=127.0.0.1:${server.port}`,
            "-e",
            `OPENBOT_UPSTREAM=127.0.0.1:${nativeUpstream.port}`,
            image,
          ]);
          expect(docker.exitCode).toBe(0);
          started = true;
          for (let i = 0; i < 40; i++) {
            try {
              const response = await fetch(new URL("/health", proxy), {
                signal: AbortSignal.timeout(1000),
              });
              if (response.ok) {
                expect(await response.json()).toEqual({
                  path: "/health",
                  host: "openbot.example.invalid",
                  proto: "https",
                  ip: "127.0.0.1",
                  realIp: "127.0.0.1",
                  forwarded: null,
                });
                ready = true;
                break;
              }
            } catch {
              // Wait only for local ingress startup.
            }
            await Bun.sleep(100);
          }
          if (ready) break;
          const logs = Bun.spawnSync(["docker", "logs", ingress]);
          const diagnostic = logs.stderr.toString() + logs.stdout.toString();
          Bun.spawnSync(["docker", "rm", "-f", ingress]);
          started = false;
          if (!diagnostic.includes("address already in use")) {
            throw new Error(`Ingress startup failed: ${diagnostic}`);
          }
        }
        expect(ready).toBe(true);
        // The public route never exposes the private readiness handler.
        expect(
          await (await fetch(new URL("/ready", proxy))).json(),
        ).toMatchObject({ path: "/ready" });
        const nativePath = "/api/v2/organizations/mde/people/me";
        expect(await (await fetch(new URL(nativePath, proxy))).json()).toEqual({
          path: nativePath,
          host: "openbot.example.invalid",
          proto: "https",
          ip: "127.0.0.1",
          realIp: "127.0.0.1",
          forwarded: null,
        });
        // Native SSE and WebSocket paths must remain on the native upstream.
        // The upstream cannot finish until the client sees the first event.
        // A buffering proxy therefore times out rather than passing by chance.
        try {
          const stream = await fetch(new URL("/qa-native-stream", proxy), {
            signal: AbortSignal.timeout(5000),
          });
          expect(stream.headers.get("Content-Type")).toContain(
            "text/event-stream",
          );
          const reader = stream.body?.getReader();
          expect(reader).toBeDefined();
          const decoder = new TextDecoder();
          let streamed = "";
          while (!streamed.includes("\n\n")) {
            const firstChunk = await reader!.read();
            if (firstChunk.done) throw new Error("Native SSE ended early");
            streamed += decoder.decode(firstChunk.value, { stream: true });
          }
          expect(streamed).toBe("data: first\n\n");
          releaseNativeStream();
          for (;;) {
            const next = await reader!.read();
            if (next.done) break;
            streamed += decoder.decode(next.value, { stream: true });
          }
          streamed += decoder.decode();
          expect(streamed).toBe("data: first\n\ndata: second\n\n");
        } finally {
          // Unblock the synthetic upstream even on timeout or assertion failure.
          releaseNativeStream();
        }
        const socketUrl = new URL("/qa-native-socket", proxy);
        socketUrl.protocol = "ws:";
        async function echo(payload: string, timeoutMs: number) {
          const socket = new WebSocket(socketUrl);
          const deadline = AbortSignal.timeout(timeoutMs);
          let onTimeout: (() => void) | undefined;
          try {
            return await new Promise<string>((resolve, reject) => {
              onTimeout = () =>
                reject(new Error("Native socket proxy timed out"));
              deadline.addEventListener("abort", onTimeout, { once: true });
              socket.onopen = () => socket.send(payload);
              socket.onmessage = (event) => resolve(String(event.data));
              socket.onerror = () =>
                reject(new Error("Native socket proxy failed"));
              socket.onclose = () =>
                reject(new Error("Native socket proxy closed before echo"));
            });
          } finally {
            if (onTimeout) deadline.removeEventListener("abort", onTimeout);
            socket.close();
          }
        }
        expect(await echo("native-stream-ok", 5000)).toBe("native-stream-ok");
        await expect(echo("qa-no-echo", 1000)).rejects.toThrow(
          "Native socket proxy timed out",
        );
        expect(await echo("native-stream-ok", 5000)).toBe("native-stream-ok");
        const closeDeadline = AbortSignal.timeout(5000);
        let rejectClose: () => void = () => {};
        try {
          await Promise.race([
            silentClosed,
            new Promise<never>((_, reject) => {
              rejectClose = () =>
                reject(new Error("Upstream did not close silent socket"));
              closeDeadline.addEventListener("abort", rejectClose, {
                once: true,
              });
            }),
          ]);
        } finally {
          closeDeadline.removeEventListener("abort", rejectClose);
        }
        expect(silentSockets.size).toBe(0);
        // Trusted edge supplies the client IP. Forged chain entries must not
        // reach native auth; an untrusted peer cannot set either IP header.
        for (const ip of ["203.0.113.10", "203.0.113.11"]) {
          const response = await fetch(new URL(nativePath, proxy), {
            headers: {
              "X-Real-IP": ip,
              "X-Forwarded-For": `198.51.100.99, ${ip}`,
              Forwarded: "for=198.51.100.99",
            },
          });
          expect(await response.json()).toEqual({
            path: nativePath,
            host: "openbot.example.invalid",
            proto: "https",
            ip,
            realIp: ip,
            forwarded: null,
          });
        }
        const fallback = await fetch(new URL(nativePath, proxy), {
          headers: { "X-Forwarded-For": "198.51.100.99, 203.0.113.12" },
        });
        expect(await fallback.json()).toEqual({
          path: nativePath,
          host: "openbot.example.invalid",
          proto: "https",
          ip: "203.0.113.12",
          realIp: "203.0.113.12",
          forwarded: null,
        });
        // The immediate peer is not trusted even if it forges the forwarded IP.
        // Reject both native and profile paths without reaching either upstream.
        for (const path of [nativePath, PROFILE_PATH, "/health"]) {
          const untrusted = Bun.spawn(
            [
              "curl",
              "-sS",
              ...(path === PROFILE_PATH
                ? [
                    "-X",
                    "POST",
                    "-H",
                    `Origin: ${origin}`,
                    "-H",
                    "Sec-Fetch-Site: same-origin",
                    "-H",
                    "X-MDE-Profile-Request: 1",
                    "-H",
                    "Cookie: __Secure-better-auth.session_token=a",
                  ]
                : []),
              "--max-time",
              "5",
              "--interface",
              "127.0.0.2",
              "-w",
              "%{http_code}",
              "-H",
              "X-Real-IP: 127.0.0.1",
              "-H",
              "X-Forwarded-For: 127.0.0.1",
              "-H",
              "Forwarded: for=127.0.0.1",
              new URL(path, proxy).href,
            ],
            { stdout: "pipe", stderr: "pipe" },
          );
          const [body, exit] = await Promise.all([
            new Response(untrusted.stdout).text(),
            untrusted.exited,
          ]);
          expect(exit).toBe(0);
          expect(body).toBe("Forbidden403");
        }
        const call = (token: string, init: RequestInit = {}, suffix = "") => {
          const headers = new Headers({
            Origin: origin,
            "Sec-Fetch-Site": "same-origin",
            "X-MDE-Profile-Request": "1",
            Cookie: token ? `__Secure-better-auth.session_token=${token}` : "",
          });
          for (const [key, value] of new Headers(init.headers))
            headers.set(key, value);
          return fetch(new URL(PROFILE_PATH + suffix, proxy), {
            method: "POST",
            ...init,
            headers,
          });
        };
        for (const [token, id] of [
          ["a", ids[0]],
          ["b", ids[12]],
        ] as const) {
          const response = await call(token);
          expect(response.status).toBe(200);
          expect(response.headers.get("Cache-Control")).toBe(
            "private, no-store",
          );
          expect(await response.json()).toEqual({ profileId: id });
        }
        expect((await call("")).status).toBe(401);
        expect((await call("bad")).status).toBe(401);
        expect((await call("foreign")).status).toBe(403);
        expect((await call("revoked")).status).toBe(403);
        for (const token of ["unavailable", "malformed"]) {
          const response = await call(token);
          expect(response.status).toBe(503);
          expect(await response.json()).toEqual({
            error: "profile_unavailable",
          });
        }
        expect(
          (await call("a", { headers: { Origin: "https://foreign.invalid" } }))
            .status,
        ).toBe(403);
        expect(
          (await call("a", { headers: { "Sec-Fetch-Site": "cross-site" } }))
            .status,
        ).toBe(403);
        expect(
          (await call("a", { headers: { "X-MDE-Profile-Request": "" } }))
            .status,
        ).toBe(403);
        const unsupported = await call("a", { method: "GET" });
        expect(unsupported.status).toBe(405);
        expect(unsupported.headers.get("Allow")).toBe("POST");
        expect(unsupported.headers.get("Cache-Control")).toBe(
          "private, no-store",
        );
        expect(await unsupported.json()).toEqual({
          error: "method_not_allowed",
        });
        expect((await fetch(new URL(BUSINESS_NAMESPACE, proxy))).status).toBe(
          404,
        );
        expect((await call("a", { method: "OPTIONS" })).status).toBe(405);
        expect((await call("a", {}, "/other")).status).toBe(404);
        expect((await call("a", {}, "/")).status).toBe(404);
        expect((await call("a", { method: "GET" }, "/")).status).toBe(404);
        expect(
          (await call("a", { body: JSON.stringify({ profileId: ids[12] }) }))
            .status,
        ).toBe(400);
        expect((await call("a", {}, `?profileId=${ids[12]}`)).status).toBe(400);
        const diagnosticRequest = () =>
          new Request(origin + PROFILE_PATH, {
            method: "POST",
            headers: {
              Origin: origin,
              "Sec-Fetch-Site": "same-origin",
              "X-MDE-Profile-Request": "1",
              Cookie: "__Secure-better-auth.session_token=a",
            },
          });
        // Real SQL misconfiguration and authorization failures must be distinct
        // for operators while returning the same redacted client response.
        for (const handler of [
          createProfileHandler(
            { origin, issuer: "qa-openbot", organizationId: "mde" },
            profileStore(admin),
            native,
            report,
          ),
          createProfileHandler(
            { origin, issuer: "wrong-issuer", organizationId: "mde" },
            stores[0]!,
            native,
            report,
          ),
        ]) {
          const response = await handler(diagnosticRequest());
          expect(response.status).toBe(503);
          expect(await response.json()).toEqual({
            error: "profile_unavailable",
          });
        }
        // Verify actual Bun fetch timeout diagnostics, not an invented exception.
        // The loopback endpoint receives no real session credential; shorten only
        // the test transport timeout so the production deadline stays unchanged.
        const slowNative = Bun.serve({
          hostname: "127.0.0.1",
          port: 0,
          async fetch() {
            await Bun.sleep(300);
            return Response.json({});
          },
        });
        try {
          const timeoutHandler = createProfileHandler(
            { origin, issuer: "qa-openbot", organizationId: "mde" },
            stores[0]!,
            (() =>
              fetch(slowNative.url, {
                signal: AbortSignal.timeout(30),
              })) as unknown as typeof fetch,
            report,
          );
          const response = await timeoutHandler(diagnosticRequest());
          expect(response.status).toBe(503);
          expect(await response.json()).toEqual({
            error: "profile_unavailable",
          });
        } finally {
          await slowNative.stop(true);
        }
        // The exact log payload is allowlisted; no thrown message or SQL escapes.
        expect(diagnostics).toEqual([
          "native_unavailable",
          "native_invalid_response",
          "database_login_configuration",
          "database_authorization_denied",
          "native_timeout",
        ]);
        const [counts] = await admin`select
          (select count(*)::int from public.profiles) as profiles,
          (select count(*)::int from mde_private.profile_provision_audit) as receipts`;
        expect(counts).toEqual({ profiles: 2, receipts: 26 });
        // A already made one successful call; five more consume the remaining
        // quota. Rejected requests create no receipts; B remains independent.
        for (let i = 0; i < 5; i++) {
          expect((await call("a")).status).toBe(200);
        }
        const limited = await call("a");
        expect(limited.status).toBe(429);
        expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThan(0);
        expect(await limited.json()).toEqual({ error: "rate_limited" });
        expect((await call("b")).status).toBe(200);
        const [afterLimit] = await admin`select
          (select count(*)::int from public.profiles) as profiles,
          (select count(*)::int from mde_private.profile_provision_audit) as receipts`;
        expect(afterLimit).toEqual({ profiles: 2, receipts: 32 });
        // Simulate the private profile service being unavailable. Native paths
        // must still work, and unsupported profile methods fail at the ingress.
        await server.stop(true);
        expect((await call("a", { method: "GET" })).status).toBe(405);
        expect((await call("a", { method: "OPTIONS" })).status).toBe(405);
        expect((await call("a")).status).toBe(502);
        expect((await fetch(new URL("/health", proxy))).status).toBe(200);
        const nativeDuringOutage = await fetch(new URL(nativePath, proxy));
        expect(nativeDuringOutage.status).toBe(200);
        expect(await nativeDuringOutage.json()).toMatchObject({
          path: nativePath,
          host: "openbot.example.invalid",
          proto: "https",
        });
      } finally {
        if (started) Bun.spawnSync(["docker", "rm", "-f", ingress]);
        await nativeUpstream.stop(true);
        try {
          await server.stop(true);
        } catch {
          // The profile server is already stopped by the outage test.
        }
      }
    } finally {
      await Promise.all([first.close(), second.close(), admin.close()]);
    }
  },
  30000,
);
