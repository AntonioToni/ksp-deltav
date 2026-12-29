# PR 18A · Mission Timeline

**I recommend B, next intervention first.** At 02:50 the player can read the mission, the next burn and the exact minute shared with the relay release without opening anything. Keep A’s full mission lanes one tap away. Choose A instead if comparing many missions at a glance matters more than seeing the contested minute immediately.

## Compare the same career

| View | A · Lanes first | B · Intervention first |
| --- | --- | --- |
| Phone agenda | [390 × 844](../assets/timeline-review/a-phone.png) | [390 × 844](../assets/timeline-review/b-phone.png) |
| Desktop overview | [1440 × 900](../assets/timeline-review/a-desktop.png) | [1440 × 900](../assets/timeline-review/b-desktop.png) |
| Relay selected | [Direct overlap](../assets/timeline-review/a-conflict.png) | [Direct overlap](../assets/timeline-review/b-conflict.png) |
| Phone editor | [03:05 draft](../assets/timeline-review/a-editor.png) | [03:05 draft](../assets/timeline-review/b-editor.png) |
| Laptop | [1280 × 720](../assets/timeline-review/a-laptop.png) | [1280 × 720](../assets/timeline-review/b-laptop.png) |

[![A shows the chronological list with the next action highlighted.](../assets/timeline-review/a-phone.png)](../assets/timeline-review/a-phone.png)
[![B leads with both action bars and their shared minute above the list.](../assets/timeline-review/b-phone.png)](../assets/timeline-review/b-phone.png)

**Try the decision.** Course correction for Duna Expedition runs 03:00–03:04. Mun Relay needs two minutes to release. Both need the player. These Stock examples use Kerbin Y1 D42 and a manually entered reference of 02:50. Neither study starts with a selection or inspector. Preparation starts at zero minutes per session.

| Release start | Preparation per action | What the player sees |
| --- | --- | --- |
| 03:03 | 0 or 2 min | Both actions need the player from 03:03 to 03:04. |
| 03:05 | 0 min | The first action has ended. |
| 03:05 | 2 min | Release preparation starts at 03:03. One minute conflicts with the correction. |
| 03:06 | 2 min | [Clear preview](../assets/timeline-review/clear.png). Preparation starts exactly when the correction ends. |

The year-long transfer is quiet throughout. These are synthetic entries, with no trajectory estimates. Set **Prep** to 2, inspect **Relay release**, choose **Edit event** and type 03:05. Cancel restores 03:03. Repeat with 03:06 and Save. Both views follow the valid draft and committed example. Save changes memory only. Use the campaign name → **Reset example** to start over.

[Refs #91](https://github.com/AntonioToni/ksp-deltav/issues/91) · [Refs #112](https://github.com/AntonioToni/ksp-deltav/issues/112) · [Phase 7](../V2_ROADMAP.md#phase-7--campaigns-and-timeline) · [Reproduce locally](#reproduce-locally) · [PR 18B acceptance criteria](#pr-18b-acceptance-criteria)

## What changes between the studies

A follows the [workspace contract](../ARCHITECTURE.md#workspace-contract) and #112. Mission names double as Fit controls. Filter from the rail heading or toolbar. A sticky ruler and aligned lanes sit above the next five dated entries. **Full agenda** includes earlier starts. Phones open on the chronological queue. B deliberately gives that queue and a two-action comparison precedence, with a synchronized mission overview below on desktop. **Review** selects the partner. **Open lanes** or **Lanes** opens the same full chart. This changes which decision is possible before opening details.

Both use the planner theme, Roboto, local body images, system selector, workspace navigation, visual viewport hook and [shared inspector and sheet](../../src/components/WorkspaceLayout.tsx). Compare the existing [desktop](../assets/workspace-review/desktop-timeline.webp), [compact shell](../assets/responsive-review/phone-timeline.webp) and [Body Library review](PR16_BODY_LIBRARY.md). The written shell contract and repository renders were available. I found no separate original sketch files in the checkout. The real [Timeline](../../src/workspaces/Timeline.tsx) stays empty.

### Observed paths

Counts refer to controls in the prototypes. They exclude scrolling and typing. These are walkthroughs, with no participant study.

| Task | A | B |
| --- | --- | --- |
| Find next intervention | No input. Find the highlighted second row below a 02:54 visit. | No input. Read the first heading and Duna mission above the comparison. |
| Identify both participants | Names and warnings visible. Open one for the exact shared minute, then Inspect to switch. | Both missions and shared minute visible. Review opens the partner in one activation. |
| Reschedule release | Select marker or row → Edit event → change time → Save or Cancel. | Review → Edit event → same preview and confirmation. |
| Recover context | Cancel returns to details. Close or Escape returns to the opener. | Same. Open lanes adds one action to see every mission at full width. |
| Find undated work | Checklist (3) in one action. | Same persistent switch. |

At **390 × 844**, A showed **six** complete rows and B **three**, including the correction and release. At **1280 × 720**, the time plot beneath the ruler measured **1024 × 268** in A and **642 × 114** in B’s overview, excluding labels and the separate B close-up. The laptop queues showed three and five complete rows respectively. A gives more room to compare spans and scan unrelated work. B costs another synchronized view, more focus targets and more redraw work. Its advantage for this career is that a routine station visit or a mass of science events cannot push the next required action out of the spotlight.

**Borrow from A** the pinned rail, explicit fit and zoom, group picker and compact chronological alternative. Keep B’s comparison limited to one relevant pair with access to all partners in details. On very short screens prioritize the text explanation and let the player collapse the comparison. Treat that collapse as a PR 18B refinement. No third study is proposed.

### More views

- [Dense OPM + Kcalbeloh](../assets/timeline-review/dense.png) · [Year-scale picker](../assets/timeline-review/year-group.png) · [RSS across the Earth epoch](../assets/timeline-review/earth.png)
- [New campaign](../assets/timeline-review/empty.png) · [No filter matches](../assets/timeline-review/filtered-empty.png) · [Checklist](../assets/timeline-review/checklist.png) · [Clock unset](../assets/timeline-review/unset.png)
- [Overdue planned item](../assets/timeline-review/overdue.png) · [A newer tab revision beside the draft](../assets/timeline-review/stale.png)
- [Tablet](../assets/timeline-review/b-tablet.png) · [320 px A](../assets/timeline-review/a-narrow.png) · [320 px B](../assets/timeline-review/b-narrow.png) · [Landscape](../assets/timeline-review/b-landscape.png) · [Reduced editor height](../assets/timeline-review/keyboard.png) · [Zoom equivalent](../assets/timeline-review/b-zoom.png)

Keep the [artwork credits and limitations](../ARTWORK.md) with the captures. They reuse planner assets from KSP Wiki contributors, Feinbube, Blaarkies and supplied Stock replacements, Outer Planets Mod contributors (CC BY-NC-SA 4.0) and the individually credited RSS sources. Stock image rights remain unresolved. No new planetary art was sourced.

## State and interaction map

The [local scenarios](pr18-prototype/scenario.ts) share five missions and 18 entries in the baseline. Two station visits have separate IDs, three science markers coincide, and three undated tasks keep checklist order. There is also passive science, an overdue cabin sample, a completed power check, a cancelled thruster test and a scan of unknown length. The dense example has 20 missions × 25 entries in `opm-kcalbeloh` with wormholes on. RSS uses `rss` and Earth. All examples reset on reload. Short fixture IDs identify entries in this study only.

| Action | State that changes | State that survives |
| --- | --- | --- |
| Manual reference → Apply | Calendar-validated reference UT, relative labels, session prep minutes | Events, viewport, inspected UT, manual status |
| Unset clock | No countdown or overdue inference. Show absolute dates and first dated intervention. | Schedule and order |
| Previous or next window | Half-window pan | Reference and draft |
| Ruler tick → zoom | Inspect a UT. Zoom holds its horizontal fraction if visible, otherwise the midpoint. | Reference, edits and selection |
| Reference or Fit | Return to reference or frame the mission span, falling back to dated entries | Reference itself and event times |
| Select row, bar or group member | Open one inspector by event ID. A valid draft updates both views. | Full chart range and filters |
| Dismiss or switch view | Close the details or change the active view. Retain the selected ID. | Per-view scroll, range, inspected UT and filters |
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
| Unknown duration at 0, later start 2 | End unknown, check manually |
| [0.5,0.625) with [0.6,1.6) | Direct from 0.6 to 0.625 |
| Kerbin 21599.5 for 1 s with start 21600 | Direct for 0.5 s across the six-hour day |
| Earth −0.5 for 1 s with start 0 | Direct across 1951 D1 00:00 |

Use [the calendar parser](../../src/utils/gameTime.ts) with the exact campaign calendar. Kerbin has 426 six-hour days. RSS uses Gregorian years, day of year, 24-hour days and valid negative UT. The RSS example starts at 1950 D365 23:50 (UT −600), with the correction at UT 0. Preserve fractions and use the calendar’s actual boundaries for navigation. Do not infer dates from wall timestamps, game warp or other workspaces.

## PR 18B acceptance criteria

These are implementation requirements for consideration after the decision. Only the local interactions above, the example switcher and a simulated stale revision are interactive in this review. Campaign management, real saves, backups and recovery below are specifications.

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

In that local server open `/timeline?study=a` or `/timeline?study=b`. Append `&case=dense`, `rss`, `empty`, `checklist`, `unset` or `stale` as the case value. Use `&prep=2` for two minutes or `&probe` for deterministic checks. In the stale example edit Relay release to compare with the simulated 03:09 revision. Review parameters have no role in the product.

In another shell run [the capture and interaction script](pr18-prototype/capture.mjs) from the checkout. Use the installed Playwright Chromium or specify an existing compatible executable via `CHROMIUM`. The output directory must be new.

```sh
REVIEW_OUTPUT="$(mktemp -d)/gallery" CHROMIUM=/usr/bin/chromium \
  node docs/design/pr18-prototype/capture.mjs
```

Stop the disposable server before the repository build.

```sh
node --check docs/design/pr18-prototype/capture.mjs
npm run lint
npm run build
git diff --check ab63dfa5e1425f9dfdfe5ecdba22fb1fcb583bb1
```

## Local evidence and limits

**Base.** [PR 17 / #132](https://github.com/AntonioToni/ksp-deltav/pull/132) squash `ab63dfa5e1425f9dfdfe5ecdba22fb1fcb583bb1` was the fetched development tip. Its parent is `cb5e96d4a9b4facd8e6c7e193943de8db892536e`. The reviewed head `6d8dac863b6b95a845b206623bb5eeac36ba282d` and squash share Git tree `dc3b9678deb9839bc3ae1c99e79727111595f867`, with an empty two-endpoint diff. The computed own-key [backup fixture](../../src/campaign/backup.test.ts) survived. Neither study imports the original branch.

**Rendered critique.** Used Impeccable’s critique guidance with independent screenshot and browser review, the repo contract and direct Chromium inspection. The local Impeccable context and detector executables were unavailable. The first A phone view lost its next-action cue. The first B comparison hid part of the second intervention row. Restored a labeled next row, adjusted the hierarchy and contrast, tightened B, made Review explicit and brought its explanation above the chart on short phones. B still requires scrolling for the list at 320 px. At year scale bounded the viewport to the calendar. Corrected the unnamed group dialog and a sticky footer that obscured focused inputs. Early automation also needed a specific Mission combobox locator and a Tab assertion for Remove start.

**Walkthroughs.** Both final paths passed locally with Playwright 1.65.1 and Chromium 156.0.8078.79 on Linux. Used Node 24.22.3, npm 11.19.1, TypeScript 6.0.3 and the existing locked installation with matching lockfiles. The script runs 24 deterministic checks, desktop keyboard and compact touch paths in both studies, 27 captures and overflow checks. The curated gallery includes 26. It checks draft preview, cancellation, save, reset, filters and hidden partners, point grouping, anchor stability, setting and unsetting the reference, checklist movement, title-only editing and removal of timing. The extra B scenarios exercise simulated stale reapplication and dense view switching. No console errors, planner storage calls or nonlocal requests were observed by the harness.

- Checked 1440 × 900, 1280 × 720, 768 × 1024, 390 × 844, 320 × 568 and 844 × 390. Compared 720 × 450 CSS pixels at device scale 2 as a 200% desktop layout equivalent. Tabbed through title, Remove start, date, time and duration and checked field bounds above the commands. Used a 390 × 460 reduced viewport for keyboard pressure. Tested reduced motion, Escape and focus return. Physical phones, true browser zoom, actual software keyboards, device safe areas and assistive technology remain unverified. Only system Chromium was available. No Firefox, WebKit or physical Safari results.
- On a two-CPU quota the first dense study mounted the entire agenda under the chart. Five warm openings had median **1,082 ms**. Limiting the short agenda to five entries and comparing only intervention candidates reduced the final measured median to **236 ms** (first 236, repeats 287, 124, 236, 310, 131 ms). Another complete run measured 242 ms warm. These are elapsed browser `performance.now()` times from a programmatic marker click through two animation frames with the heading verified and inspector closed between samples. Full lanes at 1280 × 720, 500 events, local Vite development mode with React Strict Mode. These measurements include rendering and scheduling variability. They do not measure storage, physical input or a production latency target. The full agenda still mounts all entries.

**Isolation and validation.** The tested prototype checkpoint is `aa4f62b258c5e826d62d453185ce24255cb0ab74`. The remaining changes are this record and the curated captures. A clean archive install reproduced the tested sources. Its strict TypeScript check passed, and the installer refused the worktree. Capture script syntax, full lint, production build with TypeScript, whitespace checks, local Markdown targets, section links and PNG decoding passed. All **167** files in `dist` matched the pre-study `ab63dfa` build byte for byte, including the empty Timeline chunk. Neither build needed stamp normalization. Both reported the same existing warning about chunks over 500 kB. No study route, fixtures, artwork copies or prototype code entered the build. Product unit and browser catalogues and deployment tests were outside this isolated review. No hosted results were accessed.

**Decision requested** — approve B with full lanes available in one action, or A with the chronological agenda on phones. Implementation waits for that choice.
