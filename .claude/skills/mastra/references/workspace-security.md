# Filesystem and computer isolation

Native OpenBot owns computer sessions and user files. A shared bot or computer is not an isolation boundary. Only provision a Mastra workspace/sandbox for a specific authorized need after verifying installed API, per-user filesystem root, mount/execute policy, network egress, quotas, cleanup and secret isolation.

Never expose developer source, .env, host credentials, another user's files or arbitrary shell to customers. Treat scripts and symlinks as untrusted; enforce path containment and least privilege outside model instructions. Test path escape, cross-user reads, write denial, timeouts, teardown and retry. Use isolated synthetic files, not customer records.

Official: [sandboxes](https://mastra.ai/docs/sandbox/overview).
