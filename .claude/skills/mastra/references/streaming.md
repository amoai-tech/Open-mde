# Event order and Stop

The managed harness uses native Mastra HTTP and OpenBot's bridge. The standalone example manually encodes AG-UI events; do not paste its stream conversion into managed code. Inspect pinned receiver/SDK events and verify role/tool guidance, matching call/result IDs, arguments, terminal status and no empty assistant bubble. Preserve tool results across continuations.

Test long-running tool, provider error, Stop before/after commit, reconnect/refresh and two users. A stream finishing is not a successful business transaction; a disconnect cannot undo a committed action. Verify [resolved and installed versions](versions-and-migrations.md) and the actual OpenBot bridge before promising resumable streams, including after an upgrade.

Official: [resumable streams](https://mastra.ai/docs/agents/resumable-streams).
