# PR 19D · Schedule deployment releases in Timeline

**Recommendation.** Keep scheduling a separate, one-time decision in **Attached plans**. A validated carrier gives a reliable interval for the estimate. Only the player can supply the first separation time. A second deployment can look just like an accidental repeat, so Timeline asks before adding likely duplicates and never rewrites an earlier batch.

Refs #91 and #112. [19A reference](pr19a-prototype/route/README.md#19d--anchor-the-first-release) · [19B attachment](PR19B_TIMELINE_PLANS.md) · [19C handoff](PR19C_ROUTE_CHECKLISTS.md#next-boundary) · [Timeline rules](PR18B_TIMELINE.md#exact-scheduling-decisions) · [Backup contract](PR17_CAMPAIGN_PERSISTENCE.md#portable-backup-and-recovery).

## Four minutes in Red Horizon

Use a disposable Stock campaign with **Duna Expedition** and **Mun Relay**. For the conflict example give Mun Relay a planned, 30-second antenna intervention at Y1 D426 05:48:00.5. The [automated journey](../../e2e/deployment-releases.spec.ts) also preserves a completed manual event, ten route tasks and a Signals section. All example plans, dates and notes are synthetic.

1. **0:00–0:50** In Network & Deployment choose Duna, three satellites, 426.667 km, lower carrier and 10 km margin. Under Deployment use **Add to Timeline**. Choose Red Horizon and Duna Expedition and copy only Network & Deployment. Change the working altitude to 600 km. No events have been added.
2. **0:50–1:40** In Timeline set preparation to five minutes. Filter to Duna Expedition. Open **Attached plans → Schedule releases**. The target still reads 426.667 km. With no date, offsets are relative. Uncheck release 1 to see what would go to Checklist.
3. **1:40–2:50** Select all. Choose **Set first release time** and enter year 1, day 426 and 05:55. Change the time to 05:50:00.5. The hidden antenna check now conflicts with preparation. Uncheck release 1 again. Inspect the two unchanged dates under **Exact times & assumptions**. Cancel and discard the choices.
4. **2:50–4:00** Reopen, enter the same precise first separation and choose **Add 3 releases**. **View Agenda** highlights the first addition. Reopen to see repeat warnings. Cancel, then inspect the route checklist. Existing pairings still refer to the same tasks. For the undated alternative, use a fresh mission and add only releases 2 and 3. Use **View Checklist → Schedule** to date one independently.

## Production gallery

Each link opens a full-size local production capture. The dialog scrolls independently of its footer.

| Review point | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Attached plans and independent route review | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-entry.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-entry.png) |
| First open with relative offsets | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-relative.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-relative.png) |
| Valid 05:55 entry without seconds | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-date.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-date.png) |
| Releases 2 and 3 only | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-partial.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-partial.png) |
| Five-minute preparation warning | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-conflict.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-conflict.png) |
| Year rollover and exact engine results | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-rollover.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-rollover.png) |
| Earlier batch after a manual rename and scheduling | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-duplicate.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-duplicate.png) |
| Two-satellite lower carrier | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-blocked.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-blocked.png) |
| Quota refusal with choices intact | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-recovery.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-recovery.png) |
| Receipt after durable save | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-success.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-success.png) |
| Agenda with the first addition selected | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-agenda.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-agenda.png) |
| Two unscheduled releases in Checklist | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/desktop-checklist.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-checklist.png) |

[320 × 568 · invalid partial time and a long mission name](https://github.com/AntonioToni/ksp-deltav/blob/be4b42767c5a3285cd7a59d676584a67e70904cb/docs/assets/pr19d/phone-narrow.png)

## Where the numbers come from

| Input | Authority and guard |
| --- | --- |
| Receiving mission | [Attached plans](../../src/attachments/Review.tsx) opens one lazy review for the chosen mission. A deployment alone works, including in an empty mission. With no deployment, Add plan or Update plan explains how to include it. Planner attachment and event publication always need separate decisions. |
| Planetary system | [inspectSystem](../../src/campaign/system.ts) returns the verified pack and the results of [validatePlanningSnapshot](../../src/planning/snapshots.ts). It checks calendar, identity, fingerprints, installed and embedded custom data and dependencies. Decoding reconstructs the profile map. Missing or incompatible inputs stop the review. |
| Body and radio | [deriveDeployment](../../src/releases/deployment.ts) resolves the exact attached body, selected profile and shared radio. [buildRelayInput](../../src/planning/relayInput.ts) is also used by [RelayPlannerDialog](../../src/components/RelayPlannerDialog.tsx). It uses the decoded preset or edited values, surface flag, radius, gravitational parameter, atmosphere, sphere of influence, altitude and margin in SI, count, phase, direction and station longitude. [Radio configuration](../../src/planning/radioConfiguration.ts) and [antenna arrays](../../src/utils/antennaArray.ts) supply the active DSN, modifiers, occlusion, damping and powers. No working, named or global selection substitutes for missing data. |
| Timing | [calculateRelayPlan](../../src/utils/relay.ts) supplies both periods. Like [Deployment results](../../src/components/NetworkDeploymentCard.tsx), the scheduler requires a clear carrier. It checks the supported 2–12 integer count, positive finite period and agreement of the final offset with deployment duration using the existing tolerance. A blocked link is a separate radio result. Clearance cannot establish insertion success or communications. |
| Anchor | The player may leave every release undated or enter the first separation at the shared apsis. [DateFields](../../src/timeline/Common.tsx) defaults to 00:00 and accepts hours and minutes, optional seconds and fractions. [Timeline arithmetic](../../src/timeline/clock.ts) uses the campaign calendar. The manual clock and phase never set the date. |

### Numerical comparison

[Adapter tests](../../src/releases/deployment.test.ts) compare all 22 Duna combinations against independent SI inputs to the production engine. All eligible intervals, individual offsets and final durations matched at full precision. The following six 19A values match again when rounded to milliseconds.

| Satellites | Carrier / target | Actual interval (s) | Actual first to last (s) | 19A interval / span (s) |
| ---: | --- | ---: | ---: | ---: |
| 2 | Higher 3/2 | 11076.854361872098 | 11076.854361872098 | 11076.854 / 11076.854 |
| 3 | Lower 2/3 | 4923.046383054265 | 9846.09276610853 | 4923.046 / 9846.093 |
| 3 | Higher 4/3 | 9846.09276610853 | 19692.18553221706 | 9846.093 / 19692.186 |
| 4 | Lower 3/4 | 5538.427180936049 | 16615.281542808145 | 5538.427 / 16615.282 |
| 6 | Higher 7/6 | 8615.331170344965 | 43076.65585172483 | 8615.331 / 43076.656 |
| 12 | Lower 11/12 | 6769.188776699615 | 74461.07654369576 | 6769.189 / 74461.077 |

Only the two-satellite lower carrier intersects Duna. The higher two-satellite carrier qualifies despite a blocked neighbor link. Blocked, marginal, unchecked and invalid solutions cannot generate even undated releases. Tests cover invalid counts, nonfinite inputs, atmospheric intersection, exact margin, missing and near or exceeded SOI, manual values, combined antennas, dormant settings, Kcalbeloh with OPM and Kerbalism, RSS and custom data.

Each offset is `(originalNumber - 1) * carrierPeriodS`. For a dated sequence each UT is independently `addSeconds(firstUT, offset)`. Review labels round for reading. Expand for exact values. Stored instants keep the precision available to the engine and Timeline.

| Original number | Offset (s) | Saved UT (s) | Kerbin calendar |
| ---: | ---: | ---: | --- |
| 1 | 0 | 9201000.5 | Y1 D426 05:50:00.5 |
| 2 | 4923.046383054265 | 9205923.546383055 | Y2 D1 01:12:03.546383055 |
| 3 | 9846.09276610853 | 9210846.592766108 | Y2 D1 02:34:06.592766108 |

Omitting 1 keeps the last two rows exactly. The full span still covers all three. No anchor omits `utS` entirely. Explicit UT zero is valid. In a separate RSS Mars campaign at 4501.067 km the first two instants cross from 1950 D365 23:59:59.5 (UT −0.5) to 1951 D1 03:55:49.390750756127. Both calendars round-trip through the parser. The full sequence must be finite, strictly increasing and in bounds even for skipped rows. Invalid fields, a collapsed pair or a final overflow prevent saving. A selection can still omit a release whose preparation alone would underflow.

## Warnings and review

[stageReleases](../../src/campaign/releases.ts) applies [analyze](../../src/timeline/schedule.ts) to the entire campaign plus exactly the checked releases in stored order. Planned and active interventions count, including other missions and filtered rows. Priority never moves an event. Preparation extends backward for this session only. Zero minutes means no buffer. An unset manual reference does not disable preparation. Valid contacts are advisory. Undated rows have no conflict assessment.

| Variation at the Duna fixture | Actual result |
| --- | --- |
| Antenna check at UT 9200880.5 for 30 s, preparation 300 s | Preparation overlap with release 1 |
| Preparation 90 s | Clear at the half-open end |
| First separation at the check start | Direct contact, also true of simultaneous milestones |
| Omit 1 with 300 s preparation | No contact with the check, no shift in 2 or 3 |
| Earlier check with unknown duration | Uncertain contact after its guaranteed start |
| 5000 s preparation in the analyzer | Consecutive release reservations overlap. No change to UI limits. |

[Choices](../../src/releases/Choices.tsx) leads with the strongest contact, exposes all partners, and recomputes when the anchor or selection changes. The same campaign, attachment and preparation must still produce the reviewed result at save. The footer reports the action and errors. The review stays inside one temporary history entry with the existing viewport and focus handling. Back or Escape asks before discarding edits. **Cancel** returns to the invoker in Attached plans. **Done** returns to the previous context. **View Agenda** or **View Checklist** explicitly reveals the first saved row through pagination, preserving compatible filters and the saved view preference.

**Repeats are hints.** Search the receiving mission for the expected body and release prefix in the title or source, even if the count, status or date changed. Show prior titles, dates and statuses. Require acknowledgement for selected matches and for unmatched numbers from a prior count. Skipping individually matched releases can remove the warning. A changed proposal needs new consent. A rename alone retains the source hint, including after restore. A player can edit both fields or change the body name, hiding a repeat. Similar manual text can also give a false positive. No text is treated as an identity, command or permission to replace.

## Atomic save, recovery and rollback

- [prepareReleases](../../src/campaign/releases.ts) detaches a validated campaign and allocates trusted IDs once. Frozen review and stage objects are associated with their inputs in private weak maps. Forged stages, foreign owners, invalid indices, duplicates, unacknowledged repeats and empty selections cannot publish.
- [BatchDialog](../../src/attachments/BatchDialog.tsx) shares traversal, dismissal, stale refresh and durable receipt handling with 19C. The [release review](../../src/releases/Review.tsx) calls only [campaigns.addReleases](../../src/campaign/repository.ts). The repository reads the current token, revisions and complete campaign, revalidates the installed system and deployment and reprojects the selected rows, evidence, conflicts and capacity. [IndexedDB](../../src/campaign/database.ts) compares the slot again inside one write transaction. One successful batch rotates the campaign and receiving mission revisions once, then notifies once. Only this verified local chain advances [route evidence](../../src/checklist/memory.ts).
- Each separation is a planned, normal-priority intervention with zero duration, empty notes and bounded readable source text. Selected rows append in original number order. Earlier events, ties, route tasks, other missions and the attachment are unchanged. The working and named stores receive no scheduler writes. Agenda applies its usual stable chronological ordering.
- Exact compact UTF-8 preflight uses [backup v1](../../src/campaign/backup.ts). Limits remain 100 missions, 500 events per mission, 2,000 total, eight attachments, 512 KiB per plan and 2 MiB per campaign. Existing depth, node and text limits still apply. [Tests](../../src/campaign/releases.test.ts) exercise 500/501, 2,000/2,001, 2,097,152/2,097,153 bytes with multibyte content, a full JSON tree and a bad final row. Choose fewer releases to fit. Browser quota is separate. Back up before freeing storage and retry explicitly.
- Opening, editing, cancellation, an invalid request and aborted writes leave no partial additions. During publication the controls and traversal lock. If the tab closes, reopen and inspect the saved mission before retrying. [Two-tab tests](../../e2e/deployment-releases-storage.spec.ts) exercise enabled and absent notifications, event edits, section changes, deletion, identical restore and a changed custom installation. A losing writer must review again.
- The real IndexedDB journey went from 11 events to 14. The write counter moved from 2 to 3, after separate earlier saves for the checklist and attachment. Cancelling the review left the counter at 2. Reload reproduced the entire saved record. Before reload, all ten checklist rows still matched and the review proposed zero additions. A separate repository test with a stubbed channel counted one notification after success and zero on quota refusal or abort. In each two-tab race, the durable write counts were 1 and 0, with one receipt and one recoverable conflict.
- The [two-reader test](../../e2e/deployment-release-measure.mjs) exported three dated and two undated releases and a full attachment. The unchanged #146 squash restored and re-exported all 13,707 bytes exactly. After a rename in that reader, the candidate restored and re-exported all 13,710 bytes exactly, preserving the missions. No migration or downgrade step. Rolling back removes the scheduler UI and leaves ordinary milestones editable. Existing restore collision checks remain in force. An identical restore gets a new local token.

## Local measurements

Linux, 4 CPU quota, 16 GiB, Node 24.19.0, npm 11.9.0, Chromium 154.0.8037.57, production assets on loopback. Synthetic inputs in fresh contexts with outside requests blocked. Each cell below gives median / nearest-rank p95 in milliseconds. There were five first uses in separate contexts and four subsequent uses per context (20 warm samples per case). A five-sample p95 is the maximum. These numbers include frame and local scheduling noise and cannot establish user preference.

### Reviewing and saving three Duna milestones

The [measurement script](../../e2e/deployment-release-measure.mjs) measures synthetic browser input to the first animation frame with the expected controls at 1440 × 900. Open starts at **Schedule releases**. Anchor fills the time after year and day. Conflict changes it to the antenna check. Toggle skips release 1. The script reselects all three and restores the original time before saving. Save includes revalidation, commit and visible receipt. View ends at the selected Agenda row. The next four batches deliberately repeat the original time and explicitly approve duplicates. This stresses collision handling and increases existing work each round. The repeat timings therefore include more than a cache difference.

| Fixture | Start events, mission / total | Plan bytes | Campaign bytes |
| --- | ---: | ---: | ---: |
| ordinary | 0 / 15 | 1,526 | 8,817 |
| dense | 485 / 1985 | 1,526 | 459,223 |
| custom | 0 / 15 | 511,957 | 519,246 |
| near | 485 / 1985 | 1,526 | 2,088,794 |

Dense and near start with 15 free event positions. The near-limit backup has long notes. The custom fixture embeds a padded synthetic planet pack. These synthetic cases probe the boundaries.

| Fixture | Uses | Open | Anchor | Conflict | Toggle | Save | View |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | cold | 337.8 / 338.8 | 16.9 / 20.4 | 16.9 / 17 | 16.8 / 16.9 | 34.4 / 35.9 | 27.9 / 28.9 |
| ordinary | warm | 20.35 / 36.2 | 16.6 / 16.8 | 16.8 / 17.1 | 16.8 / 16.9 | 34.85 / 36.4 | 17.4 / 24.1 |
| dense | cold | 385.9 / 407.5 | 20.3 / 23 | 16.8 / 16.9 | 18.5 / 19.5 | 114.8 / 135.7 | 27.5 / 39.9 |
| dense | warm | 42.3 / 70.9 | 16.7 / 18.1 | 16.75 / 18 | 16.8 / 22.6 | 89.15 / 124.8 | 17.45 / 30.4 |
| custom | cold | 492.7 / 498.4 | 20 / 32 | 20.3 / 24.6 | 18.6 / 25.1 | 249.8 / 267 | 31.4 / 37.7 |
| custom | warm | 155.5 / 251.4 | 18 / 29 | 17.25 / 26 | 18.65 / 31.8 | 249.75 / 299.8 | 18.6 / 66.3 |
| near | cold | 417.9 / 444.1 | 30.7 / 42.7 | 28.6 / 34.8 | 29 / 29.9 | 186.7 / 227.2 | 54.7 / 56 |
| near | warm | 79.7 / 131.4 | 26.8 / 36.7 | 25.5 / 41.2 | 25.5 / 43.8 | 168.2 / 209.7 | 22.6 / 32.7 |

Adapter timings cover validation, decoding and calculation on an already loaded campaign. Engine samples repeat only the pure solver 100 times per sample for clock resolution. The write transaction column times the real IndexedDB read/write transaction up to completion and excludes the preceding checks. It is part of Save. Each cycle checks a fresh database read, all three exact times, one committed put and unchanged planning records.

| Fixture | Adapter first | Adapter warm | 100 engine calls first | 100 calls warm | Transaction first | Transaction warm |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ordinary | 13.8 / 15.5 | 3.6 / 4.7 | 3.3 / 5.5 | 1.45 / 2.4 | 3.2 / 3.9 | 2.75 / 4.1 |
| dense | 9.3 / 13.4 | 2.55 / 3.6 | 3.8 / 4.2 | 1.15 / 2 | 31 / 46.2 | 29.8 / 44.2 |
| custom | 73.8 / 80.2 | 64.9 / 74.7 | 2 / 2.4 | 0.9 / 5.9 | 32.1 / 39.3 | 33.65 / 50.7 |
| near | 9 / 10.3 | 2.5 / 3.8 | 2.1 / 2.2 | 1.05 / 1.8 | 44.3 / 49.4 | 41.65 / 54.8 |

### Matched controls

Each first-load JS response was recompressed separately with Node gzip. The [Timeline runner](../../e2e/route-checklist-readers.mjs) follows Mission → Timeline → Attached plans. The comparison runner measures the separate route review and then the extra scheduler chunks.

| Phase | Base requests / gzip B | Candidate requests / gzip B |
| --- | ---: | ---: |
| Mission | 13 / 352,579 | 13 / 352,640 |
| Timeline | 3 / 34,558 | 4 / 35,566 |
| Attached plans | 2 / 8,750 | 2 / 9,018 |
| Route checklist | 3 / 12,847 | 5 / 13,942 |
| Schedule releases after route | Unavailable | 4 / 10,970 |

Network switches carrier direction and verifies a changed interval. Route opens the ten-task review. Both measure to the first matching frame. The 2,000-event Agenda switch uses the existing two-frame verification at 1280 × 720, with a floor near 33 ms. The two builds alternate.

| Control | Base first | Base warm | Candidate first | Candidate warm |
| --- | ---: | ---: | ---: | ---: |
| Network direction | 28 / 31.3 | 18.15 / 25.7 | 31.5 / 106.1 | 19.3 / 27.1 |
| Route review | 341.7 / 374.7 | 25.75 / 34.2 | 340.2 / 348.1 | 23.75 / 34.7 |
| Dense Agenda | 34.5 / 48.5 | 38 / 45.6 | 33.5 / 48.1 | 35.5 / 45 |

Runner wall times were 50.32 s for readers, layout and comparison, 67.58 s for the Timeline controls and 136.66 s for the 100 release cycles.

Mission grew by 61 gzip bytes (0.017%) with the same request count. Timeline gained one request. The route review gained two, including the shared batch dialog. The scheduler remains lazy. The extra responses after a route review describe that navigation path only. Warm route and dense Agenda medians were within 3 ms of the base. Network’s first-use maximum rose from 31.3 to 106.1 ms, while its warm p95 changed by 1.4 ms. With five cold samples, the cause of the spike is unresolved.

For 19F, repeat the cold Network comparison and profile validation on large packs and near-limit documents. The custom pack had the slowest warm receipt (249.75 ms median), including a 33.65 ms median transaction. Separately, decoding and deriving the attached deployment took a median 64.9 ms. The pure solver alone took 0.9 ms for 100 runs. Changing a selection on the near-limit fixture sometimes took more than two frames. Keep full commit validation. The editor memoizes the projection by review, clock, anchor and selection, so expanding details or acknowledging duplicates does not rerun campaign analysis.

### Layout and access

The same 18-event whole-second fixture with manual clock gave six complete Agenda rows at 390 × 844 and a 1024 × 270.46875 plot at 1280 × 720 in both builds. Fractional times still wrap in ordinary Agenda rows. The new review uses compact dates with exact values in the disclosure. No permanent chart or map area is taken.

Used Impeccable critique guidance and inspected the renders. Fixed a squeezed repeat label and split Cancel text on phone, then consolidated duplicate date alerts. Invalid fields point to the visible message. The review uses one scrolling body, a visible footer and the existing visual viewport handler. Tests check Enter, Tab, Escape, Back, Forward, accessible control names, touch emulation, focus recovery, long names and reduced motion. Tested 1440 × 900, 1920 × 1080, 1280 × 720, 390 × 844, 320 × 568, short landscape, reduced height and enlarged text up to 150%. Controls and row labels had at least 44 px of target height in the exercised layouts. The focused field, error and actions fit without horizontal overflow. Computed color ratios were 9.70:1 for the primary action, 8.28:1 for secondary text on the summary and 10.66:1 for error text. Disabled colors excluded. Only local Chromium was available. Physical devices, real software keyboards, assistive technology and other engines remain unverified.

## Validation and reproduction

The clean original checkout was on `work` at `ad0fe3d` with ignored dependencies, dist and test data. Startup showed one worktree, about 30 GiB free, 2,096,074 free inodes, 4 CPU and 16 GiB cgroup limits. No tracked AGENTS files. Git verified the squash [7a2b97c](https://github.com/AntonioToni/ksp-deltav/commit/7a2b97c3963e25926f0055b12b346cf51ae9c93b), parent `df37b9afc93680ecb07b6021ea6495e9e82ecf0a`, and the same tree `4215d4b7d2ce676398671d4f6dfb84d950bed078` as reviewed #146 head `da1afd3c6af4494a214883df8696a8025e81e290`. Used one clean worktree and a separate locked installation. Production source at `c9e384f` stayed unchanged through the [tested harness revision](https://github.com/AntonioToni/ksp-deltav/commit/f0c0de7c9054214c6f16fdeff7add02785e1f77e) and gallery.

| Local evidence | Result |
| --- | --- |
| Focused numerical and staging tests | 10 new adapter and 13 new storage tests. Focused runs of 117/117 and 37/37 include existing regressions and overlap the full suite. |
| Full Vitest | 2,273 tests in 112 files passed, 48.01 s |
| ESLint, application and tooling TypeScript, strict browser specs | Passed. Rechecked changed test after the validation hold fix. |
| Cloudflare-target production build and local policy tests | Passed. Existing large chunk advisory. 61 Node and 25 Python tests passed. |
| Development and local production | After correcting the test harness, 46/46 on development (2.3m) and 46/46 on local production (1.7m), desktop and phone, two workers, normal tracing, zero retries. |
| Additional stress | 6/6 delayed-read cases on development. 12/12 production date, delayed validation, double activation, forced closure and race cases. |
| Focused production controls | 84/84 passed (2.8m), including 19B, 19C, Network, campaign, navigation, editing, overlap, chart and responsive regressions. No full shards. |
| Documentation | Git whitespace, four Markdown renders, relative links and all 25 pinned PNG bytes, dimensions and decoding verified. The build contained no synthetic fixture, gallery or prototype references. |

**First attempts.** An initial adapter regression had no module yet. The extreme-year test assumed the latest Kerbin anchor could land on the final representable instant. It reaches the previous representable value and the next anchor overflows. A Unicode test name exceeded the pack’s 80-unit limit and was corrected to 16 astronaut graphemes. Early static checks found unused imports and a stale binding during extraction, a Fast Refresh export and a ref passed through a render callback. The dialog now encapsulates the lock in a hook. The timing probe needed an explicit Playwright context for a second tab.

The first development group passed 26/28. Local traces showed a Vite 504 for an outdated optimized dependency while opening Network. Restarting the dev server and running the journeys and controls passed 22/22. Initial full development and production runs each passed 45/46. A synthetic delay could hold an unrelated summary digest, allowing the release review to finish. The corrected test holds validation only while the first release dialog is mounted, cancels and reopens, then releases the old result. The no-Add-during-validation assertion, timeouts and tracing are unchanged.

Use Node 24, npm and installed Chromium. Build the unchanged squash first in a clean checkout and keep its output in a new absolute scratch directory. Repeat the locked install and build in the candidate checkout. Run the two loopback static servers in separate terminals. The browser test commands use the repository’s development and local Wrangler servers. All tests use synthetic browser profiles. No hosted checks or deployment results were consulted.

```bash
export VITE_DEPLOY_TARGET=cloudflare WRANGLER_SEND_METRICS=false
export CHROMIUM=/usr/bin/chromium
npm ci --no-fund --no-audit
npm run build
# At 7a2b97c only, retain the base for comparisons.
BASE_DIST="$(mktemp -d)"
cp -a dist/. "$BASE_DIST/"
# At the candidate after its own install and build, provide the base directory above.
node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort --outDir "$BASE_DIST"
node_modules/.bin/vite preview --host 127.0.0.1 --port 4219 --strictPort --bypass-lock
node e2e/deployment-release-measure.mjs 4218 4219 readers layout compare
node e2e/route-checklist-readers.mjs 4218 4219 timeline
node e2e/deployment-release-measure.mjs 4218 4219 timing
npm test
npm run lint
node_modules/.bin/tsc --noEmit -p tsconfig.app.json
node_modules/.bin/tsc --noEmit -p tsconfig.node.json
node_modules/.bin/tsc --noEmit --target es2023 --module esnext --moduleResolution bundler --strict --skipLibCheck --types node,vite/client --lib es2023,dom,dom.iterable --allowImportingTsExtensions --ignoreConfig e2e/{deployment-releases*,route-checklists*}.spec.ts
npm run test:deployment
node_modules/.bin/playwright test --retries=0 e2e/deployment-releases*.spec.ts
node_modules/.bin/playwright test --retries=0 --repeat-each=3 e2e/deployment-releases-controls.spec.ts --grep 'late deployment reads'
node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 e2e/deployment-releases*.spec.ts
RELEASE_GALLERY="$(mktemp -d)" node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 e2e/deployment-releases*.spec.ts
node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 e2e/deployment-releases*.spec.ts -g 'two valid release reviews race|double activation|forced closure|late deployment reads|date and preparation errors'
node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 e2e/{network-workspace,attached-plans,attachment-destinations,campaign-persistence,timeline,timeline-editing,timeline-navigation,timeline-chart,workspace-layout,route-checklists*}.spec.ts --grep 'shares the Stock constellation|retains the compact draft|existing array editor|manual custom body|Duna keeps one independent|unchanged copies and cancelled|incompatible shared radio|matching names cannot|round-trips two same-name|same-origin tabs arbitrate|aborting after put|renaming and deleting a named|creates a real checklist|reviews a hidden partner|keeps drafts through view switches|declining Back twice|declining Forward|creates once on the clicked mission|retargets an open context menu|keeps filters while adding|keeps prep and the exact clock|desktop dock stays pinned|mobile results replace|keyboard-sized viewport|route-checklists'
git diff --check 7a2b97c
pandoc -f gfm -t html5 docs/design/PR19D_DEPLOYMENT_RELEASES.md -o /tmp/pr19d.html
```

## Boundary for 19E

A dated release can supply an exact time for a future, explicitly requested inspection. The attachment must separately supply a compatible authored Signals configuration. A separation does not create, place or identify a relay. Do not infer a hop, loadout, position or successful deployment from a title, source or status. Keep temporary inspection separate from working drafts, playback and saved state.
