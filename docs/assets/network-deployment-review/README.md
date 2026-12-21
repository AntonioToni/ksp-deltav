# PR 09A visual review

Captured in Chromium using the existing planner's components, state and calculations. These are isolated local prototype captures. The ordinary Cloudflare preview will display the existing workspace.

[Design review](../../design/PR09_NETWORK_DEPLOYMENT_WORKSPACE.md) · [Prototype instructions](../../design/pr09-prototype/README.md) · [Recorded values](observations.json)

## Matched desktop comparison

Stock Kerbin, four relays, a 600 km circular target, Stock CommNet, HG-5 relays and a Communotron 16 surface client. The displayed calculations agree at 1440 × 900.

| Existing planner | Proposed workspace, Deployment closed |
| --- | --- |
| [![Existing Network tab with the readout above the relay diagram](existing-1440.webp)](existing-1440.webp) | [![Separate Setup and Results with the Network diagram centered](stock-1440.webp)](stock-1440.webp) |

## Wider and shorter desktops

| View | What to inspect |
| --- | --- |
| [1280 × 720 · Deployment open](deployment-1280.webp) | The center has scrolled to Deployment. Setup and Network Results remain available. Release instructions sit beneath the first readouts. |
| [1920 × 1080 · Advanced Setup and Kerbalism](kerbalism-1920.webp) | Stock Kerbin using Probes Before Crew + Kerbalism with a four-antenna relay array. The results show real science rates. |

## Compact views

| View | What to inspect |
| --- | --- |
| [390 × 844 · Network](network-390.webp) | Full-width relay geometry, visible view actions and a persistent local coverage readout. |
| [390 × 844 · Results](results-390.webp) | The active full-width surface shows the same four-relay plan as the matched desktop comparison. |
| [390 × 844 · Deployment](deployment-390.webp) | Carrier geometry, limitations, and the first release timing values on one scrolling surface. |
| [320 × 568 · Manual body inputs](custom-320.webp) | Imported Haven example pack. Missing physical data is left for manual entry. The prototype run verified that the incomplete plan has no release schedule. |
| [667 × 375 · Short landscape](landscape-667.webp) | Relay geometry and its legend share the same row above the two navigation strips. |
| [768 × 1024 · OPM tablet](opm-tablet-768.webp) | Body data for Tekto displays its reviewed preset inside Setup. A resize check also exercised the open desktop side panels at 1024 × 768. |

## Combined desktop refinement

All three matched comparisons use four Stock Kerbin relays at 600 km with the same radio and antenna selections. The original 1440 × 900 prototype capture is retained from the first review.

| Viewport | Comparison |
| --- | --- |
| 1440 × 900 | [Original prototype](stock-1440.webp) · [Refined stack, both diagrams open](combined-stacked-1440.webp) |
| 1920 × 1080 | [Top-aligned stack](combined-stacked-1920.webp) · [Side by side](combined-beside-1920.webp) |
| 2560 × 1440 | [Recommended wide layout](combined-beside-2560.webp) |
| 1280 × 720 | [Deployment open and center independently scrolled](combined-short-1280.webp) |
| 1920 × 1080 | [Advanced and Kerbalism results with a four-antenna array](combined-kerbalism-1920.webp) |
| 1440 × 900 | [Deployment collapsed](combined-collapsed-1440.webp) |
| 390 × 844 | [Compact Deployment with persistent coverage and view navigation](combined-mobile-390.webp) |

[Measured center dimensions and planner values](combined-observations.json). The other images above preserve the original review evidence.

## Final stacked refinement

The matched 1440 × 900 comparison uses Stock Kerbin, four HG-5 relays and a 600 km circular target in both prototypes. The before image was captured at commit [`6faeccd`](https://github.com/AntonioToni/ksp-deltav/commit/6faeccdc22dd51baa97959b019aa68aa2d7590f8). Earlier comparisons above are retained as review history.

| View | Capture |
| --- | --- |
| 1440 × 900 | [Before](combined-stacked-1440.webp) · [Final aligned cards](final-1440.webp) |
| 1920 × 1080 | [Stack with larger diagrams](final-1920.webp) |
| 2560 × 1440 | [Wide desktop with bounded card width](final-2560.webp) |
| 1280 × 720 | [Center scrolled to Deployment](final-1280.webp) |
| Advanced | [Probes Before Crew + Kerbalism and a four-antenna array](final-kerbalism.webp) |
| Blocked carrier | [Visible feasibility warning with timing and burns withheld](final-blocked.webp) |
| Expanded details | [Orbital values and ordered release instructions](final-details.webp) |
| 390 × 844 phone | [Deployment view with compact navigation](final-mobile-390.webp) |

With both side panels open, the Relay geometry and Deployment SVGs grow from about **212 and 246 px** tall at 1440 × 900 to **257 and 298 px** at 1920 × 1080 and **347 and 403 px** at 2560 × 1440. Both cards share the same width, capped at 1280 px, and the gap is 16 px at each desktop size.

[Measured layout and calculation values](final-observations.json)

## Implemented workspace

These images show the production implementation built and served locally with real planner data. The normal desktop comparison uses the same Stock Kerbin scenario as the approved prototype.

| View | Implementation |
| --- | --- |
| 1440 × 900 | [Final desktop](implemented-desktop.webp) · [Approved prototype](final-1440.webp) |
| 1920 × 1080 | [Larger diagrams](implemented-large.webp) · [Full-width Deployment details](implemented-details.webp) |
| 1280 × 720 | [Independent central scrolling](implemented-short.webp) |
| Advanced | [Probes Before Crew + Kerbalism and a four-antenna array](implemented-kerbalism.webp) |
| Blocked carrier | [Visible warning with timing and burns withheld](implemented-blocked.webp) |
| 390 × 844 phone | [Network](implemented-mobile-network.webp) · [Setup](implemented-mobile-setup.webp) · [Results](implemented-mobile-results.webp) · [Deployment](implemented-mobile-deployment.webp) · [Expanded details](implemented-mobile-details.webp) |

[Baseline and implementation parity observations](implementation-parity.json) · [How to reproduce](../../design/pr09-prototype/README.md#implementation-evidence)

## Body data refinement

Stock Kerbin with four HG-5 relays at 600 km. The dedicated Body data view shows the effective calculation parameters, preset provenance and field help. The selected body keeps its small portrait in the selector.

- [Desktop Basic](implemented-body-basic.webp)
- [Desktop Advanced](implemented-body-advanced.webp)
- [Compact mobile Body data](implemented-body-mobile.webp)
