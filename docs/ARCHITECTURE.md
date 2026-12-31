# Planner architecture

[Issue #112](https://github.com/AntonioToni/ksp-deltav/issues/112) records the
maintainer's decisions of 13 December 2026. This document describes the contract
between workspaces. See the [roadmap](V2_ROADMAP.md) for order and gates, the
[release baseline](V1_3_0_BASELINE.md) for reproducible checks and the
[developer guide](DEVELOPMENT.md) for implementation details.

## Shipped in v1.3.0

- Vite builds two static HTML entries at the origin root. Both mount the same
  React/TypeScript application with Material UI, Roboto and the shared dark
  theme. `/` opens the mission map. `/commnet` opens the relay dialog, with
  Network, Deployment, Body data and Signals tabs. The app recognizes
  `/commnet/` and `/commnet.html`. History state distinguishes a map-launched
  dialog from a direct visit. [Route metadata](../src/build/plannerRoutes.ts)
  and deployment metadata are generated separately. The old Pages site
  redirects to the canonical home without forwarding queries or fragments.
- [App](../src/App.tsx) coordinates startup, restoration, plan management,
  imports, pack selection, mission results, dialogs and history. The
  [planning store](../src/planning/store.ts) publishes typed edits and
  commits. It starts with a mission. Radio, relay and Signals inputs can be
  absent until used. A validated replacement owns a detached copy and publishes
  once. A pack switch retains the reconciled mission and resets other slices.
  Lazy **state** initialization coexists with a single initial JS bundle.
- Components consume the directed mission graph, atmospheric and directional
  adjustments, reserve, radio, deployment, orbital and path engines in
  `src/utils`. [Planet packs](../src/data/planetPacks.ts) supply topology.
  The [reference resolver](../src/data/planetaryReferences.ts) verifies system,
  body and parent identity. Custom packs may explicitly adopt a matching
  preset. A matching name alone confers no reviewed physics or maneuver cost.
- The application runs in the browser. Workers serves static files. There is
  no remote plan service, campaign store or game connection. See
  [deployment](DEPLOYMENT.md) and [privacy](PRIVACY.md).

### Existing storage and transport boundary

| Surface | Shipped contract |
| --- | --- |
| IndexedDB | `appStorageKey('ksp-deltav:planning')`, database version 1. `working` at key `current` stores a revision, timestamps, optional named source and a draft or revisioned null tombstone. `named` uses key path `id`, independent drafts, revisions and timestamps. |
| Snapshots | Version 1 working, named and portable kinds in [snapshots.ts](../src/planning/snapshots.ts). Save inputs, raw drafts, explicit zeros, automatic policies, identities, planning/reference fingerprints and evidence for retained dependencies. Recompute results. Local drafts can be incomplete. |
| Share and import | Portable JSON selects any nonempty subset of `mission`, `relay` (includes deployment) and `signals`. Radio accompanies either communication section. Project before validation. A custom system needs an embedded pack in JSON. Built-in links use `#plan=1.gz.…` or `#plan=1.raw.…`, bounded by [planTransport.ts](../src/planning/planTransport.ts). No local names or record metadata travel with a plan. |
| Other browser state | Custom packs and relay mode use localStorage. BroadcastChannel or storage notifications, focus and visibility prompt revision checks. Each native preview has its own origin and `ksp-deltav:preview:pr-<number>:` prefix, including the planning DB, packs, preferences and notifications. Production has no prefix. |

Startup validates storage before allowing writes. A pending share preview can
coexist with restoration while writes are held. Acceptance rechecks compatibility
and revisions before replacing state. Working saves are serialized, continuous
edits debounced and discrete changes committed promptly. An observed revision
is compared **inside** the write transaction. A losing tab keeps its edits and
offers recovery. Saving a working draft never updates a named copy.

## Planning lifecycle (PR 03)

[PlanningLifecycle](../src/app/PlanningLifecycle.tsx) owns one store per
mounted app. Tests can supply a store and bypass working storage. The owner
captures incoming fragments before starting restoration. Its effect creates
the working persistence controller and cross-tab observer together and closes
both on cleanup. Only a validated baseline or explicit recovery choice can
authorize writes. A pending link or file holds a separate write gate.
[Incoming requests](../src/planning/useIncomingPlan.ts) survive workspace
replacement, recheck request identity, packs and revision before applying,
and keep the link through transaction completion or recovery acknowledgment.

The application owns the installed pack list, recovery actions and Manage &
Share plans. Mission and CommNet use the same opener. Each incoming request
gets a fresh dialog. Dismissal returns to an open manager. History traversal
closes the manager, and a standalone preview has no parent to reopen.
A store replacement resets the manager, prompts and workspace together,
including map focus, itinerary visibility, tabs and local drafts. A plotted
Mission replacement on the same reference pack resumes its in-memory map
region and camera. Ordinary navigation
keeps the working store and subscriptions alive. Existing dialogs own named
transactions, sharing and preview details. Pack selection, allowance editing,
estimate help and relay focus remain coupled to the current workspace.

## Shared planning configuration (PR 04)

[createPlanetarySystem](../src/data/planetarySystem.ts) takes the active
pack object and needs no planning store. It builds one reference resolver
and passes it to the orbital catalog. The result exposes the pack, reviewed
configuration and body hierarchy through the resolver, grouped selectors,
stellar references, relay presets and sources, and the catalog's calendar
and orbit data. Memoize by pack object at the consuming boundary. CommNet
does this on first opening and passes the same system to Signals. A Bodies
view can construct it independently without initializing any planning inputs.

Use the resolver's `relayPreset` for reviewed defaults. A custom system starts
with manual inputs. A structural match from `matchingRelayPreset` is only a
suggestion. Explicit adoption stores the baseline in the relay body draft.
Edits to physical values stay separate from that baseline. Signals applies
orbital overrides to its own calculation inputs. Neither changes the catalog
or the reviewed home orbit used for radio calibration.

`RadioPlanning` in the application store owns the persisted radio settings.
[useRadioConfiguration](../src/planning/useRadioConfiguration.ts) subscribes
to that slice alone. Pass `observe` to read without publishing defaults or
`visit` on first use of a communication planner. Restored inputs win.
[deriveRadioConfiguration](../src/planning/radioConfiguration.ts) converts
the raw strings for calculation, preserving invalid drafts in the store.
It resolves profile catalogs and occlusion policy, DSN extension and powers,
sources, range, damping and science settings. Automatic damping uses the
maximum effective DSN power. DSN 4 fallback affects display and calculation
only. Profile changes leave unavailable parts and saved arrays intact.

Network and Signals subscribe independently and render the same DSN and
Kerbalism controls with their own styles. Network and Deployment share relay
inputs. Network Body data follows the active relay body. The legacy CommNet
Body data tab also supports browsing stars without changing that body.
Mission stops, Signals endpoints, relay hops, loadouts and sampling controls
stay with their owners. A Signals-only import leaves relay inputs absent
until a relay section opens. Network leaves Signals absent until visited.

Keep consumers keyed to the pack and application replacement boundaries.
A pack switch resets communication inputs and retains the reconciled mission.
A validated replacement publishes the supplied slices together. Both advance
the store session so old field callbacks cannot edit the new plan.

## Time and transient observations (PR 05)

[Game time](../src/utils/gameTime.ts) uses finite UT seconds. Numeric zero,
fractions and signed reference times are valid. Calendar display is a
separate question. `utToGameDate` returns null outside years 1–9,999.
Kerbin starts at Y1 D1 with 426 six-hour days per year, so negative UT
has no Kerbin date. RSS uses Gregorian years, 24-hour days and the UTC
1951-01-01 epoch. Earlier supported dates have negative UT. Keep using
`parseCalendarDateDraft` and `gameDateToUT` for input and validation.
Display precision never sets the authoritative UT.

- [Campaign time](../src/utils/campaignTime.ts) is an explicit choice.
  Manual time comes from the caller and works offline. A live selection
  reads the current observation on demand. Only a fresh sample supplies
  UT. Suspend on loss or staleness without advancing UT by wall time,
  falling back to manual time or copying the last observation.
- [Signals inspection](../src/planning/signalTime.ts) derives hypothetical
  time from the existing Signals draft. Actual and reference geometry can
  use dates. Manual radii use phase and manual distance needs no clock.
  Phase uses signed `referenceUT`. Date uses `ut` for the marker and
  `windowUT` for the graph. Finite edits and entering date mode anchor the
  window. Graph navigation and extrema change only the selected time.
  Retain incomplete numeric, calendar and position text, independent
  angles, fixed angles, sweep body and path phase anchor. Calendar errors
  still belong to date entry. Inspection cannot move either campaign clock.

### Read-only provider boundary

A [TelemetryProvider](../src/telemetry/provider.ts) discovers an inventory
on explicit connection, reports loss, reads UT and optional positions for
bodies and bounded groups of selected vessels, and releases resources
on disconnect. Single-vessel providers retain their original contract.
The [in-memory owner](../src/telemetry/session.ts) accepts one outstanding
read. It starts disconnected, accepts approval and verification progress,
then waits for the first sample. Call `read()` at use time. Only the local
diagnostic page schedules reads. The owner has no automatic reconnection,
global subscription or application startup work.

Each reading carries the provider and source, a unique connection token,
the provider's game session and confirmed system key. Handles belong to
that inventory. Names may repeat. Neither handles nor load counters
establish persistent identity across docking, saves or restarts. A provider
must recheck the session and system across the read and signal known
changes even when UT advances. The future application owner calls
`changeSystem` on configuration changes. The key must reflect verified
compatibility including hierarchy and physical evidence. The synthetic
Stock fixture uses a fixed key.

Discovery establishes a complete bounded inventory, independent of the
authored three-relay limit. The [observation policy](design/PR14_DIRECT_KRPC_PROVIDER.md#observation-policy)
bounds detailed selection, background tracking and analysis separately.
A future map can filter visible markers independently. `readBackground()`
returns bracketed display positions without motion checks. Only
`readAnalysis()` exposes a fresh analysis group with all participating
vessels and bodies checked together. Never join separate samples for
signal calculations. Each channel retains one result. A cancelled or
over-budget group publishes no vectors. An intact session may retry with
fewer objects, but identity, frame and protocol failures end both channels.
The local game caps are 1,000 discovered, 50 tracked, 10 detailed and 10
coherent. The [matched measurements](design/PR14_KRPC_BENCHMARKS.md)
support a provisional two-second background wait after completion.
Five and ten seconds deliberately leave gaps under the three-second
request-age cutoff. A high-warp skew rejection with a verified session
withholds that batch. A future map must hide unavailable observations
and distinguish a gap from loss requiring explicit rediscovery.

Age is monotonic local milliseconds since request start. At the configured
threshold `read()` reports stale and hides the entire payload. New samples
may have equal UT during pause or large forward jumps in warp. A backwards
UT within or between read brackets, invalid sample, incompatible system,
session change or provider error ends the session. Reconnect explicitly,
rediscover and reselect. Connection tokens and request sequences discard
obsolete completions, including changes away from and back to one vessel.

One batch shares the observed UT bracket, origin body, orientation,
handedness and rotation convention. Positions use meters and optional
velocities use m/s. Missing fields are unavailable. Check capabilities
before requesting vessel data. Never combine frames or pass raw provider
vectors into planner geometry. kRPC uses left-handed axes, while Signals
uses right-handed geometry. A moving or rotating origin also affects
velocity. See the [frame research](research/KRPC_DIRECT_FEASIBILITY.md#frames-and-accuracy).

The owner has no access to planning, installed packs, storage, analytics,
exports or links. [Isolation tests](../src/planning/workingPlanPersistence.test.ts)
exercise the real store and autosave controller. In [tests](../src/telemetry/session.test.ts),
pass `createMockProvider().provider` to `createTelemetry` with an injected
elapsed clock. Connect, start `observe()`, call `mock.pending.deliver(utS)`
or `fail()`, then await the read. All mock observations are synthetic.

The [direct provider](design/PR14_DIRECT_KRPC_PROVIDER.md) uses the
existing owner and one dedicated worker per explicit connection. Local
diagnostics select a pinned 0.8.0 / protocol 2 or 0.9.0 / protocol 3 client.
Only the matching worker opens. No fallback or automatic reconnection
occurs. Each wire format has its own discovery and handle checks. The
worker checks actual named calls against the same procedure list before
sending. The owner sees normalized session identities, never SDK objects.
Both paths verify an exact [planetary graph](design/PR14_KRPC_SYSTEMS.md)
before requesting vessels. The local diagnostic owner can recognize Stock,
OPM or their reviewed Kcalbeloh extensions. Explicit expectations remain
strict. Factor, wormhole presence, root, scale, orbital phase, signed state
and period checks belong to discovery, outside planner pack resolution.
The verified ID travels with the session, frames and observations. Failed
matches withhold even UT and leave only an explicitly copyable, bounded
compatibility explanation. Neither measurement nor diagnostic timing
changes a plan or the offline catalog. One UT bracket covers a group.
An invalid bracket withholds its channel until a fresh read. Stop, hidden
page and loss clear samples. Cancelled work drains with no new dispatch.
Both releases have maintainer-reported Stock results. The
[Windows modded campaign](design/PR14_KRPC_MODDED_REAL_GAME.md) verified
one 65-body configuration on P3 and sampled scoped motion. Independent
signed orientation and dynamic accuracy across all bodies remain open.
PR 15 may integrate validated data into Signals. PRs 17–19 own
campaign storage, standalone editing and
explicit cross-workspace inspection. PR 20 owns live countdowns and
user-directed recovery. None of these integrations ships here.

## Persistent shell and navigation (PR 06B)

**KSP Mission Planner** is the product name for the planned **v2.0.0 —
Mission Control** release. Production stays on v1.3.0 during development.

[App](../src/App.tsx) supplies the persistent shell to PlanningLifecycle.
Route changes swap lazy [workspace views](../src/workspaces/) below the
header. The lifecycle continues to own the store, revision controller,
installed packs, plan manager and incoming requests. Only an atomic
replacement remounts that group of views. An explicit system change resets
pack-specific controls and preserves the active compatible Mission endpoint. No provider starts on navigation.

The [registry](../src/build/plannerRoutes.ts) resolves canonical paths,
HTML entries and trailing slashes. [Navigation](../src/app/navigation.ts)
uses real links and one History API writer. It preserves unrelated query
and hash state, lets the browser handle modified clicks and focuses the
active link on traversal. The legacy dialog keeps its map opener and
Back behavior. A direct close replaces the URL with Mission. Accepted
portable imports replace the current URL before the store publication.
A document-local receipt distinguishes an accepted entry while its
transaction settles. Reload still recovers an uncleared fragment.

The store publishes a first visit once without scheduling an autosave.
The next edit or explicit save includes visited inputs. Signal inspection,
ordered relays, radio settings and raw numeric and calendar drafts outlive
their views. Closing a workspace drops view-only controls and stops its
sampling effects. Returning remounts the view and recomputes its results.

| Entry | Transitional implementation | Later ownership |
| --- | --- | --- |
| `/` | Existing map, configuration dock, controls, estimates and breakdown | 07–08 |
| `/network-deployment` | Network, Deployment, effective body inputs and preset editing | 09; 10–11 deferred to prospective v2.1.0 |
| `/signals` | Dedicated Signals layout with shared InterplanetaryPlanner, radio and pack references | 12B, extended in 13 |
| `/timeline` | Local campaigns, manual interventions, Agenda and Checklist | 17–20 |
| `/bodies` | [Searchable Body Library and contextual details](design/PR16B_BODY_LIBRARY.md) | 16B |
| `/commnet` | Crawlable compatibility entry with dialog, tabs and workspace links | 22 parity review |

## Responsive workspace layout (PR 07)

The persistent shell groups the KSP Mission Planner brand, the five
workspace anchors and the global planning actions. Anchors use native
modifier clicks, browser history and `aria-current`. Network can use a
short visual label while keeping its full accessible name, Network &
Deployment. Every workspace offers the same planetary configuration menu.
It identifies the complete active pack, offers quick changes between base
systems, lists other built-in configurations and installed packs, and opens
the pack manager. Quick base changes retain compatible add-ons and settings
using the existing registry. Interactive switches preview the losses from the
same reconciliation used to apply the switch. They ask for confirmation only
when existing inputs would be discarded. Cancelling leaves the working plan and
its revision intact. Crossing between the top and bottom navigation preserves
focus on the equivalent workspace link.

Plans stays visible. GitHub and About are direct icon actions from 1536 CSS
px and use More at constrained widths. Landing & Capture stays in Mission.
Network & Deployment and Signals are the primary communication workspaces.
About links to the combined legacy planner at `/commnet`, preserving its
dialog, direct-entry behavior and aliases.

### Space and breakpoints

- At 1000 CSS px, two 300 px panels can leave 400 px for the primary view.
  The desktop navigation can take a second row at constrained widths
  and sits beside the brand and global actions from 1200 px.
- Below 1000 px, or up to 1279 px when height is at most 500 px, use
  bottom navigation. At 320 px each destination has 64 px before insets.
  The icon and label stack below 600 px. Short landscape uses inline
  labels in a 44 px navigation row.
- The primary view and desktop results occupy the full workspace row.
  Bound the results column and the width of dense dock controls
  separately. At 1920 × 1080 the Mission map keeps 1500 px beside
  results. The previous row cap left the map 1095 px.
- The shell uses dynamic viewport height and all four safe-area insets.
  Navigation, actions and results headers remain reachable outside
  scroll containers. At less than 410 px in the map and results row,
  results take that row to keep controls reachable in short landscape.

### Integration contract

Use `WorkspaceLayout` with primary content as children. Configuration
defaults to a collapsible left column and may instead use a bottom dock.
Results are controlled by the consumer through `open` and `onChange`.
Optional slots include local actions, compact summaries and lower
content. Missing panels reserve no columns. Use independent collapse or
expansion where it gives users useful control over space.

Network & Deployment uses the workspace shell and its compact breakpoint with
a dedicated layout. The desktop has two pinned, independent side scroll
regions and stacked geometry in a central scroll region. The existing dock
and dismissible-result contract remains available to other workspaces without
changes. Compact Network uses one mounted, visible region at a time with
persistent view controls and a coverage summary. Focus, view selection, panel
scroll and Deployment details belong to the presentation and do not write to
the planning store.

The dedicated route and the legacy CommNet dialog use the same relay editor.
Setup owns shared constellation fields and the effective Body data used for
calculations. It exposes the reviewed baseline, manual overrides, explicit
preset adoption and calculation-specific help. PR 16 owns the broader Bodies
reference experience, including large portraits, parent and satellite
relationships, hierarchical browsing, physical and orbital characteristics,
stellar data and attribution. Contextual navigation to a selected body also
belongs to PR 16. The legacy CommNet tab retains its full celestial browsing
experience until the planned legacy retirement.

The Deployment card
owns carrier direction and clearance, and its full-width details show the
current result. Opening the dedicated route initializes Radio and Relay as
before, and Signals inputs remain lazy. Existing working, named and portable
plans therefore use the existing records, including raw per-body drafts and
rotation.

Mission pins a two-row bottom dock on desktop. Trip mode sits above the
paired endpoints. Landing & Capture aligns above Destination and still
applies to the full mission. Route actions sit above reserve, and the trip
budget and Maneuvers disclosure share the right edge. Fixed slots for the
reference comparison and route status keep the dock and fitted map stable
through mission edits. The budget dialog gives
base, reserve and rounding. The dock displays the total and applicable
pre-reserve reference comparison.

The right-side itinerary fits short results and caps long results to its
own scroll region below the persistent Sources & assumptions and direction
actions. It presents directions, planned checkpoint portraits,
connected maneuver rows and subtotals in route order. Source and adjustment
dialogs preserve the result position and restore focus. On mobile, Setup
collapses in one action. Maneuvers uses the dock’s space and closing it
restores the prior Setup state. A compact budget is available while Setup
is hidden. Responsive transitions keep the mounted map and its camera.

Itinerary visibility, scroll and selection focus are transient. The
presentation reads the existing memoized route and budget and shares the
same application-level planning store, restoration and pack-switch rules.
[Mission review and implementation](design/PR08_MISSION_WORKSPACE.md)

Disclosures expose visibility and the controlled region. Escape and close
return focus to the disclosure. Sheets are non-modal and leave pointer
gestures to the map. Portal dialogs retain their own focus and Escape
handling. Keep simple scrollers or different arrangements for workspaces
whose content calls for them.

### Shared visual conventions

Use the existing dark surface tokens for the map, shell and panels. Use
divider borders to show the boundaries of adjacent surfaces. Set tabular
numerals for aligned costs and totals, and reserve prominent cyan for
current destinations, primary actions and important totals. Indicate the
selected destination, tab or segment with a restrained surface fill and
foreground color. Reserve borders for structure, control outlines and
keyboard focus. Omit decorative selection underlines. Keep labels
short, use consistent 18–20 px action icons, and use compact spacing
that leaves 44 px touch targets on mobile. Show a visible focus outline,
and pair tooltips on abbreviated actions with accessible names. Keep
frequently used controls in the workspace and put supporting actions in
a menu or dialog. Use scrollable panels and progressive disclosure when
their content benefits from them. Keep route descriptions off persistent
action rows where the map already communicates the route. Retain source
attribution, assumptions and actionable warnings in their relevant context.

Keep display state transient. The planning lifecycle owns the store,
incoming previews, installed packs and writes above these components.
Replacement resets the presentation subtree. Mission keys its layout by
pack and clears incompatible breakdown state on pack changes. No layout
preferences enter plan snapshots, links or browser storage.

`useVisualViewport` follows a reduced visual viewport at normal zoom,
coalesces updates per animation frame and scrolls the focused field into
view. Pinch zoom stays under browser control. Chromium viewport, inset
and reduced-motion tests cannot establish physical keyboard behavior,
iOS Safari toolbar changes or hardware cutout geometry. Check these on
devices before release. See the [review gallery](assets/responsive-review/README.md).

## Approved v2 direction

The layout and interaction model are approved. Control inventories, component
placement, breakpoints and accessibility still need review with actual data.
Directory names below are proposed boundaries. Extract incrementally and keep
existing working modules in place until their consumers need to change.

### Shell, services and lifecycle

| Proposed home | Responsibility |
| --- | --- |
| `src/app/` | Persistent shell, typed History API registry, global dialogs, restoration and incoming-plan controller. Own one planning store and the lifetimes of shared services. |
| `src/workspaces/` | Lazy UI entry points for Mission, Network & Deployment, Signals, Timeline and Bodies. Each owns its view, transient selection and presentation. |
| `src/components/` | Reuse current controls, visualizations and theme. Share panel sizing, collapse, sheet positions, keyboard and focus behavior. |
| `src/planning/`, `src/data/`, `src/utils/` | Keep snapshot validation, selectors, reference resolution and UI-independent calculation engines. Share calendar conversion and time-source interfaces. |
| `src/campaign/`, `src/telemetry/` | Separate repositories and events from optional session observations. Define a transport-independent read interface and a deterministic mock before binding any live transport. |
| `src/build/` | Static HTML, deployment context and canonical metadata coordinated with the route registry. |

Restore once, resolve any incoming share, then mount the requested workspace.
Loading a module or visiting a reference page must not seed unrelated inputs or
cause an autosave. Preserve working edits, including invalid drafts, outside
unmounted views. Drop obsolete calculations by input/session identity, clean up
subscriptions on exit and restore focus on return. A failed optional module or
connection must leave manual planning usable.

Use typed commands with an explicit target, identifiers and any UT or snapshot
needed for the action. Validate against the active system before changing
state. Examples include applying a selected constellation, inspecting a body,
opening Signals at an event UT and copying an observed snapshot to planning.
Navigation alone never authorizes a plan replacement.

### Signals Analysis integration

PR 12B uses the existing InterplanetaryPlanner controller and calculations
for both /signals and legacy /commnet. The dedicated workspace presents one
ordered chain in Setup, a map and inspection in Analysis, and current and
sampled performance in Results. Stable chain slot IDs are separate from the
positions resolved for display. New dedicated Signals drafts use the same
inspected UT for Timeline, the map and exact results. The Enter date form
commits through the existing planning action. Camera, tab, window, cursor,
relay disclosure and hypothetical envelope inspection are transient.
Version 1 phase and forced-path inputs retain their calculation semantics.
The dedicated workspace identifies those settings and offers explicit
transitions. Legacy CommNet keeps its existing editor and sampling defaults.

The primary date windows offer 30 days, 1 year, or one orbit of the body with
the longest relevant period in the shared path frame. Days and years use the
active calendar. Sampling retains a separate work budget. Direct analysis uses
refined sampling for short windows and 241 overview samples for long or
highly complex ones. Dated chains schedule 241 samples with cancellation.
Both evaluate the selected UT independently. Moving the cursor does not
resample the window, and the alignment envelope remains independent.

PR 13 extends the resolver for circular prograde relay orbits and validates
generalized 3D link geometry and bounded route sampling. The map receives
positions in a common frame. It can reuse the same renderer when node
positions come from different validated sources. Explicitly review the
snapshot version before storing placed relay definitions.

The dedicated planner adapts direct and network date samples to a shared
chart. Both use bounded obstruction refinement, with unknown graph values
left as gaps and exact cursor evaluation independent of sampled extrema.
Automatic networks can group verified samples by projected alignment in
a common parent frame. The range view derives only from the existing window
and its cursor selects an evaluated UT. Equal-radius spacing previews remain
transient until one confirmed edit updates the eligible relay definitions.

The isolated PR 14 owner binds a [session model](../src/telemetry/krpc/model.ts)
to complete verified discovery. Signed orientation still needs independent
in-game checks. The local Path/System view and bounded history use the
existing orbital engine at explicit dates. A checked clock can drive planned
countdowns. A coherent scoped observation adds selected vessels and measured
ancestry within one interval. Display markers and periodic validation have
independent slots and cannot fill gaps in that interval.

[PR 15 remains gated](design/PR14_DIRECT_KRPC_PROVIDER.md#maintainer-gates).
A future consumer must distinguish modeled links and predictions from
observations, reject expired or uncertain geometry and preserve the original
manual date, pack and authored relays. No session state enters Planning,
storage or shares.
[Signals design and handoff](design/PR12_SIGNALS_WORKSPACE.md)

### Signals exploration after PR 13

After the dedicated Signals workspace and interactive orbital inspection,
evaluate whether antenna choice, science transmission targets, availability
windows and intermediate relay configurations can support useful recommendations.
This is feasibility exploration. Manual Signals and Network & Deployment
remain the v2.0.0 scope. PR 15 telemetry, if approved, continues to use the
separate observation and inspection contracts.

### Workspace contract

Persistent horizontal navigation on desktop and a compact header plus five
bottom destinations on mobile keep the current workspace visible. Global
actions cover planetary system, packs/add-ons, Manage & Share, help and an
optional connection. Keep focused dialogs and Basic/Advanced workflows.
Preserve existing technical geometry, typography, theme tokens and source
indicators. Inventory every control, result, empty state and gesture in v1.3.0
before migrating each workspace, then compare desktop and mobile side by side.

| Route and workspace | Desktop structure and required behavior |
| --- | --- |
| `/` Mission | Keep the actual Delta-V map central, configuration and budget pinned below it, and an on-demand chronological itinerary at right. Preserve waypoint order, repeated visits, trip modes, reserves, landing, capture, directional allowances, estimates and provenance. |
| `/network-deployment` Network & Deployment | Configuration left, existing geometric ring center, performance right and expandable deployment diagram below. Preserve manual arrays, profiles, body drafts, clearance and resonance. Optional constellation search and explicit candidate application (#26, PRs 10–11) are deferred to a prospective v2.1.0. Keep deployment costs separate from mission totals. |
| `/signals` Interactive Signals | Endpoints and ordered relays left, technical interactive 2D projection of existing 3D calculations center, metrics and hops right, graphs and time controls below. Preserve numerical modes, occlusion, direction, direct versus relay comparisons and Kerbalism rates. Distinguish hypothetical and live data. |
| `/timeline` Mission Timeline | Mission list and filters left, wide Gantt view, details initially collapsed on the right, chronological upcoming events below. Offer an agenda on narrow screens. |
| `/bodies` Celestial Body Library | Searchable hierarchy with existing portraits, physical/orbital facts, relationships and sources. Read-only references stay distinct from effective overrides. Show unavailable values honestly. Contextual popovers/sheets must preserve map selection and zoom. Use a scrolling mobile view without a permanent bottom panel. |
| `/commnet` Compatibility | Preserve the crawlable entry and older aliases. Review overview versus workspace landing behavior during routing work. It is not a sixth primary destination. |

Panels collapse independently where useful. Mobile gives the visualization
full width, with configuration and results in collapsed, partial or expanded
sheets. Supply labeled buttons as well as gestures, safe-area spacing, primary
targets of at least 44 px, logical focus and Escape handling. Check pinch,
pan, zoom, keyboard operation, reduced motion, narrow widths, tablet, short
landscape and software-keyboard layouts. Avoid unintended horizontal overflow.

### Navigation, indexing and shared links

Use a typed route registry initially with the History API. Real links must
support direct loads and refresh. Same-document navigation updates the active
workspace, focus, title and route metadata. Restore Back/Forward without
creating history loops. Keep non-plan query and hash state where applicable.
Generate crawlable static content, unique titles/descriptions, structured
data and absolute production canonicals per published page. List canonical
pages once in the production sitemap. Normalize aliases to the approved
canonical and omit fragment variants. Preview pages retain production
canonicals and restrictive metadata, no structured indexing or sitemap.

The six HTML entries use the trusted allowlist introduced in [#120](https://github.com/AntonioToni/ksp-deltav/pull/120)
and synchronized in [#122](https://github.com/AntonioToni/ksp-deltav/pull/122).
Further routes require coordinated entry declarations, artifact validation
and trusted publisher smoke tests.

Handle incoming fragments on initial load, hash changes and history traversal.
Keep the existing preview, explicit accept/dismiss, recovery and write gates.
On acceptance, route Mission-containing shares to Mission, otherwise prefer
Network if relay is included, then Signals. Keep a recoverable fragment until
safe to remove and avoid reapplying a stale request. Production generates
canonical-root links. Previews generate links on their own origin.

### State, clocks and compatibility

| Owner | Durable or transient | Boundary |
| --- | --- | --- |
| Planning | Existing working and named inputs | Active planetary configuration is shared. Network and Signals share radio settings. Body selections, endpoints, relay drafts and map selection remain independent. |
| Campaign | Separate versioned IndexedDB database | Campaign identity, missions, interventions and associated snapshots have independent revisions. Namespace with the same deployment helper. |
| Telemetry | Transient, scoped to a verified session and system | Observation UT, provenance, validity and sample age accompany values. No telemetry-triggered autosave, game writes or credentials in snapshots. |
| Interface | Workspace-local state or separate preferences | Panel state, zoom, filters and active selection do not become shared planning inputs. |

Use the [independent time sources](#time-and-transient-observations-pr-05).
Copying a live observation into planning requires an explicit compatible
snapshot action.

Keep the version 1 database and transport whenever the inputs are
representable. Validate retained body, state, connection, physical and orbital
evidence even when both fingerprints match. Preserve omitted sections,
adopted baselines, overrides, zeros, drafts and tombstones. Do not turn a
failed read into a fresh default save. Keep incompatible or future records
intact for recovery. Recheck installed packs and revisions immediately before
commit. Treat localStorage pack installation and IndexedDB saves as separate
failure points.

Before writing any unrepresentable new fields, review a separately versioned,
rollback-safe store or format. Rehearse v1.3.0 → v2 → v1.3.x → v2 on isolated
origins with old and new tabs, blocked upgrades, malformed/newer records,
conflicts and partial imports. Verify old clients can still use their data
and later clients recover newer records. Rolling back static assets cannot
roll back a user's database. Follow the [operational rollback](DEPLOYMENT.md#pause-rollback-and-resume)
without deleting site data.

PR 13 uses version 2 snapshots for historical orbital routes and version 3
for automatic networks. Both use the isolated working-plan slot. The released
v1 reader retains its existing schema and key. Bounded routing resolves each
candidate edge once per inspected date and shares the radio evaluator with the
refined time graph. See the [placement, routing and rollback contract](design/PR13_ORBITAL_RELAY_PLANNING.md).

### Timeline model (#91)

PR 17 implements the [campaign repository and backup contract](design/PR17_CAMPAIGN_PERSISTENCE.md)
behind a lazy API. Only the Timeline workspace consumes it. Other routes and
plan restoration have no campaign dependency. A separate deployment-scoped
IndexedDB database holds bounded campaigns, each pinned to a planetary
configuration and calendar. Nested missions own ordered events and optional
independent portable plan copies. Each entity has a stable ID and revision.
Compare the entire prior document and a local generation token in the write
transaction. Notify other tabs only after commit. Restore a validated JSON
backup by explicit confirmation into a free identity, preserving revisions.
No planning database, fragment or snapshot format changes are needed.

Missions can have an optional span.
Events carry manual status, priority, notes, provenance, intervention flag,
scheduled UT when known and optional duration. Treat unscheduled work as a
checklist. Passing an event in warp never completes it automatically.

[PR 18B](design/PR18B_TIMELINE.md) connects the lazy workspace to that
repository. One detached draft and a loaded generation feed all three
views. Only an explicit save writes an edit. If another tab changes the
record, compare fields against a fresh generation before reapplying and
saving. The session reference, preparation, filters, inspected time and
selection stay outside both databases. Only validated layout choices go
into deployment-scoped preferences.

A page-local map holds only applied reference UT and preparation per
campaign ID, calendar and local write token. Confirmed edits carry those
settings forward. A fresh generation from another tab can represent an
identical restore, so the session does not transfer them blindly. Working
plan replacement leaves an active Timeline mounted. A declined history
traversal returns to the original entry by signed distance.

The scheduling index compares unrounded UT seconds for planned and active
interventions. Durations use half-open intervals. Zero means a point and
an unknown end only guarantees the start. Preparation extends backwards.
Analyze the complete schedule independently of filters, count pairs with
sorted runs and enumerate partners only for an inspected event. Mission
spans may overlap freely.

PR 19 owns reviewed mission plan capture, generating undated checklists
from route order, deriving releases from a chosen schedule and opening
Signals at an event UT. Keep replacements explicit and review the current
eight-snapshot limit before extending the contract.

### Conditional game integration (#93)

The maintainer approved direct local browser-to-kRPC WebSockets as the
primary v2.0.0 transport and accepted that kRPC cannot enforce read-only
client permissions. The [feasibility report](research/KRPC_DIRECT_FEASIBILITY.md)
and [PR 14 validation record](design/PR14_DIRECT_KRPC_PROVIDER.md) separate
released-core simulations from maintainer flight evidence and remaining
game checks. The local diagnostic entry remains outside production and
preview bundles and CSPs.

1. Establish supported server/client versions, protocol, prerequisites and
   licensing. Test HTTPS to loopback in Chrome, Edge and Firefox, documenting
   Safari, mixed-content, local network permissions and unsupported cases.
   Require explicit connect/disconnect controls, exact allowed origins,
   loopback-only binding and manual in-game approval. Verify refusal and
   revocation. Keep processing local and preserve normal browser protections.
2. Enforce application-level read-only behavior with a reviewed telemetry
   procedure allowlist. Disclose that kRPC itself can grant approved clients
   broader permissions. Upstream read-only permissions are a future improvement.

3. Behind the same provider as the mock, verify UT, system hierarchy, session,
   body/vessel IDs and selected positions against a real game. Establish units,
   frame origin, axes, handedness, epoch and transforms. Compare modeled and
   observed links only with compatible settings and provenance.
4. Exercise warp, clock reversal, scene changes, quickload, save/system changes,
   loss and reconnection. Invalidate stale samples, require compatibility again
   and preserve manual work. Measure overhead at realistic vessel counts.
5. Require successful browser, real-game telemetry, orbital accuracy and
   lifecycle validation before public activation. PR 15 and live PR 20
   depend on a validated provider. Standalone use must pass independently.
   Keep game control, alarm writes and centralized telemetry outside the
   integration. The roadmap calls for direct connectivity without a companion
   app or custom mod. Planetary reference research (#92) cannot establish a
   validated Delta-V map.

## Development and release

Branch from `develop/v2.0.0` for focused feature PRs. Keep `main` deployable
and direct v1.3.x hotfix PRs there. Bring relevant fixes back through reviewed
sync PRs and rerun regression against the resulting merge. Never force-reset
integration. Check [branch and preview setup](DEPLOYMENT.md#v2-integration)
before feature merges. Require [release gates](V2_ROADMAP.md#release-gates)
and a reviewed integration-to-main release PR before production.
