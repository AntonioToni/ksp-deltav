# PR 12A Signals visual review

These captures use real planner data from the verified development baseline and the isolated review layout. The ordinary app and Cloudflare preview use the current Signals presentation.

[Design and capability inventory](../../design/PR12_SIGNALS_WORKSPACE.md) · [Reproduction](../../design/pr12-prototype/README.md) · [Observed values](observations.json)

## Map-first review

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
