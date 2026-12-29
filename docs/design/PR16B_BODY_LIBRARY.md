# PR 16B · Body Library

The Body Library implements the searchable hierarchy from [the approved Option A study](https://github.com/AntonioToni/ksp-deltav/blob/1134b1c7f15146e292906e78cfe0fb061ffac995/docs/design/PR16_BODY_LIBRARY.md). These local captures show the running planner. The two before images use [the development base](https://github.com/AntonioToni/ksp-deltav/tree/1560ed7d9b693be963251212821fd2eac2901259). See the [player guide](../USER_GUIDE.md#looking-up-a-body) and [portrait credits, terms and unresolved rights](../ARTWORK.md).

[Stabilization review](#stabilization-review) · [Local results](#local-results) · [Reproduction](#reproduction) · [Original evidence](#historical-evidence)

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
- [History](../../src/app/bodyNavigation.ts) keeps standalone and contextual snapshots separate, scoped to the current store session and pack object. Selections, opening a compact list and entering context push steps. Full details replace the summary. Typing, scroll, focus, expansion and sources update the in-memory snapshot. History state adds opaque current and preceding keys and a bounded return distance. It never contains the search, drafts or store. The controller retains at most 80 entries. After 32 nested steps it replaces the deepest entry so a long browse preserves the way back in a finite browser history.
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
| Effective values | [Validated differences](../../src/data/bodyDifferences.ts) follow reference facts. Network uses km drafts, valid body input and a reviewed or explicitly adopted baseline. A suggestion alone supplies no values. Signals applies the existing override validator, preserving Gm, degrees and seconds, axis-driven recalculation and explicit period precedence. Incomplete edits and inactive geometry fields are excluded. |

Counts at this base are 17 Stock, 32 OPM and 33 RSS. OPM moves Eeloo to Sarnus and nests Tal under Wal under Urlum. RSS uses its own radii, Earth-day calendar and source frame. With Kcalbeloh at the supported 1× setting the counts are 50/48 on Stock and 65/63 on OPM with wormholes on/off. A belongs to Jool or Sarnus respectively and B to Sera. The patched Kerbol radius is 63,245.4 km. Both binary periods retain the explicit 46,140.9776743941 s value. Missing phase stays unknown. The [three-body teaching pack](../examples/custom-pack.json) supplies its own flags and relationships but lacks reviewed physical and orbital constants. Tests also import a [100-body variant](../../src/data/bodyLibrary.fixture.ts) with two roots, repeated names and deep nesting.

## Stabilization review

The approved [Option A study](PR16_BODY_LIBRARY.md) landed in [#130](https://github.com/AntonioToni/ksp-deltav/pull/130). Its reviewed head `1134b1c7f15146e292906e78cfe0fb061ffac995` and the development squash `720565fb3303a378c7cc335d71c116baaa995fbe` share parent `1560ed7d9b693be963251212821fd2eac2901259`. Both trees are `ee4b70b0b963c12218dd5063ae5ed3521742dc31`. The two-endpoint diff was empty.

The implementation started at `1cb5a22c73d479e58d83fb9c5222a484e2699126`, six commits ahead and one behind. Merge `9fa6c0fd3285f7f22439536f06a6f50c3d1fbb83` retains both tips and adds only the 29 design files to the implementation. The first refinement runs used that merge. We tested `190cdc26ef7f2a972ba16978bced262210e9cca1`. Only documentation changed after it.

### What failed

- **History**. On a fresh load of a deep Duna → Ike trail the controller replaced its return distance with zero. Back stopped at another expired record. After shrinking Network from 1440 to 320 px, Forward could reopen a summary for a hidden control and make the planner inert. Both reproduced in Chromium. The controller now checks the preceding opaque key as well as depth before crossing expired steps on Back. It rejects hidden or replaced targets on re-entry, releases the whole invalid excursion and falls back to the current workspace link. A weak reference avoids retaining detached openers.
- **Interrupted dismissal**. A denied or ignored traversal could leave Close disabled indefinitely. A session check rejects late callbacks. Successful navigation and unmount cancel the pending guard. If no event arrives within one second and the same marker and session are still current, the guard restores local interaction. Tests simulate browser refusal, missing events and eviction. These are deterministic history doubles, separate from real Back and Forward.
- **Effective values**. The reader displayed dormant manual-mode edits and values beyond the Signals evaluator’s range. It now shares the existing axis limit, excludes an invalid derived period and respects the selected geometry. Actual orbits reject global draft errors. Circular reference ignores shape, orientation and unrelated invalid drafts. The reader lists validated edits independently of instantaneous position. Network differences stay independent. No formulas, data, storage or sharing formats changed.
- **Timing**. The first full one-worker run timed out in `src/planning/signalTime.test.ts` → `Signals inspection` → `replays the pre-extraction Stock Kerbin–Duna marker and sampling interval` at 5,600 ms. It samples 2,243 points synchronously under a 5,000 ms budget. No numerical assertion failed. The other six historical timeouts did not recur in this run. The same test took 2,581 / 3,446 ms in the three-file / isolated runs on the merge and 4,288 / 3,241 ms on development. This shows variable cost. It does not establish a cause for every earlier timeout.

### Planner journeys

The synchronized development run used normal tracing. The table gives desktop / mobile seconds. Playwright reports wall times including failure handling beyond the 30 s limit.

| Original case | Development | Local production |
| --- | --- | --- |
| Dated Signals | 32.0 / 33.5, both timeout | 23.6 / 21.6, pass |
| Mission stops and repeat visit | 34.0 / 34.5, both timeout | 23.8 / 22.2, pass |
| Network edit and restore | 32.7 timeout / 29.9 pass | Outside the initial sample |

Local traces put Signals at the panel snapshot on desktop and the radius input after **Place orbital relay** on mobile, before opening the summary. Mission had returned from Ike and was filling the first stop or adding the second. Network had checked the restored radius and was returning a second time. No failed state comparison preceded these timeouts.

One desktop diagnostic per revision used a fresh local Vite server and a warm reload, without tracing. Seconds are elapsed time to observable UI changes, including input and rendering. There is no separate CPU profile of the numerical engine.

| Stage | Development | Merge |
| --- | ---: | ---: |
| Cold Signals map / Mission map | 9.41 / 8.86 | 9.51 / 7.48 |
| Warm Signals map | 5.35 | 4.06 |
| Jool → Duna and HG-5 | 10.07 | 7.40 |
| UT 654321.25 and 30 days | 5.58 | 2.89 |
| Exact marker and sampled curve ready | 0.57 | 0.71 |
| System, camera and selection | 1.50 | 1.44 |
| Pending 17.00 Gm, −90.0° | 1.84 | 1.86 |
| Mission route / reserve, zoom and pick | 6.36 / 4.44 | 4.30 / 4.20 |
| Three stops / breakdown | 5.29 / 1.40 | 5.13 / 1.26 |

On the merge, opening / full details and child / return / focused trigger took 1.32 / 0.58 / 1.09 / 0.02 s in Signals and 0.92 / 0.51 / 0.75 / 0.04 s during Mission stop picking. The second Mun visit took 0.49 / 0.29 / 0.74 / 0.02 s for the same stages without a child selection. Development lacks these controls. Mission emitted the existing Emotion `:first-child` warning in both checkouts. The nested div in a paragraph warning appeared on development alone.

### Local results

| Scope | Synchronized first run | Final candidate |
| --- | --- | --- |
| Full Vitest | 2,015/2,016 in 134.03 s | 2,026/2,026 in 109.24 s |
| Feature, Vite | 19/24 (9 desktop, 10 mobile) | 38/38 (19 each) in 11.2 min |
| Feature, local Wrangler | 4/4 selected | 38/38 (19 each) |
| Other regressions, local Wrangler | Outside initial sample | 44/44 (22 each) |
| Additional host attempts | None | 24/24 Vite and 24/24 Wrangler |
| Local deployment tests | Outside initial sample | 61 Node and 25 Python passed |

The three historically slow unit files passed 54/54 in 26.64 s on the merge and 54/54 in 27.13 s on development. The isolated test passed on both. The two focused files passed 21/29 before the fixes and 29/29 after. An intermediate full Vitest run started at `2e55fe42e2561b465efeb228ac4448ea8f9183ff` and passed 2,026/2,026 in 118.05 s. The first lint run flagged the fixture callback named `use` as a React hook. Renaming that Playwright callback was the only change during this unit run. A fresh full run, lint, strict TypeScript and the production build passed on the candidate.

[Host tests](../../e2e/body-hosts.spec.ts) save each group’s starting plan through the UI. Each test loads a fresh browser context with its own copy of that saved IndexedDB state. The browser performs the real calculations. The timed journeys still change the window, camera, selected nodes, raw coordinates, active stop picker, itinerary, deployment mode, relay phase, radius or reset and check the same planner after dismissal. The dated case waits for the exact marker and sampled curve. Independent Escape, backdrop and preset scenarios have their own tests. Playwright reports case times separately from the shared setup.

The first revised desktop diagnostic passed 10/10 including four history cases. The six timed host paths took 24.7, 25.6, 20.4, 27.9, 17.0 and 16.3 s in the order below. The subsequent complete development run at `e484336b5972238a504d9831d1b6b0ea3b935446` passed **37/38** (19 desktop, 18 mobile). The corresponding desktop times were 21.9, 24.1, 21.2, 26.3, 18.0 and 14.1 s. Mobile took 19.8, 21.6, 24.1, **32.8 timeout**, 18.4 and 13.9 s. The remaining failure was “Mission keeps the exact repeated visit, chronological breakdown and totals”. Mobile spent about 12 s loading the route and another eight entering three stops. The timeout surfaced while checking the closed breakdown after returning from the second Mun. The final test change saves and verifies Mun and Minmus in setup. It adds the second Mun live, retains the breakdown, ledger and total checks and zooms only during the camera scenario.

**All 72 traced attempts passed**. Each row has three attempts per project. Vite ran the two repeats then the complete feature set. Wrangler ran the wider matrix then two repeats. Splitting the tests and sharing setup changed the work per case, so these times cannot measure an end-to-end speedup.

| Test in run order | Desktop (s) | Pixel 7 (s) |
| --- | --- | --- |
| Vite · Signals to Ike | 20.9 / 21.7 / 19.3 | 20.7 / 23.0 / 20.6 |
| Vite · Signals dismissal | 25.7 / 22.3 / 23.3 | 24.5 / 25.8 / 23.1 |
| Vite · Mission picking | 18.8 / 19.7 / 20.4 | 21.3 / 20.3 / 21.0 |
| Vite · Second Mun visit | 20.3 / 23.9 / 21.8 | 22.6 / 20.6 / 19.9 |
| Vite · Network deployment | 17.9 / 17.5 / 15.2 | 20.4 / 19.6 / 18.2 |
| Vite · Network restore | 13.3 / 12.3 / 12.7 | 14.2 / 13.2 / 13.3 |
| Wrangler · Signals to Ike | 11.8 / 12.1 / 11.2 | 11.0 / 11.9 / 12.1 |
| Wrangler · Signals dismissal | 12.2 / 12.3 / 13.0 | 13.3 / 12.2 / 14.8 |
| Wrangler · Mission picking | 11.5 / 11.1 / 11.9 | 16.0 / 11.5 / 10.6 |
| Wrangler · Second Mun visit | 13.7 / 16.5 / 12.6 | 14.0 / 12.1 / 13.4 |
| Wrangler · Network deployment | 11.2 / 12.0 / 9.6 | 12.5 / 11.2 / 12.5 |
| Wrangler · Network restore | 8.5 / 9.0 / 7.3 | 8.5 / 7.2 / 9.1 |

The local production selection was 82/82 in 15.2 minutes. It includes legacy CommNet Body data and close, repeated stops, Network input isolation, link preview and reload, canceled pack change, Signals zoom and compact keyboard layout, incomplete drafts, unavailable IndexedDB and cross-workspace navigation. Playwright listed 1,446 cases in 67 files. We exercised 38 distinct cases on Vite and 82 on Wrangler, leaving 1,408 and 1,364 respectively outside those runs. Repeats do not increase that coverage.

**Additional local probes** passed 4/4 outside the catalogue, using a temporary spec and the same local production projects. With Dres as receiver, DSN level 3 on Kerbin and two relays, set the second to Eve. Select relay 2, inspect hop 1, open full body details and return. The Path camera, Duna → Eve selection, trace, direct result and saved record survived (desktop 15.5 s, mobile 14.4 s). From Bodies, navigate to Signals and open the summary. Wheel and drag on the desktop backdrop or pinch on the emulated phone, then close and reopen. Hold Space on Close, go Back, release Space and check focus, camera and the next Back to Bodies (8.2 / 7.2 s).

### Rendering, lifetime and loading

The original 20-image gallery above is unchanged. Local production renders covered 1920×1080, 1440×900, 1280×720, 820×1024, 390×844, 320×568 and 844×390, plus 125% and 200% root text. The 390 px Duna orbit starts at 296 CSS px. The desktop popover and touch sheet stayed inside the viewport. No sampled reader, hierarchy, search or dialog container overflowed horizontally. Deep custom paths wrap across many lines at 200%. The final **Results** button remained reachable above navigation in the 320×568 test. The changes affect history and validation, with no change to the illustrated layouts.

A local Chromium probe at 1280×720 alternated Signals summaries and full Duna → Ike visits for nine cycles. After closing, waiting two frames and requesting garbage collection, cycles 1, 5 and 9 each showed 414 JS listeners and four active ResizeObserver instances, zero pending animation frames, intervals or dialogs, and 934 / 936 / 936 DOM nodes. The browser cases also check the host leaves inert mode. These counts can expose accumulating work but cannot rule out every retained object.

Main JS and the lazy reader grew slightly (merge → tested revision). The measured sizes were 865.09 → 865.54 kB for main JS (272.18 → 272.37 gzip), 34.32 → 34.66 kB for lazy Bodies (12.63 → 12.76 gzip). Gzipped Mission stayed at 58.21 kB, Signals changed from 7.96 to 7.97 kB and the relay dialog stayed at 29.08 kB. Both builds retain the large-chunk warning. Inspection of the built output found no design study, gallery, test workspace or generated pack fixture.

Both builds deferred the Bodies chunk and portraits on initial Mission entry. Opening the 65-body system fetched 13 PNGs, including one full portrait. The custom system fetched none.

| Warm median, ms | 65 bodies | 100 bodies |
| --- | ---: | ---: |
| Selection, merge → candidate | 33.4 → 33.6 | 34.2 → 33.3 |
| Search | 16.6 → 16.9 | 16.1 → 18.9 |
| Network summary | 105.4 → 98.2 | 60.1 → 74.1 |

Two local production builds served with Vite preview, 1440×900 Chromium, one warm-up and five samples per cell. Timed event dispatch through matching DOM content plus one animation frame. Alternate between Noi and Noira or Moon 95 and Moon 96, clear the query before each `noi` or `Moon 9` input and close between summary opens. The 100-body summary median rose in this sample. The 65-body candidate included a 204.2 ms outlier. Five warm measurements do not establish device performance or a trend.

**Limits**. Playwright Firefox 159.0 revision 1572 and WebKit 27.2 revision 2388 were absent. Each of `node_modules/.bin/playwright install firefox` and `node_modules/.bin/playwright install webkit` returned HTTP 403 (Domain forbidden) from the distribution CDN, including the permission retry. Zero tests ran on either engine. Physical phones, iOS Safari, cutouts, hardware and software keyboards, and assistive technology remain unverified. Timing on other workers can differ. The history controller only crosses a verified expired predecessor on Back. It cannot safely jump over unknown Forward entries after a reload. Browser-pruned histories can lose earlier steps.

### Reproduction

Debian 13 with a two-CPU quota and 8 GiB cgroup memory. Node 24.22.3, npm 11.19.1, Vitest 5.1.2, Playwright 1.65.1 and system Chromium 156.0.8078.79. The project uses Desktop Chrome at 1280×720 and Pixel 7 emulation at 412×839. One worker, zero retries, `retain-on-failure`, 30 s tests and 5 s assertions. No modified runner settings. Commands below omit only the separate local Playwright output directories. Local Wrangler used the production config’s `--local` flag. No hosted results were read.

```sh
npm ci
npm test -- --maxWorkers=1
files='e2e/body-library.spec.ts e2e/body-history.spec.ts e2e/body-hosts.spec.ts e2e/body-isolation.spec.ts'
npm run test:e2e -- $files --workers=1
npm run test:production -- e2e/body-hosts.spec.ts --grep 'Signals keeps a dated|Mission keeps' --workers=1
```

We repeated the affected files and isolated case on the merge and then in a clean worktree at the development squash. Both used the same locked installation, one checkout at a time.

```sh
npm test -- --maxWorkers=1 --reporter=verbose src/components/directTransferGeometry.test.ts src/planning/signalTime.test.ts src/utils/orbitalSignals.test.ts
npm test -- --maxWorkers=1 --reporter=verbose src/planning/signalTime.test.ts -t 'replays the pre-extraction'
```

Regression cases ran first on the merge and then with the fixes. A stale local Vite lock blocked one server startup before tests began. After verifying the old process had exited, moving its lock allowed the normal server to run. The compact test initially matched both **Find body** controls. Targeting the top control gave a pass before and after the fixes.

```sh
npm test -- --maxWorkers=1 src/data/bodyLibrary.test.ts src/app/bodyNavigation.test.ts
npm run test:e2e -- e2e/body-history.spec.ts --project=desktop --grep 'Back crosses|hidden by|Results and history|repeated inspections' --workers=1
npm run test:e2e -- e2e/body-history.spec.ts --project=desktop --grep 'Results and history' --workers=1
npm run test:e2e -- e2e/body-history.spec.ts e2e/body-hosts.spec.ts --project=desktop --grep 'Back crosses|hidden by|Results and history|repeated inspections|Signals keeps a dated|Mission keeps|Network keeps deployment|Network restores' --workers=1
```

These were the validation commands. The production build and repeats ran first on the final revision. The fresh static suite and full development matrix followed. The production selection includes all previously selected cases. The repeats reuse the same production build with a new local Wrangler process.

```sh
npm run test:e2e -- --list
extra='e2e/commnet-body-overview.spec.ts e2e/workspaces.spec.ts e2e/working-plan.spec.ts e2e/workspace-layout.spec.ts e2e/commnet-route.spec.ts e2e/plan-sharing.spec.ts e2e/planetary-system.spec.ts e2e/network-workspace.spec.ts e2e/signals-workspace.spec.ts e2e/multi-stop.spec.ts'
pattern='body-|/bodies|loads incomplete calendar|mobile results replace|keeps pack facts|retains the document|modifier-click|loads a fresh shared mission|cancelling a destructive|keeps Body data limited|keeps wheel zoom|rapid repeated launch|opens in memory when IndexedDB|keeps both planned Mun visits in the Stock|a keyboard-sized viewport'
npm run test:e2e -- $files $extra --workers=1 --grep "$pattern" --list
npm run test:production -- $files $extra --workers=1 --grep "$pattern"
repeat='Signals keeps a dated|Mission keeps|Network keeps deployment|Network restores'
npm run test:e2e -- e2e/body-hosts.spec.ts --grep "$repeat" --workers=1 --retries=0 --repeat-each=2
node_modules/.bin/playwright test --config=playwright.production.config.ts e2e/body-hosts.spec.ts --grep "$repeat" --workers=1 --retries=0 --repeat-each=2
npm run lint
npm test -- --maxWorkers=1
npm run build
npm run test:deployment
npm run test:e2e -- $files --workers=1
git diff --check
git diff --check 720565fb3303a378c7cc335d71c116baaa995fbe HEAD
```

## Historical evidence

These are the original measurements at `1cb5a22c73d479e58d83fb9c5222a484e2699126` before synchronization. They are retained for comparison.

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
