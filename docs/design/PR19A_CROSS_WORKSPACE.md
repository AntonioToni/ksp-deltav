# PR 19A · Connect the Mission Control workspaces

**For 19B, use local entry points, one shared review and one independent plan per Timeline mission.** Keep the v1 limit of eight plans per campaign. Include capture, explicit replacement, removal and safe return to the planner. Keep event creation out of 19B.

The main trade-off is discoverability. A player in Mission opens **Maneuvers** before seeing **Add to Timeline**. In exchange, the system selector, Plans, map, totals and full itinerary keep their space. The compromise matters most for someone who wants to file a route without reading the breakdown. Test that task with players before adding another shortcut.

Antonio approved studying this hybrid. **The remaining decision is whether to authorize 19B on these boundaries.** No production behavior changes in this draft. [Roadmap](../V2_ROADMAP.md#phase-7--campaigns-and-timeline) · Refs [#91](https://github.com/AntonioToni/ksp-deltav/issues/91) and [#112](https://github.com/AntonioToni/ksp-deltav/issues/112).

## Review the refined hybrid

[Desktop review](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/review-1440.png?raw=true) · [Phone review](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/review-390.png?raw=true) · [Launch instructions and probes](pr19a-prototype/hybrid/README.md) · [Capacity evidence](pr19a-prototype/capacity/README.md) · [Original A/B gallery](#compare-at-full-size)

| Entry | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Mission | [before](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/mission-1440-before.png?raw=true) → [after](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/mission-1440-after.png?raw=true) | [before](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/mission-390-before.png?raw=true) → [after](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/mission-390-after.png?raw=true) |
| Network & Deployment | [before](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/network-1440-before.png?raw=true) → [after](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/network-1440-after.png?raw=true) | [before](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/network-390-before.png?raw=true) → [after](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/network-390-after.png?raw=true) |
| Signals | [before](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/signals-1440-before.png?raw=true) → [after](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/signals-1440-after.png?raw=true) | [before](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/signals-390-before.png?raw=true) → [after](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/signals-390-after.png?raw=true) |
| Timeline | [before](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/timeline-1440-before.png?raw=true) → [after](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/timeline-1440-after.png?raw=true) | [before](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/timeline-390-before.png?raw=true) → [after](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/timeline-390-after.png?raw=true) |

The pairs use the same Red Horizon fixtures and production components on both sides. “Before” suppresses the study insertions. The independent clean build supplied the [production controls](#compare-at-full-size), including these additional phone views of [Network](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/network-deployment390.png?raw=true) and [Signals](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/signals390.png?raw=true). Production opens its own default planners. A separate shell comparison avoids attributing the fixture differences to layout changes.

**Copy and recovery on phone** · [Empty](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/empty-390.png?raw=true) · [Attached](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/attached-390.png?raw=true) · [Replace](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/replace-390.png?raw=true) · [Backup and remove](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/remove-390.png?raw=true) · [Count full](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/full-390.png?raw=true) · [Byte limit](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/tight-390.png?raw=true) · [Stale](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/mission-removed-390.png?raw=true) · [Quota](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/quota-390.png?raw=true) · [Long names at 320 px](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/long-320.png?raw=true)

**Future reviews on phone** · [Mun changes](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/changes-390.png?raw=true) · [Three releases](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/release-390.png?raw=true) · [Direct path](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/inspection-390.png?raw=true) · [Ordered relays](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/relay-390.png?raw=true) · [Same release](https://github.com/AntonioToni/ksp-deltav/blob/a8a94267a0a7181910b558cb0756f7c840deaf4f/docs/assets/pr19a/hybrid/return-390.png?raw=true)

### Four-minute walkthrough

Run from the root with the locked dependencies on Node 24. Keep the same tab throughout. A reload starts over.

```sh
node docs/design/pr19a-prototype/hybrid/build.mjs --serve
```

1. **First minute · copy only.** Open [Mission](http://127.0.0.1:4320/), expand **Maneuvers** and choose **Add to Timeline**. Select **Red Horizon › Duna expedition**, leaving **Mission route** alone and the checklist off. Choose **Add plan**, then **Stay here**. Open Timeline and choose **Attached plans** by Upcoming events.
2. **Second minute · ownership.** Choose **Replace plan**, change **Plan source** to Duna survey, select Signals and cancel. The route and antenna check remain. Open **Remove plan**, download a backup if desired and confirm removal in this disposable career. Choose **Add plan** with Mission route and the ten unscheduled maneuvers checked. This last action begins the 19C example.
3. **Third minute · revise and schedule.** Edit the first Mun visit, mark it completed and apply the note. Review route changes and explicitly keep all three uncertain or off-route events. Choose **Done**. In Network & Deployment find **Deployment**, copy to the same receiver, review the whole-plan replacement, then **View in Timeline**. Review releases separately. Toggle the manual anchor off and on, review the preparation overlap and add three releases.
4. **Fourth minute · inspect.** Choose **Done**, open Signals and find **Setup**. Copy to the same receiver, explicitly replacing the deployment copy. **View in Timeline**, choose **Done**, select Release 1 and **Inspect Signals**. Switch Path to System and return. The event, window and scroll position stay put. These deliberate replacements exercise one owner. To keep all settings together, opt into all three sections in a single review.

### Where the action fits

[Builder](pr19a-prototype/hybrid/build.mjs) renders [ApplicationShell](../../src/App.tsx) with its actual navigation, system, Plans, About, GitHub, overflow, preview badge when requested, typography, breakpoints and compact controls. It substitutes a synthetic planning store for PlanningLifecycle and an in-memory campaign for the library. Real external navigation and library operations are unavailable. The harness injects the controls in memory. It adds no global action, persistent rail, route or map handler.

| Host and insertion | Visibility from rest and cost | Measured space before → after, desktop / phone |
| --- | --- | --- |
| Mission · [Mission](../../src/workspaces/Mission.tsx) results header beside Close | One disclosure on both sizes. Disabled for incomplete input. The first attempt beside Sources wrapped and took 36 / 48 px. The existing header slot avoids that cost. | First itinerary section to scroll bottom 627 → 627 / 254 → 254 px. Open map 1066 × 711 / 390 × 351 unchanged. Rest 1440 × 711 / 390 × 457 unchanged. |
| Network · [NetworkDeploymentCard](../../src/components/NetworkDeploymentCard.tsx) alongside Deployment | Visible on desktop. One Deployment tab on phone. Copies configuration without suggesting a release date. | Overview to scroll bottom 490 → 479 / 627 → 604 px. Diagrams remain 408 × 246 / 344 × 226. Details scroll. |
| Signals · [InterplanetaryPlanner](../../src/components/InterplanetaryPlanner.tsx) beside Basic and Advanced, wrapping on narrow panels | Visible on desktop. One Setup tab on phone. Pause and resolve pending edits first. | Transmitter to scroll bottom 727 → 689 / 543 → 543 px. Map 737 × 414 / 368 × 354 and graph 713 × 222 / 344 × 180 unchanged. |
| Timeline · [Workspace](../../src/timeline/Workspace.tsx) Upcoming events bar, [Agenda](../../src/timeline/Agenda.tsx) heading, event details and [Manage](../../src/timeline/Controls.tsx) | **Attached plans** directly from the resting view. The heading gives up a repeated date, with the manual reference still visible. Management dismisses before the review opens. A mission needs no event. | First row to scroll bottom 204 → 204 / 513 → 512 px. Six complete rows on phone. Desktop plot 1152 × 402 unchanged. Laptop 1024 × 270 unchanged. |

[Paired measurements](pr19a-prototype/hybrid/placement.mjs) check header, nav links and utility button rectangles, open actions, nine hit points, clipping, horizontal overflow, focus return and rounded content areas. 36/36 pairs matched the shell. All 24 ordinary cases matched the independent production chrome too. Sizes include 1280 × 720, 1920 × 1080, 320 × 568 and 667 × 375. At 320 px wrapping the Signals action costs 50 px of setup height (269 → 219). Long names, local preview branding, round trip and 125% root text stress the layout. With that text size the phone has three complete Agenda rows both ways. At 390 × 520 with long names it has one both ways. Inputs, results, maps and dates remain reachable by scrolling or their existing tabs. The review temporarily covers underlying content.

The Impeccable critique guidance favored text next to the result and one decision per sheet. Independent render review led to the header move, a wrapping echo of long native selections and a visible replacement warning beside the receiver. Primary touch paths measure at least 44 px. Fine-pointer entries can use 32 px. Calculated foreground/background contrast is 9.37:1 for the local action, 9.42:1 for confirmation, 9.58:1 for secondary text and 9.98:1 for errors. These token checks exclude disabled states. Reduced motion, keyboard focus, Escape and a simulated 380 px visual height were exercised. Physical touch, a real software keyboard, screen readers and non-Chromium engines remain unverified.

### What the player chooses

[Shared review](pr19a-prototype/hybrid/Copy.tsx) says **“This saves a separate copy. Later edits won’t sync.”** The planner workspace called Mission supplies a route. The campaign mission owns the result.

| Start | Initial selection | Commitment |
| --- | --- | --- |
| Mission, Network & Deployment or Signals | **Add to Timeline** starts with only the host section from the validated working plan. The campaign and mission start unset, including repeat visits. | **Add plan** keeps the player in place. Offer **Stay here** or **View in Timeline**. |
| Timeline | **Attached plans** → **Add plan** shows the receiving pair. Change it deliberately. Preselect a sole available section. With several, require a choice. | **Add plan** returns to the mission detail. Existing plans require **Replace plan** or **Remove plan**. |
| Any source | **Plan source** selects working or a detached named revision. Additional sections are opt-in. Show Stock or the embedded Duna Atlas pack, Kerbin calendar, route costs, carrier and radio dependencies. | A mismatched system, unavailable draft or empty choice prevents confirmation. Changing source, retargeting or reopening clears optional choices. The first choice of receiver preserves visible selections. |
| Future checklist | Mission selected, no existing copy or previously generated list. Generation is off. Review ten maneuvers in order. Deselecting Mission clears consent. | **Add plan & checklist** stages ten undated events. No automatic regeneration, inferred dates or releases. Signals never generates events. |

**Actions to a result.** A disclosure, button, checkbox, workspace switch or completed select choice counts as one. Native selection may take more than one physical tap. Preview means the destination and sections are valid and consequences are shown. View means the saved mission detail. Starting with an already open panel saves one disclosure. These are scripted paths with an existing receiver.

| Path from rest | Useful preview | Confirm | View | Workspace switches through view |
| --- | ---: | ---: | ---: | ---: |
| Production, any host | Unavailable | — | — | — |
| Original H, preset three sections and checked checklist | 2 | 3 | 4 planner / 3 Timeline | 1 / 0 |
| Mission copy only, desktop or phone | 3 | 4 | 5 | 1 |
| Network or Signals copy only, desktop / phone | 2 / 3 | 3 / 4 | 4 / 5 | 1 |
| Timeline, one / several available sections | 2 / 3 | 3 / 4 | 3 / 4 | 0 |
| Timeline, Duna survey plus one chosen section | 4 | 5 | 5 | 0 |
| Mission plus checklist only | 4 | 5 | 6 | 1 |
| Mission, all three plus checklist | 6 | 7 | 8 | 1 |
| Timeline, all three plus checklist | 6 | 7 | 7 | 0 |

No setting has to be retyped. A repeat planner copy requires a fresh destination choice and shows replacement consequences before confirmation. Staying costs one action after confirmation and zero switches. Timeline’s extra section choice buys explicit scope. The historical H shortcut assumed a receiver and generation consent, so its counts do not measure equivalent safeguards.

### Capacity decision

**Keep eight, one copy per mission, 512 KiB per plan and 2 MiB per exported campaign.** These are current compatibility limits. We have no measured player demand. The [full matrix](pr19a-prototype/capacity/README.md) lists compact UTF-8 bytes, remaining space, binding constraint and costs for all 32 cases.

| Synthetic demand | v1 at 8 | Model at 16 | Model at 32 | Model at 64 | Implication |
| --- | ---: | ---: | ---: | ---: | --- |
| 24 combined Stock trips | 8 | 16 | 24 | 24 | 3,920 B each. Eight use only 38,022 B including the career. |
| 24 trips split across 72 owners | 8 | 16 | 32 | 64 | Only 2 / 5 / 10 / 21 complete trips. A second attachment on one mission is rejected. |
| 100 OPM trips / mixed Stock career | 8 | 16 | 32 | 64 | Sarnus built-in example 3,487 B. More small plans fit by size. |
| 100 Atlas missions | 8 | 12 | 12 | 12 | 162,634 B each, including the required pack each time. |
| Atlas with 2,000 logged events | 8 | 8 | 8 | 8 | Only 16,721 B remain at eight. |
| Many short custom assumptions | 8 | 12 | 12 | 12 | JSON value count binds while over 1 MiB remains. |
| Dense Stock with long notes | 8 | 16 | 32 | 64 | Just 64,363 B left at 64. |

The initial Stock and Atlas sizes reproduced exactly. Existing v1 tests cover 8/9, replacement at eight, removal and re-add, exactly 524,288 and 2,097,152 B and one byte over each, including a valid copy that cannot fit. Other guards include 100 missions, 500 events per mission, 2,000 total, 100,000 JSON values, depth 32 and text length 16,384. Browser quota can still fail below every limit.

A higher fixed 16 could help longer Stock careers. A byte-led policy capped defensively at 64 buys more Stock slots but gives little predictable room for edits and still needs structural checks. Neither makes a heavy career cheap to validate. No above-eight document was restored as v1. Older readers reject it. Consider 16 only after evidence of demand, a versioned compatibility decision, old-tab write exclusion and a tested recovery path that preserves the original and a compatible backup.

### Implementation handoff

| Stage | Contract and boundary | Required acceptance evidence |
| --- | --- | --- |
| **19B · capture** | Start with existing receivers. [Planning store](../../src/planning/store.ts) and [inspectPlan](../../src/planning/namedPlans.ts) supply the chosen revision. Project explicit sections through [capturePortablePlan](../../src/planning/snapshots.ts), include required radio and pack data, compare calendar and [checkSystem](../../src/campaign/system.ts). Do not apply a plan or change global settings. | Prove detached contents after source edit, rename and deletion. Validate the selected draft and reject incompatible fingerprints even with matching names. Guard unsaved local edits and playback before capture. The study conservatively blocks a working Signals cursor away from its authored epoch. Production needs a reviewed authored time distinct from transient inspection. |
| **19B · commit** | Submit one [campaigns.update](../../src/campaign/repository.ts) against the loaded campaign token and revision, with mission identity and revision. [changeCampaign](../../src/campaign/model.ts) supports attach-snapshot, replace-snapshot and remove-snapshot. Require the previous association identity and revision on the latter two. Replacement retains identity and rotates revision. | Stage [encodeBackup](../../src/campaign/backup.ts), show current and resulting usage, recheck source and owner immediately before saving. One pending confirmation. On conflict reopen with current data, on unavailable storage restore access, on quota free space safely and retry. Keep unsaved input. No silent eviction. Offer fewer sections, another compatible mission, explicit replacement or backup before removal. Preserve events and notes. |
| **19B · navigation and rollback** | Use [guardTraversal](../../src/app/navigation.ts) and [useLeaveGuard](../../src/timeline/session.ts). Preserve the planner on cancel and Stay. Navigate only on explicit View. Return focus to the opener. Keep v1 backup and restore, without a new source link. | Test multiple similar names, zero-event missions, browser traversal, interrupted and repeated confirmation, capacity, backup equality and old-reader access. Removing entry points leaves ordinary v1 copies readable. No batch or event identity dependency. |
| **19C · checklist** | [Route derivation](pr19a-prototype/route/checklist.ts) follows engine order. Ten maneuvers total 4,610 m/s. Reserve raises the budget to 5,071 m/s. Exclude allowances and budget rows. UT and duration remain absent. | Repeated visits need stable visit and edge provenance plus the last generated fields for a safe merge. Until then require review and retain uncertain rows. The authored example removes Mun 2, keeps the completed Mun 1 at UT 86,400 with a 60 s duration, note, priority and evidence. Twelve list items plus the original antenna check survive. Replaying unchanged input adds none. |
| **19D · releases** | [Deployment adapter](pr19a-prototype/route/releases.ts) uses the engine carrier period between separations. The player supplies the first separation time. Lower 2/3 gives offsets 0, 4,923.046 and 9,846.093 s rounded for display. Keep precision across year rollover. | With no anchor show relative or unscheduled milestones. At UT 9,201,000.5, five-minute session preparation overlaps the antenna check. Moving the example anchor to 05:48 produces direct overlap and 05:55 clears it. Recompute for selected rows. No automatic shifts or inferred radio relays. |
| **19E · inspect** | [Temporary reader](pr19a-prototype/hybrid/eve.ts) takes the selected event and its mission’s compatible copy at exact UT. [SignalOrbitMap](../../src/components/signals/SignalOrbitMap.tsx) shows Path or System on a separate camera. No working, campaign, shared URL or clock writes. | Direct Duna RA-100 → Kerbin DSN 3 gives 98.65%. Deliberately changing the copy to Eve → Moho → Duna → Kerbin gives 25.41% with a forced path, ordered loadouts and 90° override. Direct comparison is 94.47%. Unscheduled, incompatible, missing or unsupported geometry must explain the block. Resolve pending placement or pause playback first. |
| **19F · integrate** | Test real controller lifetimes across navigation, campaign ownership, concurrent edits and recovery. No reverse sync. | Require same event, mission, view, scroll, chart window and draft after every exit. Roll back each new action independently, keeping valid stored data. |

**Atomicity.** The study publishes one in-memory candidate or none. Creating a destination and attaching a copy together needs an aggregate create or update in one campaign transaction. Until then, direct players to create the destination independently in Timeline and return. The same constraint applies to generating, regenerating or scheduling multiple events. Never loop independent writes and expose a partial list. A campaign transaction cannot also lock another store’s named source or an in-memory editor. Freeze the reviewed content, compare revisions immediately before submission and require a fresh review after a change. Source names, simulated history and matching tokens are session-only. Durable generation lineage requires a separate backup and migration decision.

**Return contract.** The real Timeline remains mounted under inspection. Close, Escape, Return and Back restored Release 1 with scroll 20, desktop Timeline window starting at UT 9,201,330.5 and phone Agenda. Forward reopens only a current inspection in that session. An invalidated event blocks re-entry. Reload discards the synthetic session and reports expiry. The isolated Eve draft, selected hop, camera, date, playback and partial text survived value comparisons. This models editor preservation. A real unmounted Signals controller has no demonstrated restoration contract. Keep that editor alive or block the transition until safe.

### How long the preview takes

[Timing driver](pr19a-prototype/hybrid/timing.mjs), Linux headless Chromium 154, reduced motion. Nine events across five missions or 1,900 across twenty. Each cell reports median / nearest-rank p95 in milliseconds, two fresh contexts and ten repeated opens per context. First-use p95 is simply the slower of two observations. Order reverses on the second pass.

| Width · events | Review | First, n=2 | Warm, n=20 |
| --- | --- | ---: | ---: |
| 1440 · 9 | Original H | 98 / 103.2 | 67.3 / 85.9 |
| 1440 · 9 | Route only | 50 / 50 | 48.2 / 50.1 |
| 1440 · 9 | All + checklist | 58.2 / 66.6 | 50 / 65.2 |
| 1440 · 1,900 | Original H | 238.8 / 243.9 | 182.7 / 257.2 |
| 1440 · 1,900 | Route only | 86.6 / 89.5 | 85.8 / 118.7 |
| 1440 · 1,900 | All + checklist | 232 / 264.6 | 158.3 / 270.2 |
| 390 · 9 | Original H | 92.7 / 100.1 | 66.7 / 95 |
| 390 · 9 | Route only | 46.1 / 50 | 43.3 / 60.4 |
| 390 · 9 | All + checklist | 50.1 / 50.3 | 49.9 / 66.6 |
| 390 · 1,900 | Original H | 229.6 / 242.4 | 179 / 197 |
| 390 · 1,900 | Route only | 100.2 / 117.7 | 72.9 / 104.9 |
| 390 · 1,900 | All + checklist | 238.8 / 250 | 153.4 / 199.9 |

Start at the last input, **Choose plan** in H or selecting Duna expedition in the refinement. Stop after the validated primary is enabled and two animation frames elapse. H has three sections and checklist preselected. All + checklist explicitly selects the same content before the timed destination choice. Route only is the real Mission default. The timer excludes opening the host, preselection work, human input, confirmation and persistence. It includes local calculation and rendering. Wall time was 110.6 s for 264 previews. The more expensive dense case favors deferring event work. A separate development pass under concurrent load took 177 s, with dense phone warm medians of 233.4 ms for H and 233.7 ms for all + checklist. Small differences are noisy and cannot establish player preference.

**Storage separately.** In disposable Chromium IndexedDB the six-event attach took 10.2 ms first, 6.35 median and 10.5 p95 warm. At 500 events those figures were 36.6 / 20.5 / 25 ms. Each has 20 warm samples. At eight Atlas copies, validation alone took 109.9 / 92.5 / 104.4 ms, restore 302.6 / 232.8 / 295.3 ms and export 144.3 / 108.15 / 162.2 ms. See [all four profiles](pr19a-prototype/capacity/README.md#validation-restore-and-export-on-eight-accepted-copies) and [engine measurements](pr19a-prototype/route/README.md).

### Local validation of the refinement

[Run the study checks](pr19a-prototype/hybrid/README.md#local-verification). The unchanged [production commands](#reproduce) below include the exact focused Playwright selection and build hashing. For strict app and tooling checks run `node_modules/.bin/tsc -p tsconfig.app.json --noEmit` and `node_modules/.bin/tsc -p tsconfig.node.json --noEmit`.

| Evidence | Observed result |
| --- | --- |
| Starting point | Git transport verified development `ad2ccf2bcd36b22a55d02fb52bdec0069a188ee6` and the existing draft head `50d491974e579ff702959e905e6d38d725084a4e`. Ancestor confirmed. One clean task worktree on the existing feature branch protected the clean obsolete `work` checkout, ignored installation and dist. Study code tested at `8bf5175ee696775b727d643d7d71719ffae47b67`, gallery `a8a94267a0a7181910b558cb0756f7c840deaf4f`. Node 24.19.0, npm 11.9.0, lockfile install, Git 2.52.0, Chromium 154.0.8037.57. |
| Product and study | Full Vitest 2,183/2,183 in 105 files (24.31 s). Separate Vitest 55/55 in seven files (3.14 s). Repository lint and strict app, tooling and study TypeScript passed. |
| Product browser | 12/12 passed on first execution, six desktop and six Pixel 7 emulations, 42.4 s. Two workers, retain-on-failure tracing, zero retries and unchanged assertions. Covered campaign storage, Timeline, navigation, Mission, deployment and Signals. No hosted results used. |
| Interaction | Historical four A/B journeys plus six hybrid/error layouts and guards reproduced. Final paired placement 36/36 (88.4 s), safety 20/20 (37.7 s), guards 7/7 (11.4 s), integrated journeys 2/2 (28.9 s). Both journeys made nine simulated publications plus one additional multi-hop replacement. Each publication was preceded by a rejected quota or unavailable-storage attempt on the nine-step path. State comparisons cover cancellation, stale input, retry and double activation. Zero study UI storage writes. |
| Disposable repository | [Copy runner](pr19a-prototype/plans/storage.mjs) made 126 successful updates and four restores, 130 IndexedDB writes. Two stale attempts rejected, two fresh-profile round trips identical. [Capacity runner](pr19a-prototype/capacity/README.md#validation-restore-and-export-on-eight-accepted-copies) made 84 restores plus 84 cleanup tombstones. All exports identical, one isolated pack setup. The UI simulates quota failure. The runner did not exhaust browser storage. |
| Isolation | Clean and candidate builds at the same path with the same Cloudflare target and no generated stamp. 174/174 relative filenames and SHA-256 values matched. All 485 source and public hashes matched. No study module, entry, fixture, label or asset found in dist. Existing large-chunk advisory only. |
| Review hygiene | Pandoc rendered seven Markdown documents. Verified 246 relative links and 34 pinned Git blobs. All 75 PNGs decoded at expected sizes without duplicates. Whitespace passed. Feature diff restricted to documentation, isolated study code and captures. No changes to product, dependencies, limits, CI or existing expectations. |
| Resources | Before targeted fetch, 31,937,564,672 B available, 2,096,820 free inodes and one worktree. At review, 30,952,509,440 B available, 2,022,367 free inodes and two worktrees. Limits stayed at four CPU equivalents and 16 GiB. Task tree about 787 MiB and scratch 150 MiB at that sample. No inherited cleanup. |

**First failures and diagnostics.** The first production capture started before the local server was listening. The complete run after startup succeeded. An intermediate placement run lost a diagram during a rebuild. A complete run against a stationary server passed. The first fault retry exposed a consumed review token, fixed before acceptance. A rapid phone retry was suppressed as a duplicate, so the deliberate retry now waits 550 ms while the double-click test remains separate. A multi-hop probe initially toggled off the sole preselected section. It now asserts that default. The initial viewport probe found the portal still at 844 px under a simulated 380 px keyboard viewport. Binding resize handling at the mounted portal fixed the failure. No product test limits or expectations changed.

---

## Historical exploration at draft head 50d4919

The record below preserves the initial A/B comparison, timings, gallery and original harness instructions. Its **Mission plans** label, global shortcut, preselection, controller simulations and preliminary handoff describe that revision. The refined review above supersedes those choices. The original trade-off was Timeline’s visible receiver versus the planner’s ability to save without leaving the route.

## Compare at full size

| Step | A · desktop | B · desktop | A · phone | B · phone |
| --- | --- | --- | --- | --- |
| Start | [A 1440](../assets/pr19a/A-1440-entry.png) | [B 1440](../assets/pr19a/B-1440-entry.png) | [A 390](../assets/pr19a/A-390-entry.png) | [B 390](../assets/pr19a/B-390-entry.png) |
| Choose destination | [A 1440](../assets/pr19a/A-1440-destination.png) | [B 1440](../assets/pr19a/B-1440-destination.png) | [A 390](../assets/pr19a/A-390-destination.png) | [B 390](../assets/pr19a/B-390-destination.png) |
| Review sections and checklist | [A 1440](../assets/pr19a/A-1440-copy.png) | [B 1440](../assets/pr19a/B-1440-copy.png) | [A 390](../assets/pr19a/A-390-copy.png) | [B 390](../assets/pr19a/B-390-copy.png) |
| Revisit the Mun | [A 1440](../assets/pr19a/shared-1440-changes.png) | [B 1440](../assets/pr19a/shared-1440-changes.png) | [A 390](../assets/pr19a/shared-390-changes.png) | [B 390](../assets/pr19a/shared-390-changes.png) |
| Time the releases | [A 1440](../assets/pr19a/shared-1440-releases.png) | [B 1440](../assets/pr19a/shared-1440-releases.png) | [A 390](../assets/pr19a/shared-390-releases.png) | [B 390](../assets/pr19a/shared-390-releases.png) |
| Inspect release 1 | [A 1440](../assets/pr19a/shared-1440-inspection.png) | [B 1440](../assets/pr19a/shared-1440-inspection.png) | [A 390](../assets/pr19a/shared-390-inspection.png) | [B 390](../assets/pr19a/shared-390-inspection.png) |
| Return to the same event | [A 1440](../assets/pr19a/shared-1440-return.png) | [B 1440](../assets/pr19a/shared-1440-return.png) | [A 390](../assets/pr19a/shared-390-return.png) | [B 390](../assets/pr19a/shared-390-return.png) |

1440 × 900 and 390 × 844. After the copy, B offers [stay or view on desktop](../assets/pr19a/B-1440-saved.png) and [phone](../assets/pr19a/B-390-saved.png). Both use the same event surfaces. We captured each path independently. After handoff the differences were confined to the header or phone map controls, so both columns link to one representative frame per shared step and size.

**Current production controls.** [Mission](../assets/pr19a/mission1440.png) · [Network](../assets/pr19a/network-deployment1440.png) · [Signals](../assets/pr19a/signals1440.png) · [Timeline](../assets/pr19a/timeline1440.png) · [phone Agenda](../assets/pr19a/timeline390.png) · [phone Mission](../assets/pr19a/mission390.png). These are the clean build's initial planner states and the existing 18-event career fixture. The matched alternatives use the same separate Duna story. Neither control dataset represents user work.

**Extra cases.** [Network entry](../assets/pr19a/B-390-network.png) · [No campaigns](../assets/pr19a/A-390-empty.png) · [Custom pack](../assets/pr19a/B-390-custom.png) · [Wrong system](../assets/pr19a/B-390-mismatch.png) · [Conflict](../assets/pr19a/B-390-conflict.png) · [Undated](../assets/pr19a/A-390-undated.png) · [Stale](../assets/pr19a/A-390-stale.png) · [320 px and long name](../assets/pr19a/H-320-hybrid.png) · [Short landscape](../assets/pr19a/H-667-hybrid.png) · [125% root text](../assets/pr19a/H-390-hybrid.png) · [420 px high with an error](../assets/pr19a/H-390-invalid.png).

## Walk through in under five minutes

From the repository root with Node 24, Python 3 and locked dependencies (use `npm ci` in a fresh checkout):

```sh
node docs/design/pr19a-prototype/build.mjs
python3 -m http.server 4319 --bind 127.0.0.1 --directory node_modules/.tmp/mission-study
```

Open [Timeline A](http://127.0.0.1:4319/?flow=A), [Mission B](http://127.0.0.1:4319/?flow=B), [Network B](http://127.0.0.1:4319/?flow=B&network) or [combined H](http://127.0.0.1:4319/?flow=H&mission). Use separate tabs. Refresh resets everything. H enables both launchers on the same components. No new editor. Append `&none`, `&long`, `&dense` or `&proposal` for alternative fixtures. Force a start with `&timeline` or `&mission`.

1. **0:00–0:45.** In A choose Mission plans. In B choose Add to Timeline and cancel once. Confirm you still see the 5,071 m/s route. Try Duna expedition II, then choose Duna expedition in Red Horizon. Choose plan.
2. **0:45–1:30.** Switch between the working plan and Duna survey. Open the ordered maneuvers. Keep the three sections and the separate checklist choice. Save copy & checklist. In B choose View in Timeline.
3. **1:30–2:30.** Edit Mun 1 → Apply note. Review changes. The alternate route omits Mun 2. Compare the edited arrival and uncertain transfer. Scroll down, keep the old events separately and update the checklist.
4. **2:30–3:20.** Schedule releases. Clear the first-release time switch to see relative offsets. Re-enable it. Try deselecting release 1, check the conflict, reselect it and add all three.
5. **3:20–4:30.** Done → Release 1 in Upcoming events → Inspect Signals. Compare Path and System. Return to Timeline. Check the same event, then Signals in navigation for the separate unfinished Eve draft.

The route, visit tokens, competing antenna check, target names, example edit, alternate route, manual dates, satellite configuration and unfinished Eve session are authored. Duna Atlas is a synthetic custom Stock derivative. Costs, offsets, conflicts and link results are calculated.

## What connects today

- **Mission** owns the plotted route. [Mission](../../src/workspaces/Mission.tsx) calls `findMissionRoute` on the adjusted graph. [MissionItinerary](../../src/workspaces/MissionItinerary.tsx) shows the chronological breakdown and budget. A player can save a plan or copy the maneuvers by hand into Timeline. There is no reviewed conversion.
- **Network & Deployment** shares one relay setup between the geometry and carrier calculations. [RelayPlannerDialog](../../src/components/RelayPlannerDialog.tsx) and [NetworkDeploymentCard](../../src/components/NetworkDeploymentCard.tsx) expose the resonant interval. There is no first-release UT handoff.
- **Timeline** already owns campaigns, ordered missions, their optional plan copies and individual events. [Workspace](../../src/timeline/Workspace.tsx) switches Agenda, Timeline and Checklist and retains view state while mounted. The [PR 17 empty-state description](PR17_CAMPAIGN_PERSISTENCE.md) and roadmap's early placeholder are historical. [18A](PR18A_TIMELINE.md) led to [18B](PR18B_TIMELINE.md). A repository command exists for attaching a copy, but the public editor does not offer that journey.
- **Signals** has its own date, window, overrides and directional radio configuration. Typing an event date there would change the working inspection. [The PR 12 layout](PR12_SIGNALS_WORKSPACE.md) predates [orbital routing](PR13_ORBITAL_RELAY_PLANNING.md) and [paused placement](PR18F_SPATIAL_RELAY_PLACEMENT.md). A released satellite has no automatic correspondence with an orbital relay.
- [PlanningLifecycle](../../src/app/PlanningLifecycle.tsx) coordinates restore, import and cross-tab gates. [Working persistence](../../src/planning/workingPlanPersistence.ts) authorizes writes after recovery. [The store](../../src/planning/store.ts) distinguishes visit, edit and commit. Keep these untouched. Use detached validated input from the source at review time. Do not call `replace`, switch packs, or open a named plan into the live store to make a copy. See [planning and time](../ARCHITECTURE.md#time-and-transient-observations-pr-05), [Mission](PR08_MISSION_WORKSPACE.md) and [Network](PR09_NETWORK_DEPLOYMENT_WORKSPACE.md).

## Ownership and navigation

The Mission workspace is a calculator. A campaign mission is an ordered container owned by Timeline. The copy is independent. Later edits to either copy won’t affect the other.

| Start and intent | Truth and selection | Preview and permitted write | Cancel, stale result and return |
| --- | --- | --- | --- |
| A · Timeline → Mission plans | Loaded campaign and event owner if selected, otherwise a visible mission choice. Show order, title and event count to separate similar names. | Confirm campaign, mission, source, sections, system and optional checklist. Only the chosen mission receives a copy. | Close restores the trigger. Recheck the campaign generation and source before confirming. Reopen on conflict. Stay in Timeline. |
| B · Mission or Network → Add to Timeline | Working sections or detached Duna survey. The destination picker lists existing campaigns, an empty one and explicit creation. | Same review. Stage a new destination until consent. No planner write. Show Stay here and View in Timeline after success. | Cancel leaves the originating planner mounted. An unavailable source or system mismatch blocks confirmation. Never change global configuration. |
| Timeline → Replace or remove | Current association, owner, original sections and candidate | Replace the whole copy or remove only that association. Show event count. No regeneration. | Keep every event on failure. Reject a stale association even if the name matches. Return to mission detail. |
| Mission detail → Checklist | Engine stage order and reviewed event identities | New route items have no dates. Separate edit and regeneration reviews preserve the note, status, priority, time and older evidence. | Discard the candidate on cancellation, ambiguity or concurrent change. Explicitly keep uncertain events apart. Re-review before a fresh batch. Return to mission detail. |
| Copied Network setup → Releases | Validated target, clear carrier and optional manual first release. Player selects rows. | Show offsets, resulting dates and advisory conflicts against all campaign events. Only selected events are added. | Invalid time, changed carrier, preparation or selection requires a new calculation. Cancel leaves all dates intact. Return to mission detail. |
| Timeline event → Signals | Event owner’s compatible dated Signals copy and exact UT. Never the unrelated open draft. | Read-only separate camera. No working, campaign, URL or clock writes. | On stale event stop showing the result. Close, Escape or Back returns to the mounted event. Block if a placement would be lost. |

### What the player must do

Counts from [the browser driver](pr19a-prototype/timing.mjs). Both paths use the same preselected Red Horizon mission, working source, three sections and checked checklist. Count a switch, button or selection once. The useful preview is the validated section list, destination, budget and checklist count. Expanding the named maneuver list adds one action. Choosing Duna survey adds one native selection. No repeated typed fields. Counts end in the same Timeline mission detail.

| Starting workspace | Path | Preview | Confirm | See result | Switches through result |
| --- | --- | ---: | ---: | ---: | ---: |
| Timeline | A or H | 2 | 3 | 3 | 0 |
| Timeline | B | 3 | 4 | 5 | 2 |
| Mission or Network | A | 3 | 4 | 4 | 1 |
| Mission or Network | B or H | 2 | 3 | 4 | 1 |

A makes the receiving mission visible first. B keeps the planner visible behind review, but asks the player to choose where the copy goes. From a planner both take four actions to see the same saved result. B lets a player save **without** changing workspace. Starting in Timeline shows the stronger case against a planner-only workflow. Today no action sequence reaches an equivalent portable association and event-time inspection in the UI. Re-entering ten maneuvers by hand does not reproduce the source evidence.

**Review critique.** Group commitments by destination, selected sections, changed items and timing. Keep the final action specific. Reuse the production navigation, theme, body portraits, fields, Agenda and plot. The study substitutes a contextual button for the global utility group. The fit beside the real system selector and Plans still needs proof. In production try the Mission itinerary toolbar, deployment detail and Timeline mission context before displacing any global action. No permanent rail or new workspace. [18C](PR18C_CONTEXT_MENUS.md) and [18D](PR18D_CONTEXT_ACTIONS.md) already cover point shortcuts. This operation targets an entire plan. Another marker menu saves no selection and could conflict with [18F placement](PR18F_SPATIAL_RELAY_PLACEMENT.md). No new context-menu interception.

| Resting surface | Clean production | Study | Cost while reviewing |
| --- | --- | --- | --- |
| [1280 × 720 plot](../assets/pr19a/timeline1280.png) | 1024 × 270 | [1024 × 270](../assets/pr19a/H-1280-plot.png) | The centered review temporarily covers up to 660 px of width. |
| 1440 × 900 plot | 1152 × 402 | 1152 × 402 | Event detail uses the existing results panel. |
| 390 × 844 Agenda | 6 complete rows | 6 | A bottom sheet covers rows until dismissal. |
| Mission map at 1280 and 390 | 1280 × 531 (517 with touch) and 390 × 457 | Same rounded bounds | No dock displacement. The phone sheet may cover nearly the whole route. |

A non-resting event detail may reduce visible rows. Counts use the queue, heading and body boundaries from [timeline-review](../../e2e/timeline-review.mjs). The plot runs from the ruler’s lower edge to the lane scroller’s bottom. No manual resizing for the acceptance sizes. The dense test is a throughput probe, not a row-count guarantee.

### Back, stale data and drafts

[Study.tsx](pr19a-prototype/Study.tsx) keeps the workspace layers mounted and inactive ones inert. One dialog changes content. A review uses a page-local key in history state with no URL change. The in-dialog release shortcut can return to event detail. Opening from a real Agenda row keeps its selection, scroll and chart range. Traversal can replay a valid read only. An expired key cannot publish, and a refresh rebuilds the synthetic campaign. No cross-refresh promise for focus, camera, selected hop, playback, partial text, preparation, filters or inspection. In production only committed campaign data and existing validated layout preferences can be relied on here.

The production [guardTraversal](../../src/app/navigation.ts) and [useLeaveGuard](../../src/timeline/session.ts) protect history and dirty drafts. The study blocks its own actions while a Timeline editor is dirty. A declined production Back preserves Forward. For shipping, hold navigation while saving, respect native unload protection, reject fresh-generation mismatches even after identical restore, and re-read event, owner, copy and system before a history replay. If an active editor, playback controller or ephemeral placement cannot survive a workspace change, keep the player in place and offer to finish it first. [18F](PR18F_SPATIAL_RELAY_PLACEMENT.md) placement is transient. Do not promise resurrection after blur or reload.

The independent Eve editor is a **simulated session** with a pending decimal, camera, selected hop, inspection date, graph window, playback flag and optional pending proposal. The browser comparison checks those fields and the actual in-memory planning inputs. It does not run two live controllers, restore a lost edit, or test real playback progression. No persistent reverse links. No campaign share URL.

## Feasibility and delivery boundaries

PR 19 remains independent copies, route checklists, deployment releases and event-time inspection. **19B–F below are proposed slices, pending review.** Every write must use the current campaign generation, rerun validation and publish all or nothing. No new limits, fields or readers here.

| Stage and owners | Required data and existing capability | Missing contract, migration and backup implications | Dependency, acceptance and rollback |
| --- | --- | --- | --- |
| [19B · Copies](pr19a-prototype/plans/README.md) · planning snapshots, named plans, campaign model, repository and backup | Live selected inputs or validated named revision, radio, installed pack, campaign system, owner. `capturePortablePlan` → `attach-snapshot`, `replace-snapshot`, `remove-snapshot`. | Add a detached review and source freshness check. Existing portable format and campaign v1 suffice. New destination plus copy needs one create-and-attach transaction or explicitly separate saves. | After decision. Rename, edit and delete original, restore, stale owner, size, quota and denial. Remove entry points without modifying copies. |
| [19C · Checklist](pr19a-prototype/route/README.md) · Mission, itinerary, graph, campaign and Timeline | Directed chronological stages, selected visits, old event evidence, manual fields. `changeCampaign` supports add, edit and reorder. | One batch API. Keep old rows by default. Existing v1 can store outcomes. Persistent automatic comparison needs versioned occurrence keys, association, system, generation and last generated fields. No durable matching in this study. | After 19B. Repeat unchanged, reorder, change stops, remove visit, preserve edited sibling, reject concurrent change. Withdraw generator and keep ordinary events. Gate any future version separately with forward and rollback tests. |
| [19D · Releases](pr19a-prototype/route/releases.ts) · Network, relay engine, game time, Timeline schedule | Clear `calculateRelayPlan` result, chosen first release, system calendar and optional session preparation. `addSeconds`, `analyze` and add-event. | Reuse the batch API. Existing source text and optional UT suffice for reviewed one-time generation. Preserve precision. No scheduling service. | After 19B and batch support. Test both carrier modes, boundaries, invalid settings, conflicts and partial selection. Remove generator and retain milestones. |
| [19E · Inspect](pr19a-prototype/signals/README.md) · Signals, system, planning time, navigation | Owner’s Signals inputs, exact event UT, configuration fingerprints and endpoint direction. Reuse shared radio, overrides, direct and path solvers. No write command. | Isolated controller and guard for unsupported geometry, in-flight work, token changes and history. No persistence or migration. | After 19B, independent of generators. Verify identical UT, relay order, no stores touched, stale Back and exact return. Remove read-only action. |
| 19F · Integration · shell and browser journeys | Existing launchers, one review, explicit return, all earlier safeguards. | Production placement and lifecycle wiring. Keep rollback independent by entry point. No reverse-link or URL schema. | After B–E. Repeat the Duna journey with actual editors, accessibility hardware, long names and dense backups. Remove launchers without touching user data. |

### Decision evidence

- **Copies.** [Tests and storage measurements](pr19a-prototype/plans/README.md#bounds-and-recovery) found 3,920 UTF-8 bytes for all three Stock sections and 162,634 for the custom Mission example. Eight copies in nine missions used 36,114 and 1,305,829 bytes respectively. Keep eight for the first iteration. There is no usage evidence justifying a higher ceiling. Exactly 512 KiB per plan and 2 MiB per exported campaign passed, one extra byte failed. A valid plan can overflow the remaining document. Test 8/9 copies, 100/101 missions, 500/501 events per mission, 2,000/2,001 total. Preflight both sizes, then offer fewer sections, another compatible destination or backup followed by deliberate removal. Do not silently evict. Browser quota remains independent.
- **Regeneration.** [The route probe](pr19a-prototype/route/README.md#19c--keep-order-and-evidence) checks 10 outbound maneuvers at 4,610 m/s before 10% reserve, 20 round-trip and 10 return-only, encounter, repeated endpoint, custom allowance and atmospheric cases. Use occurrence identity and direction. Same name, same body or array position is insufficient. Mun 1 keeps its manually assigned Y1 D5, 60 s, high priority, active status and note. Removing Mun 2 and revising Duna capture yields nine route tasks plus three kept separately. Separate consent preserves the original copy. A second identical regeneration adds nothing. With absent lineage after restore, explicitly pair or skip proposals while keeping old work. Never parse editable provenance as authority.
- **Dates.** A milestone has zero duration, an unknown end has no duration and an undated item has no start. No UT from delta-v. Release 1 is separation at offset zero. For the Duna lower 2:3 example use the unrounded 4,923.046383054265 s carrier period, not the target period. First UT 9201000.5 s, last offset twice that period. Five minutes of preparation overlaps the antenna check, 90 seconds is clear and starting at the check overlaps directly. Removing release 1 from selection does not re-anchor the others. Recheck all unfiltered interventions, including manual edits. Earlier unknown durations can leave uncertain conflicts. See [resonances and rollover](pr19a-prototype/route/README.md#19d--anchor-the-first-release).
- **Signals.** Duna RA-100 → Kerbin DSN level 3 at UT 9201000.5 s gives 10.861 Gm and 98.65% raw signal. The separate forced Eve relay example gives 84.19%. The dialog deliberately limits results to the direct case. Path and System change the projected scene. No release creates a relay. No dated solution from a manual distance or phase. [Geometry and recovery](pr19a-prototype/signals/README.md) cover overrides, missing packs, unavailable geometry and changed fingerprints.
- **Atomicity.** The current repository protects one command at a time. An update loop can leave a prefix. A new aggregate command should verify the loaded document and local generation in one transaction, check ownership, pack and current bounds, apply the reviewed operations together and notify only after commit. Source reads from another store cannot be atomic with that transaction. Show exactly which reviewed inputs are retained.

### Measured cost

[Browser timing driver](pr19a-prototype/timing.mjs), Chromium 154 at 1280 × 720, reduced motion. Nine events across five missions or 1,900 across twenty. Four fresh pages per row, two for each start, interleaved variant order. First means first use on a loaded page. Ten more cycles per page give 40 warm observations. Each cell is **median / nearest-rank p95 in milliseconds**. With four observations p95 is the maximum. No human think time. An extra animation frame after the first observed outcome includes browser scheduling. The switch to the correct workspace precedes timing. Publication ends at the receipt or detail, before optional navigation.

| Events · flow | First picker | Warm picker | First validated preview from picker | Warm preview | In-memory publication, n=4 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 9 · A | 90.8 / 108.9 | 50.0 / 69.2 | 76.2 / 100.0 | 50.3 / 82.6 | 34.5 / 79.3 |
| 9 · B | 78.8 / 96.0 | 50.0 / 72.6 | 83.1 / 85.0 | 56.7 / 88.6 | 43.2 / 46.5 |
| 9 · H | 87.6 / 91.0 | 50.0 / 59.6 | 83.6 / 109.0 | 51.1 / 84.2 | 35.4 / 47.7 |
| 1,900 · A | 107.5 / 165.9 | 50.0 / 84.8 | 271.2 / 388.0 | 167.9 / 243.9 | 65.2 / 100.1 |
| 1,900 · B | 77.9 / 81.5 | 50.0 / 68.0 | 210.1 / 271.4 | 168.5 / 218.3 | 74.1 / 102.2 |
| 1,900 · H | 76.1 / 87.4 | 49.9 / 50.4 | 218.4 / 252.7 | 166.5 / 199.9 | 59.9 / 66.6 |

Runner wall time was 82.4 s after browser launch. These samples do not establish human preference or a winning speed. The strong signal is campaign size. [Node staging](pr19a-prototype/route/README.md#local-calculation-and-staging-cost) took 107.54 / 152.09 ms warm to stage ten additions at density, compared with 1.49 / 2.29 ms normally. Profile one aggregate validation instead of cloning on every row. [Direct signal engine](pr19a-prototype/signals/README.md#local-probe) warm 0.26 / 0.68 ms. [Actual IndexedDB attachment](pr19a-prototype/plans/README.md#separate-persistence-experiment) warm 8.85 / 12.8 ms with six events and 26.45 / 43.5 ms with 500. These independent probes use different fixtures and boundaries. Do not add them together.

## Local evidence and isolation

### Reproduce

Run from the root using the original scripts. Use a disposable checkout for production controls. The prototype [builder](pr19a-prototype/build.mjs) uses Vite with no product config, a private output under ignored node_modules, and in-memory substitutions for navigation, storage and the event action. It checks the source seams before replacing them. The real [Workspace](../../src/timeline/Workspace.tsx) takes the [study record adapter](pr19a-prototype/session.ts). Manual editor saves and file export are unavailable there. This is a reduced shell with the actual Mission, Network, navigation, Timeline, map and theme components. It does not mount PlanningLifecycle. Only the study build enables its entry. Its CSP prohibits connections. The server serves local static assets only.

```sh
study=docs/design/pr19a-prototype
npm test
npm run lint
node_modules/.bin/tsc -p "$study"
node_modules/.bin/vitest run --config "$study/vitest.config.mts"
node "$study/plans/storage.mjs"
node "$study/route/timing.mjs"
# With the local study running on 4319
node "$study/review.mjs"
node "$study/timing.mjs"

# In the same worktree before and after the docs change
VITE_DEPLOY_TARGET=cloudflare npm run build
(cd dist && find . -type f -print0 | sort -z | xargs -0 sha256sum)
# Save those two listings outside dist and compare with diff -u.
# Serve this build in another terminal for control.mjs
npm run preview -- --host 127.0.0.1 --port 4218 --strictPort
node "$study/control.mjs"
```

Set `REVIEW_OUTPUT` to an existing empty scratch directory to retain captures. The [control driver](pr19a-prototype/control.mjs) uses the current production shell in disposable profiles and [existing fixture](../../e2e/fixtures/timeline.ts). The study script captures both variants before gallery deduplication. Use the supported executable override `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` when needed. For the focused local Wrangler runs, point XDG_CONFIG_HOME and results at writable scratch space.

```bash
scratch=$(mktemp -d)
XDG_CONFIG_HOME="$scratch/config" WRANGLER_SEND_METRICS=false \
node_modules/.bin/playwright test --config=playwright.production.config.ts \
  --retries=0 --output="$scratch/results" \
  e2e/{timeline,timeline-navigation,campaign-persistence,multi-stop,signals-workspace,network-workspace}.spec.ts \
  --grep 'creates a real checklist|declining Back twice|renaming and deleting a named source|visits the Mun before|opens at the dated map|shares the Stock constellation'
git diff --check ad2ccf2bcd36b22a55d02fb52bdec0069a188ee6
```

### Results

| Boundary | Evidence |
| --- | --- |
| Production | Full Vitest 2,183/2,183 in 105 files, 23.03 s. ESLint passed. Strict app/project TypeScript and Vite passed with the existing large-chunk advisory. Strict study TypeScript passed independently. |
| Domain study | 40/40 across four files in 3.34 s, outside [normal collection](../../vitest.config.ts). Eight copy cases, 13 route/release cases, 19 Signals cases. Synthetic dates and assertions are deterministic. Production UUIDs and creation timestamps vary. |
| Browser controls | 12/12 passed, six desktop and six Pixel 7 emulations in 37.1 s, two workers, retain-on-failure, zero retries. First server startup failed before any test because Wrangler could not create its home config directory. Redirected XDG_CONFIG_HOME and reran the same selection. No shard sweep or changed expectations. |
| [Integrated review](pr19a-prototype/review.mjs) | Four complete A/B journeys using pointer or emulated touch, plus six keyboard/error layouts, creation, recovery and guard scenarios. Same inputs before and after cancel. Four simulated publications per Duna run (copy plus checklist, edit, regeneration, releases), zero browser stores or real writes in the interactive prototype. The independent [storage probe](pr19a-prototype/plans/storage.mjs) made 130 successful writes, refused two stale attempts and re-exported two identical backups using its own prefixed databases. |
| Isolation | 485 tracked source/public hashes unchanged. Clean and candidate builds at the same path and target, with no packaging stamp generated by the local build. **174/174 filenames and SHA-256 digests identical**. Digest of the sorted checksum listing was `69fac558583e77455820b71e731edb574ad20b919355f284c21ecd8bff1a34b2`. No study marker in dist, no dependency from product code, no new route or public file. Existing six HTML entries unchanged. |
| Review hygiene | Checked 183 relative links in five Markdown files and 41 PNGs for decoding, dimensions, duplicate files, whitespace and docs-only diff. No changes to CI, package or runtime setup. No hosted results consulted. |

### Render and interaction findings

- In the first render, the compact navigation consumed the workspace and the desktop map collapsed. Restored the production grid sizing, corrected a 4 px overflow in the failure picker and removed a duplicate time error. Narrow camera controls moved below the map. A real double-click could land on View in Timeline after saving. The study now suppresses repeat activation at the same point. Early study driver failures included stale result and picker selectors, a background selection behind the dialog and an overbroad repeat guard that swallowed a deliberate follow-up tap. Narrowed the guard to repeated clicks at nearly the same point. Final checks target the visible result and dialog.
- Chromium 154.0.8037.57 on Linux, headless. Checked 1440 × 900, 390 × 844, 1280 × 720, 1920 × 1080, 320 × 568, 667 × 375, 390 × 420, long names, reduced motion and 125% root text. The 320 px case needs vertical scrolling. Keyboard focus, Escape, activation, dismissal, invalid time, cancellation, rapid source changes, stale history, refresh and visible actions exercised. No horizontal overflow in sampled shell, navigation, review body, footer or error containers. Main controls target 44–46 px through labels and buttons. Map points are smaller. Color contrast against panel for main text, muted notes and warnings was 14.8, 9.06 and 10.75 to 1. Primary action contrast was 9.42 to 1. These token checks do not certify every state.
- All four complete journeys preserved all other missions, working inputs, independent copy through generation, and the edited Mun event. The selected Release 1 remained in Agenda on phone and Timeline at window start UT 9201330.5 on desktop. Both retained a 20 px queue offset after returning. No URL changes. Forward reopened a valid inspection. After simulating a changed event, the result was withheld and expired Forward was refused. Refresh restored only the seed.
- No second installed browser engine, physical phone, IME, screen reader or real player study. Test those, high zoom and production header fit before approval to ship. The phase-only, unavailable and conflicting cases combine real validator outcomes with explicit simulated conditions. The study limits interactive deployment to the reviewed Duna preset. It does not prove a general planner adapter, live multi-tab freshness, reliable assistive announcements or a versioned lineage format.

### Resource ledger

Started on clean `work` at `ad0fe3d1371aa5099278b31b789ca3053b7c48c9` with no untracked files, one registered worktree, old dependencies and dist. A targeted fetch and Git ref comparison established `ad2ccf2bcd36b22a55d02fb52bdec0069a188ee6` (#143) exactly, including [18G](PR18G_ENVIRONMENT_AUDIT.md), current campaign code and spatial placement. No intervening commits or repository AGENTS file. One clean task worktree protected the inherited installation. Git 2.52.0, Node 24.19.0, npm 11.9.0, fresh lockfile install (317 packages), TypeScript 6.0.3, Playwright 1.65.1 and system Chromium.

| Sample | Available bytes | Free inodes | Worktrees | Limits |
| --- | ---: | ---: | ---: | --- |
| Before task setup | 32,034,467,840 | 2,097,045 | 1 | 4 CPU quota, 16 GiB memory |
| After local validation, before disposal | 30,969,868,288 | 2,022,938 | 2 | Same |

Task checkout about 787 MiB and task scratch 137 MiB at the second sample. The 18G low-space measurements describe a different environment. For #140 keep tracking available blocks, inodes and trace growth separately from interaction latency. No maintenance, cache reset, historical cleanup, CI changes or Stage B work here. Stop for Antonio’s decision before any implementation.
