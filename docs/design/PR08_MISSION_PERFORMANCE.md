# PR 08B local performance

The primary baseline is the stabilized `ef99a2d7b0fa20937f63f37c7d3adb58570c9e0e`. The overall PR 08 baseline is merged PR 07 `3258d597fa73f7fe4f4854d22270f96f959a8d1e`. The implementation is the Mission source in the commit that adds this report. All three are local production builds using the lockfile and `VITE_DEPLOY_TARGET=cloudflare`, without preview variables. [Browser observations and asset names](../assets/mission-workspace-review/implementation/performance.json)

## JavaScript bytes

Initial JavaScript is the union of JS requests observed before opening any panel in an empty Stock Mission. Desktop and mobile requested the same files at each revision. Distributed totals include every `.js` file under `dist/assets`. Sizes are summed file by file with Node 24 default gzip and Brotli settings, following the [v1.3.0 method](../V1_3_0_BASELINE.md#performance-observations). These are local byte sizes.

| Build | Initial raw | Initial gzip | Initial Brotli | Distributed raw | Distributed gzip | Distributed Brotli |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| PR07 | 1,059,355 | 331,847 | 279,910 | 1,302,560 | 410,515 | 348,499 |
| Pre-08B | 1,059,644 | 331,901 | 280,193 | 1,302,849 | 410,567 | 348,650 |
| 08B | 1,059,059 | 331,714 | 279,707 | 1,302,484 | 410,492 | 348,384 |

The implementation uses 585 fewer initial raw bytes and 365 fewer distributed raw bytes than the stabilized baseline. Relative to PR 07, it uses 296 fewer initial raw bytes and 76 fewer distributed raw bytes. Vite’s existing warning for a chunk above 500 kB remains on all three builds.

## Interaction timings

Local headless Chromium 156.0.8078.79 on Linux, Node 24.22.3, a two-CPU quota and loopback static serving. The method follows the release’s Chromium context, warm-up and elapsed-time protocol. This run used a static HTTP server resolving the existing HTML entries. Run eight fresh contexts per build and device, discard the first and report the median [minimum–maximum] of seven. Desktop used Playwright Desktop Chrome, 1280 × 720. Mobile used the Pixel 7 preset, 412 × 839. Reduced motion was enabled. There was no throttling.

The driver measures from navigation to the first visible restored map, link activation to the destination workspace, or action through its visible result and two animation frames. The first and repeated Timeline visits and Mission returns all use the same in-app links. Simple runs use Stock Kerbin–Mun round trip at 6,840 m/s. Complex runs use Kerbin → Mun → Minmus low orbit → Mun → Duna and back with 15% reserve, 23,184 m/s. The return action uses the prior tab on the baselines and the direction jump in 08B. Wheel scroll is available on the chronological layout. The pan measurement uses a four-move pointer drag. Interaction figures include automation overhead and exclude physical-device or CDN behavior.

| Operation | Device | PR 07 ms | Stabilized ms | 08B ms |
| --- | --- | ---: | ---: | ---: |
| Startup to visible map | Desktop | 939.7 [817.7–1300.1] | 1272.3 [770.2–1311.7] | 1214.7 [824.0–1275.4] |
| Startup to visible map | Mobile | 1171.2 [839.3–1250.2] | 870.2 [843.7–1280.4] | 1219.4 [850.2–1259.2] |
| First Timeline visit | Desktop | 362.0 [341.2–370.7] | 386.4 [356.0–864.0] | 364.1 [354.0–869.5] |
| First Timeline visit | Mobile | 850.3 [343.6–859.7] | 845.1 [345.7–871.4] | 384.8 [343.2–854.5] |
| First return to Mission | Desktop | 115.1 [110.9–131.6] | 118.0 [104.7–214.1] | 95.3 [75.0–114.2] |
| First return to Mission | Mobile | 146.6 [109.7–182.7] | 137.6 [113.5–163.2] | 138.9 [123.9–148.9] |
| Repeated Timeline visit | Desktop | 61.1 [49.1–63.5] | 69.0 [57.4–101.6] | 60.5 [56.1–71.9] |
| Repeated Timeline visit | Mobile | 61.4 [47.7–66.3] | 52.6 [49.8–110.4] | 57.1 [52.6–62.3] |
| Repeated return to Mission | Desktop | 95.8 [91.5–121.6] | 111.8 [106.5–126.6] | 109.1 [96.6–161.8] |
| Repeated return to Mission | Mobile | 128.6 [105.2–182.3] | 126.5 [115.7–153.9] | 122.3 [111.0–168.1] |
| Short itinerary open | Desktop | 133.7 [126.1–144.1] | 121.7 [112.2–171.5] | 121.2 [110.0–136.5] |
| Short itinerary open | Mobile | 118.4 [108.1–141.0] | 126.6 [112.4–152.9] | 115.7 [89.3–156.8] |
| Short itinerary close | Desktop | 100.0 [97.6–132.4] | 101.1 [99.1–129.6] | 102.0 [99.7–118.8] |
| Short itinerary close | Mobile | 101.0 [100.6–118.0] | 100.8 [100.2–118.0] | 100.5 [98.6–116.0] |
| Long itinerary open | Desktop | 118.3 [95.3–141.5] | 117.1 [99.9–140.2] | 118.8 [110.2–165.8] |
| Long itinerary open | Mobile | 101.5 [81.2–114.3] | 103.2 [92.4–120.8] | 121.7 [111.5–178.2] |
| Reach Return | Desktop | 101.2 [99.0–117.0] | 117.0 [99.3–119.2] | 83.0 [66.1–85.4] |
| Reach Return | Mobile | 100.5 [99.5–117.6] | 118.9 [99.0–133.4] | 83.0 [63.6–99.4] |
| Scroll 300 px | Desktop | — | — | 65.9 [64.2–66.3] |
| Scroll 300 px | Mobile | — | — | 65.9 [63.7–78.2] |
| Long itinerary close | Desktop | 115.7 [99.8–133.2] | 116.3 [99.5–166.3] | 115.9 [99.5–133.4] |
| Long itinerary close | Mobile | 116.0 [99.8–116.8] | 116.0 [99.4–132.9] | 116.6 [100.2–134.9] |
| Map zoom | Desktop | 100.1 [99.9–117.3] | 100.0 [93.2–100.4] | 100.2 [98.5–101.3] |
| Map zoom | Mobile | 100.1 [99.4–118.6] | 100.3 [99.7–124.0] | 99.6 [98.0–116.8] |
| Map pan | Desktop | 97.8 [96.0–145.6] | 100.5 [95.0–113.6] | 96.9 [94.6–116.9] |
| Map pan | Mobile | 112.2 [94.7–126.2] | 111.1 [93.3–128.7] | 95.2 [92.6–115.3] |

Most timing ranges overlap, including startup, opening and closing results, zoom and pan. The direction shortcut and the former tab use different interactions. These observations describe the local runs and establish no general timing improvement.

## Long itinerary and planning state

The desktop panel renders 32 maneuver rows in a 490 px scroller with 1,774 px of content. The mobile panel has a 303 px scroller with 1,571 px of content. The prior presentation mounted four rows from one stage at a time for this route. The close action stays above the scroll region.

One CDP sample per build and device was recorded after issuing garbage collection. Each cell gives closed → open → reclosed values. Counts are browser-wide for the tab, including nodes CDP still tracks after the rail closes. Heap values are MiB. The last snapshot precedes the timed map zoom and pan.

| Build | Device | DOM nodes | JS listeners | Used JS heap |
| --- | --- | ---: | ---: | ---: |
| PR07 | Desktop | 1,080 → 1,082 → 1,135 | 451 → 452 → 464 | 12.79 → 12.86 → 13.48 |
| PR07 | Mobile | 1,084 → 1,079 → 1,139 | 452 → 452 → 465 | 13.01 → 13.05 → 13.62 |
| Pre-08B | Desktop | 1,080 → 1,082 → 1,135 | 451 → 452 → 464 | 12.78 → 12.85 → 13.47 |
| Pre-08B | Mobile | 1,084 → 1,079 → 1,139 | 452 → 452 → 465 | 13.02 → 13.05 → 13.63 |
| 08B | Desktop | 994 → 1,458 → 1,440 | 444 → 465 → 478 | 12.35 → 13.24 → 12.94 |
| 08B | Mobile | 998 → 1,458 → 1,447 | 445 → 465 → 479 | 12.56 → 13.46 → 13.18 |

The complete itinerary mounts more rows than the pager, with roughly 0.9 MiB more heap while open than before opening 08B results. CDP continued tracking more nodes and listeners after closing in this single sample. The itinerary rows unmount on close. These samples do not establish longer-term retention behavior.

In all seven measured contexts per device and revision, the working-plan record and revision were identical before and after the long itinerary and map actions. An IndexedDB call counter observed zero writes to the working record during those actions. The only persisted planning slice was Mission. The restored complex Stock plan also retained its three stops, 15% reserve and total on reload during visual review. Source inspection confirms the route search, reference search, budget and cost classification use planning-input memo dependencies. The local instrumentation counted storage writes and rendered rows, without profiling individual calculation calls or unopened workspace initialization.
