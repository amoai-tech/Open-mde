# MDE user journey scenarios

These are planned reusable acceptance scenarios, not executed results. Use synthetic data, authorized identities and Stripe TEST. Record exact fixture IDs and actual evidence privately or sanitized.

| Requirement | Scenario | Expected evidence |
| --- | --- | --- |
| REQ-01 | Search Laureles rentals | Canonical inventory results |
| REQ-02 | Compare prices and map | Match stored prices and coordinates |
| REQ-03 | Request viewing | One persisted lead and showing |
| SEC-01 | Second user reads first user's booking | Denied |
| TXN-01 | Retry viewing request | No duplicate records |
| UI-01 | Refresh and restart | Conversation restored |
| EVT-01 | Discover event, checkout, webhook | One paid test order and ticket; retry safe |
| REST-01 | Discover restaurant and request reservation | Grounded details and persisted supported request |
| AUTH-01 | Sign in and admin action | One identity; unauthorized admin denied |
| MEM-01 | Save and correct preference | User-scoped memory, correction respected |
| TRIP-01 | Plan itinerary | Grounded places and honest availability |

Carry applicable IDs into spec, plan, named tests and verification. Test desktop and 390px, errors, empty states and recovery where relevant. Do not invent availability or action success.

## Scenario library: success, failure and recovery

All scenarios below are planned; execute against authorized development fixtures and record actual results in verification.md. Keep this central library until a module genuinely needs a separate scenario document under docs/scenarios/.

| Scenario | Setup and action | Success evidence | Negative / recovery evidence |
| --- | --- | --- | --- |
| AUTH-01 Registration | New customer signs in, repeats login | One canonical identity | No duplicate account; invalid session denied |
| REQ-01 Rental search | Furnished Laureles rentals under COP 3M | Canonical IDs, filters and prices | Semantic failure uses structured fallback; honest empty state |
| REQ-02 Comparison | Compare two returned listings | Stored prices, coordinates and known attributes | Missing balcony data remains unknown |
| REQ-03 Viewing | Signed-in renter requests preferred time for real fixture listing | One lead and showing; request receipt, correct broker routing | Failed write has no false success |
| SEC-01 Isolation | Second customer attempts to read first request | Denied with no leaked data | Retry with valid actor succeeds only for own record |
| TXN-01 Safe retry | Repeat viewing with same idempotency key | Existing receipt; one lead and showing | Concurrent retry or timeout reconciles same result |
| EVT-01 Checkout | Choose published development event and pay in Stripe TEST | Verified paid order | Declined payment produces no paid status or ticket |
| EVT-02 Ticket | Replay verified payment webhook | One valid ticket and QR | Duplicate or invalid webhook creates no extra ticket |
| REST-01 Restaurant | Ask for romantic rooftop and supported reservation | Grounded venue and persisted request when supported | Unknown availability stays unknown |
| TRIP-01 Trips | Plan three days in Medellín | Grounded places and logical itinerary | Missing data labeled; no invented opening times |
| MEM-01 Memory | Save preference, correct it, refresh | Updated user-scoped preference | Other user cannot access it |
| ADM-01 Super Admin | Import, update and restore listing | Persisted record searchable during development | Ordinary customer denied admin action |
| BIZ-01 Business | Partner opens upcoming bookings | Own business records only | Cross-business reads and writes denied |
| UI-01 Restart | Refresh and restart isolated runtime | Conversation and applicable state restored | Temporary DB outage shows safe error, recovery verified |

### Rental viewing journey

```mermaid
flowchart TD
 A[Search rentals] --> B[Cards and map]
 B --> C[Compare and select]
 C --> D[Request viewing]
 D --> E{Authorized actor and consent?}
 E -->|No| F[Sign in or deny]
 E -->|Yes| G[Submit with idempotency key]
 G --> H{Atomic transaction committed?}
 H -->|Yes| I[Return persisted lead and showing receipt]
 H -->|No or unknown| J[Show error or pending status]
 J --> K[Reconcile existing request before safe retry]
 K --> G
 I --> L[Show requested status, not confirmed appointment]
```

### Payment recovery

```mermaid
flowchart TD
 A[Create test checkout] --> B{Verified payment event?}
 B -->|No or declined| C[No paid status or ticket]
 B -->|Yes| D[Verify signature, order, amount and currency]
 D --> E{Valid event and order?}
 E -->|No| F[Reject and audit]
 E -->|Yes| G[Idempotent atomic transition]
 G --> H[One paid order and ticket]
 H -->|Repeated webhook| G
```

For each scenario record requirement ID, named test, fixture, environment, expected result, actual result and sanitized evidence. Use desktop and 390px for affected UI; distinguish successful request persistence from confirmed external availability.
