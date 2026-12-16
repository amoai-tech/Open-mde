# CI review and PR babysitting

Read [current workflow](../../../../.github/workflows/ci.yml) and [classifier](../../../../scripts/ci-changes.ts) before proposing changes. Check the exact run, first failing job and actual error. An aggregate verify failure is a symptom, not root cause.

- Protect least privilege, pinned actions, trusted inputs, required checks, branch rules and untrusted PR boundaries.
- Validate full ordered path allowlists, relevant native inputs, trigger/reusable input semantics, same-repo cancellation and fork concurrency. Include negative cases for broad globs and exclusions. Check actual job results and skipped checks against changed paths.
- Keep browser coverage while reducing runner contention: split existing suites only with proof no files dropped/duplicated. Timing tests must keep intended threshold.
- For downstream impact, identify a decisive invariant and run a test that would fail if it were false. Follow data contracts and dependent callers beyond grep.
- PR sequence: check conflicts → verify comments against head → batch related valid fixes → test → push → reply/resolve with evidence → inspect latest CI. For unchanged-head transient failures, rerun failed jobs where supported; do not hide persistent failures. Rely on the existing input-aware classifier, cancellation and tested-tree reuse, not blanket skips. Avoid merging main solely to refresh CI when the merge queue can verify the integration; sync actual prerequisites or conflicts.
- Review dismissal is not approval. Never waive a valid objection or required check; document obsolete bot feedback and follow authorized repository policy.
