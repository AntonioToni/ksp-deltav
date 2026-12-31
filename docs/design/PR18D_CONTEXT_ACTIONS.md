# PR 18D — Map actions in Mission and Signals

**Right-click a Mission or Signals marker, or focus it and press Shift+F10 or the Menu key.** Tab reveals Actions on mouse-only maps. On touch hardware, use the ⋯ button. Choose the current object or pick a marker. Brackets identify the target without changing the route or relay selection. Escape cancels. Review edits before applying them.

[Approved cursor B+](PR18C_CONTEXT_MENUS.md) · [About focus precedent](PR18C1_PERFORMANCE_AND_TEST_AUDIT.md) · [Roadmap](../V2_ROADMAP.md)

## Refinement — shallow maps, reference cards and input

| Production view | Full-size images |
| --- | --- |
| 320×568, identical regional map allocation | [Reviewed collapse](../assets/context-actions/refinement/before.png) → [Restored four-button fit](../assets/context-actions/refinement/after.png) |
| Mission | [Mouse toolbar](../assets/context-actions/refinement/mouse.png) · [Touch ellipsis](../assets/context-actions/refinement/touch.png) · [Pick or cancel](../assets/context-actions/refinement/armed.png) · [Sheet](../assets/context-actions/refinement/sheet.png) · [Landscape](../assets/context-actions/refinement/landscape.png) |
| Body information | [Kerbin](../assets/context-actions/refinement/kerbin.png) · [Eeloo at the edge](../assets/context-actions/refinement/edge-eeloo.png) · [Signals Path](../assets/context-actions/refinement/path.png) · [System Jool](../assets/context-actions/refinement/system.png) |

### Why Rouqea disappeared

The supplied desktop and mobile failures occurred after selecting Kcalbeloh reference and before editing the personal allowance. On local Chromium the unchanged estimate journey initially **passed on both revisions**. Reviewed `ccf7f38` took 13.4/14.2 s and development `be734b2` took 14.1/14.0 s (desktop/mobile). The origin wrapped onto an extra line, giving the SVG 85.953125 px, below the 98 px grid threshold. Both builds hit an 8.99 px circle. The reviewed toolbar nevertheless extended to y=302.80 in a plot ending at 206.75. Its corner test missed the opposite edge.

To match the reported allocation, a separate local production capture used `#start-state { letter-spacing: -.3px }` on every revision. Only the capture driver adjusted wrapping. The 320×568 screenshots show the same 1167.5×535.5 short layout in a 320×101.546875 px SVG at (0, 120.797) before the second pick.

| Build and input | Toolbar x, y and size (px) | Scale | ViewBox x, y, width, height (rounded) | Rouqea diameter and center hit |
| --- | --- | ---: | --- | --- |
| Development, either | 182, 124.80 · 134×46 row | 0.189630 | −260, 0, 1687.50, 535.50 | 10.62 px, circle |
| Reviewed, either | 226, 128.34 · 90×90 grid | 0.002889 | −54805.34, 0, 110778.18, 35153.68 | 0.16 px, SVG |
| Fit alone, either · final touch | 226, 128.34 · 90×90 grid | 0.188437 | 0, −1.70, 1698.18, 538.89 | 10.55 px, circle |
| Final fine pointer | 182, 124.80 · 134×46 row | 0.189630 | −260, 0, 1687.50, 535.50 | 10.62 px, circle |

A 90 px square plus two 4 px insets fits at 98 px. Reserving 100 px below left zero height through 100 px and 1.546875 px here. The click at (160.52, 121.16) hit the SVG. Six new geometry tests failed before correction. **With all four buttons still present**, reserving the right 100 px left 220 px across the full height. The hit at (113.39, 174.44) reached Rouqea. The original journey and new [reflow test](../../e2e/kcalbeloh-overview.spec.ts) both passed in both projects at this stage.

[Fit](../../src/components/mapViewport.ts) now checks complete footprints, marker clearance and overview headings at natural scale. Otherwise compare feasible bottom and side reservations with a 6 px gutter, independent of pan and zoom. At the local 85.95 px height touch uses a 178×46 row and a smaller 6.33 px circle, keeping every control inside. Use zoom for closer inspection. Hidden maps defer sizing. When no strip leaves even one control size for the plot, retain natural scale and scroll the controls internally.

### Following the target

The [handoff](../../src/components/bodyAction.ts) snapshots the last point or chosen glyph and panel separately from the focus destination. Keyboard, overlap and known-selection launches use the final marker. The summary measures its own wrapped size up to 370 px, retains the opening directions where feasible with an 8 px gap, flips independently and clamps to the visual viewport. Reflow can move the anchor to the live glyph. A newer focus owner wins on dismissal. Otherwise use the valid invoker or map. The existing Body Library owns summary, full reader and traversal. No extra history step or persisted coordinates.

At 1440×900, Kerbin (625, 697) opened at (633, 368.91) above the click. Path Kerbin (589, 310) opened at (597, 318) and System Jool (811, 240) at (819, 248). All measured 370×320.09. At 1280×720, Ike, Mun, Pol and Eeloo exercised all four directions. The card can cover nearby content. Compact sheets and ordinary information buttons keep their placement.

### Local evidence

Feature start `ccf7f38d894381a78ae28394e83bdb89d23c1f74`, development `be734b2bc5e193891233786a89817753b2311e05`, final source `90c139913ec203bf868dbc86ed3389cd6a33e1ce`. Local Wrangler served production tests, with two workers, zero retries and retain-on-failure traces. Vite Preview served captures and separate timings. Temporary traces used RAM-backed space with about 70 MiB free on disk. The first disposable base harness used conflicting checkout and output paths and stopped before collection. Separate paths fixed setup. An intermediate strict build caught a helper name collision.

- Launcher tests now check the footprint by capability and use keyboard entry or a real tap. A Tab check starts at Fit. Held Escape and Shift still require an armed picker. Body dismissal expects the chosen marker. Tests retain the zero-write checks, one put for an intended Mission change, repeated-stop budgets and authored loadouts.
- On `d8d2cf2` the three complete production files passed 100/100. Extra repetitions of the original estimate case passed 10/10 per project. Production controls passed 40/40 per project across map navigation, portrait Stock, OPM and RSS, Kcalbeloh and combined overviews, responsive dock, Signals zoom, body return and history, scroll and header focus.
- Switching off touch left an empty fourth grid cell on both projects. ResizeObserver saw no size change. Fit now depends explicitly on the control count. A synthetic 101×101 test also caught a grid leaving only 1 px on either axis. The first correction passed desktop. The mobile fixture detached its touch session before checking the restored viewBox, switching input again. Keeping the session through the assertions passed 2/2.
- Focused Vitest passed 106/106. Full Vitest passed 2,173/2,173 in 104 files. ESLint, strict TypeScript with Vite build, deployment tests (61 Node, 25 Python) and whitespace checks passed. The existing main chunk size warning remains.

| Local browser run | Desktop | Pixel 7 emulation |
| --- | ---: | ---: |
| Final production, complete Mission / Signals contextual files | 19/19 · 15/15 | 19/19 · 15/15 |
| Final production, complete estimate-clarity | 16/16 | 16/16 |
| Same batch, reflow and three navigation controls | 4/4 | 4/4 |
| Separate final production repeats of estimate-clarity line 246, median / max | 10/10 · 13.89 / 14.95 s | 10/10 · 12.56 / 14.20 s |
| Development, initial integration | 9/11 | 9/11 |
| Development, final focused set | 3/5 | 3/5 |

The initial development misses were all console assertions on Emotion’s existing Mission `:first-child` warning. Clean development produced the same warning in both projects on the original estimate case and the existing Stock + Kcalbeloh overview at 320×568. After the last fit change, Vite initially refused startup because its earlier exited process left a lock. Archiving only the confirmed stopped process's lock allowed collection. The final development run passed all six contextual executions. Both reflow cases and the mobile estimate completed their UI checks and failed the console guard. Desktop reached Rouqea at 21.85 s and verified the 25 m/s total at 29.76 s. It ran out of the 30 s budget reopening Budget assumptions, with the console warning also present.

Matched development follow-up, two workers per build, candidate then clean base. Run the same estimate case alongside the existing Stock + Kcalbeloh 320×568 overview (line 417). Both builds finished 0/4. The estimate timed out after selection on candidate desktop and both base projects. Candidate mobile completed the interaction and failed the console check. Both overview projects on each build failed only the console check. All four estimate runs selected Rouqea and verified 0 m/s within the budget. These late timeouts leave a separate development timing risk. No warning suppression, selector change, extended limit or retry.

The 108-case final production run took 8m42s with CPU throttling in 5,143 of 5,218 periods. No automatic retries. Local Chromium and synthetic touch only, including 320×568, 360×640, 390×844, 412×839, 568×320, 667×375, 844×390, 1280×720, 1440×900 and 1920×1080. The mixed-input probe paired a fine primary pointer with five simulated touch points. Physical hybrid devices, assistive technology and other engines remain unverified. No full shard campaign or hosted checks.

Use the environment in the original reproduction guide. Run the following separately on the built source.

```sh
npx --no-install playwright test --config=playwright.production.config.ts e2e/estimate-clarity.spec.ts:246 --repeat-each=10 --workers=2 --retries=0
npx --no-install playwright test --config=playwright.production.config.ts e2e/context-mission.spec.ts e2e/context-signals.spec.ts e2e/estimate-clarity.spec.ts e2e/kcalbeloh-overview.spec.ts:435 e2e/map-navigation.spec.ts:129 e2e/map-navigation.spec.ts:250 e2e/map-navigation.spec.ts:297 --workers=2 --retries=0
npm run test:e2e -- e2e/context-mission.spec.ts e2e/context-signals.spec.ts e2e/estimate-clarity.spec.ts:246 e2e/kcalbeloh-overview.spec.ts:435 -g 'capability-based|rapid Mission|System overlap|treats zero and directional|keeps Rouqea selectable' --workers=2 --retries=0
```

### Warm interaction recheck

Same trusted contextmenu-to-frame protocol described below, four fresh contexts per main host, five warm pairs each. Values in ms, nearest rank.

| Action | Warm median | p95 | Max |
| --- | ---: | ---: | ---: |
| Mission open | 23.9 | 40.8 | 73.2 |
| Mission retarget | 13.6 | 26.8 | 29.9 |
| Path open | 17.9 | 29.4 | 61.5 |
| Path retarget | 13.7 | 28.0 | 29.8 |

All four groups stayed within the provisional 50/100 ms goals. Mission open was slower than the prior picker pass (21.6/30.2). Five warm OPM + Kcalbeloh System pairs gave 21.0/22.5 ms open/retarget medians. Listener counts by type stayed stable from the first dismissal through the sixth in all nine contexts. Each dismissal left no panel, the same host state and no Signals curve rewrite. The new fit work runs on geometry or capability changes. Pointer motion still performs no marker scans. These observations cannot rule out small costs or heap retention.

## Initial production gallery

| Task | Desktop | Phone |
| --- | --- | --- |
| Keep Duna surface as destination | [Duna low orbit](../assets/context-actions/mission.png) · [Review stop and total](../assets/context-actions/review.png) | [Pick a point](../assets/context-actions/mission-phone.png) |
| Visit Mun twice | [Choose an occurrence](../assets/context-actions/visits.png) · [Last-stop guard](../assets/context-actions/guard.png) · [Move earlier](../assets/context-actions/move.png) | [Short landscape](../assets/context-actions/landscape.png) |
| Inspect an orbital relay | [Path](../assets/context-actions/path.png) · [Overlapping relays](../assets/context-actions/chooser.png) | [Path sheet](../assets/context-actions/path-phone.png) |
| Retarget without selecting | [Relay selected](../assets/context-actions/relay.png) → [Jool targeted](../assets/context-actions/system.png) | [System sheet](../assets/context-actions/system-phone.png) |
| Work near the viewport boundary | [Both axes flipped](../assets/context-actions/edge.png) · [Enlarged text](../assets/context-actions/large-text.png) | [320 px](../assets/context-actions/narrow.png) |

These are local production captures with synthetic Stock plans. The working records use the existing planner validator. Screenshots show the same planner a player uses. Existing in-app artwork credits apply.

## Five-minute review

1. In Mission pick Kerbin surface and Duna surface. Right-click Duna **Orbit**. Check the 60 km point, current route and proposed budget. Cancel, then apply Add stop. The destination stays on the surface.
2. Use Stops to list Mun low orbit, Minmus low orbit and Mun low orbit. Open Manage visits on Mun. Cancel removing stop 3. Move stop 3 earlier, or insert another point before stop 3. The two consecutive Mun visits can have a zero-length leg.
3. In standalone Signals use Actual orbits, an in-game date at UT 0 and Place orbital relay. Set radius 17 Gm and angle −90°. Confirm, select the relay and open System. Right-click Jool, then another exposed marker. Escape leaves the relay selected. Try the same operation through ⋯ (or Tab to Actions) and Choose another target.
4. Tab to a marker and press Shift+F10 or the Menu key. Tab and Shift+Tab traverse the dialog. Enter or Space activates the focused command. Cancel returns to the previous command, Escape dismisses the surface. Ordinary Enter and Space on markers still perform the primary action.

## What owns each command

| Target | Action and result | Preconditions and owner |
| --- | --- | --- |
| Mission node | Set origin or destination. Add stop or insert before a listed occurrence. | [Mission](../../src/workspaces/Mission.tsx) uses explicit endpoint setters or changeStops. The armed primary side is independent. Exact node IDs distinguish encounter, elliptical, orbit and surface. No new portrait or label hit zones. |
| Intermediate stop | Manage visits, move one earlier or later, remove with review. | [Route actions](../../src/workspaces/missionActions.ts) bind slot and node to the loaded revision. Boundary moves, identical adjacent swaps and a fifth stop explain why unavailable. |
| Mission preview | Before and after order in travel direction and total m/s including reserve. | The host supplies its graph after allowances and atmospheric choices. findMissionRoute and calculateBudget use the actual mission mode. Incomplete endpoints are identified. Unreachable plans block Apply with the route error. Reordering never deduplicates visits. |
| Signals body | Set transmitter or receiver. Add the exact unused body before the receiver. | [Signals actions](../../src/components/signals/signalActions.ts) resolve receivingEndpoint and its other slot. Keep endpoint antennas. Check duplicates, DSN, three slots and the placed relays’ stellar region. Explicit addition cannot substitute a suggested body. |
| Signals endpoint | Reverse the path after reviewing the direction, relays and endpoint loadouts. | [Planner](../../src/components/InterplanetaryPlanner.tsx) retains reverseLink / reversePath and capability guards. Setup owns unavailable DSN transitions. Existing automatic routing can still bypass relays. |
| Placed relay | Inspect or edit orbit, open its antenna in Setup, or review removal with loadout. | Match both authored ID and orbital reference. Inspect changes selection only. Orbit placement keeps its own preview, validation and confirmation. Setup retains its existing edit semantics. Pending placement and spacing block competing edits. |
| Eligible body | View body information. | [Body handoff](../../src/components/bodyAction.ts) supplies the active pack's body ID, the transient anchor and weak references for focus restoration. |

No new undo stack, share format, database, history entry, route or calculation. The surface never persists an intermediate choice. Timeline remains the unchanged interaction reference. No commands on blank space, graph ticks, hops, maneuvers, Network, Bodies, Plans or legacy CommNet. No cross-workspace plan mutations, kRPC or PR 19 integration.

## Interaction and lifetime

- [MapActions](../../src/components/contextActions/MapActions.tsx) listens on its host SVG. Any coarse pointer or positive maximum touch points enables a single 44×44 ellipsis. It opens the inspected object or arms a one-shot pick. The cancel icon, pressed state and status identify picking. Activate again or press Escape to cancel. A wide simulated touch laptop retained both this button and mouse retargeting. The sheet breakpoint is independent. About explains the shortcuts.
- The [panel](../../src/components/contextActions/ActionPanel.tsx) is one named Material modal dialog with a focus trap and native buttons. It starts on Close or, for reviews, Cancel. Unavailable buttons expose reasons. Drilling into a chooser or review replaces content in place. Returning restores the preceding command, scrolls it into view and preserves the original anchor.
- [Placement](../../src/components/contextActions/geometry.ts) measures the wrapped panel before paint, up to 288 CSS px. Pointer requests use the original client point, keyboard requests use the glyph rectangle and known-object Actions uses the button. Prefer 8 px right and below, allow exact fits, flip each axis independently, prefer more room then forward on ties and clamp last. Respect the visual viewport with 10 px plus safe insets. Compact workspaces use the sheet with 48 px rows, internal scrolling and a top fallback when it keeps the subject clear. Desktop rows are at least 44 px.
- Resolve the actual hit through inverse live SVG transforms, testing projected hit shapes only on invocation. Coincident participants get a named chooser. A second or third ordinary right-click checks the foremost hit beneath this dialog layer alone. In-dialog secondary clicks stay local. Outside primary dismissal consumes the click. Modified gestures and unsupported surfaces retain native behavior.
- Validate plan session and owned input identities, URL, map frame and connected markers. Rebuild the command path by stable keys at execution and again on Apply. Movement, cancellation, scroll, real resize, plan replacement or presenter unmount invalidate stale interaction. An observer delivery for already-current geometry is harmless. No marker sweep during ordinary pan.
- On exit use the latest connected visible invoker, then the launcher and named map. Do not pan to reveal programmatic return focus. A newer valid focus owner wins. The antenna handoff follows the selected Setup card and checks the owner before focusing. Body inspection uses its own focus and history lifecycle.

## Initial visual checks

The same local production build rendered Mission at 1280×720, 1440×900, 1920×1080, 390×844, 320×568, 667×375 and 1024×654 with 200% root text. Path and System were captured at 1440×900 and 390×844. Measured minimum command heights were 44 and 48 px respectively, with no horizontal overflow in the panels or page. The 667×375 panel scrolls within 248.5 px. The 320 px version wraps the current route. The unchanged Timeline Agenda still shows six complete rows at 390×844 in the PR 18B scenario.

| Real 1280×720 Mission target | Pointer x, y | Dialog left, top | Direction |
| --- | --- | --- | --- |
| Ike surface | 229, 102 | 237, 110 | Right and below |
| Mun surface | 229, 516 | 237, 223.81 | Right and above |
| Pol surface | 1072, 102 | 776, 110 | Left and below |
| Eeloo surface | 1065, 452 | 769, 159.81 | Left and above |

Each box measured 288 × 284.19 CSS px. Its nearest edges stayed 8 px from the pointer. As in the final 18C decision, the dialog can cover part of the route. Dismiss it to use the covered control. Neither camera moves to make space.

## Initial production measurements

Baseline `be734b2bc5e193891233786a89817753b2311e05` and implementation `6b89647dfb09bcc5fbee474b244bfec7b595db3a`. Debian 13, Node 24.22.3, npm 11.19.1, locked Playwright 1.65.1 and headless Chromium 156.0.8078.79. Two CPUs of quota (200000/100000 µs), 8 GiB memory limit, about 145 MiB used initially. Only 19 MiB disk space initially available. Temporary traces, caches and baseline build used RAM-backed space. Builds, benchmarks and acceptance runs ran separately.

### Menu latency

Serve each built dist on loopback with Vite preview. Use 1280×720 and reduced motion. In a separate local Playwright driver, wait for the real map, fonts and initial chart where applicable. Use the center of the exposed glyph and verify the second is clear of the panel. Capture a trusted contextmenu, wait for a frame with the one expected heading and nonzero panel rectangle, then time through the following animation frame. Check native handling and the new title. Escape after each pair and compare host state. No timing hooks ship in the app. Timing runs used no test runner tracing. Regression runs kept the normal trace policy.

Four fresh contexts per host, alternating Mission and Path. One first pair and five warm pairs per context, nearest-rank statistics in ms. Mission used Kerbin surface → Duna surface with 10% reserve, targeting Mun low orbit then Duna low orbit. Path used UT 0 with the 17 Gm relay, targeting orbital relay 1 then Kerbin.

| Action | First in each context | Warm n | Median | p95 | Max | Median to layout |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Mission open | 42.1, 44.0, 40.0, 40.5 | 20 | 22.4 | 31.9 | 35.1 | 19.7 |
| Mission retarget | 20.5, 18.0, 20.9, 13.2 | 20 | 14.5 | 27.1 | 28.8 | 5.2 |
| Path open | 36.3, 22.6, 29.2, 35.9 | 20 | 17.7 | 26.1 | 26.2 | 7.5 |
| Path retarget | 27.9, 21.5, 27.0, 24.3 | 20 | 14.5 | 28.9 | 29.9 | 6.6 |
| OPM + Kcalbeloh System open | 20.5 | 5 | 25.4 | — | 28.4 | 9.2 |
| System retarget | 19.8 | 5 | 16.2 | — | 26.9 | 6.0 |

All four main warm samples met the provisional 50 ms median and 100 ms p95 targets. Historical prototype median/p95 values were Mission 54.9/89.4 and 33.6/50.0, Signals 48.9/66.2 and 51.0/79.8. Those are context only. The dense pack used the System projection with 11 exposed map bodies and a Neidon → Jool pair. One context is a spot check. The maximum measured warm frame gap was 33.2 ms. Map, window and document listener counts by event type stayed stable from the first dismissal through the sixth in every series. No lingering panels, console errors, external requests or plotted curve rewrites were observed. This checks visible output and listener counts, not every internal operation or heap retention.

### Closed-panel controls

Four separate contexts per host per build. Compare a 12-event wheel zoom and a 90 × 35 px drag over 30 input steps on blank space. Require a changed camera. Mission transfers pointer capture off the SVG after the first two moves, so the frame loop continues independently. Frame gaps include layout and headless browser scheduling.

| Gesture | Baseline frames, median / p95 / max ms | Candidate frames, median / p95 / max ms |
| --- | --- | --- |
| Mission zoom | 105, 16.6 / 26.9 / 76.9 | 100, 16.7 / 20.2 / 32.0 |
| Mission pan | 148, 16.6 / 21.2 / 24.0 | 127, 16.6 / 18.2 / 35.1 |
| Path zoom | 98, 16.7 / 21.6 / 27.2 | 96, 16.4 / 18.2 / 22.6 |
| Path pan | 162, 16.6 / 20.3 / 29.6 | 127, 16.6 / 17.8 / 22.2 |

| Signals, four observations in ms | Baseline | Candidate |
| --- | --- | --- |
| Navigation to visible map | 1236, 1762, 1186, 1550 | 1220, 1228, 1108, 1106 |
| Navigation to sampled direct curve | 1526, 2073, 1767, 1957 | 1575, 1531, 1383, 1310 |
| 30-day choice to changed relay curve | 424, 337, 263, 207 | 248, 180, 187, 211 |

Medians stayed close to one frame. The worst Mission pan gap grew by 11.1 ms. These are small, sequential local samples with scheduling variation. They do not establish a general speedup or a physical-device frame guarantee.

### Loading and scope

With the same lockfile and Cloudflare build target, local output grew from 173 to 174 files. Vite gzip sizes in decimal kB changed from 273.42 to 273.48 for main, 56.10 to 57.73 for Mission, 8.00 to 9.56 for Signals, 56.41 to 57.00 for InterplanetaryPlanner and 0.52 to 6.08 for the shared FitScreenRounded chunk. The existing main chunk size warning remains. Across the four Mission controls per build the same set of JS resources loaded within each build. It grew from 10 to 11 files, 1,083,138 to 1,102,155 bytes, or 340,346 to 347,804 bytes compressed individually with gzip level 6. No initial Signals, InterplanetaryPlanner or Timeline chunk, prototype modules, sample harness, review images or kRPC code were found.

## Validation and reproduction

### Starting revision

The #138 squash has parent `d487c4624688c17631b7c2dbf9877d8a65f13869`. Both squash and reviewed head `9fb788d94eda0146ab30b4fe57539176e03fbc82` resolve to tree `ac0bd1fd1a6adcd94e2ce0d77dd98a7d1058a6bc`. The two-endpoint diff is empty. The approved #135 record and #136 / #138 regression probes remain in place. Compare the [study cursor](../assets/context-menu-review/cursor/mission-cursor-clean.png) and [study sheet](../assets/context-menu-review/refinement/mission-phone-bplus.png) with the gallery. The initial Mission build grouped the trigger with its camera controls, except on the dense overview, where it sat by the region selector. Signals puts the trigger inside the map. This keeps both maps free of a new permanent toolbar.

### Reproduce locally

Use Node 24 and the locked dependencies. Here the installed tree matched the checkout lockfile. On a fresh checkout use `npm ci`. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` when using a system Chromium. Run each command separately. The production config serves the same local build with Wrangler on loopback. Keep two workers, zero retries and retain-on-failure traces.

```sh
export VITE_DEPLOY_TARGET=cloudflare
export WRANGLER_SEND_METRICS=false
npm run lint
npm test -- --maxWorkers=1
npm run build
npm run test:deployment
new_specs="e2e/context-mission.spec.ts e2e/context-signals.spec.ts"
direct="e2e/map-navigation.spec.ts:88 e2e/map-navigation.spec.ts:250 e2e/multi-stop.spec.ts:194 e2e/signals-workspace.spec.ts:26 e2e/signals-workspace.spec.ts:352 e2e/orbital-relays.spec.ts:72 e2e/body-hosts.spec.ts:250 e2e/body-library.spec.ts:55 e2e/header-links.spec.ts:96 e2e/header-links.spec.ts:133 e2e/commnet-route.spec.ts:35 e2e/working-plan.spec.ts:207"
more="e2e/orbital-relays.spec.ts:15 e2e/body-hosts.spec.ts:137 e2e/signals-workspace.spec.ts:387 e2e/portrait-maps.spec.ts:11 e2e/timeline-chart.spec.ts"
npm exec --no-install -- playwright test --config=playwright.production.config.ts $new_specs --workers=2 --retries=0
npm exec --no-install -- playwright test --config=playwright.production.config.ts $new_specs -g 'rapid Mission|rapid System' --repeat-each=5 --workers=2 --retries=0
npm exec --no-install -- playwright test --config=playwright.production.config.ts $direct $more --workers=2 --retries=0
npm run test:e2e -- $new_specs $direct --workers=2 --retries=0
git diff --check
```

[Mission tests](../../e2e/context-mission.spec.ts) verify precise targets, arm and cancel, actual placement, keyboard focus, touch, no click-through, late geometry notification versus genuine resize, a held press, history, short landscape, body return, conflicting records and rapid focus transfer. The Stock Duna and repeated-visit tests observe zero working-store puts through cancellation and one after Apply. They compare the full expected mission, selected nodes and independently requested budgets. The store unit test also checks one publication.

[Signals tests](../../e2e/context-signals.spec.ts) check Path and System, relay → Kerbin → Jool, identical working record on Cancel, the inspected relay and UT, overlapping orbital markers, capacity, reversal with asymmetric loadouts, removal by ID, stale replacement, orbit and antenna editors, a singular projection, pan and zoom. OPM + Kcalbeloh and RSS exercise body inspection under the active configuration. New tests use isolated validated plans and ordinary inputs. One deliberately held observer and one singular projection are test-local simulations.

### Development findings before final validation

- The first Mission type check exposed a name collision. The first portrait fit selection passed 77/79. Reserving extra controls in the dense overview regressed two fits. Keeping its three-control footprint and moving Actions to the region selector restored 82/82 in the expanded selection. Hooks lint caught a dependency and render-time ref usage. The host now supplies operations when resolving commands.
- The initial Mission development subset passed 10/10. The early Signals subset passed 1/14. Ten cases attempted to compute the accessible name of a launcher hidden by the open modal. Three cold starts missed the map readiness assertion. The tests now verify the dialog name and underlying launcher label while open, verify accessible launcher focus after dismissal where appropriate and establish shell readiness before waiting for the map. The first integrated production subset passed 30/30.
- The next production selection passed 7/10. Two assertions expected a redundant body discriminator absent from the saved plan format. The other failure revealed the mobile Setup section retained focus on Change antenna. Correcting the expected record and continuing that specific handoff to the combobox yielded 10/10.
- The first capture run (11/11) exposed a clipped fourth Mission control in short landscape on inspection. Both new reachability assertions then caught undersized grid rows (0/2). The scoped layout correction passed 2/2 in development and both cases in the final production set. The final visual run passed 12/12. These local capture scripts are separate from the collected browser catalogue.

### First runs on the tested implementation

| Selection | Desktop | Pixel 7 emulation | Wall time |
| --- | ---: | ---: | ---: |
| Production, new cases | 23/23 | 23/23 | 2m 53s |
| Production, rapid retargeting repeated five times per host | 10/10 | 10/10 | 1m 27s |
| Production, existing controls | 33/33 | 33/33 | 5m 32s |
| Development, new cases | 23/23 | 23/23 | Combined below |
| Development, existing controls | 11/13 | 11/13 | 9m 15s including new cases |

The existing production controls include the entire unchanged Timeline chart file (14 per project), #136 scroll and breakpoint probes, #138 focus transfer to Zoom in and Mun, CommNet history, competing working copies, Mission gestures, keyboard and stops, three portrait systems, Signals camera, wheel, mixed systems, relay placement and editing, and both Mission and Signals body return. The development selection uses the direct controls listed in the reproduction steps. No full four-shard run was attempted here.

The CPU controller reported throttling during 1,681/1,729 periods on the new production tests, 811/874 during rapid repetitions, 3,214/3,319 on production controls and 5,488/5,546 on the combined development run. Those counts describe scheduling pressure. They cannot establish why a specific assertion failed.

- Full Vitest passed **2,153/2,153** in 104 files in 66.29 s with one worker. This includes 20 additional tests for placement, revision identity, review paths, stop occurrences and relay actions. Focused new units also passed 20/20.
- ESLint, strict `tsc -b` plus Vite production build, and the local deployment tests (61 Node, 25 Python) passed. No changes to CI, dependency versions, trace policy, retries or timeout budgets.
- Development CommNet timed out on the final reopen in both projects. The 5,120 m/s assertions at lines 49, 65 and 74 had passed. The third assertion began at 28.1 and 28.4 s, nearly exhausting the 30 s limit. The complete production journeys including final focus restoration took 14.6 and 18.2 s.
- In both development multi-stop cases, the 6,210 m/s total and endpoint checks passed. The browser error assertion caught Emotion's server-rendering warning for the existing Mission `:first-child` style. No warning suppression was added.

### Matched development follow-up

After the first run, isolate the two failing controls together. Run `npm run test:e2e -- e2e/commnet-route.spec.ts:35 e2e/multi-stop.spec.ts:194 --workers=2 --retries=0` first on clean development, then on the implementation. Same engine, lock, projects, assertions, tracing and limits.

| Development control | Base desktop / mobile | Candidate desktop / mobile |
| --- | --- | --- |
| CommNet route and history | Timeout / pass 26.9 s | Pass 29.5 s / pass 26.7 s |
| Multi-stop pick and cancel | Console warning / same warning | Console warning / same warning |

The focus and route assertions held. The late CommNet timeout is a timing risk also seen on the base, with only 0.5 s of headroom on one focused pass. The different control selection changes contention. This does not erase the first failures or prove a unique hardware cause. The console failure reproduces on both revisions in both projects. The affected style predates these shortcuts. Leave its cleanup separate. No new reproducible application regression emerged from this comparison.

### Inventory and limits

The initial clean build archive lacked test-only campaign examples and then the deployment route fixture. Restoring those files directly from the base allowed a complete `playwright test --config=playwright.production.config.ts --list --reporter=json` comparison without changing either build. By file, title path and project, the 72 base files had 776 scenarios and 1,552 executions. All remain. The two new files add 12 Mission and 11 Signals scenarios per project for 799 scenarios and 1,598 executions. No test count reduction, changed expectations in existing tests or shard policy changes.

Local Firefox and WebKit launches were attempted. The Playwright Firefox 1572 and WebKit 2388 executables were missing. Firefox's reserved Shift+right-click, physical phones and safe areas, real software keyboards, assistive technology and non-Chromium rendering still need independent verification. Browser evidence here is Chromium desktop and touch emulation with synthetic plans. Unsupported markers, manual synthetic endpoints, unavailable projections and other workspaces keep their existing controls. The 18D rollout ends at standalone Signals. No hosted results were consulted.

## Follow-up — interrupting a held picker gesture

These measurements follow the initial implementation results above. The unchanged production starting point was `62fc0fc844c3d586167a2979ffa926bf8324d692`.

At 1280×720, arm Actions in a fresh Stock Mission, press the center of Mun low orbit and hold. Press Escape, verify the launcher disarms, then release. Separately, hold Shift between pointer-down and release. In the reviewed build the SVG intercepted pointer-down in both cases. The final browser click still bubbled to Mission. Escape had cleared the armed state while the original press still passed validation. A modified click returned early before ownership was checked. Mission's ordinary click handler then selected Mun.

| Real Chromium input | Reviewed behavior | Corrected behavior |
| --- | --- | --- |
| Escape while held | Mun selected, one working-store put | No selection or record, focus on Actions, zero puts |
| Shift pressed while held | Mun selected, one put | Picker dismissed, no selection or record, zero puts |
| Independent primary click | Mun selected, one put | Same, including the first click after cancellation |
| Successful picker click | Mun dialog, zero puts | Same |
| Escape with Mun, Minmus, Mun stops | Budget changed from 9,460 to 4,920 m/s | Original revision, order and 9,460 m/s retained |
| Signals Path relay and System Jool | Escape cancelled. Shift left picking armed. Both preserved the plan. | Both cancel and restore launcher focus. The original inspection, camera and record survive. |

Signals selects on pointer-down, which the picker already intercepted. Release normally finishes a drag or placement. The Mission write did not reproduce in Signals. A separate Mission probe also exposed a valid picker click getting intercepted by the previous drag's camera guard. Picking bypasses the camera's ordinary pointer-down reset.

**Ownership.** The SVG captures the claimed pointer. The picker can invalidate activation without handing its final click back to ordinary selection. A fresh primary press starts independently, including when a cancelled touch never produces a click. Validate the original pointer, live hit, marker key, current plan and geometry before opening. Preserve the 5 px movement boundary and distinguish active capture loss from normal release before click. Modifier changes, Escape, another contact, blur, visibility changes and replacement can invalidate the pick. The camera's click guard now runs on the viewport bubble path, after the SVG picker and before delegated Mission selection. No timer or global click suppression. Window contact monitoring is scoped to armed picking and removed with its effect. No menu styling, placement, timing, storage or domain commands changed.

### Focused local evidence

Use the production and development commands above with the same two Chromium projects, two workers, retain-on-failure traces and zero retries. The reviewed build ran the new journey tests before the code fix. The only test changes are six additional scenarios across the two existing spec files. The first four examples below use the `new_specs` variable from the earlier reproduction steps.

```sh
config=playwright.production.config.ts
npm exec --no-install -- playwright test --config="$config" $new_specs -g 'held (Mission|Signals) picker' --workers=2 --retries=0
npm exec --no-install -- playwright test --config="$config" $new_specs --workers=2 --retries=0
npm exec --no-install -- playwright test --config="$config" $new_specs -g 'held Mission picker consumes|held Signals picker cancels|interrupted map contact' --repeat-each=5 --workers=2 --retries=0
npm run test:e2e -- $new_specs -g 'held (Mission|Signals) picker|interrupted map contact' --workers=2 --retries=0
controls="e2e/map-navigation.spec.ts:48 e2e/map-navigation.spec.ts:88 e2e/map-navigation.spec.ts:250 e2e/map-navigation.spec.ts:434 e2e/multi-stop.spec.ts:194 e2e/signals-workspace.spec.ts:26 e2e/signals-workspace.spec.ts:352 e2e/orbital-relays.spec.ts:15 e2e/orbital-relays.spec.ts:72 e2e/working-plan.spec.ts:207 e2e/body-hosts.spec.ts:250 e2e/timeline-chart.spec.ts:95 e2e/timeline-chart.spec.ts:338 e2e/timeline-chart.spec.ts:410"
npm exec --no-install -- playwright test --config="$config" $controls --workers=2 --retries=0
```

| Local run | Desktop | Mobile Chromium |
| --- | ---: | ---: |
| Five new held-input scenarios on the unchanged build | 0/5 | 0/5 |
| Same cases on the first correction | 5/5 | 5/5 |
| Capture loss or interrupted touch, ordinary picker, reflow and drag selection on first correction | 5/5 | 5/5 |
| Final production contextual suites | 29/29 | 29/29 |
| Final production stability subset, five runs per case | 25/25 | 25/25 |
| Final production controls | 14/14 | 14/14 |
| Development, all six new cases | 6/6 | 6/6 |

The first 10 failures across projects split into four unintended Mission selections, two changed trip totals and four Signals cases that stayed armed after Shift. Each Signals case first verified Escape. A local diagnostic initially assumed the Path launcher would arm immediately after placing a relay. It correctly opened the selected relay instead. The probe then used Choose another target. The tests exercise the known selection explicitly. The desktop regression releases SVG pointer capture while the button is still down. Mobile tests use Chromium touch input for cancellation, a second contact and the next valid tap. All repeated executions ran once each. The unchanged controls cover camera, ordinary picking, stops, keyboard, touch, placement, persistence, body return and Timeline menu behavior.

A separate local input probe exercised 12 interruptions including releasing Shift before pointer-up, crossing the 5 px boundary and returning, replacing the picker via the keyboard, and simulated blur and visibility events. The window, document and map listener counts stayed stable after dismissal. A click that started modified outside picker ownership retained its ordinary one-write behavior.

### Interaction cost

Local Chromium 156.0.8078.79 on the two-CPU, 8 GiB host, 1280×720, reduced motion. Compare the reviewed and corrected production bundles sequentially. Use the same trusted contextmenu-to-frame measurement as above, four fresh contexts per host, one cold pair and five warm pairs each. Values below are warm median / p95 in ms, 20 per cell.

| Operation | Reviewed | Corrected |
| --- | ---: | ---: |
| Mission open | 27.0 / 45.1 | 21.6 / 30.2 |
| Mission retarget | 19.1 / 30.1 | 19.0 / 29.0 |
| Signals open | 17.7 / 28.0 | 19.5 / 28.4 |
| Signals retarget | 17.2 / 26.5 | 15.6 / 27.7 |

All four retained the provisional 50/100 ms targets. No Signals curve rewrites or listener growth were observed over six pairs per context. Closed-panel median frame gaps stayed within 16.3–16.7 ms for pan and zoom. Mission zoom p95 rose from 27.0 to 35.9 ms in this pass. A five-pair dense System spot check also varied, with a warm retarget median of 11.2 then 27.0 ms.

A follow-up ran the correction first and the reviewed bundle second, with four new contexts each. In reviewed → corrected order, Mission zoom p95 was 22.0 → 22.3 ms across 101 and 100 frame gaps. Dense OPM + Kcalbeloh System retarget was 20.4 / 28.5 → 16.8 / 33.2 ms and open was 19.2 / 28.7 → 24.0 / 34.9 ms (20 warm pairs each). The large first-pass differences did not recur. Some dense timings increased, within the targets. These local samples cannot rule out small effects.

Focused Vitest passed 20/20. Full `npm test -- --maxWorkers=1` passed 2,153/2,153 in 104 files. `npm run lint`, `npm run build` (strict TypeScript and Vite) and `git diff --check` passed. The existing bundle size warning remains. This pass used local Chromium and touch emulation only. It did not repeat the full browser catalogue or cover physical devices, assistive technology or other browser engines.
