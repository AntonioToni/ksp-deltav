# PR 18C — Contextual actions across the planner

**Decision for Antonio.** Ship A’s small menu for precise pointer and keyboard targets on wide maps, B’s named Actions control and compact-screen sheet, and one shared review step for mutations. Start with **Mission map points and stops**, then **Signals bodies and placed relays**. Leave the established Timeline implementation in place. Keep single-action surfaces direct.

The strongest reason is spatial. A hides 36% less area on desktop in the Mission comparison. At phone size it covers the center of the very route being edited. B gives the map back and makes dismissal explicit. Both take the same number of pointer activations for a matched command. The shortcut saves one activation for adding a stop, ties the existing desktop orbit editor and loses to primary selection for inspection. Keep every current direct control.

## Compare the same action

Open either full-size PNG. Both columns use the same live workspace components, synthetic state, camera and secondary target. **A** is a menu with a short heading. **B** is an object panel with context, grouped commands and a close button. Desktop uses a right-click, phone uses Pick target then tap. The ring marks the proposed subject. The origin, destination and inspected object stay independent.

| Fixture and task | A · direct | B · object actions |
| --- | --- | --- |
| 390 × 844 · Mission, add Duna low orbit | [Phone menu](../assets/context-menu-review/mission-phone-a.png) | [Phone sheet](../assets/context-menu-review/mission-phone-b.png) |
| 390 × 844 · Signals Path, edit relay 1 | [Phone menu](../assets/context-menu-review/signals-phone-a.png) | [Phone sheet](../assets/context-menu-review/signals-phone-b.png) |
| 1440 × 900 · Mission, same point | [Desktop menu](../assets/context-menu-review/mission-desktop-a.png) | [Desktop panel](../assets/context-menu-review/mission-desktop-b.png) |
| 1440 × 900 · Signals Path, same relay | [Desktop menu](../assets/context-menu-review/signals-desktop-a.png) | [Desktop panel](../assets/context-menu-review/signals-desktop-b.png) |
| 1440 × 900 · Signals System, use Jool | [Desktop menu](../assets/context-menu-review/signals-system-a.png) | [Desktop panel](../assets/context-menu-review/signals-system-b.png) |

### Evidence behind the shortcuts

| Review | What to check |
| --- | --- |
| [Add stop on phone](../assets/context-menu-review/mission-review.png) · [reorder on desktop](../assets/context-menu-review/mission-order.png) | Stock Kerbin surface → Duna surface, 10% reserve. An orbit is a different target from the destination. Stop 3 and stop 1 both refer to Mun. |
| [Two near-coincident relays](../assets/context-menu-review/signals-choose.png) · [RSS Earth date](../assets/context-menu-review/signals-earth.png) | 1440 × 900. Name the slot before editing. The graph proposes an inspected UT, with no fabricated prediction. |
| [Noira reference](../assets/context-menu-review/bodies.png) · [Kerbin coverage](../assets/context-menu-review/network.png) | 1440 × 900. OPM + Kcalbeloh, 65 bodies, query “noi”, Simetra–Simeht system. Stock ring. Both are useful counterexamples to putting a menu on every row or orbit. |
| [Narrow 320 × 568](../assets/context-menu-review/edge-320.png) · [landscape 667 × 375](../assets/context-menu-review/edge-667.png) · [200% root text, 390 × 494](../assets/context-menu-review/edge-390.png) | Stock, repeated visits, Duna low orbit. The last two sheets scroll. They cover the guide, so the exact target in the heading matters. |
| [Existing Timeline menu](../assets/context-menu-review/timeline-menu.png) · [Agenda](../assets/context-menu-review/timeline-agenda.png) | Real planner, 1280 × 720 and 390 × 844. Retarget without dismissal. Keep six complete phone rows. |

## Task cost and critique

Count deliberate activations from a ready view, including opening, applying and returning to the map. A right-click, one chord or one tap counts as one. Existing controls were exercised on the unmodified Mission and the actual Signals component. A/B counts follow [the browser walkthrough](pr18c-prototype/review.mjs). These are paths through the UI, with no human timing study.

| Task | Existing | A and B | Consequence |
| --- | --- | --- | --- |
| Add Duna low orbit from the desktop map | 4 · Stops → Select stop on map → orbit → Done | 3 · right-click → Add stop → Apply | Saves a dialog trip. Phone picking takes 4. |
| Edit relay 1 on Path | 2 · expand card → Edit orbit on map | 2 · right-click → Edit orbit | Context keeps the marker in view. From phone Analysis count 3 with picking, 2 from the selected-object control. |
| Inspect the relay | 1 · primary click | 2 · open → Inspect | Preserve direct click, keyboard and tap. |
| Reverse route | 1 · existing control | 3 · open endpoint → Reverse → confirm | The preview is useful for understanding relay order. Keep the existing button prominent. |
| Move the third Mun visit earlier | 3 · Stops → earlier → Done | 5 · open → Manage → stop 3 → earlier → Apply | Existing list wins. Context helps disambiguate a repeated map node. Avoid cascading menus. |
| Back out or undo a reviewed edit | Existing pickers have their own cancel paths | 1 · Escape, Cancel or outside press before Apply. One Undo afterwards | Undo is deliberately limited to the last unchanged in-memory result. Existing planner persistence needs an owner check before offering it. |

**Space.** At 1440 × 900 the Mission plot was 1440 × 710, Path 737 × 414. At 390 × 844 they measured 390 × 452 and 368 × 354. Both alternatives preserved those rectangles on opening. A occupied 254 × 259 in both matched tasks. B occupied 324 × 315 for Mission and 324 × 319 for the relay, widening to 370 on phone. The larger surface shows the current path or the relay’s 17 Gm orbit and RA-100. On desktop it also covers more junctions and graph controls. On phone the sheet hides the budget or time controls until dismissed. No matched opening covered its guide center. The dialog can still cover an adjacent object. Dismiss or retarget via an exposed point before opening that neighbor.

**Rendered critique.** Applied Impeccable’s hierarchy, interaction and accessibility guidance with independent screenshot and source reviews. The local context launcher was unavailable. The review used the existing planner contract and rendered panels. Early controls obscured Ike and the narrow Duna target. Moved the desktop trigger beside camera controls, folded the short-screen trigger into two icons and made relay placement prefer the space below the stroke. Removed the fill that implied Set origin was recommended. Separated destructive actions and moved initial confirmation focus to Cancel. Preserve the word “Actions” or a target name wherever possible. The small crosshair needs an accessible label and an explanatory hint, especially in the icon-only case. B’s close button and 48 px command rows are easier to identify than A’s outside dismissal and 44 px rows. No long-press gesture is needed.

## Surface inventory and delivery matrix

“First” denotes proposed PR 18D work. Secondary rows require target and accessibility parity first. Every accepted row keeps its existing primary behavior and uses the keyboard and touch routes described here. Excluded rows keep native context menus.

### Mission

[Map](../../src/components/DeltaVMap.tsx) · [Camera](../../src/components/useMapCamera.ts) · [Mission commands](../../src/workspaces/Mission.tsx) · [Stop chooser](../../src/components/StopsDialog.tsx) · [Itinerary](../../src/workspaces/MissionItinerary.tsx)

**Today.** Right-click is native. Hover or focus inspects a node. A tap, click, Enter or Space assigns the active origin, destination or pending stop. Picking an origin arms destination. Escape leaves stop picking. The SVG body names ignore pointer input. The map captures primary drags at 5 CSS px and two-finger pinch, then suppresses the click. Wheel zoom leaves Ctrl/Meta and map controls alone. Keep zoom, Fit, the dock and the phone Setup and Maneuvers sheets. Each burn already has keyboard, touch and pointer provenance.

**18D access.** On a focused node use Menu or Shift+F10. Offer the same actions for a selected point by button and touch sheet. Keep the existing searchable stop chooser, endpoint controls and direct picks. A secondary target can differ from both the active endpoint and the currently selected node. Preserve the region, viewBox, picker, dirty inputs and open breakdown until an action succeeds.

| Target and action | Guard, command and result | Priority and owner |
| --- | --- | --- |
| Exact point · Set origin / Set destination | Disable the current value. Preview A or B, route direction and budget. Reuse Mission field updates with an explicit side. The primary pick handler depends on the armed side. | 18D first · Mission |
| Body · Set origin / Set destination / Add stop | Require a reachable map point. Reuse the stop chooser’s node options for a new endpoint chooser. Keep encounter, orbit, elliptical and surface distinct. Never guess from a portrait. | 18D after node parity · Map |
| Point · Add stop / Insert before… | Offer insertion only with existing visits. At four show “All four stops are in use.” Choose the exact occurrence, preview and apply one ordered list via changeStops. | 18D first · Mission |
| Stop badge · Manage visits | Choose by node, occurrence and listed position. Move earlier/later disables first/last boundaries. Confirm removal with the named stop and recalculated trip. Keep existing Stops arrows. | 18D after occurrence tracking · Stops |
| Point or body · View body information | Open the existing body inspector with exact configuration and return focus. Missing reference stays unavailable. | 18D first · Body navigation |
| Maneuver · Show maneuver details | Keep the existing focusable hint, Sources & assumptions and native text menu. A one-command menu adds work. | Reject extra menu · Itinerary |
| Body · Open in Signals / Plan a network | Missing cross-workspace contract. Require supported exact system, different endpoints, source and destination draft checks and a field-by-field preview including reset effects. Cancel leaves both plans intact. | Later, separate approval · receiving workspace |

**Try the repeated visit.** With the visits fixture, Mun low orbit occurs at stops 1 and 3 around Minmus. Choose Manage visits → Stop 3 → Remove stop, then cancel. Repeat with Move earlier → Apply order. The map now reports Mun at 1 and 2. Keep the zero-length leg and remaining chronology. Return only flies from B in reverse stop order. A round trip turns once.

**Boundary.** The fixture holds per-occurrence keys beside each waypoint array and preserves keys through its own ordered edits. External list replacement invalidates them. Real plans store node IDs only. Bind commands to session, list generation, occurrence key and position, reject stale owners and discard keys on replacement without changing plan formats. Preserve [route search](../../src/utils/mission.ts), allowances, atmosphere and reserve. The study recalculates previews with those helpers and applies confirmed edits only in memory. Body facts are a summary. Cross-workspace handoffs stop at a proposed field change, with no navigation or planner initialization. PR 19 owns reviewed mission snapshots and route-order checklists.

### Signals · keep the frame and the authored chain

[SignalOrbitMap](../../src/components/signals/SignalOrbitMap.tsx) draws the same chain in Path and System. System adds context bodies. Primary down selects a marker and captures the pointer. A seven-unit orbital drag proposes an edit on release. Empty drag pans, pinch scales, ordinary wheel zooms around the pointer and Ctrl/Meta+wheel stays native. Map arrows pan, marker and hop Enter/Space inspect, and Fit and zoom buttons remain available. No existing right-click handler or hover requirement. On compact screens [Setup, Analysis and Results](../../src/components/signals/SignalsLayout.tsx) are exclusive. Escape in Setup or Results returns to Analysis.

[InterplanetaryPlanner](../../src/components/InterplanetaryPlanner.tsx) owns the commands below. For each eligible focused marker or directed stroke use Menu or Shift+F10. Offer the same actions for the inspected object through a visible button. Keep Setup selects, relay cards, date fields and placement controls as the touch and keyboard fallback. A map point is a separate target from the selection. Resolve ambiguous markers with a named chooser before offering a change.

| Target and priority | Action and guard | Effect and owner |
| --- | --- | --- |
| Context body · 18D first | **Set transmitter** or **Set receiver** for a selectable, distinct body. Keep unavailable DSN transitions in Setup. | Review old → new including antenna consequences. Call `changeBody` for the slot determined by `receivingEndpoint`, including after reversal. Never silently displace the other endpoint. |
| Endpoint · 18D first | **Reverse route** only if the new receiver is eligible. Explain receiver or DSN constraints. | Preview direction and ordered relays. Use `reverseLink` or `reversePath`. Preserve authored IDs and antenna associations. |
| Body · 18D first | **Add body relay** for an eligible unused candidate. At three, explain the cap. **View body information** needs exact pack and body. | Preview insertion before receiver. Extend `addRelay` with an explicit target and no fallback if lost. For facts use the [host return contract](PR16B_BODY_LIBRARY.md). Study shows a reference excerpt only. |
| Placed relay · 18D first | **Inspect**, **Edit orbit**, **Change antenna**. Require the exact authored slot, valid frame for editing and no pending spacing or placement draft. | Focus the node, call `beginPlacement(id)` or open that Setup card. Orbit changes require Apply. Cancel leaves the plan intact. |
| Placed relay · 18D secondary | **Remove relay**. Confirm the named relay and its loadout. If the ID has been reused, dismiss. | `removeRelay` removes only its slot and antenna. Preserve remaining order. Reject delete on mere click-through. |
| Directed stroke · 18D secondary | **Inspect hop**, **Link budget** from the [current scene](../../src/components/signals/signalOrbitScene.ts). Resolve ordered endpoints and active versus comparison status again at execution. | Focus the matching scope or read modeled distance, blockers, strength and available science. Unknown visibility stays unknown. No extra menu for just one inspection action. |
| Empty map · 18D secondary | **Place orbital relay here** requires dated actual orbits, valid stellar region, free slot and compatible antenna. Retain the editable coordinate form. | Apply inverse live SVG CTM and `worldAt`, then `beginPlacement` with the stellar origin. Keep exact radius and angle through preview. [Placement validation](../../src/utils/orbitalRelay.ts) rejects star interiors, failed clearance and out-of-bounds points. No unique inclined orbit follows from a projection. |
| Camera · optional | **Zoom in here** keeps the pointer anchor. **Fit path** or **Fit system** uses current scope. | Map camera only. Retain existing visible buttons. Skip a separate camera menu if placement is unavailable. |
| [Dated graph](../../src/components/signals/DatedSignalChart.tsx) · optional | **Inspect this time**, **Zoom around here**, **Copy date/time**. Require a valid dated interval and no placement lock. | Map horizontal position to UT using live chart bounds. Seek without Apply. The study also tests seeking plus the 30-day preset, subject to calendar bounds. Copy previews calendar and raw UT without touching clipboard. |
| Phase and range · exclude | No date from a hypothetical phase or separation bin. No inferred window, alarm or event. | Primary click and left/right already inspect the dated curve. Sample gaps remain unavailable. PR 19’s event → Signals proposal does not authorize the reverse direction. |

**Review fixtures.** Stock starts in Analysis at UT zero with a forced chain through a 17 Gm, −90° circular relay. The visible direct comparison is intentional. Use System for other planets, the full fixture for three slots, overlap for two relays one degree apart and RSS for Earth dates. The disposable installer exposes existing command closures at the SVG boundary. The 18D implementation should pass typed component callbacks directly. Recheck the plan session, saved inputs, active camera, selected UT, geometry, radio, link direction and editor ownership before execution. Pause playback before resolving the target. Reopening must never resume it implicitly. Reference date drafts, inspected UT and sampled data have different owners in [PR 12](PR12_SIGNALS_WORKSPACE.md) and [PR 13](PR13_ORBITAL_RELAY_PLANNING.md).

### Network & Deployment

[Network](../../src/workspaces/Network.tsx) shares the relay inputs with the original planner. [RelayDiagram](../../src/components/RelayDiagram.tsx) draws scaled geometry, station and neighbor links. Rotate relays advances the ring together. Line hints expose existing descriptions. [DeploymentDiagram](../../src/components/DeploymentDiagram.tsx) explains the shared apsis. The [deployment card](../../src/components/NetworkDeploymentCard.tsx) already provides carrier choices and details. The current right-click is native. Neither diagram is a draggable map.

| Target and action | Guard, effect and accessible route | Priority and owner |
| --- | --- | --- |
| Central body · View body information | Valid body ID and current configuration. Use the existing Body data button and inspector. The study also offers Inspect coverage from the SVG description. Preserve phase and numeric drafts. | Optional 18D · Network. Prefer the visible button unless both actions add value. |
| Ring · Inspect coverage | Only a valid calculation supplies the modeled equatorial result. Keep the results text and Rotate relays button accessible. Do not promise full surface coverage. | Exclude duplicate menu · Geometry |
| Satellite · Move or change one antenna | A shared ring has one set of inputs. An index is neither an independent orbit nor an editable craft. | Reject · Network |
| Neighbor or station line · Inspect link | Match ordered indexes, phase and current result. The study reads a neighbor line description. A future focused list would need the same data and keyboard reach as the hint. A narrow stroke alone fails touch parity. | Defer · Geometry |
| Deployment diagram · Resonance details / release timing | Keep the existing details disclosure and carrier buttons. No actionable time axis. Preserve relative timing only when available. A reviewed release into a campaign needs a distinct confirmation. | Reject diagram menu · Deployment. PR 19 owns scheduled releases. |

### Bodies

[BodyReader](../../src/components/bodies/BodyReader.tsx) and [BodyBrowser](../../src/components/bodies/BodyBrowser.tsx) already offer search, tree expansion, row selection, parent links, compact Results and source disclosures. Right-click is native. Rows can show a reference summary without making the row current. The experiment retains “noi” and identifies Noira by configuration and body ID, even with Noi in the same list.

| Target and action | Guard, effect and accessible route | Priority and owner |
| --- | --- | --- |
| Search result or tree row · View parent | Resolve against the exact library, omit for roots. Use the same change operation as a breadcrumb. Keep the separate tree and filtered scroll positions, expansion and Back entry. Row key or visible reader actions on touch. | Optional 18D · Body browser |
| Related bodies · View body | Parent and child links already do this with one activation. Keep those links and browser semantics. | Exclude duplicate menu · Reader |
| Row or heading · Copy name | Only the resolved display name. Use an explicit button and a selectable fallback if clipboard access fails. Keep native text selection. | Optional 18D · Reader |
| Fact · Copy value with units and provenance | Name the reference or effective value, body, configuration, units and sources. A Network draft never replaces the pack radius. Omit unavailable values, retain true zeros. Study previews Noira’s reference radius, 74 km, with both source IDs. | Optional after source review · Reader |
| Context sheet · Plan from here | Existing full details and return are sufficient. Require exact compatibility and review of any receiving draft first. Never edit reference data or switch systems from a row. | Defer cross-workspace commands · Host |

[Body navigation](../../src/app/bodyNavigation.ts) owns the bounded inspection history and host return. An action surface inside an existing sheet must replace its content temporarily or close first. Keep the host’s map, focus, selection and independent library session intact. The study mounts the reader only and does not simulate browser history.

### Timeline · keep the working chart

[Relay release after a second right-click, 1280 × 720](../assets/context-menu-review/timeline-menu.png) · [Agenda, 390 × 844](../assets/context-menu-review/timeline-agenda.png). These are the real local production build. Stock, Kerbin Y1 D42 02:50, 45 minutes, zero preparation. The 1024 × 270 plot stayed the same size. Agenda fit **six complete events**, with part of a seventh visible. Keep secondary commands in the selected event sheet. A button column on every row would compete with dates and warnings.

[Chart](../../src/timeline/Chart.tsx) owns a single roving Tab stop, arrow and page navigation, Home/End, Ctrl+Home/End, Menu and Shift+F10. Click or tap a marker to inspect, or choose among hits. Drag horizontally to pan. Native vertical scrolling, pinch and wheel remain available. Ruler ticks inspect time. The lane name fits the mission. [ChartMenu](../../src/timeline/ChartMenu.tsx) uses a portalled Material menu and a backdrop that resolves the first element outside its own layer. Keep its narrow lane check. A right-click inside the list stays inside that list.

| Target and priority | Entry and effect | Owner, guard and fallback |
| --- | --- | --- |
| Lane instant · preserve | **Add event here**, **Zoom in here**. Two actions to the prefilled editor. Menu key on lane or marker, or use the ruler and **Add at this time** on touch. | [Chart time](../../src/timeline/chartTime.ts) snaps pointer proposals to minutes, seconds at ≤600 s. Zoom anchors on the unsnapped instant and stops at 300 s. Exact inspected UT stays exact. [Workspace](../../src/timeline/Workspace.tsx) requires a current mission and unlocked editor. Save explicitly. |
| Event or overlap · preserve | **View event**, **Edit event** or **Choose event (n)**. A tap opens the event or the same paged chooser. | Chart resolves all hits in order. Never edit an arbitrary partner. Recheck event revision and campaign token. Discard stale guides after resize, scroll or data changes. |
| Lane label · 18D optional | **Edit mission** via the existing form. Retain primary Fit and keyboard/touch **Manage missions & order**. | [Controls](../../src/timeline/Controls.tsx) keeps ordering in the full list. No lane menu for rename alone. Block changes while saving or reconciling. |
| Agenda / Checklist · 18D optional | **Locate** for dated rows, **Schedule** for undated, **Edit event** and **Change status** through the editor. Tap or Enter on the row already opens details. | [Editor](../../src/timeline/Editor.tsx) retains notes, priority, intervention and duration. No inferred date or silent status change. Keep warnings and preview until Save. Avoid a second actions row. |
| Removal · keep in details | **Delete event** opens the existing confirmation. **Remove start** is a distinct edit with Save. | Workspace checks exact owner, event and revision. No one-click delete. If stale, review changes first. |
| Move or duplicate · exclude from 18D | Reorder through Manage only. Reject filtered ordering, cross-mission moves and cloning shortcuts. | [Campaign commands](../../src/campaign/model.ts) require complete permutations. No atomic reparent command. A duplicate needs new identity, timing and provenance policy. PR 19 owns reviewed snapshots, distinct route checklists, regeneration, release times and event-time Signals. |

**Retarget probe.** [Production baseline script](pr18c-prototype/baseline.mjs) uses a new disposable Chromium profile per size and the planner’s actual restore flow for synthetic fixtures. It checks readiness before input. In each sequence a right-click at 11% of Mun offered Add at 02:50, 42% on the same lane offered View for Relay release at 03:04, then 38% on Duna offered the two-event chooser at 03:02. Each click checked native prevention, accessible name, first focused command, anchor and a single snapped guide. Escape returned to Duna. A further sequence opened Add on Duna at 03:02 and cancelled. Shift+F10 returned focus to the marker after Escape. The relay itself starts at 03:03. The menu’s action time and event time have distinct meanings.

| Events | First open | First two retargets | Warm open median / p95 | Warm retarget median / p95 |
| --- | --- | --- | --- | --- |
| 18 | 28.7 | 28.0 / 43.0 | 22.6 / 29.6 | 26.7 / 34.3 |
| 500 | 62.3 | 33.9 / 28.9 | 24.6 / 30.5 | 26.3 / 34.6 |
| 2,000 | 52.3 | 30.4 / 20.9 | 22.9 / 32.5 | 25.9 / 34.3 |

Milliseconds on Chromium 156.0.8078.79, 1280 × 720. One initial sequence and 20 warm sequences per size (20 opens and 40 retargets, nearest-rank p95). Browser timing starts on the trusted contextmenu event and ends one animation frame after the expected menu has layout. All 180 warm post-input frame intervals measured at most 16.7 ms. The interval before the first callback is included in latency but excluded from the frame-gap count. This is a paint opportunity, with no physical input or display measurement. All warm medians and p95s met the provisional targets. The two larger fixtures use 20 missions × 25 or 100 events. These figures describe the existing development branch built in production mode.

From the repository root with a local production server on port 4218, set CHROMIUM to a compatible executable when using a system browser. Run with an empty output directory.

```sh
REVIEW_OUTPUT="$(mktemp -d)" BASELINE_URL=http://127.0.0.1:4218 node docs/design/pr18c-prototype/baseline.mjs
```

### Native surfaces and legacy compatibility

| Target | Current route and owner | Decision |
| --- | --- | --- |
| Plans, import/export, pack chooser | [PlanningLifecycle](../../src/app/PlanningLifecycle.tsx) owns working-plan replacement, saves and review. Dialogs already have named actions and dismissal. | Native. No shortcut should initialize a lazy slice, save, accept a share, replace a draft or click through a dialog. |
| Text, numbers, notes, links, inputs | The browser owns selection, spellcheck, opening links, editing, copy and paste. A selection can extend across an otherwise eligible row. | Native whenever selecting text or editing. No capture of browser shortcuts or modified context requests. |
| Blank backgrounds and helper charts | Only identified map or lane space with a valid command has coordinates with domain meaning. | Native everywhere else. No shell-wide listener. |
| [Legacy /commnet](../../src/components/RelayPlannerDialog.tsx) | A kept-mounted dialog with its own tabs, tooltip scope, focus, history close and lazily opened Signals. Components are reused by the standalone workspaces. | Opt in at each standalone host. No provider in the legacy dialog. Right-click on the heading remained native. Retain its own Escape, Back, radio drafts and tabs. |

## Interaction contract for 18D

**Domain ownership.** Reuse the [architecture](../ARCHITECTURE.md), [Mission](PR08_MISSION_WORKSPACE.md), [Network](PR09_NETWORK_DEPLOYMENT_WORKSPACE.md), [Signals](PR12_SIGNALS_WORKSPACE.md), [relay placement](PR13_ORBITAL_RELAY_PLANNING.md), [body navigation](PR16B_BODY_LIBRARY.md), [campaign storage](PR17_CAMPAIGN_PERSISTENCE.md) and [Timeline study](PR18A_TIMELINE.md) and [implementation](PR18B_TIMELINE.md). The presenter knows how to display a command, announce a reason and return focus. It should have no imports from those workspaces. The study’s [small interface](pr18c-prototype/contract.ts) uses closures and fixture state for speed of iteration. Production should resolve commands again by key.

```ts
type Trigger = 'pointer' | 'keyboard' | 'button'
type Anchor = { clientX: number, clientY: number, origin: Element, via: Trigger }
type Action<K extends string> = {
  key: K, label: string, reason?: string, effect: 'read' | 'preview' | 'editor'
}
interface Host<T, K extends string> {
  resolve(anchor: Anchor): T | undefined
  actions(target: T): readonly Action<K>[]
  executeIfCurrent(target: T, key: K): 'opened' | 'done' | 'stale'
}
```

- **Capture.** Host-specific discriminated targets carry the exact pack configuration, planning session or campaign token, input identity, view generation, element and current geometry. Include a node or occurrence key, relay ID, directed hop, live projection and point, or mission, event, revision and UT as relevant. The selected object is the default for its button. A pointer chooses the object under it. A keyboard invocation uses the focused object or inspected tick. Never infer a name match. Present all coincident candidates, including hidden partners in a paged chooser.
- **Open.** Only a successful resolution of an ordinary secondary click prevents native behavior. Client → inverse live screen CTM → current camera/world for Signals. Lane client rect and scroll → exact fraction → UT for Timeline. Measure at activation and execution. Do no target search, layout read or state publication on ordinary pointer movement. The prospective anchor and painted glyph must use the same live coordinate frame. A delayed observer reporting that already-current geometry must leave the session alone. Invalidate a real resize, detached row, changed scroll offset, zoom, filter, reflow, route, active pack or plan. A held press cannot migrate to a new target. Cancel it when source identity, frame or primary contact changes.
- **Retarget.** A portal backdrop can look beneath **its own layer only**. Examine the foremost remaining element and its closest participating host. Never search through a dialog, header, editor or another occluder. Replace the session, guide, accessible name, command set, focus origin and anchor together on every eligible second or third click. In-menu right-click stays put. On an unsupported surface dismiss and allow the native menu. Leave Firefox Shift+right-click, browser shortcuts and modified clicks alone, including cases with no dispatched context event.
- **Choose.** Re-fetch the current entity, owner and effective guard before invoking the same host validator and again at confirmation. Abort on dirty replacement, lost target, missing campaign, revision change or an unavailable plan slice. A disabled command includes the reason in accessible text. Support Back inside a chooser without stacking layers. Cancel and outside primary down/up consume the entire gesture, clear the guide and leave the underlying editor, route, date and camera alone. Ignore repeats and touch-generated compatibility clicks. Destructive confirmations identify the specific visit or loadout and initially focus Cancel. No silent persistence, automatic navigation or automatic undo after a later edit.
- **Close.** On Escape close only the top layer. Outside scroll dismisses, internal scroll stays local. On browser Back, route transition or tab switch invalidate before the existing [navigation owner](../../src/app/navigation.ts) handles its transition. No history entries or fragments. Preserve the current dirty-draft safeguards. Restore the latest visible invoker without scrolling, else the selected-object control, then a named host region. A newly opened host editor owns its own focus.
- **Keyboard.** Retain primary Enter/Space. Menu key and Shift+F10 request secondary actions. Use a named menu with one roving Tab stop for A, arrow wrapping, Home/End, Enter/Space and Escape. Disabled items stay readable and cannot run. Tab dismisses and continues from the origin. B and reviews use a named dialog with described summary, native buttons, Close and contained Tab/Shift+Tab. Keep the underlying host inert through the existing modal primitive. On return from a preview restore the previous command. Give the button the target’s name, a visible focus ring and appropriate expanded/haspopup state.
- **Touch and positioning.** Use [compactWorkspace](../../src/responsive.ts) below 1000 px or below 1280 px at heights ≤500 px. Offer named Actions on selection and a one-shot target picker where selecting would mutate the plan. A second tap can disarm. Prefer the visible route. Skip long-press in 18D. Any later experiment must cancel on movement, pan, pinch, second contact or pointer cancellation and suppress duplicate clicks. Use at least 44 CSS px targets. Flip and clamp to the visual viewport with safe-area padding. Prefer blank space beside or below the target, then a scrollable sheet. Keep focus visible with enlarged text, keyboard height, landscape and reduced motion. Ordinary scrolling, dragging, pinch and Ctrl/Meta zoom stay with their hosts.

## Measured study results

Headless Chromium 156.0.8078.79 on Linux, Node 24.22.3, Playwright 1.65.1, two-CPU quota and 8 GiB limit. Local Vite-compiled disposable study, 1280 × 720, reduced motion. Stock Mun low orbit → Duna low orbit and Path relay 1 → Kerbin. Each cell gives milliseconds from a trusted secondary input event through the first frame after the named surface had layout. One fresh-page pair then 20 warm pairs per design and host. Escape between pairs. Nearest-rank median and p95. The frame columns give the maximum warm callback gap after the first callback. No physical input latency inference.

| Host | First open / retarget | Warm open median / p95 | Warm retarget median / p95 | Max frame gap open / retarget |
| --- | --- | --- | --- | --- |
| Mission A | 155.3 / 40.8 | 46.5 / 81.9 | 28.3 / 39.0 | 33.3 / 16.7 |
| Mission B | 130.6 / 39.9 | 30.7 / 84.7 | 28.5 / 51.1 | 16.6 / 16.7 |
| Signals A | 47.1 / 33.5 | 42.1 / 60.8 | 47.6 / 95.8 | 50.0 / 16.7 |
| Signals B | 97.0 / 73.9 | 48.4 / 87.0 | 48.3 / 74.0 | 83.3 / 16.7 |

All warm medians were below 50 ms and p95s below 100 ms. First Mission opens exceeded 100 ms and Signals B lost several frames. Investigate first render, expensive host rerenders and focus/layout work before shipping. The small sample and shared machine are insufficient to rank designs by speed. Reprofile in each real lazy chunk. The separate Timeline data above is for the unmodified production build. There is no 18D production benchmark.

## Reproduce locally

The reviewed #134 head `efe189734767f9606617f824c1680b0a62010999` and development squash `b556f7147ff660eccc83dcca30cb5684486c1e1f` both resolve to tree `aea088ddca96d36a9f1c86d3007cac741d5fcab4`. The two-endpoint diff was empty. The squash parent was `50e5e5342321dc9654a2e421b20e43d3ea60a297`. This study starts from that squash. Preserve the existing #134 tests.

Use Node 24 and the repository lockfile. Run `npm ci` in the checkout if needed. The review run reused an installed tree with the identical lockfile. From the repository root, create a **disposable archive outside any worktree**. The [installer](pr18c-prototype/install.py) rejects a checkout, checks the original entry and patches only the archive. Keep the servers on loopback. Use separate terminals for the two servers and probes.

```sh
base=b556f7147ff660eccc83dcca30cb5684486c1e1f
site=$(mktemp -d)
git archive "$base" src public docs/assets/planner-preview.png '*.html' package*.json tsconfig*.json vite.config.ts | tar -x -C "$site"
ln -s "$PWD/node_modules" "$site/node_modules"
python3 -B docs/design/pr18c-prototype/install.py "$site"
(cd "$site" && node_modules/.bin/tsc -b && node_modules/.bin/vite build && node_modules/.bin/vite preview --host 127.0.0.1 --port 4219 --strictPort)
```

```sh
npm run build
node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort
```

```sh
# Set CHROMIUM to the browser executable if using a system Chromium.
export REVIEW_OUTPUT="$(mktemp -d)"
node docs/design/pr18c-prototype/review.mjs all
node docs/design/pr18c-prototype/baseline.mjs
```

Open `http://127.0.0.1:4219/?host=mission&design=a` and replace `a` with `b`. Use the same query layout for the following fixtures. Reopen or reload to reset. For individual probes use `gallery`, `edges`, `flows`, `controls`, `pan` or `perf` in place of `all`.

| Host | Case | Try |
| --- | --- | --- |
| mission | default or `&case=visits` | Right-click the Duna orbit, use Actions on the destination or pick another target. Try Add stop, Cancel, Apply, Undo. Choose an exact stop occurrence on Mun. |
| signals | default | Open Analysis on compact screens. Try relay 1 on Path and Jool on System. Pan and zoom, then propose a placement in blank space. Cancel the invalid radius. |
| signals | `&case=overlap` or `&case=full` | Choose the second of two markers, cancel a removal or read the disabled fourth-slot reason. |
| signals | `&case=earth` or `&case=phase` | Use the RSS dated curve for Inspect and Copy preview. Phase has no dated shortcut. |
| bodies | `&case=outer` | Compare Noi and Noira. Inspect the long ancestry and copy preview. |
| network | default | Inspect coverage from the Kerbin disk. Compare to the already visible result. |

**Simulation limits.** The disposable [entry](pr18c-prototype/Study.tsx) mounts real workspace components in a reconstructed shell, with local fixtures, existing helpers, local assets and an in-memory planning store. Navigation, pack changes and Plans are outside the study. Only the archive exposes Signals callbacks and focusable body labels. Handoffs and clipboard actions stop at a preview. The shared chooser, undo, focus handling and confirmations are interaction studies. No real file handling, telemetry, in-app switch, deployed entry or synthetic plan in the product. The separate unmodified reference run uses new disposable browser contexts for synthetic planning and Timeline restores. Existing pack data and artwork credits remain in place.

## 18D implementation order and acceptance

1. **UI owner · primitive and contract.** Add a small `src/components/contextActions/` module beside the current controls. Start with a typed host interface, an anchored menu, a compact action sheet, focus return and one owner per open surface. Reuse Material focus and modal primitives, the visual viewport helper and shell tokens. Keep transforms and command enablement in the host. No document-wide contextmenu capture, global action registry, shell import of other workspaces or second planner store. Prove alignment against the existing Timeline as a black-box reference before considering any extraction.
2. **Mission owner · first slice.** In `DeltaVMap.tsx` and `Mission.tsx`, add explicit node targeting, the named selected-object trigger, Set origin, Set destination, Add stop, Insert before and body information. Derive a review of the proposed order, direction, constraints and budget from existing inputs. Confirm once through the current owner. Extend `StopsDialog.tsx` for body choices and repeated occurrences only after stable session keys and replacement invalidation are tested. Keep the unmodified primary route and chooser available.
3. **Signals owner · second slice.** In `SignalOrbitMap.tsx` and `InterplanetaryPlanner.tsx`, opt in only at the standalone boundary. Start with known markers and explicit endpoint or relay review. Keep relay inspection, antenna editing and orbit changes with their existing controls and validators. Preserve authored slots, reversal and active frame. Enable background placement and hop details only after the projection, obstruction and ambiguous hit tests pass. Evaluate dated graph commands independently. Drop redundant commands if the existing path is shorter and context adds no information.
4. **Accessibility and QA owners · release gate.** Exercise both projects, actual touch and keyboard hardware, Firefox and WebKit, zoom, safe areas and a screen reader. Compare the same plots and the six-row Agenda. Profile first open, warm switching and uninterrupted pan with each host independently lazy-loaded. Require the matrix below before replacing any existing path. Keep Bodies, Network and extra Timeline menus outside the first slice.

| Risk | Required regression and owner |
| --- | --- |
| Wrong command after layout or repetition | Component plus browser tests. Delay ResizeObserver through detail closure, open against live geometry, release observer, then induce a real size change. Hold down across reflow, resize before execute, scroll a row, pan then reopen, change filter and delete an event in another tab. Assert one owner, one guide, correct last focus and zero stale commands. Retain all of [timeline-chart](../../e2e/timeline-chart.spec.ts). |
| Route corruption | Mission. Initialize the route explicitly, prove selected nodes and draft, insert before the second occurrence, reorder and cancel removal. Test four stops, invalid routes, return-only, round trip and zero-length legs. Inspect camera, burns, totals, exact plan diff and publications. Test body inspection from an open breakdown. |
| Wrong hop, frame or epoch | Signals. Exercise Path/System, directed and comparison strokes, obstruction, overlapping markers, three slots, unavailable receiver, invalid and fractional coordinates, cancellation, reversal, changed date and paused playback. Check effective antennas, selected hop, raw drafts, camera and proposed UT through re-entry. Keep phase undated. |
| Native collision or unintended persistence | Shell. Leave links, fields, selections, overlays, Plans and legacy close untouched. Before/after compare store identities, publications, missing slices, working record, active pack and URL. Prove modal dismissals consume the click. Preserve the explicit setup in [plan sharing](../../e2e/plan-sharing.spec.ts). No hidden initialization while probing targets. |
| Access or layout loss | UI. Focused Menu and Shift+F10, keyboard traversal, disabled reason, Back, Escape, Tab, touch cancellation, repeated right-click on each edge, unavailable origin, enlarged text, keyboard viewport, reduced motion and screen reader. Keep all commands reachable without hover. |
| Hidden render work | Performance. Assert no command or marker resolution on ordinary drag, no retained observers after unmount, no added eager chunks and no chart height loss. Repeat the matched sample, 500/2,000-event and first-open cases on documented hardware. Keep timing targets advisory. |

**Rollback.** Each adapter must be removable independently. Remove the opt-in trigger and secondary handler together. Unmount its portal, observers and guide. Restore native right-click and leave every primary command, current storage and existing Timeline intact. No data migration or runtime feature flag is necessary.

**Scope for approval.** Approve the interaction contract and the first two workspace slices together. Additional bodies, graph, diagram and lane shortcuts need separate evidence of value. PR 19 retains reviewed mission snapshots, regeneration, distinct checklist occurrences, deployment releases and event-time Signals. Reverse links, including Signals → event creation, need separate scope approval. No 19B commitment, game input, live connection or alarm.

## Validation record

**Existing work.** Both local production projects passed the unchanged 14 chart cases and the corrected plan-sharing case on the first run, 30/30 total, one worker with normal tracing and limits. These include the delayed observer, the first compact click, glyph alignment, a held press, a genuine resize, abandoned pan, stale deletion, duplicate labels, exact UT and three consecutive context clicks. The independent Timeline probe used synthetic restores and measured three densities. The browser suite and reference probe ran on the clean base. The focused unit run passed 227/227 across 11 files.

```sh
npm test -- src/timeline src/components/mapCamera.test.ts src/planning/workingPlanPersistence.test.ts src/planning/planTransport.test.ts src/utils/mission.test.ts src/utils/orderedMission.test.ts src/utils/orbitalRelay.test.ts src/data/bodyLibrary.test.ts --maxWorkers=1
npm exec --no-install -- playwright test --config=playwright.production.config.ts e2e/timeline-chart.spec.ts e2e/plan-sharing.spec.ts --grep 'timeline-chart.spec.ts|rejects a superseded acceptance' --workers=1
npm run lint
npm run build
git diff --check
```

**Study.** All six probe groups passed locally in separate invocations. Tested 1280 × 720, 1440 × 900, 1920 × 1080, 2560 × 1440, 390 × 844, 412 × 839, 320 × 568, 667 × 375, 768 × 1024 and a 390 × 494 reduced viewport with doubled root text. The 667 and reduced views reached the final action by scrolling. At the measured sizes the popups stayed inside the viewport with no horizontal overflow. Verified focus return, visible button and keyboard activation, disabled reasons, native input and legacy behavior, inside/outside presses and changes to the guide, commands and focus across targets. No observed external requests, storage calls under the installed probes, console errors or page errors in the study walkthroughs.

- Both designs preserved three visits on Cancel, changed Mun positions 1/3 to 1/2 on Apply and restored 1/3 on Undo. Body selection went through the exact orbit chooser.
- Both reversed Kerbin → relay 1 → Duna and undid it, inspected hop 0, added Jool and undid it. The panned and zoomed point preview showed 34.003 Gm. Zero radius disabled Confirm. Cancellation preserved camera and authored relay. Also exercised overlapping markers, antenna access and the fourth-slot guard. RSS inspection preserved UT 19158619.50262127 s.
- A separate 32-step ordinary Signals pan changed the camera with zero action-layer mounts or matching selected-object observer notifications. There is no study pointer-move listener. A drag while picking produced no action. The next context request resolved correctly. This is a bounded path check, with no general frame-rate claim.

**Iteration log.** Early runs found a 320 px obstruction and a lost Escape after secondary input over the heading. Both were fixed and retested. One probe initially read default prevention during dispatch. It now inspects the completed trusted event. Another attempted to reach an orbit covered by a dialog. The corrected probe positively requires the dialog to retain its target, then retargets via exposed Mun and Duna. An incomplete walkthrough initially stopped before the remaining fixture functions had been added. Those cases and the combined flow passed subsequently. Strict archive checking caught a nullable body ID. Initial lint reported one mutable-binding error and one hook dependency warning. After corrections the disposable strict build and full repository lint passed. The gallery and timings preceded the final equivalent width expression and const cleanup. The pan probe ran after that cleanup.

**Limits.** Chromium headless desktop and touch emulation only. Playwright launch found neither `firefox-1572/firefox/firefox` nor `webkit-2388/pw_run.sh` installed. Real touch, hardware keyboards, software keyboard, assistive technology and browser-reserved behavior need device review. Tests cover representative cases. The full cross-product remains untested. History integration, cross-tab guards for new hosts, clipboard permissions, pinch cancellation and the complete 18D matrix remain implementation requirements. No unrelated full browser catalogue or hosted checks.

**Build isolation.** The clean base and `48cede012e054180376062df258e757ab0008da6` study checkpoint used the same locked modules, runtime and build inputs. Later changes are review text and PNGs only. Both strict product builds succeeded. The existing large-chunk warning remained. The disposable study also warns about a static import of the planner it directly mounts. Sorted SHA-256 manifests of all 173 output paths, including dotfiles, matched byte for byte. Manifest digest `6bb3503a9315baad6fc4f7fb08f3be4f35b4e80c91372245bfbc9a0e902fedf6`. The [entry list](../../src/build/cloudflare-entries.json), six HTML pages, headers, robots, sitemap and assets matched with no stamp difference. There is no separate Vite asset manifest in this output. No study module, guide selector, review PNG or fixture route appeared in the product. Repeat in each tree after building with `(cd dist && find . -type f -print0 | sort -z | xargs -0 sha256sum)` and compare the two lists. Verified local Markdown paths, table widths, PNG decoding and whitespace.
