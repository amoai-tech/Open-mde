# Exactly one logical business effect

Every consequential action needs one canonical operation identity scoped to actor and action, validated payload fingerprint and a durable receipt. The data owner enforces uniqueness and atomic writes. Same-key retry with same payload returns original committed result; conflicting payload rejects. Never implement check-then-insert or claim success from an accepted model tool call.

Test failure before commit, timeout after commit, simultaneous identical requests, different payload and wrong actor. For tickets, replay identical webhook and distinct event types for the same payment, verify one order/ticket set and inventory effect in test mode. Mastra orchestrates; canonical Stripe/DB transaction owner commits. Read [Supabase](../../supabase/SKILL.md).
