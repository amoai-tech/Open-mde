# Optional confirmation and continuation

Use installed suspend/resume APIs only when a real interaction or interruption requires them. Preserve run ID and authorized actor; validate resumed data and current permission, not just a button click. Reuse native OpenBot confirmation UI where supported. Do not create an admin/landlord approval prerequisite for ordinary development searches, publishing or bookings.

Prove suspend -> refresh/restart -> resume same run, reject wrong actor and duplicate/stale resume, and read back one persisted outcome. If authorization expired, refuse safely; never start a new booking merely because a suspended run cannot be located.

Official: [suspend and resume](https://mastra.ai/docs/workflows/suspend-and-resume), [human in the loop](https://mastra.ai/docs/agents/human-in-the-loop).
