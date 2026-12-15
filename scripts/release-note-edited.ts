/**
 * Re-run CI's release note check when a pull request's description is edited
 * (.github/workflows/release-note-edited.yml).
 *
 * A pull request's release note is in its description (scripts/release-note-check.ts), and editing a
 * description starts no CI run. Re-run a completed release note and its dependent verify job
 * after an edit, even when the previous description passed. Failed or cancelled runs retain
 * their existing failed-job recovery path.
 *
 * Usage: bun scripts/release-note-edited.ts
 *
 * Env: REPOSITORY, HEAD_SHA, PR_NUMBER and GH_TOKEN (actions: write).
 */

import { GH } from "./gh";

export type Job = {
  name: string;
  conclusion: string | null;
  id?: number;
  status?: string;
};

/** The conclusion of the run's `release note` job, or "" when it has none or did not run. */
export function releaseNote(jobs: Job[]): string {
  return jobs.find((job) => job.name === "release note")?.conclusion ?? "";
}

/**
 * Whether a `release note` check that ended so is re-run when the description is edited. A failing
 * check stops its own run (.github/actions/stop-on-failure), and the stop cancels the check's job
 * too, so a failed check most often reports "cancelled". `gh run rerun --failed` re-runs cancelled
 * jobs as well as failed ones.
 */
export function rerunsOnEdit(conclusion: string): boolean {
  return (
    conclusion === "success" ||
    conclusion === "failure" ||
    conclusion === "cancelled"
  );
}

// ---------------------------------------------------------------------------------------------

function gh(args: string[]): string {
  const result = Bun.spawnSync([...GH, "api", ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0)
    throw new Error(
      `gh api ${args.join(" ")}: ${result.stderr.toString().trim()}`,
    );
  return result.stdout.toString();
}

if (import.meta.main) {
  const repository = process.env.REPOSITORY ?? "";
  const head = process.env.HEAD_SHA ?? "";
  const pr = Number(process.env.PR_NUMBER);
  if (
    !repository ||
    !/^[0-9a-f]{40}$/.test(head) ||
    !Number.isSafeInteger(pr) ||
    pr < 1
  ) {
    console.error("REPOSITORY, HEAD_SHA and PR_NUMBER must be valid.");
    process.exit(2);
  }
  const runs = JSON.parse(
    gh([
      "--paginate",
      "--slurp",
      `repos/${repository}/actions/workflows/ci.yml/runs?head_sha=${head}&event=pull_request&per_page=100`,
    ]),
  ) as {
    workflow_runs: {
      id: number;
      status: string;
      head_sha: string;
      pull_requests?: { number: number }[];
    }[];
  }[];
  // A commit may belong to multiple PRs. Never re-run another PR's note.
  const run = runs
    .flatMap((page) => page.workflow_runs)
    .find(
      (candidate) =>
        candidate.head_sha === head &&
        candidate.pull_requests?.some((pull) => pull.number === pr),
    );
  if (!run) {
    console.log(
      `No CI run matches PR #${pr} at ${head}. Its next release-note check reads the current description.`,
    );
    process.exit(0);
  }
  // An edit during a running release-note job may arrive after its body read.
  // Before that job starts, release-note-check.ts reads the live PR from the API,
  // not the event body. Wait only for a started job; do not repeat all CI.
  let jobs: Job[] = [];
  let completed = run.status === "completed";
  for (let attempt = 0; attempt <= 18; attempt++) {
    jobs = (
      JSON.parse(
        gh([
          "--paginate",
          "--slurp",
          `repos/${repository}/actions/runs/${run.id}/jobs?filter=latest&per_page=100`,
        ]),
      ) as { jobs: Job[] }[]
    ).flatMap((page) => page.jobs);
    if (completed) break;
    const noteJob = jobs.find((job) => job.name === "release note");
    if (
      !noteJob ||
      ["queued", "waiting", "pending", "requested"].includes(
        noteJob.status ?? "",
      )
    ) {
      console.log(
        "The release note has not started; it will read the current description.",
      );
      process.exit(0);
    }
    if (attempt === 3)
      throw new Error(
        "CI did not finish in time to revalidate the edited release note",
      );
    await Bun.sleep(60_000);
    completed =
      (
        JSON.parse(gh([`repos/${repository}/actions/runs/${run.id}`])) as {
          status: string;
        }
      ).status === "completed";
  }
  const note = releaseNote(jobs);
  if (!rerunsOnEdit(note)) {
    console.log(
      `CI's run ${run.id} has its release note check at '${note || "not run"}'. Nothing to re-run.`,
    );
    process.exit(0);
  }
  if (note === "success") {
    const id = jobs.find((job) => job.name === "release note")?.id;
    if (!Number.isSafeInteger(id) || !id || id < 1)
      throw new Error("Missing release-note job ID");
    // GitHub's job rerun endpoint re-runs the job and its dependents, including verify.
    gh(["--method", "POST", `repos/${repository}/actions/jobs/${id}/rerun`]);
    console.log(
      `Re-ran the release note and dependent checks for CI run ${run.id}.`,
    );
  } else {
    const rerun = Bun.spawnSync(
      [...GH, "run", "rerun", String(run.id), "--failed", "--repo", repository],
      { stdout: "inherit", stderr: "inherit" },
    );
    if (rerun.exitCode !== 0) process.exit(rerun.exitCode ?? 1);
    console.log(
      `Re-ran the failed jobs of CI's run ${run.id}, so the release note check reads the edited description.`,
    );
  }
}
