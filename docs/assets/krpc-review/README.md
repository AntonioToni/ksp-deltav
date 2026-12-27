# Local diagnostics in Chromium

These screenshots use the **synthetic Stock service** with the released kRPC 0.9.0 core on port 50011. All names, states and orbits come from the fixture. They contain no KSP save or real-game measurements.

| View | What to check |
| --- | --- |
| [Version selection](version.png) | Protocol 3 selected, no connection until Connect |
| [Inventory](inventory.png) | 17 bodies, 200 simulated vessels, 25 rows per page, independent selection and tracking |
| [Three orbits](orbits.png) | Duplicate names, three parents, reference altitude, inclination and frame residuals |
| [390 pixels](compact.png) and [320 pixels](narrow.png) | Stacked controls, summaries and readable units |
| [Stopped mixed run](completed.png) | Separate primary and background results, aggregate copy |
| [Temporal rejection](skew.png) | A forced four-second UT span simulates high warp. No orbit survives the rejection. The connection stays open. |
| [Version mismatch](mismatch.png) | A protocol 2 client attempts a protocol 3 server once. Switching requires a new action. |
| [Disconnect](disconnect.png) | Cleared inventory, measurements and session |

Follow the [released-core setup](../../design/PR14_DIRECT_KRPC_PROVIDER.md#released-core-fixture), then run these commands from `research/krpc` to refresh the images. Both scripts check each version and capture only the protocol 3 server runs.

```sh
node direct/fixture/check.mjs --screenshots
node direct/fixture/security.mjs --screenshots
```
