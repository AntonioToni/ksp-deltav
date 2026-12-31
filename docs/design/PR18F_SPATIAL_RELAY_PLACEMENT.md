# PR 18F · Preview a relay before editing

[18E decision and comparison](PR18E_SPATIAL_RELAY_PLACEMENT.md) · [Coordinate study](pr18e-prototype/FEASIBILITY.md) · [Map interaction contract](PR18D_CONTEXT_ACTIONS.md) · [Relay model](PR13_ORBITAL_RELAY_PLANNING.md)

**Option B in standalone Signals.** An ordinary right-click in empty space previews one circular prograde relay in the star’s XY plane. Another right-click moves the preview. Only **Continue to editor → Confirm relay** changes the route. There is no estimate of the proposed link and no guarantee of future clearance. Touch and keyboard retain the editor-first workflow.

## Compare locally

| Stock Kerbin → Duna, inspection UT 0 | Production captures |
| --- | --- |
| System, 1440 × 900, same point and camera | [Base editor](../assets/spatial-relay-placement/control.png) · [First right-click](../assets/spatial-relay-placement/system-1440.png) · [Continue](../assets/spatial-relay-placement/editor.png) |
| Path, 1440 × 900 | [Duna](../assets/spatial-relay-placement/path.png) · [Mun inside Kerbin’s exclusion](../assets/spatial-relay-placement/soi.png) |
| Laptop and constrained viewport | [1280 × 720](../assets/spatial-relay-placement/system-1280.png) · [Edge flip](../assets/spatial-relay-placement/edge.png) · [Playing](../assets/spatial-relay-placement/playback.png) |
| Touch, default Path | [390 × 844 after the second tap](../assets/spatial-relay-placement/touch-390.png) |

1. On a fresh local origin open **/signals**, leave the default Stock route and choose **System**. At 1440 × 900 try client (814, 282). The cyan dot and orbit belong to the proposal. The signal percentage and endpoint assignments still describe Kerbin → Duna.
2. Right-click a different blank point, then a planet, then empty space. One dialog follows the most recent subject. Escape returns to the map. To compare with the original workflow choose **Place orbital relay** and click the same point.
3. Pick again, continue, change the antenna and check that the preview stays put. Cancel. Repeat and confirm, then reload to inspect the new relay. For the invalid case choose Mun as receiver and try the local Path view. A new point or a deliberate change to System can help.
4. Start playback and try the background. Pause and pick again at the new date. With the keyboard, activate **Place orbital relay**, enter 17 Gm and −90°, then confirm or press Escape. On touch, tap the same launcher, the map and **Confirm relay**.

## Ownership and guards

| State or transition | What happens |
| --- | --- |
| Eligible frame | [Planner](../../src/components/InterplanetaryPlanner.tsx) requires standalone actions, Actual dated positions, a valid calendar instant, a supported shared stellar region with finite positions, a free slot, eligible antenna and no conflicting edit. [Playback owner](../../src/components/signals/SignalInspectionBar.tsx) reports actual playback state. No automatic pause, date switch or view change. |
| Native background | Ineligible scenes, manual distance, circular fallback, phase, playback, full route, pending placement or spacing and unresolved inputs omit the capability. Normal placement retains its own mode transition. Modified input, touch and keyboard never claim a blank-space location. |
| Hit and review | [MapActions](../../src/components/contextActions/MapActions.tsx) resolves markers and their labels first, including overlaps. Only the SVG root qualifies as empty. A painted track, transparent hop hit path, label outside a marker, button or unrelated overlay cannot opt in. Retargeting looks under the active backdrop only. The shared modal owns focus and placement. |
| Valid or invalid | [Map](../../src/components/signals/SignalOrbitMap.tsx) provides the live projection. [Card and guide](../../src/components/signals/relayProposal.tsx) draw the evaluated orbit or an amber cross with a point-specific reason. Guide graphics ignore pointers. An invalid point never has a Continue action. |
| Dismiss or invalidate | Close, Escape and outside primary click consume the interaction. The latest valid invoker receives focus unless another control already owns it. External scroll, viewport or camera changes, scope, session, date, playback, selection and planner inputs invalidate the proposal. Blur, visibility loss, navigation and unmount retire it. Internal scrolling stays local. No popup history entry. |
| Continue | Check the original session, immutable input references, revision, URL, mounted map, live viewBox, viewport and screen transform again. Transfer the original unrounded draft, one relay and the normal default antenna. Editor focus and existing map controls take over. Resizing does not calculate another orbit. |
| Confirm or cancel | Existing validation checks the edited coordinates and all requested members at the inspection epoch. A changed owner, blocked working plan or stale epoch cannot confirm the proposal. Only the existing commit appends the first available IDs and loadouts. Existing path policy, named copies, recovery and sharing formats apply. Cancel discards the local draft. |

### Coordinates and limitations

[Projection helpers](../../src/components/signals/spatialRelay.ts) invert the live SVG screen matrix in client CSS pixels. Reject missing or singular matrices, invalid dimensions, nonpositive scale and letterbox points outside the viewBox. Subtract the viewport midpoint and pan, divide by the rendered scale, invert Y and add the current frame center. Both scopes use the same transform. No device-pixel multiplier.

Use the parent resolved by [relayRegion](../../src/utils/orbitalRelay.ts) at the inspected UT. For the world offset from this star, the editor uses `hypot(dx, dy)` and `atan2(dy, dx)`. Preserve `stellar-xy-prograde-v1`, system, parent, stellar Z and the exact epoch. The production constellation preview supplies the period and position. A reprojection error over one CSS pixel rejects the pick. Rounded radius and angle are presentation values until the corresponding input changes.

The existing validator rejects radius at or inside the star and beyond the region limit. Equality at the outer limit is allowed subject to other exclusions. Three-dimensional separation at or inside a planetary exclusion fails. Unsupported companions, missing data, invalid parents and unverified nested boundaries fail closed. Portals do not authorize a new stellar frame.

## Projection evidence

The [geometry tests](../../src/components/signals/spatialRelay.test.ts) replay the 18E grid through production placement, validation, route evaluation and reprojection. Each cell below represents 189 candidate locations across three cameras. Rejections are expected, especially in the local frame.

| Route | Inspection UT, s | System valid | Path valid |
| --- | ---: | ---: | ---: |
| Stock Kerbin → Duna | 0 | 97 | 167 |
| Stock Kerbin → Mun | 12345.625 | 97 | 14 |
| OPM Kerbin → Sarnus | 53450.125 | 98 | 165 |
| RSS Earth → Mars | −0.5 | 99 | 189 |

Of 1,512 samples, 926 evaluated and 586 were excluded. Median / p95 / maximum error in CSS px was 5.68e−14 / 2.05e−13 / 2.05e−11. An independent ruler and analytic period checked relative positions at epoch, quarter turn and full turn, including a moving origin in the local frame. Maximum vector error divided by radius was 3.62e−15 or less. Negative controls cover reversed Y, omitted origin and shifted epoch. Tests also cover both signs of zero, ±π, an offset star, incomplete positions, bad gravity, nested bounds, black holes and barycenters. All four built-in Kcalbeloh combinations, with and without portals, rejected the tested companion or unbounded routes. No pack allowlist is used.

A separate Chromium probe on the production build picked 108 exposed points in both scopes after zoom, keyboard pan and a 41 px panel scroll. It compared each rendered pin center with the browser's actual contextmenu coordinates. Cases included fractional dimensions, translated 84% scale, CSS zoom 110%, a widened viewBox with letterboxing and device scales 1, 1.25 and 2. Median / p95 / worst were 0 / 0.0000611 / 0.0000611 CSS px or less. Fractional **requested** coordinates differed from delivered input by 0.830 / 1.0142 / 1.0142 px or less, measured separately. Editor reflow can change pixel positions. The unchanged world coordinates and camera are the handoff contract.

## Persistence and recovery

- [Placement journeys](../../e2e/spatial-placement.spec.ts) count working-store writes in fresh browser contexts. Opening, changing targets, continuing and cancelling produced zero. The first explicit confirmation wrote one revision. The authored marker had the same world coordinates as the preview. Neither camera nor popup state enters the URL.
- [Persistence journeys](../../e2e/spatial-persistence.spec.ts) use disposable IndexedDB with an authored, reversed forced path, an orbital relay with a two-antenna array at ID 8 and a body relay at ID 1. Changing the proposed antenna to RA-15 left the positions and working record unchanged. Confirmation appended ID 2 and its loadout in one write. Full input equality checked every other field. Reload kept the new position. Confirmed removal restored the prior draft. The named copy was independent throughout. This uses existing removal, with no new undo mechanism.
- Another same-origin tab wrote a replacement revision with identical object IDs or a tombstone, then notified via BroadcastChannel. The pending proposal closed. A modified editor stayed available after deletion with confirmation blocked, including Enter. A simulated one-shot quota exception preserved the old durable record until explicit local retry. No change to serialization, sharing, schema or conflict policy.
- Applying a date is itself a planner edit. In an intermediate implementation changing dates hid edited coordinates in both projects. The handoff now retains the original authoring identities within the session. A changed date or configuration disables the stale preview and confirmation, including after applying the old date again. Cancel and choose a fresh point. A full plan replacement remains a session boundary.

## Rendering and response

The [18E B card](../assets/spatial-relay-review/system-b.png) measured 288 × 195.38 px. Production measured 288 × 265.16 px at both 1280 × 720 and 1440 × 900. The extra height separates radius from angle and period, spells out the inspection date and gives clearance its own text and icon. The guide and two endpoints stayed visible in the laptop example. The panel can cover labels. At client (688, 219) its corner was (696, 227). At 1280 × 606 after two zoom steps, (750, 368) placed the bottom edge at y = 360. With 150% root text it wrapped to 421.91 px high. A separate 980 × 338 check at 145% reached Continue via Tab inside a scrolled dialog. The existing editor scrolls vertically on 320 × 568 and 667 × 375, so the map and confirmation need not be visible together.

At the matched System point the base editor and the new handoff both displayed 49.803 Gm and 44.41°. The base preview's world coordinates were (35576186524.961334, 34851489299.53503) m. Map layout was 737.22 × 414 CSS px before and after transfer. Desktop still takes three actions through confirmation. The first action now shows the orbit and the second opens a populated editor. There is no separate location command, camera action, crosshair, touch proposal or automatic pause.

### Production measurements

Vite preview of the same Cloudflare-targeted build used for acceptance. Chromium on loopback at 1280 × 720 with reduced motion, paused System at UT 0, CSS scale 1. Four independent fresh contexts per pack. Wait for the loaded route, fonts, sampled chart and matching camera. In each context use one cold sequence followed by five warm sequences. Open at (688, 219), retarget to (583, 221) for Stock or (578, 221) for OPM, continue, Escape, verify camera and focus. Cold means first interaction on a ready map. The map contains 8 markers / 7 tracks for Kerbin → Duna and 11 / 10 for Kerbin → Sarnus.

Time a trusted contextmenu from capture to the first animation frame after the correct card and pin within 1 px exist. For handoff use a trusted command click to the visible editor and its preview. Recheck at the frame boundary. These are local observations, excluding physical input and display latency. Each warm cell shows median / nearest-rank p95 / max in ms for 20 interactions.

| Pack | First opens, ms | Warm open | Warm retarget | Warm handoff |
| --- | --- | --- | --- | --- |
| Stock | 25.5, 22.8, 22.1, 22.0 | 8.95 / 11.1 / 12.3 | 8.05 / 14.0 / 14.4 | 46.65 / 60.2 / 70.0 |
| OPM | 18.0, 17.4, 19.5, 18.1 | 9.85 / 12.4 / 13.7 | 6.10 / 12.4 / 13.2 | 37.85 / 44.5 / 50.8 |

Both packs met the provisional warm opening and retarget targets of 50 ms median and 100 ms p95. First handoffs ranged from 50.3 to 72.7 ms. In a separate diagnostic, 61 idle pointer moves per pack caused zero map CTM reads. Listener counts on window / document / SVG were stable at 25 / 4 / 152 between the first and ninth open–retarget–dismiss cycles. No additional sampled curve mutations, detected sampling scheduler batches or working puts through handoff and cancel. Setup itself wrote twice for the OPM configuration. These probes are specific to this build. They do not measure retained heap or device performance.

### Bundle boundary

Identical Node, dependencies and build target on the merged base and candidate. Both had 174 files. Total size increased from 4,437,800 to 4,443,139 bytes. After normalizing generated import hashes, changes were confined to the following JS chunks.

| Chunk | Raw delta, bytes | Individual gzip delta, bytes |
| --- | ---: | ---: |
| Shared FitScreenRounded | +872 | +320 |
| Shared geometry | +68 | +35 |
| InterplanetaryPlanner | +2,270 | +983 |
| Signals | +2,129 | +800 |

The initial Mission request list did not include Signals, InterplanetaryPlanner or Timeline. The proposed-relay title occurred only in Signals. No prototype import, study switch, review image or additional public route was present. To roll back the shortcut omit the location provider from the map's action host. Keep ordinary editor picks, marker actions and the saved orbit model intact.

## Reproduction and validation

The reviewed #141 head `1361bb045e4fcd73a479963aeb92ff2a35017b90` and squash `784225ca73daaee5b722dedecdb10890c672ad3a` have identical tree `1561ebcb0220ff28cc0656179199eea28672c0b0`. The latter was the development tip at branch creation. Its parent was `7e2a88a14e6ea19b7df584694cfa96152e06d2c2`. Tested source `939d34496d9df16437a46c67f20237ee8f841d57`.

Debian 13, Node 24.22.3, npm 11.19.1, Playwright 1.65.1 and system Chromium 156.0.8078.79. Two CPU equivalents, 8 GiB memory limit and about 49 MiB initial disk headroom. Reused the locked installation and used isolated temporary memory-backed output for traces. Run batches sequentially on fresh browser storage. Both projects use Chromium, with Pixel 7 emulation on mobile. Several geometry cases deliberately use a fixed laptop viewport in both projects to exercise a mouse on a touch-capable host.

```sh
# Clean checkout, Node 24. Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH if using system Chromium.
npm ci
export VITE_DEPLOY_TARGET=cloudflare
npm run build
npm run lint
npm test -- --maxWorkers=1
npm test -- --maxWorkers=1 --reporter=verbose src/components/signals/spatialRelay.test.ts
npm run test:deployment
out=$(mktemp -d)
npm exec --no-install -- playwright test --config=playwright.production.config.ts \
  --workers=2 --retries=0 --output="$out/related" \
  e2e/spatial-*.spec.ts e2e/kcalbeloh-overview.spec.ts:435 e2e/estimate-clarity.spec.ts:246 \
  e2e/context-mission.spec.ts e2e/context-signals.spec.ts e2e/orbital-relays.spec.ts \
  e2e/signals-workspace.spec.ts e2e/working-plan.spec.ts:340 e2e/working-plan.spec.ts:207 \
  e2e/workspaces.spec.ts:93 e2e/workspaces.spec.ts:52 e2e/planetary-system.spec.ts:90 \
  e2e/plan-sharing.spec.ts:222 e2e/plan-sharing.spec.ts:560
npm exec --no-install -- playwright test --config=playwright.production.config.ts \
  --workers=2 --retries=0 --output="$out/rapid" e2e/spatial-*.spec.ts \
  --grep 'rapid spatial retarget|stale confirm' --repeat-each=10
npm exec --no-install -- playwright test --config=playwright.config.ts \
  --workers=2 --retries=0 --output="$out/development" e2e/spatial-*.spec.ts \
  e2e/orbital-relays.spec.ts:358 e2e/signals-workspace.spec.ts:236 e2e/context-signals.spec.ts:86
git diff --check origin/develop/v2.0.0
```

Local acceptance used the repository's Wrangler harness, two workers, retain-on-failure traces, zero retries and unchanged timeouts. For isolated capture and measurement serve the production build on loopback with `npm run preview -- --host 127.0.0.1 --port 4222 --strictPort`. Browser timings above used a separate local probe, with no application measurement hooks.

### First attempts and corrections

- The matched production baseline passed 42/42 controls before editing, including #139 picker cancellation, contextual Signals, orbital relay placement and both compact Rouqea controls.
- First production attempts at the initial eight new journeys failed in both projects. Chromium supplied a legacy SVG matrix without DOMMatrix's `is2D` flag and `transformPoint`. The first draft rejected the entire map. The corrected inverse uses the affine coefficients returned by the browser. The same 16 executions passed. Four further invalid-position and history executions passed.
- The first development selection passed 52/58, including all 22 new executions then present. Both projects reached the console assertions on the two Mission controls and failed on the existing Emotion `:first-child` warning. The constellation-sharing journey exhausted 30 s at recipient compatibility on desktop and recipient storage verification on mobile. An isolated clean-base control reproduced all four warnings and a desktop timeout at recipient load. Its mobile case passed in 23.5 s. The differing batch order limits the timing comparison.
- The new date-change regression initially failed twice at the missing radius input. After binding the draft to its authoring inputs the focused date, deletion and retarget selection passed 6/6 in production.

### Integrated candidate

The first production selection passed **152/152** in 11.7 minutes, 76 per project. The unchanged constellation sharing test finished in 20.5 s desktop and 17.7 s mobile. Compact reflow and reveal took 7.9 and 7.4 s, the original Rouqea estimate 11.7 and 10.8 s.

| Production selection | Passed across both projects |
| --- | ---: |
| New location and persistence journeys | 24 |
| Existing Mission and Signals contextual suites | 68 |
| Existing Signals workspace and orbital relay suites | 42 |
| Working-plan, sharing, navigation and pack controls | 14 |
| Compact Rouqea reflow and original allowance | 4 |

The unchanged controls include editor-first map taps, drag threshold and relay dragging, pinch and wheel, interactive time, historical phase, installed custom pack, responsive controls, spacing, sparse loadouts, marker overlaps, body inspection, picker cancellation and fallback focus. Separate local probes left the native menu intact on a painted track, circular reference geometry, saved hypothetical alignment and the unsupported Stock + Kcalbeloh setup. Cancelling a touch contact left the next independent mouse right-click usable on an emulated hybrid.

Both rapid sequences also passed **40/40** additional production executions in 3.5 minutes. Each project repeated rapid retarget through confirmation ten times and concurrent deletion through blocked Enter ten times. No retries. A separate local comparison matched the exact world coordinates at the same client point across the original build, candidate editor-first path, proposal and handoff. Keyboard-only numeric entry confirmed 17 Gm at −90°. Three touch taps confirmed a relay at 390 × 844. A 1.25× emulated visual viewport zoom kept the pin on the click and the dialog within bounds.

The full Vitest suite passed 2,183/2,183 across 105 files on both intermediate and final implementations. ESLint, strict TypeScript via `tsc -b`, Vite production build and local deployment unit tests (61 Node, 25 Python) passed. The build retains the existing large-chunk advisory.

### Development limitations

Vite initially refused the final development comparison on both trees. Its two previous dev server processes had exited but their unreaped PIDs still matched the command locks. After verifying ownership and process state, I archived only those two stale locks and started the same commands. Neither startup failure ran tests.

The final Vite selection passed **26/30**. A second six-case base comparison ran the same sharing, fractional RSS date and rapid System marker journeys as the final selection. It passed 3/6. Both revisions exhausted 30 s on desktop and mobile constellation sharing during recipient navigation or load, and on mobile RSS at the final post-reload assertion (line 277). Both passed desktop RSS and both marker cases. The candidate's production RSS times were 13.1 and 15.3 s.

The fourth development timeout was the new desktop saved-plan test. It had compared the appended record and the named copy, reloaded, verified the marker and clicked Apply to remove it. Only 12 ms remained for the final storage equality check. That case took 29.3 s on mobile and 16.3 / 14.2 s in production. To compare the same save and recovery operations, a disposable development-base control used the existing editor button and ordinary click at the identical map point in place of right-click and Continue. The candidate used its unchanged new test. Both kept the same input, antenna change, saved-record assertions, reload and removal.

Running the saved-plan case as a pair, one desktop and one mobile at the same time, exhausted the development budget on both builds (0/2 each). The base reached the last ordinary-slot read on desktop and its final assertion on mobile. Both candidate traces recorded the final ordinary-slot assertion, with no reported value mismatch. All four executions count as failures. This leaves development timing risk on this two-CPU host. The comparison cannot establish equivalent performance or attribute every timeout to machine capacity.

With the same concurrent desktop and mobile workload against local production, the ordinary base editor passed 2/2 (16.8 and 17.1 s) and the shortcut passed 2/2 (15.7 and 15.5 s). This is a separate production control. The development timeouts remain open. No assertions, timeout budgets or tracing settings changed.

Physical devices, mobile software keyboards, screen readers and non-Chromium behavior remain unverified. Local Playwright Firefox 1572 and WebKit 2388 executables were absent. Visual viewport emulation and CSS scaling do not replace browser and device testing. Focused local validation only. The four-shard catalogue was outside scope and hosted results were never accessed.
