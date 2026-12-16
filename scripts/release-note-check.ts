/**
 * The `release note` check of a pull request (ci.yml), part of `verify`.
 *
 * CHANGELOG.md belongs to the release. A pull request carries its note in its description, under
 * `## Changelog` (scripts/release-notes.ts), and preparing a release writes the notes of every pull
 * request it ships into CHANGELOG.md. So this check fails a pull request that:
 *
 * - changes CHANGELOG.md, unless it is one of the release's own pull requests, opened by the release
 *   workflows (the workflow token or the CI App) from one of their branches (releaseSystemPullRequest): who
 *   opened it and from where, never anything a person types;
 * - has no note: nothing under `## Changelog`, or lines that are not under a bold heading. `none`
 *   is a note, for a change nobody running OpenBot would notice;
 * - deprecates part of the API without saying so in its note: each element api/openapi.yaml newly
 *   marks deprecated is named in backticks with its sunset, as CHANGELOG.md's Deprecated list
 *   names it, so the release that ships it announces it (shared/api-deprecations.ts).
 *
 * The description is read when the check runs, not from the event, so re-running it after editing
 * the description reads the new one; .github/workflows/release-note.yml runs it again on every edit.
 *
 * Usage, in Actions: `bun scripts/release-note-check.ts`. Env: GITHUB_EVENT_PATH, GITHUB_REPOSITORY
 * and GH_TOKEN.
 */

import { appendFileSync, readFileSync } from "node:fs";
import {
  type DeprecatedElement,
  type DeprecationTable,
  deprecationsIn,
  missingFromChangelog,
} from "../shared/api-deprecations";
import { GH } from "./gh";
import {
  NOTE_HEADING,
  noteSection,
  parseNote,
  RELEASE_AUTHORS,
} from "./release-notes";

/** The workflow token's account, one of the accounts the release workflows open pull requests as. */
export const RELEASE_AUTHOR = "github-actions[bot]";

/** Every account the release workflows open their pull requests as (scripts/release-notes.ts). */
export { RELEASE_AUTHORS };

/** The branches the release workflows open their pull requests from. */
const RELEASE_BRANCHES = [
  // Create release PR (release.yml).
  /^release\/publish\/v\d+\.\d+\.\d+(-(rc|beta)\.[1-9]\d*)?$/,
  // A final's way back to main, and main's images after a stable release (publish-release.yml).
  /^merge-back\/v\d+\.\d+\.\d+$/,
  /^main-images\/v\d+\.\d+\.\d+$/,
];

export type PullRequestFacts = {
  author: string;
  authorType: string;
  headRef: string;
  headRepository: string;
  repository: string;
  body: string | null;
  files: string[];
};

/** One of the release's own pull requests: opened by its workflows, from one of their branches. */
export function releaseSystemPullRequest(pr: PullRequestFacts): boolean {
  return (
    RELEASE_AUTHORS.includes(pr.author) &&
    pr.authorType === "Bot" &&
    pr.headRepository.toLowerCase() === pr.repository.toLowerCase() &&
    RELEASE_BRANCHES.some((branch) => branch.test(pr.headRef))
  );
}

/** The elements `head` marks deprecated that `base` did not, each with its sunset. */
export function addedDeprecations(
  base: unknown,
  head: unknown,
): DeprecatedElement[] {
  const known = new Set(
    deprecationsIn(base).operations.flatMap((operation) =>
      operation.elements.map((element) => `${element.key} ${element.sunset}`),
    ),
  );
  return deprecationsIn(head).operations.flatMap((operation) =>
    operation.elements.filter(
      (element) => !known.has(`${element.key} ${element.sunset}`),
    ),
  );
}

/**
 * A fork integration may import only the new official published sections.
 * Preserve the local unreleased notes and all earlier MDE release history.
 * The independently required MDE tenant check authenticates the release and pins.
 */
export function exactUpstreamChangelogImport(
  base: string,
  upstream: string,
  head: string,
  baseVersion: string,
  targetVersion: string,
): boolean {
  const version = /^\d+\.\d+\.\d+$/;
  if (!version.test(baseVersion) || !version.test(targetVersion)) return false;
  const before = baseVersion.split(".").map(Number);
  const after = targetVersion.split(".").map(Number);
  const firstDifference = after.findIndex((part, i) => part !== before[i]);
  if (
    firstDifference < 0 ||
    (after[firstDifference] ?? -1) < (before[firstDifference] ?? 0)
  )
    return false;
  const heading = (text: string) => /^## (\d+\.\d+\.\d+)$/m.exec(text);
  const old = heading(base);
  const latest = heading(upstream);
  if (!old || !latest || old[1] !== baseVersion || latest[1] !== targetVersion)
    return false;
  const prior = upstream.indexOf(`\n## ${baseVersion}\n`, latest.index);
  if (prior < 0) return false;
  return (
    head ===
    base.slice(0, old.index) +
      upstream.slice(latest.index, prior + 1) +
      base.slice(old.index)
  );
}

/** Why the pull request fails the check; empty when it passes. */
export function releaseNoteProblems(
  pr: PullRequestFacts,
  deprecated: DeprecatedElement[] = [],
  exactUpstreamImport = false,
): string[] {
  if (releaseSystemPullRequest(pr)) return [];
  const problems: string[] = [];
  if (pr.files.includes("CHANGELOG.md") && !exactUpstreamImport) {
    problems.push(
      `CHANGELOG.md is written by the release, from the notes in pull requests' descriptions. Take CHANGELOG.md out of this pull request and put its lines in the description, under ${NOTE_HEADING}.`,
    );
  }
  const note = parseNote(pr.body);
  if (note.kind === "missing") {
    problems.push(
      `The description has no release note. Under a ${NOTE_HEADING} heading, write what a deployment does differently, grouped under a bold heading such as **API.**, or write none when nobody running OpenBot would notice.`,
    );
  } else if (note.kind === "invalid") {
    problems.push(
      ...note.problems.map((problem) => `The release note: ${problem}`),
    );
  }
  if (deprecated.length > 0) {
    const text = note.kind === "notes" ? (noteSection(pr.body) ?? "") : "";
    const table: DeprecationTable = {
      operations: [
        { method: "", path: "", overlaps: [], elements: deprecated },
      ],
    };
    for (const element of missingFromChangelog(table, text)) {
      problems.push(
        `api/openapi.yaml deprecates ${element.key}. Name it in the release note, in backticks with its sunset, under **Before upgrading.**: - \`${element.key}\`: what to use instead. Sunset ${element.sunset}.`,
      );
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Running it in Actions.

function gh(args: string[]): string {
  const result = Bun.spawnSync([...GH, ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    throw new Error(`gh ${args.join(" ")}: ${result.stderr.toString().trim()}`);
  }
  return result.stdout.toString();
}

function specAt(repository: string, sha: string): unknown {
  const text = gh([
    "api",
    "-H",
    "Accept: application/vnd.github.raw",
    `repos/${repository}/contents/api/openapi.yaml?ref=${sha}`,
  ]);
  return Bun.YAML.parse(text);
}

function fileAt(repository: string, sha: string, path: string): string {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Invalid source commit");
  return gh([
    "api",
    "-H",
    "Accept: application/vnd.github.raw",
    `repos/${repository}/contents/${path}?ref=${sha}`,
  ]);
}

/** Resolve immutable official source and compare exact bytes; a PR label or title is not proof. */
function verifiedMdeChangelogImport(
  pr: PullRequestFacts,
  base: string,
  head: string,
): boolean {
  if (
    pr.repository.toLowerCase() !== "amoai-tech/open-mde" ||
    pr.headRepository.toLowerCase() !== pr.repository.toLowerCase() ||
    !pr.files.includes("CHANGELOG.md") ||
    !pr.files.includes(".openbot-upstream.json")
  )
    return false;
  try {
    const old = JSON.parse(
      fileAt(pr.repository, base, ".openbot-upstream.json"),
    );
    const next = JSON.parse(
      fileAt(pr.repository, head, ".openbot-upstream.json"),
    );
    const baseVersion = JSON.parse(
      fileAt(pr.repository, base, "package.json"),
    ).version;
    const targetVersion = JSON.parse(
      fileAt(pr.repository, head, "package.json"),
    ).version;
    if (
      old.upstreamRepository !== "CopilotKit/OpenBot" ||
      next.upstreamRepository !== old.upstreamRepository ||
      next.previousUpstreamCommit !== old.upstreamCommit ||
      !/^[a-f0-9]{40}$/.test(old.upstreamCommit) ||
      !/^[a-f0-9]{40}$/.test(next.upstreamCommit) ||
      !/^\d+\.\d+\.\d+$/.test(targetVersion)
    )
      return false;
    const official = JSON.parse(
      gh(["api", `repos/CopilotKit/OpenBot/commits/v${targetVersion}`]),
    ).sha;
    if (official !== next.upstreamCommit) return false;
    return exactUpstreamChangelogImport(
      fileAt(pr.repository, base, "CHANGELOG.md"),
      fileAt("CopilotKit/OpenBot", official, "CHANGELOG.md"),
      fileAt(pr.repository, head, "CHANGELOG.md"),
      baseVersion,
      targetVersion,
    );
  } catch {
    // Missing upstream source or malformed pins never exempt a PR.
    return false;
  }
}

if (import.meta.main) {
  const repository = process.env.GITHUB_REPOSITORY ?? "";
  const event = JSON.parse(
    readFileSync(process.env.GITHUB_EVENT_PATH ?? "", "utf8"),
  ) as { pull_request?: { number: number } };
  const number = event.pull_request?.number;
  if (!number) {
    console.log("Not a pull request: nothing to check.");
    process.exit(0);
  }
  // Read now, not from the event, so a re-run after an edit reads the edited description.
  const pull = JSON.parse(
    gh(["api", `repos/${repository}/pulls/${number}`]),
  ) as {
    body: string | null;
    user: { login: string; type: string };
    head: { ref: string; sha: string; repo?: { full_name?: string } | null };
    base: { sha: string };
  };
  const files = gh([
    "api",
    "--paginate",
    `repos/${repository}/pulls/${number}/files?per_page=100`,
    "--jq",
    ".[].filename",
  ])
    .split("\n")
    .filter(Boolean);
  const pr: PullRequestFacts = {
    author: pull.user.login,
    authorType: pull.user.type,
    headRef: pull.head.ref,
    headRepository: pull.head.repo?.full_name ?? "",
    repository,
    body: pull.body,
    files,
  };
  const deprecated =
    files.includes("api/openapi.yaml") && !releaseSystemPullRequest(pr)
      ? addedDeprecations(
          specAt(repository, pull.base.sha),
          specAt(repository, pull.head.sha),
        )
      : [];
  const upstreamImport = verifiedMdeChangelogImport(
    pr,
    pull.base.sha,
    pull.head.sha,
  );
  const problems = releaseNoteProblems(pr, deprecated, upstreamImport);
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (problems.length === 0) {
    const line = releaseSystemPullRequest(pr)
      ? "The release's own pull request: it writes CHANGELOG.md, and carries no note of its own."
      : `The release note under ${NOTE_HEADING} is there, and CHANGELOG.md is left to the release.`;
    console.log(line);
    if (summary) appendFileSync(summary, `### Release note\n\n${line}\n`);
    process.exit(0);
  }
  for (const problem of problems) console.log(`::error::${problem}`);
  if (summary) {
    appendFileSync(
      summary,
      `### Release note\n\n${problems.map((problem) => `- ${problem}`).join("\n")}\n\nEdit the description and this check runs again.\n`,
    );
  }
  process.exit(1);
}
