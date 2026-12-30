# PR 18B · Mission Timeline

## Final Timeline and CommNet review

[Exact time on phone](../assets/timeline/refinement/exact-phone.png) · [Laptop](../assets/timeline/refinement/exact-laptop.png) · [Event fields](../assets/timeline/refinement/spaced.png) · [Preparation](../assets/timeline/refinement/saved-start.png)

The reviewed head was `e0b1e922ffd6ef79c173d3f03e9344384e561ac9`
(tested source `9f111d7d14dd4f701954d3c171cac531c1520bab`). The earlier
`c5cb68d` comparison below was another revision of this PR. This pass
also tested the actual development base
`50e5e5342321dc9654a2e421b20e43d3ea60a297` independently.

### What to try

Each of the five new Timeline journeys failed at the expected step on
the reviewed desktop build.

- Move a planned intervention from Kerbin Y1 D1 00:01 to 00:10 in the
  editor. Try five minutes of preparation. Previously Cancel could leave a
  start of −240 s and show “Outside calendar” until campaign re-entry.
  Apply now checks the saved schedule as well as a proposed event. It
  explains which start prevents the change and keeps the previous setting
  and unsaved edit. Cancel or discard is safe. Save 00:10 first and five
  minutes works, including on re-entry. Preparation stays in this tab.
- With no reference, Tab through blank Year and Day to change preparation
  alone. Previously blur raised a spurious year error. A partial date
  still requires completion. A midnight reference at UT zero is set.
- Locate 03:00:45.5 in the 45-minute window or inspect an exact reference
  at ten-minute zoom. The old chip lost seconds or a fraction. The chip and
  the accessible description of **Add at this time** now match the proposed
  time. The editor receives the underlying UT through Save and reopen.
  Range labels remain short. Pointer proposals still snap to minutes or
  whole seconds at fine zoom, including fallback edges after panning.
- Press two pixels inside a lane, cross the ruler before the five-pixel
  threshold, release over the toolbar and hover back. Real mouse input
  changed the reviewed preview from 895500 to 895576.46484375. Leaving
  before capture, movement without a primary button, cancellation, lost
  capture or blur now cancels the gesture and pending frame. Normal release
  still commits. Check the range, next marker activation and return from
  Agenda.
- At 1280 × 720 the Time input touched Duration. The gap is now 8 px
  with the same widths. At 390 × 844 the existing 6 px spacing stays.

### Legacy CommNet investigation

In separate detached worktrees with identical locked dependencies, build
each revision with `npm run build`, then run the unchanged
[restoration journey](../../e2e/planning-snapshots.spec.ts#L166).

```sh
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/planning-snapshots.spec.ts --grep "restores unfinished calendar fields" --workers=1
```

| Local production, one worker | Desktop | Pixel 7 emulation |
| --- | --- | --- |
| Review e0b1e92 | timeout 36.0 s | timeout 36.9 s |
| Development 50e5e53 | timeout 32.6 s | timeout 34.6 s |
| First sliced sweep | pass 26.1 s | pass 26.9 s |

The 30 s limit includes the setup within the test. Reported durations
include cleanup. At the review head the deadlines fell at the error
check after day 214 and during sequential typing respectively. On
development they fell at the restored year and the day 214 check.
No value mismatch was established. The prior 48/50 is retained below.

A temporary local probe timed the actual Vite fixture bundle, including
both mounts and restoration. One desktop pass per build, milliseconds,
without test-runner traces. Build of the injected bundle took 2100 / 2169 ms
separately. Timers around the planner render through layout effects include
child work and synchronous calculation. The action column also includes
browser and driver waits. The clocks overlap and are not additive.

| Step | Review → first fix, wall | Planner → layout effect | Synchronous sweep |
| --- | --- | --- | --- |
| Mount, open, first simulation | 1859 + 1618 + 2381 → 2161 + 1850 + 2116 | 560 → 455 | 126 → 167 |
| Date mode | 4181 → 232 | 3931 → 53 | 3559 → 0 |
| Year 8 | 3073 → 418 | 2973 → 169 | 2893 → 0 |
| Partial date and capture | 778 → 682 | 265 → 191 | 0 → 0 |
| Remount, open, simulation | 724 + 1209 + 4421 → 808 + 1223 + 1555 | 2446 → 359 | 2255 → 0 |
| Check restored draft | 182 → 179 | 0 → 73 | 0 → 0 |
| Complete day 214 | 2450 → 228 | 2185 → 65 | 2034 → 0 |
| Closest and capture | 237 → 4402 | 65 → 164 | 0 → 0 |
| Clear Time | 134 → 212 | 51 → 87 | 0 → 0 |
| Type ten characters | 7169 → 1189 | 6792 → 680 | 6018 → 0 |
| Capture incomplete prefix | 278 → 212 | 152 → 50 | 0 → 0 |
| Reconcile UT | 2494 → 362 | 2321 → 66 | 2236 → 0 |
| Close page | 46 → 56 | — | — |

Input to keyup for successive characters in `01:02:03.5`, in ms:

```text
key        0   1   :   0     2   :   0     3    .     5
review    77  51  44  36  2200  77  63  1974  303  2143
first fix 68  67 154  64    92  89  56    62  122    76
```

The three valid prefixes advanced windowUT. Synchronous legacy sweeps
accounted for 2096, 1864 and 2058 ms. Selected-point calculations took
about 2 ms combined on each build. Direct `/commnet` typing took 9092 →
976 ms, a separate diagnostic that omits fixture restoration.

The selected point, text and plan capture remain immediate. The legacy
dated graph now yields within its existing sampler. Input changes cancel
superseded batches. Only matching results can supply the graph and
extrema. A partial date hides them. The wait moved to where a graph
result is actually required. The Closest step above includes about 2398 ms
of scheduled work (the probe also counts envelope batches), plus yielding,
render and actionability waits. During typing the scheduled batches took
about 26 ms with no intermediate publication. The journey checks
`69015723.123456`, navigation without moving windowUT, `01:02:03.5`,
the unfinished `01:02:` and UT `0.125` → `00:00:00.125`.
The legacy and synchronous paths consume the same sample sequence,
refinement, transition retention, extrema and budget fallback. The
standalone Signals date sampler remains separate.


A local comparison loaded the reviewed and revised modules separately
with Vite. All 11 complete outputs matched by deep equality, including
the samples, blockage transitions, extrema and messages. Stock
Kerbin–Duna actual date inputs used UT 0, 69015723.123456, 69015720,
69015723, 69015723.5, 0.125 and −0.5. Other probes covered phase,
circular, overview and an invalid body. The negative input tested the
calculator directly, outside the Kerbin calendar UI. This sample supplements
the unit suite. The temporary profiling hooks were outside the checkout.

### Waiting for navigation

The first fix passed in isolation and still timed out in **both** projects
in the related sample (48/50). Desktop reported 34.5 s, mobile 33.7 s
including cleanup. Closest waited 4336 / 4275 ms. Sequential typing took
1862 / 1395 ms. Both traces show the final UT assertions finishing without
a mismatch roughly 590 / 891 ms **after** teardown started. They count
as failures.

The legacy date path now posts the next 8 ms batch with
`scheduler.postTask` where available. Other callers and browsers without
this API retain the existing timer. A cancelled queued task returns before
advancing the iterator. This avoids paying the nested timer delay after
each batch while still yielding to input. It adds no debounce or delay to
the selected point.

In a second paired desktop probe using the same injected fixture, only
the continuation method varied. Rounded total gaps between scheduled
batches during Closest fell from 1059 ms to 103 ms. The timer pass spent
1812 ms on 210 batches and the posted pass spent 2236 ms on 246 batches.
Closest took 3244 → 2722 ms. Typing took 716 → 762 ms with no
intermediate publication. One sample per variant cannot predict end-to-end
latency under contention.

### Local validation of the final pass

First checkpoint [758c68a](https://github.com/AntonioToni/ksp-deltav/commit/758c68a9583c1f02c225d94f0d56f0e8bb137eb2)
includes Timeline commit [f908206](https://github.com/AntonioToni/ksp-deltav/commit/f90820675a5c22f836d0e92326d2c0e8c42cf309).
Node 24.22.3, npm 11.19.1, Vitest 5.1.2 and Playwright 1.65.1 used the
existing lockfile. Chromium 156.0.8078.79 on Linux, two CPUs and 8 GiB,
desktop and Pixel 7 emulation, one worker, standard retain-on-failure
traces, no retries. The first production spot check preceded the final
adjustment to preserve the phone gap and gate pending work on valid
geometry. It passed 14/14, including reopening after invalidating a
graph, typing sequentially, checking the final marker, midpoint and
Closest. On 758c68a the isolated restoration journey
passed again in 25.8 s desktop and 25.0 s mobile. The final tested code is
[c4b40be](https://github.com/AntonioToni/ksp-deltav/commit/c4b40becd0a08f9572eb7b866adb1ef10d83e8ec).
After the complete Timeline runs, the only code change was the opt-in
task queue for the dated CommNet graph and its cancellation test. Later changes
are review text and synthetic captures only.

| Local check | Result |
| --- | --- |
| Focused campaign, Timeline, calendar and signal units | 152/152 initially, then 153/153 including queued cancellation |
| Full Vitest | 2,131/2,131 at 758c68a and 2,132/2,132 at c4b40be, both first attempts, 100 files |
| ESLint, TypeScript, production build | Passed. Existing Vite chunk warning. Timeline JS gzip 31.42 → 31.67 kB, CSS 5.38 → 5.40 kB. |
| Local deployment tests | 61 Node + 25 Python passed on both commits |
| Timeline on 758c68a | Development 68/68 and production 68/68, each first attempt, 34 per project |
| Isolated calendar journey on c4b40be | 19.9 s desktop, 20.4 s mobile, both passed |
| Related production sample | First 48/50 at 758c68a. Final 50/50 at c4b40be, 25 per project. Calendar case 20.5 / 21.8 s. |
| Orbital Signals on c4b40be | 34/34, 17 per project. The invalidation and reopening test passed in 15.7 / 16.8 s. |
| Interplanetary Signals on c4b40be | 28/28, 14 per project. Run separately from Orbital Signals. |

The full 50-case sample took 10.2 min on the first attempt and 6.5 min
on the final run. Host speed varied even on unrelated cases. Only the
paired probe isolates the reduction in time spent between graph batches.

The two legacy UI files together passed 61/62 on 758c68a.
[Mission and local relay inputs](../../e2e/interplanetary-signals.spec.ts#L382)
timed out on desktop at 35.8 s including cleanup. Mobile passed in
23.3 s. This journey uses phase, so the new date queue is inactive.
Matched isolated production runs passed on 50e5e53 (24.9 / 23.9 s)
and c4b40be (21.9 / 22.7 s). The final file run took 27.6 /
27.9 s for this case. The first timeout remains unexplained. Leave the
30 s limit intact. On recurrence, separate the Mission reserve changes
and tab/reopen costs in the trace before considering another change.

These results support maintainer review. The date restoration failure
no longer reproduced in the final isolated and related runs. Slower
hosts remain a risk. The fallback timer path was exercised locally,
without a physical phone, physical keyboard or screen reader. No hosted
results were queried. The route, storage formats, session-only clocks,
calculation rules, tracing and test limits remain unchanged.

### Chart responsiveness

Matched local production builds at e0b1e92 and 758c68a using the existing
[review harness](../../e2e/timeline-review.mjs) on a 1280 × 720
45-minute chart. One browser at a time, review then candidate, then
the reverse order because of the dense frame gaps. Each pan comprises
30 synthetic primary-button moves, one per animation frame. Each
selection column gives the warm median of seven marker clicks after
one cold sample, checking the heading after two frames and closing
between samples. All times are milliseconds.

| Events | Review pan median / max | Candidate pan median / max | Review → candidate selection |
| --- | --- | --- | --- |
| 18 | 17 / 17 | 17 / 50 | 51 → 37 |
| 500 | 17 / 100 | 17 / 83 | 50 → 46 |
| 2,000 | 17 / 33 | 33 / 67 | 52 → 55 |
| 18 repeat | 17 / 50 | 17 / 33 | 47 → 39 |
| 500 repeat | 17 / 33 | 17 / 33 | 71 → 62 |
| 2,000 repeat | 17 / 33 | 17 / 150 | 47 → 57 |

The first 2,000-event candidate pan had 18 gaps over 17 ms versus
two on review. In reverse order it had four versus five, with the
largest stall on the candidate. The higher median did not repeat,
but occasional dropped frames remain. The guard checks the active
pointer and button before projection, without adding layout reads.
Both candidate runs met the warm selection targets. Individual view
switches took up to 196 ms. These local checks cannot establish
steady 60 FPS or physical touch latency.

Use the [existing commands](#repeat-the-local-checks) for the four
Timeline files, 50 related cases, build, local deployment tests and
preview harness. This pass also used the following commands.

```sh
npm test -- src/timeline src/campaign src/utils/gameTime.test.ts src/planning/signalTime.test.ts src/utils/orbitalSignals.test.ts src/utils/orbitalEnvelope.test.ts --maxWorkers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/timeline-chart.spec.ts e2e/timeline-editing.spec.ts e2e/orbital-signals.spec.ts --grep 'requires preparation to fit|allows tabbing through optional clock|locating a precise event|an exact reference tick|leaving a lane before capture|keeps filters while adding|publishes only the last dated sweep' --workers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/orbital-signals.spec.ts e2e/interplanetary-signals.spec.ts --workers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/interplanetary-signals.spec.ts --grep "preserves mission and local relay inputs" --workers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/orbital-signals.spec.ts --workers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/interplanetary-signals.spec.ts --workers=1
```

## PR #134 refinement

Historical record through e0b1e92. The final pass above supersedes the
legacy timeout assessment.

[Phone Agenda](../assets/timeline/refinement/phone-agenda.png) · [Add](../assets/timeline/refinement/phone-add.png) · [Laptop](../assets/timeline/refinement/timeline-1280.png) · [Agenda](../assets/timeline/refinement/agenda-1280.png) · [Chart menu](../assets/timeline/refinement/menu.png) · [Prefilled event](../assets/timeline/refinement/prefilled.png)

The starting branch was `c5cb68d1b11faf9dab234e76f07334a20cb04624` on
`50e5e5342321dc9654a2e421b20e43d3ea60a297`. The app matched the earlier
tested `7d875d3`. The original implementation review follows this section.

### Walkthrough

1. Open a populated campaign. On wide screens use **+ Mission** beside
   **+ Event**. On compact screens open **+ Add**. The first mission
   still has a direct action. Add a mission with only Y1 D250 and Y2 D10
   in its span. Each time is independently editable. The stored bounds
   are 5,378,400 and 9,396,000 Kerbin UT seconds.
2. Fit a one-hour Relay span starting at Y1 D234 midnight. Right-click a
   third of the way along the lane. The guide and menu propose 00:20.
   **Add event here** fills the mission and date. Cancel to leave the
   window and record alone. **Zoom in here** keeps the clicked fraction.
3. Shift+F10 or the context key opens the same menu from the roving
   keyboard stop. On touch, inspect a ruler tick and use **Add at this
   time**. Check the owner. A long press is unnecessary. The pointer
   proposal uses the nearest visible minute, or whole second at five to
   ten minutes. Existing events keep their exact times.
4. Set five minutes of preparation without a date. An intervention at
   00:20 needs attention from 00:15. Switch campaigns and return.
   **Unset clock** keeps preparation. Cancel drops only pending dialog
   changes. A new tab or reload starts fresh.

### What changed and how to verify it

The report supplied descriptions of the laptop captures. These pairs are
fresh local production renders using synthetic data, with classic scrollbars.
The reviewed build could not retain the five-minute buffer on re-entry.

| 1280 × 720 | Reviewed | Revised |
| --- | --- | --- |
| Second mission | [Toolbar](../assets/timeline/refinement/before-toolbar.png) | [Toolbar](../assets/timeline/refinement/toolbar.png) |
| Paired span | [Empty times](../assets/timeline/refinement/before-span.png) | [Midnight](../assets/timeline/refinement/span.png) |
| Scheduled event | [Time required](../assets/timeline/refinement/before-event.png) | [Date alone](../assets/timeline/refinement/event.png) |
| Preparation only | [Before](../assets/timeline/refinement/before-prep.png) | [Session scope](../assets/timeline/refinement/prep.png) |
| Expanded fields | [Horizontal scroll](../assets/timeline/refinement/before-fields.png) | [Equal gutters](../assets/timeline/refinement/fields.png) |
| Custom zoom | [Truncated](../assets/timeline/refinement/before-custom.png) | [Compact](../assets/timeline/refinement/custom.png) |

**Draft safety.** The original two-page browser probe loaded a changed
Mission working plan through the actual notice. The parent replacement
key unmounted the campaign, losing title, notes and fractional start.
The shell now keeps its key if a replacement publishes on Timeline,
including asynchronous recovery. Dialogs remain keyed to the replacement.
Other workspaces keep their reset. No dirty campaign fields are written
to the working plan or stashed in persistent storage. The
[navigation tests](../../e2e/timeline-navigation.spec.ts) compare the
raw committed slot before and after the notice, then explicitly save a
valid edit or cancel an incomplete edit.

**Traversal.** In the original browser probe a declined Back shortened
history from five entries to four and removed Signals from Forward.
The guard now restores the original entry using the signed difference
in Navigation API indices. The fallback tracks app-created route entries
and the existing Bodies offset. It cannot index arbitrary third-party
history entries in older browsers. Repeated declines, Forward, two-step
traversal, unrelated state, query and fragment, modified clicks and
declined unload are covered separately.

**Clock ownership.** A page-local map stores applied settings by full
campaign ID with the calendar and repository token. Confirmed edits in
this workspace carry them to the new token. Deletion forgets them. The
same backup restored later has a different token. An unseen external
generation is also treated as fresh because it cannot be distinguished
reliably from a restore. The conservative reset may require reapplying a
clock after loading another tab's record. Pending text never enters the
map. Invalid preparation on re-entry is reset with an explanation.
No new database, persistent preference, URL or backup field is involved.

**Precision.** A starting module probe returned an overlap from
885600.6 to 885600.6000000001 and chose A at B's start. The
[decimal helper](../../src/timeline/precision.ts) uses the shortest
decimal spelling of each stored JSON number. Whole seconds use exact
integer operations. For fractional schedules the comparison index uses
a common decimal denominator of 10³²⁴, sufficient even for 5e−324.
An integer comparison happens before conversion of the result back to
seconds. There is no proximity tolerance. A positive width is carried
separately when two endpoints round to the same representable UT.
No conversion can recover digits already lost in a stored Number.
The [oracle tests](../../src/timeline/schedule.test.ts) compare against
independent small schedules and retain the 1,999,000-pair burst.

The corrected example has no contact, summary or shared band and B is
next at 00:00:00.6. Known nonzero contacts below a millisecond display
as **&lt;0.001 s**. Exact input and conflict details keep seconds. Relative
labels use at most millisecond precision. Rulers and range labels omit
fractional noise. A one-day window starting at 5,017,468.095369393
renders **Y1 D233 · 01:44 – Y1 D234 · 01:44** without moving the camera.
Thirty and ninety days count elapsed campaign days. The shared calendar
parser still rejects incomplete input. Signals hints now explain optional
seconds and its defaults and UT calculations are unchanged.

**Interaction.** A module probe placed a new 03:00 event outside both a
five- and ten-minute window. Save now keeps an already-visible time or
moves the start one third of the current span before the event, clamped
to calendar bounds. The chart reveals the owning row. A filtered save
offers an explicit reveal. A real four-minute bar on the reviewed plot
ignored clicks 120 and 230 seconds into the burn. Both now open details.
Overlapping targets use a chooser. Geometry is read for an activation,
not repeatedly for pointer motion. The previous Collapse action reopened
the same details. The corrected cue closes them and restores focus.
Deletion previously only named the event, owner and campaign. Review
now includes precise time or unscheduled status, stored position and
an ID suffix. Only the original stable ID and revision can be deleted.

### Form audit

The reviewed 1280 × 720 results panel measured 332 px inside its border.
With a vertical scrollbar the scroll area had a 317 px client width
and 323 px scroll width. The first oversized child was the Status select
inside the expanded disclosure. Its 285 px content width plus padding
and borders occupied 307 px. The other selects and textareas behaved
the same. The collapsed editor did not have this mismatch. The fix sets
border-box sizing directly on the native controls, permits shrinking
and limits textarea resize to the vertical axis. The revised 285 px
controls leave 16 px on each side. The final message ended 14 px above
the sticky commands at full scroll. The reported footer overlap was not
reproduced at the bottom of that viewport. No overflow masking or panel
widening was needed.

| Area | Representative rendered shells and disposition |
| --- | --- |
| Mission | Landing & Capture fields and notches measure 12 px. Origin and destination buttons use 15 px, the disabled Swap button 50%. |
| Network & Deployment | Orbit altitude with units, body, antenna, relay count and Advanced radio/clearance settings have 12 px outlined roots and notches. |
| Signals | Basic and Advanced in Path and System show 12 px outlined roots and notches on the body, antenna and orbit fields. Calendar outlines also measure 12 px with invalid Kerbin input. |
| Timeline | The reviewed outer fieldsets had 0 px radius and native inputs 9 px. Both fieldsets, text inputs, standalone selects and textareas now use the scoped 12 px treatment. |
| Bodies | The visible search wrapper measures 12 px empty and with a focused query. The inner search input does not draw the shell. |
| Plans | The portalled Save as name field and notch measure 12 px empty and filled with keyboard focus. |
| Planet packs | System selector and import/export actions use 12 px, menu rows 0 and Add-ons and Custom packs tabs 6 px. The Add-ons settings are switches. No editable text field appeared in the empty Custom packs panel. |
| Legacy CommNet | Body, relay, orbit and radio controls in the relay dialog use 12 px roots and notches. |

Measurements use the element drawing the border. No app-wide CSS selector
was added. Grid seams, compact toggles and chart glyphs remain intentional.
The sample does not cover every disabled control, installed pack or
operating-system native select popup.

The audit used Impeccable's field and overflow guidance, computed styles
and rendered inspection. On a direct cold visit, local Timeline scripts
and styles were delayed 300 ms with the browser cache disabled. Opening
the editor after fonts settled, returning via Bodies and revisiting warm
all showed 12 px control borders. No asset errors or late radius changes
were observed. The square outlines came from the fieldset rules.

The expanded editor had zero horizontal excess across the measured
1280 × 720, 1366 × 768, 1536 × 700 and 1920 × 1080 layouts. The same
held at 320 × 568, 390 × 844, 844 × 390 and the
[390 × 460 reduced-height simulation](../assets/timeline/refinement/add-390x460.png).
The narrowest control inset was 15.6 px. At full scroll the final error
cleared the actions by 9.3–14 px. At 1280 × 720 we also doubled root
text size. Effective 1024 × 576, 853 × 480 and 640 × 360 viewports
simulate the space left by 125%, 150% and 200% zoom. Actual browser
zoom and a device keyboard remain unverified.

### Production observations

The 1280 × 720 default chart kept 1024 × 270 px of plot, Agenda 738 × 405
with a 312 px queue, maximized 1214 × 472. The 390 × 844 default Agenda
still fit six complete rows. All 29 review captures passed the existing
overflow and layout checks. Initial Mission did not request Timeline.
The deferred Timeline JS went from 27.84 to 31.42 kB gzip. Main JS is
273.19 kB gzip. The existing large-chunk advisory remains.

Two extra local Chromium walkthroughs used disposable campaigns. With
five minutes of preparation and no clock, A's 00:20 intervention showed
00:15 preparation and a preparation collision with a 00:24 intervention.
B kept its own two minutes. Returning to A restored the cue and shading.
Previewing 00:27 cleared the warning and Cancel preserved exported JSON.
Repeating with two clocks kept A's fractional time and B's 02:50. A
second tab started unset with zero preparation. A panned chart with 500
events in 20 lanes selected the last of two identically named owners in
both Timeline and Agenda. Cancel retained scroll and zoom. Resize closed
the menu. An active draft blocked another chart action.

#### Timings in milliseconds

The [production harness](../../e2e/timeline-review.mjs) ran alone on
Chromium 156.0.8078.79, Linux Xeon 8573C, two CPUs, 8 GiB, 1280 × 720,
45-minute range, using the same distributions and local Vite preview.
Each cell gives the first sample, then **warm median** (range, seven
samples). The script activates the correction marker, waits two animation
frames, verifies the heading and closes it before the next selection.
Pan gives median / maximum frame gaps across 30 synthetic moves.

| Revision · events | Selection | Agenda | Timeline | Pan |
| --- | --- | --- | --- | --- |
| Reviewed · 18 | 88 · **59** (43–69) | 68 · **52** (40–87) | 36 · **45** (38–54) | 17 / 50 |
| Reviewed · 500 | 75 · **43** (33–52) | 78 · **63** (59–79) | 62 · **45** (39–98) | 17 / 33 |
| Reviewed · 2,000 | 60 · **44** (38–71) | 84 · **64** (56–73) | 71 · **43** (40–110) | 17 / 50 |
| Revised · 18 | 91 · **42** (38–49) | 155 · **58** (52–116) | 80 · **61** (41–102) | 17 / 117 |
| Revised · 500 | 57 · **42** (35–49) | 58 · **60** (50–77) | 35 · **46** (37–59) | 17 / 33 |
| Revised · 2,000 | 51 · **56** (39–89) | 59 · **61** (49–107) | 44 · **41** (36–88) | 17 / 17 |
| Repeat · 18 | 59 · **37** (33–45) | 51 · **42** (38–59) | 46 · **38** (28–78) | 17 / 17 |
| Repeat · 500 | 81 · **52** (34–59) | 103 · **53** (39–90) | 50 · **38** (33–50) | 17 / 33 |
| Repeat · 2,000 | 69 · **43** (30–80) | 66 · **62** (38–83) | 47 · **55** (41–79) | 17 / 17 |

Both revised runs met the warm selection goals of <50, <100 and <200 ms
and the 150 ms switch goal. The first ordinary Agenda switch took 155 ms.
The first revised ordinary run also had 14 pan gaps over 17 ms. We
repeated the complete measurement because of those stalls. Total ordinary
layout/style/script time reported by Chromium went from 546/716/811 to
272/288/508 ms on unchanged code. Dense pan was steadier, though the
500-event case still dropped frames. These runs do not establish steady
60 FPS or a sustained speedup. At 2,000 events selection moved from
44 to 56 and back to 43 ms. There was no repeatable regression justifying
a new rendering path. The chart added five nodes at each size. Hit testing
runs at activation, and the scheduler retains its sorted summary index.

In a separate local probe, Playwright clicked the marker center with the
mouse or pressed Enter on the focused marker. A capture listener measured
trusted click to two frames and checked the same heading. Mouse warm
medians (ranges) were 34 (28–97), 31 (30–34) and 45 (27–65) ms. Enter
gave 38 (27–41), 45 (36–64) and 34 (30–75) ms. Seven warm samples per
input and size exclude the first click and any time before dispatch.
These measurements cannot quantify physical input latency.

The original roughly three-second listing at 100 campaigns and 500
deleted rows remains a separate storage follow-up. There was no change
to tombstones, indexing, the database or backups.

### Validation of the refinement

Tested code `9f111d7d14dd4f701954d3c171cac531c1520bab`. The following docs and image
commits do not change app or test code. Node 24.22.3, npm 11.19.1,
Vitest 5.1.2 and Playwright 1.65.1 used the existing locked install.
Local Playwright used Chromium desktop and Pixel 7 emulation with one
worker and the standard limits and retain-on-failure traces.

| Local check | First attempt | Follow-up |
| --- | --- | --- |
| Focused Timeline, campaign and time tests | 110/111. The new invalid-preparation fixture used a passive event. | Corrected to require intervention, 111/111. |
| Full Vitest | 2,130/2,130, 100 files, one worker | No retry |
| Lint | Five React compiler memoization errors on the new chart callbacks | Passed after using the validated mission ID and a boolean for open details. |
| Strict TypeScript and build | Passed on `c38296c` | Passed on the tested code |
| Deployment scripts | 61 Node + 25 Python passed | No retry |
| Development Timeline | 58/58 on `c38296c`, 29 per project | After the callback fix, 8/8 chart cases on the tested code. |
| Production Timeline | 58/58, 29 per project | No retry |
| Related production regressions | 48/50, 24 per project | Same two timeouts on both refs. See below. |

Earlier, during focused scheduler development, a decimal test literal
rounded to the same stored number as its neighbor. That run passed 52/53.
Using a distinct representable input gave 53/53. The production arithmetic
still has no epsilon. The development server emitted the known Mission
Emotion `:first-child` warning. There were no changes to timeouts,
retries, traces, workflow definitions, security settings or dependencies.

The related sample includes campaign backups, concurrency, storage
failure and isolation, named and working plans, frozen links, Mission,
Network, Signals calendar entry, Body Library history, legacy CommNet
and workspace navigation. This is a scoped sample of the browser suite.
Firefox and WebKit binaries were unavailable. Physical devices, physical
keyboard and screen reader behavior remain open. No hosted results were
requested. The draft stays open for maintainer review.

#### Legacy test timeout at the previous review

[Restores unfinished calendar fields and reconciles calendar and UT edits](../../e2e/planning-snapshots.spec.ts#L166)
ran out of its 30 seconds in both projects. In every run the input was
present. After restoring the unfinished date, reconciling day 214 and
navigating to Closest, the test reached `pressSequentially('01:02:03.5')`.
The timeout occurred during typing. Reported test times include cleanup.

| Local production | Desktop | Pixel 7 emulation |
| --- | --- | --- |
| First related sample | 34.3 s timeout | 34.1 s timeout |
| Unchanged candidate, isolated | 34.0 s timeout | 35.4 s timeout |
| Reviewed `c5cb68d`, isolated | 33.9 s timeout | 34.3 s timeout |
| Separate direct CommNet typing probe, candidate | 26.7 s pass | 25.0 s pass |

The reviewed comparison used a Git archive, the identical lockfile,
a local Vite build and the same production project configuration. The
first archive build lacked the tracked social preview PNG. Restoring
that file from the same commit fixed setup. For the isolated comparison
run the following after building each revision.

```sh
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/planning-snapshots.spec.ts --grep "restores unfinished calendar fields" --workers=1
```

Local traces show multiple multi-second field updates before typing.
The same failure on the starting revision rules out attributing it to
these changes alone. The extra probe used the standard time and trace
settings and opened **/commnet → Advanced → Signals → In-game date**
directly. It entered the full precise time key by key, left `01:02:`
incomplete, then entered UT 0.125 and verified Y1 D1 00:00:00.125.
It did not repeat the two fixture mounts. The full legacy journey
remains unverified past typing on this machine. Profile the existing
simulation updates and restore cost separately. The test and numerical
engine are unchanged.

### Repeat the local checks

Use Node 24, the checked-in lockfile, Chromium and the two standard
Playwright projects. Run one command at a time in the repository root.
The production config serves the local production build through Wrangler. Use a
fresh directory for the separate preview script below.

```sh
npm test -- src/timeline src/campaign src/utils/gameTime.test.ts --maxWorkers=1
npm run lint
npm test -- --maxWorkers=1
npm run build
npm run test:deployment
npm run test:e2e -- e2e/timeline-chart.spec.ts e2e/timeline-editing.spec.ts e2e/timeline-navigation.spec.ts e2e/timeline.spec.ts --workers=1
npm run test:e2e -- e2e/timeline-chart.spec.ts --workers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/timeline-chart.spec.ts e2e/timeline-editing.spec.ts e2e/timeline-navigation.spec.ts e2e/timeline.spec.ts --workers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/signals-workspace.spec.ts e2e/planning-snapshots.spec.ts e2e/body-history.spec.ts e2e/campaign-persistence.spec.ts e2e/workspaces.spec.ts e2e/saved-plans.spec.ts e2e/working-plan.spec.ts e2e/body-library.spec.ts --grep 'enters an RSS date outside|restores unfinished calendar fields|loads incomplete calendar|Back and Forward traverse the live host|Results and history restore|campaign-persistence.spec.ts|retains the document|a Network edit is protected|loads and refreshes /timeline|previews a frozen link on /timeline|previews a frozen link on /commnet|loads and refreshes /commnet|Signals opens without|protects named saves from|StrictMode keeps one working|persistently restores a mission|searches collapsed modded paths' --workers=1
```

With `npm run preview -- --host 127.0.0.1 --port 4218 --strictPort`
running, use a second terminal for the matched measurements.

```sh
CHROMIUM=/usr/bin/chromium REVIEW_OUTPUT=/tmp/timeline-refined node e2e/timeline-review.mjs perf gallery
CHROMIUM=/usr/bin/chromium node e2e/timeline-review.mjs perf
```

Use the [chart](../../e2e/timeline-chart.spec.ts) and
[editing](../../e2e/timeline-editing.spec.ts) fixtures for the paired
screens. The gallery script generates the standard size series. The
classic-scrollbar audit, trusted input timing, extra session checks and
before/after pairs used disposable local probes outside the app and CI.
During setup, a filled Notes label needed a textarea locator, and the
second page needed an explicit browser context. Both local probes were
corrected and completed. Neither error was a planner failure.

## Original implementation review at c5cb68d

These captures, measurements and initial test runs predate the refinement above.
The current walkthrough and validation take precedence.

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
