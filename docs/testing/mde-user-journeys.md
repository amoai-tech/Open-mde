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
