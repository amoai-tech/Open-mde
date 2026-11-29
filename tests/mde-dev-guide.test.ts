import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("MDE QA environment selects only its tenant and separate operational storage", () => {
  const env = parseEnv(read("examples/mde/.env.example"));
  expect(env).toMatchObject({
    TENANT_PACKAGE_DIR: "../examples/mde",
    EMBEDDED_POSTGRES: "on",
    DATABASE_URL: "",
    PORT: "3001",
    SERVER_PORT: "3001",
    OPENBOT_EDITION: "team",
    OPENBOT_SINGLE_USER: "true",
    OPENBOT_APP_URL: "http://127.0.0.1:13312",
    TRUSTED_ORIGINS: "http://127.0.0.1:13312",
    OPENBOT_PRODUCT_TELEMETRY: "0",
    COPILOTKIT_TELEMETRY_DISABLED: "1",
    OPENBOT_SELF_HOST_BANNER: "false",
  });
  for (const name of [
    "DEPLOYMENT_ID",
    "KEY_ENCRYPTION_KEY",
    "OPENBOT_INSTALL_TOKEN",
    "INTELLIGENCE_API_URL",
    "INTELLIGENCE_GATEWAY_WS_URL",
    "CPK_INTELLIGENCE_API_KEY",
    "COPILOTKIT_LICENSE_TOKEN",
    "OPENAI_API_KEY",
  ])
    expect(env[name]).toBe("");
  expect(Object.keys(env).some((name) => name.includes("SUPABASE"))).toBe(
    false,
  );
  expect(parseEnv(read(".env.example")).TENANT_PACKAGE_DIR).toBe(
    "../examples/fintech",
  );
});

test("MDE guide uses its own image, loopback port, install token and volume", () => {
  const sections = read("README.md")
    .replace(/\r\n/g, "\n")
    .split("---\n\n<div align=");
  expect(sections).toHaveLength(2);
  const guide = sections[0];
  expect(guide).toContain("examples/mde/.env.example");
  expect(guide).toContain("--env-file .env.mde.local");
  expect(guide).toContain("docker build -f examples/mde/Dockerfile");
  expect(guide).toContain("-p 127.0.0.1:13312:3001");
  expect(guide).toContain("--network mde-guide-qa-net");
  expect(guide).toContain("not a sign-in boundary");
  expect(guide).toContain("reuse its original encryption key");
  expect(guide).toContain("--retry-max-time 120");
  expect(guide).toContain("-v mde-guide-qa-data:/var/lib/postgresql");
  expect(guide).toContain("-e EMBEDDED_POSTGRES=on -e DATABASE_URL=");
  expect(guide).toContain("X-OpenBot-Install-Token");
  expect(guide).toContain(
    "must **never** be used for a public Railway service",
  );
  expect(read(".dockerignore").split("\n")).toContain("**/.env");
  expect(read(".dockerignore").split("\n")).toContain("**/.env.*");
});
