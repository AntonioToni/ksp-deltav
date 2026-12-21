# PR 12A Signals visual review

These captures use real planner data from the verified development baseline and the isolated review layout. The ordinary app and Cloudflare preview use the current Signals presentation.

[Design and capability inventory](../../design/PR12_SIGNALS_WORKSPACE.md) · [Reproduction](../../design/pr12-prototype/README.md) · [Observed values](observations.json)

## Matched Stock comparison

Desktop 1440 × 900. Stock CommNet, Kerbin transmitter, Duna receiver, RA-100 at each end, orbital alignment at 0°.

| Existing Signals | Proposed Signals |
| --- | --- |
| [![Existing two-column layout for Kerbin and Duna](before-1440.webp)](before-1440.webp) | [![Proposed Setup, Analysis and Results for Kerbin and Duna](direct-1440.webp)](direct-1440.webp) |

## Desktop

| Viewport | Capture and review point |
| --- | --- |
| 1280 × 720 | [Forced multi-hop chain](forced-1280.webp). Ordered relays on the left, range plot and alignment in the center, sampled strengths and hop disclosures on the right. |
| 1920 × 1080 | [Kerbalism selected positions](kerbalism-1920.webp). Real orbital projection and sweep, with raw signal, efficiency and science rate beside the sampled range. |
| 2560 × 1440 | [RSS date inspection](rss-date-2560.webp). Existing calendar and UT controls within the analysis stack. |

## Tablet and compact

| Viewport | Capture and review point |
| --- | --- |
| 1024 × 768 | [Out-of-range selected link](out-of-range-1024.webp). Modeled selected-position status remains distinct from potential sampled performance. |
| 768 × 1024 | [OPM Advanced Setup](opm-advanced-768.webp). Existing orbital override fields and custom antenna settings fit the exclusive Setup view. |
| 430 × 932 | [Manual distance Results](manual-430.webp). The status discloses unknown visibility. |
| 390 × 844 | [Ordered relays in Setup](relay-setup-390.webp). The same view restores its scroll after inspecting Results. |
| 320 × 568 | [Incomplete distance Results](invalid-320.webp). The missing input is visible and stale signal is absent. |
| 667 × 375 | [Short landscape Analysis](analysis-landscape-667.webp). Local view buttons and global navigation remain reachable while the chart scrolls. |
