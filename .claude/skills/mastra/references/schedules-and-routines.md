# Native routines and recurring work

OpenBot owns customer routines and channels. First use its supported native scheduling and per-user preferences; do not install a competing Mastra scheduler for alerts. Mastra schedules/background work are optional implementation primitives if the native owner cannot satisfy a measured requirement and the installed APIs support them.

Example: daily furnished rental alert rechecks current inventory under the authorized user's scope and sends one opted-in notification. Verify timezone, schedule owner, cancellation, missed/duplicate execution, permissions and no notification after opt-out. Never reuse a shared bot's memory or channel as the user boundary.

Official: [schedules](https://mastra.ai/docs/harness/schedules).
