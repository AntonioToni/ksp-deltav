# PR 18C.1 — Performance and test audit

## About focus follow-up

The maintainer reported 1,543 passes, one failure and four skips in hosted
run 52843260954 at `413bf31`. The mobile failure preceded CommNet. MUI
returned focus on Escape, then the About exit callback refocused More options
after Mun had focus. Enter opened the menu instead of completing the route.
At `b3217ab`, the callback checks the live focus owner after modal cleanup.
It restores the available launcher on the same workspace only for absent,
body, disconnected, hidden or inert focus. The original route test is unchanged.

Local Chromium 156, desktop and Pixel 7 emulation, two workers, zero retries,
retain-on-failure and unchanged limits. The new [header cases](../../e2e/header-links.spec.ts)
hold the exit timer across Tab or Kerbin selection and Mun focus, then resume
and check focus again after unmount. Mun must still accept Enter for 5,120 m/s.

| Production check | First-attempt result |
| --- | --- |
| Starting build | Original journey 2/2. All four controlled cases lost focus only after exit. |
| Corrected build, same selection | 6/6 including all four controlled cases |
| [Original journey](../../e2e/commnet-route.spec.ts) repeated separately | Mobile 20/20, median 20.8 s, max 25.0 s. Desktop 10/10, median 20.3 s, max 22.6 s. |
| Complete CommNet route and header specs | 38/38 including both launcher transitions |
| Related journeys | 16/16 across Body Library, overlay focus, About, map and itinerary keyboard use, responsive Signals and workspace navigation |
| Temporary probes | 4/4 across menu focus during exit, reopening and recovery from body focus |

Development Strict Mode passed all four focus cases. Both original journeys
passed the route assertion but exhausted 30 s later, after Forward on desktop
and during the second launch on mobile. Isolated two-worker comparisons
also timed out on both revisions after route selection (desktop line 54 on
both, mobile lines 80 then 75). The corrected single-worker diagnostic passed
in 21.9/21.3 s after archiving an exited Vite process's stale lock that blocked
startup before collection. Contention remains a risk. With two CPUs and 8 GiB,
94–97% of CPU scheduling periods saw throttling during production repeats.

Focused orbital tests 56/56, full Vitest 2,133/2,133, lint, strict build
and whitespace checks passed. The large-chunk warning remains. No hosted
results were accessed. The original audit below predates these two new cases.
Its full catalogue, deployment suite and performance matrix were not repeated.

## Original audit

**Keep the draft open.** Warm Stock graph completion improved from 2,468 to
1,297 ms in mobile Chromium. The exact-UT journey passed five of five paired
candidate runs. The full mobile first shard got slower and failed more often.
This is evidence for a specific optimization and a responsive test correction.
It does not establish a stable full suite on two CPUs. Resolve the residual
timing risk before moving to 18D.

[Measurements](#interaction-measurements) · [Shard results](#runner-cost-and-first-attempts) ·
[Failure ledger](#first-run-failure-ledger) · [Coverage](#inventory-and-coverage-decisions) ·
[Reproduce](#reproduction-and-limits)

## Revision and measurement contract

- The #136 squash `fcf01a80c9f0909e2325275b48d168144e62a6f5` has parent
  `b556f7147ff660eccc83dcca30cb5684486c1e1f`. Both it and reviewed
  `e15dffa649e54a2de815a050b12cf761eaff8a2c` have tree
  `39978a73a727c9302e4b40eb406ab40827c2381a`.
- The #135 squash at measured base `d487c4624688c17631b7c2dbf9877d8a65f13869`
  has parent `fcf01a8`. Both it and reviewed
  `9500835b086c79a77f16dbcd374c88af8e7011e1` have tree
  `956fd57a4e86095b879dc907c1247634602b030d`.
  Both two-endpoint diffs were empty. All 108 paths changed by #135 were under
  `docs/`. The outgoing Body Library offset capture, stable About launcher and
  both rapid regression probes survived. The [approved study](PR18C_CONTEXT_MENUS.md)
  and its viewers remain isolated.
- Separate clean worktrees, identical locked dependencies. Full production run
  on `8e2a953e80fa2b8868569c573f1c83a46dea5d57` (engine `3adc14e` and
  unit case names). `83d0e8e4aae09f18c90741c45e89e4fa4a19874c` adds only the
  responsive test readiness check. Its affected journey was rerun on the same
  build. Subsequent documentation does not affect execution.
- Debian 13 x86-64, Xeon Platinum 8573C, cgroup quota 200,000/100,000 µs,
  8 GiB. Node 24.22.3, npm 11.19.1, Vitest 5.1.2, Playwright 1.65.1,
  system Chromium 156.0.8078.79, Desktop Chrome 1280×720 and Pixel 7
  412×839 emulation unless the test changes size. Fresh contexts, synthetic
  state, one suite or probe at a time. Local Wrangler on loopback. Normal
  two-worker fully parallel config, retain-on-failure, zero retries, existing
  time limits. Diagnostic single-worker runs are separate.
- Historical reports only — #135 mobile 1 had 384 passes, two failures and
  one skip. [#136](https://github.com/AntonioToni/ksp-deltav/pull/136) reported
  60/60 focused successes but 346/40/1 locally and 34/40 failures on a
  development control subset. The order and contention differed. All new
  comparisons below start on the merged base.

## What changed and why

| Symptom | Discriminating check | Decision and cost |
| --- | --- | --- |
| Missing diagram at UT 1234567.89 | Baseline trace still showed “Calculating graph” with the correct input and point. One-worker comparison passed. Two workers reproduced the 5 s miss. A separate profile showed 36–52 ms to the point and 2.31–2.50 s to the graph. | Reduce disposable work in [calculateSweep](../../src/utils/orbitalSignals.ts). Keep the point synchronous and every existing cancellation and publication boundary. |
| Stock date gave 2,350 displayed points from 27,618 full evaluations and 112,662 single-body probes | A single phase or distance change does not explain that cost. Skipping full samples inside proven blockages alone cut two Node sweeps from 2,847/2,736 to 1,488/1,183 ms. Sharing the first midpoint also cut OPM actual phase from 75/74 to 32/43 ms. | Use geometry alone for proof poses. Share a midpoint across eligible bodies within one coarse gap. Descendants still resolve one path. Keep a sweep-local set of certified blocked parameters, bounded by the existing proof work. |
| RSS fallback sometimes exhausts the test budget | Time individual Playwright actions. The final disclosure was cheap on completed runs. The candidate shard reached the deadline during the second antenna setup. | Keep the entire RSS, profile, manual power, raw strength and damping journey. Switching to a prefilled plan would hide integration work. |
| Phone diagram used ultrawide space before it was measured | In both revisions, holding only the plot ResizeObserver after 320→2560 reproduced 1,198.4375 px. The real 1,775 px SVG still used `0 0 274 185`. Delivery gave `0 0 1775 235` and 235 px. | [Wait for plot units](../../e2e/signals-workspace.spec.ts) to equal the floored visible width before measuring both charts. Keep >160, <245, difference <30 and document width checks. An incorrect or stuck viewBox now fails explicitly. No change to layout or timing limits. |

One confirmed blocker determines the Boolean for discarding an interior
point. Its identity alone cannot describe a plotted link. Every anchor,
extremum and both sides of each transition still get a **full** evaluation,
including all blockers, clearances and radio outputs. The proof thresholds,
sample order, budgets, overview fallback and warning text are unchanged.
Proof poses never enter the plotted-sample cache. Nothing is shared across
dates, packs, overrides, antennas, damping settings, relays or plan sessions.
The separate dated workspace sampler, immediate calculation, playback and
store lifecycle are unchanged.

**Parity.** A local Node probe serialized `[calculateOrbitalSignal(input),
sampleOrbitalSignals(input)]` and compared SHA-256 on both builds. All 12
matched, including the three incremental experiments. Inputs were catalog
bodies, actual date, actual phase and circular phase per pair, 123.375°, UT
1234567.89 (RSS −0.5), powers 1e11, range multiplier and occlusion factor 1,
exponent 6. One unsmoothed Node run per revision below, in ms, for actual date.

| Pair | Base | Candidate | Points |
| --- | ---: | ---: | ---: |
| Stock Kerbin–Duna | 2,847 | 1,477 | 2,350 |
| OPM Kerbin–Sarnus | 726 | 493 | 788 |
| RSS Earth–Mars | 654 | 300 | 535 |
| OPM + Kcalbeloh Kerbin–Duna | 2,779 | 1,112 | 2,368 |

The new [shared-limb case](../../src/utils/orbitalSignals.test.ts) checks
both edges against independent selected points with two coincident blockers
and zero radio strength. Existing narrow transits, tiny radii, extrema,
budget exhaustion and interrupted sampling still run. These examples do not
prove equivalence for every custom system.

## Interaction measurements

Four fresh pages per build and scenario, ordered AB, BA, AB, BA (A is
base **built for production**, B is candidate). Six actions each,
first kept separately and five warm per page. One local Chromium at a time.
The 20 warm samples per cell give median / nearest-rank p95 / max in ms.
Use the same action order and fixture for each build. These are browser
measurements, not physical input latency or CI thresholds.

| Observable | Base | Candidate |
| --- | ---: | ---: |
| Stock mobile phase key to two animation frames | 50.8 / 90.5 / 98.7 | 55.8 / 66.9 / 67.0 |
| UT input to changed distance | 47.8 / 58.0 / 60.8 | 43.9 / 88.8 / 93.6 |
| UT event to two frames | 74.9 / 92.3 / 107.4 | 72.3 / 122.5 / 136.7 |
| UT input to matching rendered diagram | 2467.8 / 3040.7 / 3268.7 | 1297.1 / 1572.2 / 1875.9 |
| Desktop Signals Path pan key to two frames | 24.9 / 29.5 / 35.7 | 24.0 / 30.2 / 35.3 |
| Desktop Path scrub key to two frames | 65.3 / 134.8 / 148.1 | 58.1 / 69.8 / 93.0 |
| Mobile OPM + Kcalbeloh System pan | 23.2 / 28.7 / 44.1 | 24.5 / 32.2 / 36.9 |
| Same System graph scrub | 70.9 / 127.5 / 131.9 | 76.1 / 127.3 / 133.0 |

Reproduce the probes with a fresh page per fixture and trusted Playwright
input. Record `performance.now()` in capture, use a MutationObserver for
the distance and matching `data-signal-ut`, and two animation frames as a
paint proxy. Keep these probes outside the app. No benchmark thresholds in CI.

1. Open `/commnet`, wait for Signals, choose Advanced, Signals and simulation.
   Press ArrowRight on Duna position from 90° through 96°, checking the phase.
   Select In-game date, wait for the dated chart, fill Universal time with
   `1234567.89 + i * 123456` for i=0…5, check the exact UT and changed distance
   each time. Close with Escape. First graph samples were 3541/2783/2671/2775
   vs 1564/1166/1458/1220. Desktop spot check 2851/2784/2841 vs 1262/1434/1275.
2. Open `/signals`, wait for the orbit map. Use Stock Path or enable
   OPM + Kcalbeloh and System in Analysis. There were 4 vs 12 map buttons.
   Zoom in once. Alternate map Right/Left and press Right on the chart each
   time. Require changed camera and inspection parameters. Zoom command through
   the second frame took 172/389/296/120 vs 125/118/115/147 in Path and
   131/104/107/197 vs 104/130/119/88 in System, including actionability.
3. Cold navigation to ready controls plus two frames, four observations each.
   CommNet 2263/2688/2496/2442 vs 2207/3163/2553/2451. Path
   2601/2118/1878/2469 vs 2978/2414/2282/2460. Add-on fixture before
   switching 1960/2648/2154/2591 vs 2364/2091/2056/2426. Pack switch including
   confirmation to system label 812/855/722/796 vs 820/758/1115/716.
   CommNet Escape to hidden plus two frames 556/458/409/460 vs 428/458/413/414.
4. Controls on fresh pages, single sequences including actionability. Mobile
   OPM→RSS→Stock 1102/683/721 vs 905/1059/1274. Desktop Body Library
   Ike/Mun searches 288/137 vs 88/58. Timeline navigation/New campaign/Escape
   530/114/48 vs 509/162/46. No campaign saved. The separate responsive
   probe used the exact mixed-system journey above. No general startup,
   pack-switch or layout speedup is claimed.

**Attribution.** A separate diagnostic using Chromium timeline events and a
React commit counter with three date edits recorded 78 vs 76 commits, 11.58
vs 7.48 s script, 352 vs 456 ms layout, 325 vs 431 ms style recalculation,
367 vs 167 ms summed Paint and 90/5 vs 52/3 minor/major GC events. These
categories overlap. Long animation frames numbered 21 vs 26. Across the four
pages per build without timeline tracing, >50 ms tasks numbered 105 vs
100 for CommNet, 40 vs 34 for Path and 54 vs 66 for System. The 100 ms
feedback goal still has misses, particularly System scrubbing and the UT
paint tail. Five more OPM/RSS/Stock cycles after forced diagnostic GC ended
with 429/429/429/423/420 listeners and 14.5–15.4 MB used JS heap. No
monotonic buildup observed. Timer leaks and longer careers remain unproven.

A separate candidate page probe with Playwright recording snapshots, sources
and screenshots consumed 11.33/11.20 s renderer task time vs 7.16/8.00 s
for the ordinary direct probe, ordered recorded, direct, direct, recorded.
This includes the entire three-edit session. It cannot isolate trace encoding
or predict shard savings. All test runs retained the repository trace policy.

## Runner cost and first attempts

Wall time includes starting the runner and local server. Summed durations
include concurrent tests and teardown, so can exceed wall time. CPU is the
cgroup usage delta, not a per-test profiler. Throttle is the percentage of
CFS periods with any throttling, not the percentage of CPU lost.

| Revision and shard | Pass / fail / skip | Wall | Summed s | CPU s | Throttle | Median / p95 s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Base mobile 1 | 359 / 27 / 1 | 59m21 | 6762 | 7105 | 98.5% | 16.4 / 34.8 |
| Candidate mobile 1 | 341 / 45 / 1 | 64m23 | 7242 | 7706 | 98.3% | 17.3 / 35.9 |
| Candidate mobile 2 | 363 / 23 / 1 | 54m37 | 6243 | 6534 | 98.3% | 14.2 / 34.1 |
| Candidate desktop 1 | 356 / 30 / 1 | 59m25 | 6777 | 7113 | 98.8% | 16.1 / 33.3 |
| Candidate desktop 2 | 352 / 34 / 1 | 56m15 | 6366 | 6731 | 98.5% | 14.3 / 35.8 |

**First production result — 1,412 passed, 132 failed, four skipped.**
Of the failures, 129 hit 30 s, one hit the existing 180 s limit, two failed
an assertion. Each shard had exactly its 387 listed IDs. Both revisions had
the same mobile 1 IDs. There were 336 common passes (median 15.18→16.36 s),
22 common failures, five recoveries, 23 new misses and one shared skip.
The 23 had base median 26.89 s, p95 29.79 s. The wall increase of 302 s is
real. This host does not support a full-suite improvement claim.

Mobile 1 baseline → candidate measured 403 navigations each (673→704 summed
seconds), 4,751→4,745 clicks (3,132→3,329 s), before hooks 1,136→1,256 s,
after hooks 203→309 s. Before-hook medians were 2.94→3.21 s and p95
5.87→6.85 s. Navigation and actions can be inside hooks. Failed cases may
terminate before later actions. Startup, fixture creation, actionability,
animation, tracing and app work are included. Planetary selector clicks alone
took 471→489 s, About 272→301 s and atmosphere helpers 181→214 s.
The base leaders by summed time were Kerbalism bitrate 398 s, Kcalbeloh
overview 370 s and interplanetary Signals 317 s. Candidate mobile 1 leaders
were multi-stop 422 s, landing/capture 391 s and bitrate 389 s. Shard 2
return-only consumed 607 s mobile and 750 s desktop. Desktop 2's complete
five-by-361-angle alignment test was slowest at 190.6 s including teardown.
Mobile 2 completed that case in 143.7 s.

### RSS damping and the diagram

Run the two mobile cases together once per process, in AB, BA, AB, BA, AB
order. Use the original test body, traces and two workers. Durations in
seconds include teardown.

| Case | Base samples | Candidate samples |
| --- | --- | --- |
| RSS → CBK | 26.69, 24.75, 24.51, 22.51, 25.21 | 23.38, 22.78, 23.57, 21.55, 23.33 |
| Exact UT | 24.49, 20.61 fail, 19.99 fail, 17.73 fail, 22.18 | 22.55, 17.53, 17.74, 20.17, 21.38 |

RSS passed 5/5 on each, median 24.75→23.33 s. All five candidate trials met
the provisional 24 s goal. Exact UT passed 2/5→5/5. Baseline failed twice
on `1234567.89` and once on `1234567.89125`. Candidate waits for the first
diagram were 4.20/4.41/2.86/3.06/3.62 s, still close to five seconds.
A faster companion can release CPU earlier. This does not show faster
damping arithmetic.

| RSS step boundaries | Base median ms | Candidate median ms |
| --- | ---: | ---: |
| RSS selector to About | 3133 | 2845 |
| About to first profile control | 3079 | 2878 |
| RSS profile to Signals tab | 1402 | 1371 |
| Signals, circular selection and simulation to exponent check | 4924 | 3929 |
| Exponent check through choosing manual orbits | 1010 | 971 |
| Radii, antennas and Closest to distance check | 5680 | 4919 |
| Distance check to efficiency assertion start | 311 | 240 |
| Efficiency assertion through CBK switch to fallback check | 572 | 521 |
| Fallback assertions to disclosure | 196 | 174 |
| Read open state and expand | 139 | 166 |
| Explanation visible | 43 | 46 |

Every completed journey verifies k = 0.0427628, strength 50%, efficiency
97.08%, then fallback k = 6, 50%, 1.56% and the no-suitable-reference
explanation. The base full shard took 23.885 s (34 ms open-state read,
168 ms click, 47 ms visibility). Candidate desktop took 27.311 s. Mobile
timed out **before CBK**, while setting up custom antennas. The historical
wait at the disclosure is consistent with an exhausted budget, not evidence
of a slow explanation. The historical failure was not reproduced at that
exact step.

### Contention controls

The same seven unchanged mobile cases together. Seconds shown individually,
T means test timeout and F means assertion failure. Base one worker 7/7,
two workers 5/7. Candidate two workers 7/7, one worker 7/7. All four runs
retained startup, order and contention effects.

| Test at measured revision | Base 1 / 2 | Candidate 1 / 2 |
| --- | ---: | ---: |
| atmospheric-assistance:114 | 17.2 / 25.5 | 11.8 / 22.1 |
| commnet-number-inputs:63 | 15.8 / 23.2 F | 10.0 / 19.4 |
| kcalbeloh-relays:76 OPM | 16.4 / 28.7 | 11.8 / 23.4 |
| kerbalism-damping:280 | 19.8 / 29.97 | 12.0 / 26.2 |
| kerbin-reentry:129 | 14.0 / 27.0 | 12.3 / 23.2 |
| network-ui:90 667×375 | 11.8 / 31.4 T | 10.8 / 22.3 |
| orbital-signals:176 | 15.0 / 20.9 | 12.8 / 14.5 |

A separate two-worker replay selected all 23 new mobile 1 failures, both
non-timeout failures, the long alignment case, calendar restoration and a
representative of each remaining failing spec, deduplicated to 44 IDs in
28 files. Candidate first 27/44 in 13m27, base 31/44 in 12m41. 25 passed
on both, 11 timed out on both, two failed only on base and six timed out
only on candidate. The latter were desktop RSS radio profiles:137 and mobile
antenna arrays:242, interplanetary Signals:147, Kcalbeloh:340 (667×375),
Kerbalism radio profiles:331 and Kerbin reentry:129. All six passed separately
at one worker on each revision (12.5–15.7 vs 12.8–16.3 s). **Unresolved
two-worker timing risk** remains. The controls do not establish that all
132 failures are environmental.

- The plot mismatch occurred on the base replay and candidate first shard.
  The original mobile trace preserved the phone viewBox at 2560. A disposable
  diagnostic initially failed to parse due to a duplicate local binding.
  After correcting the probe, holding the real observer delivery reproduced
  exactly the stale height on both revisions. The new readiness assertion
  followed by **all** original checks passed both production projects at two
  workers. List order and shard membership remain identical. No additional
  full-shard run was substituted for the first results.
- Desktop `/commnet` had a five-second initial dialog visibility miss. It
  passed on both replays. The injected calendar fixture builds a separate
  in-memory Vite bundle, mounts twice and hit the overall limit on both
  candidate projects. Its mobile script injections cost 1.81 and 0.91 s,
  Closest 2.29 s and sequential typing 1.07 s. It reached UT 0.125 near
  exhaustion. The desktop control timed out on both builds. A separate
  single-worker control passed all seven on both revisions (calendar,
  rapid invalidation and mixed plot on both projects plus desktop CommNet).
  Candidate calendar took 15.4/14.1 s. The full rapid invalidation cases
  passed on desktop and mobile, including partial input, close and reopen.
- Review of all 132 retained first-run traces found 22 HTTP errors with
  corresponding console errors, all fixture requests for `kerbin.png` and
  `duna.png` in those two calendar tests. The base control also requested
  these unbundled names. The real build uses hashed assets. Investigate
  fixture asset resolution separately. No HTTP errors or console errors
  in the 27 baseline failure traces. Last browser calls varied, including
  57 clicks and 39 expectations on the candidate. A final call is not a
  causal attribution.
- Development server, both projects, two workers. Same seven comparison
  cases plus body-library:55, header-links:96, interplanetary-signals:147,
  orbital-signals:86 and :205, planning-snapshots:166 and
  signals-workspace:387. Candidate 8 passed, 20 timeouts (7m54). Base 7
  passed, 18 timeouts and three assertion failures (8m07). Two were exact
  diagram waits and one was the existing Emotion `:first-child` console
  warning in atmospheric assistance. Both #136 probes passed in every full
  or focused execution here. The corrected mobile plot passed in development,
  desktop exhausted 30 s before the new width check, as did base during
  that journey. Development Strict Mode is diagnostic only.
- An extra one-worker development selection first stopped before collection
  on a Vite lock. Only this task’s stale locks were archived after confirming
  exited processes and an unused port. Both builds then had the same 2/6
  result. Both layout journeys passed. Both projects reached the console
  assertions for RSS damping and rapid invalidation and failed on Emotion’s
  existing `:first-child` warning. No console assertion was relaxed.

### First-run failure ledger

Locations in `e2e/<name>.spec.ts` at `8e2a953`. Multipliers count expanded
parameters. A dash means no failure in that run, including cases assigned
elsewhere. Only mobile 1 has a full baseline. The assertion exceptions were
base commnet-number-inputs:63, candidate signals-workspace:387 (one-shot
height after a lower-bound poll, not a timeout) and workspaces:24 (dialog).
All remaining entries hit the overall 30 s budget except desktop
signal-alignment-layout:50 at 180 s.

| Spec | Base M1 | M1 | M2 | D1 | D2 |
| --- | --- | --- | --- | --- | --- |
| `antenna-arrays` | – | 242 | – | – | – |
| `atmospheric-assistance` | 340 | 340 | – | 340 | – |
| `commnet-number-inputs` | 63 | – | – | – | – |
| `custom-packs` | 360 | – | – | – | – |
| `interplanetary-signals` | 147, 382 | 147, 328, 382 | – | 147, 303, 328 | – |
| `kcalbeloh` | – | 340 | – | 176, 340 | – |
| `kcalbeloh-settings` | 156, 216 | 156, 216 | – | 216 | – |
| `kcalbeloh-system-view` | 208 ×2, 305, 335, 387 ×2 | 208 ×2, 305, 335, 387 ×4 | – | 208 ×2, 335, 370 | – |
| `kerbalism-bitrate` | 145, 186, 220, 255, 307, 325, 419 ×3 | 118, 145, 186, 220, 325, 419 ×3 | – | 145, 186, 220, 255, 307, 325, 419 ×3 | – |
| `kerbalism-damping` | 248 | 217, 280 | – | 217, 248 | – |
| `kerbalism-radio-profiles` | 161 | 161, 288, 331 | – | 161, 331 | – |
| `kerbin-reentry` | 88 | 88, 129 | – | 88 | – |
| `landing-capture-ui` | 68, 226 | 68, 151, 226, 320 | – | – | – |
| `multi-stop` | – | 133, 218, 330 | – | – | – |
| `network-ui` | – | 90 ×2 | – | – | – |
| `orbital-relays` | – | 15, 148, 301 | – | 15, 148, 358 | – |
| `orbital-signals` | – | 86, 176 | – | 86, 176 | – |
| `pbc-radio-profiles` | – | – | 80, 183 | – | 80, 183 |
| `plan-sharing` | – | – | 87, 235 | – | 87 |
| `planning-snapshots` | – | – | 166 | – | 166 |
| `relay-modes` | – | – | 463 ×4 | – | 107, 463 ×5 |
| `return-only` | – | – | 285 ×6 | – | 285 ×16 |
| `rss` | – | – | 142 | – | 142 |
| `rss-direct-transfers` | – | – | 338, 430 | – | 338, 430 |
| `rss-radio-profiles` | – | – | – | – | 137 |
| `signal-alignment-layout` | – | – | – | – | 50 |
| `signal-path` | – | – | 30, 97, 162 | – | 97 |
| `signals-workspace` | – | – | 387 | – | – |
| `ultrawide-controls` | – | – | 135 | – | 135 |
| `workspaces` | – | – | – | – | 24 |

## Inventory and coverage decisions

Collection preceded edits. The local ledger used relative file, line/column
where available, suite and expanded title, project, conditions from source,
feature from the spec/module, runner ID, status and duration. Raw lists,
profiles, browser contexts and traces stay outside Git.

| Layer | Base → candidate | Reconciliation |
| --- | --- | --- |
| Vitest | 2,132 → 2,133, 100 files | `src/**/*.test.ts` in [Vitest config](../../vitest.config.ts). Dynamic list matched every full-run title with multiplicity and source location. Default candidate listing showed only 1,040. |
| Playwright | 774 → 774 in 72 files | Identical expanded scenarios in development and production. Two projects give 1,548 executions per config. No extra coverage for listing twice. 387 per shard, zero overlap within project, no missing IDs or shard movement. |
| Deployment | 61 Node and 25 Python | Five `.github/scripts/*.test.mjs` files plus `test_deployment_archive.py`. Separate local command. No deployment performed. |
| Outside these counts | unchanged | Isolated research test under `research/krpc`, PR 18C viewer and cursor Node tests, design capture/probe scripts, manual device and visual checks. No change or credit for these. |

The full candidate skips were one desktop-only schematic capture on mobile,
one touch-only journey on desktop and a preview-only policy test on both
production projects. The base mobile skip was the same desktop capture.
Development also has static-deployment and entry gates. Eight explicit
`test.skip` calls in four specs include helper-level and configuration gates.
No new skips, focused tests or quarantine.

### Old → new case identity

No removal, merged journey or arithmetic relocation. Every prior row survives
on the same runner, using the same subject, inputs and assertions. No
historical regression lost its guard. The location mapping below covers all
changed families in `src/utils` except `src/data/planetaryReferences`.
Expanded titles changed for 115 cases. Some rows in the same tables already
had unique titles. The added independent blocker regression is the only
count delta.

| Old title or location | Replacement at same test unless noted | Cases and retained failure mode |
| --- | --- | --- |
| relay:322 and interplanetary:389 invalid exponent `%j` | `%o` | 7 each. Each engine independently rejects zero, negatives, NaN, infinity, above-max, null and text. |
| interplanetary:404 domain, :417 runtime | inspect overrides and wrap each raw value as one parameter | 32 + 8. Invalid radii, powers, multiplier, phase and malformed shapes keep their exact values. |
| antennaArray:143 first row only, :217 malformed data | pass entire loadout as one cell, inspect malformed argument | 7 + 22. RSS scaling, weighted exponent and counts, invalid rows and non-finite quantities. |
| atmosphericAssistance:281 malformed options | serialize entire wrapped plan | 7. Preserve null vs nested null, empty row and invalid flags. |
| connectionAllowances:129 malformed allowances | named cases ending at :139 | 13. Missing reverse, unknown edge, numeric text, range, infinity, NaN and malformed containers still throw. |
| kerbalismBitrate:191 invalid rates | field and literal value, one override per case | 18. Includes explicit undefined, subzero, non-finite and out-of-range values independently of geometry. |
| planetaryReferences:56 incompatible import | include changed property | 5. Parent, kind, atmosphere and surface still prevent a preset. |
| hierarchicalSignals:118 entire pack `%j` | `$id / $1` (pack and ordered path) | 10. Distinct direction, hierarchy and exact shared positions. |

Vitest used only the first entry for a positional title in some mixed tables.
JSON also maps non-finite numbers to null. The first cleanup still had five
colliding groups because inspection shortened nested objects. Explicit case
labels and whole inputs brought 21 groups with 31 excess occurrences to
**zero**. Longest title fell from 848,962 to 1,678 characters. This improves
diagnostics. It is not a claim about browser speed.

### Retain and follow up

- TypeScript syntax scan of 1,594 baseline case definitions (including 245
  generated or family forms) compared names, normalized bodies, bodies with
  literals removed, calls, conditional branches and returns. Review of the
  supported test globs found no orphaned main-suite test file. No direct
  silent test-body return found. Three apparent assertion-free bodies used
  actual geometry or numerical assertion helpers. `directTransferGeometry`
  loops depend on generated nonempty pairs. Consider explicit fixture
  cardinality guards if the supported catalogs change. This scan does not
  prove arbitrary branches reachable.
- The one repeated callback group in `formatScienceRate.test.ts` at 15,
  24 and 33 covers bytes without double conversion, signed zero, SI promotion
  boundaries and tiny positive scientific notation. Keep all three tables.
  Same invalid exponent title across two engines is intentional. Repeated
  pack and browser journeys cover actual UI, keyboard, touch, scroll, resize,
  navigation, direct entry and restoration risks. Calendar, attenuation,
  migration, permissions, storage conflicts, pack identity and fallback
  assertions stay intact.
- Shared setup calls recur under different names. The static scan found 87
  direct case calls to `openPlanner` across nine specs, 35 to
  `openLegacyCommnet` across 21 and 72 to `switchBaseSystem` across 36.
  Some manual half-range cases first select circular reference, but also
  exercise real geometry changes, rate editing, reversal and saved values.
  Preserve these until a separate equivalence experiment covers each
  transition. Do not share browser storage between cases. The responsive
  plot race was the only confirmed obsolete readiness assumption changed.
- No workflow or smoke selector uses the changed unit names.
  [Selection](../../.github/scripts/regression-plan.mjs) adds header and SEO
  smoke to qualifying focused edits. Source changes and additions already
  select full regression. The documentation allowlist is narrower than
  `docs/**`. [Development policy](../DEVELOPMENT.md) reserves the explicit
  `full-regression` override for the release candidate. No policy change.
  Keep dynamic counts in future reports, distinguish project executions and
  avoid describing a static list as the suite.

## Reproduction and limits

Use separate worktrees at the revisions above. Node 24, `npm ci` with the
lockfile per clean environment (this run reused the matching installed lock),
the same Chromium executable, the same Cloudflare build target and no other
active measurement. Local scripts added list/timing output and a
`TestCase` reporter for hook and API step boundaries. Use a fresh output
directory per run. Do not rebuild between matched runs.

```sh
export CI=true WRANGLER_SEND_METRICS=false VITE_DEPLOY_TARGET=cloudflare
export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
npx --no-install vitest list --no-staticParse --json=units.json
npx --no-install playwright test --list --reporter=json > dev.json
npx --no-install playwright test --config=playwright.production.config.ts --list --reporter=json > prod.json
npm run lint
npm test -- --maxWorkers=1
npm run build
npm run test:deployment
git diff --check
git diff --check origin/develop/v2.0.0...HEAD
```

For each of mobile 1, mobile 2, desktop 1 and desktop 2 in order, use
the [shard arguments](../../.github/scripts/run-regression-shard.mjs).
The following examples show the first shard and the paired probe.
Use `--list` first to compare IDs. A failure in a prior invocation should
be recorded before running the next one.

```sh
npx --no-install playwright test --config=playwright.production.config.ts \
  --project=mobile --shard=1/2 --output=test-results/mobile-1
npx --no-install playwright test --config=playwright.production.config.ts \
  --project=mobile --workers=2 --retries=0 \
  e2e/kerbalism-damping.spec.ts:280 e2e/commnet-number-inputs.spec.ts:63
npm run test:e2e -- e2e/signals-workspace.spec.ts:387 --workers=2
```

**Validation.** First full unit results 2,132/2,132 in 83.94 s and
2,133/2,133 in 83.33 s, summed case times 52.13 and 50.43 s. Base leaders
were direct-transfer geometry 8.19 s, Kcalbeloh map 7.29 s and map layout
5.72 s. Orbital Signals fell from 5.32 to 4.01 s, including the added case.
Focused engine tests 56/56 and naming selections 455/455 on each pass.
Lint, strict project TypeScript, production build, deployment 86/86 and
whitespace checks passed. The pre-existing large chunk warning remains.

**Artifacts.** 173 files per build, 147 identical by path and SHA-256.
Normalizing only emitted JS filenames in links and imports left just main
different. Six HTML entries and 19 other JS files changed via hashed
references. The engine is already in main, which went from 867.06 to
867.23 kB (273.28→273.37 kB gzip). The separate InterplanetaryPlanner
chunk stayed 176.68 kB. No new eager workspace, route, study or fixture.
All 173 hashes of each build were rechecked after validation.

**Next step.** Revisit the long UI matrices on a documented reference
machine, particularly the 180 s sweep and high-action rate and return-mode
flows. Repeat the six differential cases with matched neighbors and measure
the injected bundle separately. Preserve two-worker coverage and limits.
No comparison here used physical devices, hosted results or a full base
desktop/mobile-2 run. Do not infer a hosted outcome, remove uncertain
coverage or start contextual actions from these measurements.
