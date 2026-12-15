/**
 * Every check main requires runs on every pull request (.github/required-checks.json).
 *
 * With the merge queue gone, a job or step that ran only in a merge group never runs at all, and a
 * required check that does not run on a pull request lets nothing merge, or is bypassed. 1.2.16's
 * release notes found five CI-only pull requests with no `## Changelog`: they had merged around the
 * queue, where `release note` was checked. So each required check is pinned here to a job that runs
 * on a pull request's opened, synchronize and reopened events, and nothing anywhere still waits on
 * a merge group.
 */
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// It reads a directory tree, which grows with the repository (scripts/test-timeouts.ts).
setDefaultTimeout(15_000);

const ROOT = join(import.meta.dir, "..");
const WORKFLOWS = join(ROOT, ".github/workflows");

type Step = { if?: unknown };
type Job = { name?: string; if?: unknown; steps?: Step[] };
type Workflow = {
  on?: unknown;
  concurrency?: { group?: string; "cancel-in-progress"?: unknown };
  jobs: Record<string, Job>;
};
const workflow = (file: string) =>
  Bun.YAML.parse(readFileSync(join(WORKFLOWS, file), "utf8")) as Workflow;
const triggers = (wf: Workflow): Record<string, unknown> =>
  typeof wf.on === "string"
    ? { [wf.on]: null }
    : Array.isArray(wf.on)
      ? Object.fromEntries(wf.on.map((event) => [event, null]))
      : ((wf.on ?? {}) as Record<string, unknown>);
/** A pull_request trigger's activity types; GitHub's default when none are listed. */
const prTypes = (wf: Workflow): string[] | undefined => {
  const on = triggers(wf);
  if (!("pull_request" in on)) return undefined;
  const types = (on.pull_request as { types?: string[] } | null)?.types;
  return types ?? ["opened", "synchronize", "reopened"];
};

type Check = {
  context: string;
  workflow?: string;
  job?: string;
  posted?: string;
  stops?: boolean;
};
const ALL = (
  JSON.parse(
    readFileSync(join(ROOT, ".github/required-checks.json"), "utf8"),
  ) as { checks: Check[] }
).checks;
const POSTED = ALL.filter((check) => check.posted !== undefined);
const REQUIRED = ALL.filter(
  (check): check is Check & { workflow: string; job: string } =>
    check.posted === undefined,
);

describe("a required status posted from outside this repository", () => {
  /*
   * `server compatibility` is posted by the server's own CI after it runs its tests against the pull
   * request merged onto main. On 12 Dec 2026 two pull requests that changed the shared real-clock
   * guard merged before it had answered, though CONTRIBUTING.md called it required: the ruleset had
   * never required it, and the next guard change turned every server change red.
   */
  test("MDE uses the three actual required checks, without claiming an upstream server check", () => {
    expect(POSTED).toEqual([]);
    expect(ALL.map((check) => check.context).sort()).toEqual([
      "MDE branded image",
      "Static analysis (zizmor)",
      "verify",
    ]);
    expect(String(workflow("ci.yml").jobs.server?.if)).toContain(
      "github.repository == 'CopilotKit/OpenBot'",
    );
  });

  test("each says who posts it, names no workflow or job here, and stops nothing", () => {
    for (const check of POSTED)
      expect({
        context: check.context,
        posted: (check.posted ?? "").length > 0,
        workflow: check.workflow,
        job: check.job,
        stops: check.stops,
      }).toEqual({
        context: check.context,
        posted: true,
        workflow: undefined,
        job: undefined,
        stops: false,
      });
  });
});

describe("every required check runs on every pull request", () => {
  for (const check of REQUIRED)
    test(`"${check.context}" (${check.workflow}: ${check.job})`, () => {
      expect(check.workflow).toBeString();
      expect(check.job).toBeString();
      const wf = workflow(check.workflow);
      const job = wf.jobs[check.job];
      expect(job?.name).toBe(check.context);
      expect(prTypes(wf)).toEqual(
        expect.arrayContaining(["opened", "synchronize", "reopened"]),
      );
      expect(String(job?.if ?? "")).not.toContain("merge_group");
    });

  test("the release note runs again on a description edit, in a workflow and group of its own", () => {
    const rn = workflow("release-note-edited.yml");
    expect(prTypes(rn)).toContain("edited");
    // An edit never starts, re-runs or cancels CI: CI does not listen for edits, and the release
    // note's group is not CI's.
    expect(prTypes(workflow("ci.yml"))).not.toContain("edited");
    expect(rn.concurrency?.group).toContain("release-note-");
    expect(rn.concurrency?.group).not.toBe(
      workflow("ci.yml").concurrency?.group,
    );
    // A CI-only pull request passes with `none`: the check has no exception by path, so the section
    // is needed on every one (scripts/release-note-check.test.ts pins `none`).
    expect(Object.keys(workflow("ci.yml").jobs)).toContain("release-note");
    expect(workflow("ci.yml").jobs.verify).toHaveProperty("needs");
    expect(
      (workflow("ci.yml").jobs.verify as Job & { needs: string[] }).needs,
    ).toContain("release-note");
  });

  test("no workflow, job or step still triggers on or waits for a merge group", () => {
    const found: string[] = [];
    for (const file of readdirSync(WORKFLOWS).filter((f) =>
      /\.ya?ml$/.test(f),
    )) {
      const wf = workflow(file);
      if ("merge_group" in triggers(wf)) found.push(`${file}: on merge_group`);
      for (const [id, job] of Object.entries(wf.jobs ?? {})) {
        if (/merge_group/.test(String(job.if ?? "")))
          found.push(`${file}: ${id}`);
        for (const [i, step] of (job.steps ?? []).entries())
          if (/merge_group/.test(String(step.if ?? "")))
            found.push(`${file}: ${id} step ${i}`);
      }
    }
    expect(found).toEqual([]);
  });

  test("the checks the merge queue alone ran now run on pull requests", () => {
    const ci = workflow("ci.yml");
    // Built only in the queue before: the component images, and the server's own checks.
    expect(String(ci.jobs["component-list"]?.if)).toContain(
      "github.event_name != 'pull_request'",
    );
    expect(String(ci.jobs["component-list"]?.if)).toContain(
      "needs.changes.outputs.components == 'true'",
    );
    expect(String(ci.jobs.server?.if)).toContain(
      "github.event_name == 'pull_request'",
    );
    // MDE consumes official releases rather than running upstream's release freeze.
    expect(
      String(
        workflow("release-freeze.yml").jobs[
          Object.keys(workflow("release-freeze.yml").jobs)[0]
        ]?.if,
      ),
    ).toContain("github.repository == 'CopilotKit/OpenBot'");
  });
});

describe("MDE consumes official OpenBot releases, not upstream distribution automation", () => {
  const upstreamOnly = "github.repository == 'CopilotKit/OpenBot'";
  test("all upstream publishing jobs have an explicit upstream repository boundary", () => {
    for (const [id, job] of Object.entries(
      workflow("publish-release.yml").jobs,
    ))
      expect(String(job.if), id).toContain(upstreamOnly);
  });
  test("release, signing, mobile distribution, and automatic revert entry points stay upstream-only", () => {
    const jobs: Record<string, string[]> = {
      "release.yml": ["create"],
      "release-signing.yml": ["ref", "mac", "windows"],
      "desktop-signing.yml": ["sign", "sign-update", "publish"],
      "desktop-macos-signing.yml": ["sign", "publish"],
      "mobile-build.yml": ["build"],
      "mobile-update.yml": ["update"],
      "commit-images.yml": ["images"],
      "downloads-sync.yml": ["sync"],
      "security-floor.yml": ["sign", "publish"],
      "main-red-revert.yml": ["rerun", "revert"],
      "release-freeze.yml": ["freeze"],
    };
    for (const [file, ids] of Object.entries(jobs))
      for (const id of ids)
        expect(String(workflow(file).jobs[id]?.if), `${file}:${id}`).toContain(
          upstreamOnly,
        );
  });
});

test("API release validation retains the upstream commit graph and full release certification", () => {
  const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8");
  const api = ci.slice(ci.indexOf("\n  api:\n"), ci.indexOf("\n  mobile:"));
  expect(api).toContain("fetch-depth: 0");
  expect(api).not.toContain("--depth=1");
  expect(api).toContain(
    "scripts/release-manifest.ts --validate-policy --before-publish",
  );
  const release = readFileSync(
    join(ROOT, ".github/workflows/publish-release.yml"),
    "utf8",
  );
  expect(release).toContain('OPENBOT_REQUIRE_FULL_RELEASE_CI: "true"');
  for (const job of Object.values(workflow("desktop-shell-updates.yml").jobs))
    expect(String(job.if)).toContain(
      "github.repository == 'CopilotKit/OpenBot'",
    );
});
