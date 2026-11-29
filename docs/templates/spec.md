# Specification — [feature]

Linear task: [link]
Intent: [link if applicable]

## Scope and existing behavior
[Current implementation, reuse opportunities, in/out of scope.]

## Requirements and acceptance
| Requirement | Expected behavior | Acceptance test |
| --- | --- | --- |
| REQ-01 | [Observable behavior] | [Given/when/then and expected result] |

## User journey and contracts
[Actors, inputs, outputs, data ownership, API/tool/UI contracts.]

## Failure and security
[Invalid inputs, authorization, cross-user denial, retries, empty states, rollback, accessibility as applicable.]

## Dependencies and open decisions
[Links, constraints and unresolved questions.]

## Traceability and priorities
Assign stable requirement IDs and Must/Should/Could priority. Map each Must to a plan step, named test and verification row. Record canonical data owner, typed tool inputs/outputs, actor scope, empty/error cases and retry behavior. Mark deferred requirements explicitly.

## Scenario example (illustrative only)

### REQ-03 — Request a viewing

Given a signed-in renter and a real fixture listing, when the renter submits a preferred viewing time, then exactly one lead and showing are persisted and the request receipt is returned. Do not claim the broker has confirmed an appointment.

- Positive: authorized request returns its persisted receipt.
- Negative (SEC-01): another user cannot read or change it.
- Recovery (TXN-01): replay the same idempotency key after timeout; reconcile and return the existing receipt without duplicates.
- Evidence: named browser/API tests and database assertions.

Replace this example with feature-specific requirements. Add a Mermaid flowchart or sequence diagram for complex journeys, state transitions or cross-system contracts. Reuse the [journey library](../testing/mde-user-journeys.md).
