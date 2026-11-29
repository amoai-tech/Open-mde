# Real journey verification

| Journey | Decisive proof |
| --- | --- |
| Login and private workspace | Two authorized QA users log in; each reads its own records; both direct cross-user reads/writes are denied. Refresh and restart preserve correct identity/history. |
| Rentals | Canonical inventory → grounded cards/map → detail → viewing request → exactly one lead/showing → correct broker and renter status; external listing link is not an internal booking. |
| Events | Discovery → event creation/publish → test checkout → verified webhook → ticket/QR/wallet → read-back; duplicate webhook cannot issue duplicate tickets. |
| AI tool | Typed real IDs/result → authorized action → persisted receipt; stop/retry/replay cannot duplicate the action. |
| Deploy | Exact source/image → healthy service → authenticated tenant journey → persisted history across restart → separate-volume restore proof. |

For each assertion record revision, target, fixture type, exact command/URL, observed result and gap. Use read-only evidence or isolated synthetic QA for destructive paths. Public launch certification is separately authorized; development is not blocked by deferred business gates.
