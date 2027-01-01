# PR 19E · Inspect Signals at a Timeline event

**Recommendation — review the single-event inspector for inclusion in v2.** Select a saved event, check the owning mission’s independent plan, and return without leaving Timeline. This gives a precise answer about a modeled link. A release supplies the date only. The player still authors every relay and decides what actually happened.

The main trade-off is freshness. Validation and an extra check on return cost time with large documents. Without cross-tab notifications, a continuously focused tab can show the last verified point until the next check. Keep those checks and the explicit retry before considering optimizations in 19F.

Refs #91 and #112. [Design study](PR19A_CROSS_WORKSPACE.md) · [Independent copies](PR19B_TIMELINE_PLANS.md) · [Route tasks](PR19C_ROUTE_CHECKLISTS.md) · [Releases](PR19D_DEPLOYMENT_RELEASES.md)

## Four minutes in Red Horizon

Use a disposable Stock campaign with a Duna Expedition mission. The [browser fixtures](../../e2e/fixtures/eventSignals.ts) are synthetic and use real portable plans and backup import. A working Eve plan has a different range multiplier, saved time and route. No such fixtures ship.

1. **0:00–0:50** Start with a lower 2/3 Duna deployment at 426.667 km, three satellites and a 10 km margin. In **Attached plans → Schedule releases** enter the first separation at Y1 D426 05:50:00.5. Add three releases and choose **View Agenda**. Open release 1. A deployment alone leaves **Inspect Signals** disabled.
2. **0:50–1:40** In **Attached plans → Update plan** select a compatible dated Duna direct source with Stock radio, B transmitting from Duna with RA-100 to A receiving at Kerbin DSN 3. Select Signals and keep the deployment. Open release 1 and choose **Inspect Signals**. Check **98.65%**, the direction, the campaign and the exact start under **Exact time & assumptions**. The attached time is still UT 0.
3. **1:40–2:40** Choose **Return to Timeline**. Inspect releases 2 and 3 across the year boundary. Use Escape and Back. Each returns to the corresponding event detail. The model still has two endpoints and no new satellites.
4. **2:40–4:00** Deliberately update just Signals from **Eve chain** using the same radio. Reopen the first instant. Select hop 2, pan, change to **System** and switch back to **Path**. Compare **25.41%** forced with **94.47%** direct. A changed event in a second tab withdraws the estimate. Choose **Retry** to inspect the new time, or return to review the campaign.

## Production gallery

Full-size local production captures from [the evidence commit](https://github.com/AntonioToni/ksp-deltav/tree/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e). The first four frames follow the deployment. The other scenarios use the same campaign in separate disposable profiles.

| Review point | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Release 1 · detail with mission filter and manual clock | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/desktop-entry.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/phone-entry.png) |
| Release 1 · direct Duna result | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/desktop-direct.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/phone-direct.png) |
| Release 3 · exact time, loadouts and assumptions | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/desktop-rollover.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/phone-rollover.png) |
| Release 3 · same detail after Back | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/desktop-return.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/phone-return.png) |
| Eve chain · Path | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/desktop-relay.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/phone-relay.png) |
| Eve chain · System after selecting hop 2 | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/desktop-system.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/phone-system.png) |
| Kerbol blocks the direct link | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/desktop-blocked.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/phone-blocked.png) |
| Deployment only · attach Signals to this mission | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/desktop-missing.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/phone-missing.png) |
| Saved event changed · result withdrawn | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/desktop-stale.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/f9a50adb5f4d629a40f29e96f643854dbae945a0/docs/assets/pr19e/phone-stale.png) |

The gallery run saves the entry, direct link, return, relay, System, blocked, missing and stale pairs. To reproduce the additional rollover pair, open the third dated release, expand **Exact time & assumptions** and scroll the disclosure to the bottom of the view before using Back.

## What the inspector owns

| Input or action | Authoritative source | Boundary |
| --- | --- | --- |
| Event | [Timeline detail](../../src/timeline/Workspace.tsx) passes the mission and event IDs from the saved record. | Shared detail from chart, Agenda and Checklist. No chart-menu change. A draft has only its existing save/cancel flow. Schedule an undated item first. |
| Point in time | Exact finite start in campaign calendar, checked by `utToGameDate`. | Zero, fractions, supported negative Earth dates and rollover work. Preparation, duration, status, completion, title, source and intervention have no effect. No graph sampling, interpolation or clamping. |
| Plan | `campaigns.load` validates the whole campaign, then [evaluateEvent](../../src/inspection/evaluate.ts) detaches the owning mission’s copy and system before awaiting verification. | `inspectSystem` validates planning versions 1–3, calendar, body evidence, planning and reference fingerprints and installed/embedded custom data. Missing Signals points to **Attached plans** on this mission. No fallback to a different mission, named source or selected system. |
| Active radio | [Effective radio settings](../../src/planning/radioConfiguration.ts), endpoint role, power resolver and [shared route projection](../../src/planning/signalRoute.ts). | The attached profile supplies DSN extensions, arrays, eligible antennas, directional relay loadouts, range and Kerbalism damping, speed and minimum rate. Sparse identities stay associated with their original hardware. |
| Orbit and route | The saved planetary model, overrides, placed orbits and relay order. | Only the evaluation UT changes. The saved date, window, authored epoch and anomaly stay intact. No deployment inputs, live UT, clock, game discovery, new links or automatic completion. |
| Exploration | [Temporary result](../../src/inspection/Result.tsx) and [map](../../src/inspection/Map.tsx) own the hop, body selection and two camera states. | Fit and reset are local. Map gestures never call the point adapter. No time graph, animation, route editing, placement, import, save or share. Body navigation context is null here. |
| Return | [InspectionDialog](../../src/timeline/InspectionDialog.tsx) consumes a same-URL history entry. | The original Timeline remains mounted with its filters, selection, pages, panel, scroll, rail, chart, manual clock, preparation and in-session route pairings. A verified foreign campaign generation uses normal Timeline reload rules. |

### Supported and unavailable results

| Configuration | What the player sees |
| --- | --- |
| Dated actual orbits, direct or via bodies | `calculateOrbitalSignal` or `prepareOrbitalPath` at the saved start. The adapter rejects an implicit circular fallback. |
| Explicit dated circular reference | Approximate positions are labeled. Placed orbital relays require actual orbits in the supported stellar region. The existing codec and region checks reject unsupported parents and systems. |
| Forced, best and automatic routing | `evaluateInspectedPath` selects the point and its active edges. A failed forced chain shows its attempted hops even with a usable direct link. Best can choose direct. Automatic can skip nodes. Missing candidate geometry stays distinct from a disconnected network. |
| Science | Known Kerbalism rates use the production bottleneck policy. If a usable alternative lacks a rate, the selection falls back to signal. A missing rate reads **Unknown**. Genuine zero survives. Weakest signal and rate bottleneck can be different hops. |
| Obstruction and uncertainty | Named blocker, out of range, marginal or local visibility unknown. Unchecked obstruction context carries a warning. A body-center estimate cannot establish a vessel’s local horizon. A successful model is no proof of in-game connectivity. |
| Phase, manual distance or manual radii | These do not describe the event instant. Author a dated plan and explicitly update the attachment. No envelope is substituted. |
| Incomplete ephemeris, missing body, invalid UT | No invented position. Correct the date or author the missing orbital data and attach again. Missing alternative edges can coexist with a verified direct result. |
| Missing system, mismatched evidence or unsupported version | Restore the original compatible installation or open in a compatible client. Nothing installs automatically. The repository can reject a malformed record as damaged before the more specific endpoint diagnostic runs. Preserve the backup for recovery. |
| Storage unavailable, blocked or interrupted | The estimate disappears. Check browser access, close a competing tab if indicated, and retry or return. A failed verification cannot authorize a different point. |

## Numerical checks

[Adapter tests](../../src/inspection/evaluate.test.ts) capture real plans, compare individual legs against separately configured point calculations and check raw results before formatting. [Browser parity](../../e2e/event-signals.spec.ts) opens ordinary Signals in a second disposable profile, loads the appropriate working inputs and enters the same UT using **Enter date → Apply date**. Direct and ordered results matched the inspector’s displayed percentages and every plotted endpoint’s 3D coordinates. The two historical Eve fixtures have different inputs.

| Stock case at UT 9201000.5 s | Verified result | Comparison |
| --- | --- | --- |
| Duna B, 100 G → Kerbin A, 250 G | 10,861,334,999.993963 m, 98.64920586706849%, modeled available | **10.861 Gm**, **98.65%**. The saved date was UT 0. |
| Duna → Eve RA-100 → Kerbin, forced | 84.19436079045398% | Same direct baseline, 98.65%. Best chooses direct. |
| Eve with 90° override → Moho RA-100 → Duna RA-15 → Kerbin DSN 3 | 25.4109290586%, forced. Moho → Duna is weakest. | Direct 94.4650600655%. Reversing order and direction with equivalent power preserves the modeled strength. |
| Placed relays, blocked direct, tied alternatives | 71.1889330676% via the same sparse identity in either storage order | Direct 0%, blocked by Kerbol. Separate propagation test compares position against the saved epoch of −29 s. |
| Kerbalism, forced via Eve, custom 100 G and 8,000 bit/s, exponent 2 | 10,949.93963854327 bit/s, displayed **1.369 kB/s** | Hop 1 weakest, hop 2 rate bottleneck. A blocked link gives **0 B/s**. |
| Other systems and times | OPM Sarnus → Kerbin with extended DSN 4 ×0.75 gives 68.0448505068%. RSS Mars → Earth at −0.5 s gives 58.4988582364%. | Combined OPM/Kcalbeloh Duna direct gives **98.65%** with Stock active. A synthetic installed custom pack needs its authored dated ephemeris. |

### Three release instants

The real 19D staged and committed examples use a lower carrier with a 4,923.046383054265 s interval. Removing release 1 from the selection **before scheduling** preserves the other two exact values. In both tests the orbital engine receives each stored number directly. The header uses a short approximate label for long fractions, keeping the original calendar day. The disclosure preserves the full date and UT.

| Release | Saved UT in seconds | Kerbin calendar | Direct distance in m | Strength |
| --- | ---: | --- | ---: | ---: |
| 1 | 9201000.5 | Y1 D426 05:50:00.5 | 10861334999.993963 | 98.64920586706849% |
| 2 | 9205923.546383055 | Y2 D1 01:12:03.546383055 | 10879681734.037277 | 98.64474842597827% |
| 3 | 9210846.592766108 | Y2 D1 02:34:06.592766108 | 10898042107.199963 | 98.64028069669877% |

## Revalidation and return

- [Entry](../../src/app/navigation.ts) adds only a route index and inspection flag. No event ID, date, name, plan or coordinates enter a link, analytics or a new storage key. Back dismisses. Escape and the return button request that same Back step. Forward or reload expires the review with an explanation. A reload has no session, camera, filter, pairing or open detail to reconstruct.
- [Session checks](../../src/inspection/session.ts) compare campaign ID, local token, revisions, system identity, owner membership, event ID and time, and attachment ID/revision. A local token change also catches delete/restore of an identical backup. A foreign edit to another event gets a neutral campaign notice. An original named-source edit has no bearing on the copy.
- The mounted dialog owns `observeCampaigns` during inspection. Broadcast, custom pack storage changes, focus, visibility recovery and page restoration prompt fresh reads. A matching result keeps its camera. An error withdraws the result until explicit **Retry**. A generation gate rejects late loads or errors. A second slot check and the installed-pack guard precede display. There is no polling or cross-store transaction.
- [Dismissal](../../src/inspection/target.ts) checks the slot once more before uncovering the event, independent of broadcasts or an unfinished solver. Missing, changed or unverifiable targets return to the view controls. Timeline resumes its own verified read and normal stale-record review. A deliberate successful retry can adopt the newly validated record. Local generation changes can reset clocks and invalidate old route pairings under existing 18B/19C rules.
- In ordinary Signals, [the leave guard](../../src/components/signals/useSignalLeaveGuard.ts) protects pending date text, playback, antenna dialogs and editable placements on workspace navigation. Finish, cancel or pause first. The existing 18F point popup warns that switching tabs closes it. **Continue to editor** preserves editable coordinates across blur. A pending point also blocks Back into Timeline. The existing raw menu still dismisses on blur and outside press.
- The ordinary editor unmounts on a deliberate workspace change. Its transient selection, zoom, graph and cursor are not restored by this feature. A rejected departure retained the Eve hop, zoom, 30-day window, cursor and partial `12e-` input. Inspection never mounts or swaps in a working editor. It has no reason to serialize or subsequently restore an editor.

## Storage evidence

[Observers and independent readers](../../e2e/fixtures/eventSignals.ts) start after synthetic setup. They intercept IndexedDB object-store and cursor writes, database deletion, Web Storage mutation and BroadcastChannel sends, even if a transaction would abort. Separate readers compare the raw campaign row including its backup JSON and token, working and named records, and local/session preferences. No real user profile was opened.

| Exercise | Before → after | Inspection writes or sends |
| --- | --- | ---: |
| Open, explore, switch views, inspect hop, fit, reset, close and reopen | Identical stored copies, working Eve, names, preferences and backup bytes. Fresh camera on reopen. | 0 |
| Full and partial deployment batches | Three → three or two → two milestones after scheduling. Two endpoints → two. Saved UT 0 → 0. Manual reference and five-minute preparation preserved. | 0 |
| Scheduled checklist task | Ten pairings recognized after return, same chart range. Scheduling was a separate deliberate edit. | 0 |
| Named direct source changed and deleted | Attached result stays 98.65%. Only a separate 19B update rotates the revision and yields 25.41%, retaining deployment and association. | No save path in inspection. Source and attachment edits excluded. |
| Cross-tab edit, reschedule, replacement, removal, deletion or restore | Only the other tab's intended state survives. Silent deletion on Back cannot revive the event. | 0 |
| Invalid geometry, simulated blocked/denied/aborted reads, lost pack, late event A completion after switching to B | No stale result or camera restored. Successful recovery requires a fresh read. | 0 |

An initial custom test used the **same** installed pack for the working planner. Reinstalling that active pack in another tab caused one working-record put and one notification. Matched clean production and development controls reproduced both without opening inspection. The draft and campaign bytes matched. This is the existing `observeWorkingPlan` → `packsChanged` lifecycle. Repeating with unrelated Stock/Eve work and Atlas attached isolated the inspection and produced zero attempts. The study does not disable normal autosave or count an external mutation as an inspector save.

## Layout and accessibility

Applied Impeccable critique guidance and inspected the rendered production views. The action sits beside **Attached plans** only in the open detail. The fixed return control and event identity take priority over map area. The estimate and directional summary precede the map. Phone hop details and the exact numbers are below it. On a short screen the body scrolls under the return bar. Long names wrap. At 320 × 568 with 150% text and unusually long names, reaching the metrics takes a scroll. No text was shortened to fit.

A local layout probe covered long labels and a three-relay automatic network at 1440 × 900, 1280 × 720, 1920 × 1080, 390 × 844, 320 × 568, 568 × 320 and 390 × 370, plus 150% root text at the two portrait widths. All 18 samples had zero horizontal excess in the scroller and no intersecting visible SVG label rectangles. The direct and dense System samples showed three and six labels. The 390 × 844 map was 358 × 253 CSS pixels, with 44 px camera controls and 46 px hop rows. The large desktop map was 785 × 378. Phone **System** can compress multiple inner markers almost together. Zoom, **Path** and the full textual hop list are important there.

Availability uses text, colored and patterned links, and named blockers. The caption and two status colors give about 9.3, 10.4 and 10.7 to 1 contrast on the result surface. The dialog traps focus, labels the return action, announces verification, status and errors, and restores the trigger after unmount. Keyboard activation, Escape, history, right-click, touch emulation and focus indicators were exercised. Tests also cover a 640 × 320 landscape view, reduced motion and a shorter viewport. These are Chromium simulations. No physical device, real soft keyboard, screen reader, Safari, Firefox or native Back gesture was tested. No other local browser engine was installed.

## Local production measurements

All durations below are **median / p95 in milliseconds**, nearest-rank p95. Each row has five first opens in fresh contexts and twenty warm samples, four more per context. First use includes any outstanding lazy loads and browser work. The machine stays warm. The fixture measures browser response, without human decision time. At n=5 the p95 is simply the slowest sample.

[The point benchmark](../../e2e/event-signals-measure.mjs) uses loopback production assets at 1440 × 900 with reduced motion. The event detail is already open. The timer starts in the page at synthetic activation. Useful means the first frame with the numeric result. Stable is cumulative from activation until a positioned SVG and its dimensions agree across successive frames. This approximates paint readiness without measuring the physical display. System and second-hop changes wait for the corresponding rendered selection. Return includes Back, a fresh durable slot read, removal of the dialog and restored focus.

| Fixture | Use | Useful | Stable map | System | Hop 2 | Return |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Stock direct | First | 85.5 / 131.2 | 104.1 / 143.8 | 16.7 / 18.6 | — | 33.4 / 33.6 |
| Stock direct | Warm | 35 / 36.4 | 66.6 / 84.7 | 16.8 / 37.6 | — | 33.35 / 34.1 |
| Forced Eve chain | First | 87.4 / 111.7 | 101.3 / 128.1 | 16.8 / 17.7 | 16.9 / 24 | 33.4 / 73.3 |
| Forced Eve chain | Warm | 36.4 / 40.4 | 66.9 / 86.5 | 16.8 / 17.2 | 16.6 / 16.7 | 33.3 / 33.5 |
| Automatic · 3 placed | First | 98.4 / 103.1 | 118.1 / 134.4 | 16.8 / 19.7 | — | 33.3 / 33.5 |
| Automatic · 3 placed | Warm | 35.75 / 39 | 66.85 / 96.4 | 16.8 / 17 | — | 33.4 / 35.2 |
| OPM/Kcalbeloh | First | 97 / 119.8 | 116.9 / 133.6 | 16.8 / 16.8 | — | 33.4 / 48 |
| OPM/Kcalbeloh | Warm | 35.35 / 56.6 | 66.85 / 107.1 | 16.8 / 22.6 | — | 33.4 / 34.8 |
| Atlas custom | First | 217.6 / 222.3 | 235.7 / 240.8 | 16.9 / 16.9 | — | 92.1 / 128 |
| Atlas custom | Warm | 177.95 / 223 | 209 / 252.7 | 16.7 / 16.8 | — | 84.8 / 92 |
| Near 2 MiB | First | 118.5 / 164.4 | 139.2 / 174.8 | 16.8 / 18.9 | — | 80.7 / 183.9 |
| Near 2 MiB | Warm | 67.9 / 136.4 | 98.65 / 176.9 | 16.8 / 17 | — | 51 / 89.8 |

### Isolated validation and derivation

A separate in-memory Vite bundle invokes the production `evaluateEvent` on a validated fixture document before app navigation. It includes decoding and system checks, the solve and scene construction. It excludes the campaign read, UI imports and render. Wall time uses the browser clock. CPU uses Chromium’s main thread `ThreadTime` delta around that call, including driver instrumentation on that thread and excluding other processes and worker CPU. These measures are independent of the UI timings. Bytes are compact UTF-8. Padding in Atlas assumptions and near-limit notes is synthetic.

| Fixture | Events | Plan B | Backup B | First wall | Warm wall | First CPU | Warm CPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock direct | 17 | 3,920 | 11,703 | 14.5 / 19.8 | 2.6 / 3.5 | 16.31 / 16.43 | 3.17 / 4.14 |
| Forced Eve chain | 17 | 5,001 | 12,784 | 17.5 / 26.3 | 2.75 / 4.6 | 16.56 / 19.07 | 3.37 / 4.08 |
| Automatic · 3 placed | 17 | 4,762 | 12,545 | 21.3 / 26.1 | 3.85 / 5.5 | 21.47 / 24.53 | 4.42 / 7.26 |
| OPM/Kcalbeloh | 17 | 2,021 | 16,240 | 25.1 / 28.1 | 6.4 / 11.6 | 25.13 / 28.36 | 7 / 11.95 |
| Atlas custom | 17 | 513,057 | 520,838 | 82.9 / 94.7 | 61.95 / 138.3 | 82.08 / 94.88 | 63.75 / 146.79 |
| Near 2 MiB | 1985 | 3,920 | 2,091,204 | 11.7 / 12.6 | 2.6 / 3.4 | 12.23 / 13.15 | 2.91 / 3.83 |

Across 150 opens in 30 contexts, tracked write/send attempts and active map resize observers after closing were zero. Before and after each five-open sequence the same global focus, visibility, pageshow, history, storage, scroll and resize listener counts were observed. The check covers these subscriptions and observers only.

### Matched controls

Runs alternated base and candidate order. The ordinary Signals step required a changed point time and marker position. Review timings end at an enabled submit action, before saving. Timeline switches use the existing two-frame outcome checks at 1280 × 720. The campaign reader uses 18 and 2,000 events. The same 390 × 844 fixture shows six complete resting Agenda rows on both builds. The ordinary plot is 1024 × 270.47 CSS pixels on both.

| Operation | Base first | Candidate first | Base warm | Candidate warm |
| --- | ---: | ---: | ---: | ---: |
| Signals next point | 26.9 / 27.7 | 31.7 / 42.2 | 21.85 / 25.5 | 25.3 / 61.1 |
| Review three releases | 333.6 / 465.9 | 336.6 / 347 | 19.8 / 30.3 | 18.7 / 36.1 |
| Review ten route tasks | 335.9 / 338 | 336.7 / 366.7 | 21.55 / 27.6 | 20.65 / 37 |
| Network carrier toggle | 33.5 / 40.8 | 25.7 / 33.8 | 19.95 / 27.9 | 18.2 / 27 |
| 18 events · select | 34.3 / 38.2 | 34.4 / 34.6 | 33.3 / 35 | 33.3 / 33.5 |
| 18 events · close | 33.3 / 33.5 | 33.3 / 33.4 | 33.3 / 33.4 | 33.3 / 34 |
| 18 events · agenda | 33.4 / 33.4 | 33.4 / 35.8 | 33.3 / 33.6 | 33.3 / 33.5 |
| 18 events · timeline | 33.3 / 33.5 | 33.3 / 33.5 | 33.3 / 33.5 | 33.3 / 33.6 |
| 2000 events · select | 35.8 / 50.1 | 35.1 / 37.5 | 33.3 / 33.5 | 33.3 / 33.5 |
| 2000 events · close | 33.3 / 33.4 | 33.4 / 33.6 | 33.3 / 33.6 | 33.3 / 33.5 |
| 2000 events · agenda | 33.4 / 83.6 | 37 / 80.8 | 35.25 / 41.8 | 34.1 / 38 |
| 2000 events · timeline | 33.4 / 33.5 | 33.2 / 33.4 | 33.3 / 33.6 | 33.3 / 33.5 |

### JavaScript requests

The reader counts each JavaScript response once and gzips each body separately. Timeline and Attached plans figures are incremental in the same navigation after Mission. Inspection is a separate first open from Timeline event detail. No study, fixture, working editor or graph is needed to render the inspection.

| Surface | Base files / gzip B | Candidate files / gzip B |
| --- | ---: | ---: |
| Mission | 13 / 352,604 | 16 / 353,595 |
| Timeline | 4 / 35,553 | 4 / 39,727 |
| Plans | 2 / 9,017 | 2 / 9,020 |
| Inspect Signals | — | 10 / 27,852 |

Mission grew by 991 gzip bytes and three requests. The split now includes separate shared Entry, body-action and back-arrow chunks. Timeline adds 4,174 gzip bytes over its previous increment with the same request count. Neither phase requested the point adapter, inspection result, orbit map or ordinary Signals editor. The lazy first inspection cost 27,852 gzip bytes across ten JavaScript responses. The initial Mission size increase deserves review on a high-latency device.

The 3,920-byte direct plan opened in 35 ms warm at the median. Atlas was the slowest, around 178 ms, including revalidation of the large installed and embedded inputs. The near-limit campaign was slower to open and return from even though the direct derivation stayed around 3 ms. This is consistent with the cost of reading and validating a much larger backup. The three-placed-relay timing fixture selects direct. The forced Eve chain supplies the second-hop timing. The separate blocked-direct numerical fixture proves that the automatic choice can use a nonadjacent relay.

The ordinary Signals step had a 61.1 ms warm p95 in the first candidate run. A separate repeat of the **compare** group (five fresh contexts and twenty warm samples per build) gave base 26.8 / 32.1 first and 23.5 / 27.2 warm, candidate 31.8 / 51.2 first and 24.7 / 33.4 warm. Release review in that repeat was 333.5 / 341.3 first and 19 / 32.8 warm on base, 333.4 / 334.6 and 18.65 / 33 on candidate. The extreme warm point tail varied. A roughly 5 ms higher first median for Signals persisted. This path uses the ordinary planner and shared scene code, with no event solver or campaign read. These samples cannot isolate the cause. Profile that path in 19F. Dense Agenda warm switching and route and release review medians were close in these runs.

## Validation and reproduction

**Source.** Git verified the development squash `5856f78b06b356e8ea05281fc4413e1d7cfedf67`, parent `7a2b97c3963e25926f0055b12b346cf51ae9c93b`, against reviewed #147 head `821ebcc3350834f2011a9d69f7e1c4f656c060f3`. Both have tree `747a22be91bcd5d717f8764999ad2a3b6c69815f`. The unique warning footer is present. Production source and tests at [1405f98](https://github.com/AntonioToni/ksp-deltav/tree/1405f987dd32052d4eddfead31dd50ef62bf10e9) were followed only by documentation and review evidence.

**Environment.** The original clean checkout on `work` at `ad0fe3d` had obsolete dependencies and dist. One registered worktree initially, about 30 GiB available, 2,095,741 available inodes. Used one isolated checkout, Linux, a four-CPU quota and 16 GiB limit, Node 24.19.0, npm 11.9.0, a locked 317-package install and Chromium 154.0.8037.57. The clean and candidate Cloudflare builds produced 190 and 200 files. Neither used the old checkout’s output. No dependency, route, CI, backup, live integration or deployment changes.

| Local validation | Result |
| --- | --- |
| Focused | 110/110 across seven point/domain files, then 37/37 across four overlapping files including session checks. Separate counts. |
| Vitest | 2,291/2,291 in 114 files on the final production source. |
| Static and build | ESLint, strict app and tooling TypeScript plus separate strict checks of the five new browser specs passed. Local production build passed with the existing large-chunk advisory. |
| Deployment policy | 61 Node and 25 Python tests passed locally. No remote checks, jobs or deployments accessed. |
| New Chromium journeys | All 58 passed on development (2.9 min) and all 58 on local production (2.8 min). Each includes 29 desktop and 29 mobile. |
| Unchanged production coverage | 90/90 across 17 files, both profiles (4.0 min). Includes campaign persistence, 19B–D, #147’s two-warning chain, Timeline navigation and chart, Signals direct and orbital paths, radio, graph, playback, contextual actions, spatial placement, Body Library, saved plans and sharing. |
| Repeatability | 28/28 in 54.1 seconds. Twice per profile for reschedule, silent deletion, identical restore, late completion, paged return, Back/Forward and independent cameras. |
| Documentation | Four GFM documents rendered. Local targets, pinned PNGs against Git, dimensions, distinct bytes and whitespace checked. Production output scanned for test hooks, gallery paths and study strings. |

Browser numbers are test-runner wall times. Local production used Wrangler on loopback. Acceptance kept normal assertions, limits and failure traces, two workers and zero retries. The repeats were deliberate new trials. The unchanged set was targeted, with no full shard sweep. IDB and history were real. The blocked-open callback, denial, aborted read, delayed digest and suppressed broadcasts were injected faults. Physical disk failure and device suspension were not simulated.

### Failures and corrections

- The first adapter run passed 10 of 13. Corrected missing preparation in the release fixture, frame-relative coordinates including signed zero and the expectation for an absent field. The expanded adapter run passed 110 tests across seven files including 15 new cases. Early TypeScript iterations exposed optional region data, a network narrowing error and a read-only test fingerprint assignment. The tests now construct changed evidence without assigning into the read-only identity.
- The clean-base guard probes failed all four date and placement checks on the two profiles. They passed on development after the guard. A combined run passed 17/18 including all 14 unchanged controls. The mobile combined date/playback journey exceeded 30 seconds during parallel debug work. It became two independent tests retaining their assertions, plus watched inspection following pause.
- The first Duna run passed 12/14. A same-time chart marker opens a group picker. After using it, the mobile case still needed to return to Agenda to reach **Attached plans**. The second focused run passed 11/12. The corrected journey verifies ten pairings.
- The initial storage run passed 18/20. Changed the test to require the actual repository message for a mismatched installation. The next run passed 6/8 and exposed the active-pack control described above. After separating the working and attached systems, all six targeted custom, modded and late-result cases passed. A successful recheck after an error now waits for deliberate **Retry**.
- A 54-case development run passed before the additional silent-deletion and blocked-read regressions. Back without broadcasts left a deleted event underneath the stale warning on both profiles. Both failed on the earlier candidate, and both focus/blocked checks passed. The new final read fixed deletion. All four passed on development.
- The expanded development run then passed 57/58. A scrolled desktop return missed focus because a frame could arrive before React removed the dialog. Restoration now starts after commit, with cancellation on unmount or rapid re-entry. All 12 focused repeated runs for deletion, delayed completion and scroll passed. These were diagnostic runs, separate from final acceptance.

### Commands

Use Node 24 and the locked install in an isolated checkout. Capture the base output first from the verified squash in a clean checkout. Use a fresh scratch directory for the candidate and separate output folders. Chromium is the installed system binary. Project defaults select desktop and Pixel 7 emulation, two workers and retained traces on failure.

```bash
npm ci --no-fund --no-audit
npm test
npm run lint
node_modules/.bin/tsc --noEmit -p tsconfig.app.json
node_modules/.bin/tsc --noEmit -p tsconfig.node.json
node_modules/.bin/tsc --noEmit --target es2023 --module esnext --moduleResolution bundler --strict --skipLibCheck --types node,vite/client --lib es2023,dom,dom.iterable --allowImportingTsExtensions --ignoreConfig e2e/event-signals*.spec.ts
npm run test:deployment
VITE_DEPLOY_TARGET=cloudflare npm run build
git diff --check 5856f78b06b356e8ea05281fc4413e1d7cfedf67
s=$(mktemp -d)
node_modules/.bin/playwright test --retries=0 --output=$s/dev-all e2e/event-signals*.spec.ts
EVENT_GALLERY=$s/gallery VITE_DEPLOY_TARGET=cloudflare node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 --output=$s/prod e2e/event-signals*.spec.ts
VITE_DEPLOY_TARGET=cloudflare node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 --output=$s/controls e2e/{timeline-chart,timeline-navigation,deployment-releases-controls,deployment-releases,campaign-persistence,attached-plans,attachment-signals,route-checklists,signals-workspace,signal-path,orbital-relays,kerbalism-radio-profiles,context-signals,spatial-placement,body-library,saved-plans,plan-sharing}.spec.ts --grep 'round-trips two|post-commit invalidation|renaming and deleting a named source|Duna keeps one|Timeline requires explicit|copies the precise|keeps unapplied|blocks a partial working|attach from Mission|preserve edited Mun|reviewed Duna deployment|one undated milestone|footer counts each|date and preparation errors|declining Back twice|Timeline prompts|crosses midnight|adds at a ruler tick|locating a precise event|opens at the dated map|preserves historical phase|links compact relay|retains the saved forced|selects a usable relay|actual blockage|enters an RSS date|wheel zoom cursor|configures a relay route|retains relay loadouts|unknown custom science|creates and edits independent|uses a positioned relay|inspects non-adjacent|shares radio selection|rapid System retargeting|Path picker inspects|reverses authored|rapid spatial|System pick agrees|rejects a stale transform|leaves modified clicks|separates disclosure|protects named saves|shares only selected inputs|shares the saved revision'
VITE_DEPLOY_TARGET=cloudflare node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 --output=$s/repeat e2e/event-signals*.spec.ts --repeat-each=2 -g 'silent deletion|tab change · restore|late verification|scrolled page|close, Back|two independent, disposable cameras|tab change · reschedule'
```

For timings, serve the saved base build and the candidate on loopback in separate terminals. The following commands take the absolute path of the clean output in `BASE_DIST`. Run the measurement scripts one at a time after the builds are ready.

```bash
node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort --outDir "$BASE_DIST"
node_modules/.bin/vite preview --host 127.0.0.1 --port 4219 --strictPort --bypass-lock
node e2e/event-signals-measure.mjs 4218 4219
node e2e/event-signals-measure.mjs 4218 4219 compare
node e2e/route-checklist-readers.mjs 4218 4219 timeline
node e2e/deployment-release-measure.mjs 4218 4219 compare
```

## Rollback and handoff

Revert the inspector, guard and shared projection changes together to restore the prior UI. No migration, deletion, flag or backup rewrite is necessary. A previously open session has no persistent payload. Existing campaigns, working plans, named plans and backup v1 retain their prior contracts.

For 19F, rehearse a full career on physical devices, including an alternate browser, screen reader and OS navigation. Check the cost of large custom captures and repeated revalidation before adding any reuse across checks. Never cache across owner generations or installation changes. The unresolved interaction is how early to signal an external change when notifications are unavailable. No 19F implementation, live clock, deployment inference or kRPC work is included here.
