# Custom planet packs

Custom packs describe a system as bodies, selectable states, and explicit
directed maneuver costs. They use the same map, mission modes, stops, reserves,
and breakdown as the built-in packs.

For long custom routes, the optional breakdown shows up to eight maneuvers at a
time. Use **Previous maneuvers** and **Next maneuvers** to browse the displayed
range within a stage. Stage arrows and Outbound/Return tabs still choose the
part of the mission, while the page and map remain free of scrolling.

## Import, export, and storage

1. Open **Custom planet packs** using the puzzle button beside the Stock, OPM,
   and RSS system buttons.
2. Open the **Custom packs** tab, choose **Import JSON**, and select a pack file.
   Validation errors appear in the manager; an invalid file does not replace
   the current map.
3. Choose **Use** beside an imported pack to open its map.

Use **Export current pack** to download the active pack as JSON. Exporting a
built-in pack is a convenient starting point: change its top-level `id`, `name`,
and `version`, edit the data, and import the resulting file. The IDs `stock`,
`opm`, `rss`, `stock-kcalbeloh`, `opm-kcalbeloh`,
`stock-kcalbeloh-no-wormholes`, and `opm-kcalbeloh-no-wormholes` are reserved.
Imports also cannot overwrite another custom pack with the same ID. Remove the
old custom entry before importing a replacement.

Packs stay in this browser's local storage for this site. Files are not uploaded,
and imports do not fetch any listed source URL. Other browsers and devices have
their own collections. Clearing site data removes saved packs. If storage is
unavailable or full, the manager shows a message and the current session can
still use the imported packs; export a copy before leaving. **Remove** deletes
an entry immediately. The working plan restores the selected system and mission
after a successful save. Local plans reference the installed pack. Removing
or replacing it can prevent reopening those plans until you reinstall a
compatible copy. A session-only pack leaves the previous saved working plan intact.

### Moving a plan with its pack

Use **Plans → Share / Export → Export JSON** to include the whole custom pack
(up to 1 MiB) with the selected inputs (1.5 MiB total). A pack export alone
contains no plan. Custom plans cannot travel by link. Anyone with the file
can read the pack, including its source information.

On the other device choose **Plans → Import** and review the preview.
Confirm installation if the pack is missing. A conflicting pack ID or a full
collection can block installation. Back up affected plans and packs before
making room. The pack may remain installed if saving the working plan fails.
Keep the file until the save succeeds.

### Moving from GitHub Pages

Browser storage is origin-bound. The legacy address now redirects to
<https://ksp.antoniotoni.com/> and no longer provides the old export interface.
Import any previously exported pack JSON files on the canonical host, and
reselect the Basic/Advanced relay mode. Old browser data is not transferred
automatically. If you still need to recover packs from the old origin, do not
clear its site data; ask the maintainer for recovery guidance without posting
private data publicly.

Each file can be at most **1 MiB**, with at most **100 bodies**, **400 states**,
and **1,000 maneuvers**. Up to **five custom packs** can be stored. Each pack can
list up to **20 sources**, **100 unpriced connections**, and **20 map regions**.
A region can contain up to 100 body IDs. Text and collection limits are also
checked to keep imported data manageable. Large systems use the automatic
schematic layout, so concise names and regional views help readability.

The [planetary compatibility contract](DEVELOPMENT.md#planetary-configuration-compatibility)
uses a versioned fingerprint of validated planning data. Two files with the
same pack ID and author version can carry different planning data. The existing
file format and import validation apply when checking pack compatibility.

## Working example

Download the [example JSON](examples/custom-pack.json) using GitHub's **Raw**
button, then import it. It contains one star, a planet called Haven, and a moon
called Pebble. All costs are **invented teaching values**, not KSP or mod data.
Haven surface → Pebble surface costs **570 m/s**; the reverse costs **525 m/s**.
Their round trip is **1,095 m/s**, or **1,314 m/s** with a 20% reserve.

## JSON format

The file contains one JSON object following
[`PlanetPack`](../src/types/planner.ts), without a wrapper or executable code.
IDs contain 1–200 characters, start with a letter or digit, and then use only
letters, digits, `:`, `.`, `_`, `/`, `>`, or `-`. IDs must be unique within their
own collection. References must match an existing ID exactly. Costs use **m/s**
and optional reference altitudes use **km**.

| Field | Meaning |
| --- | --- |
| `id`, `name`, `version`, `description` | Required pack identity and descriptive strings. |
| `shortName` | Optional compact display name, up to 12 characters. |
| `dataNotice` | Optional short note shown beside the route status; opens the assumptions dialog. |
| `transferHubBodyId` | Optional ID of a planet with a low-orbit state, used to describe the pack's reference transfers. |
| `sources` | Objects with unique `id`, `title`, and an HTTPS `url`; optional `budgetType` is `reference` or `model`. |
| `assumptions` | An array of strings describing the pack's modeling choices. |
| `bodies` | The body hierarchy and presentation metadata. |
| `nodes` | Selectable surface, orbit, reference, high-ellipse, and encounter states. |
| `maneuvers` | Directed, sourced connections between states. |
| `unpricedConnections` | Optional documented links that require user-entered directional allowances. |
| `mapRegions` | Optional presentation groups for browsing parts of a large map. |

Keep source attribution and licensing when adapting an exported pack. Validation
checks data consistency; it does not establish that reference figures are
accurate for a particular mod release or vehicle.

Optional `source.budgetType` describes the author's intended basis:
`"reference"` for published planning figures or `"model"` for computed estimates.
Omitting it remains valid. The importer preserves this metadata in storage and
exports; it does not fetch or verify the cited source. Imported maneuver costs
still appear as **Imported budget**, including a renamed export of a built-in
pack. A declaration is not independent verification. Applied personal allowances
and ideal-capture choices are identified by their actual use in the mission.

### Bodies and states

Each body declares `id`, `name`, `parentId`, `kind`, `hasSurface`,
`hasAtmosphere`, and a hexadecimal `color`, such as `#73c8fa`.

- A `star`, `black-hole`, or `barycenter` is a stellar primary or central
  reference. It can have `parentId: null` or orbit another primary/barycenter.
- A `planet` orbits a star, black hole, or barycenter. This hierarchy kind also
  covers small bodies directly orbiting a primary.
- A `moon` orbits a planet, another moon, or a barycenter.
- A `wormhole` orbits a physical planet. It describes a nonlandable portal, not
  a planet with an invented surface or parking orbit.

Primaries, barycenters, and wormholes cannot have landable surfaces or declare
`supportsAtmosphericBraking: true`. Cyclic parent chains are rejected.

Each state declares `id`, `bodyId`, `kind`, and `label`, with an optional
nonnegative `altitudeKm`. State kinds are `surface`, `orbit`, `reference`,
`elliptical`, and `encounter`. A `reference` state belongs to a star, black hole,
or barycenter and represents an explicitly documented central reference, such
as a circumbinary orbit. It does not imply a surface altitude or reset a
planetary arrival into low orbit. Put an ambiguous reference distance in its
label rather than asserting `altitudeKm`.

A surface state requires `hasSurface: true`; gas giants and primaries must not
be given landable surfaces. Use separate states when a body needs multiple
parking orbits, and give them distinct IDs and clear labels.

Atmospheric-braking arrows depend on the destination body's atmosphere and the
connection type, and apply only to physical planets/moons. Set optional
`supportsAtmosphericBraking: false` when the reference does not support such
markers. That flag also excludes the body from
the optional atmospheric assistance controls.

The **Landing & Capture** dialog works with imported packs using the same
supported-maneuver rules as built-in packs. Choose a **Celestial body**, then
select **Atmospheric landing**, **Powered landing**, or
**Reference map budget** where landing is supported. Custom accepts
0 to 1,000,000 m/s, including zero; its amount may increase the original budget.
The reference option restores the pack author's original descent costs.

The **Atmospheric capture** switch can replace supported same-body inward
capture and circularization costs with zero engine-burn Delta-V. Ascent and escape
edges, airless-body costs, and bundled transfer costs stay unchanged. An arrow
on a moon-return transfer does not discount that indivisible edge.

These choices change the mission’s effective routing graph. They do not
edit the imported pack or its exported JSON, and require no additional JSON
fields. Imported packs start with their reference budgets and capture off;
they receive no automatic Kerbin landing preset, even if they reuse Stock IDs.
**Apply** saves the draft; **Cancel** or Escape discards it.
**Use map budgets** stages every landing override and capture choice off.
**Restore defaults** stages the active pack's starting settings,
which for imported packs means no atmospheric overrides. Both require **Apply**;
**Clear route** preserves these settings. Individual
bodies can still use atmospheric landing or a custom budget, including zero.
Settings are not saved with the pack.
Entry heating, guidance, parachutes, and capture cleanup burns are not simulated;
choose appropriate powered allowances and mission reserves. See the
[data guide](DATA.md#optional-atmospheric-assistance) for the calculation model.

### Maneuvers

Every maneuver declares `id`, `from`, `to`, `deltaV`, `kind`, `label`,
`sourceId`, and `assumptions`. `deltaV` must be finite and between 0 and
1,000,000 m/s; `sourceId` must reference a listed source. The planner **does not
infer reverse edges or reverse costs**. Add an explicit maneuver for each supported direction.

| Kind | Supported direction |
| --- | --- |
| `ascent` | Surface → low orbit on the same body. |
| `descent` | Low orbit → surface on the same body. |
| `escape` | Low orbit/reference → high ellipse or encounter; high ellipse → encounter, on the same body. |
| `capture` | Encounter → high ellipse or low orbit/reference; high ellipse → low orbit/reference, on the same body. |
| `transfer` | Parent low/reference/high orbit ↔ child encounter; encounter ↔ encounter between planets with the same parent; a complete low/reference orbit ↔ low/reference orbit transfer between different bodies; or a low/high orbit pair marked `directTransfer: true` as described below. |
| `wormhole` | A complete low-orbit ↔ low-orbit journey between physical planets, including approach and exit matching. |

For a moon of a moon, the parent in a transfer may itself be a moon. A direct
orbit/reference pair must include the complete cost of establishing its
destination state; do not supply only one burn of a two-burn transfer. The
planner adds no hidden capture or circularization cost to such a pair. A
`wormhole` edge is likewise a complete explicitly priced journey, not an
automatically free plugin jump.

Optional `directTransfer: true` marks a complete transfer between low circular
or high elliptical orbits on different bodies. Both endpoints must have kind
`orbit` or `elliptical`; encounter, surface, and reference nodes do not qualify
for this optional flag. Its maneuver `kind` must be `transfer`, and its supplied
`deltaV` must include both departure and establishment of the destination orbit.
The map draws this connection only when it belongs to the selected route, keeping
the background map readable. The flag adds no calculated costs or reverse edge,
and bundled transfer costs retain the atmospheric-assistance policy above.

Omitting `directTransfer`, or setting it to `false`, keeps the normal connection
display. Only booleans are accepted. Import, browser storage, and export preserve
both explicit values. The flag does not generate an orbital model for imported
data or verify its figures; costs remain author-supplied **Imported budget**.

Disconnected states are allowed, but routes requiring missing connections are
reported as unreachable. Encounter-to-encounter planetary arrivals retain their
arrival context across stops: before another encounter-to-encounter departure or
a marked interplanetary direct pair, a route must reach the arrival planet's
actual low orbit. An encounter, high ellipse, moon branch, or central reference
does not clear that requirement. A complete bound-orbit pair establishes its
stated destination state without introducing a new encounter context.

A marked complete pair between sibling moons is local when both endpoint bodies
are moons with the same physical planet or moon as parent. The graph uses the
pack's body hierarchy to recognize this case. A local sibling transfer can
continue inside an arriving planetary system, while preserving that parent's
pending arrival context when it belongs to that parent. It does not grant a free
interplanetary departure or reset the requirement by merely visiting another
moon. A transfer between moons with different parents does not acquire this
local behavior.

### Unpriced connections and regional views

Use optional `unpricedConnections` when a source identifies a link without a
complete fuel budget. Each descriptor declares `id`, `label`, `from`, `to`,
`forwardKind`, `reverseKind`, `sourceId`, and `assumptions`. Endpoints must be
existing states and both directional kinds must follow the topology rules above.
The descriptor contains **no `deltaV`** and does not add a zero-cost edge.

Open **Link allowances** from the manager's **Add-ons** tab, or from the route
status when missing allowances can complete the selected itinerary. **Forward**
follows the descriptor's `from` → `to` endpoints; **Reverse** follows `to` → `from`.
Read the endpoint arrows under each field. These directions are independent of
the selected mission mode. Enter the whole cost independently in each direction.
Blank leaves that direction unavailable; zero explicitly assumes a free journey.
Inputs must be finite and between 0 and 1,000,000 m/s. For a partially priced
source pair, the allowance must cover both its known and unknown components.

**Apply** commits the staged draft, while **Cancel** or Escape discards it.
**Clear allowances** clears the draft until applied. Applied allowances feed the
route search before atmospheric choices and reserves. They belong to the
mission and leave pack exports unchanged. **Clear route** retains them.
**New plan** resets them. Pack switches retain an allowance only when its
descriptor ID, endpoints and directional maneuver kinds remain compatible.

Optional `mapRegions` entries declare a unique `id` (`all` is reserved for the
complete overview), display `label`, and a
nonempty `bodyIds` array. IDs must name existing bodies, without duplicates
inside a region. Include all bodies that have selectable states if you want
every state available through named views. Regions can overlap; **All systems**
always provides the complete overview. Region switching filters presentation
only: mission routes, ordered stops, and budgets use the entire pack. Links
whose endpoints are in different views are visible in the overview.

For a complete example of these fields, export a reviewed Kcalbeloh
configuration. Rename its top-level pack ID before importing your edited copy.
The export retains the selected configuration's source costs, regions, and
unpriced descriptors, without any user-entered allowances.
Wormholes-off exports omit both portal bodies and the wormhole connection;
changing only the custom pack ID does not restore that absent topology.

### IDs and compatibility

Use a namespace such as `my-pack:haven:orbit` for your own body and state IDs.
Changing packs preserves endpoints and stops whose state IDs exist in the new
pack. This lets a Stock extension keep unchanged Stock states. If your pack
describes a different physical system or a different reference state, give
those bodies and states new IDs so old selections are not treated as
compatible. The top-level pack ID does not rename IDs inside the file.

The importer reads this JSON format. It does not read Kopernicus `.cfg` files or
calculate budgets from orbital elements. Explicit reference states, full-pair
transfers, and user allowances can represent documented plans involving binary
systems or wormholes, but they do not simulate binary dynamics, portal exit
velocities, gravity assists, or interstellar trajectories. Supply credible
reference data and state the remaining assumptions.

## Relay planning for custom bodies

The separate [Relays workspace](RELAYS.md) can use bodies from an imported pack.
Imported bodies now start with manual inputs, including bodies that previously
loaded a built-in preset automatically. Open **Body data → Edit in Advanced
mode** and enter radius and atmosphere height (km), gravitational parameter
(m³/s²), and sphere of influence (km) when known.

**Use matching built-in preset** appears when the full body ID, kind, parent
chain, and surface and atmosphere flags match a reviewed configuration. The
action shows that configuration and its pinned source. A match can still have
different physics in a rescaled or patched installation. If the values fit your
installation, the action fills the four physical inputs for Network and
Deployment and recalculates an automatic target altitude. You can edit the
inputs or restore the preset. A manually entered target altitude stays in place.

The choice and edits apply to that body in the working plan. They
leave the imported JSON and Delta-V routes unchanged. Signals still requires
manual geometry or user-supplied orbital elements for imported packs. A local
physical preset cannot supply a reviewed home orbit for Kerbalism calibration.
