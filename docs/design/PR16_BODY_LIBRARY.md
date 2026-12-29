# PR 16A · Body Library

**I recommend A, the searchable hierarchy, for PR 16B.** A Duna planner can open Ike directly. On a laptop the tree stays in place while the player checks the parent, period and source. B makes sibling comparisons easier, but hides global search behind a button and spends more of the phone screen on neighboring planets.

[Refs #60](https://github.com/AntonioToni/ksp-deltav/issues/60) · [Refs #112](https://github.com/AntonioToni/ksp-deltav/issues/112) · Mission Control v2.0.0 · Design proposal only

## Compare on a phone

Same Stock Duna, Ike link, reference data, closed sources, shell and viewport. Open either image for the original PNG. These are local Chromium studies. The deployed Bodies workspace is unchanged.

| Study | Phone | Desktop |
| --- | --- | --- |
| A · Hierarchy | [390 × 844](../assets/body-library-review/a-phone.png) | [1440 × 900](../assets/body-library-review/a-desktop.png) |
| B · Relationships | [390 × 844](../assets/body-library-review/b-phone.png) | [1440 × 900](../assets/body-library-review/b-desktop.png) |

[![A. Duna with Find body, Ike and orbital facts](../assets/body-library-review/a-phone.png)](../assets/body-library-review/a-phone.png)
[![B. Duna with parent, moon, sibling links and the same orbital facts](../assets/body-library-review/b-phone.png)](../assets/body-library-review/b-phone.png)

**Two lookups to compare**

1. **What does Ike orbit?** From Duna tap Ike in either study. [Ike’s phone view](../assets/body-library-review/ike.png) names Duna, shows a **3,200 km** semi-major axis and **3.033 Kerbin days** per orbit. This particular capture follows search so Results stays available. [Open the source](../assets/body-library-review/sources.png) to distinguish the orbital elements from the calculated period. In Signals, [open the popover](../assets/body-library-review/popover.png) or [use the touch sheet](../assets/body-library-review/sheet.png), then return to the same host.
2. **Where is Noira?** On OPM + Kcalbeloh, [type “noi”](../assets/body-library-review/find-moon.png) without knowing the ancestry. Noi belongs to Sunorc. Noira is one level deeper. [Read the full path](../assets/body-library-review/deep.png) or [keep both results beside the record](../assets/body-library-review/noira.png). Noira orbits the Simetra–Simeht system barycenter at a semi-major axis of **57,982.5 km**. The text-only record preserves that parent and flags the missing portrait.

### What changed after inspection

I used the Impeccable Operate guidance, an independent visual critique and a separate browser review. The local context launcher and detector were absent. This is a rendered design judgment with scripted interactions. No player testing or assistive technology study took place.

| Question | A · Hierarchy | B · Relationships |
| --- | --- | --- |
| Repeated lookup | Select a visible row or type directly on desktop. Costs a permanent rail. | One action to see peers. A distant system needs Browse bodies, then search and selection. |
| Structure | Indentation and an explicit path explain depth. Siblings elsewhere may be folded. | Parent, moon and peers are adjacent. Siblings of a busy parent push facts down. |
| Phone | [Tree](../assets/body-library-review/a-tree.png) replaces detail. Find body and Results recover it. | [Browser](../assets/body-library-review/b-find.png) closes to a wider reader. Six peers move Duna’s first section from y=291 to y=455 at 390 px. |
| Keyboard | Keep focus in the rail for repeated comparisons. Two controls per branch cost Tab stops. | Short path to family links. Long sibling lists and focus transfer into the browser add stops. |
| Fit and trust | Like Network setup and Signals analysis, stable left edge and independent reading pane. Both source controls fit at 1440. | Stronger spatial explanation, duplicate parent in path and family. Same source text, later on the page. |
| Delivery risk | Manage two offsets, filtered and expanded state, and focus across breakpoints. | Adds family wrapping and order, plus the same search and return state. |

In the first phone pass Ike’s period fell below the fold. The revised reader leads with the parent orbit on narrow screens, puts day length beside the period, names each source control and explicitly says “Moon of Duna”. B keeps the kinship row so its cost remains visible. In A, defer a permanent siblings row. Use the existing tree for sideways travel.

### Additional renders

| Inspect | Screens |
| --- | --- |
| A across widths | [1280 × 720](../assets/body-library-review/laptop.png) · [820 × 1024](../assets/body-library-review/tablet.png) · [320 × 568](../assets/body-library-review/narrow.png) · [844 × 390](../assets/body-library-review/landscape.png) |
| A with 125% root text, 320 × 568 | [Wrapped parent](../assets/body-library-review/larger-type.png) · [Scrolled to last row](../assets/body-library-review/larger-end.png) |
| Boundaries | [No matches](../assets/body-library-review/empty.png) · [Kerbol root](../assets/body-library-review/star.png) · [Illustrative Network override](../assets/body-library-review/override.png) |
| Installed teaching pack | [Pebble orbit](../assets/body-library-review/custom.png) · [Known flags and unknown numbers](../assets/body-library-review/custom-end.png) |

## What survives from the planner

Reviewed at [1560ed7](https://github.com/AntonioToni/ksp-deltav/commit/1560ed7d9b693be963251212821fd2eac2901259) against the [roadmap](../V2_ROADMAP.md), [architecture](../ARCHITECTURE.md), [v1.3 baseline](../V1_3_0_BASELINE.md) and [Mission](PR08_MISSION_WORKSPACE.md), [Signals](PR12_SIGNALS_WORKSPACE.md) and [orbital relay](PR13_ORBITAL_RELAY_PLANNING.md) handoffs. Related decisions cover [existing art and overview](https://github.com/AntonioToni/ksp-deltav/issues/59), [pack identity](https://github.com/AntonioToni/ksp-deltav/issues/94) and [Signals](https://github.com/AntonioToni/ksp-deltav/issues/90).

I inspected Mission, Network & Deployment, Signals, Bodies and the legacy CommNet Body data tab at 1440 and 390. Keep the Roboto type, dark Material surfaces, cyan actions, 2 px focus outline, single global system menu, Plans and active navigation. Mission needs its map and itinerary. Bodies needs a scrolling reader with room for units. Only the normal compact shell navigation stays at the bottom.

| Current surface and owner | Retain and improve | Limit |
| --- | --- | --- |
| [Bodies](../../src/workspaces/Bodies.tsx) | Hub or first browsable entry, local ID, grouped select, overview and facts. Add search and return to the last record. | No current query, cross-route selection or restore contract. |
| [Overview](../../src/components/RelayBodyOverview.tsx) and [body select](../../src/components/CommNetBodySelect.tsx) | Keep portrait, parent and child actions, post-selection heading focus and [group ordering](../../src/utils/celestialBodyOptions.ts). Add path and sibling context. | Display depths reset around stars. The grouped control omits special nodes. |
| [Body facts](../../src/components/RelayBodyCharacteristics.tsx) and [reference rows](../../src/components/RelayBodyReference.tsx) | Preserve supported type, flags, gravity, escape speed, low orbit altitude and parent orbit. Bring radius, μ, air height and SOI together with sources. | Some missing values are omitted. Give each missing value a reason. |
| [Relay planner](../../src/components/RelayPlannerDialog.tsx) and [Network](../../src/workspaces/Network.tsx) | Keep legacy field guide and Advanced editing, adoption and resets where they are. | Legacy selection can reset relay phase. Keep its changeBody handler out of the reader. |
| [Shell](../../src/App.tsx), [navigation](../../src/app/navigation.ts) and [nav focus](../../src/app/WorkspaceNavigation.tsx) | Reuse route links, modifier behavior, active-link focus, pack switch prompt and [compact breakpoint](../../src/responsive.ts). | The plan outlives views via [the planning lifecycle](../../src/app/PlanningLifecycle.tsx). Keyed main remounts views and map state can be cleared. |

## Reference and provenance contract

Use [PlanetPack](../../src/types/planner.ts) and [createPlanetarySystem](../../src/data/planetarySystem.ts) once per active configuration. Join by **configuration identity and exact body ID**, validate kind, parent and ancestry with the [resolver](../../src/data/planetaryReferences.ts). Preserve [pack and reference identities](../../src/utils/planetaryIdentity.ts), settings and [compatibility checks](../../src/utils/planetaryCompatibility.ts). A pack short name or the string “Eeloo” is insufficient. A planning pack says nothing about a particular game installation or kRPC support.

### Counts checked at the base

Read each pair left to right. **Tree / now** compares the proposed browser with today’s list. **Star / art** counts sourced stars and IDs with both thumbnail and portrait. **SOI** counts complete relay presets with sphere of influence. **Orbit / time** counts axis and period together, then the subset with mean anomaly and epoch. I joined the seven configurations in [planetPacks.ts](../../src/data/planetPacks.ts) to the [catalog](../../src/data/signalOrbitalCatalog.ts) and both [artwork resolvers](../../src/data/celestialBodyImages.ts) against the actual files.

| Pack | Tree / now | Star / art | SOI | Orbit / time |
| --- | ---: | ---: | ---: | ---: |
| Stock | 17 / 17 | 1 / 17 | 16 | 16 / 16 |
| OPM | 32 / 32 | 1 / 32 | 31 | 31 / 31 |
| RSS | 33 / 33 | 1 / 33 | 32 | 32 / 32 |
| Stock + Kcalbeloh | 50 / 46 | 5 / 17 | 41 | 47 / 45 |
| Same, wormholes off | 48 / 46 | 5 / 17 | 41 | 47 / 45 |
| OPM + Kcalbeloh | 65 / 61 | 5 / 32 | 56 | 62 / 60 |
| Same, wormholes off | 63 / 61 | 5 / 32 | 56 | 62 / 60 |
| Haven example | 3 / 2 | 0 / 0 | 0 | 0 / 0 |

Today’s list includes planets, moons and reviewed stars. Include unsourced roots, black holes, barycenters and enabled wormholes for orientation without making them endpoints. Catalog radius and μ are numeric for 17, 32, 33, 48 and 63 objects respectively across the five built-in families, including virtual model entries. This count cannot establish a surface.

### What each row means

| Field | Source or derivation | Missing or special |
| --- | --- | --- |
| Name, type, path and children | Pack `bodies`, `id`, `kind`, `parentId`. Use the guarded type labels in the body reader. Direct children only. | Multiple roots allowed. No parent orbit for a root. No children means “None”. |
| Surface and atmosphere | Explicit pack flags, independent of portraits. Air height in m from the relay preset. | Airless Ike has **0 km**. Absent air height stays unavailable, even with a false flag. Gas giants have no landable surface. |
| Radius R and gravity parameter μ | Active pack’s catalog radius in m and μ in m³/s². Reference panel converts lengths to km. | Require valid finite positive values. Keep model parameters for a virtual center out of surface rows. |
| Gravity and escape | **Derived** from local μ/R² and √(2μ/R). Show m/s², multiples of 9.80665 m/s² and km/s. | Label “at reference radius” for stars and giants. No surface claims for special objects. |
| Local space | First positive orbit node altitude in km, as today. SOI is a radius from center in the reviewed relay preset. | Route altitude is a planning reference. Missing nodes or presets stay unavailable. No default parking altitude. |
| Parent orbit | Catalog semi-major axis a in m from center, unitless e, inclination in degrees in the source frame, period in s. Use 21,600 s per Kerbin day or 86,400 s per Earth day. | Keep signs, retrograde angles and zero. Never present an axis as altitude. A moon’s parent can be another moon or a barycenter. |
| More elements, deferred UI | Ascending node and periapsis argument in degrees, mean anomaly in radians and epoch in UT seconds when supplied. Expose frame and epoch together. | Partial data still supports independent facts. No assumed phase, epoch, current position or inferred tidal lock. |

Use the same formatter and source treatment in both workspaces. Pair each value with its unit, retain small nonzeros with significant digits, and align tabular values on the right. Stack long values below labels. “Unavailable” explains a missing or rejected input via the group disclosure. “Not applicable” explains why the property has no meaning here. Preserve literal **0**. Disclose stored inputs, derived formula, applicable patch and source title with a pinned link. Resolve `sourceId`, `periodSourceId`, physical source and relay source separately. Keep imported text inert and use existing URL validation.

### Pack-specific review

- **Stock** uses [physics](../../src/data/stockPhysics.ts) and [orbital rows](../../src/data/stockOrbitalElements.ts) from [KSPTOT bodies.ini](https://github.com/Arrowstar/ksptot/blob/9972b57398742263af12374652799db210395499/bodies.ini). Kerbol is a sourced star with radius 261,600 km and no parent orbit. For ordinary rows the existing patched-conic period is 2π√(a³/μ_parent), using the parent alone. The relay SOI estimate is a(μ_body/μ_parent)^(2/5).
- **OPM 2.2.12** overlays [physical](../../src/data/opmReference.ts) and [orbital](../../src/data/opmOrbitalElements.ts) configuration facts. Prefer an explicit SOI. Eeloo retains Stock art but orbits Sarnus here. Tal is under Wal under Urlum. Respect actual depth.
- **RSS** uses [adjusted radii, μ and SOI](../../src/data/rssPhysics.ts) and [Earth-equatorial B1950.0 elements](../../src/data/rssOrbitalElements.ts). Game UT 0 is 1951-01-01 TAI. Preserve the Earth calendar and giant radius adjustments. RSS and Kcalbeloh relay rows use explicit SOI where provided, otherwise the existing maximum of the estimate, 2R and R + 40 km.
- **Kcalbeloh 1.1.8** uses [supported settings](../DATA.md), [configuration facts](../../src/data/kcalbelohReference.ts), [gravity conversions](../../src/data/kcalbelohPhysics.ts) and [orbit patches](../../src/data/kcalbelohOrbitalElements.ts). Both bases use the default 1× scale, DistanceFactor 1, RealisticStarSize enabled, no HomeSwitch or Principia. Catalog Kerbol becomes 63,245.4 km. Its changed μ recomputes direct Stock child periods. Network retains its own clearance references. Keep the explicit 46,140.9776743941 s Simetra and Simeht periods. Their barycenter’s 10 km virtual radius is not terrain. Kcalbeloh lacks epoch and Efil lacks a reliable mean anomaly. WH-3141 A is under Jool or Sarnus according to base and B under Sera. Disabling them removes both from the tree.
- **Installed packs** use [validated imports](../../src/utils/planetPackImport.ts), [custom-pack limits](../CUSTOM_PACKS.md) and their own flags, nodes, IDs and declared sources. In the [teaching fixture](../examples/custom-pack.json), Ember → Haven → Pebble supplies a moon with a surface and no atmosphere. Its radius, μ, numeric air height, SOI, orbital elements and portrait are unavailable. A matching relay suggestion requires explicit adoption in Network. It never becomes a custom reference.

### Reference versus overrides

Always show the reviewed value first. For a valid difference, give the workspace, effective value, unit and origin separately. The amber capture illustrates an **invented user edit** to Ike’s Network radius, 135 km beside the 130 km reference. No effective value feeds back into the reference. Never use an incomplete draft, a stale profile or a different plan’s edit.

Read [state](../../src/planning/state.ts) through a read-only [store](../../src/planning/store.ts) subscription. Avoid [first-visit seeding](../../src/planning/usePlanningSlice.ts). Compare `relay.profiles` with the reviewed or adopted baseline using RelayPlannerDialog rules. Radius, atmosphere and optional SOI use km there. For Signals use [InterplanetaryPlanner](../../src/components/InterplanetaryPlanner.tsx) and [orbitalOverrides](../../src/utils/orbitalOverrides.ts) for validated `orbitalDrafts`, including Gm and degrees, changed parent-relative period and explicit period precedence. Keep editing and resets in the owning workspace.

### Defer rotation and synchronous altitude

The planner has no reviewed sidereal spin field. The pinned Stock source [defines rotperiod in seconds](https://github.com/Arrowstar/ksptot/blob/9972b57398742263af12374652799db210395499/bodies.ini#L35) for all 17 entries. That is a candidate for a separate, versioned review. Do not equate spin relative to distant stars with solar day, calendar day or orbital period. No cross-pack inheritance.

For a future two-body circular orbit with negligible spacecraft mass, use **local** central μ and absolute sidereal period T in seconds. Center radius r = ∛(μ × (T/2π)²) in m. Altitude h = r − reference R, converted to km. A synchronous orbit matches the spin period. Remaining stationary also requires a circular equatorial orbit in the spin direction and a meaningful rotating frame. Do not imply a safe slot.

Require reviewed spin, positive finite inputs, a meaningful solid reference, known air boundary and SOI, and r strictly above R + atmosphere and below SOI. Apply any selected clearance margin separately per the [relay bounds](../../src/utils/relay.ts). Reject equality, missing bounds, virtual centers, stars, wormholes and unsupported spin frames. Check terrain, moons and other conflicts before any recommendation.

Future fixtures include [Ike](https://github.com/Arrowstar/ksptot/blob/9972b57398742263af12374652799db210395499/bodies.ini#L463) at 65,517.862134808 s, r ≈ 1,263.895 km outside its 1,049.599 km SOI, and [Duna](https://github.com/Arrowstar/ksptot/blob/9972b57398742263af12374652799db210395499/bodies.ini#L419) at 65,517.859375 s, h ≈ 2,880 km overlapping Ike’s orbital range. Test retrograde spin, missing T, invalid μ, unit conversion and both strict bounds. No new calculation ships here.

## Interaction handoff for 16B

### Browse and return

- Use the real header, Bodies current link, system selector and Plans. Keep a 294–360 px independently scrolling rail for A. At the existing compact breakpoint (≤999 px or ≤1279 px with height ≤500 px), use one pane at a time above bottom navigation. At 820 px the reader still fits two columns. At ≤760 px put the parent orbit first and stack sections. Let long paths flow. Keep a short Find body or Results control reachable without reserving a results panel. On very short screens allow the whole heading to scroll and repeat the return action at the end in 16B.
- Use labeled search and native nested lists with independent disclosure buttons (`aria-expanded`) and body buttons (`aria-current`). Avoid partial ARIA tree behavior. Keep the primary targets at least 44 px. Tab and Shift+Tab traverse controls, Enter or Space activates buttons, typing filters without selecting. Announce count and changed record politely. A visible current marker supplements color.
- Search the whole active pack by partial, case-insensitive name. Show the complete ancestor path and, for identical paths and names, the exact ID. Cap visual indentation, preserve semantic depth and reveal parent paths on demand. Retain the pre-search expansion set and offset separately. A zero-result state offers Clear search, keeps selection intact and never substitutes the nearest name.
- Follow the [existing breakpoint logic](../../src/responsive.ts). Preserve focused pane on resize, keep inputs above the software keyboard, allow reflow at large text, avoid animation under reduced motion, and include safe-area padding after the final row. Never crop an actual image to a circle or stretch rings.

| Event | Selection, history and focus |
| --- | --- |
| Direct entry | Restore this configuration’s last valid ID. Otherwise start at a valid hub or first browsable row and expose the choice. Give an empty-state explanation if neither exists. An explicit stale target gets “Body unavailable”, never an automatic replacement. |
| Row or relation | Desktop row keeps focus for repeated lookup. Relationship and compact activation focus the new heading and reset reader scroll. Preserve query, expansion and list offsets. Results returns to the activated hit, or search when absent. In B, Browse bodies toggles the same browser. |
| Clear / Escape | In search, first clear a nonempty filter and refocus input. Restore original tree and offset. Offer Show in hierarchy if the selected result is hidden. Next Escape closes compact browser or B to its trigger. A wide rail stays open. Escape in a source disclosure can collapse it and return focus to its summary. |
| Back / Forward | Proposed transient view stack in the same tab. Snapshot ID, query, expansion, scroll and focused control on leaving a view. Push on opening browser, committing a selection or opening context. Replace transient state for typing and toggles. Back unwinds one view and restores its snapshot. Forward revalidates keys. Plain route entry with no child goes back normally. |
| Ordinary route change | Dismiss transient UI and cache the last independent Bodies snapshot in memory by session and configuration. Let existing route and focus handling run. Return to this snapshot only if still valid. No plan, URL parameter, shared link or schema writes. |
| System change or plan replacement | Cancel preserves all state. On confirmation, invalidate context and stale history, clear query and expansion, announce the new system and require fresh selection for an invalidated ID. Respect existing system reconciliation. Never transfer by name, auto-install or auto-switch for a body link. |

### Context in Signals

[![Duna popover beside a populated orbital map](../assets/body-library-review/popover.png)](../assets/body-library-review/popover.png)

[Full-size touch sheet](../assets/body-library-review/sheet.png) · [Full-size desktop](../assets/body-library-review/popover.png)

Use a native **Body information for Duna** button alongside the map legend, separate from the SVG, endpoints, relay controls and zoom. This example uses the receiver. Resolve [chain references](../../src/components/signals/signalOrbitScene.ts) only for `kind === 'body'`. Node, hop, vessel and relay IDs are distinct from body IDs. Keep this explicit action available to keyboard and touch without hover.

1. Click, tap, Enter or Space opens a named dialog with short reference facts, Close and **View full body details**. Give the trigger `aria-haspopup="dialog"` and expanded state. Move focus inside, keep Tab within the open modal and make the host inert. Escape closes only the top layer. Outside press consumes the whole gesture. On close restore trigger focus without scrolling, or its host heading if gone.
2. Portal outside [SignalOrbitMap](../../src/components/signals/SignalOrbitMap.tsx) and its wheel and pointer-capture ancestors. Isolate down, up and click. A drag, pinch, zoom or placement should never open info. Never dispatch select-node, route or placement handlers on open or dismissal. No interference with existing map shortcuts.
3. Prefer the side clear of the path. Flip and clamp to viewport margins after resize or zoom. Switch to a bottom dialog at compact widths or if space runs out. Bound height by the visual viewport, contain scrolling and account for keyboard and safe area. Provide a visible close target independent of swiping.
4. **Proposed host contract.** Pause playback, leave the original workspace mounted and inert, and open the same reader in an isolated layer. Swap the summary for the reader under a single contextual history entry. Return to Signals or Back from the initial reader dismisses the layer. Within it, Back unwinds nested browsing first. Return to Signals always exits directly. Do not write a plan, change the system or overwrite the independent Bodies selection.
5. Keep map zoom, center, scope and frame, date cursor, time window, endpoints, transients, selected node or hop, pending placement, raw edits and per-panel scroll. [SignalsLayout](../../src/components/signals/SignalsLayout.tsx) and InterplanetaryPlanner own local presentation. [Mission](../../src/workspaces/Mission.tsx) must also retain stops, selected route, view and open breakdown. Keep Mission’s capture-phase Escape and overlay resets out of this interaction. Resume playback only on explicit action.
6. This is future navigation work. Today the router listens to URL changes. A same-URL history marker needs a separate popstate listener, merged history state and an in-memory token bound to `store.getSession()` and pack identity. Invalidate tokens on replacement, don't copy plan hashes, and handle expired entries safely. Do not repurpose legacy CommNet close behavior.

### Other #60 choices

Keep [StopsDialog](../../src/components/StopsDialog.tsx) and [MissionItinerary](../../src/workspaces/MissionItinerary.tsx) checkpoint portraits already present. Defer additional intermediate-stop images and maneuver regrouping. Chronological visits, outbound and return legs, burn basis, start/end states, costs, stops, reserve and totals must remain distinct even at the same body. Retain existing endpoint thumbnails and conditional Signals map art. Defer extra relay portraits. A relay can be an orbital slot and adjacent images can obscure link status or imply a physical body. Keep Basic and Advanced, graphs, propagation and controls unchanged.

## Acceptance tests for PR 16B

1. **Identity and data.** Table-test all configurations and the Haven example against the counts above. Check Stock and OPM Eeloo, Tal’s depth, Noira’s barycenter, both wormhole positions and disabled state, Kerbol’s patched radius, RSS frame, Simetra’s explicit period and Efil’s missing phase. Prove an imported namesake never inherits a reference.
2. **Formatting.** Assert Ike 130 km, air height 0 km, orbit around Duna at 3,200 km, 65,517.862 s before day conversion. Test small nonzeros, invalid inputs, moon versus central μ, six-hour versus 24-hour days and no false terrain or rotation fields.
3. **No mutation.** Snapshot store revision, absent slices, serialized plan, history URL and persisted working copy. Browse, inspect, return and repeat with valid, partial, reset and adopted overrides. Assert equality, separate values and source links. Exercise legacy Body data edits independently.
4. **Navigation.** Drive search, zero hits, duplicate names, nested disclosure, clear, reveal, Escape, Back, Forward, deep return and pack cancel/confirm with keyboard, touch and a screen reader. Test long translated labels, 100 entries, multiple roots, failed images then a valid one, list scroll, focus and a live breakpoint change.
5. **Planner isolation.** Pan and zoom, set date, edit endpoints, pause with a placement draft, open info near each edge, follow a moon then return. Assert camera, date, edits, selection and scroll unchanged. Verify one dismissal produces zero placements or route edits. Repeat in Mission with repeated visits and verify burn order and totals.
6. **Regression gates.** Recheck both navigation layouts, 320 px, landscape, 200% text and a real soft keyboard. Test focus visibility, target size, contrast, screen-reader names, reduced motion and final-row reachability. Run targeted unit and browser regressions, lint, TypeScript and production build with the implementation.

## Evidence and limits

**Design validation.** The [archive installer](pr16-prototype/install.py) mounts [two studies and a contextual fixture](pr16-prototype/BodiesReview.tsx) with [local styles](pr16-prototype/review.css) in a disposable copy. The [capture script](pr16-prototype/capture.mjs) took the 24 linked PNGs, checked visible image decoding, horizontal fit and uncaught page errors, and exercised actual controls in Chromium. I inspected the renders and reran after corrections. The source disclosures, tree, related links, query restoration, focus on resize, and return from the modal reader are interactive mocks. The global pack menu and imported Haven example use the real host in an isolated browser context.

- Scripted checks covered touch and keyboard selection, Escape, clearing to a saved expansion, revealing a hidden Vall, focus after scrolling and switching panes, matched ancestry for Noi and Noira, and the same map camera after Escape, outside dismissal and explicit return. A separate Chromium pass blocked Ike’s WebP and verified the next Duna portrait decoded, restored a 257 px tree offset after clearing search, checked reader and results width at 200% root text on a 390 px viewport, and tabbed inside the popover. It zoomed the map, opened full details, visited Ike and returned to the same camera and trigger. The desktop popover avoids the plotted path. The sheet covers the lower controls while modal. Their availability resumes on close.
- The example override is presentation only. The contextual control is wired only for the Stock Duna receiver. The mock full reader sits over Signals and does not change routes. Browser history, independent route restoration, real override subscriptions, playback and draft preservation, duplicate-name disambiguation, the end-of-page return shortcut, gestures at edges and Mission integration remain specifications. A long modded parent was rendered. An artificial maximum-length name and every permutation of the seven systems were not.
- Local checks included TypeScript on the installed study, lint, local production build without installing the study, Markdown rendering, case-sensitive paths, image dimensions and diff whitespace. The build emitted Vite’s large-chunk warning for the 862 kB main bundle. Inspection of dist found the ordinary Bodies chunk and no study files or markers. The Vite entries and deployment inputs stay unchanged. Product unit and end-to-end gates belong to PR 16B. No hosted results requested.

### Artwork and links

Use [CelestialBodyImage](../../src/components/CelestialBodyImage.tsx) for 28 px thumbnails and the existing higher-resolution WebP for the selected body, with containment and automatic aspect ratio. The 65 unique file pairs are 17 Stock, 15 OPM additions and 33 RSS. OPM shares the Stock 17. Kcalbeloh additions and imported bodies have no approved art. On absent or failed art, use a small optional color marker in lists and text-first identity in detail. Key failure by URL so a failed load cannot hide the next portrait. Adjacent identifying text permits empty image alt text.

Keep [artwork credits, pinned sources and limitations](../ARTWORK.md) with the captures. Stock credit goes to KSP Wiki contributors, Feinbube’s Delta-V Planner (including Duna and Ike), Blaarkies and the documented supplied replacements. Individual Stock rights and downstream redistribution are unresolved. Software GPL coverage does not grant artwork rights. OPM credits Outer Planets Mod contributors under CC BY-NC-SA 4.0. Preserve RSS asset-specific NASA, Solar System Scope and other contributor terms in the ledger. No new planetary imagery was obtained.

The ten distinct catalog URLs and 88 GitHub-hosted artwork references answered HTTP HEAD successfully. The proxy blocked verification of the remaining 42 external references, including Wiki, policy, NASA, Solar System Scope and Creative Commons pages. Reachability alone cannot verify licensing or the original uploader.

### Reproduce locally

Follow the [PR 12 convention](pr12-prototype/README.md) with the project toolchain, the same locked development dependencies and Playwright Chromium. From the design checkout, use an empty directory outside any worktree. The installer checks source hashes and refuses a live worktree or reinstallation.

```bash
design="$PWD"
study="$(mktemp -d)"
git archive 1560ed7d9b693be963251212821fd2eac2901259 | tar -xf - -C "$study"
python3 "$design/docs/design/pr16-prototype/install.py" "$study"
cd "$study"
npm ci
npm run dev -- --host 127.0.0.1 --port 4246 --strictPort
```

Open `/bodies?study=a`, `/bodies?study=b` or `/signals?study=context` on that local server. In a second terminal at the design checkout with dependencies installed, optionally set `CHROMIUM` to the browser executable and run the following.

```bash
REVIEW_OUTPUT="$(mktemp -d)" node docs/design/pr16-prototype/capture.mjs
```

The design decision is the only requested approval. Keep #60 and #112 open and wait for the maintainer’s choice before PR 16B.
