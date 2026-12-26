# PR 12A Signals visual review

The gallery includes the implemented PR 12B workspace and the earlier PR 12A design evidence.

[Design and capability inventory](../../design/PR12_SIGNALS_WORKSPACE.md) · [Reproduction](../../design/pr12-prototype/README.md) · [Observed values](observations.json)

## Science rate and sampled blockage navigation

These local Chromium captures compare identical planner inputs in the `23a34da` production build and the targeted refinement. The Kerbalism fixture uses a custom antenna and produced 510.462 B/s before display rounding. At 320 px the old value occupied two lines and the new 510.46 B/s readout fits on one.

| View | Before | After |
| --- | --- | --- |
| 1920 × 1080 Kerbalism | [Current connection](target-before-science-1920.webp) | [Full-width science rate](target-after-science-1920.webp) |
| 320 × 568 compact Results | [Wrapped science rate](target-before-science-320.webp) | [Single-line science rate](target-after-science-320.webp) |
| 2560 × 1440 Kerbalism | | [Wide Signals workspace](target-after-science-2560.webp) |
| 1920 × 1080 Stock | | [Sampled blockage controls and exact selected result](target-after-blockage-1920.webp) |

## Final layout polish

These matched Chromium captures use the production builds at `65cdc0c` and the final polish. Stock comparisons use Kerbin–Duna at UT 0. RSS uses Earth–Mars at UT 36678896.125.

| View | Before | After |
| --- | --- | --- |
| 1440 × 900 desktop | [Timeline](final-timeline-1440.webp) · [Enter date](final-enter-date-1440.webp) | [Timeline](polish-timeline-1440.webp) · [Enter date](polish-date-1440.webp) |
| 1920 × 1080 desktop | [Timeline](polish-before-timeline-1920.webp) | [Timeline](polish-timeline-1920.webp) |
| 2560 × 1440 RSS | [Timeline and orbital map](final-wide-rss-2560.webp) | [Timeline and orbital map](polish-wide-rss-2560.webp) |
| 390 × 844 phone | [Analysis](final-mobile-analysis-390.webp) · [Enter date](final-mobile-enter-date-390.webp) | [Analysis](polish-mobile-analysis-390.webp) · [Enter date](polish-mobile-date-390.webp) |

| Scenario | Polished workspace |
| --- | --- |
| Analysis plots | [Signal over time at 1440 × 900](polish-time-plot-1440.webp) · [Possible signal range and readouts at 1280 × 720](polish-range-1280.webp) |
| Outer window and active routes | [Window choices](polish-outer-window-1440.webp) · [Active relay when Laythe blocks the direct link](polish-relay-selected-1440.webp) · [Three collapsed relay editors with a direct active link](polish-collapsed-relays-1440.webp) |
| No connection | [Blocked by Kerbol](polish-blocked-1440.webp) · [Sarnus out of range at 1024 × 768](polish-opm-1024.webp) |
| Compact layouts | [320 × 568 timeline](polish-timeline-320.webp) · [320 × 390 keyboard-sized date entry](polish-keyboard-320.webp) · [667 × 375 landscape](polish-landscape-667.webp) |

[Timeline measurements](polish-timeline-measurements.json) · [Plot dimensions and observed values](polish-observations.json)

## Date-first refinement before final polish

Local production captures from Chromium. The dated Stock comparison starts at UT 0. The earlier capture below used the saved hypothetical alignment, which remains available for compatibility.

| Scenario | Final workspace |
| --- | --- |
| Stock Kerbin–Duna at 1440 × 900 | [Timeline](final-timeline-1440.webp) · [Enter date](final-enter-date-1440.webp) |
| Plot sizing at 1440 × 900 | [Signal over time](final-time-plot-1440.webp) · [Possible signal range](final-possible-plot-1440.webp) |
| Jool → Duna → Kerbin | [Outer-planet window choices](final-outer-window-1440.webp) · [Relay chain selected when Laythe blocks the direct link](final-relay-selected-1440.webp) |
| Three configured relays | [Collapsed Setup with the direct connection selected](final-collapsed-relays-1440.webp) · [Expanded relay editor](final-expanded-relay-1440.webp) |
| Unavailable signals | [Kerbol blocks Kerbin–Duna](final-blocked-1440.webp) · [OPM Sarnus is out of range](final-opm-1024.webp) |
| RSS at 2560 × 1440 | [Wide Earth–Mars map and dated plot](final-wide-rss-2560.webp) |
| Compact 390 × 844 | [Analysis](final-mobile-analysis-390.webp) · [Enter date](final-mobile-enter-date-390.webp) · [Setup](final-mobile-setup-390.webp) · [Results](final-mobile-results-390.webp) |
| Short landscape | [667 × 375](final-landscape-667.webp) |

[Recorded measurements](final-refinement-observations.json) · [Date-first capture script](https://github.com/AntonioToni/ksp-deltav/blob/65cdc0cba4358aa500822a3f5bc4db52ff6bd00c/docs/design/pr12-production-review.mjs)

## Initial PR 12B implementation

These are Chromium captures from a local production build of PR 12B. The PR 12A images below document the isolated design review. The shipped workspace shows validated body-based links and existing manual geometry.

| Approved prototype | Implemented workspace |
| --- | --- |
| [![Stock Kerbin–Duna PR 12A review](orbital-after-1440.webp)](orbital-after-1440.webp) | [![Stock Kerbin–Duna PR 12B local build](production-direct-1440.webp)](production-direct-1440.webp) |

| Scenario | Implemented layout |
| --- | --- |
| Desktop ordered chain | [1280 × 720](production-chain-1280.webp). Setup edits the same authored relay order used by the map and Results. |
| Blocked direct link | [1440 × 900](production-blocked-1440.webp). Kerbol blocks the selected link. The sampled range-only result appears separately. |
| Kerbalism | [1920 × 1080](production-kerbalism-1920.webp). Raw signal, efficiency and science rate with the selected sweep. |
| OPM System scope | [1024 × 768](production-opm-system-1024.webp). An out-of-range Sarnus link and neutral 0% sampled potential. |
| RSS date inspection | [2560 × 1440](production-rss-2560.webp). Full-width map and shared date cursor. [Expanded precision controls](production-rss-precision-2560.webp). |
| Compact views | [Analysis](production-mobile-analysis-390.webp), [Setup](production-mobile-setup-390.webp) and [Results](production-mobile-results-390.webp) at 390 × 844. |
| Short landscape | [667 × 375](production-landscape-667.webp). The map and both navigation levels fit, with the time and graph controls available by scrolling Analysis. |

[Recorded values and viewport observations](production-observations.json) · [Initial capture script](https://github.com/AntonioToni/ksp-deltav/blob/499b3e4f3fe07e9f2c47d52cb49c434c79705252/docs/design/pr12-production-review.mjs)

## Final PR 12A interactive orbital relay review

The same Stock Kerbin–Duna path and antenna settings are shown at 1440 × 900. The refinement puts placement and inspection time by the map, widens the selected sweep and clarifies the difference between range-only suitability and a selected link.

| Previous map-first design | Interactive relay refinement |
| --- | --- |
| [![Previous map-first Signals layout](orbital-before-1440.webp)](orbital-before-1440.webp) | [![Map-first layout with Place relay and visible time controls](orbital-after-1440.webp)](orbital-after-1440.webp) |

| Scenario | Review evidence |
| --- | --- |
| Stock two-relay path | [1920 × 1080](orbital-chain-1920.webp). One relay between Kerbin and Duna's orbital distances and another farther out, with authored order, a selected orbit and geometrical hop separations. Radio outputs for those hops are marked unvalidated. |
| Kerbol blockage | [1440 × 900](orbital-blocked-1440.webp). Existing circular-reference calculation marks the selected link blocked and reports 0%. The range-only summary is visually secondary. |
| Outside the review boundary | [1920 × 1080](orbital-boundary-1920.webp). A candidate outside the derived stellar region cannot be confirmed. |
| RSS | [2560 × 1440](orbital-rss-2560.webp). Earth–Mars at a selected UT, a placed orbital relay and a full-width body comparison plot. |
| OPM out of range | [1024 × 768](orbital-opm-1024.webp). The full separation fits and the sampled best of 0% has neutral styling. |
| Hierarchical orbit | [768 × 1024](orbital-local-limit-768.webp). Kerbin–Mun retains its existing analysis and explains why local free-space placement is unavailable in this review. |
| Synthetic read-only observation | [1920 × 1080](orbital-synthetic-1920.webp). Review the explicit UT copy while synthetic positions remain labeled and radio metrics unavailable. |
| Compact placement | [390 × 844 phone](orbital-touch-390.webp), [320 × 390 keyboard-sized viewport](orbital-keyboard-320.webp) and [667 × 375 landscape](orbital-landscape-667.webp). Confirm or cancel a preview, access precise inputs and return to the map. |

[Recorded values and propagation checks](orbital-observations.json) · [Prototype reproduction](../../design/pr12-prototype/README.md)

## Previous map-first review

The left and right panels keep configuration and results within reach while the central analysis scrolls. The same planet, antenna and radio inputs are used within each comparison. The first prototype frames show the default entry before opening its inspection disclosure.

[Design and capability inventory](../../design/PR12_SIGNALS_WORKSPACE.md) · [Prototype reproduction](../../design/pr12-prototype/README.md) · [Map-first measurements](map-observations.json)

| Scenario | First PR 12A prototype | Refined PR 12A prototype |
| --- | --- | --- |
| 1440 × 900 · Stock Kerbin–Duna | [![Graph-first Stock analysis](first-prototype-1440.webp)](first-prototype-1440.webp) | [![Orbital map first with Stock results](map-first-1440.webp)](map-first-1440.webp) |
| 1920 × 1080 · Kerbalism and DSN | [![Graph-first Kerbalism analysis](first-prototype-1920.webp)](first-prototype-1920.webp) | [![Orbital map, selected sweep and Kerbalism rates](map-first-1920.webp)](map-first-1920.webp) |

| Viewport | Refined design evidence |
| --- | --- |
| 1440 × 900 | [Kerbol blocks the circular-reference Kerbin–Duna link](map-blocked-1440.webp). The map labels the modeled blocker. Results report 0% at that position alongside the independent range summary. |
| 1280 × 720 | [Best available](map-best-1280.webp) selects the stronger direct connection. [Forced relay path](map-forced-1280.webp) makes the same ordered chain primary. The chart and longer results scroll within their regions. |
| 2560 × 1440 | [RSS date-based inspection](map-rss-2560.webp). The visible map, graph cursor and distance share the selected UT. |
| 1024 × 768 | [Wider OPM system with an out-of-range Sarnus link](map-opm-1024.webp). Background marks recede behind endpoints and path. |
| 768 × 1024 | [Focused Kerbin–Mun](map-mun-768.webp). The local moon orbit stays in frame and the model reports local visibility unknown. |
| 430 × 932 | [Manual-distance Results](map-manual-430.webp). The estimate keeps the entered separation and qualifies visibility. |
| 390 × 844 | [Compact Analysis](map-compact-390.webp). The map fits before the graph and has reachable touch camera buttons. |
| 320 × 568 | [Incomplete distance](map-invalid-320.webp). The diagnostic replaces stale signal values. |
| 667 × 375 | [Short landscape Analysis](map-landscape-667.webp). The map and navigation are visible and the controls below remain reachable by scrolling. |

## First PR 12A prototype archive

### Matched Stock comparison against the existing application

Desktop 1440 × 900. Stock CommNet, Kerbin transmitter, Duna receiver, RA-100 at each end, orbital alignment at 0°.

| Existing Signals | Proposed Signals |
| --- | --- |
| [![Existing two-column layout for Kerbin and Duna](before-1440.webp)](before-1440.webp) | [![Proposed Setup, Analysis and Results for Kerbin and Duna](direct-1440.webp)](direct-1440.webp) |

### Desktop

| Viewport | Capture and review point |
| --- | --- |
| 1280 × 720 | [Forced multi-hop chain](forced-1280.webp). Ordered relays on the left, range plot and alignment in the center, sampled strengths and hop disclosures on the right. |
| 1920 × 1080 | [Kerbalism selected positions](kerbalism-1920.webp). Real orbital projection and sweep, with raw signal, efficiency and science rate beside the sampled range. |
| 2560 × 1440 | [RSS date inspection](rss-date-2560.webp). Existing calendar and UT controls within the analysis stack. |

### Tablet and compact

| Viewport | Capture and review point |
| --- | --- |
| 1024 × 768 | [Out-of-range selected link](out-of-range-1024.webp). Modeled selected-position status remains distinct from potential sampled performance. |
| 768 × 1024 | [OPM Advanced Setup](opm-advanced-768.webp). Existing orbital override fields and custom antenna settings fit the exclusive Setup view. |
| 430 × 932 | [Manual distance Results](manual-430.webp). The status discloses unknown visibility. |
| 390 × 844 | [Ordered relays in Setup](relay-setup-390.webp). The same view restores its scroll after inspecting Results. |
| 320 × 568 | [Incomplete distance Results](invalid-320.webp). The missing input is visible and stale signal is absent. |
| 667 × 375 | [Short landscape Analysis](analysis-landscape-667.webp). Local view buttons and global navigation remain reachable while the chart scrolls. |
