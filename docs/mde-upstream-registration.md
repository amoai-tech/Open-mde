# MDE upstream workflow registration

MDE intentionally changes `.github/workflows/upstream-upgrade.yml` to register an inherited workflow that was present on main but absent from the Actions registry (HTTP 404). The path-filtered push runs only a static, permissionless job; integration and publication still require manual dispatch on main.

After merging the registration change:

1. Verify `gh workflow view upstream-upgrade.yml --repo amoai-tech/Open-mde` succeeds and the push run shows registration succeeded, integration and publication skipped.
2. Once registration is proven, consider restoring the exact upstream workflow in a separately reviewed PR; verify it stays dispatchable. Until then, expect possible merge conflicts in the trigger, concurrency and job guards. Resolve deliberately using [the upstream integration guide](upstream-upgrades.md); never bypass the integrator's conflict or regression checks.
3. Do not dispatch a duplicate upgrade while an integration PR is already open.
4. After the first recorded integration is merged, confirm `.openbot-upstream.json` on main identifies the accepted upstream commit, then remove the bootstrap override with `gh variable delete OPENBOT_UPSTREAM_COMMIT --repo amoai-tech/Open-mde`. The native workflow otherwise prefers that variable over the recorded baseline. Do not delete it before the record exists on main.

No registration run merges a PR, publishes a release, or deploys a runtime.
