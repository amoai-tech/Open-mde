// Shared synthetic deployment identity and healthy probe evidence for the verifier suites.
export const sha = "a".repeat(40);
export const project = "11111111-1111-1111-1111-111111111111";
export const environment = "22222222-2222-2222-2222-222222222222";
export const openbot = "33333333-3333-3333-3333-333333333333";
export const mastra = "44444444-4444-4444-4444-444444444444";
export const url = "https://mde.example.invalid";
export const args = [
  "--project",
  project,
  "--environment",
  environment,
  "--openbot",
  openbot,
  "--mastra",
  mastra,
  "--url",
  url,
  "--sha",
  sha,
];
export const target = { project, environment, openbot, mastra, url, sha };
export const expected = {
  provider: "openai",
  model: "gpt-6-luna",
  core: "1.89.0",
};
type Deployment = {
  id: string;
  status: string;
  meta?: { commitHash?: string };
};
export const ids = {
  openbot: "55555555-5555-5555-5555-555555555555",
  mastra: "66666666-6666-6666-6666-666666666666",
};
type CommonProbe = {
  identity: boolean;
  deploymentIdentity: boolean;
  revisionIdentity: boolean;
  model: boolean;
};
export type ProbeResult = CommonProbe &
  (
    | {
        core: boolean;
        gateway: boolean;
        gatewayHealth: boolean;
        health: boolean;
        agent: boolean;
        authorization: boolean;
        guidance: boolean;
      }
    | {
        tenant: boolean;
        OPENBOT_EDITION: boolean;
        OPENBOT_ORGANIZATION_AUTH_URL: boolean;
        GOOGLE_OAUTH_CLIENT_ID: boolean;
        GOOGLE_OAUTH_CLIENT_SECRET: boolean;
        BETTER_AUTH_SECRET: boolean;
        BETTER_AUTH_URL: boolean;
        TRUSTED_ORIGINS: boolean;
        INITIAL_ADMIN_EMAILS: boolean;
        privateHealth: boolean;
        privateAgent: boolean;
      }
  );
export function fixture() {
  const calls: string[] = [];
  const reports: string[] = [];
  const io = {
    deployment: (role: "openbot" | "mastra"): Deployment[] => {
      calls.push(`deployment:${role}`);
      return [
        {
          id: role === "mastra" ? ids.mastra : ids.openbot,
          status: "SUCCESS",
          meta: { commitHash: sha },
        },
      ];
    },
    probe: (role: "openbot" | "mastra", deployment: string): ProbeResult => {
      calls.push(`probe:${role}:${deployment}`);
      return role === "mastra"
        ? {
            identity: true,
            deploymentIdentity: true,
            revisionIdentity: true,
            model: true,
            core: true,
            gateway: true,
            gatewayHealth: true,
            health: true,
            agent: true,
            authorization: true,
            guidance: true,
          }
        : {
            identity: true,
            deploymentIdentity: true,
            revisionIdentity: true,
            model: true,
            tenant: true,
            OPENBOT_EDITION: true,
            OPENBOT_ORGANIZATION_AUTH_URL: true,
            GOOGLE_OAUTH_CLIENT_ID: true,
            GOOGLE_OAUTH_CLIENT_SECRET: true,
            BETTER_AUTH_SECRET: true,
            BETTER_AUTH_URL: true,
            TRUSTED_ORIGINS: true,
            INITIAL_ADMIN_EMAILS: true,
            privateHealth: true,
            privateAgent: true,
          };
    },
    publicHealth: () => {
      calls.push("public");
      return true;
    },
    report(message: string) {
      reports.push(message);
    },
  };
  return { io, calls, reports };
}
