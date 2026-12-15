import { expect, setDefaultTimeout, test } from "bun:test";

setDefaultTimeout(15_000);

import {
  EXPECTED_REPO,
  parseDeploymentList,
  parseTarget,
  railwayFailureHint,
  verifyDeployment,
  verifySourcePolicy,
} from "./mde-deployment-check.mjs";
import {
  args,
  expected,
  fixture,
  ids,
  mastra,
  openbot,
  type ProbeResult,
  sha,
  target,
  url,
} from "./mde-deployment-test-fixtures";

test("requires explicit distinct targets, a full reviewed SHA and a clean HTTPS origin", () => {
  expect(parseTarget(args)).toEqual(target);
  expect(() => parseTarget([])).toThrow();
  expect(() => parseTarget([...args.slice(0, -1), "main"])).toThrow();
  expect(() =>
    parseTarget(args.map((v) => (v === mastra ? openbot : v))),
  ).toThrow();
  for (const unsafe of [
    "http://mde.example.invalid",
    "https://user:secret@mde.example.invalid",
    `${url}/path`,
    `${url}?token=secret`,
  ]) {
    expect(() =>
      parseTarget(args.map((v) => (v === url ? unsafe : v))),
    ).toThrow();
  }
});

test("checks both latest deployments, both runtime probes, public health and rechecks the deployment IDs", async () => {
  const { io, calls, reports } = fixture();
  await verifyDeployment(target, expected, io);
  expect(calls).toEqual([
    "deployment:mastra",
    "deployment:openbot",
    `probe:mastra:${ids.mastra}`,
    `probe:openbot:${ids.openbot}`,
    "public",
    "deployment:mastra",
    "deployment:openbot",
  ]);
  expect(reports.at(-1)).toContain("not customer acceptance");
  expect(reports.at(-1)).toContain("selected instances");
  expect(reports.at(-1)).toContain("other replicas");
});

test("passes over a SKIPPED newest deployment only for the revision the operator names", async () => {
  const older = "c".repeat(40);
  expect(() => parseTarget([...args, "--mastra-sha", "main"])).toThrow();
  expect(() => parseTarget([...args, "--openbot-sha", "main"])).toThrow();
  for (const stale of ["openbot", "mastra"] as const) {
    const named = { ...target, [`${stale}-sha`]: older };
    expect(parseTarget([...args, `--${stale}-sha`, older])).toEqual(named);
    const rows = (role: "openbot" | "mastra") => [
      {
        id: "d".repeat(8) + ids.openbot.slice(8),
        status: "SKIPPED",
        meta: { commitHash: sha },
      },
      {
        id: role === "mastra" ? ids.mastra : ids.openbot,
        status: "SUCCESS",
        meta: { commitHash: role === stale ? older : sha },
      },
    ];
    const { io, reports } = fixture();
    io.deployment = rows;
    await verifyDeployment(named, expected, io);
    expect(reports.at(-1)).toContain("PASS");
    // Without the explicit older SHA the stale service is a mismatch, not a pass.
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      `${stale} revision mismatch`,
    );
    // Naming an older SHA is not enough: --sha must have been skipped.
    io.deployment = (role) => rows(role).slice(1);
    await expect(verifyDeployment(named, expected, io)).rejects.toThrow(
      `${stale} runs an older revision without a skipped deployment of --sha`,
    );
  }
  // A skipped row alone is never a running deployment.
  const { io } = fixture();
  io.deployment = () => [
    { id: ids.mastra, status: "SKIPPED", meta: { commitHash: sha } },
  ];
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra deployment not ready",
  );
});

test("does not accept an old successful deployment behind a new building or failed candidate", async () => {
  const { io, calls } = fixture();
  for (const status of ["BUILDING", "FAILED", "REMOVED"]) {
    io.deployment = () => [
      { id: ids.mastra, status, meta: { commitHash: sha } },
      { id: ids.openbot, status: "SUCCESS", meta: { commitHash: sha } },
    ];
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      "mastra deployment not ready",
    );
  }
  expect(calls).toEqual([]);
});

test("fails stale revisions and missing deployment metadata before contacting runtimes", async () => {
  const { io, calls } = fixture();
  io.deployment = () => [
    { id: ids.mastra, status: "SUCCESS", meta: { commitHash: "b".repeat(40) } },
  ];
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra revision mismatch",
  );
  expect(calls).toEqual([]);
  for (const row of [
    { id: ids.mastra, status: "SUCCESS" },
    { id: ids.mastra, status: "SUCCESS", meta: {} },
  ]) {
    io.deployment = () => [row];
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      "mastra source revision missing or invalid",
    );
  }
  expect(calls).toEqual([]);
});

test("fails closed on each runtime check, including missing booleans and public health", async () => {
  const { io } = fixture();
  const goodProbe = io.probe;
  for (const [role, field] of [
    ["mastra", "identity"],
    ["mastra", "deploymentIdentity"],
    ["mastra", "revisionIdentity"],
    ["mastra", "model"],
    ["mastra", "core"],
    ["mastra", "gateway"],
    ["mastra", "gatewayHealth"],
    ["mastra", "health"],
    ["mastra", "agent"],
    ["mastra", "authorization"],
    ["mastra", "guidance"],
    ["openbot", "identity"],
    ["openbot", "deploymentIdentity"],
    ["openbot", "revisionIdentity"],
    ["openbot", "model"],
    ["openbot", "tenant"],
    ["openbot", "OPENBOT_EDITION"],
    ["openbot", "OPENBOT_ORGANIZATION_AUTH_URL"],
    ["openbot", "GOOGLE_OAUTH_CLIENT_ID"],
    ["openbot", "GOOGLE_OAUTH_CLIENT_SECRET"],
    ["openbot", "BETTER_AUTH_SECRET"],
    ["openbot", "BETTER_AUTH_URL"],
    ["openbot", "TRUSTED_ORIGINS"],
    ["openbot", "INITIAL_ADMIN_EMAILS"],
    ["openbot", "privateHealth"],
    ["openbot", "privateAgent"],
  ] as const) {
    io.probe = (r, id) => ({
      ...goodProbe(r, id),
      ...(r === role ? Object.fromEntries([[field, false]]) : {}),
    });
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      `${role} ${field}`,
    );
  }
  io.probe = goodProbe;
  io.publicHealth = () => false;
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "public health",
  );
});

for (const changingRole of ["mastra", "openbot"] as const) {
  test(`rejects a rollout that changes ${changingRole} deployment ID during verification`, async () => {
    const { io } = fixture();
    const original = io.deployment;
    let reads = 0;
    io.deployment = (role) => {
      const rows = original(role);
      if (role === changingRole && ++reads === 2) {
        rows[0].id = changingRole === "mastra" ? ids.openbot : ids.mastra;
      }
      return rows;
    };
    await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
      "changed during verification",
    );
  });
}

test("requires true booleans and rejects absent or malformed deployment evidence", async () => {
  const { io } = fixture();
  const deployment = io.deployment;
  io.deployment = () => [];
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra deployment not ready",
  );
  io.deployment = deployment;
  const probe = io.probe;
  io.probe = (role, id) =>
    ({
      ...probe(role, id),
      identity: undefined,
    }) as unknown as ProbeResult;
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra identity",
  );
  io.probe = (role, id) =>
    ({
      ...probe(role, id),
      identity: "true",
    }) as unknown as ProbeResult;
  await expect(verifyDeployment(target, expected, io)).rejects.toThrow(
    "mastra identity",
  );
});

test("CLI rejects credential-bearing inputs without echoing their contents", () => {
  const secret = crypto.randomUUID();
  const result = Bun.spawnSync(
    [
      process.execPath,
      "scripts/mde-deployment-check.mjs",
      ...args.map((v) =>
        v === url ? `https://user:${secret}@mde.example.invalid` : v,
      ),
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  expect(result.exitCode).toBe(1);
  expect(result.stderr.toString()).toContain("FAIL:");
  expect(result.stderr.toString()).not.toContain(secret);
  expect(result.stdout.toString()).not.toContain(secret);
});

test("Railway CLI error diagnostics reveal only bounded status or known OS codes", () => {
  expect(railwayFailureHint({ status: 255 })).toBe("exit 255");
  expect(railwayFailureHint({ code: "ENOENT" })).toBe(
    "CLI executable not found",
  );
  expect(railwayFailureHint({ code: "ETIMEDOUT" })).toBe(
    "CLI request timed out",
  );
  expect(railwayFailureHint({ code: "EACCES" })).toBe(
    "CLI execution permission denied",
  );
  const privateValue = crypto.randomUUID();
  expect(
    railwayFailureHint({
      code: privateValue,
      status: privateValue,
      stderr: privateValue,
    }),
  ).toBe("transport error");
});

test("invalid Railway JSON or response shape fails without leaking raw payload", () => {
  expect(parseDeploymentList("[]", "mastra")).toEqual([]);
  expect(() => parseDeploymentList("not JSON", "mastra")).toThrow(
    "mastra Railway deployment JSON invalid",
  );
  expect(() => parseDeploymentList("{}", "openbot")).toThrow(
    "openbot Railway deployment response must be an array",
  );
});

const repo = EXPECTED_REPO;

function sourceEvidence() {
  return {
    data: {
      environment: {
        id: target.environment,
        projectId: target.project,
        config: {
          services: Object.fromEntries(
            [target.openbot, target.mastra].map((id) => [
              id,
              { source: { repo, branch: "main" } },
            ]),
          ),
        },
      },
      openbot: {
        edges: [
          { node: { repository: repo, branch: "main", checkSuites: true } },
        ],
        pageInfo: { hasNextPage: false },
      },
      mastra: {
        edges: [
          { node: { repository: repo, branch: "main", checkSuites: true } },
        ],
        pageInfo: { hasNextPage: false },
      },
    },
  };
}

test("source policy verifies both scoped main triggers without a source pin", () => {
  const reports: string[] = [];
  verifySourcePolicy(target, JSON.stringify(sourceEvidence()), (m: string) => {
    reports.push(m);
  });
  expect(reports).toHaveLength(2);
  expect(reports.every((m) => m.includes("source policy passed"))).toBe(true);
});

test("source policy accepts a null pin but rejects malformed or unknown pin evidence", () => {
  for (const pin of [null, "", " ", false, 0, {}, "short-sha", sha]) {
    const evidence = sourceEvidence();
    Object.assign(
      evidence.data.environment.config.services[target.mastra].source,
      { commitSha: pin },
    );
    const reports: string[] = [];
    const verify = () => {
      verifySourcePolicy(
        target,
        JSON.stringify(evidence),
        (message: string) => {
          reports.push(message);
        },
      );
    };
    if (pin === null) {
      expect(verify).not.toThrow();
      expect(reports).toHaveLength(2);
    } else {
      expect(verify).toThrow("source policy verification failed");
      expect(reports).toContain(
        pin === sha
          ? "mastra source commit pin present"
          : "mastra source commit pin evidence invalid",
      );
    }
  }
});

test("source policy names pins, missing trigger evidence and disabled Wait for CI without leaking data", () => {
  const evidence = sourceEvidence();
  const privateMarker = crypto.randomUUID();
  const source =
    evidence.data.environment.config.services[target.mastra].source;
  Object.assign(source, { branch: privateMarker, commitSha: sha });
  evidence.data.mastra.edges = [];
  evidence.data.openbot.edges[0].node.checkSuites = false;
  const reports: string[] = [];
  expect(() => {
    verifySourcePolicy(target, JSON.stringify(evidence), (m: string) => {
      reports.push(m);
    });
  }).toThrow("source policy verification failed");
  const report = reports.join("\n");
  expect(report).toContain("mastra source commit pin");
  expect(report).toContain("mastra source branch");
  expect(report).toContain("mastra trigger evidence missing");
  expect(report).toContain("openbot Wait for CI disabled");
  expect(report).not.toContain(privateMarker);
  expect(report).not.toContain(sha);
});

test("source policy rejects wrong scope, missing or malformed evidence and ambiguous triggers", () => {
  for (const mutate of [
    (x: ReturnType<typeof sourceEvidence>) => {
      x.data.environment.projectId = target.mastra;
    },
    (x: ReturnType<typeof sourceEvidence>) => {
      x.data.environment.config.services = Object.fromEntries(
        Object.entries(x.data.environment.config.services).filter(
          ([key]) => key !== target.openbot,
        ),
      );
    },
    (x: ReturnType<typeof sourceEvidence>) => {
      x.data.openbot.edges.push(x.data.openbot.edges[0]);
    },
    (x: ReturnType<typeof sourceEvidence>) => {
      x.data.openbot.pageInfo.hasNextPage = true;
    },
    (x: ReturnType<typeof sourceEvidence>) => {
      Object.assign(x.data.openbot.edges[0].node, { checkSuites: "true" });
    },
    (x: ReturnType<typeof sourceEvidence>) => {
      x.data.openbot.edges[0].node.repository = "other/repo";
    },
  ]) {
    const x = sourceEvidence();
    mutate(x);
    const { io } = fixture();
    expect(() => {
      verifySourcePolicy(target, JSON.stringify(x), (message: string) => {
        io.report(message);
      });
    }).toThrow();
  }
  for (const invalid of [
    "not JSON",
    "null",
    "{}",
    '{"errors":[{"message":"private marker"}]}',
  ]) {
    const { io } = fixture();
    expect(() => {
      verifySourcePolicy(target, invalid, (message: string) => {
        io.report(message);
      });
    }).toThrow();
  }
});

test("source-only mode retains explicit scoped target validation", () => {
  expect(parseTarget([...args, "--source-policy-only"])).toEqual({
    ...target,
    "source-policy-only": true,
  });
});

test("does not report runtime success if source policy fails its final readback", async () => {
  const { io, reports } = fixture();
  await expect(
    verifyDeployment(target, expected, io, () => {
      const drift = sourceEvidence();
      Object.assign(
        drift.data.environment.config.services[target.openbot].source,
        { commitSha: sha },
      );
      verifySourcePolicy(target, JSON.stringify(drift), (message: string) => {
        io.report(message);
      });
    }),
  ).rejects.toThrow("source policy verification failed");
  expect(reports.some((m) => m.startsWith("PASS:"))).toBe(false);
});

test("rejects malformed GraphQL error fields even with valid source evidence", () => {
  const { io, reports } = fixture();
  for (const errors of [{ message: "private marker" }, null, "bad", 0, false]) {
    expect(() => {
      verifySourcePolicy(
        target,
        JSON.stringify({ ...sourceEvidence(), errors }),
        (message: string) => {
          io.report(message);
        },
      );
    }).toThrow("Railway source policy API error");
  }
  expect(reports).toHaveLength(0);
  expect(() => {
    verifySourcePolicy(
      target,
      JSON.stringify({ ...sourceEvidence(), errors: [] }),
      (message: string) => {
        io.report(message);
      },
    );
  }).not.toThrow();
});

test("runtime-only mode is explicit and cannot be combined with source-policy-only", async () => {
  const runtimeTarget = parseTarget([...args, "--runtime-only"]);
  expect(runtimeTarget["runtime-only"]).toBe(true);
  expect(() =>
    parseTarget([...args, "--runtime-only", "--source-policy-only"]),
  ).toThrow();
  const { io, reports } = fixture();
  await verifyDeployment(runtimeTarget, expected, io);
  expect(reports.at(-1)).toContain("source policy not checked");
  io.deployment = () => [
    { id: ids.mastra, status: "SUCCESS", meta: { commitHash: "b".repeat(40) } },
  ];
  await expect(verifyDeployment(runtimeTarget, expected, io)).rejects.toThrow(
    "revision mismatch",
  );
});

test("deployment identity is rechecked after the source policy readback", async () => {
  const { io, reports } = fixture();
  const original = io.deployment;
  await expect(
    verifyDeployment(target, expected, io, () => {
      io.deployment = (role) =>
        role === "mastra"
          ? [{ id: ids.openbot, status: "SUCCESS", meta: { commitHash: sha } }]
          : original(role);
    }),
  ).rejects.toThrow("Deployment changed during verification");
  expect(reports.some((m) => m.startsWith("PASS:"))).toBe(false);
});
