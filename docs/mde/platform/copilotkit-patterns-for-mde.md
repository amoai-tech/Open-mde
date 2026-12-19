# CopilotKit, OpenFuse, OpenDots and OpenDuet — what MDE can use

[Back to platform hub](README.md) · [MDE index](../README.md) · Researched 18 December 2026 · Companion to the [delivery plan review](delivery-plan-review.md) and the [verified audit](data-and-agent-audit.md)

This page answers one question: **which CopilotKit features and which ideas from OpenFuse, OpenDots and OpenDuet should MDE use, and in what order?** It proposes. It changes no code, Linear task or process. Items need the project owner's direction before they become tasks (`AGENTS.md`).

## 1. Short answer

1. **Do not install OpenFuse, OpenDots or OpenDuet.** Each README says the project is no longer maintained and was merged into OpenBot as a skin (OpenDuet "always ran on OpenBot"). MDE already runs on OpenBot, so these are **idea libraries**, not dependencies.
2. **Most of what they show is already native OpenBot**: approval cards, Routines, Proactivity with a morning brief, Memory, Skills, Activity and audit. MDE should configure those first (`AGENTS.md`: native OpenBot, then CopilotKit/AG-UI, Mastra, Supabase).
3. **The best fits for MDE** are small and sit on the first journey (find a home, ask for a viewing, a broker sees it):
   - a **review card** before a viewing request goes out, backed by server-side consent checks;
   - **saved-search alerts** as a routine;
   - a **broker morning brief**;
   - a **source line** on each listing answer, using components MDE already has.
4. **Defer or refuse**: WebMCP, third-party MCP Apps, per-specialist "Dots", the agent computer, and early-access learning. Section 6 says why.

## 2. What the three projects are

| Project | What it was | Status (README, 18 Dec 2026) | Take from it |
| --- | --- | --- | --- |
| **OpenFuse** | A personal agent with its own browser, terminal and files. Durable task plans with approvals and receipts, recurring page checks with deduplicated alerts, Gmail and Calendar with reviewed writes. Built on CopilotKit React Native. Alpha. | No longer maintained; merged into OpenBot as a skin. | Goals and tracking (alerts without repeats), receipts after approved actions, recovery of interrupted work. |
| **OpenDots** | "Always-on coworkers" that move between text, calls and Slack. Searchable Spaces, specialist Dots with per-tool permissions, an approval card, MCP tools where read-only ones run on their own. | No longer maintained; merged into OpenBot as a skin. | The approval card (**Approve & save / Decline**, where a retry with the same draft recovers the saved page) and per-tool permissions. |
| **OpenDuet** | A proactive agent that asks before it sends, pays, signs or deletes. Action reviewer (Refuse / Allow once / Always allow), masked secret box, morning brief, Tasks tab, Setup checklist, Routines. | No longer maintained; ran on OpenBot. | Morning brief, a Tasks view with four states, a Setup checklist, first-day "Sounds right / Something's off". |

The skins are picked under OpenBot **Settings → Skin**. MDE's `examples/mde/brand.yaml` sets only the tenant id and product name, so no skin is chosen. `docs/mde/platform/openbot-upgrade-plan.md` already notes that v1.2.24 applies `skin.stylesheet`. Whether the pinned v1.2.22 ships each skin was **not verified**.

## 3. CopilotKit features against what MDE does today

| CopilotKit feature | What it is | MDE today (read in code) | Use for MDE |
| --- | --- | --- | --- |
| Chat UI, headless UI, slots | Ready chat parts or your own | OpenBot app chat | Keep native. |
| Generative UI: **controlled, declarative (A2UI), open-ended (MCP Apps)** | The agent shows real components, not only text | `app/src/lib/copilot/a2ui.ts` builds the A2UI catalogue; custom BI, Breakdown, Chart and Table are added; Map, Favicon, LinkCard and Citation are left out | Keep the omissions. Show the source with existing components (item 6). Skip open-ended. |
| Shared state (`useAgent`) | UI and agent read and write the same state | Only mentioned in the [UI/UX plan](../plan/uiux/08-uiux-plan.md) | A shortlist and compare view the person and the agent both edit (item 7). |
| Human-in-the-loop | The agent pauses for a person | Native OpenBot approval cards for tools OpenBot gives a Bot. A remote Bot's own tools are not covered (`shared/bot-prompt/asking.ts`). | Viewing request (item 1), with an explicit flow. |
| Frontend tools | The agent calls tools that run in the browser | None | Not needed yet. |
| Threads and streams | Conversations survive reload and device | Native OpenBot | Keep native. |
| **WebMCP** | Exposes frontend tools to any browser agent (experimental, Chrome 149+ with a flag) | Not used | **Do not enable** (section 6). |
| **MCP Apps** | MCP servers return UI shown in sandboxed iframes | Not used | Only first-party and pinned (section 6). |
| Channels SDK | One JSX source renders for Slack, Teams, Discord, WhatsApp | `examples/mde/channels.yaml` is empty | Slack for brokers first; WhatsApp later (item 8). |
| Inspector | Developer overlay | Not used | Useful in local development only. |
| **Intelligence**: threads, memory, Continual Learning | Stored threads, memory, skills learned from conversations | Not configured in the MDE tenant files; whether the target environment has it is **not verified** | Memory first; learning later (item 9). |

## 4. Features MDE can build from them

Priority: **P1** is configuration or a small slice on the first journey. **P2** follows the identity proof (SAN-1780). **P3** waits for the first journey to run for real people.

| # | Feature | Pattern borrowed | Native OpenBot piece | Priority | Owning task | Main risk |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Viewing request review card | OpenDots Approve & save; OpenDuet action reviewer | OpenBot's approval card covers tools OpenBot gives a Bot, **not** the tools of the remote Mastra Bot itself, so this needs its own flow (item 1) | P1 | SAN-1782 | The card is not the security boundary; the server must verify consent |
| 2 | Saved-search alerts | OpenFuse Goals & tracking | Routines and Proactivity | P2 | New (after SAN-1780) | Alert spam; stale data |
| 3 | Broker morning brief | OpenDuet morning brief; OpenBot Chief of Staff | Proactivity; brief at 8:00 on weekdays | P2 | After SAN-1728 | Brief must not leak another broker's leads |
| 4 | Broker Tasks view | OpenDuet Tasks tab | None; read from MDE data | P2 | SAN-1728 | Second source of truth |
| 5 | Setup checklist and first-day preferences | OpenDuet Setup checklist; "Sounds right" | Onboarding preferences | P1 operator, P2 renter | New | Saving unconfirmed facts |
| 6 | Source line on listing answers (not the Citation or Map components) | CopilotKit generative UI | A2UI Table with a Source column. Leave missing URLs blank. | P1 | New (UI) | Reintroducing the Google favicon call or a fake map |
| 7 | Shortlist and compare shared state | CopilotKit `useAgent` | None | P3 | [UI/UX plan](../plan/uiux/08-uiux-plan.md) | State leaking between people |
| 8 | Slack for the broker team, WhatsApp for renters | Channels SDK | Not native for WhatsApp | P3 | SAN-1733 | Phone number not tied to an identity |
| 9 | Memory of renter preferences; learned skills | Intelligence | Memory; Automatic learning | P3 | New | Privacy and consent |
| 10 | Market report for owners and brokers | OpenDuet Make | Artifacts | P3 | New | Invented numbers |

Each item in detail, with a real example.

### 1. Viewing request review card (P1)

**What.** When the agent is ready to call the viewing tool, the person sees one card: apartment, date and time, their notes, and a clear yes or no.

**Who shows the card.** OpenBot's approval gate covers the apps and tools OpenBot gives a Bot. It does **not** cover a tool the Bot owns (`shared/bot-prompt/asking.ts` says so, and tells such a Bot to ask before anything it cannot undo). When configured with `MDE_ASK_MDE_AGENT_TYPE=remote-mastra`, Ask MDE is a remote Mastra Bot (the [tenant config](../../../examples/mde/agents.yaml) defaults to built-in; hosted type unverified), so a Mastra `request_viewing` tool does not get the native card by itself. SAN-1782 must choose and prove one explicit flow before the tool is registered: either an AG-UI approval step in the Mastra tool that binds the decision to this exact request, or exposing the action as an OpenBot-owned tool so the native gate applies. Which of the two works with the pinned `@ag-ui/mastra` is **not yet verified**.

**What the native card offers.** By default OpenBot shows Allow once, Allow for this conversation, Always allow for this Bot and Deny. It shows only Allow once and Deny when an administrator sets that kind of action to *Ask every time* (Admin → Approvals; see `docs/approvals.md`). For viewing requests MDE should set that, so a standing "always allow" cannot skip the card.

**The card is where the person says yes. It is not the security boundary.** Before `request_viewing` runs, the trusted server must verify consent bound to the verified actor, the operation, all write inputs and the idempotency key, as the [structure plan, section 4.2](openbot-structure-plan.md#42-agents-and-workflows) requires. A tool registered with only a card and a description does not meet that rule.

**Why it fits.** `mde_private.request_viewing` exists in SQL and takes an idempotency key. The OpenDots card has the same shape: a retry with the same draft recovers the saved result instead of creating a second one. A retry of the viewing tool with the same key replays the stored receipt.

**Example.** A renter says: "Book the two-bedroom in Laureles for Saturday at 4." The card shows the address, "Saturday 16:00" and the note "Pet friendly?". The renter taps Allow once. The network drops. The app retries. Still one viewing, because the key and payload match.

**Rules kept.** Server-side consent verification (above). The tool must act as the signed-in person. It must not run inside a routine. Prove it with a stock AG-UI agent that knows nothing about OpenBot (`AGENTS.md`, every Bot gets what a built-in Bot gets).

### 2. Saved-search alerts (P2)

**What.** "Tell me when a furnished one-bedroom under $900 appears in Poblado." This becomes a routine or a proactive focus that runs the existing read-only search and tells the person only about listings it has not mentioned before.

**Native limits to design around** (OpenBot Routines and Proactivity docs):
- A routine fires at most every 15 minutes, and a person may have at most 20 switched on.
- A routine runs **as the person who made it**, with their own access, not as an administrator.
- A routine that fails posts one message. After ten failures in a row it switches itself off.
- Proactivity only reads. A task it starts asks before every change.

**Example.** On Monday a new furnished one-bedroom is listed in Poblado at $850. The alert arrives once. On Tuesday its price changes. Alert logic should say "price dropped", not repeat the listing.

**Open design question.** The search function has no "changed since" filter, so deduplication needs a small table or the routine's own memory. That is a database change, and it needs a reviewed migration PR.

### 3. Broker morning brief (P2)

**What.** OpenBot's Chief of Staff posts a brief at 8:00 on weekdays. For a broker: "Two new viewing requests, one unanswered for two days."

**Gate.** It needs SAN-1728 first, so a broker can see leads at all. Each broker's brief reads only that broker's leads, so it needs the same row-level security and two-user test as the page.

### 4. Broker Tasks view (P2)

OpenDuet groups work as Working, Ready for review, Needs input and Resolved. A viewing request already has a status in MDE data. Map the same four words onto it and read from MDE Supabase. **Do not copy viewings into OpenBot's task store**: that would give two places that disagree.

### 5. Setup checklist and first-day preferences (P1 operator, P2 renter)

**Operator.** OpenDuet's checklist shows Ready, Not checked, Needs setup. MDE has real checks to show: the pinned version matches the manifest, the business login uses the project's direct host or the session pooler on port 5432 and never 6543 (`examples/mde/rentals/db.ts` accepts only those two hosts and refuses 6543), the reader role exists, and the agent type is the managed one. This is one health page, and it removes guessing at deploy time.

**Renter.** OpenDuet asks "Sounds right / Something's off" about what it learned. Use this before saving a preference such as budget, neighbourhood or pets. Save nothing the person did not confirm.

### 6. Source line on listing answers, without Citation or Map (P1)

The [checked-in catalog](../../../app/src/lib/copilot/a2ui.ts) leaves out the standard Map, Favicon, LinkCard and Citation components **on purpose** (`OMITTED_STANDARD_COMPONENTS`):

- **Citation, LinkCard and Favicon** load site icons from Google's favicon service. That would send every linked domain to Google, which breaks the privacy rule for MDE.
- **Map** needs `maplibre-gl`, which OpenBot does not ship. Without it the SDK draws a list, and the model would then promise a map.

So do not bring them back. The [structure plan, section 4.1](openbot-structure-plan.md#41-pages-discovery-and-dashboards) also says to keep the Google Maps renderer for locations.

What to do instead, with components MDE already has: show each listing's `sourceUrl` (the tool result's field, mapped from the database's nullable `source_url`) as a plain "Source" column in the existing Table. When it is null, show nothing, not a guessed link. This keeps **truthful provenance** and invents nothing. Revisit Citation or Map only if OpenBot ships a version that makes no third-party icon call and bundles its map library, and then ask the project owner first.

### 7. Shortlist and compare as shared state (P3)

Shared state lets the person drag a listing into a shortlist while the agent reads the same list and says "the Laureles one is $120 cheaper". State must be per person. Two-user isolation applies.

### 8. Channels: Slack, then WhatsApp (P3)

The Channels SDK has direct adapters for Slack, Teams, Discord and WhatsApp. WhatsApp and Discord exist **only** as direct adapters, and your own process owns the webhook and credentials (`accessToken`, `phoneNumberId`, `appSecret`, `verifyToken`).

- The structure plan already puts WhatsApp under SAN-1733, after Stripe (SAN-1731). This page does not change that order.
- **Hard rule.** A phone number is not an identity. Link it to a signed-in person through a one-time code before the agent shows any private data. Verify the webhook signature with `appSecret`.
- Slack for the broker team is safer to start: workspace and user allowlists, and brokers are known people.

### 9. Memory and learning (P3)

- **Memory** of preferences is useful ("always wants a balcony"). Keep it to the person's own preferences. **Facts about listings come from the database, never from memory.**
- **Learning** turns finished conversations into proposed skills that a person or an admin reviews before any Bot uses them. Skill creation and Intelligence self-hosting are available today; product trajectories are **early access**. Use it for how brokers word replies, not for prices or availability.

### 10. Market report (P3)

OpenDuet's Make builds dashboards, slides and documents. MDE could ask for "neighbourhood price report for Laureles" with every number computed in SQL and only the wording from the model. The numbers must come from `mde_private` functions, not from the model.

## 5. How the pieces fit

```mermaid
flowchart LR
  R["Renter<br/>signed in"] --> A["Ask MDE<br/>one agent, ten skills"]
  A -->|"read-only"| S["searchRentals<br/>getRentalDetails"]
  S --> DB[("MDE Supabase<br/>RLS, scoped RPCs")]
  A -->|"asks first"| V["request_viewing<br/>idempotency key"]
  V --> C["Review card<br/>Yes or no, bound to this request"]
  C --> DB
  DB --> B["Broker page<br/>SAN-1728"]
  B --> M["Morning brief<br/>Proactivity"]
  RT["Saved-search routine<br/>runs as the person"] --> S
  RT -.->|"one message, deduplicated"| R
  CH["Slack, later WhatsApp<br/>Channels SDK"] -.-> A
```

Solid arrows are the first journey plus its card. Dotted arrows are later. Everything private passes through the database and its row-level security, not through the chat surface.

## 6. Risks and guardrails

| Risk | What the docs say | Rule for MDE |
| --- | --- | --- |
| **WebMCP** | Experimental. A browser agent can call an exposed tool directly and **skip chat confirmation**. Human-in-the-loop tools are never exposed. | Do not enable it. If it is ever turned on, the handler must re-check sign-in, authorization and input, and ask before it changes or deletes data. |
| **MCP Apps `modelContext`** | A widget can write into the model's prompt. Off by default. Sandboxed iframes with an opaque origin. | Never turn on `allowSameOriginFallback` for third-party servers. Allow `modelContext` only for a first-party server. Pin a stable `serverId`. |
| **Third-party connectors** (Composio, MCP by URL) | OpenBot treats an unknown or custom server's tools as writes. | Add none to the first release. Review each one for what private data it could receive. |
| **Public research** | OpenFuse and OpenDuet browse the web. | MDE rule: never expose private data to public research. Keep web tools off the renter and broker agents. |
| **More agents** | OpenDots uses many specialist Dots. | MDE rule: **one identity, one Ask MDE with ten skills, one CopilotKit runtime**. Borrow per-tool permissions, not extra agents. |
| **Private channels for the built-in agent** | — | A stock AG-UI agent must get the same tools and approvals (`AGENTS.md`). Test with one. |
| **Automatic changes** | OpenBot asks every time for admin, access-widening and delete changes, and never runs them from a routine. | Keep it that way. A routine must not request viewings. |

## 7. What to do first, and what to leave

1. **First** (small slices, no new services): items 1, 5 (operator) and 6. They sit on the first journey. Item 1 also needs the server-side consent check.
2. **After the identity proof**: items 2, 3 and 4. They need a signed-in person and a broker page.
3. **Later**: items 7 to 10, WhatsApp last.
4. **Leave out**: installing the three projects, WebMCP, the agent computer and browser, Gmail, Calendar and Finance adapters, voice calls, third-party widgets.

New screens or flows from these items also need a passage in `docs/` and an entry in the screen guide, in the same PR (`AGENTS.md`, a feature isn't done until a Bot can explain it).

## 8. Limits of this page

- **Nothing was run.** Features come from READMEs and vendor docs read on 18 December 2026, plus the MDE code and files named above.
- **One vendor family.** The sources are CopilotKit's and OpenBot's own. The comparison with other assistants is limited to what the OpenBot docs say. `AGENTS.md` asks for broader comparative research before a new design is built, so run that when an item becomes a task.
- **Pinned version not checked.** Whether v1.2.22 has each skin, auto-approval and Learning is unverified. SAN-1825 (the upgrade evaluation) is the place to check.
- **Early access and experimental:** Continual Learning product trajectories and WebMCP.
- **OpenBot docs not read in full.** I read the headings and the parts quoted above of `proactivity.md`, `routines.md`, `approvals.md` and `automatic-learning.md`.
- **Not decided:** every priority and owning task above is a proposal. Linear and the project owner decide.

## 9. Sources

- [CopilotKit/openfuse](https://github.com/CopilotKit/openfuse), [CopilotKit/OpenDots](https://github.com/CopilotKit/OpenDots), [CopilotKit/OpenDuet](https://github.com/CopilotKit/OpenDuet): READMEs.
- [CopilotKit/CopilotKit](https://github.com/CopilotKit/CopilotKit): README, and the docs pages on generative UI, MCP Apps, WebMCP, Continual Learning and the Channels SDK direct adapters.
- [CopilotKit/OpenBot](https://github.com/CopilotKit/OpenBot): README and `docs/` pages for [proactivity](https://github.com/CopilotKit/OpenBot/blob/main/docs/proactivity.md), [routines](https://github.com/CopilotKit/OpenBot/blob/main/docs/routines.md), [approvals](https://github.com/CopilotKit/OpenBot/blob/main/docs/approvals.md), [automatic learning](https://github.com/CopilotKit/OpenBot/blob/main/docs/automatic-learning.md) and [Bots](https://github.com/CopilotKit/OpenBot/blob/main/docs/coworkers.md).
- MDE files: [`brand.yaml`](../../../examples/mde/brand.yaml), [`channels.yaml`](../../../examples/mde/channels.yaml), [`agents.yaml`](../../../examples/mde/agents.yaml), [`a2ui.ts`](../../../app/src/lib/copilot/a2ui.ts).
