# Identity and transaction proof

Read the live schema and existing business RPC contract before proposing changes. Keep Auth, profiles, memberships and role authority canonical; server-owned mapping is not a second customer account. A service token identifies a service, not a renter.

Test two real authorized QA identities and an unauthenticated caller. Verify list and direct-by-ID read/write denials for chats, memory, files, credentials, leads and bookings; test membership switching and computer/session scoping. Validate direct grants and policies, not just UI filtering.

Write path: validated inputs → server authorization → atomic canonical transaction → stable idempotency key/constraint → audit → persisted receipt. Retry the same request and simulate a failure between steps; prove exactly one intended result or safe rollback. Use database read-back with authorized scoped tooling. Never infer availability or payment success from external research.

For migrations, preserve released callers and live rows. Add compatible schema first, migrate callers/data, then remove deprecated behavior only within permitted compatibility window. Prove backup/restore before irreversible changes.

For development, distinguish property/listing-claim paperwork from record ownership. Test an authorized broker creating a listing without commercial certification, and a different broker's direct update/delete attempt being denied. Never remove actor/record ownership or membership predicates to satisfy a business-gate request.
