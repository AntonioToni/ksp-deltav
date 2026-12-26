# PR 13 production review

Local production captures from Chromium. The Stock route begins with Kerbin and Duna. The Kerbalism mixed chain adds orbital relays at 17 Gm and 45 Gm and a body relay at Moho. Dashed relay tracks and enlarged markers share the existing uniform top-down projection.


## Direct constellation placement

Local production-build captures from desktop and emulated mobile Chromium. The matched desktop fixture uses Jool with RA-100, Kerbin with DSN level 3, Kerbalism and a full Jool time window. Three new RA-100 relays share a 45 Gm orbit anchored at −120° at UT 0.

| Scenario | Capture |
| --- | --- |
| Available-slot count and shared antenna | [Initial placement at 1920 × 1080](placement-count-menu-1920.webp) |
| Preview a complete orbit | [Two relays at 180°, 1920 × 1080](placement-pair-preview-1920.webp) · [Three relays at 120°, 2560 × 1440](placement-triple-preview-2560.webp) |
| Confirm and propagate | [UT 0, 2560 × 1440](placement-triple-confirmed-2560.webp) · [UT 1,650,000, relay 2 active](placement-triple-later-2560.webp) |
| Direct-link Results, matched date and viewport | [Before at `d9babb1`](polish-direct-long-1920.webp) · [Compact observed ranges at 1920 × 1080](placement-direct-results-1920.webp) |
| Network Results and alignment analysis | [Active hops · 1/3 relays](placement-triple-later-2560.webp) · [Selected alignment and its observed range](placement-alignment-range-2560.webp) |
| Individual edit | [1366 × 768 desktop](placement-edit-1366.webp) · [667 × 375 landscape](placement-landscape-edit-667.webp) |
| Compact placement and Results | [390 × 844 preview](placement-mobile-preview-390.webp) · [320 × 568 controls](placement-mobile-fields-320.webp) · [320 × 568 Results](placement-mobile-results-320.webp) |

At UT 1,650,000 the relayed plan reports 32.89% modeled strength, 0.84% weakest-hop efficiency and 6.06 kB/s. The same direct link is blocked by Kerbol and reports 0%. Preview markers and the dashed track show proposed positions. The link and Results continue to describe the committed plan until confirmation.

## Shared graph and constellation review

Local production-build captures in Chromium. The matched 1920 × 1080 graph captures use Kerbalism, Jool with RA-100, Kerbin with DSN level 3, the same full Jool window and exact UT 1,650,000. The network adds three RA-100 relays at 45 Gm. The spacing preview starts at −120°, 25° and 100° at UT 0, and confirmation keeps relay 1 fixed and sets the other phases to 0° and 120°.

| Scenario | Capture |
| --- | --- |
| Direct-only graph | [Kerbol interruption, 0% at the inspected date](polish-direct-long-1920.webp) |
| The same date with an automatic network | [Active signal and efficiency with three collapsed relay editors](polish-network-long-1920.webp) |
| Optional direct trace | [1920 × 1080](polish-network-comparison-1920.webp) · [2560 × 1440](polish-network-comparison-2560.webp) |
| Sampled network alignment range | [Observed minima and maxima](polish-network-range-2560.webp) |
| Relay spacing and editing | [120° preview with one editor open](polish-spacing-preview-1920.webp) · [Confirmed constellation and reciprocal-link inspection](polish-directional-inspection-2560.webp) |
| Compact Results | [390 × 844, an active orbital relay](polish-mobile-results-390.webp) |
| Legacy short-landscape menu | [Circular reference option at 667 × 375](polish-landscape-legacy-menu-667.webp) |

At UT 1,650,000 the network selects one relay out of three. It reports 32.89% modeled strength, 0.84% weakest-hop efficiency and 6.06 kB/s. The independent direct calculation stays blocked in both cases. The sampled envelope summarizes only verified dates from the current window.

## Final automatic network refinement

Local captures from the finished production build. The Kerbalism fixture uses Jool with RA-100, Kerbin with DSN level 3 and three RA-100 relays in 45 Gm Kerbol-centered orbits at −120°, 0° and 120° at UT 0. No relay placement or classification in these captures is simulated by the review harness.

| Scenario | Capture |
| --- | --- |
| Contextual confirmation at 1440 × 900 | [Before at `dc44ba9`](stock-preview.webp) · [Confirm relay in the map toolbar](network-confirm-desktop.webp) |
| Contextual confirmation at 390 × 844 | [Before at `dc44ba9`](mobile-preview.webp) · [Compact preview and actions](network-confirm-mobile.webp) |
| Evenly spaced relays at 2560 × 1440, UT 0 | [Direct route remains active](network-constellation-2560.webp) · [All links with relay 1 → relay 3 selected](network-all-links-2560.webp) |
| UT 1,650,000 at 1920 × 1080 | [One-year graph](network-kerbol-year-1920.webp) · [Full Jool orbit graph](network-kerbol-outer-1920.webp) |
| Complete outage at 1280 × 720 | [Both endpoints switched to HG-5](network-outage-1280.webp) |
| Compact Results at 390 × 844 | [Stock Kerbin → 17 Gm relay → Duna](network-results-mobile.webp) |

At UT 1,650,000, Kerbol blocks the direct connection in both windows. The selected path uses only relay 2 and delivers 32.89% modeled strength, 0.84% weakest-hop efficiency and 6.06 kB/s. The graph's active-signal and efficiency curves share the routing result used at inspection. The viewport check also covered 320 × 568 and 667 × 375.

## Initial PR 13 implementation


| Scenario | Capture |
| --- | --- |
| Stock body-only Signals | [Kerbin–Duna](body-only.webp) |
| Create a relay | [Proposed position, track and confirmation](stock-preview.webp) |
| Three mixed relays with a blocked hop | [Setup and inspected route](mixed-route.webp) |
| Independent relay motion | [Later inspection of the same route](mixed-route-later.webp) |
| Wide desktop | [Mixed chain at 2560 × 1440](mixed-route-wide.webp) |
| Compact placement | [Invalid radius](mobile-invalid.webp) · [Valid preview](mobile-preview.webp) |
| Other frames | [RSS placement preview](rss-preview.webp) · [Kcalbeloh body link with unavailable placement](kcal-frame.webp) |

[Implementation record and bounds](../../design/PR13_ORBITAL_RELAY_PLANNING.md)
