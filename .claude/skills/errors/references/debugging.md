# Debugging feedback loops

Pick the cheapest signal that uniquely catches the observed failure: existing regression, safe request replay, browser test, fixture, captured trace, differential comparison or bisection. Establish RED before changing code if practical. For nondeterminism, repeat under controlled conditions and compare state, order and timings.

Example: a required `verify` job failed. Read the first failing job; distinguish formatter error from browser timing/settling failures. Preserve coverage and the actual performance requirement. Test the fix in the same pinned environment and inspect its new run.

For a lost viewing or duplicate lead, trace the same authorized actor and request ID through UI, agent, RPC and persisted record. Confirm retry behavior by actual read-back. Never log raw tokens or user payloads.

If a hypothesis is false, revise it; if proof is unavailable, record the exact blocker. No success claim from a plausible explanation.
