# Developer guide

For v2 work, start with the [architecture](ARCHITECTURE.md),
[implementation roadmap](V2_ROADMAP.md), [release baseline](V1_3_0_BASELINE.md)
and [integration checks](DEPLOYMENT.md#v2-integration).

## Local setup

Use **Node.js 24 LTS** and npm.

```sh
npm ci
npm run dev
```

Vite prints the local development URL. The app is entirely client-side and
requires no backend, API credentials, or environment variables.

```sh
npm run build
npm run preview
```

Production output is written to `dist`. All builds use the root path `/`.
Native PR previews use a separate origin and PR-specific storage keys.
Set `VITE_PREVIEW_PR_NUMBER` for both the preview build and its tests. See the
[deployment guide](DEPLOYMENT.md#local-validation) for the matching build and browser
commands.

## Checks

```sh
npm test             # Unit tests for packs, imports, layouts, missions, CommNet, and reserves
npm run lint         # ESLint
npm run build        # Strict TypeScript checks and production bundle
```

Use `npm run test:watch` to rerun unit tests as files change.

The [validation record](VALIDATION.md) documents pinned-source comparisons and
their scope. `missionAudit.test.ts` compares ordered Dijkstra routing with an
independently implemented Bellman–Ford oracle on deterministic directed graphs,
and reserve rounding with exact rational arithmetic. Pack/reference tests keep
source landmarks, unit conversions, parent contexts, atmosphere bounds, and
SOI overrides under regression coverage. The unit suite uses local fixtures;
it does not fetch upstream data or run a KSP installation.

### Browser tests

Playwright opens the planner in Chromium to check selection, budgets, controls,
and desktop/mobile layouts. Install its browser before running the tests:

```sh
npx playwright install chromium
npm run test:e2e
```

The tests start their own Vite development server on port **4173**. To check the
root-path Cloudflare production build instead:

```sh
npm run test:production
```

That command builds the app and starts local Wrangler on port **4175**. The
browser suite covers desktop and touch-enabled mobile configurations.

Outside CI, the configuration can reuse an existing Chromium executable at
`/usr/bin/chromium`. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to use a different
installation. These are optional development settings; visitors use their
normal browser and do not need to install test tools.

On Linux CI machines that also need browser system dependencies, use
`npx playwright install --with-deps chromium`.

### Pull request regression

**Validate application regression** builds the exact PR merge commit once and
tests that root-path build using local Wrangler. It includes fork PRs and uses
read-only permissions without deployment credentials. The native preview
workflow continues to handle preview smoke checks and its separate,
trusted publication flow.

The planner compares the event's verified merge commit with its first parent
and checks that its second parent matches the PR head. Coverage is selected as
follows.

| Changed files | Browser coverage |
| --- | --- |
| Edits to existing `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, or `docs/[A-Z_]+.md` guides (uppercase letters and underscores only) | Header navigation and SEO smoke specs on desktop and mobile |
| Edit to the source banner `docs/assets/planner-preview.png` | The same smoke specs, including an exact image check |
| Edits to individual `e2e/*.spec.ts` files | Both smoke specs plus each changed spec, on both projects |
| Application source, including SEO markup, map UI, delta-v calculations, CommNet, Kerbalism, or planetary data | Complete desktop and mobile suites |
| Deployment infrastructure, dependencies, configuration, shared test helpers, additions, removals, renames, or unclassified paths | Complete desktop and mobile suites |

Any full-coverage change takes precedence over focused changes. An empty,
missing, or unreliable diff, including mismatched merge parents, also requests
the full suite. Application changes remain broad because the map, mission
graph, shared layouts, planetary fixtures, antenna profiles, and signal
calculations cross feature boundaries. Deployment context affects both the
static response and browser startup. The banner is an isolated build input, and
the linked Markdown guides are prose.

Full runs use two shards for each project. Focused runs use one shard for each
project. The **Application regression** check requires a successful build and
every required shard to succeed. Keep both **Application regression** and **validate** required on
`main` and verify the corresponding integration branch settings. Keep the branch up to date
before merging so the tested merge commit reflects the current base. Apply the
`full-regression` label to the final release candidate PR to force both complete
suites even when its diff qualifies for focused coverage. Wait for that labeled
run on the current merge commit. Production always runs both complete suites.

### Browser reliability audit

- Several layout specs set their own viewport widths on both projects, including
  `ultrawide-controls.spec.ts` and the scripted SEO fallback checks. Consider
  running viewport-independent metadata and arithmetic checks once where the
  coverage is identical, while retaining tests for touch, keyboard, responsive
  overflow, and real mobile project behavior.
- PBC and Kerbalism specs combine numerical assertions with interface workflows.
  Keep independent unit oracles and representative UI-to-calculation checks
  when reducing duplicated paths. Keep project-specific menu and touch checks.
- `visual-consistency.spec.ts` asserts exact RGB values, stroke widths, and
  border widths. Prefer semantic state and geometry assertions where appearance
  values are incidental. Keep deliberate visual contracts explicit.
- Several RSS and Kcalbeloh specs write review screenshots to `/tmp`. Move
  manual captures out of routine regression where they assert nothing. Use
  test-attached output for screenshots needed to diagnose failures.

## Project structure

| Area | Location |
| --- | --- |
| Body hierarchy, states, maneuvers, and pack types | `src/types/planner.ts` |
| Stock reference data | `src/data/stock.ts` |
| Shared Stock physical and orbital facts | `src/data/stockPhysics.ts` |
| Shared pinned RSS physical and orbital facts | `src/data/rssPhysics.ts` |
| Shared RSS orbital-reference recalculation | `src/data/rssOrbitReferences.ts` |
| Explicit RSS Mercury/Venus/Mars/Ceres high references | `src/data/rssInnerReferences.ts` |
| Modeled RSS outer parking references and orbital segments | `src/data/rssOuterReferences.ts` |
| OPM and RSS packs, and pack registry | `src/data/opm.ts`, `src/data/rss.ts`, `src/data/planetPacks.ts` |
| Composed Kcalbeloh packs and pinned hierarchy facts | `src/data/kcalbeloh.ts`, `src/data/kcalbelohReference.ts` |
| Directional budgets for documented unpriced links | `src/utils/connectionAllowances.ts`, `src/components/ConnectionAllowancesDialog.tsx` |
| Pinned OPM physical/orbital reference data | `src/data/opmReference.ts` |
| Analytic orbital and vacuum surface estimates | `src/utils/orbitalBudgets.ts` |
| Complete direct planet-pair estimates | `src/data/directTransfers.ts` |
| Complete direct sibling-moon estimates | `src/data/siblingTransfers.ts` |
| Pack and topology validation | `src/utils/validatePlanetPack.ts` |
| Custom JSON imports and browser storage | `src/utils/customPacks.ts` |
| Graph construction and ordered contextual route search | `src/utils/buildGraph.ts`, `src/utils/findRoute.ts` |
| Mission modes, ordered stops, and stage budgets | `src/utils/mission.ts` |
| Reserve calculations | `src/utils/budget.ts` |
| Effective maneuver basis and mission category totals | `src/utils/estimateBasis.ts` |
| Mission budget explanation and source assumptions | `src/components/EstimateInfoDialog.tsx` |
| Shared budget basis labels and colors | `src/components/estimatePresentation.ts` |
| Informational atmospheric-braking markers | `src/utils/aerobraking.ts` |
| Atmospheric capabilities and adjusted routing costs | `src/utils/atmosphericAssistance.ts` |
| Schematic layouts and SVG interaction | `src/components/mapLayout.ts`, `src/components/DeltaVMap.tsx` |
| Persistent shell and navigation | `src/App.tsx`, `src/app/navigation.ts`, `src/build/plannerRoutes.ts` |
| Mission controls and presentation | `src/workspaces/Mission.tsx` |
| Searchable stop editor and reorder controls | `src/components/StopsDialog.tsx` |
| Custom pack import, export, and selection | `src/components/PlanetPacksDialog.tsx` |
| Per-body atmospheric options and landing inputs | `src/components/AtmosphereDialog.tsx` |
| CommNet presets and body reference constants | `src/data/commnet.ts` |
| Stock/RSS/PBC/Kerbalism CommNet profiles and effective DSN presets | `src/data/radioProfiles.ts` |
| Raw signal strength, Kerbalism damping, and automatic calibration | `src/utils/signalStrength.ts` |
| Reviewed Kerbalism home-orbit reference and compatible recovery profile | `src/data/kerbalism.ts` |
| Pinned Kerbalism science rates and single-hop rate calculation | `src/data/kerbalismRates.ts`, `src/utils/kerbalismBitrate.ts` |
| Decimal byte-rate presentation and bit/s conversion boundary | `src/utils/formatScienceRate.ts` |
| Kcalbeloh relay physics and gravity/SOI derivation | `src/data/kcalbelohPhysics.ts` |
| Automatic relay altitude within clearance and SOI bounds | `src/utils/relayDefaults.ts` |
| Validated antenna loadouts and effective power | `src/utils/antennaArray.ts` |
| Relay geometry, antenna ranges, and resonant deployment | `src/utils/relay.ts` |
| Relay workspace and constellation diagram | `src/components/RelayPlannerDialog.tsx`, `src/components/RelayDiagram.tsx` |
| Staged relay and surface antenna loadout editor | `src/components/AntennaArrayDialog.tsx` |
| Circular compatibility and 3D orbital signal input/result types | `src/types/interplanetary.ts`, `src/types/orbital.ts` |
| Circular compatibility presets and verified hierarchy-aware orbital catalog | `src/data/interplanetary.ts`, `src/data/signalOrbitalCatalog.ts` |
| Full source orbital elements and epochs | `src/data/stockOrbitalElements.ts`, `src/data/opmOrbitalElements.ts`, `src/data/rssOrbitalElements.ts`, `src/data/kcalbelohOrbitalElements.ts` |
| Keplerian positions, hierarchy, sweep extrema, and calendar conversion | `src/utils/orbitalGeometry.ts`, `src/utils/orbitalSignals.ts`, `src/utils/gameTime.ts` |
| Single-link strength, distance, and central occlusion | `src/utils/interplanetary.ts` |
| Signals controls and orbital/strength diagrams | `src/components/InterplanetaryPlanner.tsx`, `src/components/OrbitalSignalDiagram.tsx` |
| Theme and decorative background | `src/main.tsx`, `src/components/SpaceBackground.tsx` |
| Browser workflows | `e2e/` |

Maneuvers have explicit directed costs. Ordered route search uses Dijkstra states
containing the node, pending parking-orbit requirement, and next required visit.
It searches the complete itinerary for the selected mission mode, preserving
arrival context across stops and the round-trip turnaround. This prevents
incompatible encounter chaining and avoids choosing a cheap stage that makes the
remaining mission more expensive. Return-only mode reverses the itinerary and
starts independently at the destination.

The search compares route labels lexicographically: first the number of parking
arrivals at unrequested planet/moon bodies, then total Delta-V. For each active
ordered stage, intended bodies are its endpoint bodies and their ancestors, so
required parent-system transits do not receive this penalty. This is a preference
rather than a graph filter: unavoidable homeworld/map links and Kcalbeloh
gateways remain usable. Explicit mission stops request their associated bodies
for those stages. Edge prices, arrival-context rules, and reserve arithmetic
are unchanged. A lower numerical sum through an unrelated reference orbit does
not establish compatible transfer timing or parking-plane orientation.

The preference counts arrival into an unrelated planet/moon parking or surface
state from another body or from that body's encounter state. Moving between
that body's parking and surface states does not add another visit. Central star,
black-hole, and barycenter references are not planetary parking detours. Hand-built graphs
without body hierarchy retain their original Delta-V-only behavior.

Compiled graphs also retain body hierarchy. A complete sibling-moon pair stays
inside one physical parent's system, so it may preserve a pending parent arrival
while moving between moons. It never clears that context or creates a free
interplanetary departure. Graph transformations for atmospheric choices and link
allowances preserve the same hierarchy. Hand-built graphs without body metadata
retain the conservative legacy rules.

`findLowestCostPath` retains the single-route interface; `findOrderedPath` handles
ordered visit sequences. `findMissionRoute` accepts up to four intermediate
states and exposes aggregate outbound/return routes plus their stage slices.
Stage costs restart their cumulative totals locally; the complete mission retains
its full cumulative budget. Reserve calculations remain separate from routing
costs and apply once after the selected atmospheric adjustments.

`DataSource.budgetType` optionally records `reference` or `model`. The estimate
basis helpers classify the effective flown edges: active directional/landing
allowances and atmospheric assumptions precede source metadata, atmospheric descent
placeholders have their own label, and imported figures remain author-supplied.
Classification changes presentation only. `summarizeBudgetBasis` counts every
flown occurrence, including repeated and zero-cost maneuvers, before reserves.
The information dialog separates those totals, the percentage reserve, and any
round-up to whole m/s. Source URLs provide context and do not verify personal
allowances or imported costs.

Atmospheric choices are mission inputs keyed by body ID. **Landing & Capture**
edits an `AtmosphericChoice` draft with separate reference, atmospheric, and
custom landing methods plus an independent capture flag. `toAtmosphericPlan`
translates these methods into the existing landing/capture flags and Delta-V
values. The custom method accepts a finite amount from 0 to 1,000,000 m/s;
its text survives method switches while editing.

Apply commits the draft; Cancel or Escape discards it. **Use map budgets**
stages all landing overrides and capture flags off.
**Restore defaults** stages the active pack's defaults, including the
marked Kerbin reentry assumption only for eligible built-in configurations. Both require Apply.
**Clear route** preserves the applied Landing & Capture settings.

The optional `landingMethod` UI metadata distinguishes an atmospheric zero from
a custom-entered zero after reopening. It changes presentation, not the burn
calculation, and is not part of planet-pack JSON. The existing
`landingPreset: 'kerbin-reentry'` marker retains built-in default provenance.
Pack changes preserve compatible explicit choices, including inactive opt-outs;
RSS and imported packs receive no automatic Kerbin preset.

Contextual mission notices use only adjusted eligible edges in the actual flown
legs. Configuring a body outside that route does not generate a notice, nor does
an unchanged bundled transfer. Each notice's Edit action opens the corresponding
body in the dialog; source classifications and manual-zero provenance remain
available in the budget breakdown.

`getAtmosphericCapabilities` identifies bodies with standalone inward capture or
descent edges supported by the atmospheric markers. `applyAtmosphericAssistance`
copies changed edges into an effective graph before ordered mission search and
returns adjustments keyed by edge ID for presentation. Ideal capture sets those
capture costs to zero; landing replaces eligible descent costs with the entered
allowance, which may be higher than the source figure. The source pack and base
graph stay unchanged, so export and attribution retain the original data.
Comparison uses the selected mission's original powered budget, and reserves
apply to its adjusted total. Atmospheric arrows themselves remain informational:
bundled moon-return, planet-pair, and sibling-moon edges keep their complete costs.
Arrival-context and parking-orbit rules remain part of the same global search.

The Stops editor stores visits in outbound order. Pack changes filter out
unsupported stops, swapping reverses their order, and reset empties the list.
The map shows numbered stop badges, and the optional breakdown pages through
stages to keep long missions compact.
Custom pack stages, built-in stages longer than 17 maneuvers, and narrow or
short-screen breakdowns page through rows in groups of eight. This keeps names,
basis badges, and navigation above the mission dock without page scrolling.

To try a pack without rebuilding the app, open **Custom planet packs** using the
puzzle button beside the system selectors and import its JSON.
The [custom pack guide](CUSTOM_PACKS.md) explains the format and supported
topology, with a complete synthetic example. Imports are validated before use
and stored in a versioned browser-local collection. Storage is revalidated on
load; rejected data or unavailable storage produces a visible message instead
of preventing the planner from opening. Stored packs are separate from the
reviewed, bundled registry. Working and named plans identify the
selected pack and validate it against installed data before restoration.

To bundle a reviewed pack, define its bodies, states, directed maneuvers,
sources, assumptions, and display metadata, then register it in
`planetPacks.ts`. Generic map layouts cover unfamiliar body names and nested
moon systems; optional presets can refine presentation. Add data, topology,
routing, and layout checks for the new pack. See the [data guide](DATA.md) before
changing reference figures.

## Planetary configuration compatibility

The [compatibility API](../src/utils/planetaryCompatibility.ts) supplies the
planetary requirements for the planning snapshots introduced in [#24](https://github.com/AntonioToni/ksp-deltav/issues/24).
It takes plain data and reports compatibility without attaching a saved plan to
the current planner. Live pack switching keeps its existing rules.

1. Call `preparePlanetaryCompatibility` for the exact built-in configuration
   ID, or pass custom pack JSON through its custom input. The custom path uses
   the normal [pack importer](CUSTOM_PACKS.md), including the 1 MiB file limit,
   collection limits, and topology validation, before computing a fingerprint.
   The pack's author-supplied version is descriptive.
2. Record the prepared `identity` and `version: 1` in
   `PlanetaryRequirements`. Capture every body, state, and connection the
   plan uses through the prepared context. Keep the whole record returned by
   each accessor. State identity includes its full ID, associated body, kind,
   and altitude in km. Connection identity includes both state records, the
   directed maneuver kinds, and the source ID. Record both directions of each
   allowance in m/s. A value of `null` leaves that direction unpriced and zero
   is an explicit budget.
3. Before applying a plan, prepare the installed or supplied pack and pass it
   with the expected requirements to `checkPlanetaryCompatibility`. The ID
   and kind must match exactly, including Kcalbeloh's wormhole-specific IDs.
   The result identifies data changes at pack level and returns issue codes,
   item IDs and paths for invalid, unavailable, or incompatible references.
   Use those issues to explain the mismatch and let the user choose a recovery
   path. Inspecting a pack neither imports nor replaces it. Normal import and
   duplicate-ID checks still apply even when a fingerprint matches.

For Network and Deployment, `physicalReference` captures the reviewed
built-in preset and the expected values. For edited or manual settings,
including an explicitly adopted custom-pack preset, record a physical
requirement in `effective` mode with the full effective inputs. Store radius,
atmosphere height and optional SOI in metres, and gravitational parameter in
m³/s². On restore, apply those values directly. An omitted SOI stays unknown
and an atmosphere height of zero stays zero. Preset provenance can be recorded
separately for display.

For Signals, use `orbitalReference` to capture a body's reference context.
Attach any partial `OrbitalElements` overrides in their internal units
(metres, degrees, radians for mean anomaly, and seconds), and any fixed true
anomaly in degrees. Omit an untouched field. A finite zero is explicit where
the field permits it. The contract checks context and numeric validity.
The existing Signals engine still determines which geometries a complete
configuration can calculate and when manual distance is needed. A custom
reference context can describe an absence of reviewed orbital facts.

### Fingerprints in version 1

Both fingerprints use SHA-256 via Web Crypto in a secure context. The input
is the UTF-8 bytes of the versioned prefix followed by compact
`JSON.stringify` output of the fixed tuples below. The result uses the same
prefix followed by 64 lowercase hex characters. JSON whitespace, input key
order, equivalent number spellings, and the sign of zero have no effect.
IDs are exact strings and retain their namespaces and case.

The `planet-pack-v1:sha256:` payload is the following ordered tuple.

| Position | Value or row fields in order |
| --- | --- |
| 1–2 | Pack ID, transfer hub body ID or null |
| 3 | Bodies with ID, parent ID or null, kind, surface flag, atmosphere flag, and effective atmospheric braking eligibility |
| 4 | States with ID, body ID, kind, and altitude in km or null |
| 5 | Maneuvers with ID, from, to, kind, budget in m/s, source ID, and direct-transfer flag |
| 6 | Unpriced connections with ID, from, to, forward kind, reverse kind, and source ID |
| 7 | Sources with ID and declared budget type or null, sorted by ID using code-unit order |

Body, state, maneuver and connection arrays retain their order so changes
that can affect default selections, routing tie breaks or allowance order are
visible. Omitted connections equal an empty array. An omitted direct-transfer
flag equals false. Atmospheric braking eligibility follows the current body kind,
atmosphere and opt-out flag. Labels, names, descriptions, source URLs and
titles, assumptions, colors, map regions, data notices, author versions and
unsupported fields are excluded. The fingerprint still covers all planning
data in the pack, so a change outside the selected route can block automatic
restoration.

The `planet-references-v1:sha256:` payload contains the pack ID, Signals
calendar and epoch year, rows sorted by full body ID, selectable Signals IDs
sorted by full ID, and Kerbalism home-orbit radius or null. Each row contains
the full ID, parent ID, kind, Signals radius and GM, the eight orbital fields
in `orbitalFields` order, and the four local relay inputs in
`physicalFields` order or null if no preset is available. Missing numeric facts
use null. This digest uses the reviewed resolver and the Signals projection,
including configuration-specific reference values and period policies. It
changes when those facts change even if the built-in ID and maneuver budgets
stay the same. Reference source display text and calculation-engine code are
outside the hashes. Version future changes to either projection instead of
reinterpreting old hashes.

The snapshot layer handles size limits, serialization and validation of
mission, radio and other inputs. Recalculate outputs after a successful
restore. A hash checks compatibility and provides no attestation of pack
accuracy or authenticity.

## Planning snapshots

The App owns one in-memory planning store. Its mission, shared radio,
Network/Deployment, and Signals slices hold calculation inputs. The map
subscribes to the mission slice. Relay and Signals subscribe to the slices
they consume. Radio and relay defaults initialize on the first opening of
Relay, and Signals defaults initialize on the first visit to Signals. An
already restored slice wins over the view's seed. Merely capturing the
workspace leaves unvisited slices absent.

The store keeps pack selection with the mission. Interactive pack changes
continue to reconcile supported endpoints, stops, atmosphere choices and
allowances, then drop relay and Signals state. Snapshot replacement follows
a separate path and publishes every supplied slice together. The
replacement remounts workspace presentation while retaining the browser's
Basic/Advanced preference and the installed custom pack list. Calculated
results, charts, focus, selected tabs, and unapplied modal edits stay in
the view. Hidden Signals tabs and closed relay dialogs do not schedule new
orbital samples.

### Version 1 record types

- `ksp-deltav-working` contains `version`, `inputs`, and the #105
  `requirements`. It can hold a missing mission endpoint, blank or invalid
  numeric text, and an incomplete physical or orbital draft. It references
  custom packs that are available separately.
- `ksp-deltav-named` holds an independent working draft with an ID and a
  name. Capturing or updating the working draft never updates this copy.
  IndexedDB adds revision and timestamp metadata to the local record.
- `ksp-deltav-plan` is the portable envelope. A custom system requires one normalized
  `customPack` accepted by the existing pack parser. The format can describe
  an incomplete mission. It rejects invalid authored calculation fields
  such as a partial edited physical profile or invalid orbital override.

Snapshot inputs preserve the live draft text and units. Blank fields,
zero, absent fields and automatic policies retain their separate meanings.
This keeps typed digits and avoids converting authoritative values back
through rounded display text. Automatic relay altitude is recalculated from
the restored body and clearance margin. Only manual altitude stores a value.
Planetary evidence keeps the effective
physical and orbital values in the units of the #105 contract. Per-body
profiles, fixed angles, orbital drafts, and per-instance relay loadouts
serialize as key/value arrays with unique keys. Stops, allowances, antenna
arrays and relay instances preserve their order. A custom body profile
retains the originally adopted preset separately from its edited values.

Signals stores a completed calendar date as authoritative UT in seconds.
An unfinished or invalid calendar edit is held as Year, Day, and Time
text in an optional `signals.calendarDraft`, with an empty `ut`. Working
drafts and named snapshots preserve that text, and the calendar controls
derive any validation errors when displayed. A separate direct UT edit or
navigation to another time clears the calendar draft. Portable plans
require any unfinished calendar edit to be completed or cleared first,
even if relative phase is currently selected.

Portable validation requires the selected UT to be representable in the
pack's calendar when In-game date is in use. The relative-phase reference
UT and the date sweep's window anchor are signed, finite seconds. Retained
time fields outside the selected workflow may be blank or finite and do
not have to convert to dates. Manual link distance uses none of these
time fields.

### Capture and atomic replacement

Call `captureWorkingDraft` or `capturePortablePlan` with the current
planning state and the active validated custom pack when applicable. Call
`validatePlanningSnapshot` on plain snapshot data before applying it.
Validation returns detached planning state or structured issues. An embedded
pack can be examined for preview. Supplying an installed custom pack also
checks the original evidence against that pack and reports a same-ID
conflict.

The same dependency walk drives capture and restore coverage. It includes
selected states, applied atmosphere choices, directional allowances,
retained body profiles, Signals endpoints and relay instances, sweep
choices, fixed angles, and orbital overrides. The #105 checker first
compares the sender's evidence with the candidate reference context.
Coverage then rejects omissions, duplicates, contradictions and orphan
entries. Restore never regenerates the sender's evidence. The consumer
validator separately checks radio and antenna selections, atmospheric
eligibility, direction, numeric constraints, and relay-instance identity.
Working drafts retain invalid text for repair without presenting it as
valid effective physical data.

Once an explicit restore decision is made and the corresponding pack is
available to App, call `store.replace(validated.value)`. The store takes
an independent copy and emits one notification for the new configuration.
The controller should discard obsolete asynchronous validation results
whenever the requested plan or active configuration changes. Allow a user
to resolve incompatibilities by choosing an exact compatible pack or a
fresh working plan with explicitly reviewed inputs. Preserve the original
saved copy. A general field-by-field migration editor is outside this
contract.

### Browser working plan

IndexedDB database `appStorageKey('ksp-deltav:planning')` uses schema version
1. The `working` store holds one record at key `current`. The independent
`named` store uses key path `id`. Preview builds
use their existing PR-specific storage prefix. No calculation results or
dialog presentation state are stored.

A version 1 working record has an opaque revision token, creation and
update timestamps in Unix milliseconds, and a versioned working draft.
The draft may be null for a revisioned tombstone. Replace a record or
write a tombstone with the observed revision in the same read/write
transaction. Transaction completion acknowledges the save. Future clear
operations should write tombstones so a writer that previously observed
an empty store can still detect the change. Named snapshots use their own
revision checks and timestamps. Saving the working draft never
updates a named snapshot.

Startup reads the record before mounting the planner or allowing writes.
The controller validates the saved draft against the installed pack and
applies it with one atomic store replacement. Unvisited relay and Signals
slices stay absent. Validation is discarded if the store changes or a
different restoration request supersedes it. A separate preview gate allows
normal restoration while holding writes, including lazy defaults. Neither
releasing that gate nor using `start('keep-current')` grants authorization
to replace a previously observed durable record.

Accepted state changes are serialized through one save queue. Continuous
edits are debounced and discrete mission changes are saved promptly.
Leaving a field or backgrounding the page prompts a best-effort flush.
An obsolete capture is discarded before writing, and a transaction
already in progress completes before the next write is attempted. Browser
termination can still lose edits whose transaction has not committed.
The snapshot layer reuses prepared built-in fingerprints and reuses a
custom pack preparation only while its JSON content remains identical.

Tabs use BroadcastChannel or a localStorage notification when available.
Focus, visibility, and transactional revision checks cover missed
notifications. When a newer revision wins, this tab retains its edits
in memory. The user can load the saved plan or replace the observed
revision with this tab's plan. If the record disappears or is cleared before
the user chooses Load, the tab keeps its current plan and waits for an
explicit replacement. An ordinary save retry can reuse a revision after
successful restoration, confirmed empty startup, an acknowledged save, or
explicit replacement approval. Observing a revision during a failed
startup restoration does not authorize replacing it. Unreadable records,
unsupported versions, and incompatible packs are preserved while the
planner runs in memory.
When the database itself has a newer schema, use the corresponding
planner version to recover it. The recovery controls can retry a read
or save without clearing browser storage.

Custom packs and the Basic/Advanced preference keep their existing keys.
Only validated, separately installed custom pack data is used for
restoration. For autosave, an active custom pack must match the installed
copy; a session-only pack leaves the previous durable draft intact.
An explicit pack removal may leave a working record referring to that
pack until the new configuration commits. On reload, a missing or
changed pack requires recovery with the original pack or an explicit
working-record replacement. LocalStorage pack mutations and IndexedDB
writes are separate operations and can fail independently. Portable loads check or install the pack before
submitting the working draft to the normal save queue.

### Named plans and working copies

`namedPlans.ts` defines the record rules. `namedPlanDatabase.ts` opens the
same version 1 database and uses the same transaction completion and abort
handling as the working store. Each named record extends the version 1
`NamedPlanningSnapshot` with `createdAt` and `updatedAt` in Unix milliseconds
and a fresh opaque UUID revision. Save as and Duplicate allocate new UUID
keys with `add`. Rename and Update keep the ID and creation time. Only
Update changes the saved draft. Duplicate and Rename retain the original
evidence and inputs, including unfinished fields. Delete removes only the
confirmed revision. Deleted IDs are never reused.

The collection is small by design. A limit of 100 records bounds the list
scan, compatibility checks and transactional name comparisons without an
index migration. Trim surrounding whitespace, reject empty names, control
characters and names over 80 UTF-16 code units, and compare trimmed names
using JavaScript lowercase. The same read/write transaction checks the
source ID and revision, uniqueness and capacity before making a change.
Sort by descending update time with ID as the tie-breaker. Named change
notifications and focus refreshes are advisory. A stale mutation fails
even if a tab missed every notification. Never evict records on failure.

The working envelope can contain an optional local `source` with the
named ID, name and revision. Older drafts are unnamed. Save as, Update
and Rename of the associated revision advance this pointer only after
the named transaction completes. Deleting the associated record clears
the pointer and keeps the inputs. Working autosave persists that change
independently. A quota error, conflict or tab close between transactions
can leave an older working copy or association. Never treat a pointer as
authority to replace a different named revision or to resume a paused
working writer. A missing or newer named revision requires a deliberate
Open or Save as. Reopening validates the saved draft and installed pack
and rechecks the revision before replacing the workspace. An unavailable
pack, unreadable record or unsupported version stays in the list for
recovery. Custom pack data remains outside the database.

Compare encoded inputs against the validated named revision, excluding
timestamps, evidence, derived automatic altitude and map insertion order.
If visiting CommNet seeded a previously absent section, compare against
its default inputs for the saved mission. This comparison never populates
the store. Preserve ordered arrays, manual policies and raw drafts.
Open and New replace the workspace in one publication and enter the
normal working save queue. New keeps the active pack and resets mission
inputs and all lazy slices. A mounted CommNet route can initialize its
ordinary defaults immediately. Browser mode preferences remain independent.

### Selective portable plans

The first published portable format is version 1. Its previously internal
envelope gains required `sections` before release. There is no migration
for experimental payloads, and no change to working, named or database
versions. A file contains exactly `kind: "ksp-deltav-plan"`, `version: 1`,
`sections`, `inputs`, `requirements` and, for custom systems only,
`customPack`. Unknown versions, local records and standalone packs are
rejected. The file name reflects section keys only. No local names, IDs,
revisions, timestamps, associations, preference flags or results travel.

`capturePortablePlan` projects before validation and evidence collection.
`sections` is a nonempty array of unique keys emitted in the following
order. Each key requires exactly its corresponding input slice.

- `mission` carries endpoints, ordered stops, mode, reserve, atmospheric
  assistance and directional allowances. Without it there is no mission
  object or mission evidence. Validation builds the internal default
  mission from the verified pack identified by `requirements.identity.packId`.
- `relay` carries Network and Deployment together, including all retained
  physical drafts, preset baselines, altitude policies and loadouts.
- `signals` carries the directed endpoints, ordered relay instances,
  antenna settings, geometry, overrides, dates and simulation inputs.
  The relay array order already follows the transmitter, even for B → A.

Exactly one `radio` slice is required if either CommNet section is
included. Both consume the profile, range, DSN settings, Kerbalism
calibration and rates. Signals uses its own endpoint loadouts and
occlusion, independently of the constellation or Network DSN selection.
Optional omitted slices stay absent until visited. Automatic altitude
is reconstructed from retained inputs. Blank mission endpoints are valid.
An unfinished calendar draft blocks only exports that include Signals.

Named sharing reads the requested revision with `openPlan`, verifies the
original draft evidence against the installed system and rechecks the
revision before projection. Working sharing takes a detached in-memory
copy. Each projection captures only its dependencies. The receiver checks
the sender's original evidence, coverage and portable consumer constraints.
Compatibility fingerprints detect mismatches and do not authenticate authors.

### Link codec and incoming decisions

`planTransport.ts` emits `#plan=1.gz.PAYLOAD` (native gzip) or
`#plan=1.raw.PAYLOAD` (no compression available). PAYLOAD is canonical
unpadded Base64URL of the compressed or raw UTF-8 bytes of the exact JSON
download. Production uses the canonical application URL. Preview builds
use their own origin and deployment base path. No URL is read from the
payload. The preferred full length is 2,000 characters, with a hard
generated cap of 4,096 including the base. Incoming fragments over 4,096
characters fail before decoding. Streaming inflation stops at 128 KiB.
The decoder rejects malformed streams, bad UTF-8 and unsupported codecs.
Larger plans and all custom systems use JSON only (1.5 MiB file limit
before reading, 1 MiB for the embedded JSON pack under normal importer rules).

`useIncomingPlan` captures the fragment before startup, observes hash and
history changes and invalidates obsolete requests. It holds working writes
while the local record hydrates and the independent preview validates.
Network, Signals and CommNet defer initial planner mounts behind a pending link.
Cancel removes only the recognized fragment with history replacement.
Loading uses the same replacement prompt as Open, with optional Save as.
Immediately before acceptance the controller checks the request, in-memory
state, installed packs and durable revision. Conflict or recovery requires
review. The store receives a single independent unnamed replacement. The
write gate releases into normal transactional revision checks. The link
remains until transaction completion or explicit acknowledgment of an
in-memory load. Refresh before that can offer the preview again. A JSON
recipient must retain the original file. Back or Forward to another entry
can leave a preview without accepting it.

While previewing, a newer working revision in a clean tab goes through
the ordinary restore validator and a second revision read. A notification
alone never establishes a write baseline. An edit during validation, a
missing record or an incompatible draft requires explicit review. If the
change is first detected during acceptance, that acceptance stops and
the refreshed preview needs a new decision. **Review local plan** keeps the
incoming request above the remounted workspace. Save as protects a named
copy. Explicit replacement of the browser copy commits the reviewed local
inputs under the usual revision check while ordinary autosave stays gated.
A pack storage change retires the preview and any pending confirmation.

After validation and consent the registry selects Mission, otherwise
Network & Deployment if relay is included, otherwise Signals. Replace
the current entry before publishing the replacement. Preserve the query
and keep the link on that entry until the transaction settles or the user
acknowledges failure. Never copy a recovery hash to a navigation link.
A visit can initialize default inputs without scheduling a database write.

Embedded packs pass the ordinary importer and the plan must validate
against both embedded and matching installed data. A conflicting ID,
full collection or unsafe local collection blocks installation. Installation
requires explicit consent and a fresh collection check. Web Locks serialize
cooperating portable installers where available. Local storage has no
general cross-tab compare-and-swap. A separate IndexedDB failure can leave
an installed pack without a saved working plan. A failed pack write stops
loading, with no automatic session-only substitution or eviction. A failed
working write keeps the accepted inputs in memory and the previous durable
record intact. Neither operation implicitly updates named snapshots.

## Direct interplanetary estimates

`directTransfers.ts` augments Stock, OPM, and reviewed RSS states with complete
low/high-orbit pairs between non-home sibling planets. `stockPhysics.ts` holds the pinned Stock
physical and semi-major-axis facts shared with the relay catalog;
`opmReference.ts` supplies the OPM contexts, and `rssPhysics.ts` supplies pinned
RSS physical and stellar-orbit facts. Actual body parentage controls
eligibility, so Eeloo participates as a Stock planet and is excluded when OPM
makes it a Sarnus moon. Kerbin retains its homeworld branches. Earth keeps its
Moon, Vesta, and Jupiter map branches; the eight explicitly modeled planetary
references use recalculated Earth rails and local orbital budgets. The
Kcalbeloh composer inherits the selected base pack's added edges
and sources.

Each modeled edge has kind `transfer`, `directTransfer: true`, and source
`direct-interplanetary-model` with `budgetType: 'model'`. Its cost is the sum of
separately rounded departure and arrival burns. The circular, coplanar Hohmann
model describes the planets' stellar orbits; spacecraft endpoints may be low
circular or supported high elliptical references. Stock and the retained RSS
Vesta/Jupiter high-state periapsis energy is inferred from the published
circularization increment and checked for a bound ellipse inside the SOI.
OPM and the eight explicitly modeled RSS high states use the half-SOI
apoapsis before rounding. It does not propagate dated trajectories, planetary
eccentricity, inclination, or parking-plane orientation. Reverse pairs swap the
same nominal components.
See the [data guide](DATA.md#direct-interplanetary-transfers) for formulas,
reference conditions, and numerical fixtures.

These pairs establish their complete low or high destination state. This allows
moon branches to join a parent's high orbit without first circularizing low and
raising the orbit again. Ordinary ordered-stop and return planning still apply;
the added edges do not create free encounter-to-encounter flybys. Legacy
encounter-arrival context blocks a direct departure until the required low orbit
is reached; a complete direct arrival establishes its own bound reference state.
Landing & Capture settings leave their bundled departure-plus-capture price
intact, while separate eligible
captures or landing allowances can change the lowest budget within the selected
itinerary preference. They do not bypass the preference to add an unrequested
planetary parking detour.

The map hides direct connections until they belong to the selected route.
`maneuverPoints` supplies their canonical obstacle-aware geometry, shared by
the static highlight, direction animation, and any braking marker. Reversed
travel uses the same band in the opposite direction. Imported packs can retain
the optional flag through canonical JSON storage/export; it neither generates
new physics nor verifies their author-supplied budgets.

The complete-pair generator stores common model assumptions once at pack level,
with a concise model note and all endpoint/component details on each maneuver.
Export retains both levels. The formatted RSS pack remains importable under the
existing 1 MiB limit; the limit is not increased to accommodate duplicated prose.

The planetary model adds 66 directed Stock pairs, 226 in OPM, and 360 in RSS.
RSS has 20 eligible endpoints: retained low states at Mercury (100 km),
Venus (400 km), Mars (200 km), Vesta (20 km), Ceres (20 km), and Jupiter
(2,000 km); modeled low states at Saturn (2,500 km), Uranus (2,000 km),
Neptune (1,500 km), and Pluto (150 km); and high states at all ten non-home
planets. Mercury, Venus, Mars, and Ceres replace their unbound map-inferred high
states with explicit bound geometry. Vesta and Jupiter retain their supported
map-inferred high states.

`rss.ts` retains the original 202-edge source graph as `rssReferencePack` for
historical comparisons. `rssOrbitReferences.ts` supplies the shared recalculation
for `rssInnerReferences.ts` and `rssOuterReferences.ts` before sibling and
planetary pairs are generated. The inner wrapper replaces 32 affected orbital
segments under source `rss-inner-orbit-model`; the outer wrapper replaces 80
under source `rss-outer-orbit-model`, both with
`budgetType: 'model'`: outer Earth transfer rails, planet high capture and low
circularization, high-to-moon transfer burns, and the corresponding moon captures.
The resulting pack has 90 retained map edges, 32 inner-model edges, 80 outer-model
edges, 76 sibling edges, and 360 planetary edges: 638 maneuvers over the same 102
selectable states.

The eight explicit high ellipses use periapsis at the stated low-orbit radius and apoapsis at
half the nominal SOI. Moon transfer burns compare that high ellipse's periapsis
speed with the transfer ellipse's departure speed, rather than charging a low
capture and re-raise. Moon encounter speed includes the configured inclination
at an assumed node in the parent-centered RSS/Kopernicus `i = 0` reference plane,
including retrograde Triton. This is not a parent-equator or heliocentric-plane
conversion. Reference-plane orientation and timing between stitched legs remain
unconstrained. Pluto and Triton use 150 km low references while retaining their
separately identified, uncalibrated atmospheric surface allowances. See the
[inner-system](DATA.md#rss-inner-system-reference-model) and
[outer-system](DATA.md#rss-outer-system-reference-model) data guides for equations
and limits.

## Sibling-moon reference estimates

`siblingTransfers.ts` adds complete low-orbit pairs between supported moons of
one physical parent. Stock has 22 directed sibling records, OPM 46, and RSS 76.
The separate `sibling-moon-transfer-model` source identifies their calculation
basis. Kcalbeloh compositions inherit the base's records while preserving the
native mod's nine published complete sibling pairs.

The parent-centered Hohmann ellipse uses circularized moon semi-major axes and
the inner moon's orbital plane. The outer encounter's relative speed includes
the mutual inclination calculated from both source inclinations and ascending
nodes. Each moon's parking-orbit escape or capture is computed before upward
whole-m/s rounding. This is an assumed favorable nodal encounter, not a dated
trajectory or an eccentric-orbit/phasing solver. Unsupported retrograde,
co-orbital, binary-parent, or unknown-plane cases are omitted from generation.

The shared `rssPhysics.ts` table now serves both sibling estimates and relay
presets; moving those existing physical facts did not change relay values.
Graph hierarchy distinguishes local sibling moves from interplanetary resets.
Reference-only escape branches can still introduce parent parking stops in
other journeys; the route-status and budget-assumptions notices identify these
as reference itinerary choices rather than universal physical requirements.

## OPM reference estimates

`opmReference.ts` is the shared source of pinned OPM 2.2.12 physical and orbital
constants for both maneuver estimates and relay body presets. Parking altitudes
are explicit planner choices. The OPM pack derives orbital transfers, captures,
and vacuum surface budgets with the pure functions in `orbitalBudgets.ts`, then
rounds each directed segment upward to whole m/s. This does not change Stock or
RSS source costs. Complete non-home planet pairs use the separate coplanar
direct-transfer model described above.

The nominal transfer departs in the parent's reference plane and meets a
circularized target orbit at a node. Arrival relative speed includes the source
inclination, so Thatmo's retrograde orbit is not treated as a prograde encounter.
This is a local velocity estimate, not a general plane-change or flight-date
solver. High ellipses share the low-orbit periapsis and place apoapsis at half the
body's sphere-of-influence radius. The Kerbin interplanetary increment subtracts
the existing 930 m/s escape segment from the required 80 km parking-orbit burn,
avoiding double charging.

Tekto and Thatmo surface edges retain historical atmospheric allowances under a
separate source tag. Orbital calculations cannot supply their vehicle-dependent
launch or landing losses. Changes to OPM reference constants should update the
independent numerical landmarks, route sums, and source documentation described
in the [data guide](DATA.md).

## Kcalbeloh compositions and unpriced links

`planetPacks.ts` keeps the three primary base buttons separate from reviewed
add-on configurations. The registry includes immutable Stock + Kcalbeloh and
OPM + Kcalbeloh packs, each with wormholes on/off. `changeBaseConfiguration`
matches the add-on set and configuration settings when the next base supports
them; choosing RSS falls back to RSS alone. Composers clone the base records and
preserve shared state IDs, so existing selections can survive compatible switches
without mutating Stock or OPM. The manager's **Wormholes** switch stages the
configuration choice until its **Use** button is selected.

The wormholes-off variants remove only the two portal catalog records, their
region memberships, and the unpriced wormhole connector. They retain all priced
maneuvers and physical relay presets. An unavailable interstellar route must be
distinguished from one repairable by entering local link allowances: these
variants contain no supplied Kerbol–Kcalbeloh connection.

`connectionAvailability.ts` checks the complete ordered itinerary with all
source-described missing links temporarily assigned unit weights. This
connectivity probe determines whether the Link allowances prompt can help;
its weights never enter the displayed mission or source data. It also handles
disconnected imported packs independently of their IDs or source declarations.

Kcalbeloh uses complete, pair-specific parking/reference transfers from its
published map. Summing each printed pair once avoids inventing universal
encounter energies. `reference` nodes belong to stellar primaries or barycenters;
black holes, nested stars, barycenters, and nonlandable wormholes have explicit
hierarchy kinds. Existing encounter-to-encounter arrivals still require their
actual low-parking-orbit reset before another interplanetary transfer.

`unpricedConnections` is source metadata, not zero-cost edges. A descriptor names
the endpoints, direction-specific maneuver kinds, source, and assumptions.
`applyConnectionAllowances` validates the mission’s link allowances and adds only entered
forward/reverse costs to a copied graph. The dialog labels **Forward** as
`from` → `to` and **Reverse** as `to` → `from`, independently of mission mode;
endpoint captions wrap to retain the full state identities. Values are finite
0–1,000,000 m/s;
`null` leaves a direction unavailable. Generated edge IDs start with
`allowance:` and their assumptions identify the user-supplied cost. The whole
wormhole connector covers approach, crossing, exit matching, and parking capture.
No fuel-free matching state or hidden default cost is inferred.

The app applies link allowances before atmospheric assistance and mission search.
Atmospheric comparison therefore includes the same user links in both graphs;
reserves apply afterward. Apply commits the dialog draft, Cancel/Escape discards
it, and **Clear route** retains applied allowances. **New plan** resets them.
A pack switch retains allowances only when descriptor ID, endpoints, and
maneuver kinds match. The Stock-to-OPM
wormhole parent change consequently clears that connection's old allowance.
Disabling wormholes also removes its allowance, and enabling them again does
not restore it. Other compatible allowances remain eligible for retention.
Mission snapshots include entered costs. Source pack exports omit them.

`mapRegions` is presentation metadata. `packForMapRegion` filters visible nodes
and connections while the planner searches the complete graph. The map view
selector includes an overview, and explicit endpoint/stop choices can reveal
their region. Unpriced links are dashed; applied allowances become ordinary
priced route segments. Technical stellar atmospheres are excluded from braking,
and the relay workspace lists physical planets/moons only.

The wide **All systems** overview groups the Kerbol schematic in an upper band
and the four Kcalbeloh regions below it. This presentation requires a complete,
nonoverlapping partition of active bodies and a recognized Stock/OPM base;
unsupported partitions retain the generated layout. Regional views and smaller
screen layouts keep their existing presentations. These groups change only map
geometry, leaving all states, directed costs, and mission searches intact.

See the [data guide](DATA.md#kcalbeloh-configurations) for the pinned reference,
coverage gaps, assumptions, and numerical landmarks. The [custom pack guide](CUSTOM_PACKS.md)
documents the same optional JSON fields and bounded import rules.

## Relay planning

The **Relays** workspace keeps its inputs separate from the Delta-V mission
within the same working plan. Closing the workspace keeps the inputs, and
restoration rehydrates visited sections. Changing the active planet pack
resets the workspace. Deployment burns remain outside the route graph.

`calculateRelayPlan` takes explicit SI-unit inputs and returns validated network
geometry and deployment results. Single antenna presets and applied arrays
supply effective CommNet powers from the selected radio profile for the relay
and surface endpoints.
Equatorial visibility, neighboring relay links, and maximum DSN range are
separate results. Each neighbor and sample-station link reports raw signal
strength and Kerbalism transmission efficiency, masked to zero when blocked or
out of range. Aggregate station
strength is the best currently usable sample-station hop, or `null` for a body
without a surface; it is not a worst-longitude coverage guarantee. A local
constellation is not a complete DSN connection.

`calculateAntennaArray(entries, role, catalog)` validates the role, selected model IDs, unique rows, and
integer counts, with at most 100 antennas on one craft. Relay loadouts accept
only relay-capable models; surface-client loadouts accept direct and relay
antennas. Only combinable parts contribute to the power-weighted combination;
the result is compared with the strongest single part. Metadata records the
Communotron 16 exponent of 1.0, the usual 0.75 exponent, and noncombinable
internal/16-S antennas. DSN powers remain station presets, and a custom power
input is an already-aggregated endpoint power. The optional catalog defaults to
the stock vessel catalog for existing callers; supplied profile powers are
already effective and must not be scaled again.

The array dialog stages edits. Apply stores the selected array and enters array
mode; Cancel or Escape keeps the previous selection and live calculation.
Preset/custom-power selection leaves array mode. The working plan retains
applied loadouts across reloads. Changing packs resets them.
Their effective powers feed the existing relay geometry calculation, so changes
in antenna power cannot alter physical orbit limits or deployment burns.

Body presets are separate from maneuver budgets and are matched by body ID and
parent context. This matters for Eeloo, whose parent and sphere of influence
change in OPM. The editable Body data tab supports bodies without a recognized
preset; missing physical inputs do not silently fall back to Kerbin. A missing
sphere of influence leaves that orbital bound unchecked.

RSS-derived SOIs apply Kopernicus's default `2R` and `R + 40 km` floors before
checking the target orbit; explicit source overrides still win. These minimums
affect Enceladus and Miranda.

`radioProfiles.ts` keeps radio setup separate from physical body presets. The
exact built-in `rss` pack defaults to the `rss` profile; other pack IDs default
to `stock`. Users can select any profile independently. The eight immutable
catalogs are Stock CommNet, RSS without CustomBarnKit, RSS + CustomBarnKit, and
the corresponding Kerbalism 3.44 variants, plus PBC and PBC + Kerbalism.
RSS profiles multiply vessel powers
by 20 while preserving antenna IDs and combining metadata. Only CustomBarnKit
profiles substitute DSN powers of 5e9/5e11/5e13 m; bare RSS retains stock DSN
powers. Normal occlusion uses the active profile's factors (Stock 0.75/0.9,
RSS 1/1), while the default
Full radius option remains 1. The range multiplier starts at 1 independently.

PBC 3.3.2 catalogs use per-part overrides from the pinned
`CommunityTechTree`-dependent core patch, not a global scale. PBC's DSN modifier
starts at 1; `getEffectiveDsnLevels` applies the user-selected value once to
PBC station presets and leaves other profiles unchanged. Network, Signals, and
automatic Kerbalism calibration use that same effective preset catalog. Custom
final powers bypass it. The shared modifier draft survives profile changes but
only affects PBC profiles; non-default and invalid active settings remain
discoverable from Basic. PBC + Kerbalism preserves the fixed 3.44 science rates.
See the [pinned PBC source and ordering notes](RELAYS.md#probes-before-crew-radio-configuration).

Kerbalism variants add Communotron 8 as a direct, combinable antenna with
250,000 m power and exponent 1 (5,000,000 m under RSS). It is excluded from
relay forwarding catalogs. They retain stock CommNet ranges and strength.
Main signal readouts always use raw CommNet `S`; Kerbalism profiles separately
label `S^k` as **Transmission efficiency**. Science-rate estimates use that
efficiency for the selected outgoing hop. Powered/deployed antenna state,
ElectricCharge, and storms are not calculated.
See the
[pinned Kerbalism source notes](RELAYS.md#kerbalism-radio-configuration).

`signalPath.ts` resolves sender and receiver roles with the existing antenna
and rate engines, then combines hop signal and takes the slowest science rate.
`orbitalPathEnvelope.ts` caches integer-longitude positions by body identity,
evaluates all hops and the direct baseline from each joint draw, and retains
only the plotted bounds and their limiting-hop witnesses. The scheduled
iterator yields to the browser and cancels when route inputs are replaced.
Chart scope, metric and alignment changes reuse the calculated bounds.
The dated simulator shares the existing orbital evaluator's position table
and segment blocker checks across the path. Its fixed window is independent
of the single-link simulator's adaptive synodic sweep.

`signalStrength.ts` supplies the stock cubic strength curve,
`kerbalismDampedStrength`, and `calibrateKerbalismDamping`. The two calculation
inputs accept an optional `dampingExponent`, defaulting to 1 for existing Stock
callers. A supplied exponent must be finite, greater than zero, and at most
1e6. Existing strength fields remain raw; additional damped fields expose the
selected factor without feeding it into link status, range, coverage, or
deployment calculations. Exponents below 1 are valid and are not clamped.

The automatic 3.44 calibration uses the reviewed homeworld orbital radius and
the active radio profile's effective maximum DSN power, including PBC's chosen
DSN modifier, not the selected DSN level or
pair range. `getKerbalismHomeOrbitRadiusM` obtains a reviewed home reference
from the built-in signal catalog; an unfamiliar custom pack returns `null`.
The helper tries `2`, `1.5`, `1`, `0.75`, `0.5`, and `0.25 AU`, accepts raw
strength in `[0.001, 0.999]`, and uses
`ln((0.3925/0.48)^(multiple/2)) / ln(strength)`. Unusable calibration returns
an explicit fallback exponent 6. The UI labels these as reference defaults
and supports a custom exponent from another version or save's `KSP.log`.
Changing selected planets or the range multiplier does not redefine the home
calibration reference.

The parent relay workspace owns damping mode and override state, shared by
Network and Signals and preserved while closed. `KerbalismDampingControls`
exposes the automatic reference/fallback and custom exponent in a compact
disclosure. Damping changes alone must not affect Delta-V mission state.

`kerbalismRates.ts` converts the pinned source's decimal MB/s antenna rates to
bit/s using 8,000,000 bits per MB. Canonical rate state and the calculation
engine remain in bit/s. `formatScienceRateBitsPerSecond` divides by 8 once at
the presentation boundary and formats decimal B/s, kB/s, MB/s, or GB/s with
1,000-based scaling. Custom full-strength input fields accept B/s and convert
to/from canonical bit/s state. The minimum science-rate configuration input and
settings summary retain bit/s, matching Kerbalism's `Settings.cfg`; science-rate
results and floor feedback use byte units.

`calculateKerbalismBitrate` takes the sender's count-weighted geometric-mean
external antenna rate, antenna speed, raw signal, and damping exponent. The
positive-rate floor applies after `S^k`; blocked, out-of-range, zero, and
underflowed rates stay zero. The calculation retains Kerbalism's MB/s
multiplication order. These are selected-hop estimates; downstream relay
bottlenecks and complete DSN paths remain outside the calculation.

Changing radio profile keeps body/orbit drafts, antenna IDs, array entries, and
custom power inputs. Compatible presets and arrays recalculate from the selected
catalog; custom powers remain final effective values without profile multiplication.
Unavailable selections stay visible and invalidate the result until the user
changes the antenna/loadout or restores its radio profile.
`UnavailableAntennaAlert` takes priority over generic numeric validation and
offers a compatible Kerbalism profile plus an available replacement or array
edit action. An array row is not silently removed when its model is unavailable.
Changing body within a pack preserves the profile, and the existing pack key
resets the complete relay session on pack changes. Profile sources pin the
official RSS and PBC patches, CommNet defaults, and Kerbalism part/adapter sources;
the [relay guide](RELAYS.md#rss-radio-configuration)
records the installation assumptions. RealAntennas and RemoteTech remain outside
this model.

The catalog includes all 25 Kcalbeloh planets/moons in either composition, for
89 total contextual presets. `kcalbelohPhysics.ts` reuses pinned body facts and
converts configured `geeASL`, mass, or gravitational parameter into SI gravity.
Kopernicus uses `g0 = 9.80665` and `G = 6.67408e-11`. Explicit SOI overrides win;
other Kcalbeloh SOIs use the floored Laplace relation
`max(a × (mu / muParent)^(2/5), 2R, R + 40000)`. Parent primaries and the binary
barycenter contribute gravity to this derivation but are not relay targets.
The effective floors matter for Tot and Enots. Delta-V map coverage does not
control whether a physical body has a relay preset.

`suggestRelayAltitudeKm` retains the usual preferred altitude when it fits.
If a known SOI clips the target and a valid clearance interval remains, it
chooses an interior midpoint. Automatic inputs follow body data, the SOI, and
the current clearance margin; manually entered altitude remains unchanged.
Impossible bounds stay visible to validation without weakening the margin.

The diagram displays the same geometry used by the calculations, including the
chosen effective occlusion radius. Rotation changes the sample surface station's
links while retaining the uniformly spaced constellation. Tests cover analytical
landmarks, range and limb boundaries, unsupported inputs, atmospheric clearance,
SOI bounds, and responsive workflows. See [Relay planning](RELAYS.md) for formulas,
sources, and scope.

## Interplanetary signals

The Signals workspace and legacy dialog reuse `InterplanetaryPlanner`, sharing radio profile, range
multiplier, PBC DSN modifier, damping, and science settings with Network.
Position/geometry inputs remain a Signals concern. Tab and Basic/Advanced
switches preserve the current setup; the existing pack key resets the session
on pack changes. Delta-V mission state is separate.

`getSignalOrbitalCatalog(pack)` combines the existing physical references with
new source-backed orbital records for the reviewed built-in configurations.
Matching requires the expected body identity, parent, and kind. The catalog
retains planets, moons, stars, and intermediate physical/barycenter nodes;
only supported selectable bodies appear as endpoints. Familiar IDs in an
unreviewed imported pack do not borrow orbital elements automatically.
`getInterplanetaryPresets` and `calculateInterplanetarySignal` retain the old
common-center circular catalog and numerical compatibility model.

`src/types/orbital.ts` defines SI-unit orbital elements and 3D vectors.
`orbitalGeometry.ts` solves Kepler's equation and rotates the resulting position
using argument of periapsis, inclination, and longitude of ascending node.
Mean anomaly at epoch is explicitly radians; angles with `Deg` names are
explicitly degrees. Periods come from source overrides or verified parent GM.
Parent-relative vectors share the source inertial axes and are added through
the hierarchy; parent orbital orientation is not applied to a child's axes a
second time. A common-ancestor frame can avoid requiring an unrelated missing
orbit above both endpoints.

The Basic planner uses `orbitalEnvelope.ts` to sample sibling orbit positions in
the shared source XY frame and retain the two signed-alignment distance extrema.
The geometry cache depends on the chosen bodies and orbital elements only.
`signalEnvelopePerformance.ts` evaluates radio settings against those
separations. The sampler yields between bounded batches and cancels obsolete
work when the geometry changes. Alignment scrubbing and graph metric changes
reuse the completed geometry. The extrema retain alignment and orientation
witnesses so the underlying simultaneous pair is identifiable.

`orbitalSignals.ts` evaluates the selected configuration and produces sweep
samples and closest/farthest positions. Its radio calculations reuse
`commNetSignalStrength` and `kerbalismDampedStrength`; antenna/array power,
receiver restrictions, DSN modifiers, rate aggregation, minimum-rate behavior,
and byte formatting remain in their existing modules. No Delta-V, Network,
Deployment, or Body data formula is replaced by this feature.

Relative-phase mode holds A at its selected true anomaly (default zero,
periapsis), sets B's anomaly to A's reference plus the slider angle, and holds
intermediate parent configurations at the reference UT. This is a deterministic
orbit-shape exploration, not a date or a geometric sky angle. Date mode
propagates both complete hierarchy paths at the requested UT. `gameTime.ts`
converts the 6-hour/426-day Kerbin calendar or the Gregorian RSS calendar
(24-hour days, epoch 1951-01-01). The input's calendar and physical element epoch
are distinct: RSS elements use B1950 at UT −31,542,641.784 seconds.

Actual geometry requires verified shape/orientation data. Incomplete phase
geometry may use an explicitly labelled circular fallback when a reference
radius is known; incomplete dated elements never become invented epoch-zero
predictions. Missing imported data remain actionable in Advanced or via manual
distance. **Manual link distance** computes only distance-based radio results;
it omits orbital paths, blockage claims, position graphs, and sweep extrema.
The legacy **Manual orbits** setup remains a user-supplied two-circle reference.

The sweep engine refines distance extrema and potential narrow occlusion
intervals. The chart uses phase for an orbital sweep, or UT for a labelled
synodic/orbital/fixed interval. Extrema describe that chosen sweep/window only.
Cards preserve distance-based signal/efficiency/science-rate potential before
blocking and separately describe actual availability at the extremum. Invalid
or unavailable inputs do not turn into zero-valued successful predictions.

Adaptive per-occluder refinement uses relative-motion bounds, including repeated
transits within a coarse interval. It propagates the necessary endpoint and
occluder hierarchies; final plotted samples use the complete evaluator. Long
date windows are bounded by 16 periods of the shortest relevant endpoint or
ancestor orbit. A finite refinement budget prevents unbounded work: when dense
occultations exceed it, the graph is explicitly unavailable while the scalar
selected-position result remains valid. Redundant refinement points are removed
without removing blocking transitions, coarse anchors, or extrema.

`OrbitalSignalDiagram.tsx` renders engine-provided orbit paths, focus/body
positions, and samples. It uses a consistent tilted orthographic projection,
with a common spatial scale and explicitly enlarged small markers. Calculations
remain 3D even where a projected overlap looks blocked. The simplified legend
contains raw signal strength and an optional Kerbalism efficiency curve, both
with modeled blocking. The selected phase/date marker follows the same result
used by the metric cards.

Intervening known bodies are tested against the 3D segment and selected
occlusion factor. Endpoint bodies are excluded because the approximation uses
planet/moon centers rather than craft or ground-station locations. Unknown
occluders are exposed as unchecked. Local horizons, craft altitude/phase,
terrain, ring geometry, hardware state, and complete forwarding paths remain
outside this model. Exact range/limb boundaries keep their marginal status.

The default Kcalbeloh stellar patch sets Kerbol's mass/radius. These are
isolated overrides in the new Signals catalog; ordinary solar-orbit periods
there are derived from that parent GM, while explicit Simetra/Simeht periods
are retained. Existing shared relay physics and transfer-budget data stay
unchanged. The Kcalbeloh root bridge lacks a verified epoch, and Efil has
conflicting mean-anomaly keys. Keep their records partial and publish the
limitations; do not select a parser order or zero epoch as an implicit fix.

Sources, user-facing definitions, and configuration limits are recorded in
[Interplanetary signals](RELAYS.md#interplanetary-signals). The original circular
numerical fixtures remain meaningful in the explicit circular mode; default
actual-orbit UI checks should use the verified Keplerian catalog instead of
changing those fixture values to match a different geometry.

## Cloudflare deployment

Production uses Workers Static Assets at <https://ksp.antoniotoni.com/>. The [production workflow](../.github/workflows/cloudflare-production.yml) validates the same immutable static snapshot in both desktop and mobile projects before a protected version-only deployment. Native Cloudflare previews use a separate HTTPS origin for each trusted PR; fork PRs receive read-only validation only. See the [deployment guide](DEPLOYMENT.md) for local validation, provenance, deployment safeguards and preview lifecycle.

The legacy GitHub Pages address remains reachable via the separately approved, manually dispatched [redirect workflow](../.github/workflows/legacy-pages.yml). It does not host application builds or PR previews after cutover.

## Discoverability and social previews

`index.html` contains the page title and description, the canonical Cloudflare URL,
Open Graph and Twitter card metadata, and Schema.org `WebSite` and
`WebApplication` JSON-LD.
Keep those descriptions aligned with the supported planning estimates. The
initial HTML also contains a visible introduction and guide links, served to
visitors and crawlers alike. React replaces that content with the interactive
planner when it mounts; the calculator remains client-rendered. Without
JavaScript, the introduction and links remain available.

The Vite plugin in `vite.config.ts` publishes
`docs/assets/planner-preview.png` as `dist/social-preview.png`, so the README and
site use one source image. The public card URL is
<https://ksp.antoniotoni.com/social-preview.png>. Development serves
`GET` and `HEAD /social-preview.png`; builds serve the image at the origin root. Metadata references the canonical production
image without fetching it as part of the initial planner UI.

To change the card artwork, replace the source PNG, keep it **1280 × 640** and
under **1 MB**, then build and deploy. Changes to page metadata or crawl files
also need deployment. The README's image cache query is separate from the site's
stable card URL. Social platforms may cache that URL; their preview/debugger
tools can request a refresh after the new image is published.

The production sitemap includes the five workspace paths and `/commnet`.
The [static entries](DEPLOYMENT.md#static-html-entries) share production
application metadata. Each secondary page also identifies its WebPage.
The client updates the head on same-document navigation. Keep aliases,
queries and shared fragments out of the sitemap.

Production serves its generated robots file and sitemap at the origin root.
Each native preview emits a deny-all robots file, noindex metadata and headers,
and omits production's structured search listing and sitemap. See the
[deployment guide](DEPLOYMENT.md#native-preview-lifecycle). These public review
links are not private staging environments.

The canonical sitemap is available at
<https://ksp.antoniotoni.com/sitemap.xml>. The maintainer manages Search Console
verification and sitemap submission separately. Sitemap submission requests
discovery and does not guarantee indexing or a particular search ranking.
Keep the stable SVG, 96×96 PNG favicon and 180×180 Apple touch icon URLs
crawlable. Render both opaque PNGs directly from `public/favicon.svg`
with only the navy background rectangle's corner radius removed.
The browser-tab SVG retains its rounded background. Google may take days or
weeks to refresh the favicon. Evaluate its search-result appearance after
production deployment and recrawling, since the opaque square source alone
cannot guarantee a larger display.
