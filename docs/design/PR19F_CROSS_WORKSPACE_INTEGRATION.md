# PR 19F · Cross-workspace mission planning

**Recommendation** · Close the connected-planning scope after maintainer review of the Duna journey. The key compromise is freshness. Another tab can change a campaign without notifying this tab. The player can now explicitly verify an estimate without losing their place. Keep physical-device and assistive-technology checks open. No live-clock work is included.

[Maintainer walkthrough](#four-minutes-in-red-horizon) · [Gallery](#production-gallery) · [Local acceptance](#local-acceptance) · [Reproduction](#reproduction)

Refs #91 and #112. [Ownership study](PR19A_CROSS_WORKSPACE.md) · [Attachments](PR19B_TIMELINE_PLANS.md) · [Checklist](PR19C_ROUTE_CHECKLISTS.md) · [Releases](PR19D_DEPLOYMENT_RELEASES.md) · [Event inspection](PR19E_EVENT_TIME_SIGNALS.md) · [Storage](PR17_CAMPAIGN_PERSISTENCE.md) · [Timeline](PR18B_TIMELINE.md)

## Four minutes in Red Horizon

Use a disposable Stock profile. The [connected career](../../e2e/career.spec.ts) supplies the historical planner inputs through real codecs on an isolated fixture page. All campaign operations after setup use normal controls. Each project keeps one page and one live broadcast observer across five serial phases. A separate profile checks the final import.

1. **0:00–0:40** Create Red Horizon and Duna Expedition. In Mission, open Maneuvers on a one-way route from Kerbin low orbit through Mun, Minmus and Mun low orbits to Duna low orbit. Reserve 10%. Choose **Add to Timeline**, select that campaign and mission, add the route alone and **Stay here**. Change the working route to Eve. The attachment still ends at Duna and has zero events.
2. **0:40–1:25** In Timeline open **Attached plans → Review route checklist**. Select just the two opposite 330 m/s legs, cancel, then add all ten once. Reopen to see zero additions. Schedule the first Mun visit for Y1 D5 00:00. Mark it completed, high priority, with the note “Crew A · verify fuel before Minmus”.
3. **1:25–2:10** From Deployment results, copy only the saved lower carrier. Set working altitude to 600 km. Try the working Eve Signals radio at twice the range. The review explains the conflict. Cancel. In Attached plans schedule three separations from Y1 D426 05:50:00.5. The first release lacks an attached Signals source.
4. **2:10–3:10** Update only Signals from Duna direct. Inspect the three starts in Agenda. Change Signals alone to Eve chain. Choose hop 2, pan, switch to System and open **Exact time & assumptions → Recheck**. Switch back to Path and use Back. Check the original event, camera before closing and working Eve configuration.
5. **3:10–4:00** Review removal, download the campaign backup, then confirm removal. The events survive. Restore into an empty profile. The attachment returns with all three sections. Review the route again. The ten events are present, but pairing now needs human confirmation.

## Production gallery

These paired captures use the existing Duna downlink detail fixture. The successful check uses Eve chain, with hop 2 selected in System. The changed-event example uses the direct plan. Both examples are synthetic. [Previous inspector](PR19E_EVENT_TIME_SIGNALS.md#production-gallery).

| Review point | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Recheck completed | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/66fe3816417f132248b2ce4c3661e095e4bab59b/docs/assets/pr19f/desktop-recheck.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/66fe3816417f132248b2ce4c3661e095e4bab59b/docs/assets/pr19f/phone-recheck.png) |
| Silent time change, result withdrawn | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/66fe3816417f132248b2ce4c3661e095e4bab59b/docs/assets/pr19f/desktop-stale-recheck.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/66fe3816417f132248b2ce4c3661e095e4bab59b/docs/assets/pr19f/phone-stale-recheck.png) |
| Back to the same event | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/66fe3816417f132248b2ce4c3661e095e4bab59b/docs/assets/pr19f/desktop-restored.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/66fe3816417f132248b2ce4c3661e095e4bab59b/docs/assets/pr19f/phone-restored.png) |

## Ownership and return matrix

This matrix records the entry points traced before editing and their final safeguards. A campaign write means one complete record committed and one change notification when that browser provides the channel. Reads, previews, rejected choices, cancellation and inspection have no save operation.

| Entry and owner | Source and freshness | Permitted publication | Return and stale behavior | Existing coverage in e2e |
| --- | --- | --- | --- | --- |
| Mission Maneuvers, Network deployment results, Signals Setup → [review](../../src/attachments/Review.tsx) | [Planning store](../../src/planning/store.ts) state or inspected named ID and revision, installed system, positive section selection | One attach or update on the chosen mission. No source mutation. | Stay, Cancel or Back keeps the planner. Explicit View checks the saved generation again. A changed receipt offers Review latest. | attached-plans, attachment-destinations, attachment-signals |
| Timeline → Attached plans | Campaign token and revision, mission revision, attachment ID and revision | Add, update, replace or remove once. Preserve all events. | Return to the receiving mission. A vanished destination needs a new choice. | attached-plans, campaign-persistence |
| [Checklist](../../src/checklist/Review.tsx) | Attached route, ordered engine steps, local pairing evidence and current owner | One reviewed event batch or zero for unchanged input | Cancel to attachment, View Checklist to reviewed rows. Lost lineage requires manual pairing. | route-checklists, navigation, scheduled and storage variants |
| [Releases](../../src/releases/Review.tsx) | Attached deployment, exact player anchor or undated choice, original release numbers | One selected batch. A new review of possible duplicates needs acknowledgement. | Agenda for dated releases or Checklist for undated. Stale input needs fresh review. | deployment-releases, controls and storage variants |
| [Timeline](../../src/timeline/Workspace.tsx) → event details and edits | Saved mission and event IDs, precise dates and revisions | One explicit edit. Manual reference and preparation remain session state. | Guard a pending draft on traversal. Refresh or reconcile on conflict. | timeline-navigation, timeline-chart, campaign-persistence |
| Saved event → [inspector](../../src/timeline/InspectionDialog.tsx) | Exact start and its owner's attached Signals, radio, calendar, system fingerprints and installed data | None, including Retry and Recheck | Return, Escape or Back to the same event. If obsolete, close the detail and offer the surviving view and campaign recovery. Forward and reload expire inspection. | event-signals, guards, controls, storage and return variants |
| [Backup](../../src/campaign/repository.ts) | Validated v1 bytes and unoccupied campaign and child identities | Export reads only. Confirmed import writes once into a free identity. | Reject collisions and changed installations. Recovery text is unverified. | campaign-persistence, route-checklists-storage |

## What changed

- **Recheck** lives inside Exact time & assumptions. The result describes the last verified event and copy. A short status announces checking and success. A synchronous guard rejects duplicate requests. A valid unchanged review keeps the mounted map, both cameras, selected hop, disclosure and scroll. No timer or live clock is involved.
- The [same reader](../../src/inspection/session.ts) serves open, manual verification and notification, focus, visibility and page restoration checks. It reloads the campaign, compares identities, re-evaluates the exact point and checks the durable slot and installation again. An error or changed source withdraws the estimate. Only an explicit **Retry** can adopt fresh input. A newer read, Back or teardown invalidates late callbacks. Return has its own check independent of a suspended calculation.
- The planner receipt used to send its old record to Timeline even after silent deletion or an identical restore. **View in Timeline** and the empty destination's **Open Timeline** now verify the campaign token and revision on activation. Busy state prevents double navigation. Back, close and retargeting invalidate pending reads. A reader can only establish freshness at verification time. Timeline checks again on mount.
- Base traces also showed deferred focus restoration overwriting a subsequent focus choice after both dialogs. The inspector and Attached plans now leave that control focused. Otherwise the surviving invoker or fallback receives focus after dismissal.
- The [shell](../../src/App.tsx) keeps its existing lazy workspace boundaries. No new route, history payload, URL data, persistent key, live integration, schema, dependency, timing rule or physics change.

A mission owns one independent combined copy. A section update keeps unselected sections exactly. Kept and incoming radio consumers must agree on their complete shared radio configuration. Switching to a compatible source or updating both together requires review. Explicit replacement and removal remain separate. The planning and campaign stores have separate transactions. A later source edit after the last source read cannot change the detached reviewed payload. The campaign transaction checks the expected slot and installed system before publishing. There is no cross-database lock.

The inspector can show the last verified point while a tab remains continuously focused without working notifications. Use Recheck after editing elsewhere. An unchanged result means the inputs verified at that check. A body-center model cannot establish local visibility or confirm real deployment.

## Numerical checks and publication

Independent oracle comparisons live in the [event tests](../../src/inspection/evaluate.test.ts), [release tests](../../src/campaign/releases.test.ts) and production journeys. The tables use seconds and metres. Rendering rounds percentages. No label was parsed to produce an input.

| Release | Saved UT | Kerbin calendar | Direct distance (m) | Engine → displayed |
| --- | ---: | --- | ---: | --- |
| 1 | 9201000.5 | Y1 D426 05:50:00.5 | 10861334999.993963 | 98.64920586706849% → 98.65% |
| 2 | 9205923.546383055 | Y2 D1 01:12:03.546383055 | 10879681734.037277 | 98.64474842597827% → 98.64% |
| 3 | 9210846.592766108 | Y2 D1 02:34:06.592766108 | 10898042107.199963 | 98.64028069669877% → 98.64% |

- Stock Duna, three satellites, 426.667 km, lower 2/3 and 10 km margin. The engine's 4923.046383054265 s carrier period multiplies each original zero-based offset. The first release is the player-entered separation. Omitting it leaves the other dates unchanged. An undated confirmation adds Checklist items without UT.
- **Separate #147 replay.** The merged fixture uses the same lower carrier with an empty schedule and long preparation, 5,000 s in the unit test and 84 minutes in the browser. Its interval is short relative to preparation. Row counts stay 1, 2, 1. The footer counts two distinct pairs, one without the last row, none without the middle, two after reselecting all and none undated. The separate hidden-event and duplicate cases use their own schedules.
- Direct transmission is Duna B, RA-100 at 100 G, to Kerbin A, DSN 3 at 250 G. The saved plan remains at UT 0 with no relay. Tests compare the exact point strength and both 3D positions against the ordinary orbital calculation and the rendered hop distances against the reference values. The separate forced Eve chain uses the 90° override, Moho RA-100 then Duna RA-15 and Kerbin DSN 3. At release 1 the weakest hop is Moho → Duna. Forced 25.4109290586% versus direct 94.4650600655%. Blockage, unavailable geometry and unknown local visibility remain distinct.
- One-way route costs in m/s are 860, 280, 330, 330, 280, 860, 930, 130, 250 and 360. The sum is 4,610 before reserve. No schedule follows from a budget. A separate [regeneration branch](../../e2e/route-checklists.spec.ts) changes the route, removes visit 2 and requires explicit pairing and consent to refresh evidence. It preserves conflicting manual work. Only a proven local chain of revisions carries pairing. V1 restore carries the events and evidence, without durable pairings.

The connected run counts completed campaign puts and campaign change broadcasts independently. Desktop and mobile start the counters after seeding. Real planner edits and their normal autosaves are outside the campaign counters.

| Verified boundary | Events | Combined attachments | Cumulative puts / sends |
| --- | ---: | ---: | ---: |
| Create campaign and mission | 0 | 0 | 2 / 2 |
| Attach Mission, edit working route, cancel two-task subset | 0 | 1 | 3 / 3 |
| Add ten unscheduled tasks, review unchanged | 10 | 1 | 4 / 4 |
| Complete first Mun arrival, UT 86400, high priority and note | 10 | 1 | 5 / 5 |
| Add deployment only, edit working altitude, reject incompatible radio | 10 | 1 | 6 / 6 |
| Confirm all three releases | 13 | 1 | 7 / 7 |
| Attach direct Signals, inspect all three | 13 | 1 | 8 / 8 |
| Update only Signals to Eve chain, Recheck and export | 13 | 1 | 9 / 9 |
| Remove attachment deliberately | 13 | 0 | 10 / 10 |

A free profile restored 13 events and one attachment in one additional campaign write. The working Eve settings and named records match before and after the Signals operations. Recheck instrumentation observes attempted IndexedDB and Web Storage writes and mutation sends, including on interruption and late delivery. There were zero observed attempts during inspection. Simulated failures hold delivery of a real read or inject an abort. A real second tab changes the owner. Its intended write is excluded from observer-tab totals.

## Rollback and recovery

The [reader probe](../../e2e/career-readers.mjs) swaps local production bundles behind one disposable origin. It checks the campaign generation across base → candidate → base → candidate, verifies which build exposes Recheck, reopens the forced route and compares each download byte for byte. It also imports the download through fresh candidate and base readers. The host checks, deferred focus safeguard and manual Recheck action have no data dependency. Each can be backed out in its own UI module. Keep passive validation and the original review and inspection paths. Removing the freshness safeguards would reintroduce the missed-notification window or focus race. Never clear a database to roll back.

No version or schema changes. One combined copy per mission, eight per campaign, 512 KiB per plan, 2 MiB per exported campaign, 100 missions, 500 events per mission, 2,000 events total. Byte limits are compact UTF-8. Browser quota is separate. A failed batch has no partial receipt. Retry only after resolving the error. After an interrupted browser session, reopen the campaign and inspect what committed before acting. A restore collision requires a free destination. An altered or absent custom system needs the exact original installation.

## Local production measurements

Linux Chromium 154.0.8037.57 with four quota CPUs and 16 GiB. Separate loopback builds on the same machine and path, one locked install, one workload at a time. No hosted results. Each cell gives **median / p95 in milliseconds**, five fresh contexts and twenty warm repetitions per row and build. A cold p95 here is the maximum of five. Treat large tails cautiously. Browser comparisons use matched instrumentation with reduced motion, synthetic DOM input and observable outcomes. They exclude driver startup. Acceptance runs separately with normal Playwright tracing.

### Matched controls

The matched controls alternate build order. Signals requires a changed time and marker position. Network requires a new carrier mode and interval. The review timers stop when submission is enabled. Agenda uses the existing two-frame check.

| Operation | Base first | 19F first | Base warm | 19F warm |
| --- | ---: | ---: | ---: | ---: |
| Signals next point | 46.9 / 55.8 | 31 / 35.8 | 32.75 / 91 | 26.45 / 39.7 |
| Network carrier toggle | 35 / 45.3 | 37.9 / 102.1 | 20.35 / 35.3 | 35.7 / 75.9 |
| Ten-task review | 349.8 / 370.1 | 346.1 / 350 | 40.3 / 63.9 | 32.35 / 36.4 |
| Three-release review | 336.3 / 356.3 | 334.1 / 351.8 | 20.75 / 33.5 | 19.3 / 33.3 |
| Agenda, 18 events | 42.7 / 73.2 | 36.7 / 58.4 | 33.8 / 47.7 | 33.3 / 36 |
| Agenda, 2,000 events | 36.1 / 48.2 | 41.6 / 65 | 39.9 / 53.7 | 39.85 / 50 |
| Timeline, 2,000 events | 33.3 / 33.4 | 33.4 / 33.5 | 33.3 / 36.4 | 33.3 / 35 |

Mission used 16 JavaScript responses in each build, 353,595 → 353,614 B gzip (+19). Timeline added four, 39,727 → 39,833 B (+106). Opening Attached plans added two, 9,020 → 9,167 B (+147). Each response was gzipped separately. No Timeline, inspection result or point engine request occurred at Mission startup. The workspace entry modules for Mission, Signals and Network, plus SignalOrbitMap and signalOrbitScene, matched after normalizing generated import hashes. Their raw hashes differ. Each build emitted 200 files.

The laptop plot measured 1024 × 270.46875 at 1280 × 720 with 18 and 2,000 events on both builds. Six complete rows remained at 390 × 844. A long-title keyboard probe across 1440 × 900, 1920 × 1080, 1280 × 720, 390 × 844, 320 × 568 at 100% and 150% root font, 568 × 320 and 390 × 355 at 125%, then back to desktop, found zero horizontal overflow in the dialog scroller. Recheck retained visible keyboard focus and a hit area at least 110 × 44 CSS px. The background was hidden to accessibility APIs in the DOM. At short heights the assumptions scroll below the persistent return control. Actual browser zoom, soft keyboards, safe-area insets and screen readers still need hardware checks.

### Investigating the 19E Signals and 19D Network observations

The first comparison favored the candidate on Signals but showed a slower warm Network toggle and a 102.1 ms first-use tail. A second diagnostic reversed which build ran first and alternated the order of the two workspaces. It used the same Stock deployment fixture, controls and frame conditions. A DevTools sample bracketed each interaction, including the frame before the input and the driver boundary. Thread, script and layout are renderer metric deltas. They overlap and include surrounding work, so can exceed the inner time to a matching frame.

| Operation | Base first | 19F first | Base warm | 19F warm |
| --- | ---: | ---: | ---: | ---: |
| Signals · frame | 33.5 / 39.1 | 31.5 / 52.4 | 24.35 / 28.7 | 24.95 / 58.2 |
| Signals · ThreadTime | 36.84 / 81.99 | 40.69 / 98.59 | 28.1 / 53.42 | 27.05 / 79.08 |
| Signals · ScriptDuration | 29.71 / 71.75 | 27.67 / 77.31 | 22.09 / 46.67 | 21.77 / 69.48 |
| Signals · LayoutDuration | 1.53 / 2.86 | 1.55 / 4.58 | 0.92 / 1.52 | 1.07 / 1.62 |
| Network · frame | 29.7 / 31.5 | 27.4 / 38.9 | 18.25 / 31.8 | 19.6 / 28 |
| Network · ThreadTime | 33.52 / 37.31 | 32.88 / 40.6 | 19.46 / 32.7 | 21.2 / 33.45 |
| Network · ScriptDuration | 26.44 / 27.69 | 23.23 / 35.31 | 15.1 / 28.62 | 16.03 / 24.43 |
| Network · LayoutDuration | 0.84 / 0.98 | 0.93 / 0.97 | 0.56 / 1.37 | 0.66 / 1.46 |

The earlier 26.8 → 31.8 ms first Signals shift was measured against the pre-inspection build. Here both builds include 19E. The repeat gave 33.5 → 31.5 ms, while warm p95 moved in opposite directions between runs. Network first median went from 35 → 37.9 ms to 29.7 → 27.4 ms in the repeat. Its earlier warm gap narrowed to 1.35 ms. The more expensive point samples include script work, while median renderer layout remained below 2 ms. The new receipt check only runs on explicit navigation, and Recheck is behind the inspector. No stable new delay was isolated. The variable tails merit device profiling. No speculative cache or engine change was made.

### Inspection and freshness

Separate first and repeated measurements on four profiles. Base ran first, then candidate. These figures include neither Playwright trace overhead nor driver startup. Useful means a populated strength at the first matching frame. Stable means the measured SVG geometry and markup matched across successive frames. Return requires dialog removal and focus restoration. Candidate rechecks after switching scope and selecting hop 2 when available. Derivation runs separately against the real point adapter on the synthetic page. CPU uses Chromium main-thread ThreadTime around derivation, excluding other processes. These timings cannot be subtracted to isolate React cost.

| Profile, build and sample | Useful | Stable map | Recheck | Return | Derive wall | Derive CPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| direct Base cold | 94.9 / 102.3 | 118.9 / 124.8 | — | 33.4 / 50.1 | 13.7 / 25.7 | 15.24 / 26.62 |
| direct Base warm | 35.45 / 36.8 | 66.7 / 67.1 | — | 33.4 / 33.5 | 2.55 / 3.4 | 3.16 / 4.36 |
| direct 19F cold | 104.2 / 116.6 | 117.7 / 142.2 | 33.5 / 34.6 | 33.3 / 33.4 | 12.9 / 16.3 | 14.48 / 18.19 |
| direct 19F warm | 35 / 37.5 | 66.7 / 70.2 | 18.55 / 34.5 | 33.3 / 33.4 | 2.7 / 3.4 | 3.18 / 4.64 |
| relay Base cold | 106.2 / 215.2 | 121.2 / 242.9 | — | 33.2 / 33.8 | 17.2 / 27.4 | 17.64 / 24.49 |
| relay Base warm | 36.45 / 52 | 66.8 / 86.5 | — | 33.4 / 33.5 | 3.25 / 4.8 | 3.68 / 5.34 |
| relay 19F cold | 107.3 / 126.5 | 127.8 / 218.2 | 33.3 / 33.5 | 33.4 / 84.5 | 18.8 / 26.3 | 19.61 / 24.84 |
| relay 19F warm | 35.7 / 40.2 | 67.6 / 85.8 | 33.15 / 46.4 | 33.35 / 45.4 | 3.5 / 5.7 | 4.19 / 6.83 |
| custom Base cold | 243.2 / 310.5 | 252.5 / 320.1 | — | 112.9 / 165.5 | 91.5 / 149.5 | 91.61 / 149.3 |
| custom Base warm | 194.1 / 284.5 | 222.15 / 314.8 | — | 94.65 / 132.4 | 67 / 112.5 | 68.4 / 112.33 |
| custom 19F cold | 247.1 / 310.2 | 257.3 / 319 | 189.2 / 204.6 | 100.6 / 112.3 | 92.4 / 105.2 | 92.64 / 105.54 |
| custom 19F warm | 184.5 / 256.1 | 223.3 / 288.8 | 182.5 / 249.9 | 102.2 / 136.4 | 65.9 / 137 | 66.7 / 142.01 |
| near Base cold | 141.8 / 174.8 | 155.1 / 184.2 | — | 80.1 / 100.8 | 12.3 / 14 | 12.92 / 13.2 |
| near Base warm | 75.95 / 135.5 | 103.4 / 165.4 | — | 53.1 / 86.5 | 3 / 4.2 | 3.4 / 4.74 |
| near 19F cold | 147.8 / 208.3 | 167.7 / 225.8 | 88 / 106.5 | 65.8 / 72.8 | 13.8 / 14.6 | 13.42 / 15.4 |
| near 19F warm | 68.95 / 105.7 | 100.25 / 132 | 53.75 / 82.9 | 55.3 / 84.5 | 2.7 / 4 | 3.08 / 4.37 |

Direct, forced Eve chain and Atlas each have 17 events. Respective plan / campaign bytes are 3,920 / 11,703, 5,001 / 12,784 and 513,057 / 520,838. Near-limit uses 1,985 events and 3,920 / 2,091,204 bytes. Large assumption strings and notes are synthetic. Stock first open went from 94.9 to 104.2 ms, with warm median 35.45 → 35 ms. The Atlas warm open of 184.5 ms compares with 194.1 here on base and about 178 in the 19E record. The Atlas adapter revalidates the installed and embedded custom system. Preserving that check avoids sharing derived results across installations.

Inspection added ten lazy JS responses in either build, 27,852 → 28,017 gzip bytes. Across 100 opens on each build the write and send observers reported zero attempts, no residual map resize observers and unchanged tracked window, document and visual viewport listener counts over each five-open sequence.

A separate Chromium probe sampled a single forced-route page before opening and after every five open → Recheck → return cycles, with DevTools garbage collection at each checkpoint. The two campaign and working-plan channels stayed constant, intervals stayed at zero, no inspection dialog or resize observer survived, and no mutation was attempted. Global renderer listener count rose from 256 to 399 on first use, then stayed 399 from 5 through 20 cycles. DOM nodes rose from 796 to 811 and likewise stayed flat. Collected heap grew from 7.62 MB to 9.87 at 5 and 10.43 at 20. These observations cannot rule out small retained allocations. No application calculation cache or background polling was added. The delayed-read tests exercise obsolete work directly.

### Release scheduling

The [19D runner](../../e2e/deployment-release-measure.mjs) measures the candidate against the historical fixtures. Cold submit saves the first batch. Each of four later submissions requires a separate duplicate acknowledgement. Every cycle checks three exact saved starts and one completed put. Receipt spans input to a visible durable result. Transaction is the browser's read/write segment within that interval.

| Profile and sample | Selection toggle | Three-release receipt | Transaction |
| --- | ---: | ---: | ---: |
| ordinary cold | 16.8 / 17.1 | 36 / 39.7 | 3.4 / 3.7 |
| ordinary warm | 16.85 / 17.3 | 30.95 / 41.3 | 2.1 / 4.9 |
| dense cold | 18.8 / 25.2 | 106.5 / 124.5 | 33.8 / 45.1 |
| dense warm | 17.3 / 25.4 | 92.6 / 155.3 | 29.65 / 49.1 |
| custom cold | 18.2 / 26.1 | 220.4 / 249.4 | 27.4 / 36.2 |
| custom warm | 18.8 / 27.4 | 238.35 / 330.3 | 36.7 / 52.3 |
| near cold | 30.3 / 36.8 | 198.2 / 213.1 | 50.9 / 62.4 |
| near warm | 27.75 / 62.4 | 180.25 / 289.1 | 49.15 / 73.6 |

Starting documents were 8,817, 459,223, 519,246 and 2,088,794 bytes respectively. Warm deployment derivation medians were 2.75, 2.4, 70.45 and 2.45 ms, including input and system checks. Groups of 100 raw calculations took 1.45, 1.1, 1.2 and 1.25 ms at warm median. Atlas's warm receipt was 238.35 ms versus the earlier 249.75 ms. The historical medians are context only. Avoid bypassing installation, byte limit or owner checks to shorten these operations.

### Isolated campaign validation

A separate fixture-page probe calls the production repository's `campaigns.load` on a real IndexedDB slot after synthetic setup. This includes decoding, identity and installation validation, without solving or rendering. First here means first measured load after seeding. Timings are independent of the UI runs.

| Document | First wall | Warm wall | First main-thread CPU | Warm main-thread CPU |
| --- | ---: | ---: | ---: | ---: |
| Direct | 5.1 / 8.6 | 3.75 / 5.1 | 5.08 / 8.72 | 3.36 / 4.77 |
| Atlas | 92 / 96.6 | 111.4 / 251.1 | 91.64 / 93.55 | 109.31 / 255.53 |
| Near 2 MiB | 20.5 / 38.8 | 22.15 / 41.3 | 17.91 / 37.24 | 19.72 / 36.01 |

The repeated renderer and load diagnostics used temporary local probes. For the former, seed the full release fixture from the existing Network runner, alternate build order each round and take five steps per view using the existing Signals and Network readiness conditions. For the latter, create five fresh contexts per profile with `seedInspection`, then time five sequential loads per context. Use Chromium Performance.getMetrics immediately outside each call. Separately, wrap setInterval, clearInterval and BroadcastChannel before app navigation for the lifetime probe, exercise twenty inspections with the same event, collect garbage and sample renderer counts every five returns. The checked-in browser assertions and timing scripts cover the core flows.

## Local acceptance

- **Verified base** · #148 squash `aceb16e6d398829a48a78b46d1a19034848d373e`, direct parent `5856f78b06b356e8ea05281fc4413e1d7cfedf67`. Its Git tree `2b4e8f749a66f9a0545ffb84d1fdfa7b8df62c90` matched reviewed head `2fbb46e87562f63c8915c035c80ef65628e3a5da`. No intervening commits at checkout. Verified inspector and distinct warning pairs in source.
- **Environment** · The original clean work checkout was at ad0fe3d with a v1.1.0 lockfile, installed dependencies and build. It stayed untouched. About 30 GiB free, 2,095,369 free inodes and one original worktree. Used one task worktree with the v1.3.0 lockfile on Node 24.19.0 and npm 11.9.0. No extra browser engines installed.
- **Tested source** · `b4028a5628ae9c87190657825dbe11f5e091f310`. Documentation and screenshots are separate. No workflow or deployment changes.

| Validation | Evidence |
| --- | --- |
| Vitest | Clean base 2,291 in 114 files. Focused 171 in 12. Final 2,292 in 114. |
| Static and build | ESLint passed and the final two edited files passed a focused lint check. Strict app and tooling TypeScript plus separate strict checks of the three browser specs passed. Local production builds passed with the existing large-chunk advisory. Local deployment policy tests passed, 61 Node and 25 Python. |
| New Chromium journeys | 36/36 development in 2.0 min and 36/36 local production in 1.1 min. Each includes 18 desktop and 18 mobile. Local production used the repository Playwright config against Wrangler in local mode. Two workers, zero acceptance retries, default time limits and retained failure traces. |
| Unchanged connected-workflow controls | 216/216 in 7.2 min across 18 specs covering the 19B–E flows, campaign persistence, and Timeline navigation. Includes manual pairing after loss of lineage, hidden conflicts, #147, failed transactions, dirty drafts, return after virtualized selection, changed installations, source deletion, canceled replacements and simultaneous stale writes with and without notifications. |
| Related controls | 70/70 in 2.7 min across 11 specs. Includes working and saved plans, sharing, Body Library and history, Network, Signals and placement, Timeline chart and editing. |
| Deliberate repeats | 32/32 in 56.8 s. Two more passes per profile of eight high-risk cases covering double activation, delayed read failure and success, Back during a pending trip, notification replacement, silent reschedule and deletion, rapid reopen and focus recovery. |
| Backup compatibility | Both career exports were 13,715 bytes. The desktop export passed all four same-profile reads plus two fresh-profile reads byte for byte. The original slot token stayed fixed within the retained profile. |
| Documentation | Three GFM documents rendered. Local paths, report anchors and six distinct revision-pinned PNGs checked against Git bytes and dimensions. Production output scanned for fixture strings, synthetic names and study paths. |

### First attempts and corrections

- Desktop and mobile both failed the new Recheck locator on the unchanged base. Four more regressions exposed obsolete receipt navigation after deletion or byte-identical restore. The base focus probe moved to Close event details or Checklist as soon as the dialog was removed. The following animation frame moved focus back on both viewport sizes. The final tests assert the later choice survives.
- The first continuous attempt exceeded 30 seconds in each project waiting for the Status selector. Replaced that test locator with the named combobox and split the work at verified storage boundaries in one serial suite. An early typecheck also required narrowing the altitude profile. The focused run passed ten phases. The first combined development run passed 34 cases. Two more cases cover the second focus return. All final new cases ran together.
- The first local production command exited before test collection because Wrangler could not create its default config directory. Setting XDG_CONFIG_HOME to the task's scratch folder allowed startup. No application, runner limit or assertion changed. The document checker initially treated Pandoc-generated code-line anchors as headings. It now resolves those against the rendered IDs.

## Reproduction

Use Node 24, npm and the locked install in a clean checkout. Use separate scratch storage. Never point these scripts at a user profile. The evidence used Linux Chromium at `/usr/bin/chromium`, the default two workers and retained traces on failure. Build the unchanged base first at the same path. Move only that newly built output into scratch, then apply the candidate commits. The commands below run the browser specs against local development and the normal local production server. The two static ports are separate local servers for measurements. Start them in separate terminals with the same scratch variable. Run heavy tasks sequentially.

```bash
s=$(mktemp -d)
export WRANGLER_SEND_METRICS=false XDG_CONFIG_HOME="$s/config" VITE_DEPLOY_TARGET=cloudflare
mkdir "$s/config" "$s/gallery" "$s/export"
npm ci --no-fund --no-audit
npm test
npm run build
mv dist "$s/base"
# Apply the candidate commits in the same checkout.
npm test
npm run lint
node_modules/.bin/tsc --noEmit -p tsconfig.app.json
node_modules/.bin/tsc --noEmit -p tsconfig.node.json
node_modules/.bin/tsc --noEmit --target es2023 --module esnext --moduleResolution bundler --strict --skipLibCheck --types node,vite/client --lib es2023,dom,dom.iterable --allowImportingTsExtensions --ignoreConfig e2e/{career,cross-workspace-return,event-recheck}.spec.ts
npm run build
npm run test:deployment
npm run test:e2e -- --workers=2 --retries=0 --output="$s/dev" e2e/{career,cross-workspace-return,event-recheck}.spec.ts

productionTest() {
  local name=$1
  shift
  node_modules/.bin/playwright test --config=playwright.production.config.ts --workers=2 --retries=0 --output="$s/$name" "$@"
}
CAREER_EXPORT="$s/export" EVENT_GALLERY="$s/gallery" productionTest integration e2e/{career,cross-workspace-return,event-recheck}.spec.ts
productionTest owners e2e/{attached-plans,attachment-*,campaign-persistence,route-checklists*,deployment-releases*,event-signals*,timeline-navigation}.spec.ts
productionTest neighbors e2e/{timeline-chart,timeline-editing,body-library,body-history,signals-workspace,saved-plans,working-plan,network-workspace,plan-sharing,context-signals,spatial-placement}.spec.ts --grep 'crosses midnight|adds at a ruler tick|locating a precise event|retargets an open context|keeps the first measured bar|changes to|Back and Forward traverse|leaves modified clicks|separates disclosure|opens at the dated map|links compact relay|retains the saved forced|selects a usable relay|actual blockage|enters an RSS date|wheel zoom cursor|compact views restore scroll|protects named saves|keeps unsaved changes|native revision transactions|keeps both tabs|persistently restores|loads incomplete calendar|StrictMode keeps|shares only selected inputs|shares the saved revision|rapid System retargeting|Path picker inspects|rapid spatial|System pick agrees|deployment|Deployment|retains the compact draft|shares the Stock constellation|keeps advanced fields|toggles the action cue|retains the page clock|keeps filters while'
productionTest repeat e2e/{cross-workspace-return,event-recheck,event-signals-return}.spec.ts --repeat-each=2 -g 'Back supersedes|newer attachment|Back during Recheck|one pending Recheck|newer focus choice|silent deletion|silent second tab change · reschedule'

# Separate local terminals
node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort --outDir "$s/base"
node_modules/.bin/vite preview --host 127.0.0.1 --port 4219 --strictPort --bypass-lock
# Measurement terminal
node e2e/career-readers.mjs "$s/export/career-desktop.json" 4218 4219
node e2e/event-signals-measure.mjs 4218 4219 compare
node e2e/deployment-release-measure.mjs 4218 4219 compare
node e2e/route-checklist-readers.mjs 4218 4219 timeline
node e2e/event-signals-measure.mjs 4219 4218 direct relay custom near
node e2e/event-signals-measure.mjs 4218 4219 direct relay custom near recheck
node e2e/deployment-release-measure.mjs 4218 4219 timing
git diff --check aceb16e..HEAD
pandoc -f gfm -t html5 docs/design/PR19F_CROSS_WORKSPACE_INTEGRATION.md -o "$s/report.html"
```

## Manual handoff

- **Windows Firefox** · Open a filtered, scrolled mission. Use only Tab, Enter, Escape, Back and Forward. Verify the review and the inspector close one layer at a time and focus follows an intervening choice. Try a pending read and a changed attachment.
- **iPhone Safari** · Try the Back gesture, rotate with assumptions open, zoom text, dismiss the keyboard after editing a date and re-enter from a long Agenda. Confirm reachable actions and safe-area clearance. Return from the background after a second device-local tab changed the campaign.
- **VoiceOver and NVDA** · Verify dialog naming, background isolation, the pending and success announcement, a stale alert and the return target after deleting an event. Exercise real assistive technology before claiming coverage.

**Suggested v2.0.0 release note** · Build a campaign mission from your route, deployment and Signals plans. Review a checklist, schedule relay releases and check communications at a saved event. Recheck after changes in another tab, then return to the same event. Each mission keeps its own copy.
