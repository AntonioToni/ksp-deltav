# PR 18C — Contextual actions across the planner

## Antonio’s desktop placement review

**Use the invocation point for B+ on desktop.** At 1440 × 900 the Jool panel used to end 173 px left of the click. It now starts 8 px to the right and 8 px below. The same rule worked for Duna low orbit and orbital relay 1. The visual design is approved. This review concerns placement only.

| Target | Original B+ | Cursor B+ |
| --- | --- | --- |
| Mission · Duna low orbit | [Original](../assets/context-menu-review/cursor/mission-original.png) · [clean](../assets/context-menu-review/cursor/mission-original-clean.png) | [Cursor](../assets/context-menu-review/cursor/mission-cursor.png) · [clean](../assets/context-menu-review/cursor/mission-cursor-clean.png) |
| Signals Path · Orbital relay 1 | [Original](../assets/context-menu-review/cursor/path-original.png) · [clean](../assets/context-menu-review/cursor/path-original-clean.png) | [Cursor](../assets/context-menu-review/cursor/path-cursor.png) · [clean](../assets/context-menu-review/cursor/path-cursor-clean.png) |
| Signals System · Jool | [Original](../assets/context-menu-review/cursor/system-original.png) · [clean](../assets/context-menu-review/cursor/system-original-clean.png) | [Cursor](../assets/context-menu-review/cursor/system-cursor.png) · [clean](../assets/context-menu-review/cursor/system-cursor-clean.png) |
| Laptop · Mission · Duna low orbit | [Original](../assets/context-menu-review/cursor/laptop-mission-original.png) · [clean](../assets/context-menu-review/cursor/laptop-mission-original-clean.png) | [Cursor](../assets/context-menu-review/cursor/laptop-mission-cursor.png) · [clean](../assets/context-menu-review/cursor/laptop-mission-cursor-clean.png) |
| Laptop · Signals Path · Orbital relay 1 | [Original](../assets/context-menu-review/cursor/laptop-path-original.png) · [clean](../assets/context-menu-review/cursor/laptop-path-original-clean.png) | [Cursor](../assets/context-menu-review/cursor/laptop-path-cursor.png) · [clean](../assets/context-menu-review/cursor/laptop-path-cursor-clean.png) |
| Laptop · Signals System · Jool | [Original](../assets/context-menu-review/cursor/laptop-system-original.png) · [clean](../assets/context-menu-review/cursor/laptop-system-original-clean.png) | [Cursor](../assets/context-menu-review/cursor/laptop-system-cursor.png) · [clean](../assets/context-menu-review/cursor/laptop-system-cursor-clean.png) |

Each link opens a full-size render. The first three pairs are 1440 × 900, the laptop pairs 1280 × 720. The orange and white crosshair marks the trusted contextmenu coordinates. It was added after the clean capture, with fixed positioning and hit testing disabled. The target brackets belong to the study. [Five edge cases](../assets/context-menu-review/cursor/edges.png) · [Local comparison viewer](pr18c-prototype/cursor-viewer.html) · [Approved visual study at 88a1fc8](https://github.com/AntonioToni/ksp-deltav/blob/88a1fc876e332982a8e52ddcbbec2fe9b096c8ad/docs/design/PR18C_CONTEXT_MENUS.md).

### What moves and what stays put

- Capture the real client point once. The domain still resolves the clicked object. Keep the point, temporary target, committed selection and focus origin distinct. A later handled click replaces them for the new invocation. Pointer movement never chases the panel.
- For keyboard Menu or Shift+F10, use the focused glyph’s bounds. Actions for a known object uses the button’s bounds, with the brackets on the object. If a picker is needed, use the eventual click or keyboard choice. Close restores the most recent valid invoker or the visible Actions fallback.
- In the existing layout effect, constrain width to 288 CSS px or available width and height to the usable viewport. Measure the actual wrapping and rows. Allow the existing 10 px edge inset plus safe-area padding inside the visual viewport, with offsets applied once.
- Place the top-left corner at click + (8, 8). For a rectangular invoker, measure from its outer edges. Choose right and below independently, including exact fits. Flip only the axis that runs out of space. If neither direction fits, take the roomier side, prefer the forward side on a tie, then clamp. Keep internal scrolling. Use the same anchor when content changes and remeasure on returning from a preview.
- No plot boundary, marker search or route scoring in the cursor placement function. Keep normal domain hit testing and invalidation. The compact breakpoint, existing sheet fallback, 48 px sheet commands, 44 px desktop commands, header, icons, explicit Close, neutral Actions trigger, commands and confirmation policy stay intact.

### Measurements

On the disposable Stock fixtures the harness matched camera, plan, selection, date, marker, actual click point, menu accessibility tree and dimensions between placements. Duna surface stayed the destination with Duna low orbit targeted. System kept relay 1 selected while targeting Jool. The menu rectangle at the first animation frame matched the final rectangle, including after moving the mouse away.

CSS px, rounded for display. Rectangles are left, top, width, height. First commands were Set origin, Inspect and Set transmitter for Mission, Path and System respectively. Each gap is the unsigned distance from the click to the nearest point of the panel on that axis, zero when aligned inside its span. Travel measures the straight line to the nearest point of the **first enabled command row**, followed by distance to its center. It excludes Close, which is a dismissal control. No human pointing study was conducted.

| Scenario and click | Placement | Panel rectangle | Direction | Gaps X / Y | Row edge / center |
| --- | --- | --- | --- | --- | --- |
| mission (284, 232) | original | 10, 360, 288, 301.3 | across below | 0 / 128 | 243.3 / 295.4 |
| mission (284, 232) | cursor | 292, 240, 288, 301.3 | right below | 8 / 8 | 124 / 210.3 |
| path (706, 457) | original | 728.3, 136.7, 288, 285.2 | right above | 22.3 / 35.2 | 183.2 / 262.6 |
| path (706, 457) | cursor | 714, 465, 288, 285.2 | right below | 8 / 8 | 104 / 196.9 |
| system (811, 241) | original | 350.2, 217, 288, 252 | left across | 172.8 / 0 | 182.7 / 323.2 |
| system (811, 241) | cursor | 819, 249, 288, 252 | right below | 8 / 8 | 75.1 / 179.8 |
| laptop mission (314, 187) | original | 10, 275.7, 288, 301.3 | left below | 16 / 88.7 | 205.1 / 276.9 |
| laptop mission (314, 187) | cursor | 322, 195, 288, 301.3 | right below | 8 / 8 | 124 / 210.3 |
| laptop path (628, 383) | original | 650.6, 66.2, 288, 285.2 | right above | 22.6 / 31.7 | 179.8 / 260.1 |
| laptop path (628, 383) | cursor | 636, 391, 288, 285.2 | right below | 8 / 8 | 104 / 196.9 |
| laptop system (709, 217) | original | 313.4, 183.9, 288, 252 | left across | 107.6 / 0 | 117.3 / 257.5 |
| laptop system (709, 217) | cursor | 717, 225, 288, 252 | right below | 8 / 8 | 75.1 / 179.8 |
| large system (1059, 265) | original | 749.1, 129.3, 288, 252 | left across | 21.9 / 0 | 37.2 / 172.6 |
| large system (1059, 265) | cursor | 1067, 273, 288, 252 | right below | 8 / 8 | 75.1 / 179.8 |

All six matched pairs and the large spot check fit right and below without clamping. The nearest command got closer in the three primary comparisons. At 1920 × 1080 Jool’s old menu happened to put its first command closer (37 vs 75 px). Predictable anchoring costs some map visibility. Mission overlaps part of the route, Path crosses the time and graph area, and the System panel can extend into the results. A hidden object requires dismissal or another exposed entry point. Never tunnel through the panel to shorten that path.

### Edges, compact screens and retargeting

[Contact sheet](../assets/context-menu-review/cursor/edges.png) uses five real right-clicks at reachable Mission glyphs, cropped at native resolution. Clicks and rectangles are measured in the full viewport.

| Point | Click | Menu bounds | Horizontal / vertical gaps | Placement |
| --- | --- | --- | --- | --- |
| Duna orbit | 284, 232 | 292, 240, 288, 301.3 | 8 / 8 | Right, below |
| Pol surface | 1297, 119 | 1001, 127, 288, 301.3 | 8 / 8 | Left, below |
| Kerbin surface | 625, 696 | 633, 373.9, 288, 314.1 | 8 / 8 | Right, above |
| Eeloo surface | 1288, 587 | 992, 277.7, 288, 301.3 | 8 / 8 | Left, above |
| Duna orbit with stops, 1280 × 340 | 490, 95 | 498, 10, 288, 320 | 8 / 0 | More room below, neither side fits. Height constrained to 320 and Y clamped to 10. End and Home reached the final action and Close. |

**Phone parity.** Original and cursor URLs produced byte-identical sheet PNGs, matching accessible content, camera, bounds and control heights. At 390 × 844, Mission measured 370 × 301 and Path 370 × 305. At 320 × 568 Mission measured 300 × 321. All three kept 48 px minimum targets. The existing breakpoint still uses a sheet below 1000 px or below 1280 px at heights up to 500 px. Also exercised short landscape and enlarged text through the existing responsive walkthrough.

**Interaction results.** Real secondary clicks at two points on Duna followed immediately by Mun produced one current menu. The Mun command committed one stop and Undo restored zero. Repeated preview and Back kept the same anchor. Checked keyboard and visible-button placement, picker, bracket, focus and native exclusions. The safety checks exercised delayed observer delivery, held press during resize, stale Apply, vanished target, outside scroll, touch cancellation, wheel, pinch and ordinary pan. No new per-pan scan. No mutation on dismissal.

**Initial probe failures and corrections.** Two old spatial assumptions failed. After a pan, Kerbin’s menu hid relay 1. In System, Eeloo’s menu hid Jool. In both cases right-clicking inside the menu correctly retained its current target. Added explicit no-click-through assertions. Repeated the original three Path clicks after zooming the markers apart. Dismissed Eeloo to reach Jool. Another test initially expected Kerbin alone, but the System hit returned the existing Eve/Kerbin chooser. The corrected probe checks both candidates, selects Kerbin, returns twice without drift and retargets Jool. These are visible overlap costs. No waits, forced clicks, retries or changed hit tolerances.

### Matched local timings

[Harness](pr18c-prototype/timing.mjs) on Node 24.22.3 and Chromium 156.0.8078.79, 1280 × 720, reduced motion, two CPU quota and 8 GiB. Ran alone against the archive build. Each host and placement got four fresh contexts in alternating order. Each measured one first pair then five warm pairs with Escape between pairs. Mun → Duna and relay 1 → Kerbin, with an explicit check for obstructed targets. The timer starts on trusted contextmenu capture and stops on the frame after a matching, laid-out menu. No transport time or physical display latency.

Milliseconds. Warm cells use the existing nearest-rank p50 / p95 over 20 pairs. Max gaps are warm inter-frame timestamps for opening / retargeting, excluding the initial delay until the first callback. They need not equal elapsed time.

| Host | Rule | First opens | First retargets | Warm open | Warm retarget | Max gaps |
| --- | --- | --- | --- | --- | --- | --- |
| mission | original | 105 / 81.2 / 77.3 / 93.6 | 48.3 / 35.9 / 44 / 29.8 | 53.2 / 70.4 | 32 / 56.2 | 16.7 / 16.6 |
| mission | cursor | 94.3 / 98.4 / 73.7 / 101.1 | 40 / 48.5 / 30.9 / 34.1 | 54.9 / 89.4 | 33.6 / 50 | 100 / 16.7 |
| signals | original | 90.2 / 111.4 / 84.9 / 42.2 | 73.1 / 68.4 / 63.8 / 36 | 48.8 / 73.9 | 48.1 / 63.3 | 49.9 / 16.6 |
| signals | cursor | 75 / 82.7 / 57.7 / 68.2 | 44.9 / 59.2 / 38.4 / 51 | 48.9 / 66.2 | 51 / 79.8 | 50 / 16.7 |

**Trade-off.** All warm p95s were below 100 ms. Both Mission opens and cursor Signals retargeting missed the provisional 50 ms median. With the arithmetic midpoint of the two central samples, original Signals opening would also miss at 50.55 ms. Three warm opening samples had frame gaps over 33.4 ms, including one cursor Mission gap of 100 ms. First samples varied considerably. Prefer the change for predictable placement, with no speedup claim. Profile again in real workspaces.

### Reproduce the placement review

Use the [guarded archive setup](#reproduce-locally) with the current study installer, outside any worktree. Node 24, dependencies from the identical lockfile, fresh disposable copy of `b556f7147ff660eccc83dcca30cb5684486c1e1f`, loopback port 4219. The original clean build stays separate. B+ defaults to cursor on desktop. Set `placement=original` for the previous algorithm. Both values use the same compact sheet. No query or study entry is added to the application.

```text
http://127.0.0.1:4219/?host=mission&design=bplus&placement=cursor
http://127.0.0.1:4219/?host=mission&design=bplus&placement=original
http://127.0.0.1:4219/?host=signals&design=bplus&placement=cursor
http://127.0.0.1:4219/?host=signals&design=bplus&placement=original
```

Right-click Duna **Orbit**, keeping **Land** as destination. On Signals Path right-click the relay. To reproduce System, select the relay on Path first, switch to System and right-click Jool. Use Shift+F10 or Menu on a focused marker and compare with Actions on the selected object. No persistent plans. Study interactions and the reconstructed shell have the [same limits as before](#reproduce-locally).

```sh
study=docs/design/pr18c-prototype
export REVIEW_OUTPUT="$(mktemp -d)"
export CHROMIUM=/usr/bin/chromium
node --test "$study/cursor.test.mjs" "$study/viewer-images.test.mjs"
for group in cursor-pairs cursor-edges cursor-sheets cursor-input cursor-regressions safety targets
do
  node "$study/review.mjs" "$group" || exit 1
done
# Run alone after stopping all other tests and builds.
node "$study/timing.mjs" --placement
node "$study/build-cursor.mjs" "$REVIEW_OUTPUT/PR18C-cursor.html"
node "$study/check-cursor.mjs" "$REVIEW_OUTPUT/PR18C-cursor.html"
npm run lint
npm run build
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/timeline-chart.spec.ts --workers=1
git diff --check
```

The [viewer](pr18c-prototype/cursor-viewer.html) uses relative images in a checkout. The [builder](pr18c-prototype/build-cursor.mjs) makes a standalone copy from the twelve annotated PNGs, separate from the [previous viewer](pr18c-prototype/viewer.html). Switch placement at Fit or 1:1, or pan linked crops in Side by side. These are captures. Live interactions require the disposable archive.

**Viewer packaging.** Run the Node 24 commands with `python3` available, as for the study installer. The [template inspector](pr18c-prototype/viewer-template.py) uses Python’s standard HTML parser to require a single inline script and a single policy before packaging. Both comparisons use fixed lists of local captures. The [shared builder](pr18c-prototype/build-images.mjs) checks each PNG header, dimensions and end marker, then embeds only base64 payloads. The portable copy restricts images to data URLs and pins its script by hash. Regenerate it with the existing commands after any edit. The [viewer tests](pr18c-prototype/viewer-images.test.mjs) cover invalid selections, missing images, recovery and malformed entries.

### Local findings and 18D handoff

- [Pure geometry](pr18c-prototype/cursor.test.mjs) passed 12/12 synthetic cases including fractional values, a nonzero viewport offset, wrapped height, constraints on either axis and exact boundaries. [Browser evidence](pr18c-prototype/cursor.mjs) uses real layout and input. Synthetic viewport offsets are separate from physical pinch zoom.
- ESLint, JavaScript syntax, whitespace and linked images passed. All 28 unchanged production Timeline chart cases passed (14 desktop, 14 mobile emulation) with normal tracing and limits, including delayed resize and rapid retargeting. The five cursor walkthrough groups and historical B+ safety and targets groups passed after the probe corrections above. Study code at `ba5846b`, captures and viewer at `4ad689a`. Only this review text followed.
- Node 24, strict TypeScript and Vite passed for the isolated study and product. Rebuilt clean development and the candidate with the same dependencies. All 173 production paths and hashes matched, including hidden files. SHA-256 of both sorted manifests was `6bb3503a9315baad6fc4f7fb08f3be4f35b4e80c91372245bfbc9a0e902fedf6`. No study leakage. Existing large-chunk warning in both and the study-only static import warning remain.
- The [offline check](pr18c-prototype/check-cursor.mjs) verified all twelve images at 1440 × 900, 1280 × 720 and 320 × 568 touch emulation with no external requests. Loaded the portable bytes in memory because managed Chromium blocks direct file navigation. No local Firefox executable or Playwright Firefox 1572 / WebKit 2388 binary. Physical input, assistive technology and Firefox’s reserved Shift behavior need device verification.

**18D scope if approved.** The presentation owner should port the [axis rule](pr18c-prototype/placement.ts) and immutable invocation bounds into the shared popup only. Keep target resolution, identity, validator and revalidation with each workspace. Mission map points and occurrence-specific stops first. Signals bodies and placed orbital relays in Path and System second. Preserve the existing direct controls and phone sheet. Require the no-click-through, latest-target, focus, clamp, stale-state and timing cases above. Keep Timeline as the unmodified behavior reference. No new workspace scope, storage changes, PR 19 or kRPC work.

---

## Earlier visual decision and measurements · 88a1fc8

B+ styling is approved. The placement scores and screenshots below describe the earlier algorithm, still available with `placement=original`. The current desktop placement recommendation above supersedes its positioning guidance. All earlier images and measurements are retained.

## Refinement for Antonio · A, B and B+

**Recommend B+ with a 288 px desktop panel and a compact-screen sheet.** Keep the neutral **⋯ Actions** entry beside **Pick target**. Right-click a marker to open its actions directly. Keep primary selection and drag unchanged. On the matched desktop route, B+ leaves the highlighted path readable and exposes a close button. A still uses the least space. B+ spends extra space identifying exactly what would change.

[Offline comparison source](pr18c-prototype/viewer.html) · [Width study](../assets/context-menu-review/refinement/widths.png) · [Original comparison at 39bbab2](https://github.com/AntonioToni/ksp-deltav/blob/39bbab2b2c93f22aa2c505f74189e534e91e2125/docs/design/PR18C_CONTEXT_MENUS.md)

### Compare the same gesture

Open any full-size capture below. The [viewer](pr18c-prototype/viewer.html) opens locally with the checkout or as a single portable HTML file built below. Choose **All three** for side by side or switch at 1:1 to keep the same crop. The viewer shows captures. Use the archive study for live input.

| Target | A | B | B+ |
| --- | --- | --- | --- |
| Mission · Duna low orbit | [Menu](../assets/context-menu-review/refinement/mission-desktop-a.png) | [Panel](../assets/context-menu-review/refinement/mission-desktop-b.png) | [Refined](../assets/context-menu-review/refinement/mission-desktop-bplus.png) |
| Signals Path · Orbital relay 1 | [Menu](../assets/context-menu-review/refinement/signals-desktop-a.png) | [Panel](../assets/context-menu-review/refinement/signals-desktop-b.png) | [Refined](../assets/context-menu-review/refinement/signals-desktop-bplus.png) |
| Signals System · Jool | [Menu](../assets/context-menu-review/refinement/signals-system-a.png) | [Panel](../assets/context-menu-review/refinement/signals-system-b.png) | [Refined](../assets/context-menu-review/refinement/signals-system-bplus.png) |
| Mission phone · Duna low orbit | [Menu](../assets/context-menu-review/refinement/mission-phone-a.png) | [Panel](../assets/context-menu-review/refinement/mission-phone-b.png) | [Refined](../assets/context-menu-review/refinement/mission-phone-bplus.png) |
| Signals phone · Orbital relay 1 | [Menu](../assets/context-menu-review/refinement/signals-phone-a.png) | [Panel](../assets/context-menu-review/refinement/signals-phone-b.png) | [Refined](../assets/context-menu-review/refinement/signals-phone-bplus.png) |
| Mission laptop · Duna low orbit | [Menu](../assets/context-menu-review/refinement/mission-laptop-a.png) | [Panel](../assets/context-menu-review/refinement/mission-laptop-b.png) | [Refined](../assets/context-menu-review/refinement/mission-laptop-bplus.png) |
| Signals laptop · Orbital relay 1 | [Menu](../assets/context-menu-review/refinement/signals-laptop-a.png) | [Panel](../assets/context-menu-review/refinement/signals-laptop-b.png) | [Refined](../assets/context-menu-review/refinement/signals-laptop-bplus.png) |

Stock, same plan, time, selection, target and camera within each row. Desktop 1440 × 900, phones 390 × 844, laptops 1280 × 720. Right-click on desktop and laptop, **Pick target** then tap on phone. The System comparison selects relay 1 before switching to System and targeting Jool. The other Signals views start in Path with playback paused. All dates and data are fixtures.

### Which target does the action affect?

A maintains a compact menu with one roving Tab stop and outside dismissal. B’s close button and contextual facts make its target easier to check, but its **To · Duna surface** trigger sits beside a **Duna low orbit** dialog. In System the trigger still says **Orbital relay 1** while the dialog says **Jool**. Both triggers describe the old selection. Neither represents the temporary subject. That distinction is easy to miss.

| Test | Before | Neutral open | Target-aware open | Retarget | Dismissed |
| --- | --- | --- | --- | --- | --- |
| Duna surface destination | [Route](../assets/context-menu-review/refinement/mission-neutral-before.png) | [Orbit](../assets/context-menu-review/refinement/mission-desktop-bplus.png) | [Named](../assets/context-menu-review/refinement/mission-target-open.png) | [Mun](../assets/context-menu-review/refinement/mission-neutral-retarget.png) | [Return](../assets/context-menu-review/refinement/mission-neutral-dismissed.png) |
| Relay 1 selected | [System](../assets/context-menu-review/refinement/signals-neutral-before.png) | [Jool](../assets/context-menu-review/refinement/signals-system-bplus.png) | [Named](../assets/context-menu-review/refinement/signals-target-open.png) | [Eeloo](../assets/context-menu-review/refinement/signals-neutral-retarget.png) | [Return](../assets/context-menu-review/refinement/signals-neutral-dismissed.png) |

**Use neutral.** In both variants the trigger rectangle stayed fixed. The named variant mirrors the current heading while open. It adds a second copy, changes meaning mid-gesture and risks truncating longer labels. A fixed **Actions** button and separate crosshair let the dialog own the name. An unselected Path opens picking instead of assuming relay 1. When a current object is explicit, Actions uses that selection. A right-click always targets the hit object. Keep a clear picker hint for icon-only widths and give the production button a contextual accessible description.

**Follow the brackets.** A temporary outline frames the glyph. The notch moves with a second press across the same object. The initial centered dot obscured small glyphs, so it moved to the upper edge. Each subsequent right-click replaces the layer, target, payload, guide and focus origin. An exposed target works through the backdrop. A click inside the panel stays inside. Duna orbit → Mun orbit → Duna orbit and Jool → Eeloo → Jool kept the active endpoint or selected relay, camera, time and history. Cancel after preview restored focus to orbit or Jool. With a detached origin the visible Actions button recovered focus.

**Keep the full route.** The [destination-only version](../assets/context-menu-review/refinement/mission-brief.png) saves 20 px of height on desktop. Showing both endpoints keeps the current route distinct from the pending change, particularly on phone where the route dock sits behind the sheet. Use Duna low orbit and its 60 km altitude, never the body name alone. Relay 1 retains circular prograde, 17 Gm, Kerbol and RA-100. For Jool, “Orbits Kerbol” makes “System body” redundant. No primary command has recommended styling. Keep keyboard focus visible, separate removal and initially focus Cancel for destructive review.

### Space and obstruction

[All twelve fits](../assets/context-menu-review/refinement/widths.png) use rendered panels at 288, 296 and 304 CSS px. Duna, relay 1, Jool and the Simetra–Simeht system measured 301, 285, 252 and 252 px tall respectively at **each** width. The name stayed on one line, the Duna route and barycenter facts took two, and no panel clipped. At 288 the same information occupies 5.3% less area than at 304. Allow real wrapping at larger text sizes. No ellipsis in a panel heading.

Each cell gives **width × height · area in CSS px² · share of plot covered**. Areas and intersections use unrounded browser rectangles, then round for display. Plot sizes were Mission 1440 × 710, Path and System 737 × 414, Mission phone 390 × 452 and Path phone 368 × 354. The study never resizes the plot to make space.

| Scenario | A | B | B+ |
| --- | --- | --- | --- |
| Mission | 254×259 · 65,679 · 6.4% | 324×315 · 101,928 · 10% | 288×301 · 86,778 · 8.5% |
| Signals Path | 254×259 · 65,679 · 3.3% | 324×319 · 103,224 · 4.2% | 288×285 · 82,125 · 26.9% |
| Signals System | 254×259 · 65,679 · 20.4% | 324×315 · 101,928 · 24.1% | 288×252 · 72,576 · 23.8% |
| Mission phone | 254×259 · 65,679 · 37.3% | 370×315 · 116,400 · 0% | 370×301 · 111,428 · 0% |
| Signals phone | 254×259 · 65,679 · 6.3% | 370×319 · 117,880 · 0% | 370×305 · 112,908 · 0% |
| Mission laptop | 254×259 · 65,679 · 9.7% | 324×315 · 101,928 · 15% | 288×301 · 86,778 · 12.8% |
| Signals laptop | 254×259 · 65,679 · 3.6% | 324×319 · 103,224 · 11.3% | 288×285 · 82,125 · 32.1% |

**Where the panel lands matters.** A and B offset the pointer, try the other side and clamp. B+ uses [live placement](pr18c-prototype/placement.ts) at open, retarget or a change of content. Compare positions beside the glyph, against plot edges and above or below the target, inside the visual viewport with safe insets. Prefer a clear padded target, then clear camera and action controls, fewer covered selected markers, less area outside the plot, fewer intersected route bounding boxes and a shorter reach. This is a geometric heuristic. It does not understand every label or compare the value of unrelated controls. The following checks are independent of that heuristic.

- **Mission desktop.** The active route passed behind A and B. Sampling 100 equally spaced segment midpoints per painted edge, with equal weight per edge, gave 39%, 51%, 0% hidden for A/B/B+. At laptop size those figures were 53%, 65%, 0%. B+ covers unrelated branches instead, and sometimes sits farther from the pointer. Relative to B it saves 14.9% of panel area. It still costs 32% more than A.
- **Signals System.** A/B/B+ covered 154 / 22,208 / 0 px² of the right-side results and 0 / 5,920 / 0 px² of camera controls. B+ obscured part of the selected relay’s map label. A already fit well here, though with less identifying information. The result column still identifies the active path.
- **Signals Path.** On desktop A/B/B+ spilled 55,582 / 90,345 / 0 px² beyond the plot. Date-control overlap was 33,095 / 42,216 / 0 and graph overlap 0 / 18,584 / 0. B+ uses much more sky, obscures part of the Kerbol label and clips the dashed comparison line. At 1280 × 720, B+ spills 12,843 px², yet leaves all four measured control and result regions clear. B covers 36% of sampled active links there. A and B+ cover none.
- **Touch.** B and B+ both keep the phone map clear with a 370 px sheet and 48 px command rows. B+ keeps its explicit close at 48 px and trims whitespace. Both cover the bottom controls until dismissed. On Path both cover 24,992 px² of graph area and B+ covers 65,715 px² of time controls. A masks 45% of the sampled Mission path. The 21 matched panels had zero overlap with the actual target-circle bounds. Pane overlap figures are separate measurements and should not be added together.
- **Constrained layouts.** [320 × 568](../assets/context-menu-review/refinement/edge-320-bplus.png) · [667 × 375](../assets/context-menu-review/refinement/edge-667-bplus.png) · [390 × 494 at 200% root text](../assets/context-menu-review/refinement/edge-390-bplus.png). Prefer bottom, then top if only top keeps the target clear. If neither fits, keep a bounded scrollable sheet. Landscape and enlarged text can obscure the target. Dismiss before picking an object underneath. Also checked 412 × 839, 768 × 1024, 1920 × 1080 and 2560 × 1440. No forced gestures or long press.

### Matched tasks and real controls

Counts start in a ready workspace and end at the stated outcome. Include explicit confirmation. Cancel and Undo each cost one extra activation. These are repeatable walkthroughs, without player preference testing.

| Task | Existing | A / B / B+ | Keep |
| --- | --- | --- | --- |
| Add Duna low orbit | 4 | 3 / 3 / 3 | Right-click, Add stop, Apply. Touch picker costs one more. Cancellation left zero stops. Apply produced index 1 exactly once, same destination and camera. Undo returned to zero. |
| Move Mun visit 3 earlier | 3 | 5 / 5 / 5 | The ordinary list is faster. Manage visits identifies the occurrence. Cancelling removal preserved 1 and 3. Move yielded 1 and 2. Undo restored 1 and 3. |
| Open relay 1 orbit editor | 2 | 2 / 2 / 2 | The visible card ties. Marker access saves finding that card. Escape keeps the relay. The picker adds one activation. |
| Inspect relay | 1 | 2 / 2 / 2 | Keep primary inspection. Keep direct reversal too. |
| Switch an open panel to a different exposed target | — | 1 / 1 / 1 | If a panel hides the next target, closing adds a step. B+ has an explicit Close even at small sizes. |

**Boundaries exercised.** In each design, inspected hop 0, reviewed reversal, added and undid a Jool relay, chose orbital relay 2 from overlapping markers and cancelled removal. The filled three-slot path explained why a fourth placement was unavailable. After panning and zooming, blank space opened the existing planar preview at 34.003 Gm. Zero radius disabled confirmation and Escape retained the camera. The [RSS graph](../assets/context-menu-review/signals-earth.png) inspected UT 19158619.50262127 in the A control. A phase-only graph retained native right-click in B+. [Noira](../assets/context-menu-review/bodies.png) retained the **noi** filter and its 74 km reference with source evidence. [Network](../assets/context-menu-review/network.png) already exposes coverage directly. These are exclusion checks, outside the proposed first release.

**Input and invalidation.** The [original groups](pr18c-prototype/review.mjs) and [comparison probes](pr18c-prototype/comparison.mjs) cover trusted right-click, shifts in hit geometry, an ordinary link, editor input, unsupported background, Shift+right-click, in-panel retarget blocking, consumed outside click, Menu, Shift+F10, arrows, Home/End, Tab, Space, Enter, Escape, tap and cancelled touch contact. Keep A’s menu semantics. Use named dialogs with described facts, native buttons, Close and contained Tab for B/B+ and reviews. Disabled buttons keep reasons in their text. Back returns to the originating command. Arm Pick target for touch without changing selection. Keep full modal isolation, multi-contact suppression, OS-reserved context menus and real browser Back in the production acceptance matrix.

The test holds a real SVG ResizeObserver delivery across the first B+ open after Close, then delivers it and opens Add stop. A replacement while Apply is pending clears that action. A real viewport resize, an external scroll or a detached marker dismisses. An armed press held through resize cannot select. The actual Timeline regression suite separately covers closing its own detail panel before late plot delivery. The study has no Timeline geometry state. All three 32-step ordinary Signals pans produced zero observed selected-object notifications and zero action-layer mounts. Picking and dragging did not alter the camera. No placement computation runs on pointer movement. After panning, relay 1 → Kerbin → relay 1 kept the same camera. Wheel zoom then changed it. A two-contact emulated Mission pinch zoomed without adding a stop or opening a panel.

### Timing and the Timeline control

[Timing harness](pr18c-prototype/timing.mjs), built archive, 1280 × 720, reduced motion, headless Chromium, two CPU quota and 8 GiB. Ran without other tests, builds or capture jobs. Three fresh contexts per host/design. Rotated ABC, BCA, CAB with C denoting B+. Each page measured one first pair and seven more, with Escape between pairs. A fresh page shares a browser process and may benefit from warm OS caches. For Mission, open Mun low orbit then right-click Duna low orbit. For Path, open relay 1 then Kerbin. Require a trusted handled contextmenu, a laid-out dialog or menu with the expected name and matching ID. Measure from event capture to the animation frame following the first frame with the expected geometry. Excludes pointer travel, transport and display scanout.

Milliseconds. Warm cells are nearest-rank median / p95 for 21 opens and 21 retargets per row. Gaps are maximum consecutive warm rAF timestamp differences during the measurement, excluding the wait for the first callback. A frame timestamp can precede event dispatch. Gaps and elapsed input time use different boundaries.

| Host | Three first opens | Three first retargets | Warm open | Warm retarget | Max gaps open / retarget |
| --- | --- | --- | --- | --- | --- |
| Mission A | 112.8 / 106 / 106.4 | 49.1 / 39.9 / 36.4 | 53.8 / 109.3 | 34.4 / 63.7 | 49.9 / 16.7 |
| Mission B | 62.6 / 140.9 / 86.4 | 25.6 / 68.8 / 41.2 | 63 / 93 | 33.6 / 61 | 16.7 / 16.6 |
| Mission B+ | 90.8 / 47.5 / 84.9 | 50.5 / 23.4 / 40.9 | 57.5 / 93.5 | 33 / 50.2 | 100 / 33.2 |
| Signals A | 48.4 / 79.3 / 72.5 | 35.7 / 81.7 / 83.7 | 53.4 / 88.5 | 37.2 / 84.9 | 66.6 / 16.7 |
| Signals B | 110.3 / 83.6 / 92.4 | 50.3 / 70.9 / 69.6 | 54.2 / 80.1 | 48.7 / 91.7 | 33.3 / 16.7 |
| Signals B+ | 98.9 / 46.2 / 130.2 | 78.1 / 42.9 / 73.5 | 47.5 / 76.2 | 46.7 / 87.3 | 83.3 / 16.7 |

**Misses.** Only Signals B+ met both provisional warm open targets (median <50, p95 <100 ms). Mission A missed both. Mission B, Mission B+ and Signals A/B missed the open median. All six retarget rows met both. The B+ Mission maximum timestamp gap was 100 ms. Treat this as a profiling risk. No timing gate or production speed claim.

**First use.** The original 155.3 ms Mission A and 130.6 ms B single samples are retained below. This run peaked at 112.8 and 140.9 ms respectively. On three *additional* fresh pages per host/design, a diagnostic wrapper timed the first popup rectangle read and focus calls. Mission A/B/B+ reached the first wrapped call after median 48.5 / 42.1 / 40.7 ms. Median panel observation via MutationObserver was 72.5 / 73.8 / 54.7 ms. Summed popup rectangle calls took a median 0.3 ms each design, focus 0.7 / 0.7 / 0.6 ms. Signals observation was 85.8 / 69.6 / 77.4 ms with each method below 1 ms. The observer runs after synchronous work. These overlapping measurements include host rendering and scheduling, exclude some layout triggers and cannot isolate a React commit or explain individual historical spikes. Focus alone looks unlikely. Profile host work, first mount, style and layout on the real lazy routes before optimizing.

[Timeline today](../assets/context-menu-review/refinement/timeline-original.png) · [Disposable header and close comparison](../assets/context-menu-review/refinement/timeline-skin.png). The [separate unmodified build](pr18c-prototype/baseline.mjs) retained a 1024 × 270 plot and six complete 390 × 844 Agenda rows. With 18 / 500 / 2,000 events, first opens took 29.8 / 37.1 / 41.8 ms. Warm opens (20 each) had medians 16.4 / 20.4 / 22.4 and p95s 24.1 / 30.9 / 32.1. Same-lane and cross-lane retargets (40 combined per size) had medians 24.7 / 25.2 / 23.1 and p95s 30.9 / 30.9 / 31.5. One measured gap exceeded 33 ms. The last cosmetic comparison only styles an existing menu in the test page after timing. It costs 16 px of width and adds no missing scheduling fact. Keep the existing behavior and styling until there is a stronger reason for parity.

### Reproduce this refinement

Use **Node 24**, the installed locked tree or `npm ci`, and the [archive commands below](#reproduce-locally) with the installer from this revision. Do not copy the prototype into a worktree. Keep a clean product build of `b556f7147ff660eccc83dcca30cb5684486c1e1f` on 127.0.0.1:4218. One way to create that separate reference from the repository root is

```sh
ref=$(mktemp -d)
git archive b556f7147ff660eccc83dcca30cb5684486c1e1f | tar -x -C "$ref"
ln -s "$PWD/node_modules" "$ref/node_modules"
(cd "$ref" && npm run build && node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort)
```

With the study archive on port 4219, try these exact entry points. Use the same dimensions and target as in the gallery.

```text
http://127.0.0.1:4219/?host=mission&design=bplus&compare=1
http://127.0.0.1:4219/?host=mission&design=bplus&case=visits
http://127.0.0.1:4219/?host=signals&design=bplus&compare=1
http://127.0.0.1:4219/?host=signals&design=bplus&case=overlap
http://127.0.0.1:4219/?host=signals&design=bplus&case=full
http://127.0.0.1:4219/?host=signals&design=bplus&case=earth
http://127.0.0.1:4219/?host=signals&design=bplus&case=phase
http://127.0.0.1:4219/?host=bodies&design=bplus&case=outer
http://127.0.0.1:4219/?host=network&design=bplus
```

For System select relay 1 in Path, switch to System and right-click Jool. Use `design=a`, `design=b` or `design=bplus`. With `compare=1`, click the review controls or press Alt+1/2/3 over an open first step. The workspace stays mounted. Changes to the plan or inputs lock switching until reload. Finish or cancel pending workflows first. **Replace fixture** simulates a new state identity. Try `&fit=296`, `&label=target` or `&context=brief`. Reload to reset the in-memory study. The routine gallery has no review strip.

```sh
study=docs/design/pr18c-prototype
export CHROMIUM=/usr/bin/chromium
export REVIEW_OUTPUT="$(mktemp -d)"
for group in gallery flows controls pan edges fit match targets safety extra
do
  node "$study/review.mjs" "$group" || exit 1
done
# Run each by itself, with no background builds or competing tests.
node "$study/review.mjs" perf
node "$study/baseline.mjs"
node "$study/build-viewer.mjs" "$REVIEW_OUTPUT/PR18C.html"
node "$study/check-viewer.mjs" "$REVIEW_OUTPUT/PR18C.html" --memory
```

The [builder](pr18c-prototype/build-viewer.mjs) embeds the checked-in comparison images once in a new file outside the repository. Open that file in a browser with scripting enabled. Omit `--memory` in the [viewer test](pr18c-prototype/check-viewer.mjs) where local file navigation is permitted. The first launch here returned `ERR_BLOCKED_BY_ADMINISTRATOR` for file navigation. Offline browser contexts instead loaded the standalone bytes directly and served the relative viewer from an in-memory allowlist. Checked every image against its original, alt text, keyboard and touch switching, scenario changes, size, side-by-side alignment, scroll retention and overflow. No external fetch or dependency on a running service. A separate screenshot attempt clicked the caption under the All three radio and timed out. Targeting the actual radio rendered the comparison correctly. Direct file launch in this managed browser remains unverified.

### Proposed PR 18D order

1. **Presentation and accessibility owner.** Implement the small typed contract below near `src/components`. Start with a neutral Actions control, explicit target picker and one 288 px B+ dialog or responsive sheet. Keep target resolution, live rectangles and command preconditions with the host. Test the latest origin, covered neighbors, Escape, Tab, scroll, arbitrary resize, pending observer and native exclusions before enabling a host. Retain the existing Timeline code as the parity reference.
2. **Mission owner.** Start in [DeltaVMap](../../src/components/DeltaVMap.tsx) and [Mission](../../src/workspaces/Mission.tsx). Enable precise points and stops, explicit node choice, reviewed add/insert and occurrence-specific move/remove. Preserve camera and drafts. Use the existing planner command and validator once. Require safe cancel, identity after reorder and stale-command rejection. Keep the primary picker and ordered list.
3. **Signals owner.** Enable bodies and placed orbital relays first in Path, then System. Reuse the map resolver, explicit endpoint or relay review, inspect, antenna controls, orbit editor and confirmed removal. Preserve current selection until execution. Check overlap, stale projection, full capacity and identity after reversal. Retain direct UI and require the role, date and frame to match on execution.
4. **QA and rollback.** Run the risk matrix below with real histories, keyboard, touch and device coverage. Compare warm and first-open data again in actual lazy chunks. If one host fails, remove its opt-in and retain direct paths. No shared global listener, stored preference, migration or replacement planning store.

**Excluded unless separately approved.** Graph commands, plot-space placement, new hop actions, Bodies, Network, legacy CommNet, Plans, Timeline changes and cross-workspace writes. PR 19 owns reviewed snapshots, distinct route checklists, regeneration, release timing and event-time Signals. No 19B commitment, live integration or kRPC scope. The original matrix records earlier possibilities. This narrower order supersedes its optional 18D entries.

### Validation and limitations

Local Chromium 156.0.8078.79 on Node 24.22.3 with the lockfile-matched installed modules. The current branch started at `39bbab2b2c93f22aa2c505f74189e534e91e2125`. The unmodified reference on `b556f71` passed the 30 production cases across both projects with normal settings, including rapid retarget, delayed observer, reflow, touch, keyboard and superseded plan sharing. Focused Vitest passed 227 tests across 11 files.

```sh
npm test -- src/timeline src/components/mapCamera.test.ts src/planning/workingPlanPersistence.test.ts src/planning/planTransport.test.ts src/utils/mission.test.ts src/utils/orderedMission.test.ts src/utils/orbitalRelay.test.ts src/data/bodyLibrary.test.ts --maxWorkers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/timeline-chart.spec.ts e2e/plan-sharing.spec.ts --grep 'timeline-chart.spec.ts|rejects a superseded acceptance' --workers=1
npm run lint
npm run build
git diff --check
```

- The historical six probe groups plus fit, match, targets, safety and extra ran locally. In the first extra run a new assertion guessed Noi before Noira and a whitespace boundary between the title and ancestry. The real rows contain Noira first, with adjacent DOM text. Checking both exact names and paths in actual order passed on rerun. Earlier fit instrumentation counted the entire map as a toolbar. The corrected measurement uses the camera controls themselves. An added safety sequence left heading text selected across the next test. The native menu correctly took precedence. The revised sequence verifies the selection survives right-click, clears it with a real click and asserts the empty selection before the next map gesture. In 18D consider limiting that override to the selected text itself. The gallery and interaction checks kept the original assertions. Browser walkthroughs checked for storage opens/reads/writes, nonlocal requests, page exceptions and console errors.
- Used Impeccable’s critique rubric with rendered inspection and independent review. The local context launcher remained unavailable. The comparisons reflect the fixtures and reviewer judgment. No participant study. Reduced-motion desktop and touch emulation only. Firefox revision 1572 and WebKit 2388 were missing at launch. Hardware keyboards, physical touch, software keyboards, screen readers and Firefox’s reserved Shift behavior remain unverified. The Chromium Shift gesture retained the native default.
- Strict study and product TypeScript builds, ESLint, script syntax and whitespace passed. The isolated archive matched the study sources at `11c0332ade6aee73f5a368614b34a67c2a87a362`. The product build at `5e7574bb4eb170cdbeeca4274dd10b2aedd11a8c` (includes viewer and gallery) matched the clean development reference. Both had 173 identical output paths and SHA-256 hashes, including HTML, headers and dotfiles. Sorted manifest digest `6bb3503a9315baad6fc4f7fb08f3be4f35b4e80c91372245bfbc9a0e902fedf6`. No study assets, controls, modules or routes shipped. Same existing bundle warning, plus the study-only static import warning. Subsequent changes are the standalone gesture probe and documentation only. No hosted results queried.

---

## Historical A/B record · 39bbab2

The following decision, optional extensions, images, measurements and run history describe the first study. The refinement above governs this review. To reproduce the earlier scripts exactly, read them at `39bbab2b2c93f22aa2c505f74189e534e91e2125`.

**Decision for Antonio.** Ship A’s small menu for precise pointer and keyboard targets on wide maps, B’s named Actions control and compact-screen sheet, and one shared review step for mutations. Start with **Mission map points and stops**, then **Signals bodies and placed relays**. Leave the established Timeline implementation in place. Keep single-action surfaces direct.

The strongest reason is spatial. A hides 36% less area on desktop in the Mission comparison. At phone size it covers the center of the very route being edited. B gives the map back and makes dismissal explicit. Both take the same number of pointer activations for a matched command. The shortcut saves one activation for adding a stop, ties the existing desktop orbit editor and loses to primary selection for inspection. Keep every current direct control.

## Compare the same action

Open either full-size PNG. Both columns use the same live workspace components, synthetic state, camera and secondary target. **A** is a menu with a short heading. **B** is an object panel with context, grouped commands and a close button. Desktop uses a right-click, phone uses Pick target then tap. The ring marks the proposed subject. The origin, destination and inspected object stay independent.

| Fixture and task | A · direct | B · object actions |
| --- | --- | --- |
| 390 × 844 · Mission, add Duna low orbit | [Phone menu](../assets/context-menu-review/mission-phone-a.png) | [Phone sheet](../assets/context-menu-review/mission-phone-b.png) |
| 390 × 844 · Signals Path, edit relay 1 | [Phone menu](../assets/context-menu-review/signals-phone-a.png) | [Phone sheet](../assets/context-menu-review/signals-phone-b.png) |
| 1440 × 900 · Mission, same point | [Desktop menu](../assets/context-menu-review/mission-desktop-a.png) | [Desktop panel](../assets/context-menu-review/mission-desktop-b.png) |
| 1440 × 900 · Signals Path, same relay | [Desktop menu](../assets/context-menu-review/signals-desktop-a.png) | [Desktop panel](../assets/context-menu-review/signals-desktop-b.png) |
| 1440 × 900 · Signals System, use Jool | [Desktop menu](../assets/context-menu-review/signals-system-a.png) | [Desktop panel](../assets/context-menu-review/signals-system-b.png) |

### Evidence behind the shortcuts

| Review | What to check |
| --- | --- |
| [Add stop on phone](../assets/context-menu-review/mission-review.png) · [reorder on desktop](../assets/context-menu-review/mission-order.png) | Stock Kerbin surface → Duna surface, 10% reserve. An orbit is a different target from the destination. Stop 3 and stop 1 both refer to Mun. |
| [Two near-coincident relays](../assets/context-menu-review/signals-choose.png) · [RSS Earth date](../assets/context-menu-review/signals-earth.png) | 1440 × 900. Name the slot before editing. The graph proposes an inspected UT, with no fabricated prediction. |
| [Noira reference](../assets/context-menu-review/bodies.png) · [Kerbin coverage](../assets/context-menu-review/network.png) | 1440 × 900. OPM + Kcalbeloh, 65 bodies, query “noi”, Simetra–Simeht system. Stock ring. Both are useful counterexamples to putting a menu on every row or orbit. |
| [Narrow 320 × 568](../assets/context-menu-review/edge-320.png) · [landscape 667 × 375](../assets/context-menu-review/edge-667.png) · [200% root text, 390 × 494](../assets/context-menu-review/edge-390.png) | Stock, repeated visits, Duna low orbit. The last two sheets scroll. They cover the guide, so the exact target in the heading matters. |
| [Existing Timeline menu](../assets/context-menu-review/timeline-menu.png) · [Agenda](../assets/context-menu-review/timeline-agenda.png) | Real planner, 1280 × 720 and 390 × 844. Retarget without dismissal. Keep six complete phone rows. |

## Task cost and critique

Count deliberate activations from a ready view, including opening, applying and returning to the map. A right-click, one chord or one tap counts as one. Existing controls were exercised on the unmodified Mission and the actual Signals component. A/B counts follow [the browser walkthrough](pr18c-prototype/review.mjs). These are paths through the UI, with no human timing study.

| Task | Existing | A and B | Consequence |
| --- | --- | --- | --- |
| Add Duna low orbit from the desktop map | 4 · Stops → Select stop on map → orbit → Done | 3 · right-click → Add stop → Apply | Saves a dialog trip. Phone picking takes 4. |
| Edit relay 1 on Path | 2 · expand card → Edit orbit on map | 2 · right-click → Edit orbit | Context keeps the marker in view. From phone Analysis count 3 with picking, 2 from the selected-object control. |
| Inspect the relay | 1 · primary click | 2 · open → Inspect | Preserve direct click, keyboard and tap. |
| Reverse route | 1 · existing control | 3 · open endpoint → Reverse → confirm | The preview is useful for understanding relay order. Keep the existing button prominent. |
| Move the third Mun visit earlier | 3 · Stops → earlier → Done | 5 · open → Manage → stop 3 → earlier → Apply | Existing list wins. Context helps disambiguate a repeated map node. Avoid cascading menus. |
| Back out or undo a reviewed edit | Existing pickers have their own cancel paths | 1 · Escape, Cancel or outside press before Apply. One Undo afterwards | Undo is deliberately limited to the last unchanged in-memory result. Existing planner persistence needs an owner check before offering it. |

**Space.** At 1440 × 900 the Mission plot was 1440 × 710, Path 737 × 414. At 390 × 844 they measured 390 × 452 and 368 × 354. Both alternatives preserved those rectangles on opening. A occupied 254 × 259 in both matched tasks. B occupied 324 × 315 for Mission and 324 × 319 for the relay, widening to 370 on phone. The larger surface shows the current path or the relay’s 17 Gm orbit and RA-100. On desktop it also covers more junctions and graph controls. On phone the sheet hides the budget or time controls until dismissed. No matched opening covered its guide center. The dialog can still cover an adjacent object. Dismiss or retarget via an exposed point before opening that neighbor.

**Rendered critique.** Applied Impeccable’s hierarchy, interaction and accessibility guidance with independent screenshot and source reviews. The local context launcher was unavailable. The review used the existing planner contract and rendered panels. Early controls obscured Ike and the narrow Duna target. Moved the desktop trigger beside camera controls, folded the short-screen trigger into two icons and made relay placement prefer the space below the stroke. Removed the fill that implied Set origin was recommended. Separated destructive actions and moved initial confirmation focus to Cancel. Preserve the word “Actions” or a target name wherever possible. The small crosshair needs an accessible label and an explanatory hint, especially in the icon-only case. B’s close button and 48 px command rows are easier to identify than A’s outside dismissal and 44 px rows. No long-press gesture is needed.

## Surface inventory and delivery matrix

“First” denotes proposed PR 18D work. Secondary rows require target and accessibility parity first. Every accepted row keeps its existing primary behavior and uses the keyboard and touch routes described here. Excluded rows keep native context menus.

### Mission

[Map](../../src/components/DeltaVMap.tsx) · [Camera](../../src/components/useMapCamera.ts) · [Mission commands](../../src/workspaces/Mission.tsx) · [Stop chooser](../../src/components/StopsDialog.tsx) · [Itinerary](../../src/workspaces/MissionItinerary.tsx)

**Today.** Right-click is native. Hover or focus inspects a node. A tap, click, Enter or Space assigns the active origin, destination or pending stop. Picking an origin arms destination. Escape leaves stop picking. The SVG body names ignore pointer input. The map captures primary drags at 5 CSS px and two-finger pinch, then suppresses the click. Wheel zoom leaves Ctrl/Meta and map controls alone. Keep zoom, Fit, the dock and the phone Setup and Maneuvers sheets. Each burn already has keyboard, touch and pointer provenance.

**18D access.** On a focused node use Menu or Shift+F10. Offer the same actions for a selected point by button and touch sheet. Keep the existing searchable stop chooser, endpoint controls and direct picks. A secondary target can differ from both the active endpoint and the currently selected node. Preserve the region, viewBox, picker, dirty inputs and open breakdown until an action succeeds.

| Target and action | Guard, command and result | Priority and owner |
| --- | --- | --- |
| Exact point · Set origin / Set destination | Disable the current value. Preview A or B, route direction and budget. Reuse Mission field updates with an explicit side. The primary pick handler depends on the armed side. | 18D first · Mission |
| Body · Set origin / Set destination / Add stop | Require a reachable map point. Reuse the stop chooser’s node options for a new endpoint chooser. Keep encounter, orbit, elliptical and surface distinct. Never guess from a portrait. | 18D after node parity · Map |
| Point · Add stop / Insert before… | Offer insertion only with existing visits. At four show “All four stops are in use.” Choose the exact occurrence, preview and apply one ordered list via changeStops. | 18D first · Mission |
| Stop badge · Manage visits | Choose by node, occurrence and listed position. Move earlier/later disables first/last boundaries. Confirm removal with the named stop and recalculated trip. Keep existing Stops arrows. | 18D after occurrence tracking · Stops |
| Point or body · View body information | Open the existing body inspector with exact configuration and return focus. Missing reference stays unavailable. | 18D first · Body navigation |
| Maneuver · Show maneuver details | Keep the existing focusable hint, Sources & assumptions and native text menu. A one-command menu adds work. | Reject extra menu · Itinerary |
| Body · Open in Signals / Plan a network | Missing cross-workspace contract. Require supported exact system, different endpoints, source and destination draft checks and a field-by-field preview including reset effects. Cancel leaves both plans intact. | Later, separate approval · receiving workspace |

**Try the repeated visit.** With the visits fixture, Mun low orbit occurs at stops 1 and 3 around Minmus. Choose Manage visits → Stop 3 → Remove stop, then cancel. Repeat with Move earlier → Apply order. The map now reports Mun at 1 and 2. Keep the zero-length leg and remaining chronology. Return only flies from B in reverse stop order. A round trip turns once.

**Boundary.** The fixture holds per-occurrence keys beside each waypoint array and preserves keys through its own ordered edits. External list replacement invalidates them. Real plans store node IDs only. Bind commands to session, list generation, occurrence key and position, reject stale owners and discard keys on replacement without changing plan formats. Preserve [route search](../../src/utils/mission.ts), allowances, atmosphere and reserve. The study recalculates previews with those helpers and applies confirmed edits only in memory. Body facts are a summary. Cross-workspace handoffs stop at a proposed field change, with no navigation or planner initialization. PR 19 owns reviewed mission snapshots and route-order checklists.

### Signals · keep the frame and the authored chain

[SignalOrbitMap](../../src/components/signals/SignalOrbitMap.tsx) draws the same chain in Path and System. System adds context bodies. Primary down selects a marker and captures the pointer. A seven-unit orbital drag proposes an edit on release. Empty drag pans, pinch scales, ordinary wheel zooms around the pointer and Ctrl/Meta+wheel stays native. Map arrows pan, marker and hop Enter/Space inspect, and Fit and zoom buttons remain available. No existing right-click handler or hover requirement. On compact screens [Setup, Analysis and Results](../../src/components/signals/SignalsLayout.tsx) are exclusive. Escape in Setup or Results returns to Analysis.

[InterplanetaryPlanner](../../src/components/InterplanetaryPlanner.tsx) owns the commands below. For each eligible focused marker or directed stroke use Menu or Shift+F10. Offer the same actions for the inspected object through a visible button. Keep Setup selects, relay cards, date fields and placement controls as the touch and keyboard fallback. A map point is a separate target from the selection. Resolve ambiguous markers with a named chooser before offering a change.

| Target and priority | Action and guard | Effect and owner |
| --- | --- | --- |
| Context body · 18D first | **Set transmitter** or **Set receiver** for a selectable, distinct body. Keep unavailable DSN transitions in Setup. | Review old → new including antenna consequences. Call `changeBody` for the slot determined by `receivingEndpoint`, including after reversal. Never silently displace the other endpoint. |
| Endpoint · 18D first | **Reverse route** only if the new receiver is eligible. Explain receiver or DSN constraints. | Preview direction and ordered relays. Use `reverseLink` or `reversePath`. Preserve authored IDs and antenna associations. |
| Body · 18D first | **Add body relay** for an eligible unused candidate. At three, explain the cap. **View body information** needs exact pack and body. | Preview insertion before receiver. Extend `addRelay` with an explicit target and no fallback if lost. For facts use the [host return contract](PR16B_BODY_LIBRARY.md). Study shows a reference excerpt only. |
| Placed relay · 18D first | **Inspect**, **Edit orbit**, **Change antenna**. Require the exact authored slot, valid frame for editing and no pending spacing or placement draft. | Focus the node, call `beginPlacement(id)` or open that Setup card. Orbit changes require Apply. Cancel leaves the plan intact. |
| Placed relay · 18D secondary | **Remove relay**. Confirm the named relay and its loadout. If the ID has been reused, dismiss. | `removeRelay` removes only its slot and antenna. Preserve remaining order. Reject delete on mere click-through. |
| Directed stroke · 18D secondary | **Inspect hop**, **Link budget** from the [current scene](../../src/components/signals/signalOrbitScene.ts). Resolve ordered endpoints and active versus comparison status again at execution. | Focus the matching scope or read modeled distance, blockers, strength and available science. Unknown visibility stays unknown. No extra menu for just one inspection action. |
| Empty map · 18D secondary | **Place orbital relay here** requires dated actual orbits, valid stellar region, free slot and compatible antenna. Retain the editable coordinate form. | Apply inverse live SVG CTM and `worldAt`, then `beginPlacement` with the stellar origin. Keep exact radius and angle through preview. [Placement validation](../../src/utils/orbitalRelay.ts) rejects star interiors, failed clearance and out-of-bounds points. No unique inclined orbit follows from a projection. |
| Camera · optional | **Zoom in here** keeps the pointer anchor. **Fit path** or **Fit system** uses current scope. | Map camera only. Retain existing visible buttons. Skip a separate camera menu if placement is unavailable. |
| [Dated graph](../../src/components/signals/DatedSignalChart.tsx) · optional | **Inspect this time**, **Zoom around here**, **Copy date/time**. Require a valid dated interval and no placement lock. | Map horizontal position to UT using live chart bounds. Seek without Apply. The study also tests seeking plus the 30-day preset, subject to calendar bounds. Copy previews calendar and raw UT without touching clipboard. |
| Phase and range · exclude | No date from a hypothetical phase or separation bin. No inferred window, alarm or event. | Primary click and left/right already inspect the dated curve. Sample gaps remain unavailable. PR 19’s event → Signals proposal does not authorize the reverse direction. |

**Review fixtures.** Stock starts in Analysis at UT zero with a forced chain through a 17 Gm, −90° circular relay. The visible direct comparison is intentional. Use System for other planets, the full fixture for three slots, overlap for two relays one degree apart and RSS for Earth dates. The disposable installer exposes existing command closures at the SVG boundary. The 18D implementation should pass typed component callbacks directly. Recheck the plan session, saved inputs, active camera, selected UT, geometry, radio, link direction and editor ownership before execution. Pause playback before resolving the target. Reopening must never resume it implicitly. Reference date drafts, inspected UT and sampled data have different owners in [PR 12](PR12_SIGNALS_WORKSPACE.md) and [PR 13](PR13_ORBITAL_RELAY_PLANNING.md).

### Network & Deployment

[Network](../../src/workspaces/Network.tsx) shares the relay inputs with the original planner. [RelayDiagram](../../src/components/RelayDiagram.tsx) draws scaled geometry, station and neighbor links. Rotate relays advances the ring together. Line hints expose existing descriptions. [DeploymentDiagram](../../src/components/DeploymentDiagram.tsx) explains the shared apsis. The [deployment card](../../src/components/NetworkDeploymentCard.tsx) already provides carrier choices and details. The current right-click is native. Neither diagram is a draggable map.

| Target and action | Guard, effect and accessible route | Priority and owner |
| --- | --- | --- |
| Central body · View body information | Valid body ID and current configuration. Use the existing Body data button and inspector. The study also offers Inspect coverage from the SVG description. Preserve phase and numeric drafts. | Optional 18D · Network. Prefer the visible button unless both actions add value. |
| Ring · Inspect coverage | Only a valid calculation supplies the modeled equatorial result. Keep the results text and Rotate relays button accessible. Do not promise full surface coverage. | Exclude duplicate menu · Geometry |
| Satellite · Move or change one antenna | A shared ring has one set of inputs. An index is neither an independent orbit nor an editable craft. | Reject · Network |
| Neighbor or station line · Inspect link | Match ordered indexes, phase and current result. The study reads a neighbor line description. A future focused list would need the same data and keyboard reach as the hint. A narrow stroke alone fails touch parity. | Defer · Geometry |
| Deployment diagram · Resonance details / release timing | Keep the existing details disclosure and carrier buttons. No actionable time axis. Preserve relative timing only when available. A reviewed release into a campaign needs a distinct confirmation. | Reject diagram menu · Deployment. PR 19 owns scheduled releases. |

### Bodies

[BodyReader](../../src/components/bodies/BodyReader.tsx) and [BodyBrowser](../../src/components/bodies/BodyBrowser.tsx) already offer search, tree expansion, row selection, parent links, compact Results and source disclosures. Right-click is native. Rows can show a reference summary without making the row current. The experiment retains “noi” and identifies Noira by configuration and body ID, even with Noi in the same list.

| Target and action | Guard, effect and accessible route | Priority and owner |
| --- | --- | --- |
| Search result or tree row · View parent | Resolve against the exact library, omit for roots. Use the same change operation as a breadcrumb. Keep the separate tree and filtered scroll positions, expansion and Back entry. Row key or visible reader actions on touch. | Optional 18D · Body browser |
| Related bodies · View body | Parent and child links already do this with one activation. Keep those links and browser semantics. | Exclude duplicate menu · Reader |
| Row or heading · Copy name | Only the resolved display name. Use an explicit button and a selectable fallback if clipboard access fails. Keep native text selection. | Optional 18D · Reader |
| Fact · Copy value with units and provenance | Name the reference or effective value, body, configuration, units and sources. A Network draft never replaces the pack radius. Omit unavailable values, retain true zeros. Study previews Noira’s reference radius, 74 km, with both source IDs. | Optional after source review · Reader |
| Context sheet · Plan from here | Existing full details and return are sufficient. Require exact compatibility and review of any receiving draft first. Never edit reference data or switch systems from a row. | Defer cross-workspace commands · Host |

[Body navigation](../../src/app/bodyNavigation.ts) owns the bounded inspection history and host return. An action surface inside an existing sheet must replace its content temporarily or close first. Keep the host’s map, focus, selection and independent library session intact. The study mounts the reader only and does not simulate browser history.

### Timeline · keep the working chart

[Relay release after a second right-click, 1280 × 720](../assets/context-menu-review/timeline-menu.png) · [Agenda, 390 × 844](../assets/context-menu-review/timeline-agenda.png). These are the real local production build. Stock, Kerbin Y1 D42 02:50, 45 minutes, zero preparation. The 1024 × 270 plot stayed the same size. Agenda fit **six complete events**, with part of a seventh visible. Keep secondary commands in the selected event sheet. A button column on every row would compete with dates and warnings.

[Chart](../../src/timeline/Chart.tsx) owns a single roving Tab stop, arrow and page navigation, Home/End, Ctrl+Home/End, Menu and Shift+F10. Click or tap a marker to inspect, or choose among hits. Drag horizontally to pan. Native vertical scrolling, pinch and wheel remain available. Ruler ticks inspect time. The lane name fits the mission. [ChartMenu](../../src/timeline/ChartMenu.tsx) uses a portalled Material menu and a backdrop that resolves the first element outside its own layer. Keep its narrow lane check. A right-click inside the list stays inside that list.

| Target and priority | Entry and effect | Owner, guard and fallback |
| --- | --- | --- |
| Lane instant · preserve | **Add event here**, **Zoom in here**. Two actions to the prefilled editor. Menu key on lane or marker, or use the ruler and **Add at this time** on touch. | [Chart time](../../src/timeline/chartTime.ts) snaps pointer proposals to minutes, seconds at ≤600 s. Zoom anchors on the unsnapped instant and stops at 300 s. Exact inspected UT stays exact. [Workspace](../../src/timeline/Workspace.tsx) requires a current mission and unlocked editor. Save explicitly. |
| Event or overlap · preserve | **View event**, **Edit event** or **Choose event (n)**. A tap opens the event or the same paged chooser. | Chart resolves all hits in order. Never edit an arbitrary partner. Recheck event revision and campaign token. Discard stale guides after resize, scroll or data changes. |
| Lane label · 18D optional | **Edit mission** via the existing form. Retain primary Fit and keyboard/touch **Manage missions & order**. | [Controls](../../src/timeline/Controls.tsx) keeps ordering in the full list. No lane menu for rename alone. Block changes while saving or reconciling. |
| Agenda / Checklist · 18D optional | **Locate** for dated rows, **Schedule** for undated, **Edit event** and **Change status** through the editor. Tap or Enter on the row already opens details. | [Editor](../../src/timeline/Editor.tsx) retains notes, priority, intervention and duration. No inferred date or silent status change. Keep warnings and preview until Save. Avoid a second actions row. |
| Removal · keep in details | **Delete event** opens the existing confirmation. **Remove start** is a distinct edit with Save. | Workspace checks exact owner, event and revision. No one-click delete. If stale, review changes first. |
| Move or duplicate · exclude from 18D | Reorder through Manage only. Reject filtered ordering, cross-mission moves and cloning shortcuts. | [Campaign commands](../../src/campaign/model.ts) require complete permutations. No atomic reparent command. A duplicate needs new identity, timing and provenance policy. PR 19 owns reviewed snapshots, distinct route checklists, regeneration, release times and event-time Signals. |

**Retarget probe.** [Production baseline script](pr18c-prototype/baseline.mjs) uses a new disposable Chromium profile per size and the planner’s actual restore flow for synthetic fixtures. It checks readiness before input. In each sequence a right-click at 11% of Mun offered Add at 02:50, 42% on the same lane offered View for Relay release at 03:04, then 38% on Duna offered the two-event chooser at 03:02. Each click checked native prevention, accessible name, first focused command, anchor and a single snapped guide. Escape returned to Duna. A further sequence opened Add on Duna at 03:02 and cancelled. Shift+F10 returned focus to the marker after Escape. The relay itself starts at 03:03. The menu’s action time and event time have distinct meanings.

| Events | First open | First two retargets | Warm open median / p95 | Warm retarget median / p95 |
| --- | --- | --- | --- | --- |
| 18 | 28.7 | 28.0 / 43.0 | 22.6 / 29.6 | 26.7 / 34.3 |
| 500 | 62.3 | 33.9 / 28.9 | 24.6 / 30.5 | 26.3 / 34.6 |
| 2,000 | 52.3 | 30.4 / 20.9 | 22.9 / 32.5 | 25.9 / 34.3 |

Milliseconds on Chromium 156.0.8078.79, 1280 × 720. One initial sequence and 20 warm sequences per size (20 opens and 40 retargets, nearest-rank p95). Browser timing starts on the trusted contextmenu event and ends one animation frame after the expected menu has layout. All 180 warm post-input frame intervals measured at most 16.7 ms. The interval before the first callback is included in latency but excluded from the frame-gap count. This is a paint opportunity, with no physical input or display measurement. All warm medians and p95s met the provisional targets. The two larger fixtures use 20 missions × 25 or 100 events. These figures describe the existing development branch built in production mode.

From the repository root with a local production server on port 4218, set CHROMIUM to a compatible executable when using a system browser. Run with an empty output directory.

```sh
REVIEW_OUTPUT="$(mktemp -d)" BASELINE_URL=http://127.0.0.1:4218 node docs/design/pr18c-prototype/baseline.mjs
```

### Native surfaces and legacy compatibility

| Target | Current route and owner | Decision |
| --- | --- | --- |
| Plans, import/export, pack chooser | [PlanningLifecycle](../../src/app/PlanningLifecycle.tsx) owns working-plan replacement, saves and review. Dialogs already have named actions and dismissal. | Native. No shortcut should initialize a lazy slice, save, accept a share, replace a draft or click through a dialog. |
| Text, numbers, notes, links, inputs | The browser owns selection, spellcheck, opening links, editing, copy and paste. A selection can extend across an otherwise eligible row. | Native whenever selecting text or editing. No capture of browser shortcuts or modified context requests. |
| Blank backgrounds and helper charts | Only identified map or lane space with a valid command has coordinates with domain meaning. | Native everywhere else. No shell-wide listener. |
| [Legacy /commnet](../../src/components/RelayPlannerDialog.tsx) | A kept-mounted dialog with its own tabs, tooltip scope, focus, history close and lazily opened Signals. Components are reused by the standalone workspaces. | Opt in at each standalone host. No provider in the legacy dialog. Right-click on the heading remained native. Retain its own Escape, Back, radio drafts and tabs. |

## Interaction contract for 18D

**Domain ownership.** Reuse the [architecture](../ARCHITECTURE.md), [Mission](PR08_MISSION_WORKSPACE.md), [Network](PR09_NETWORK_DEPLOYMENT_WORKSPACE.md), [Signals](PR12_SIGNALS_WORKSPACE.md), [relay placement](PR13_ORBITAL_RELAY_PLANNING.md), [body navigation](PR16B_BODY_LIBRARY.md), [campaign storage](PR17_CAMPAIGN_PERSISTENCE.md) and [Timeline study](PR18A_TIMELINE.md) and [implementation](PR18B_TIMELINE.md). The presenter knows how to display a command, announce a reason and return focus. It should have no imports from those workspaces. The study’s [small interface](pr18c-prototype/contract.ts) uses closures and fixture state for speed of iteration. Production should resolve commands again by key.

```ts
type Trigger = 'pointer' | 'keyboard' | 'button'
type Anchor = { clientX: number, clientY: number, origin: Element, via: Trigger }
type Action<K extends string> = {
  key: K, label: string, reason?: string, effect: 'read' | 'preview' | 'editor'
}
interface Host<T, K extends string> {
  resolve(anchor: Anchor): T | undefined
  actions(target: T): readonly Action<K>[]
  executeIfCurrent(target: T, key: K): 'opened' | 'done' | 'stale'
}
```

- **Capture.** Host-specific discriminated targets carry the exact pack configuration, planning session or campaign token, input identity, view generation, element and current geometry. Include a node or occurrence key, relay ID, directed hop, live projection and point, or mission, event, revision and UT as relevant. The selected object is the default for its button. A pointer chooses the object under it. A keyboard invocation uses the focused object or inspected tick. Never infer a name match. Present all coincident candidates, including hidden partners in a paged chooser.
- **Open.** Only a successful resolution of an ordinary secondary click prevents native behavior. Client → inverse live screen CTM → current camera/world for Signals. Lane client rect and scroll → exact fraction → UT for Timeline. Measure at activation and execution. Do no target search, layout read or state publication on ordinary pointer movement. The prospective anchor and painted glyph must use the same live coordinate frame. A delayed observer reporting that already-current geometry must leave the session alone. Invalidate a real resize, detached row, changed scroll offset, zoom, filter, reflow, route, active pack or plan. A held press cannot migrate to a new target. Cancel it when source identity, frame or primary contact changes.
- **Retarget.** A portal backdrop can look beneath **its own layer only**. Examine the foremost remaining element and its closest participating host. Never search through a dialog, header, editor or another occluder. Replace the session, guide, accessible name, command set, focus origin and anchor together on every eligible second or third click. In-menu right-click stays put. On an unsupported surface dismiss and allow the native menu. Leave Firefox Shift+right-click, browser shortcuts and modified clicks alone, including cases with no dispatched context event.
- **Choose.** Re-fetch the current entity, owner and effective guard before invoking the same host validator and again at confirmation. Abort on dirty replacement, lost target, missing campaign, revision change or an unavailable plan slice. A disabled command includes the reason in accessible text. Support Back inside a chooser without stacking layers. Cancel and outside primary down/up consume the entire gesture, clear the guide and leave the underlying editor, route, date and camera alone. Ignore repeats and touch-generated compatibility clicks. Destructive confirmations identify the specific visit or loadout and initially focus Cancel. No silent persistence, automatic navigation or automatic undo after a later edit.
- **Close.** On Escape close only the top layer. Outside scroll dismisses, internal scroll stays local. On browser Back, route transition or tab switch invalidate before the existing [navigation owner](../../src/app/navigation.ts) handles its transition. No history entries or fragments. Preserve the current dirty-draft safeguards. Restore the latest visible invoker without scrolling, else the selected-object control, then a named host region. A newly opened host editor owns its own focus.
- **Keyboard.** Retain primary Enter/Space. Menu key and Shift+F10 request secondary actions. Use a named menu with one roving Tab stop for A, arrow wrapping, Home/End, Enter/Space and Escape. Disabled items stay readable and cannot run. Tab dismisses and continues from the origin. B and reviews use a named dialog with described summary, native buttons, Close and contained Tab/Shift+Tab. Keep the underlying host inert through the existing modal primitive. On return from a preview restore the previous command. Give the button the target’s name, a visible focus ring and appropriate expanded/haspopup state.
- **Touch and positioning.** Use [compactWorkspace](../../src/responsive.ts) below 1000 px or below 1280 px at heights ≤500 px. Offer named Actions on selection and a one-shot target picker where selecting would mutate the plan. A second tap can disarm. Prefer the visible route. Skip long-press in 18D. Any later experiment must cancel on movement, pan, pinch, second contact or pointer cancellation and suppress duplicate clicks. Use at least 44 CSS px targets. Flip and clamp to the visual viewport with safe-area padding. Prefer blank space beside or below the target, then a scrollable sheet. Keep focus visible with enlarged text, keyboard height, landscape and reduced motion. Ordinary scrolling, dragging, pinch and Ctrl/Meta zoom stay with their hosts.

## Measured study results

Headless Chromium 156.0.8078.79 on Linux, Node 24.22.3, Playwright 1.65.1, two-CPU quota and 8 GiB limit. Local Vite-compiled disposable study, 1280 × 720, reduced motion. Stock Mun low orbit → Duna low orbit and Path relay 1 → Kerbin. Each cell gives milliseconds from a trusted secondary input event through the first frame after the named surface had layout. One fresh-page pair then 20 warm pairs per design and host. Escape between pairs. Nearest-rank median and p95. The frame columns give the maximum warm callback gap after the first callback. No physical input latency inference.

| Host | First open / retarget | Warm open median / p95 | Warm retarget median / p95 | Max frame gap open / retarget |
| --- | --- | --- | --- | --- |
| Mission A | 155.3 / 40.8 | 46.5 / 81.9 | 28.3 / 39.0 | 33.3 / 16.7 |
| Mission B | 130.6 / 39.9 | 30.7 / 84.7 | 28.5 / 51.1 | 16.6 / 16.7 |
| Signals A | 47.1 / 33.5 | 42.1 / 60.8 | 47.6 / 95.8 | 50.0 / 16.7 |
| Signals B | 97.0 / 73.9 | 48.4 / 87.0 | 48.3 / 74.0 | 83.3 / 16.7 |

All warm medians were below 50 ms and p95s below 100 ms. First Mission opens exceeded 100 ms and Signals B lost several frames. Investigate first render, expensive host rerenders and focus/layout work before shipping. The small sample and shared machine are insufficient to rank designs by speed. Reprofile in each real lazy chunk. The separate Timeline data above is for the unmodified production build. There is no 18D production benchmark.

## Reproduce locally

The reviewed #134 head `efe189734767f9606617f824c1680b0a62010999` and development squash `b556f7147ff660eccc83dcca30cb5684486c1e1f` both resolve to tree `aea088ddca96d36a9f1c86d3007cac741d5fcab4`. The two-endpoint diff was empty. The squash parent was `50e5e5342321dc9654a2e421b20e43d3ea60a297`. This study starts from that squash. Preserve the existing #134 tests.

Use Node 24 and the repository lockfile. Run `npm ci` in the checkout if needed. The review run reused an installed tree with the identical lockfile. From the repository root, create a **disposable archive outside any worktree**. The [installer](pr18c-prototype/install.py) rejects a checkout, checks the original entry and patches only the archive. Keep the servers on loopback. Use separate terminals for the two servers and probes.

```sh
base=b556f7147ff660eccc83dcca30cb5684486c1e1f
site=$(mktemp -d)
git archive "$base" src public docs/assets/planner-preview.png '*.html' package*.json tsconfig*.json vite.config.ts | tar -x -C "$site"
ln -s "$PWD/node_modules" "$site/node_modules"
python3 -B docs/design/pr18c-prototype/install.py "$site"
(cd "$site" && node_modules/.bin/tsc -b && node_modules/.bin/vite build && node_modules/.bin/vite preview --host 127.0.0.1 --port 4219 --strictPort)
```

```sh
npm run build
node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort
```

```sh
# Set CHROMIUM to the browser executable if using a system Chromium.
export REVIEW_OUTPUT="$(mktemp -d)"
node docs/design/pr18c-prototype/review.mjs all
node docs/design/pr18c-prototype/baseline.mjs
```

Open `http://127.0.0.1:4219/?host=mission&design=a` and replace `a` with `b`. Use the same query layout for the following fixtures. Reopen or reload to reset. For individual probes use `gallery`, `edges`, `flows`, `controls`, `pan` or `perf` in place of `all`.

| Host | Case | Try |
| --- | --- | --- |
| mission | default or `&case=visits` | Right-click the Duna orbit, use Actions on the destination or pick another target. Try Add stop, Cancel, Apply, Undo. Choose an exact stop occurrence on Mun. |
| signals | default | Open Analysis on compact screens. Try relay 1 on Path and Jool on System. Pan and zoom, then propose a placement in blank space. Cancel the invalid radius. |
| signals | `&case=overlap` or `&case=full` | Choose the second of two markers, cancel a removal or read the disabled fourth-slot reason. |
| signals | `&case=earth` or `&case=phase` | Use the RSS dated curve for Inspect and Copy preview. Phase has no dated shortcut. |
| bodies | `&case=outer` | Compare Noi and Noira. Inspect the long ancestry and copy preview. |
| network | default | Inspect coverage from the Kerbin disk. Compare to the already visible result. |

**Simulation limits.** The disposable [entry](pr18c-prototype/Study.tsx) mounts real workspace components in a reconstructed shell, with local fixtures, existing helpers, local assets and an in-memory planning store. Navigation, pack changes and Plans are outside the study. Only the archive exposes Signals callbacks and focusable body labels. Handoffs and clipboard actions stop at a preview. The shared chooser, undo, focus handling and confirmations are interaction studies. No real file handling, telemetry, in-app switch, deployed entry or synthetic plan in the product. The separate unmodified reference run uses new disposable browser contexts for synthetic planning and Timeline restores. Existing pack data and artwork credits remain in place.

## 18D implementation order and acceptance

1. **UI owner · primitive and contract.** Add a small `src/components/contextActions/` module beside the current controls. Start with a typed host interface, an anchored menu, a compact action sheet, focus return and one owner per open surface. Reuse Material focus and modal primitives, the visual viewport helper and shell tokens. Keep transforms and command enablement in the host. No document-wide contextmenu capture, global action registry, shell import of other workspaces or second planner store. Prove alignment against the existing Timeline as a black-box reference before considering any extraction.
2. **Mission owner · first slice.** In `DeltaVMap.tsx` and `Mission.tsx`, add explicit node targeting, the named selected-object trigger, Set origin, Set destination, Add stop, Insert before and body information. Derive a review of the proposed order, direction, constraints and budget from existing inputs. Confirm once through the current owner. Extend `StopsDialog.tsx` for body choices and repeated occurrences only after stable session keys and replacement invalidation are tested. Keep the unmodified primary route and chooser available.
3. **Signals owner · second slice.** In `SignalOrbitMap.tsx` and `InterplanetaryPlanner.tsx`, opt in only at the standalone boundary. Start with known markers and explicit endpoint or relay review. Keep relay inspection, antenna editing and orbit changes with their existing controls and validators. Preserve authored slots, reversal and active frame. Enable background placement and hop details only after the projection, obstruction and ambiguous hit tests pass. Evaluate dated graph commands independently. Drop redundant commands if the existing path is shorter and context adds no information.
4. **Accessibility and QA owners · release gate.** Exercise both projects, actual touch and keyboard hardware, Firefox and WebKit, zoom, safe areas and a screen reader. Compare the same plots and the six-row Agenda. Profile first open, warm switching and uninterrupted pan with each host independently lazy-loaded. Require the matrix below before replacing any existing path. Keep Bodies, Network and extra Timeline menus outside the first slice.

| Risk | Required regression and owner |
| --- | --- |
| Wrong command after layout or repetition | Component plus browser tests. Delay ResizeObserver through detail closure, open against live geometry, release observer, then induce a real size change. Hold down across reflow, resize before execute, scroll a row, pan then reopen, change filter and delete an event in another tab. Assert one owner, one guide, correct last focus and zero stale commands. Retain all of [timeline-chart](../../e2e/timeline-chart.spec.ts). |
| Route corruption | Mission. Initialize the route explicitly, prove selected nodes and draft, insert before the second occurrence, reorder and cancel removal. Test four stops, invalid routes, return-only, round trip and zero-length legs. Inspect camera, burns, totals, exact plan diff and publications. Test body inspection from an open breakdown. |
| Wrong hop, frame or epoch | Signals. Exercise Path/System, directed and comparison strokes, obstruction, overlapping markers, three slots, unavailable receiver, invalid and fractional coordinates, cancellation, reversal, changed date and paused playback. Check effective antennas, selected hop, raw drafts, camera and proposed UT through re-entry. Keep phase undated. |
| Native collision or unintended persistence | Shell. Leave links, fields, selections, overlays, Plans and legacy close untouched. Before/after compare store identities, publications, missing slices, working record, active pack and URL. Prove modal dismissals consume the click. Preserve the explicit setup in [plan sharing](../../e2e/plan-sharing.spec.ts). No hidden initialization while probing targets. |
| Access or layout loss | UI. Focused Menu and Shift+F10, keyboard traversal, disabled reason, Back, Escape, Tab, touch cancellation, repeated right-click on each edge, unavailable origin, enlarged text, keyboard viewport, reduced motion and screen reader. Keep all commands reachable without hover. |
| Hidden render work | Performance. Assert no command or marker resolution on ordinary drag, no retained observers after unmount, no added eager chunks and no chart height loss. Repeat the matched sample, 500/2,000-event and first-open cases on documented hardware. Keep timing targets advisory. |

**Rollback.** Each adapter must be removable independently. Remove the opt-in trigger and secondary handler together. Unmount its portal, observers and guide. Restore native right-click and leave every primary command, current storage and existing Timeline intact. No data migration or runtime feature flag is necessary.

**Scope for approval.** Approve the interaction contract and the first two workspace slices together. Additional bodies, graph, diagram and lane shortcuts need separate evidence of value. PR 19 retains reviewed mission snapshots, regeneration, distinct checklist occurrences, deployment releases and event-time Signals. Reverse links, including Signals → event creation, need separate scope approval. No 19B commitment, game input, live connection or alarm.

## Validation record

**Existing work.** Both local production projects passed the unchanged 14 chart cases and the corrected plan-sharing case on the first run, 30/30 total, one worker with normal tracing and limits. These include the delayed observer, the first compact click, glyph alignment, a held press, a genuine resize, abandoned pan, stale deletion, duplicate labels, exact UT and three consecutive context clicks. The independent Timeline probe used synthetic restores and measured three densities. The browser suite and reference probe ran on the clean base. The focused unit run passed 227/227 across 11 files.

```sh
npm test -- src/timeline src/components/mapCamera.test.ts src/planning/workingPlanPersistence.test.ts src/planning/planTransport.test.ts src/utils/mission.test.ts src/utils/orderedMission.test.ts src/utils/orbitalRelay.test.ts src/data/bodyLibrary.test.ts --maxWorkers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/timeline-chart.spec.ts e2e/plan-sharing.spec.ts --grep 'timeline-chart.spec.ts|rejects a superseded acceptance' --workers=1
npm run lint
npm run build
git diff --check
```

**Study.** All six probe groups passed locally in separate invocations. Tested 1280 × 720, 1440 × 900, 1920 × 1080, 2560 × 1440, 390 × 844, 412 × 839, 320 × 568, 667 × 375, 768 × 1024 and a 390 × 494 reduced viewport with doubled root text. The 667 and reduced views reached the final action by scrolling. At the measured sizes the popups stayed inside the viewport with no horizontal overflow. Verified focus return, visible button and keyboard activation, disabled reasons, native input and legacy behavior, inside/outside presses and changes to the guide, commands and focus across targets. No observed external requests, storage calls under the installed probes, console errors or page errors in the study walkthroughs.

- Both designs preserved three visits on Cancel, changed Mun positions 1/3 to 1/2 on Apply and restored 1/3 on Undo. Body selection went through the exact orbit chooser.
- Both reversed Kerbin → relay 1 → Duna and undid it, inspected hop 0, added Jool and undid it. The panned and zoomed point preview showed 34.003 Gm. Zero radius disabled Confirm. Cancellation preserved camera and authored relay. Also exercised overlapping markers, antenna access and the fourth-slot guard. RSS inspection preserved UT 19158619.50262127 s.
- A separate 32-step ordinary Signals pan changed the camera with zero action-layer mounts or matching selected-object observer notifications. There is no study pointer-move listener. A drag while picking produced no action. The next context request resolved correctly. This is a bounded path check, with no general frame-rate claim.

**Iteration log.** Early runs found a 320 px obstruction and a lost Escape after secondary input over the heading. Both were fixed and retested. One probe initially read default prevention during dispatch. It now inspects the completed trusted event. Another attempted to reach an orbit covered by a dialog. The corrected probe positively requires the dialog to retain its target, then retargets via exposed Mun and Duna. An incomplete walkthrough initially stopped before the remaining fixture functions had been added. Those cases and the combined flow passed subsequently. Strict archive checking caught a nullable body ID. Initial lint reported one mutable-binding error and one hook dependency warning. After corrections the disposable strict build and full repository lint passed. The gallery and timings preceded the final equivalent width expression and const cleanup. The pan probe ran after that cleanup.

**Limits.** Chromium headless desktop and touch emulation only. Playwright launch found neither `firefox-1572/firefox/firefox` nor `webkit-2388/pw_run.sh` installed. Real touch, hardware keyboards, software keyboard, assistive technology and browser-reserved behavior need device review. Tests cover representative cases. The full cross-product remains untested. History integration, cross-tab guards for new hosts, clipboard permissions, pinch cancellation and the complete 18D matrix remain implementation requirements. No unrelated full browser catalogue or hosted checks.

**Build isolation.** The clean base and `48cede012e054180376062df258e757ab0008da6` study checkpoint used the same locked modules, runtime and build inputs. Later changes are review text and PNGs only. Both strict product builds succeeded. The existing large-chunk warning remained. The disposable study also warns about a static import of the planner it directly mounts. Sorted SHA-256 manifests of all 173 output paths, including dotfiles, matched byte for byte. Manifest digest `6bb3503a9315baad6fc4f7fb08f3be4f35b4e80c91372245bfbc9a0e902fedf6`. The [entry list](../../src/build/cloudflare-entries.json), six HTML pages, headers, robots, sitemap and assets matched with no stamp difference. There is no separate Vite asset manifest in this output. No study module, guide selector, review PNG or fixture route appeared in the product. Repeat in each tree after building with `(cd dist && find . -type f -print0 | sort -z | xargs -0 sha256sum)` and compare the two lists. Verified local Markdown paths, table widths, PNG decoding and whitespace.
