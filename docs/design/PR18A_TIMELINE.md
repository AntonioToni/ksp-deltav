# PR 18A · Mission Timeline

**Approved direction · one campaign, three views.** Start wide on **Timeline** and compact on **Agenda**. Keep **Checklist** for undated work. At 02:50 the next action is the Duna correction in ten minutes, even though a station visit comes first and the player may be inspecting the Mun release. **Review** shows exactly which minute the actions share.

**Phone** · [Agenda](../assets/timeline-review/hybrid/phone-agenda.png) · [Review](../assets/timeline-review/hybrid/phone-review.png) · [Timeline](../assets/timeline-review/hybrid/phone-timeline.png) · [Edit](../assets/timeline-review/hybrid/phone-editor.png)

| Matched viewport | Timeline | Agenda |
| --- | --- | --- |
| 1280 × 720 | [Full chart](../assets/timeline-review/hybrid/timeline-1280.png) | [Queue and overview](../assets/timeline-review/hybrid/agenda-1280.png) |
| 1440 × 900 | [Full chart](../assets/timeline-review/hybrid/timeline-1440.png) | [Queue and overview](../assets/timeline-review/hybrid/agenda-1440.png) |
| 1920 × 1080 | [Full chart](../assets/timeline-review/hybrid/timeline-1920.png) | [Queue and overview](../assets/timeline-review/hybrid/agenda-1920.png) |
| 2560 × 1440 | [Full chart](../assets/timeline-review/hybrid/timeline-2560.png) | [Queue and overview](../assets/timeline-review/hybrid/agenda-2560.png) |

All pairs use the same synthetic Stock career, Kerbin Y1 D42, manual 02:50, zero preparation, 02:45–03:30 and no selection. The cue marks the next action. The sheet and inspector start closed. Every image opens at full size.

This review asks whether the hybrid is ready for PR 18B. Interaction, edits, conflict previews, simulated saves and reset run only in a disposable archive. Public [Timeline](../../src/workspaces/Timeline.tsx) stays empty. No planner lifecycle, actual campaigns, automatic game time or writes.

## What fits

The ruler’s time track gives plot width. Height runs from its bottom to the visible end of the lane scroller. Both exclude labels, tools and legend. Count fully visible event rows below any sticky heading. A clipped seventh phone row does not count. Measurements use CSS pixels in Chromium.

| Viewport | Timeline plot · rows below | Agenda plot · side queue · rows |
| --- | --- | --- |
| 1280 × 720 | 1024 × 268 · 3 | 738 × 401 · 312 · 6 |
| 1440 × 900 | 1152 × 401 · 3 | 898 × 581 · 312 · 8 |
| 1920 × 1080 | 1610 × 524 · 4 | 1298 × 761 · 312 · 10 |
| 2560 × 1440 | 2250 × 836 · 4 | 1938 × 1121 · 312 · 14 |
| 390 × 844 | One tap from Agenda | No chart · 390 · 6 |

The lower Timeline queue spans the workspace. On the laptop, [folding the list and rail](../assets/timeline-review/hybrid/collapsed.png) yields 1214 × 425 with the cue still visible. [Maximizing with that rail](../assets/timeline-review/hybrid/maximized.png) yields 1214 × 471 with the ruler, pan and zoom controls. Both have zero list rows. Restore brings the folded layout back. Expanded comparison and editor images show separate states.

### Historical A/B baseline · reviewed at [85eb6e1](https://github.com/AntonioToni/ksp-deltav/blob/85eb6e13b5f43376275fda227d8f2a6cba203ff5/docs/design/PR18A_TIMELINE.md)

The original study recommended B for the immediate comparison. The maintainer chose A’s default wide chart with B’s attention queue and a compact phone list. The original 26 captures remain unchanged. I replayed both walkthroughs and their 24 probes against the same archive base.

- At 1280 × 720, [A](../assets/timeline-review/a-laptop.png) had 1024 × 268 and three rows. Timeline preserves both. [B](../assets/timeline-review/b-laptop.png) had a 642 × 114 overview **plus** a separate close-up and five rows. Agenda adds 96 px of width, 287 px of height and one row. The [old 1440 queue](../assets/timeline-review/b-desktop.png) occupied about 504 px. The new 312 px queue puts secondary information on a second line.
- At 390 × 844, [A](../assets/timeline-review/a-phone.png) showed six rows and [B](../assets/timeline-review/b-phone.png) three. Agenda retains six with the summary collapsed. The trade-off is one activation for the exact shared interval. The opening screen still names the mission, action, countdown and warning duration.

### Can I do both?

| Starting view | Identify next | Read both intervals | Resolve from start |
| --- | --- | --- | --- |
| Wide Timeline | 0 | 1 · [select the release](../assets/timeline-review/hybrid/timeline-review.png) | 3 · release → Edit event → Save |
| Wide Agenda | 0 | 1 · [Review in place](../assets/timeline-review/hybrid/agenda-review.png) | 3 via release row, 4 via Review → Inspect release → Edit event → Save |
| Compact Agenda | 0 | 1 · Review opens details | 3 via release row, 4 via Review and Inspect |

Counts are control activations with the queue visible and preparation already set, excluding typing, scrolling, optional sheet expansion and opening the keyboard. Review from Timeline or compact Agenda opens the correction. Use **Inspect Relay release** to edit the partner. **Cancel** returns to details, then Close returns to the opener. Checklist is one activation away. These are observed paths and design judgments, with no participant study.

1. The 02:54 visit is a milestone. Duna Expedition needs 03:00–03:04. Mun Relay needs 03:03–03:05. Both require intervention at **03:03–03:04**. The year-long passive transfer raises no warning.
2. Set **Prep** to two minutes per action. Duna preparation is 02:58–03:00. Preview a two-minute release at 03:05. Its preparation at 03:03–03:05 still needs the final minute of the correction. [Preparation only](../assets/timeline-review/hybrid/prep.png). Switch views with the draft, then Cancel to restore 03:03.
3. Edit again to 03:06. Preparation at 03:04–03:06 touches the boundary. [The warning clears](../assets/timeline-review/hybrid/clear.png). Save updates the chart and chronological rows in memory. Open the campaign menu and **Reset example** to discard changes.

**Other schedules** · [Multiple partners](../assets/timeline-review/hybrid/multiple.png) · [Uncertain end](../assets/timeline-review/hybrid/unknown.png) · [No intervention](../assets/timeline-review/hybrid/quiet.png) · [Unset clock](../assets/timeline-review/hybrid/unset.png) · [Overdue](../assets/timeline-review/hybrid/overdue.png) · [Earth rollover](../assets/timeline-review/hybrid/earth.png) · [Stale draft](../assets/timeline-review/hybrid/stale.png)

**Find work** · [Checklist](../assets/timeline-review/hybrid/checklist.png) · [Empty](../assets/timeline-review/hybrid/empty.png) · [No matches](../assets/timeline-review/hybrid/filtered-empty.png) · [Year group](../assets/timeline-review/hybrid/year-group.png) · [500 events in modded lanes](../assets/timeline-review/hybrid/dense.png)

**Responsive review** · [768 × 1024](../assets/timeline-review/hybrid/tablet.png) · [320 × 568](../assets/timeline-review/hybrid/narrow.png) · [844 × 390](../assets/timeline-review/hybrid/landscape.png) · [568 × 320](../assets/timeline-review/hybrid/short.png) · [Reduced height](../assets/timeline-review/hybrid/keyboard.png) · [Larger text](../assets/timeline-review/hybrid/enlarged.png) · [200% equivalent](../assets/timeline-review/hybrid/zoom.png)

## Hybrid interaction contract

Reuse the [workspace layout](../ARCHITECTURE.md#workspace-contract), [navigation](../../src/app/WorkspaceNavigation.tsx), Roboto, local portraits, system context, visual viewport hook and [inspector and sheet](../../src/components/WorkspaceLayout.tsx). Compare the [desktop shell](../assets/workspace-review/desktop-timeline.webp), [compact shell](../assets/responsive-review/phone-timeline.webp) and [Body Library review](PR16_BODY_LIBRARY.md). Global **Workspaces** navigation and the **Campaign views** button group have distinct names. Local order stays Timeline, Agenda, Checklist with the filtered undated count when nonzero.

- **Choose once.** Use [compactWorkspace](../../src/responsive.ts) on mount. Width ≤999 px or width ≤1279 px with height ≤500 px starts on Agenda. That includes the portrait tablet, short landscape and phone. A 1280 × 720 laptop starts on Timeline. Resize changes the presentation of details and controls while preserving explicit choices. The Checklist fixture opens that view directly.
- **Time and selection.** Keep one example, stable mission and event IDs, manual reference, filter, session prep, draft and chart window. The case key identifies the in-memory campaign. The selected event supplies its mission. An inspected tick supplies the zoom anchor. The next eligible intervention starts at or after the reference, independently of selection and filter. When unset, show the first intervention without a countdown. Earlier planned work remains visible as such. Show filtered-out participants and offer **Reveal hidden event**. Clearing filters is explicit.
- **Timeline.** Keep the sticky ruler and aligned labels. Mission names fit a mission. A 256 px laptop rail widens with the viewport to 310 px. Minus and plus choose bounded widths, including 218 px and up to 380 px where space permits. The double arrow toggles a 66 px rail and remembers the chosen width. Numbers distinguish repeated portraits. Fit buttons expose full mission names. Narrow containers drop width controls and use smaller tracks. Resizing uses buttons only. Keep the same UT range under reflow, restoring the prior scroll after maximize. The lower list shows up to five upcoming entries. Fold it independently or select **Full agenda**.
- **Agenda.** Use 300–312 px beside the synchronized plot on wide screens. The summary expands in place for one or more pairs. With no warning, Review opens ordinary details. With no next intervention, retain the dated queue and recover the comparison space. On compact screens the queue uses the full width and Review opens the same detail sheet as a row. Avoid mounting a second overview there. Show up to 40 entries each for upcoming and earlier starts, with explicit increments of 40. Switching views restores each view’s scroll where the range permits.
- **One detail surface.** Review from the Timeline cue or compact Agenda is temporary. Closing it restores prior selection. Explicit row or marker selection persists. Switch between participants in place. Editing replaces the comparison with the draft and a live verdict. A valid draft updates rows and marks. Switching views retains the raw draft. Save and Cancel stay reachable above bottom navigation. Opening a different event requires saving or cancelling first.
- **Keyboard and touch.** Use Tab and Enter or Space on buttons, including group members, pan, zoom, Fit, Review and rail widths. Escape dismisses the foremost dialog, editor, details, inline comparison or maximized chart one layer at a time. Return to the visible trigger, falling back to the active view button when removed. Preserve focus on restoring the chart. The study uses 44 px button targets and enlarged marker hits. No drag, pinch or hover is required.
- **Checklist.** Reorder undated siblings with the up/down buttons. Schedule requires entering a time. Save takes a scheduled task to Agenda. Remove start and Save returns it to Checklist. The walkthrough moves Inspect docking port, schedules it at 03:28:00.25 for zero seconds, cancels a rename, saves a title-only edit, verifies the original notes, intervention and start, then removes timing. Unknown duration stays distinct from a point.

### Rendered critique

Using Impeccable’s critique guidance and direct Chromium review, the controlling question was whether the next burn and the competing release were legible before opening a panel. On narrow charts the original labels disappeared beside close marks. Shortened labels now identify both actions, full names remain available in details, the selected bar is outlined and the ruler falls back to end labels. Amber marks contention. Shape, text and striped preparation separate meaning from colour.

A 568 × 320 run exposed focus behind the list heading. The short layout now consolidates the controls and lets the heading scroll. At 390 × 460, Duration could sit beneath the action footer. Added scroll clearance and verified the focused input lies between the sheet heading and actions. At 320 × 568 there are three complete rows. At 844 × 390 there are two. Those layouts prioritize reachable controls over showing more entries. Long labels may wrap or abbreviate. The agenda and details provide the reading path. The capture with 125% root text retains selection and two-minute prep after the touch walkthrough.

Keep the [artwork credits and limitations](../ARTWORK.md) with the captures. They reuse planner assets from KSP Wiki contributors, Feinbube, Blaarkies and supplied Stock replacements, Outer Planets Mod contributors (CC BY-NC-SA 4.0) and the individually credited RSS sources. Stock image rights remain unresolved. No new planetary art was sourced.

## State and interaction map

The [local scenarios](pr18-prototype/scenario.ts) share five missions and 18 entries in the baseline. Two station visits have separate IDs, three science markers coincide, and three undated tasks keep checklist order. There is also passive science, an overdue cabin sample, a completed power check, a cancelled thruster test and a scan of unknown length. The dense and large examples have 20 missions × 25 and 20 × 100 entries respectively in `opm-kcalbeloh` with wormholes on. RSS uses `rss` and Earth. All examples reset on reload. Short fixture IDs identify entries in this study only.

| Action | State that changes | State that survives |
| --- | --- | --- |
| Manual reference → Apply | Calendar-validated reference UT, relative labels, session prep minutes | Events, viewport, inspected UT, manual status |
| Unset clock | No countdown or overdue inference. Show absolute dates and first dated intervention. | Schedule and order |
| Previous or next window | Half-window pan | Reference and draft |
| Ruler tick → zoom | Inspect a UT. Zoom holds its horizontal fraction if visible, otherwise the midpoint. | Reference, edits and selection |
| Reference or Fit | Return to reference or frame the mission span, falling back to dated entries | Reference itself and event times |
| Select row, bar or group member | Open one inspector by event ID. A valid draft updates all views. | Full chart range and filters |
| Dismiss or switch view | Close the details or change the active view. Retain the selected ID except for temporary Review. | Per-view scroll, range, inspected UT and filters |
| Filter by mission, status or intervention | List and markers narrow. The partner remains in conflict evaluation. Reveal clears filters and opens it. | User order, timing and IDs |
| Schedule / Remove start | Explicitly add or remove a start. Empty duration means unknown, 0 means an instant. | Other fields, including independently known duration |
| Move up / down | Change the order of undated siblings within the same mission | IDs, dates, unrelated siblings and chronological sorting |

The reference line, inspected tick, selected marker and draft are distinct. Bars show proportional lengths. Thin quiet spans stay behind short interventions. Diamonds indicate points and open circles denote unknown length. Stripes show preparation. An outlined group count replaces competing hit areas within 46 CSS pixels. It opens a keyboard-operable list even when the real duration is below a pixel. Labels may abbreviate with an ellipsis. Use the group, agenda or inspector for full text. At year scale players can select a tiny action but cannot judge a one-minute intersection from pixels. The textual comparison remains essential.

## Proposed overlap rules

The [existing model](../ARCHITECTURE.md#timeline-model-91) stores optional UT seconds, intervention and manual status. The following evaluation is proposed for PR 18B. [Pair probes](pr18-prototype/probes.ts) exercise it independently of the campaign repository.

- Include distinct planned or active interventions with known starts. Exclude passive spans, completed, cancelled and undated items. Filters affect presentation only. Priority never suppresses a warning. A past start does not imply completion.
- Compare exact UT before formatting. Positive duration covers `[start, end)`. Zero is a point. Unknown duration guarantees only its start. Identical starts always meet. Report known contact, otherwise flag a possibly intersecting unknown tail for review. Avoid declaring that tail clear.
- With a nonnegative session buffer in minutes, convert once to seconds and reserve `[start − buffer, start)` for each included action. Check direct contact first. If absent, compare the reserved and action intervals, including preparation against preparation. A known start inside preparation counts. State both names, mission, action and prep times, the shared portion and whether only preparation causes it. For multiple partners show every pair once and link each hidden one. Never move an event implicitly.
- A player may keep a warning. Invalid dates and negative or overflowing durations block Save. Handle out-of-calendar preparation as an explicit boundary in PR 18B. Do not truncate silently or progress the reference from real time.

| UT example in seconds | Expected |
| --- | --- |
| [0,1) and [1,2) | Clear at the shared boundary |
| Point 0 with point 0 or [0,1) | Direct at 0 |
| Point 1 with [0,1) | Clear |
| Point 0 and point 1 with one second prep | Preparation contact at 0 |
| Points 3 and 4 with two seconds prep | Preparation windows intersect from 2 to 3 |
| Unknown duration at 0, later start 2 | End unknown, check manually |
| [0.5,0.625) with [0.6,1.6) | Direct from 0.6 to 0.625 |
| Kerbin 21599.5 for 1 s with start 21600 | Direct for 0.5 s across the six-hour day |
| Earth −0.5 for 1 s with start 0 | Direct across 1951 D1 00:00 |

Use [the calendar parser](../../src/utils/gameTime.ts) with the exact campaign calendar. Kerbin has 426 six-hour days. RSS uses Gregorian years, day of year, 24-hour days and valid negative UT. The RSS example starts at 1950 D365 23:50 (UT −600), with the correction at UT 0. Preserve fractions and use the calendar’s actual boundaries for navigation. Do not infer dates from wall timestamps, game warp or other workspaces.

## Local performance and implementation targets

[Timing script](pr18-prototype/measure.mjs) · 1280 × 720, headless system Chromium 156.0.8078.79 via Playwright 1.65.1, Linux x86_64, Xeon Platinum 8573C reported by the VM, two-CPU quota and 8 GiB limit. Local Vite development server, React Strict Mode, Node 24.22.3, npm 11.19.1. No concurrent build or lint during sampling.

Use the same Course correction marker. Wait for fonts, images and idle outside timing. Measure from programmatic click to the second animation frame with `performance.now()`. Verify the inspector heading and close between selections. Verify the destination after every alternating switch. Each row lists elapsed milliseconds in sample order. The first is a first interaction after load or after the preceding series, not startup time.

| Events · action | First | Five warm samples | Median |
| --- | ---: | --- | ---: |
| 18 · select | 213 | 147, 268, 263, 158, 140 | 158 |
| 500 · select | 473 | 409, 412, 377, 352, 164 | 377 |
| 2,000 · select | 478 | 404, 340, 425, 290, 414 | 404 |
| 18 · Agenda | 152 | 239, 283, 172, 237, 233 | 237 |
| 18 · Timeline | 91 | 214, 169, 350, 261, 173 | 214 |
| 500 · Agenda | 629 | 552, 562, 573, 286, 374 | 552 |
| 500 · Timeline | 290 | 374, 197, 365, 367, 277 | 365 |
| 2,000 · Agenda | 474 | 293, 359, 505, 584, 513 | 505 |
| 2,000 · Timeline | 180 | 443, 395, 296, 189, 296 | 296 |

The historical 500-event selection median was **236 ms**. Replaying the original script in this environment gave 354 first and 317, 343, 164, 363, 196 warm (**317 ms** median). The hybrid median was 60 ms higher than that replay. These short series vary substantially. The larger fixture keeps the same 20 missions and busy visible region, extending each from 25 to 100 entries with mostly distant samples. It does not stress 2,000 coincident interventions.

One action per animation callback, two forward pans, two back, two zooms in and two out. Verified every range change. Frame gaps were 83, 83, 250, 117, 83, 117, 83, 100 ms for 18 events (median 91.5) and 150, 133, 167, 200, 83, 67, 117, 283 ms for 500 (median 141.5). These are discrete updates, not a continuous gesture frame rate.

**All warm medians miss the provisional PR 18B goals.** Target selection below 50 / 100 / 200 ms respectively, either view switch below 150 ms and smooth pan and zoom near 60 FPS (about 16.7 ms per frame) on documented reference hardware. The study mounts one primary chart where needed, adds pair charts on demand and limits initial queue rows. It still rebuilds derived lists, groups lanes and lays out labels on interaction. Profile those costs in production before attributing latency to a particular cause. Measure the crowded case separately. No inference about repository speed, production input latency or physical devices follows from these numbers.

## PR 18B acceptance criteria

These are implementation requirements for consideration after the decision. The example switcher, views, timing previews and simulated stale revision run in the study. Campaign management, real saves, backups and recovery below are specifications.

### Preserve the approved hybrid

1. Reproduce the matched laptop plot and six complete phone rows at default text, keeping at least five at 390 × 844. Prioritize readable controls and a scrollable queue when text expands. Exercise all gallery sizes, safe areas, actual mobile keyboards, browser zoom and screen readers. Distinguish Workspaces navigation from Campaign views.
2. Open each layout fresh, change view, rotate and return. Keep the explicit choice, active campaign, mission and event IDs, manual UT, prep, filters, dirty fields and independent scroll anchors. Hold the inspected time fraction through zoom, rail, inspector and maximize transitions. Restore focus and the folded state with Escape. Check duplicate portraits, long names and group selection at year scale.
3. Prove the 02:54 visit and selecting the release leave the 03:00 cue intact. Review every pair including hidden partners. Preview 03:05 with two-minute prep in every view, cancel, then save 03:06 and reopen. Test quiet, unknown, past, filtered, unset, empty and multi-partner cases. Use the exact UT table above, including the Earth epoch.
4. Repeat the performance series on a production build and record results against the provisional budgets. Include a keyboard path through a very dense group and the last undated item. Validate drafts, actual failed writes and stale responses independently of timing warnings.

### Campaigns and editing

1. On explicit Timeline use, call the lazy [campaign API](../../src/campaign/index.ts). List summaries and show per-record failures alongside readable campaigns. Differentiate same-name campaigns by system, configuration, modification date and a distinguishing ID suffix. Keep exact IDs as keys. Show a pending read and ignore late responses after another selection. Never switch the planner pack automatically.
2. Offer **New campaign** with name and confirmed configuration. Rename in place. Before deleting, name the exact target and owned mission count, offer backup, require explicit confirmation and pass the loaded record to `delete`. Deleting the last one returns to creation and import choices. Never create on navigation.
3. In an empty campaign offer **Add mission**. Edit title and optional span with paired start and end, allow equality, reject reversed bounds. Offer Remove span separately. Confirm mission deletion with owned event and snapshot counts. Support move up/down and move to position, including keyboard, focus retention and spoken order feedback.
4. Add an undated event directly to its mission. Start with planned, normal, manual source, no intervention, empty notes and absent timing. Offer date, duration and intervention first. Disclose status, priority, notes and provenance progressively, including source text when selected. Keep manual planned, active, completed and cancelled states, plus low, normal and high priority. Confirm event deletion by title, owner and date or position.
5. Keep user order in mission arrays. Never persist a chronological sort. Send a full permutation of the owner’s IDs on reorder, with the expected mission revision for events. Disable ambiguous moves under filtering or offer a full-list reorder dialog. Never reparent a visit silently. Respect 100 missions, 500 events per mission, 2,000 per campaign, title 120, notes 4,096 and source 512 UTF-16 units. Apply the full [PR 17 validators](PR17_CAMPAIGN_PERSISTENCE.md) before confirmation.

### One shared draft conversion

[Edit commands](../../src/campaign/model.ts) replace fields. Seed a detached draft from the **entire** editable event or mission. For each optional field keep a deliberate retain, set or clear instruction. Validate raw text before conversion. An unfinished input is a draft error. Do not lose fractional precision by parsing a rounded display label. A title-only edit retains the original number.

```ts
// Proposed call site. buildEventDetails is a PR 18B helper, not a PR 17 API.
const event = buildEventDetails(original, draft, base.campaign.system.calendar)
const result = await campaigns.update(base, {
  type: 'edit-event', missionId: mission.id, missionRevision: mission.revision,
  eventId: original.id, eventRevision: original.revision, event,
})
```

Whitelist title, status, priority, intervention, notes, provenance and any retained or newly set `utS` and `durationS`. Keep false, empty notes and numeric zero. Omit deliberately cleared timing keys. Keep identity metadata, owner, token, snapshots and UI state out of details. Use the same rule for `edit-mission` with title and optional span. Pass the original loaded aggregate, including its token, to the command. Advance only to a successful returned record.

**Regression cases** — title-only and status-only edits retain all other fields. Exercise source evidence, notes, high priority, intervention true and false, UT zero, absent UT, unknown and zero duration, fractional seconds, negative RSS dates and deliberate removal. Rename a mission with a span. Cancel an invalid edit without a write. Reorder repeated visits. Reopen after each save and compare values and ownership.

### Concurrency and recovery storyboard

- **Scheduling warning** — explain the conflicting minutes and let the player save either way. **Storage conflict** — keep the dirty draft, block ordinary Save and show the newer revision alongside the changes. The example compares 03:06 with 03:09. Review changed fields, explicitly discard or reapply selected edits to the fresh record, recompute warnings, then confirm Save separately. A second conflict requires another review.
- Subscribe with `observeCampaigns` while active and dispose on exit. Focus, pack changes and post-commit hints prompt a fresh read. Preserve pending inputs even without notifications. If the owner was deleted elsewhere, keep a copyable draft, refresh the list and offer an explicit new entry under a chosen owner. Never resurrect old IDs.
- While saving, prevent double submission. On interruption, re-read to determine what committed. Keep uncertain drafts until resolved. If storage is blocked, unavailable, aborted or full, keep inputs and offer safe recovery guidance. Close a blocking tab, free space safely or restore storage access before explicit retry. Never clear a database. Confirm before abandoning dirty work.
- **Export** one compatible ID via `campaigns.export(id)`. Warn that notes, sources and associated plans may be sensitive. **Restore** a chosen [campaign JSON](../examples/campaign.json) only after a 2 MiB byte check, strict UTF-8 decode and `inspect(text)`. Present the summary and system as inert text. Cancel closes that review. Confirm calls the bound single-use `commit()` and refreshes the list on success. Never follow links, install packs, merge or overwrite on collision.
- Compare exact pack, settings, fingerprints, calendar and parentage again at commit. A reused ID or label proves nothing. On stale inspection, inspect afresh. For collisions keep both originals and restore to a clean compatible profile. For a missing or changed system retain the file and restore the exact pack separately. Offer `recover(id)` for opaque text if readable, preserving damaged or future records. Label unvalidated bytes clearly. An inaccessible or newer database may need another client or external backup.

### Navigation, accessibility and performance

- Keep a visible focus ring and 44 px minimum targets, a named group dialog, non-drag controls and an equivalent agenda for every chart selection. Order by time with a stable stored-order tie break. Let keyboard users skip a dense chart directly to the list. Provide prior/next event commands and announce filters, group count, preview changes and saved state without reading every tick. Use roving focus for a large plot. Keep the active item mounted.
- Escape closes only the top dialog, cancels the editor back to details, then closes details to the visible trigger or active view control. When a saved item moves out of view, offer a locate action. Keep the inspector non-modal, preserve the time anchor through resizing, and keep fields, errors and actions reachable above the keyboard and safe area. No wheel interception outside the chart, forced motion or gesture-only editing.
- Benchmark 10, 50 and 100 live campaigns with separate populations of 0, N and 5N deleted rows. Time cold open/list, repeat list, load, edit, save and notification refresh separately. PR 17 enumerates keys and reads rows, skipping tombstones. Include per-row errors. Use a standard fixture and a 2,000-event campaign of four missions × 500 within the byte limit. Compare uniform distributions, one busy instant, long labels and deep scroll.
- Record machine, engine, viewport, build, warm-up, sample count, median, tail and slowest runs. Separate repository time from paint, key-to-preview, filter, pan, zoom and sheet open. Check DOM count, memory after dismissal and reachability of the last group. Bound rendered rows and labels to the visible range plus overscan, keep offscreen conflict partners in evaluation and provide an accessible route to all results. Gather evidence before considering any storage index.

**Explicitly later** — PR 19 owns mission-owned plan capture, route-order checklists with distinct visits, regeneration review, deployment releases and event-time Signals. Evaluate the current eight-snapshot limit per campaign, one independent snapshot per mission and 512 KiB per plan within 2 MiB. Keep status and dates manual unless supported and explicitly chosen. No automatic maneuver dates, URL campaign sharing, alarms, game writes, inferred warp or live clock here. PR 14 stays paused after Test 13A. PR 15 and live PR 20 remain deferred.

## Reproduce locally

Follow the [PR 16A archive pattern](pr16-prototype/install.py). Use Node 24, the checked-in lockfile, Python 3 and a fresh directory outside any worktree. From the review checkout in a POSIX shell run the following.

```sh
npm ci
root=$(mktemp -d)
git archive ab63dfa5e1425f9dfdfe5ecdba22fb1fcb583bb1 | tar -x -C "$root"
python3 docs/design/pr18-prototype/install.py "$root"
ln -s "$PWD/node_modules" "$root/node_modules"
(cd "$root" && node_modules/.bin/tsc -p tsconfig.app.json --noEmit)
(cd "$root" && npm run dev -- --host 127.0.0.1 --port 4248 --strictPort)
```

[Installer](pr18-prototype/install.py) checks the base entry and rejects worktrees. It mounts [the study](pr18-prototype/TimelineReview.tsx), [chart](pr18-prototype/Chart.tsx), [scenarios](pr18-prototype/scenario.ts), [probes](pr18-prototype/probes.ts) and [styles](pr18-prototype/review.css) in the disposable tree only. The production app, planner lifecycle and persistence stay outside this session. Global controls show context. Changing workspaces, Plans or the active pack is intentionally unavailable.

Open `http://127.0.0.1:4248/timeline?study=hybrid`. Append `&case=dense` or substitute `large`, `rss`, `empty`, `checklist`, `unset`, `multiple`, `unknown`, `quiet` or `stale`. Use `&prep=2` for two minutes or `&probe` for deterministic checks. In the stale example edit Relay release to compare with the simulated 03:09 revision. Review parameters have no role in the product.

In another shell run [the capture and interaction script](pr18-prototype/capture.mjs) from the checkout. Use the installed Playwright Chromium or specify an existing compatible executable via `CHROMIUM`. The output directory must be new.

```sh
REVIEW_OUTPUT="$(mktemp -d)/gallery" CHROMIUM=/usr/bin/chromium \
  node docs/design/pr18-prototype/capture.mjs
```

The default sequence runs `sizes desktop phone zoom examples measure`. Pass any of these names as arguments for a subset. Stop the disposable server before the repository build.

```sh
node --check docs/design/pr18-prototype/capture.mjs
node --check docs/design/pr18-prototype/measure.mjs
npm run lint
npm run build
git diff --check ab63dfa5e1425f9dfdfe5ecdba22fb1fcb583bb1
```

### Historical reproduction only

The current installer mounts one hybrid. For the archived A and B studies use the original installer, sources and capture together, on a fresh copy of the same base. From the checkout, after stopping the other server, run the following. Both directories must be outside any worktree.

```sh
past=$(mktemp -d)
oldroot=$(mktemp -d)
git archive 85eb6e13b5f43376275fda227d8f2a6cba203ff5 docs/design/pr18-prototype | tar -x -C "$past"
git archive ab63dfa5e1425f9dfdfe5ecdba22fb1fcb583bb1 | tar -x -C "$oldroot"
ln -s "$PWD/node_modules" "$past/node_modules"
ln -s "$PWD/node_modules" "$oldroot/node_modules"
python3 "$past/docs/design/pr18-prototype/install.py" "$oldroot"
echo "$past"
(cd "$oldroot" && npm run dev -- --host 127.0.0.1 --port 4248 --strictPort)
```

Open `/timeline?study=a` and `/timeline?study=b` on that server. In a second shell set `past` to the printed path. Use the same capture command with `"$past/docs/design/pr18-prototype/capture.mjs"` as the script and a fresh output directory. Original assertions remain there. In the hybrid walkthrough **Timeline** replaces Lanes, Review plus Inspect replaces B’s partner shortcut, and the shared phone sheet, layout and focus checks run once for the combined workspace.

## Local validation

The complete capture and timing run used `dde4132f9fd96b4a141053a3f69f624e5614029d`. The first lint run flagged the Review callback under the React refs rule. At `105c782f85c30d01020c3edc82d9dd1ebae0a803` the button uses a direct click handler. Repeated `desktop phone examples` successfully at that revision, including keyboard focus return, the 35 probes and all comparison states. Those 28 images use the repeated run. The eight matched wide views, zoom equivalent and timings come from the complete run. Only Markdown and synthetic PNGs follow. Used the existing locked install with the same lockfile as the base. The installed sources matched each tested revision. Replayed A and B first, then ran the hybrid walkthrough, including all 24 original and 11 additional deterministic probes. The full run completed all six sections. No console or page errors, nonlocal requests, IndexedDB opens, planner storage calls or page and control overflow were observed by the scripted guards.

- Checked the four wide pairs and four phone states, tablet, narrow and both landscape layouts, 125% root text, 720 × 450 CSS pixels at device scale two as a 200% layout equivalent, and reduced 390 × 460 editor height. Used reduced motion, automated keys and emulated touch. Inspected full-size and scaled captures. No physical device, real software keyboard, device inset, true zoom, assistive technology, Firefox, WebKit or Safari validation.
- Fresh archive installation reproduced all six disposable sources. Strict archive TypeScript, both script syntax checks, full lint, Markdown rendering, local links, 37 new PNGs and whitespace passed. Ran `npm run build` first in a clean development archive and then in the review checkout. All **167 production files matched byte for byte** without normalizing stamps. Both builds reported the same existing chunk-size warning above 500 kB. The Timeline chunk still contains the empty-state copy and the output contains no study assets, fixture titles or prototype entry.
- Product unit and browser catalogues and deployment tests were outside this isolated review. No hosted results were accessed. The historical [PR 17 storage contract](PR17_CAMPAIGN_PERSISTENCE.md) and [PR 17 squash](https://github.com/AntonioToni/ksp-deltav/pull/132) remain the implementation baseline.

**Is the refined hybrid approved for PR 18B?**
