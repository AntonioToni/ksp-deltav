# Local kRPC diagnostics in Chromium

Every image shows the **synthetic service** on port 50011 with the released
0.9.0 core. Names, orbits, settings, approval and timing are generated locally.
No save or in-game capture is included. The fixture permits larger stress
groups. The game caps stay at 10 detailed or coherent and 50 background.

## Hybrid workflow

The combined fixture uses 50 synthetic Duna craft. The forced 0.24 s
interval is a boundary test. Use the [matched measurements](../../design/PR14_KRPC_BENCHMARKS.md)
for advancing-time comparisons. The earlier screenshots below retain
the controls and layout of their original runs.

| Local view | Evidence |
| --- | --- |
| [Clock and Path](hybrid-path.png) | Seven checked calls. Kerbin and Duna use calculated positions in the Sun frame. |
| [System and history](hybrid-system.png) | Manual UT, all 65 bodies and a sampled window with zero movement RPCs. At this scale the local systems overlap. Select a centre and zoom for local detail. |
| [Compact System](hybrid-compact.png) | The same view in a 390 px viewport after switching back to Follow primary. |
| [Scoped coherent](hybrid-coherent.png) | One Duna orbiter and three checked bodies, plus a separate 18-call validation. |
| [Timing comparison](hybrid-timing.png) | Separate validation and primary aggregates with the phase panel open. No vectors after Stop. |
| [Background](hybrid-markers.png) | Ten explicitly tracked display markers. |
| [Full measurement withheld](hybrid-full.png) | Identical forced span, one selected craft and the complete 65-body control. The uncertainty guard rejects the sample. |
| [Compatibility stop](hybrid-mismatch.png) | An inconsistent Kcalbeloh semimajor axis and period stop discovery before vessel enumeration. |

## First connection to the combined fixture

| View | What to check |
| --- | --- |
| [Detected configuration](combined.png) | OPM and Kcalbeloh, wormholes on, DistanceFactor 0.1, 65 bodies and 50 craft. Inventory only. |
| [Paged inventory](combined-inventory.png) | Two chosen craft across pages and 50 independently tracked. |
| [390 pixels](combined-compact.png) and [320 pixels](combined-narrow.png) | Group controls, paging and keyboard focus with a long profile name. |
| [Unsupported epoch](unverified.png) and [320 pixels](unverified-epoch-compact.png) | Connection closed before vessel enumeration. The public field, difference and next action survive until reset. |
| [Inconsistent period](unverified-distance-compact.png) | Changing only the semimajor axis by a factor of ten leaves a conflicting measured period. |
| [Incomplete pair](unverified-partial-compact.png) | One wormhole is missing. Both reviewed counts and the missing ID are shown. |
| [Anonymous alias](unverified-alias-compact.png) | The report omits the unknown string and identifies the missing reviewed body. |
| [Moving Efil orbiter](combined-orbit.png) | A 100 km, 30° local orbit compared with a separately translated root-frame measurement. |
| [Coherent timing](combined-performance.png) | Per-phase timing, peak concurrency, age and availability with one selected craft and advancing time. |
| [Spatial uncertainty](combined-withheld.png) | A forced 0.24 s bracket exceeds the spatial cap even below the one-second limit. |

## Stock and failure controls

| View | What to check |
| --- | --- |
| [Version selection](version.png) | Protocol 3 selected, no connection until Connect. |
| [Inventory](inventory.png) | 17 bodies, 200 simulated vessels, 25 rows per page. |
| [Three orbits](orbits.png) | Duplicate names, three parents, reference altitude, inclination and frame residuals. |
| [390 pixels](compact.png) and [320 pixels](narrow.png) | Stacked controls, summaries and readable units. |
| [Stopped mixed run](completed.png) | Separate primary and background results, aggregate copy. |
| [Fixed skew](skew.png) | A forced four-second bracket. No orbit survives the rejection. |
| [Withheld at 100×](warp-withheld.png) and [recovered at 1×](warp-recovered.png) | Quantized game time and an injected stall. The connection stays open and previous rejections remain counted. |
| [Version mismatch](mismatch.png) | A protocol 2 client attempts a protocol 3 server once. Switching requires a new action. |
| [Disconnect](disconnect.png) | Cleared inventory, measurements and session. |

Follow the [released-core setup](../../design/PR14_DIRECT_KRPC_PROVIDER.md#released-core-fixture).
Run the following from `research/krpc`, one script at a time. Each exercises
both protocols and captures only the protocol 3 server runs.

```sh
node direct/fixture/hybrid.mjs --screenshots
node direct/fixture/compatibility.mjs --screenshots
node direct/fixture/time.mjs --screenshots
node direct/fixture/check.mjs --screenshots
node direct/fixture/security.mjs --screenshots
```
