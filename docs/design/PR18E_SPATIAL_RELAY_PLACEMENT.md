# PR 18E · Pick an orbital relay location in Signals

**Decision for Antonio.** Recommend **B on desktop**, only in eligible dated System and Path scenes. Keep just **Continue to editor** and Close. Keep **today’s editor-first flow on touch and keyboard**. B earns its place by showing the predicted orbit on the first click and letting the player compare points before opening a form. It does not consistently reduce pointer travel or the three actions needed to commit. A is smaller, but gives up the immediate orbit preview.

## Matched captures

| Stock Kerbin → Duna · UT 0 | Current | A · direct | B · preview |
| --- | --- | --- | --- |
| System · desktop | [Preview in editor](../assets/spatial-relay-review/system-control.png) | [Radius at click](../assets/spatial-relay-review/system-a.png) | [Orbit at click](../assets/spatial-relay-review/system-b.png) |
| Path · desktop | [Preview in editor](../assets/spatial-relay-review/path-control.png) | [Compact command](../assets/spatial-relay-review/path-a.png) | [Evaluated arc](../assets/spatial-relay-review/path-b.png) |
| Path · phone | [Tap in editor](../assets/spatial-relay-review/phone-control.png) | [Tap to editor](../assets/spatial-relay-review/phone-a.png) | [Review sheet](../assets/spatial-relay-review/phone-b.png) |

Gold crosshairs mark input. A marks the candidate with a small dot. Cyan dashed orbits and outlined pins are projections of validated positions. Desktop 1440 × 900, phone 390 × 844, same camera and RA-100 within each row. Current shows the point picked in the open form. A and B show the first response at the point. In A on touch this is already the populated editor.

- **Finish or change your mind** · [Editor after A](../assets/spatial-relay-review/editor.png) · [Armed phone picker](../assets/spatial-relay-review/armed.png) · [After Cancel](../assets/spatial-relay-review/cancelled.png)
- **Limits** · [Inside Kerbol](../assets/spatial-relay-review/star.png) · [Kerbin SOI](../assets/spatial-relay-review/soi.png) · [Three slots taken](../assets/spatial-relay-review/full.png)
- **Framing** · [Optional camera tools](../assets/spatial-relay-review/zoom.png) · [Both axes flipped](../assets/spatial-relay-review/flip.png) · [Laptop edge](../assets/spatial-relay-review/edge.png)
- [Side-by-side viewer](pr18e-prototype/viewer.html) · Open locally from a checkout or build a single-file copy below. Screenshots only. The interactive alternatives run in the disposable study.

## Try the three paths

Use Node 24, Python 3 and the checked-in lockfile. Start in the repository root at this PR. Keep the study on loopback, outside all checkouts. The installer refuses a worktree and requires the original entry and exact component patch sites.

```sh
npm ci  # only if the locked installation is missing
review=docs/design/pr18e-prototype
lab="$(mktemp -d)"
git archive 7e2a88a14e6ea19b7df584694cfa96152e06d2c2 src public package.json package-lock.json \
  '*.html' 'tsconfig*' vite.config.ts docs/assets/planner-preview.png | tar -xf - -C "$lab"
ln -s "$PWD/node_modules" "$lab/node_modules"
python3 "$review/install.py" "$lab"
(cd "$lab" && npm run build && npm run preview -- --host 127.0.0.1 --port 4222 --strictPort)
```

Open [current](http://127.0.0.1:4222/?design=control), [A](http://127.0.0.1:4222/?design=a) or [B](http://127.0.0.1:4222/?design=b). Reload to reset. At 1440 × 900 choose **System**, then aim above and right of Kerbol at client (813, 276). In current, first click **Place orbital relay** and then click that location. In A or B right-click it. Try another point before choosing the command, or right-click Kerbin. Cancel, repeat and confirm. Inspect Setup and Results. Only the last step adds a relay. In Path try (792, 216). On a touch device use **Place orbital relay**. With the keyboard, activate it with Enter and tab to the numeric fields. Try 17 Gm and −90°, then Enter or Escape.

- [Optional camera commands](http://127.0.0.1:4222/?design=b&tools=1) · [Local Kerbin–Mun](http://127.0.0.1:4222/?design=b&case=local) · [Full route](http://127.0.0.1:4222/?design=a&case=full) · [Overlapping relays](http://127.0.0.1:4222/?design=b&case=overlap)
- Also try `case=one`, `two` (mixed), `phase`, `dense` (OPM), `outer` (OPM + Kcalbeloh), or `rss` (−0.5 s). Cases and design switches exist only in the archive.
- [Study entry](pr18e-prototype/Study.tsx) renders the actual Signals workspace in a compact review masthead. No App, navigation owner, saved plan, observed game or persistence controller. The real planning store starts with synthetic inputs. `window.review.inspect()` returns detached inputs and publication kinds. `window.review.replace()` simulates session replacement. Contextual body navigation outside Signals is unavailable here.
- The [installer](pr18e-prototype/install.py) wires the [point review](pr18e-prototype/Spatial.tsx) into copies of the real components. It borrows the B+ modal, focus and invalidation machinery. No permanent action bar, separate orbit engine or stored location. The current flow uses the unextended placement controls in that same shell.

## From gesture to saved orbit

| Owner | Current behavior | Study extension and handoff |
| --- | --- | --- |
| [SignalOrbitMap](../../src/components/signals/SignalOrbitMap.tsx) | Path fits route positions, relevant bodies and tracks. System adds context from [systemTracks](../../src/components/signals/signalOrbitScene.ts) and selected system bodies. The editor enables map clicks. A release after movement of 7 SVG units or more cannot set the point. | Resolve the blank at invocation. Snapshot the immutable point, CTM, scope, frame, bounds, pan, scale and viewport. Retarget from a fresh hit. Never use the command row’s coordinates. |
| [InterplanetaryPlanner](../../src/components/InterplanetaryPlanner.tsx) | `region` includes actual A/B and body relays. `regionOrigin` comes from the same scene positions. `selectedUT` uses transient dated inspection before saved UT. The placement session keys plan session, pack, mode, time inputs, path, placed orbits and radio profile. | Call `placementAtPoint` for preflight and `beginPlacement(undefined, point, regionOrigin)` on acceptance. Match pack object, inputs, session, frame and current inspection **including transient UT**. Placement, spacing and mode-switch previews are exclusive. |
| [Editor](../../src/components/signals/OrbitalRelayPlacement.tsx) | One local draft starts with count one and an eligible default relay antenna, otherwise the first eligible. Display Gm to three decimals and degrees to two where appropriate. Separate raw meters and radians survive unrelated edits. | Keep the same form, independent numeric fields, period, count, antenna, preview track and explicit fit. Show the inspection date too. Re-picking updates this draft. Editing only the angle clears only the raw angle. |
| [Placement validator](../../src/utils/orbitalRelay.ts) | `previewRelayConstellation` checks all points with `previewRelayOrbit`. Invalid fields or positions explain the problem and prevent confirmation. | A reports the radius before editor entry. B also projects the evaluated point and ring before entry. Neither runs a speculative network sweep. |
| Confirm / Cancel | Recheck preview, slots, loadout, store session and relay array. Take the first unused authored IDs from 1–3. Append before the receiver, preserve older IDs and antenna associations. First insertion selects automatic network mode. Existing paths retain their policy. Focus the new relay in Setup, clear hop inspection and show positions. | Both use the existing single commit. Cancel drops the draft. Current Results reflect the committed chain until confirmation. No speculative route reordering, future stability forecast or spacing changes. |

### Coordinate contract

Transform client CSS pixels through the inverse **live** SVG screen CTM, including its translation, scroll, scale and letterboxing. Reject a missing/singular transform, outside-viewBox result, or nonfinite scale/point. Never apply device pixel ratio. For SVG point (u,v), viewport (w,h) and fitted bounds center (cx,cy), reuse `worldAt` with the same scale s as rendering, including camera zoom.

```text
x = cx + (u − w/2 − panX) / s       y = cy − (v − h/2 − panY) / s
dx = x − star.x                     dy = y − star.y
radiusM = hypot(dx, dy)             phaseRad = atan2(dy, dx)
epochS = selectedUT                 periodS = 2π √(radiusM³ / μ)
```

Radius starts at the **stellar center**. The XY projection only determines the circular prograde case. Keep `stellar-xy-prograde-v1`, system and parent ID, star Z and zero inclination/eccentricity. The evaluator propagates positive phase counterclockwise in world XY. Screen Y goes down. Signed zero and ±π give equivalent positions. Display rounding, pointer quantization and a later camera fit are separate from mathematical error. Never relocate an excluded point. Keep the original world coordinate through resizing the editor. Existing **Fit orbital preview** explicitly refits Path, including the draft orbit.

## Where it can work

[Probe source, repro, all route pairs, limits and negative controls](pr18e-prototype/FEASIBILITY.md) · [orbital geometry](../../src/utils/orbitalGeometry.ts) · [route evaluator](../../src/utils/orbitalSignals.ts) · [inspection time](../../src/planning/signalTime.ts)

| Configuration | System | Path | Explanation |
| --- | --- | --- | --- |
| Dated Actual, Stock Kerbin–Duna, OPM Kerbin–Sarnus, RSS Earth–Mars | Yes | Yes | Validate the actual scene, region, UT, draft, radio and each point. RSS allows negative UT. |
| Local Kerbin–Mun | Conditional | Conditional | Moving star in a Kerbin-centered frame. At 720 × 400 the fitted Path returned **0/63** valid points, all inside Kerbin’s SOI. System returned **32/63**. Suggest System or zoom out. Never switch implicitly. |
| Stock or OPM with Kcalbeloh, portals either way | No on tested routes | Same | All 24 tested combinations rejected. Companions under Kerbol, non-planet children or missing reviewed nested bounds. Portals have no orbital shortcut. |
| Incomplete custom systems, black holes or barycenters without a qualifying star, incompatible paths | No | No | Follow [relayRegion](../../src/utils/orbitalRelay.ts). Reject missing or nonpositive gravity, radius, orbit or exclusion evidence. An eligible nested star needs its own SOI. |
| Manual distance, phase, circular fallback, missing date/scene, playing, full route, no eligible antenna, existing placement/spacing | No | No | Keep native background. Explain at the existing control. Explicitly change mode or pause and choose a fresh point. Leave the existing editor’s own map editing available. |

The stellar radius itself is excluded. The outer bound is the largest planetary apoapsis plus that planet’s exclusion radius, capped by a nested star’s SOI. The bound is inclusive if otherwise clear, up to 10¹⁶ m. The 3D separation from each planet must **exceed** the larger of radius and SOI (with the existing mass-ratio fallback). Equality fails. An XY coincidence alone proves nothing about Z. These are checks at one date.

Of 1,512 algebraic screen probes, 926 produced valid orbits. Reprojection error in CSS px was 5.68 × 10⁻¹⁴ median, 2.22 × 10⁻¹³ p95 and 2.05 × 10⁻¹¹ worst. The sign, epoch and origin negative controls each missed by over 1 px. The real limitation is **aiming**. A single CSS px spans about 520,000 km on the 720 × 400 Stock System fixture, 121,000 km in Path and 52,000 km with System zoomed 10×. At a 10¹⁶ m offset even a 5 m increment can become 4 m. Round-trip check extreme frames against the original camera before release. Encourage numeric refinement.

## Input and ownership contract

| Hit or transition | Expected behavior |
| --- | --- |
| Body, relay or overlapping marker hits | Existing [object actions](PR18D_CONTEXT_ACTIONS.md) and chooser first. Marker glyphs have enlarged hits. A marker label inherits only its existing group. Shift+F10/Menu stays marker-specific. No new label targets. |
| Link or transparent hop hit area, painted track, annotation, control, unrelated overlay or editable text | No spatial action. Preserve native behavior, selection and the primary interaction. Guides ignore pointer events. A painted track is conservatively excluded. |
| True SVG background | Ordinary secondary click only. Use the existing cursor placement, measured width up to 288 px, 8 px gap and independent flips. Only look beneath the active backdrop. A new point or object replaces the page and guide in one modal. An inside secondary click stays local. |
| Touch or hybrid | Test Place → Pick on map / Enter coordinates. One tap supplies the point. Motion cancels activation and permits pan. A second contact cancels the pick and permits pinch. Escape, explicit Cancel, lost capture, pointer cancellation and blur retire pending input. The next independent gesture remains available. No long press. |
| Keyboard | Keep numeric entry via Place, Tab, field editing, Enter and Escape. Use the existing named dialog with contained focus, Close and return without scrolling. No extra permanent controls or crosshair. Arrow keys already pan and numeric fields provide precise entry. |
| Freshness | Resolve again on retarget. Guard execution against camera, CTM, scope, frame, pack/route, input, session or date changes. Invalidate pending picks on external scroll, reflow, Back or hidden workspace. Do not steal newer focus. Preserve a populated draft on mere resize. |
| Playback | A moving point would invalidate every 250 ms. Prefer explicit Pause over menu-induced pause or silently following playback. While playing, give guidance and leave the browser menu native on empty space. Cancellation never resumes or stops time. |
| Existing or invalid draft | Do not stack over another editor or overwrite it. Invalid preflight gives a reason and a fresh pick. During editing retain the current numeric workflow and disable invalid confirmation. Require review before a conflicting plan replacement. No popup history entry or stored camera. |


## What changes for the player

These are scripted observations, with **no player study**. A mouse action is one secondary or primary click. Distances sum straight lines between recorded event positions from the already-sighted target to the center of Confirm. They include travel to the current toolbar or to a menu command. A real user can click nearer edges. On phones the same calculation describes separation between tap targets, not continuous finger travel.

| Matched case | Current | A · command first | B · preview first |
| --- | ---: | ---: | ---: |
| Desktop activations through confirmation | 3 | 3 | 3 |
| First evaluated orbit visible after | 2 | 2 | **1** |
| System travel at (813, 276) | 686 px | 647 px | 705 px |
| Path travel at (792, 216) | 502 px | 589 px | 646 px |
| System / Path map area under popover | 0 / 0% | 13.3 / 14.4% | 16.7 / 18.0% |
| Phone activations through confirmation | **3** | 4 | 5 |
| Phone tap separation at (239, 227) | 811 px | 1,864 px | 2,098 px |
| Phone plot covered by review at that point | 0 | 0 | 0 |

- On desktop the 737.22 × 414 plot kept both chain endpoints visible at these points. The menus measured 288 × 156.19 and 288 × 195.38. The extra 39 px buys an evaluated orbit, angle, period and point-in-time clearance. At (582, 207) a trial B overlay covered the route. An unobscured target is more reliable than an unobscured route under the approved cursor rule.
- At 390 × 844 the 368 × 354.47 plot stays above the B sheet. Its 370 × 203.38 surface covers time controls. The intermediate method sheet requires a trip from the top of the map to the bottom, back to the point, and in B down again. Current already lets the user tap once the editor is open. An ellipsis would also compete with the existing object picker.
- A different visible blank point while reviewing costs one new secondary click. Once editing, one ordinary map click corrects the draft. Current also allows a direct correction after an invalid map input. Both proposed treatments reject invalid points before editor entry and keep a fresh pick available. A and B cost one Escape to cancel at either stage, or one Close / Cancel. Neither changes the camera. Fit deliberately reframes.
- **Camera tools.** The optional Zoom kept X fixed to within 0.001 m at the clicked point, but cost a right-click, a command and another pick. Wheel zoom already preserves the cursor. Center trades a drag for two commands. The expanded B panel covered 51.2% of a 409 × 270 plot and one endpoint in the edge test. Omit both tools. Keep existing drag, pinch, wheel, fit and numeric entry.
- **Design critique.** Using Impeccable’s cognitive-load and craft guidance on rendered Chromium screens, B answers “which orbit?” before committing attention to a form. A asks the user to infer the orbit from the radius. The live guard text matters most when the projected center is a planet. Keep B’s one primary command and visible Close. The keyboard already has labeled, precise fields. A crosshair would overload the pan arrows. No long press or extra toolbar.

## Response times

One local Vite production-mode **study** build, Chromium 156.0.8078.79 on Linux, Node 24.22.3, Playwright 1.65.1, two CPUs of quota and 8 GiB. System, 1280 × 720, reduced motion. The recorded interval around the batch had 364 throttled scheduling periods out of 872. Development comparison data and real device latency are outside this experiment.

[Driver](pr18e-prototype/review.mjs) uses four fresh contexts per treatment per pack, reversing treatment order on alternate rounds. Each A/B context has one cold pair and five warm pairs, with Escape between openings. Each context has a first editor update plus five warm changes. Times start at capture of a trusted browser event and end at the next animation frame after DOM mutation and layout. The driver checks pin identity and position. This excludes hand movement, Playwright dispatch, reading and physical display latency. Each warm cell shows **median / nearest-rank p95 / max** in ms for 20 samples.

| System and design | Open | Retarget | Change point in editor |
| --- | --- | --- | --- |
| Stock · current | — | — | 35.6 / 48.1 / 55.2 |
| Stock · A | 9.75 / 12.6 / 17.8 | 6.25 / 12.9 / 28.5 | 36.8 / 53.8 / 56.6 |
| Stock · B | 9.45 / 13.9 / 14.7 | 6.9 / 12.6 / 13.8 | 39.75 / 51.4 / 59.0 |
| OPM · current | — | — | 42.6 / 52.0 / 53.5 |
| OPM · A | 10.6 / 14.8 / 15.1 | 6.35 / 8.9 / 12.0 | 35.6 / 48.0 / 50.0 |
| OPM · B | 9.8 / 12.9 / 13.4 | 6.3 / 20.0 / 24.0 | 35.8 / 47.8 / 48.9 |

**First actions**, four independent contexts, ms. For current the two columns are click to empty editor and first pointer-up to evaluated preview. For A/B they are first contextmenu to panel and later command to populated editor after the open/retarget series. B’s first panel already includes the evaluated preview. Do not sum these into a human completion time.

| Fixture | First surface | Editor preview |
| --- | --- | --- |
| Stock current | 54.7, 52.3, 58.7, 63.3 | 44.7, 44.0, 39.9, 37.9 |
| Stock A | 36.3, 22.0, 19.8, 19.5 | 74.5, 62.7, 69.4, 55.3 |
| Stock B | 27.2, 18.7, 27.6, 19.1 | 59.3, 66.8, 84.9, 76.9 |
| OPM current | 60.4, 59.2, 69.4, 61.0 | 56.2, 44.1, 42.9, 95.6 |
| OPM A | 19.2, 19.6, 22.9, 23.1 | 73.2, 80.1, 67.6, 71.0 |
| OPM B | 20.3, 20.7, 22.9, 24.9 | 70.8, 64.4, 63.5, 66.6 |

All warm context menus met the provisional 50 ms median and 100 ms p95 goals. Editor work was consistently more expensive, including a 95.6 ms first control update. No claim of faster orbital calculations. The instrumentation counted direct sweep scheduling and store publications, with no new sweep or publication during preview cycles. No point evaluation runs on pointer movement. The Chromium listener inventory after one dismissal and eight more cycles matched by type (window 14, document 4, map 152, including framework handlers). This checks accumulation, not heap retention.


## Verification and release boundary

In a second terminal at the same revision, with the isolated server above and Playwright Chromium installed (or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to a local Chromium executable), run one command at a time.

```sh
review=docs/design/pr18e-prototype
out="$(mktemp -d)"
node "$review/review.mjs" gallery "$out/captures"
node "$review/review.mjs" timing
node "$review/build-viewer.mjs" "$out/Signals.html"
# See FEASIBILITY.md for the isolated numerical suite.
npm test -- --maxWorkers=1
npm run lint
npm run build
npx --no-install playwright test --config=playwright.production.config.ts --workers=2 --retries=0 \
  --output="$out/controls" e2e/kcalbeloh-overview.spec.ts:435 e2e/estimate-clarity.spec.ts:246 \
  e2e/context-mission.spec.ts:412 e2e/context-mission.spec.ts:449 e2e/context-mission.spec.ts:480 \
  e2e/context-mission.spec.ts:569 e2e/context-signals.spec.ts e2e/signals-workspace.spec.ts:26 \
  e2e/signals-workspace.spec.ts:236 e2e/signals-workspace.spec.ts:352 \
  e2e/orbital-relays.spec.ts:72 e2e/orbital-relays.spec.ts:301
```

- **Base.** #139 squash `7e2a88a14e6ea19b7df584694cfa96152e06d2c2` has parent `be734b2bc5e193891233786a89817753b2311e05`. The two-endpoint diff against `c03c001eb746c6458ef7a8469cd395b5a7f5874d` is empty. Both trees are `9f1227bc976fc7887b410c1de4694369eb0a37d5`. Verified picker press ownership, touch controls, body-card handoff and atomic Rouqea camera sample.
- **Production controls.** First run 27/27 desktop and 27/27 mobile Chromium in 4.2 min, local Wrangler, two workers, retain-on-failure and zero retries. Includes held picker cancellation, compact controls, both Rouqea controls, the complete Signals contextual file, map navigation, playback, RSS and constellation precision. No four-shard campaign.
- **Walkthroughs.** All nine matched cells confirmed the same full-precision orbit and antenna within each row. System radius 49,447,086,953.084274 m, Path 14,325,382,085.289778 m and phone 10,220,886,471.694864 m. Browser pins landed within one CSS px. Opening, retargeting, invalid input and Cancel caused zero study publications. Confirm produced exactly one commit in each matched cell. Additional cases retained prior order and loadouts at one and two occupied slots, rejected three, changed only the new antenna to RA-2 and retained RSS epoch −0.5. No IndexedDB persistence owner was mounted.
- **Input coverage.** Chromium exercised both prototypes, including point → Kerbin → point, overlap selection priority, native modified input, an occupied RSS track, Shift+F10, keyboard-only numeric confirmation, popup dismissal, full-plan replacement, window resize, CSS scale and fractional translation, external scroll, explicit pause, wheel, camera utilities and edge flips. Touch emulation included 390 × 844, 320 × 568, 667 × 375, rotation, interruption, pan, pinch and the next valid tap. Additional checks at 1280 × 720 hybrid, 1440 × 900 and 1920 × 1080 with 150% root text. No external requests or page/console errors in the completed walkthrough.
- **Iteration ledger.** A quoting error in the disposable installer stopped a build before compilation. The first gallery driver waited for a nonexistent control popover. The next found a genuinely unnamed Cancel button caused by nested status text. Added an explicit accessible name. The first mixed-fixture run aimed at a painted RSS path and was correctly rejected. Kept that negative case and used a separate empty coordinate. A two-contact probe then found a lost second press while armed. The map panned 24, −18 px at zoom 1. Preserving the original blank-press identity through cancellation delivered both contacts to the map and zoomed to 1.7244× with no pan or draft. The integrated rerun passed, without retries or sleeps.

- **Units and builds.** 8/8 isolated tests, 166/166 focused unit controls and 2,173/2,173 full Vitest (104 files, includes the 166). ESLint, strict TypeScript and both Vite builds passed, retaining the existing large-chunk advisory. Matched clean and candidate root builds with the same locked dependencies and Cloudflare target had 174 identical paths and SHA-256 hashes, including HTML, headers and navigation. No study module, guide, fixture, viewer or gallery in the output.
- **Gallery.** Reviewed 18 PNGs, links and dimensions. [Builder](pr18e-prototype/build-viewer.mjs) uses the [existing fixed-asset and CSP tooling](pr18c-prototype/build-images.mjs). Both relative loopback and standalone offline-memory checks exercised the three scenarios, switching, compare, synchronized 1:1 scrolling and narrow layout. All nine embedded PNGs matched the originals, the inline hash matched, and standalone issued zero network requests with no console or policy errors. Managed Chromium blocked direct file navigation with `ERR_BLOCKED_BY_ADMINISTRATOR`. Direct opening in an unrestricted browser remains a manual check.
- **Limits.** No installed Firefox or WebKit executable. Physical touch, stylus, assistive technology and software keyboards remain unverified. No user study. The Impeccable launcher was absent. Its critique rubric and craft guidance were applied directly to rendered images. No hosted results accessed.

## Handoff if approved

1. **Signals owner.** Pass a typed location capability from [the planner](../../src/components/InterplanetaryPlanner.tsx) only to standalone Signals. Make placement eligibility a shared read-only decision with the editor. Pass real playback state from [the inspection bar](../../src/components/signals/SignalInspectionBar.tsx). The study reads its rendered state and uses a local event for the touch method sheet. Those are archive adapters. Keep full precision in the proposal, revalidate on command and confirm, and reject a stale session even if IDs repeat.
2. **Map and presenter owners.** Resolve one immutable hit with the live projection. Extend [the presenter](../../src/components/contextActions/MapActions.tsx) with a typed location alternative to marker candidates. Keep the existing object provider first. Include the live transform in the execution guard for CSS changes without a resize. Reuse its focus, invalidation and placement policies. The trial uses geometry, viewBox and current revision checks but does not independently track arbitrary transform-only changes after invocation.
3. **Product acceptance.** Replay all three fixtures and negative controls. Check the installed pack identity, reversed and forced paths, sparse IDs, exact undo/reload and mixed antenna arrays. Require zero real writes before confirmation and one working revision after, including fresh and conflicting tabs. Verify blur, tab changes, history Back, navigation guards, assistive focus and rapid presses through resize against the real shell. Do not silently drop a dirty draft. Profile a production integration separately. Roll back by withholding the location capability. Existing controls, snapshots, calculations and object menus work independently.

No changes to Mission, Timeline, Network & Deployment, legacy CommNet, route formats, kRPC, PR 19 or other integrations. No alerts, inferred maneuver dates, game connections or new orbit model. The implementation decision remains with the maintainer.
