# PR 18B · Mission Timeline

**Phone** · [Agenda](../assets/timeline/phone-agenda.png) · [Review](../assets/timeline/phone-review.png) · [Edit](../assets/timeline/phone-editor.png) · [Checklist](../assets/timeline/checklist.png) · [Timeline](../assets/timeline/phone-timeline.png)

| Local production | Timeline | Agenda |
| --- | --- | --- |
| 1280 × 720 | [Chart](../assets/timeline/timeline-1280.png) · [Maximized](../assets/timeline/maximized.png) | [Queue](../assets/timeline/agenda-1280.png) |
| 1440 × 900 | [Chart](../assets/timeline/timeline-1440.png) | [Queue](../assets/timeline/agenda-1440.png) |
| 1920 × 1080 | [Chart](../assets/timeline/timeline-1920.png) | [Queue](../assets/timeline/agenda-1920.png) |
| 2560 × 1440 | [Chart](../assets/timeline/timeline-2560.png) | [Queue](../assets/timeline/agenda-2560.png) |

[First visit](../assets/timeline/empty.png) · [Create](../assets/timeline/new.png) · [Restore](../assets/timeline/restore.png) · [Stale draft](../assets/timeline/stale.png) · [OPM + Kcalbeloh](../assets/timeline/dense.png) · [RSS Earth](../assets/timeline/earth.png) · [Reduced height](../assets/timeline/keyboard.png)

## Review the next intervention

These images use disposable campaigns restored through the public validator. No examples ship.
The [approved hybrid](PR18A_TIMELINE.md) remains the reference. The implementation uses
mission numbers because campaigns carry no portrait or reliable body association.
The [player guide](../USER_GUIDE.md#planning-a-campaign) covers first use.

1. Open a Stock campaign. Add Duna Expedition and Mun Relay from the campaign menu.
   Give the Duna correction and Mun release the intervention flag. Set the manual
   Kerbin reference to year 1, day 42, 02:50. A passive station visit at 02:54
   can come first in Agenda. The next intervention is still Duna in ten minutes.
2. [Review both actions](../assets/timeline/direct.png). Duna runs from 03:00 to
   03:04. Mun runs from 03:03 to 03:05. They share 03:03–03:04. Selecting
   Mun changes the inspector while Duna keeps the next-action position.
3. Set preparation to two minutes. Move the two-minute release to 03:05.
   Its [preparation](../assets/timeline/prep.png) now meets the last minute of
   Duna. Cancel to see the original times. Try 03:06 instead. Preparation
   starts exactly at 03:04, so the [preview is clear](../assets/timeline/clear.png).
   Save and reopen. Only the scheduled change persists.

## Controls and state

- Wide screens start on **Timeline**. The shared compact rule (width up to
  999 px, or up to 1279 px at heights up to 500 px) starts on **Agenda**.
  The explicit switch belongs to the campaign view, separate from workspace navigation.
  The current view survives rotation. On the next open the layout class picks its own
  saved choice. Only those choices, rail width, collapse and fold state enter the
  deployment-scoped `ksp-deltav:timeline-view` preference.
- A chart drag pans. The previous and next window buttons move half a window.
  Choose a ruler tick to anchor zoom there, or zoom around the centre. Fit uses
  the mission span if present, otherwise the extent of dated events. A fitted
  range never becomes a stored span. The manual clock is independent. Fold the
  queue to keep its cue, or maximize and return with Escape.
- Tab reaches the skip action, controls and one roving lane stop. Arrows move
  between lanes and markers. Page Up/Down moves a screen. Home/End reach
  the row edges and Control+Home/End the first or last row. Enter opens a group
  with pages of 25, arrow keys and Home/End. Choose an event or dismiss with Escape.
  The Agenda/Checklist rows offer another path. A compact sheet uses the existing
  expand and close controls. Escape on an editor asks before discarding.
- Agenda sorts a copy by UT, retaining stored order for ties. Earlier starts
  include past-due planned work. Checklist preserves the original undated order.
  The selected event, preview, reference, camera, filter, pagination and scroll
  state live in the workspace. Switching unmounts the unused view.
  The campaign menu's **Manage missions & order** always uses the complete
  stored lists, with up, down and one-based position controls.

## Exact scheduling decisions

[Scheduling](../../src/timeline/schedule.ts) uses original UT before any
[calendar formatting](../../src/timeline/clock.ts). Only planned/active, dated
interventions participate. A long passive cruise or overlapping mission span
does not consume player attention. Status stays manual. The next action is the
earliest ongoing or future intervention, breaking ties in stored order. With no
reference the cue identifies the first intervention.

| Case | Decision |
| --- | --- |
| Positive durations | Half-open intervals. Adjacent actions are clear. |
| Explicit zero | Point contact at the start or inside a span, never at its end. Two coincident points meet. |
| Duration absent | Only the start is guaranteed. An unknown earlier end can mean an uncertain tail. |
| Preparation | Session minutes, initially zero. Reserve the interval before each start, including preparation against preparation. Direct contact takes precedence. |
| Passive, completed, cancelled or undated | Excluded even if the player selects or filters to it. |
| Other calendars | Six-hour Kerbin and 24-hour Earth days. Earth UT −0.5 s plus one second crosses UT zero. |

The schedule is independent of selection, zoom, panning and filters. Sorted
starts, binary searches and prefix counts give O(n log n) analysis with
linear storage. A 2,000-action pileup has 1,999,000 distinct pairs. Do not
allocate that graph. A selected item's partners are computed on demand,
presented one pair at a time, with jumps for long lists. The lane renderer
limits projection to the time window and visible rows plus overscan, focus and
selection. Coincident shapes share SVG paths. Group buttons have a separate
hit area. The inspector supplies the exact contact even when glyphs coincide.

## Editing and recovery

The lazy [workspace](../../src/workspaces/Timeline.tsx) consumes the
[PR 17 API](PR17_CAMPAIGN_PERSISTENCE.md). Each campaign pins an exact
configuration and calendar independent of the planner selector. Use modification
date, configuration and short ID to distinguish same-name entries. The database
uses full identities and local generation tokens. Plans stay separate.

- The [draft converter](../../src/timeline/drafts.ts) whitelists editable fields
  for replacement commands. It keeps IDs, revisions and the original generation
  separate. Unchanged numeric inputs reuse their exact stored values. Removing
  a start, span or known duration is deliberate. Empty notes, false intervention,
  UT zero and instantaneous duration survive. A timed mission needs both bounds.
  The repository retains its 100 missions, 500 events per mission, 2,000 events,
  eight attached copies and 2 MiB backup limits.
- A timing warning is advisory. A stale write blocks Save. Broadcast, focus and
  pack-change hints prompt a fresh read. Newer reads and writes supersede old
  responses. Compare fields, discard or reapply selected values, then **Save**
  separately. A second conflict requires another review. The transaction checks
  the generation even if all notifications are lost. Preserve the draft on errors.
  If a child vanished, copy the draft or create with a fresh ID under an explicit
  owner. If the whole campaign is gone, copy the draft before leaving.
- Export contains private text and any attached plans. Restore checks size before
  reading, decodes UTF-8 strictly and shows the inspected system, name and ID
  as text. Confirm once or cancel. Incompatible systems and collisions cannot
  overwrite another campaign. Install the exact compatible system separately
  before trying again. Recovery downloads opaque unvalidated text only when
  readable. Preserve the browser profile for unsupported databases. Never clear
  storage as a repair step.

## PR 19 boundary

Keep the existing independent plan copies intact. Decide whether eight per
campaign is enough before adding capture. PR 19 owns explicit replacement,
route-order checklists with distinct visits, regeneration review, deployment
release timing and opening Signals at a chosen event. No inferred maneuver dates,
campaign URL sharing, live connection, clock progression, alarms or automatic
completion.

## Local reproduction

The base is #133's squash `50e5e5342321dc9654a2e421b20e43d3ea60a297`,
parent `ab63dfa5e1425f9dfdfe5ecdba22fb1fcb583bb1`. Its Git tree and that
of reviewed head `3f59936f9c8178fd1c7e08df83d67d45c4a0d36f` are both
`36f4ff059b35a1e6f8879e69273142a06001f918`. A two-endpoint diff was empty.

Use Node 24, the locked install and Playwright's matching Chromium or a
local Chromium executable. From the repository root, run suites sequentially.

```sh
npm ci
npm test -- src/build/plannerRoutes.test.ts src/timeline --maxWorkers=1
npm run lint
npm test -- --maxWorkers=1
npm run build
npm run test:deployment
npm run test:e2e -- e2e/timeline.spec.ts --workers=1
npm run test:production -- e2e/timeline.spec.ts e2e/campaign-persistence.spec.ts --workers=1
npm run preview -- --host 127.0.0.1 --port 4218 --strictPort
```

With only that local production preview running, use a second terminal.
The [review script](../../e2e/timeline-review.mjs) needs a fresh output directory.
Omit `CHROMIUM` for Playwright's bundled browser.

```sh
CHROMIUM=/usr/bin/chromium REVIEW_OUTPUT=/tmp/timeline-review node e2e/timeline-review.mjs gallery
CHROMIUM=/usr/bin/chromium node e2e/timeline-review.mjs perf analysis storage
```

The [fixture](../../e2e/fixtures/timeline.ts) uses synthetic UUIDs and the
repository example's system evidence. The browser restores normal campaign
JSON. RSS and the modded case get their configuration from a temporary
campaign in an isolated profile. Scheduling and storage probes inject
in-memory Vite library builds on a blank document fulfilled by Playwright.
These probes and the historical study are outside the application graph.

### Storage

One run per cell in ms on Chromium 156.0.8078.79 on Linux, two CPUs
of quota, 8 GiB cgroup. Real Stock campaigns without children, actual PR 17
deletions, fresh profile for each live count. Accumulate tombstones within
that profile. Exclude preparation. List twice, load one, measure a detached
rename (mean of 1,000 local clones and command constructions), update once
and measure the authoritative reread on receiving a broadcast. Refresh
excludes delivery time. Small values approach timer resolution.

| Live | Deleted | List | Repeat | Load | Edit | Save | Refresh |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 0 | 46.2 | 123.3 | 13.7 | 0.0152 | 57 | 21.2 |
| 10 | 10 | 88.5 | 81.6 | 3.8 | 0.0051 | 14.9 | 5.7 |
| 10 | 50 | 269.4 | 200 | 5.6 | 0.0048 | 17.5 | 5.9 |
| 50 | 0 | 206.9 | 198.9 | 7.5 | 0.0066 | 15.6 | 8 |
| 50 | 50 | 434.5 | 386 | 11 | 0.0082 | 16.5 | 8.1 |
| 50 | 250 | 1300.8 | 1272.2 | 5.8 | 0.0051 | 20.4 | 7.5 |
| 100 | 0 | 419.2 | 328.4 | 12.6 | 0.0092 | 18 | 7.5 |
| 100 | 100 | 755.3 | 1002.9 | 7.2 | 0.0097 | 27.3 | 4.8 |
| 100 | 500 | 3036.3 | 2734.4 | 10.7 | 0.0101 | 16.8 | 4.4 |

Listing traverses deleted slots too. At 600 slots both lists took several
seconds. Keep deletion tokens for stale-write safety. Investigate batching
reads separately if large histories are common. No index or schema change
here. Costs for full records with embedded plans can differ.

### Interaction measurement

At 1280 × 720, with a 45-minute window, manual 02:50 and zero preparation,
wait for fonts and idle, click the course correction marker programmatically,
then take the elapsed time to two animation frames. Verify the inspector
heading and close between samples. Alternate Agenda and Timeline with
destination checks. The larger cases use 20 × 25 and 20 × 100 events with
distant samples. The uniform and burst fixtures use 4 × 500.
No thresholds run in CI. These measurements include frame alignment and
scheduling noise and cannot predict physical input latency.

The [design-study development medians](PR18A_TIMELINE.md) for selection were
158/377/404 ms. Agenda took 237/552/505 and Timeline 214/365/296 ms. The
original 500-event replay was 317 ms. Development Strict Mode, mock state
and earlier layouts make these background information only.

The first production implementation at `8ee3f7d` measured 52/52/74 ms
for selection. The ordinary median missed 50 ms. Median continuous pan
gaps were 17/17/33 ms. The next pass kept pan previews local to the plot,
cached mission extents, avoided identical ResizeObserver updates and reused
unchanged queue rows and warnings. Its selection medians were 43/71/60 ms
and the median pan gap was 17 ms in each case. The 500-event run included
a 337 ms selection. The spread matters, especially on this shared host.

The separate pure scheduling probe timed eight batches of 20 analyses per
case. The last seven batch medians per call were approximately 0.005/0.015/0.025
ms for the ordinary and spread fixtures and 0.015 ms for the passive
uniform fixture. The all-intervention burst took 1.09 ms, with 1,999
partners for one selection. These figures exclude rendering, partner
enumeration and storage.

### Final production timings

Chromium 156.0.8078.79 on the two-CPU Linux host (Xeon Platinum 8573C,
8 GiB limit). Two independent runs of the same production build. Cells
show the first interaction in ms, then the **median** and range of seven
warm interactions. The last column gives median / longest frame gap in ms
over 30 simulated pointer moves. Each move waits for an animation frame.

| Run · events | Selection | Agenda | Timeline | Pan |
| --- | --- | --- | --- | --- |
| 1 · 18 | 79 · **50** (36–74) | 87 · **69** (45–104) | 57 · **57** (44–89) | 17 / 33 |
| 1 · 500 | 93 · **65** (51–103) | 101 · **85** (68–123) | 78 · **61** (44–74) | 17 / 50 |
| 1 · 2,000 | 129 · **56** (31–79) | 269 · **115** (59–263) | 82 · **80** (50–101) | 33 / 83 |
| 2 · 18 | 79 · **64** (58–109) | 95 · **78** (63–145) | 77 · **65** (58–91) | 17 / 33 |
| 2 · 500 | 121 · **96** (58–241) | 147 · **113** (71–142) | 87 · **67** (54–159) | 17 / 50 |
| 2 · 2,000 | 197 · **66** (56–82) | 134 · **177** (78–327) | 78 · **99** (50–136) | 33 / 33 |

Ordinary selection missed the strict <50 ms target on both runs. Both dense
selection medians met the <100 and <200 ms targets. Switching met <150 ms
except for the second 2,000-event Agenda median. Pan did not sustain 60 FPS,
especially at 2,000. Discrete zoom and half-window steps took 23–68 ms.
These are shared-host observations, with no inference about device latency.

Chromium performance counters for the whole first interaction sequence
(including closes, view changes, the drag and four discrete steps) reported
script / style recalculation / layout totals in ms of 676/608/534,
791/849/729 and 1046/1178/732 respectively. These categories can overlap.
The workspace ended at 288, 382 and 382 DOM descendants. The cost of
resizing the panel and mounting a new view is material alongside scripting.
The comparison graph is already reused through these transitions. Profile
layout and chart remounts on reference hardware before adding complexity
to the scheduling algorithm.

### Production dimensions

Measurements use the time columns below the ruler, excluding the label
rail. Row counts include only complete rows in the initial queue.

| Window | Timeline plot | Upcoming rows | Agenda plot | Agenda rows |
| --- | ---: | ---: | ---: | ---: |
| 1280 × 720 | 1024 × 270 | 3 | 738 × 405 | 6 |
| 1440 × 900 | 1152 × 402 | 4 | 898 × 585 | 9 |
| 1920 × 1080 | 1610 × 525 | 5 | 1298 × 765 | 11 |
| 2560 × 1440 | 2250 × 837 | 5 | 1938 × 1125 | 15 |

The desktop Agenda column remains 312 px throughout. Compared with the
1280 × 720 study, both plot widths match. Timeline gains 2 px in height,
Agenda 4 px and maximized mode 1 px (1214 × 472). Agenda starts with six
complete rows on a 390 × 844 phone. The reference stays visible above the
queue and the editor keeps Cancel and Save above the compact navigation.

[320 × 568](../assets/timeline/narrow.png) shows three full rows and
[768 × 1024](../assets/timeline/tablet.png) shows nine. The stricter
short-screen count starts at the top after each resize. At
[844 × 390](../assets/timeline/landscape.png) and 568 × 320 only one full
row fits. In [720 × 450 at 2× scale](../assets/timeline/zoom.png) two fit.
This approximates 200% zoom on a 1440 × 900 display. The harness scrolls
to the final item at each narrow, landscape and tablet size. It also checks
the 390 × 460 editor. No horizontal overflow was detected in the probed
containers. Device emulation cannot establish actual keyboard, safe-area
or screen reader behaviour.

### Build and isolation

Tested production source `7d875d3311b013b3980dd94972318ba77931b4f0`.
The historical design head with the same tree as the base supplies the
comparison build. Main JS grew from 272.37 to 272.69 decimal kB gzip.
The old Timeline placeholder was 612 bytes uncompressed. The new lazy
entry is 84.56 kB JS (27.84 gzip) and 20.45 kB CSS (5.18 gzip).
A clean Mission navigation did not request the Timeline or campaign JS.
Vite's existing large main chunk warning remains. No release settings,
security policy, shared plan transport or campaign schema changed.

### Local test record

Used Node 24.22.3, npm 11.19.1, the existing `npm ci` installation
from an identical lockfile, Vitest 5.1.2 and Playwright 1.65.1. Chromium
ran both Desktop Chrome and Pixel 7 emulation, one worker, normal
retain-on-failure tracing, 30-second test timeout and no retries. Neither
Playwright Firefox 1572 nor WebKit 2388 was installed on this image.
No physical phone, real IME, hardware keyboard or assistive technology
was available. Only local servers and synthetic campaigns were used.

- The new [unit tests](../../src/timeline/schedule.test.ts) and companion
  clock, draft and chart tests passed 63/63. They include the 35 design
  probes, an independent pairwise reference on 40 seeded small schedules,
  read supersession, draft conversion and the coincident burst.
- The first full run passed 2,114/2,115. The Timeline registry/template
  assertion ran across an in-progress page metadata edit. With registry
  and HTML aligned, that file plus Timeline passed 70/70. The final full
  run passed 2,115/2,115 in 100 files (171.29 seconds, one worker).
- Repository lint, the strict TypeScript production build and 86 local
  deployment tests (61 Node, 25 Python) passed. Local document links,
  anchors, PNG decoding and build contents were checked separately.
- The first development run passed 14/22. Both projects exposed three
  harness assumptions about select values, an ambiguous mission label
  and task position. The fourth failure was real. Browser Back could
  unmount the editor before the player declined to leave. Navigation now
  asks before changing the subscribed route. A stale local Vite lock
  prevented one restart before tests ran. The four affected journeys
  then passed 6/8. Both projects retained the draft but lost keyboard
  focus after rotation and declined navigation. Restoring editor focus
  and asserting it before Escape brought the final targeted run to 2/2.
  These were separate runs, with no full green development rerun implied.

The [Timeline journeys](../../e2e/timeline.spec.ts) include actual campaign
creation, export and clean restore, repeated edits, hidden partners, preview
and cancel, concurrent pages with and without notification, stale restore,
delete and recreate, simulated quota exhaustion, invalid files, keyboard
groups and reaching the last undated event. The separate PR 17 fixture
exercises transaction abort and recovery without altering a real profile.

The broader local production command uses the preceding build and local
Wrangler. It selects the following cases explicitly.

```sh
npm exec --no-install -- playwright test --config=playwright.production.config.ts \
  e2e/timeline.spec.ts e2e/campaign-persistence.spec.ts e2e/workspaces.spec.ts e2e/saved-plans.spec.ts e2e/working-plan.spec.ts e2e/body-library.spec.ts \
  --grep 'timeline.spec.ts|campaign-persistence.spec.ts|retains the document|a Network edit is protected|loads and refreshes /timeline|loads and refreshes /commnet|Signals opens without|protects named saves from|StrictMode keeps one working|persistently restores a mission|searches collapsed modded paths' --workers=1
```

First local production run passed **58/58** in 11.3 minutes. Each project
passed all 29 selected cases. Both used the same build and server.

| Suite | Desktop | Mobile |
| --- | ---: | ---: |
| Timeline | 11 | 11 |
| Campaign persistence | 9 | 9 |
| Bodies search | 1 | 1 |
| Named and working plans | 3 | 3 |
| Workspace navigation, legacy CommNet, Signals and Network | 5 | 5 |

The observer fixture injects development React to exercise Strict Mode.
That case checks lifecycle, while public routes load the real production
bundle. The existing named-save mobile case took 28.6 seconds. No limits
were changed. This is targeted regression coverage. It excludes the full
browser catalogue, hosted environments and a new historical release rollback
rehearsal. Legacy plan navigation, older frozen input, storage isolation
and the existing snapshot retention cases ran locally.

After the tested product commit, the gallery script was corrected to count
only visible rows after changing screen sizes and rerun. The resulting
screenshots, measurement correction and documentation are the only
subsequent changes. The shipped output scan found no design study,
test harness, synthetic campaign strings or kRPC module.
