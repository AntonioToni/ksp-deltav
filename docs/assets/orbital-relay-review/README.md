# PR 13 production review

Local production captures from Chromium. The Stock route begins with Kerbin and Duna. The Kerbalism mixed chain adds orbital relays at 17 Gm and 45 Gm and a body relay at Moho. Dashed relay tracks and enlarged markers share the existing uniform top-down projection.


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
