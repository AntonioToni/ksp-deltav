# PR 16B · Body Library

The Body Library implements the searchable hierarchy from [the approved Option A study](https://github.com/AntonioToni/ksp-deltav/blob/1134b1c7f15146e292906e78cfe0fb061ffac995/docs/design/PR16_BODY_LIBRARY.md). These local captures show the running planner. The two before images use [the development base](https://github.com/AntonioToni/ksp-deltav/tree/1560ed7d9b693be963251212821fd2eac2901259). See the [player guide](../USER_GUIDE.md#looking-up-a-body) and [portrait credits, terms and unresolved rights](../ARTWORK.md).

## Open a full-size view

| Task | Phone | Desktop |
| --- | --- | --- |
| Compare the original Duna page | [Before](../assets/body-library-16b/before-390.png) | [Before](../assets/body-library-16b/before-1440.png) |
| Look up Duna | [Duna](../assets/body-library-16b/duna-phone.png) | [Duna and hierarchy](../assets/body-library-16b/duna-desktop.png) |
| Follow the moon and check its orbit | [Ike](../assets/body-library-16b/ike-phone.png) | [Period source](../assets/body-library-16b/ike-sources.png) |
| Search OPM + Kcalbeloh | [Two hits](../assets/body-library-16b/noi-results.png) · [Noira](../assets/body-library-16b/noira-phone.png) | [Paths and reference](../assets/body-library-16b/noira.png) |
| Inspect Duna in Signals | [Sheet](../assets/body-library-16b/sheet.png) | [Popover](../assets/body-library-16b/popover.png) |
| Visit Ike and return to Signals | [Full](../assets/body-library-16b/full-phone.png) · [Return](../assets/body-library-16b/restored-phone.png) | [Full](../assets/body-library-16b/full-desktop.png) · [Return](../assets/body-library-16b/restored.png) |

Also see [the Network override](../assets/body-library-16b/override.png), [Haven with missing data](../assets/body-library-16b/missing.png), [duplicate names](../assets/body-library-16b/twins.png), [large text](../assets/body-library-16b/type200.png) and [short landscape](../assets/body-library-16b/landscape.png).

## What to try

1. Open **Bodies**. Expand **Duna**, choose **Ike** and open **Orbital sources**. The orbit is around Duna. Its axis measures 3,200 km from Duna’s center. The period is about 65,517.862 seconds or 3.033 Kerbin days. The local radius is 130 km, with a genuine 0 km air height.
2. In **Signals**, set Duna as receiver. Open **Body information for Duna** at the map legend, then **View full body details** and **Ike**. Back returns to Duna. **Return to Signals** exits from either record. Verify the camera and date remain as you left them. Playback stays paused.
3. In a disposable plan choose OPM + Kcalbeloh with wormholes enabled. Search `noi` without expanding branches. Noi orbits Sunorc. Noira orbits the Simetra–Simeht system and has a 57,982.5 km semi-major axis. Select its parent and return to **Results**. Clear the query to recover the previous tree.

## Implementation and input

- [The library index](../../src/data/bodyLibrary.ts) groups bodies by parent ID in stable orbital order, including roots and special objects. It keeps existing route and communications eligibility independent. Search matches name substrings across the complete index, shows ancestry and adds IDs for identical paths. The reader caches the catalog by exact pack object. Only the selected record needs a full portrait. Thumbnails load lazily.
- [The reader](../../src/components/bodies/BodyReader.tsx) uses native lists, separate expand and select buttons, current-row text and arrow, focus outlines and polite announcements. Tab and Shift+Tab move between controls. Space and Enter activate them. The 294–360 px rail keeps its own scroll. A row keeps focus on wide layouts. Relationship jumps and compact selections focus the new heading. **Show in hierarchy** expands the selected branch.
- The [compact layout](../../src/responsive.ts) shows one pane up to 999 px wide, or up to 1279 px wide at 500 px high or less. **Results** restores the hit and list offset. At 760 px and below, the parent orbit precedes physical facts. At heights up to 600 px the return action repeats after the last row. Escape collapses an active source group, clears the search or closes the compact list, one layer at a time.
- [History](../../src/app/bodyNavigation.ts) keeps standalone and contextual snapshots separate, scoped to the current store session and pack object. Selections, opening a compact list and entering context push steps. Full details replace the summary. Typing, scroll, focus, expansion and sources update the in-memory snapshot. History state adds an opaque key and a return distance. It never contains the search, drafts or store. The controller retains at most 80 entries. After 32 nested steps it replaces the deepest entry so a long browse preserves the way back in a finite browser history.
- A plain entry uses the last independent view or a valid hub. An incoming built-in reference such as `/bodies#body=stock/stock%3Aike` requires the exact active built-in configuration and ID. The app does not generate these links or propagate them to other workspaces. Stale and unknown targets offer a fresh choice. Reload loses transient state. A system switch or atomic replacement invalidates old snapshots, including replacement with the same pack.
- [Information buttons](../../src/components/BodyInfoButton.tsx) are separate from pick and placement controls. Mission uses departure and arrival route nodes and the active stop-picking endpoint. Signals resolves a body node from selection or an endpoint and stops playback. Network uses the current setup body. The [modal](../../src/components/bodies/BodyInspection.tsx) opens outside the inert shell. The host stays mounted, preserving camera, raw inputs, visit, mode and scroll. Dismissing the summary with Close, Escape or a backdrop click returns focus to the originating control when available. Forward revalidates the host, control and ID.
- [Bodies](../../src/workspaces/Bodies.tsx) reads existing state without creating Network or Signals inputs. Editing, reset and adoption remain with Network and Signals. Legacy CommNet keeps its own selection and controls.

## Value and source rules

[Reference records](../../src/data/bodyRecord.ts) use the active system’s guarded references, relay presets and orbital catalog. See [data sources](../DATA.md) and [custom packs](../CUSTOM_PACKS.md). Reviewed links and group notes explain each source. Imported labels render as text.

| Group | Interpretation |
| --- | --- |
| Identity | Exact pack, ID, kind, parent and ancestry. Built-in artwork follows the resolver’s pack identity. Missing or failed art leaves a text identity. |
| Physical | Radius in km and local μ in m³/s². With positive finite SI inputs, gravity is μ/R² and escape speed is √(2μ/R). One g is 9.80665 m/s². Surface and atmosphere flags come from the pack. Numeric air height requires a reviewed relay preset. Virtual radii imply no terrain. |
| Orbit | Center-based parent axis, inclination in the source frame, eccentricity and catalog period. Ordinary periods use 2π√(a³/μ) with the parent’s μ. The calendar uses 21,600 or 86,400 seconds per day. Roots and wormhole links have no modeled parent orbit. |
| Local space | First positive low-orbit node altitude above the reference radius. The SOI is a center-based radius from the reviewed relay preset, including existing pack-specific limits. |
| Effective values | [Validated differences](../../src/data/bodyDifferences.ts) follow reference facts. Network uses km drafts, valid body input and a reviewed or explicitly adopted baseline. A suggestion alone supplies no values. Signals applies the existing override validator, preserving Gm, degrees and seconds, axis-driven recalculation and explicit period precedence. Incomplete edits are excluded. |

Counts at this base are 17 Stock, 32 OPM and 33 RSS. OPM moves Eeloo to Sarnus and nests Tal under Wal under Urlum. RSS uses its own radii, Earth-day calendar and source frame. With Kcalbeloh at the supported 1× setting the counts are 50/48 on Stock and 65/63 on OPM with wormholes on/off. A belongs to Jool or Sarnus respectively and B to Sera. The patched Kerbol radius is 63,245.4 km. Both binary periods retain the explicit 46,140.9776743941 s value. Missing phase stays unknown. The [three-body teaching pack](../examples/custom-pack.json) supplies its own flags and relationships but lacks reviewed physical and orbital constants. Tests also import a [100-body variant](../../src/data/bodyLibrary.fixture.ts) with two roots, repeated names and deep nesting.

## Local verification

Local checks used Node 24.22.3, npm 11.19.1 and `npm ci`. The build runs strict TypeScript with `noUncheckedIndexedAccess` on `src` and the Vite config, then Vite. Playwright transpiles browser specs separately.

- **Static** · `npm run lint`, `npm run build` and `git diff --check` passed. The hook warning from the first lint was corrected. No changes to the lockfile, CI, pack data, plan format or engines.
- **Unit** · `npm test -- --maxWorkers=1` passed 2,009 of 2,016 on the first run. Seven existing tests timed out across `directTransferGeometry`, `orbitalSignals` and `signalTime`. The same three files under load passed 49/54 on both base and branch. Five of the initial seven also timed out on base. The other two passed on the branch rerun. Running those files separately, one checkout at a time, gave 53/54 on base (Stock marker timeout) and **54/54 here**. All 19 new reference and navigation tests passed. No thresholds, assertions or timeouts were relaxed.
- **Browser** · One-worker `npm run test:e2e` on the four new specs passed 20/24 with traces enabled. The dated Signals and repeated-visit Mission tests timed out on desktop and mobile. Rerunning the same four cases with `--trace off` passed 4/4 in 20.1–23.9 s with the original 30 s limit. `npm run test:production` ran 48 selected cases on local Wrangler, with 47 passing and a mobile Signals timeout. Both history return and dated Signals passed on both projects after the dialog cleanup (4/4). All 48 have a passing result across runs. Coverage includes the new specs, legacy CommNet body editing, workspace entry, document layout and working-plan checks. Of 1,432 browser cases, the other 1,408 development and 1,384 production cases were outside these focused runs.
- **Deployment scripts** · `npm run test:deployment` passed 61 Node and 25 Python tests locally. No deployment or hosted results were used.

The new overlay flows cannot run unchanged on the base. For comparison, one warm desktop development run per checkout repeated just the shared setup, without recording traces. Signals through a pending placement took 14.87 s on base and 14.43 s here. Mission through stop picking and a repeated-visit breakdown took 11.53 s and 12.03 s. Both emitted the existing Emotion `:first-child` warning in Mission. The nested `<div>` in `<p>` warning appeared only on base. Traced browser timeouts remain a risk on slow workers.

The [reader tests](../../e2e/body-library.spec.ts) exercise discovery, no hits, scroll, focus, broken portraits, system changes and stale links. [Isolation](../../e2e/body-isolation.spec.ts) compares snapshots, publications, saved inputs and override changes. [Host tests](../../e2e/body-hosts.spec.ts) check actual placement and map gestures, playback, repeated mission visits, stop picking, deployment and reset. [History tests](../../e2e/body-history.spec.ts) cover focus containment, Back, Forward, rapid dismissal and changed endpoints.

### Rendering and access

Inspected 1920×1080, 1440×900, 1280×720, 820×1024, 390×844, 320×568 and 844×390 in Chromium with reduced motion, plus 125% and 200% root text. At 390×844 Duna’s orbit starts 296 CSS px from the top. At 1440×900 all three source buttons fit. Inspection found no horizontal overflow in the sampled reader, browser or dialog containers. The popover now fits beside the plotted connection. Checks included wrapping unbroken names, missing values and art, narrow duplicate hits, keyboard focus, touch targets and accessible names. Theme contrast samples are 7.4∶1 for secondary text on the panel and 7.5∶1 for the focus outline on the selected row.

These are local browser and emulation checks. Physical phones, display cutouts, real soft keyboards, other browser engines and screen readers still need manual verification. Images demonstrate layout only.

### Cost of lookup

Local production builds used the same lockfile. Main JS grew from 861.54 to 865.09 kB (270.98 to 272.18 kB gzip). The lazy Bodies chunk grew from 1.34 to 34.32 kB (0.78 to 12.63 kB gzip) for the new index, sources, reader and dialog. Gzipped Mission, Signals and relay dialog chunks grew by 0.05, 0.06 and 1.50 kB. Chunk boundaries moved, so these deltas cannot be summed as page weight. Both builds warn about the large main chunk. Neither fetched the Bodies chunk or full portraits on initial Mission load. Opening Bodies on the 65-body pack requested one full portrait and more small images for visible relationships and the rail (13 PNGs total, previously four). The 100-body custom system loaded none.

| Warm median, ms | 65 bodies | 100 bodies |
| --- | ---: | ---: |
| Original selection | 66.8 | 83.7 |
| New selection | 33.5 | 33.4 |
| Search | 16.6 | 18.5 |
| Network summary | 101.3 | 72.6 |

Chromium 156.0.8078.79, 1440×900, local Vite previews, one warm-up and five samples per action. Measure from event dispatch to matching DOM content plus one animation frame. Alternate between Noi and Noira or between Moon 95 and Moon 96 with the old menu open or the new filtered list visible. Clear before each input of `noi` or `Moon 9`. Open the active Network information button and close between runs. Search and summary have no equivalent on base. These measurements include different UI transitions and exclude cold launch, typing speed and human interaction time. They establish no device performance guarantee.

Rotation, synchronous altitude, new reference sets, inferred phase, expanded element editing, extra portraits, burn regrouping and 3D views remain deferred. No live telemetry or game compatibility is implied.
