# KSP Mission Planner — User guide

Detailed feature descriptions, instructions, and modeling caveats for
[KSP Mission Planner](../README.md).

**[Open the planner](https://ksp.antoniotoni.com/)** ·
[Back to README](../README.md) · [Relay reference](RELAYS.md) ·
[Data and assumptions](DATA.md)

## Welcome to Mission Control

New players and players coming from v1.3.0 get the same seven pictures on
their first ordinary v2 launch. Follow a trip to Duna, or choose **Skip tour**
right away. **What’s new** is optional. The examples never load into your plan.
**Start planning** returns to the workspace you had open.

Open **About → Welcome tour** to replay it, or **About → What’s new** for the
four highlights. On smaller screens, open **More options → About** first.
Use the buttons, Left and Right arrows or a horizontal swipe. Escape or browser
Back returns from **What’s new** to the tour, then closes the tour.

A shared plan, direct workspace link, recovery prompt or early interaction
takes priority. The tour can wait for another ordinary launch. This browser
remembers a displayed introduction for v2 on this deployment, separately from
your saves. Clearing site data, changing profiles or blocking storage can
affect that preference. Replay works independently.

## Finding your tools in the v2 preview

KSP Mission Planner keeps a single working plan as you switch workspaces.
Use the links at the top or the bottom navigation on compact screens.
Open **Plans** to manage, save or share work. Choose the active system
in the header for planet packs and add-ons. Mission also keeps its system
switches beside the trip controls. Changing systems resets communication
inputs. Switching workspaces preserves them, including unfinished entries.

| Workspace | Available in the preview |
| --- | --- |
| Mission | Interactive Delta-V map, trip settings, stops, reserve and maneuver breakdown |
| Network & Deployment | Network, Deployment and Body data tabs, including editable relay assumptions |
| Signals | Endpoints, ordered relays, signal graphs and orbital inspection. Radio settings are shared with Network. |
| Timeline | Campaigns, manual scheduling, overlap review, checklists and JSON backups. |
| Bodies | Search the active system, follow parent and child links, and check sources and effective plan values. |

The **Relays** shortcut on Mission and existing `/commnet` bookmarks still
open the combined dialog. Follow its Network or Signals link to work outside
the dialog. No game connection is required or available in this preview.
The public v1.3.0 planner continues to use the dialog.

### Previewing an orbital relay

In **Signals**, pause playback and use **Actual orbits** at an in-game date.
Right-click empty space in **Path** or **System**. The dashed orbit shows a
candidate around the star. Right-click another point to compare, or press
Escape to dismiss. If Path shows only a planet and its moons, try System
or zoom out to get beyond the planet’s sphere of influence.

Choose **Continue to editor** to adjust the orbit or antenna, then **Confirm
relay** to change the route. On touch or keyboard, start with **Place orbital
relay** and tap the map or enter coordinates. Radius is measured from the
star’s center. The clearance check applies only at the displayed date.
A route needs a supported shared star and an open relay slot.

### Planning a campaign

Open **Timeline**, choose **New campaign**, and check the planetary system.
Give the campaign a name and add a mission. Use **+ Mission** for another
one and **+ Event** to add work. On smaller screens choose **+ Add** first.
If a mission filter is active, use **Reveal mission** to see a new mission.

To turn an itinerary into tasks, open **Attached plans** and check the
receiving mission. Use **Add plan** or **Update plan** to copy a Mission
route. This saves a separate copy. Later edits won’t sync. Then choose
**Review route checklist**, select the tasks and check the count before
adding them. Changing the attachment alone leaves all events intact.

When revisiting a mission, **Compare** a step with an existing event.
Check its visit, direction, time and notes. Pairing keeps your edits.
Choose title and source replacements separately. After a reload, restore
or route change, pair events yourself. Similar labels can describe different
visits. **Skip** leaves an event alone. Use **Preview stored order** to
check the result, especially when two events start together.

To plan satellite releases, attach **Network & Deployment** and choose
**Schedule releases** in **Attached plans**. Check the carrier and select
the separations you need. **Set first release time** means the first satellite
leaving the carrier, even when you skip release 1. The interval is an
estimate. Check warnings across missions, then add the selected milestones.
You can also leave them unscheduled. Changing the attachment later leaves
these events alone. Check possible repeats before adding another batch.

An event without a start goes to **Checklist**. Select **Schedule** to add
a date. Year and day alone are enough. Time starts at **00:00**, including
both ends of a mission span. Type hours and minutes, or include seconds
and fractions for a precise burn. Leave the duration unknown if you only
know the start, or enter zero for a milestone.
A Kerbin day lasts six hours and an Earth day lasts 24.

To check communications, open the event and choose **Inspect Signals**.
Save a start first. In **Attached plans** on that mission, add or update
**Signals** with a plan using in-game dates. A satellite release supplies
only the time. Author any relays separately in Signals.

Compare the direction, modeled signal, hops and direct link. Switch
between **Path** and **System**. The estimate uses the last verified event
and attached plan. If you edited either in another tab, open **Exact time
& assumptions → Recheck**. An unchanged result keeps your view and
selected hop. If the estimate is withdrawn, review the message and
choose **Retry** to inspect the latest saved data when available.

A model cannot confirm a vessel's local horizon or actual deployment.
**Return to Timeline**, Escape or Back closes the estimate without
changing your plans or clock.

Check **Intervention** for work that needs you in-game. Set the manual
reference and preparation minutes to see what needs attention next.
**Review** compares conflicting actions. Try a different start in the
editor, then **Save** or **Cancel**. Time stays still. You control status,
even after a start has passed. Set preparation on its own by leaving year and
day blank. **Unset clock** keeps preparation. Each campaign remembers
both values in this tab across workspace switches until reload. A restored
backup or a new tab starts fresh. After loading changes from another tab,
check these values again.

**Agenda** opens first on compact screens. Switch to **Timeline** to fit
a mission, zoom or step through time. Right-click a mission lane or press
Shift+F10 on it. Check the proposed date, then choose **Add event here**
or **Zoom in here**. On touchscreens tap a ruler tick and choose **Add at
this time**, then check the mission. Nothing is scheduled until **Save**.
Use arrows inside the chart and Enter to open an item or group.
Use the campaign name menu to edit mission order,
change the campaign name, or export a backup. If another tab changes the
campaign, compare the stored fields, choose which edits to reapply and
save separately.

Campaigns live in this browser profile. Treat backups as private files.
**Restore backup** checks the system and IDs before confirmation. It
cannot merge into an existing campaign. Keep an independent backup before
deleting a campaign or clearing browser data. Plans and campaign backups
are separate.

### Looking up a body

In **Bodies**, expand **Duna** to see its moon, or search for part of a name.
Select **Ike** and open **Orbital sources** to see the period in seconds and
the parent used for the calculation. Follow **Duna** in the path to go back
up one level. On a phone, use **Find body** or **Results** to return to the
list. In OPM + Kcalbeloh, try `noi` and compare the paths for Noi and Noira.

Use Tab and Shift+Tab between controls. Enter or Space activates a button.
Escape closes an open source group from inside it. In search, Escape clears
the filter first. On a compact screen press it again to close the browser.
**Show in hierarchy** reveals a selection hidden in collapsed branches.

For a quick check while planning, use the information button in the Signals
map legend, beside a Mission itinerary body or beside the Network body
selector. Choose **View full body details** to explore. Browser Back retraces
each step. **Return to Signals**, **Return to Mission** or **Return to
Network & Deployment** returns directly to your work. Signals playback
pauses until you press **Play**. The separate Bodies workspace keeps its own
selection in this tab. Changing systems, replacing the plan or reloading
can clear this browsing history.

Reference values come first. **Effective plan values** lists validated
differences from Network or Signals, including adopted presets. Manual
Signals modes leave saved orbital edits out of this list. Circular reference
orbits show only axis and timing edits. If an orbital field is invalid in
**Actual orbits**, correct it in Signals to see effective orbital values again.
Network edits remain separate. Make changes and reset them in the original
tool. An unavailable value is unknown, even if another system contains a
body with the same name. See the [artwork
credits and reuse terms](ARTWORK.md) for portrait sources.

## Contents

- [Features](#features)
- [How to use it](#how-to-use-it)
- [Manage & Share plans](#manage--share-plans)
- [About these estimates](#about-these-estimates)

## Features

- **Stock, OPM, and RSS maps** with selectable points for the surface, low orbit,
  encounters, and high elliptical orbits. OPM places Eeloo around Sarnus and Tal
  around Wal.
- **Calculated OPM estimates** using official 2.2.12 body data and stated parking
  orbits for transfers, arrival into orbit, and takeoff or landing on airless bodies.
- **Direct transfers between supported non-home planets in Stock, OPM, and RSS**, with complete
  departure and capture estimates for low circular and supported high elliptical
  orbits. Moon journeys can join their parent's high-orbit branch without an
  unnecessary low-orbit capture. Extra connections appear when selected.
- **Direct transfers between supported sibling moons**, with departure and
  capture estimates that avoid an unnecessary parent-planet parking visit.
  Orbital-plane differences are included under the documented reference model.
- **Stock + Kcalbeloh and OPM + Kcalbeloh configurations**, with official map
  budgets, regional views, wormholes on/off, and budgets you enter for links
  that have no published cost.
- **Custom planet packs** imported from JSON, stored in your browser, and usable
  with the same route planner. Export any pack as a starting point for your own.
- **One-way, round-trip, and return-only planning** with animated route highlights,
  editable endpoints, swap, and reset. The moving highlight follows stops and
  return legs in order; reduced-motion settings keep the route static.
- **Ordered multi-stop missions** with up to four stops between origin and
  destination. Search for stops or select them on the map, then reorder or remove
  them in the Stops editor.
- **Mission reserves** from 0–100%, added to the Delta-V budget without changing
  the selected route. This adds a percentage of Delta-V, not fuel mass.
- **Optional maneuver breakdowns**, with one stage at a time for multi-stop
  missions and separate Outbound and Return tabs for round trips. Long stages
  have page controls; details stay hidden until you enable them.
- **Atmospheric-braking markers** showing where atmospheric assistance may be
  possible in the indicated direction.
- **Landing & Capture** settings, with a default Kerbin landing assumption of
  **0 m/s** using atmospheric braking and parachutes. Choose a landing method
  for each supported body and configure orbital capture separately. Routes
  recalculate before the mission reserve is added.
- **CommNet relay planning** for equally spaced satellites in a circular orbit
  above the equator. Check coverage, antenna ranges, signal strengths, and burns
  to release the satellites into position. Body presets cover Stock, OPM, RSS,
  and Kcalbeloh planets and moons.
- **Basic and Advanced CommNet views**: start with everyday relay and signal
  controls, then reveal body edits, antenna arrays, and detailed radio settings.
  Switching views keeps the active setup and uses the same calculations.
- **Interplanetary signal planning** for direct links and manual relay paths, using verified
  elliptical and inclined orbits by default. Compare the estimated orbital signal
  envelope or conservative cross-parent bounds, or simulate a selected orbit
  or game date in Advanced.
  Planet and moon presets cover Stock, OPM, RSS, and default Kcalbeloh combinations.
  Advanced retains circular references and offers exact manual link distances.
- **Mixed antenna arrays** with separate relay, surface-client, and interplanetary
  endpoint loadouts, using stock antenna combining rules.
- **Probes Before Crew radio profiles** for PBC 3.3.2, with its individual
  antenna powers and optional Kerbalism support. Set the DSN modifier separately
  to match your save; PBC's recommended 0.35× is optional.
- **Kerbalism science-rate estimates** for local links, interplanetary links and
  manually configured relay paths. See how antenna choices and Kerbalism's transmission efficiency affect
  science transmission, with editable antenna speed and minimum science rate.
- **A responsive map** with keyboard and touch selection, zoom and pan controls,
  and comfortable default framing on large screens.


## How to use it

1. Choose **Stock**, **OPM**, or **RSS**, or open **Custom planet packs & add-ons** using the
   puzzle button beside them. Its **Add-ons** tab offers **Stock + Kcalbeloh**
   and **OPM + Kcalbeloh**. Set **Wormholes** to match your installation, then
   choose **Use** to apply the configuration. **Custom packs** imports your own JSON.
2. Select an origin, then a destination on the map. Use the Origin and
   Destination controls to edit either endpoint.
3. Choose a mission mode: **One way** for origin → destination, **Round trip**
   for both legs, or **Return only** for destination → origin. Changing modes
   keeps your selected endpoints.
4. Open **Stops (N)** to see the current stop count and add up to four map points in outbound order. Use
   **Choose a stop** or **Select stop on map**, then reorder or remove entries.
   Numbered teal badges identify the stops on the map.
5. Open **Landing & Capture** in the header (the landing icon on phones).
   Choose a **Celestial body**, then select **Atmospheric landing**,
   **Powered landing**, or **Reference map budget**. Use
   **Atmospheric capture** to configure supported capture burns independently,
   then choose **Apply**. Built-in Kerbin maps start with the atmospheric
   landing assumption; capture and other bodies' landing overrides start off.
6. Adjust **Delta-V reserve** to add a percentage to the full mission budget.
   Choose **Show breakdown** under the total to inspect maneuvers and use the
   stage arrows to browse a multi-stop journey. **Hide breakdown** or Escape closes it.

All budgets are shown in **m/s**. For example, the stock Kerbin surface → Mun
surface route is **5,120 m/s**, or **6,840 m/s** for a round trip before reserves
with the default Kerbin landing assumption. Choosing **Reference map budget**
for Kerbin restores the map's **10,240 m/s** powered round-trip budget.
With stops, One way follows origin → stops → destination. Return only reverses
that itinerary, and Round trip follows it outward and then in reverse. Return
only starts at the selected destination point without including an outbound
flight or its arrival conditions. The reserve applies once to the full budget.

**Landing & Capture** distinguishes default assumptions from custom settings.
The comparison beneath the mission budget shows changes from supported landing
or capture choices before adding reserve. Select the comparison to edit the
affected body’s settings. A white arrow marks available atmospheric braking.
The arrow turns neon green when assistance is enabled in **Landing & Capture**, even
before you select a route. The arrow tooltip and maneuver breakdown identify
assistance used by the mission. A powered landing budget
of 0 m/s remains an engine-burn allowance.
**Apply** saves a draft; **Cancel** or Escape discards it.
**Use map budgets** turns off every landing override and capture choice.
**Restore defaults** instead brings back the active pack's starting
settings, including Kerbin's reentry assumption in supported built-in packs.
Neither action takes effect until you choose **Apply**. Other bodies can still
be configured individually, including a custom landing budget of zero.

The planner first avoids unrequested planet or moon parking visits, then finds
the lowest Delta-V budget for that itinerary. Necessary parent-system passages
and available reference-map connections remain usable. Add a map point under
**Stops** to deliberately compare a detour through another body; a smaller sum
of reference burns does not establish compatible transfer dates or orbit planes.

Stock, OPM, and compatible RSS reference orbits automatically consider direct
transfers between non-home planets' low or supported high elliptical orbits.
For example, **Duna low orbit → Dres
low orbit** is a calculated **1,532 m/s** estimate. **Duna low orbit → Gilly low
orbit** can use Eve's high orbit, avoiding a Kerbin layover. Open **Budget
assumptions** to distinguish modeled transfers from published map figures.
RSS coverage includes low and high reference orbits at every supported non-home
planet. Mercury, Venus, Mars, and Ceres now have explicitly modeled bound high
orbits, alongside the modern outer-system references. Mars's moon connections
use the same stated high orbit and encounter speeds. Direct bound-orbit transfers
and their moon branches avoid an unrequested Earth layover.

Supported moons sharing a parent also have direct low-orbit transfers. These
use the moons' orbital radii and relative orbital planes, together with their
own departure and capture burns. **Mun low orbit → Minmus low orbit** is a
**330 m/s** reference estimate without a low Kerbin orbit stop. Existing native
Kcalbeloh moon pairs retain their published complete-pair budgets.

**Swap** reverses both the endpoints and the stop order. Changing systems keeps
map points available in the new pack and removes unsupported stops. **Clear route**
removes the endpoints and stops, clears their highlighting, and hides the breakdown.
The selected system, trip mode, reserve, landing and capture choices, and link
allowances stay in place.
Atmospheric choices follow body IDs, so swapping or changing mission modes keeps
them. Changing systems retains compatible choices, including turning Kerbin's
landing assumption off. RSS and imported custom packs have no automatic Kerbin
landing assumption.

The **Custom planet packs** manager accepts up to five JSON packs and keeps them
in this browser; files are not uploaded. If browser storage is unavailable, packs
remain usable for the session. Use **Export current pack** to save a copy or start
editing a new pack. See the [custom pack guide](CUSTOM_PACKS.md) for the format
and a small working example.

### Manage & Share plans

Choose **Plans** (the folder in the map header or the button at the bottom
of CommNet) in either Basic or Advanced mode. The planner automatically
saves one working plan in this browser’s IndexedDB and restores the last
successful save on reload. It recalculates results from your inputs using
the current engine. You can save a partial route, a relay setup without a mission,
or unfinished inputs. Wait for the local save to finish before closing
the tab.

- **Save as** keeps an independent named copy. Use up to 80 characters
  and a distinct name. Names ignore capitalization and surrounding spaces.
  You can keep up to 100 plans, subject to browser storage space.
- **Open** loads a working copy. Later edits autosave to the working plan.
  Use **Update** to write those changes to the opened named plan.
- **New plan** keeps the selected planetary system and resets the route,
  allowances, assumptions and CommNet inputs. It keeps your Basic or
  Advanced preference and every named plan. Before replacing changed
  inputs, save a copy, continue without saving, or cancel.
- Use the three-dot menu to **Rename**, **Duplicate** or **Delete** a plan.
  Deleting the current named copy leaves your working inputs in place.

If another tab changes a named plan, save your work separately or open
the newer copy. If working autosave pauses, close Plans to review the
warning before deciding which working copy to keep. To reopen a plan
that needs a custom planet pack, install the original matching pack.
Plans stay in this browser profile on this device and site. There is no
account or server sync. Export important plans before clearing site data.

If a save fails, keep the tab open. You can keep editing and export valid
sections even when storage is unavailable. Free space or close a blocking
tab, then choose **Retry local save**. If the previous plan needs a different
pack or planner version, restore that first. **Retry saved plan** tries to
read it again. **Replace saved plan with this one** overwrites the browser’s
working copy with this tab’s inputs.

### Share or import a plan

Choose **Plans → Share / Export** for current inputs, including unsaved edits.
Use **Share / Export** in a saved plan’s three-dot menu for that saved copy.
Choose one or more sections. The planner preselects every section you have
visited. You can share a partial mission or a relay setup on its own.

- **Delta-V mission** includes the route, stops, mode, reserve, landing and
  capture settings and link allowances.
- **Network & Deployment** includes the constellation, retained body
  profiles, antennas and deployment controls.
- **Signals** includes the directed chain, antenna choices, geometry and
  time settings. Both CommNet options include shared radio settings.

Complete any flagged inputs or deselect their section. **Copy link** and
**Export JSON** use the same selection and planetary system. The planner
encodes the plan in your browser without uploading it or storing it on a server.
Anyone with the link or file can read and forward the included inputs.
The plan follows the `#` in the URL. Browsers omit that fragment from normal
HTTP requests, but page scripts, history and clipboard tools can see it.
[Shared copies](PRIVACY.md) are unencrypted.
Local plan names stay private to this browser. Links over 2,000 characters
can be awkward to send. Use JSON if a link is cut short or exceeds 4,096
characters or 128 KiB unpacked. Custom systems always use JSON, including
the whole pack (1 MiB maximum) within the 1.5 MiB file limit.

Open a link or choose **Plans → Import** for a plan file. Review the
preview, then cancel or choose **Load plan**. An unsupported format or
incompatible planetary configuration can prevent loading. A matching name
alone does not establish compatibility. Loading starts an unnamed working copy.
It replaces your inputs and omitted sections start with defaults. Save
a copy of existing edits when prompted if you want to keep them. Named
plans stay unchanged. A missing custom pack needs your permission to
install. If the ID conflicts, check **Planet packs** and back up your
data before making room or changing an installed system.

Plans that include a mission open on the Delta-V map. Otherwise, Network
opens when included, and Signals opens for a Signals-only plan. Loading
keeps your Basic or Advanced preference.

If another tab saves while you preview, the planner checks the latest local
copy. If your edits conflict or the saved copy needs attention, choose
**Review local plan**. Use **Save as** to preserve your edits separately
before loading the browser’s saved working plan. You can return to the
preview without selecting the file or opening the link again.

Keep the link or file until saving finishes. If browser storage is full
or interrupted, a loaded plan may exist only in the tab. A custom pack
can be installed even if the working save later fails. Resolve any
working-plan conflicts before trying to load again.

### Zoom and navigate the map

Scroll the wheel or trackpad over the map to zoom around the pointer. The
**Zoom in** and **Zoom out** buttons zoom around the center. Drag a zoomed map
to pan. On touchscreens, drag with one finger or pinch with two, and tap a node
to select it. The map controls are keyboard-accessible, and focusing an
off-screen node brings it into view. Zoomed content can fill the map area.
Use **Fit map to view** to restore the current view's default framing.
Wheel zoom and the map buttons animate briefly unless reduced motion is enabled.
Ctrl-wheel and Cmd-wheel remain available for browser zoom.

On a phone, **Landing**, **Plans** and **Relays** are in the header.
Open the three-dot menu for **About** and **GitHub**.
**Stops** and **Clear route** sit beside one another below the reserve control.
Open **Show breakdown** to read the maneuvers above the mission dock. When
a maneuver page is taller than the available space, scroll inside the panel.
Press and hold a maneuver row for its full label and estimate details. When the
map is dense, zoom in before selecting a node or use **Map view** for a
closer regional view. Stock, OPM and RSS use branching maps in phone portrait
view. Start at Kerbin or Earth near the bottom. The moons branch sideways from
low orbit, and interplanetary transfer lanes run upward from the flyby junction.
Away from the shared departure, a gap where lines cross marks separate routes.
In **All systems**, Kerbol and Kcalbeloh have separate sets of branches.
On phones, the overview can stack the systems when the taller viewport makes
the fitted stations easier to see.
The marked wormhole connects the two systems when wormholes are enabled.
Choose **Kerbol system** or **Kcalbeloh system** for a closer look. Built-in
pack source notices are in **Sources & assumptions**, available from **About** in the phone menu.

The camera stays in place during mission edits and when opening other planners.
Switching packs or map regions restores the fitted view. Choosing a searched
stop outside the current region can reveal its region. A stop already included
in the current map keeps that view open. Resizing keeps the zoom level and can
reposition the view around the nearest retained node when the layout reflows.

With Kcalbeloh enabled, **Map view → Kcalbeloh system** brings Kcalbeloh, Maelg,
Sunorc, and Aralc together in one continuous map. **Kerbol system** stays separate,
while **All systems** includes both. Individual regional views remain available
for a closer look, keeping related planets and moons together. Main connections stay
visible; additional transfer lines appear when your selected route uses them.
Changing views keeps your mission selections and budget;
routes still use the complete pack. Use **System overview** from a close-up to
return to the combined Kcalbeloh view.

Switching between Stock and OPM retains Kcalbeloh and the selected wormhole
setting; choosing RSS disables the add-on. Use **Disable Kcalbeloh** in the
manager to return to the base pack.

With **Wormholes** off, local routes remain available in both systems, but the
supplied map has no Kerbol–Kcalbeloh connection. Local link allowances cannot
create that missing interstellar route. Disabling wormholes clears their entered
allowance; enabling them again starts with that allowance blank. Other compatible
allowances, endpoints, and stops are retained.

The desktop **All systems** overview combines the familiar Kerbol map with the
unified Kcalbeloh map. It adjusts their arrangement for the available screen
shape and shows the actual wormhole connection when enabled. Zoom into either
system while keeping the full route available, or select a regional view for a
closer look at its planets and moons.

Some Kcalbeloh connections have no published Delta-V budget. Open
**Link allowances** from the Add-ons tab, or from the route status when a link is
missing. Enter the complete **Forward** and **Reverse** costs following each
field's endpoint arrow.
These link directions stay fixed when you change mission mode. Blank leaves a
direction unavailable, and zero is an explicit user assumption. Choose **Apply**
to use the draft. Source data and exported JSON keep those links without a cost.

Open **Relays** in the header (the satellite icon on phones) to plan a local
CommNet constellation. Choose a body, orbit altitude, relay count, and antennas,
then inspect **Network**, **Deployment**, and **Body data**. In Network, use
**Constellation setup** for both antenna loadouts. The antenna lists include
**Antenna array…** and **Custom antenna…** in both modes. The overview separates
equatorial coverage from neighbor connectivity. In **Link performance**, read
the **Worst case** and **Best case** of the strongest surface hop across a full
equatorial rotation. A weak worst case can occur even with full equatorial
coverage. A zero worst case warns that the local link can drop out. Kerbalism
profiles show science rate at these same positions, with **Unavailable** for a
connected hop whose rate data is missing. **Rotate relays** in **Relay
geometry** updates the sample surface link independently. Start in **Basic**
or choose **Advanced** for body edits and detailed settings. Switching views
keeps your configuration; **View settings** reveals active Advanced settings
while in Basic. Your browser remembers the view separately from the working
plan, which restores relay and signal inputs on reload when storage is available.
Closing the tool keeps your Delta-V mission intact. Kcalbeloh planets and moons
load their body data automatically with either base system and wormhole setting.
In Advanced, **Restore preset**
returns edited body data to the reference values. The
[relay guide](RELAYS.md) explains the calculations and supported data.

Use **Deployment** to plan a carrier for the relay count set in Network.
Compare **Lower carrier** and **Higher carrier**, check the orbit-validity
banner, then read the release interval and first-to-last deployment time in
**Deployment plan**. For an orbit that fits the entered limits, follow
**Deployment instructions** for the injection burn, release apsis, and burn
needed to circularize each relay. The burns are separate from your Delta-V
mission budget. Advanced exposes the clearance margin, and the collapsed
**Deployment field guide** explains the assumptions.

**Radio setup** selects Stock CommNet, either RSS configuration, PBC, or the explicit
**Kerbalism + CommNet**, **Kerbalism + RSS**, and **Kerbalism + RSS + CBK** presets
for Kerbalism 3.44. RSS maps start with RSS antenna powers (20× stock) and stock
DSN powers; select a CustomBarnKit option if your installation includes its RSS
DSN patch. Radio setup is shared by Network and Signals and can be changed
independently of the body map. Kerbalism presets retain CommNet range and signal
rules and add **Communotron 8**. **Signal strength** always means raw CommNet
strength in Network and Signals. Kerbalism profiles separately show
**Transmission efficiency**, the `S^k` factor used for science transmission.
Damping changes that efficiency; it does not change maximum antenna range. In Advanced,
open **Kerbalism damping** to use the automatic 3.44 reference exponent or enter your
installation's exponent.
Damping settings are shared by both tabs. Reach and coverage still use raw
CommNet geometry; transmission efficiency and science rate are separate results.
See [Kerbalism radio configuration](RELAYS.md#kerbalism-radio-configuration).

Choose **Probes Before Crew + CommNet** or **Probes Before Crew + Kerbalism**
explicitly for PBC **3.3.2** with Community Tech Tree. PBC changes individual
antenna powers; it does not apply a universal multiplier or change DSN powers.
In Advanced, **DSN modifier** starts at **1×**; enter PBC's recommended **0.35×**
only if that matches your save. The modifier is shared by Network and Signals
and also updates automatic Kerbalism calibration. Planet-pack selection does
not enable PBC, and no combined PBC + RSS installation is modeled. See the
[PBC radio guide](RELAYS.md#probes-before-crew-radio-configuration) for the
pinned sources, antenna table, and compatibility limits.

With a Kerbalism preset, **Relay-to-relay science rate** and **Surface-to-relay science rate**
estimate the selected local hops. Signals shows the sending endpoint's rate
for a direct link and the slowest transmission rate on a configured relay path. In Advanced, open **Science rate settings** and set **Antenna
speed** to your game setting; the default is **1.5× (Normal)**.
**Minimum science rate** defaults to **1 bit/s**;
set it to zero to remove that minimum. The field keeps Kerbalism's configuration
unit, bit/s. A science rate raised to that default minimum appears as **0.125 B/s**.
Science-rate results use
decimal **B/s**, **kB/s**, **MB/s**, or **GB/s** (8 bits per byte, 1,000 bytes per
kB). These settings are shared by both tabs.
For custom power, enter the craft's full-strength rate in **B/s** before speed
and damping; leaving it blank keeps the science rate unknown without hiding signal
results. These are single-hop estimates, before any slower onward relay links.

In Advanced, choose **Antenna array…** under **Relay antenna** or **Surface antenna** to mix
catalog parts and counts, then choose **Apply**. A relay loadout is fitted to each
satellite separately; antennas on different satellites do not combine. Arrays
use the selected radio setup's powers. Custom powers are final effective values
and are never scaled automatically.

Open **Relays → Signals** and choose two bodies, their antennas, and which
endpoint receives. The **Antenna array…** and **Custom antenna…** choices work
in Basic. A receiving vessel needs a relay-capable antenna. You can choose a
DSN preset at the homeworld.

Read the **Full**, **Partial**, or **Insufficient orbital range** indicator
alongside the worst and best performance estimates. These describe potential
signal before obstruction. A weak-link warning calls out signal below 5% or
science throughput below 1 B/s in the worst checked configuration. Scrub
**Explore orbital alignment** to inspect the distance and signal ranges. With
Kerbalism you can also plot transmission efficiency and science rate. Yellow
marks possible blockage by the shared parent.

For an interplanetary relay path, use **Add relay** between transmitter and
receiver. Pick a body and relay-capable loadout for each intermediate craft.
Move or remove relays using the controls on each row. **Best available path**
compares the direct connection with the complete configured chain. It selects
the stronger CommNet signal at each sampled position and considers blockage
when estimating usable links. **Forced relay path** requires every configured
relay in order. With Kerbalism, science throughput follows the selected path.
**Route overview** lists the hops in order. Select an individual link there to inspect its graph at the
same route alignment. Select **Back to overall** to return. On smaller screens,
expand **Individual links** first. **Compare connection paths** shows separate
tables for potential and after-blockage performance at shared positions. The DSN stays at the
receiving end of the path.

For a cross-parent or parent–moon link, read **Conservative orbital bounds**
instead of the alignment chart. For **Kerbin → Duna → Ike**, the cards show
each hop’s potential and the antenna range. Even a positive lower estimate
does not tell you whether the path is clear. Hop extremes can occur at
different positions.

Choose **Advanced → Simulate specific orbital positions** for a phase sweep
or an in-game date and UT. For the same route, select **Duna around Kerbol**
to move Duna and Ike together, or **Ike around Duna** to move Ike locally.
The other orbits stay at their reference UT or fixed angles. The date graph
shows the longer-term variation and can miss short moon motion between
samples. A parent–moon link reports unknown local visibility because the
planner uses body centres and has no local craft altitude. The simulation remains separate from the
envelope. Actual orbits use a tilted view to show inclination. Circular
reference geometry and manual circular orbits use a top-down view. Advanced
also offers orbital overrides and exact manual distance. The [signal guide](RELAYS.md#interplanetary-signals)
explains the supported orbital pairs, alignment definition and model limits.


## About these estimates

Open **Budget assumptions** beside the total to see the selected mission's
published map figures, calculated estimates, budgets you entered, atmospheric
assumptions, and default landing budgets. **This mission** shows the planning
total, with base Delta-V, reserve and any rounding listed separately.
The header information button (on phones, **More options → About**) opens **Sources & assumptions** for the active pack.
Imported budgets remain author-supplied even when their source metadata names a
map or model. The **Privacy** disclosure under **Sources & assumptions** explains
hosting, analytics and local storage.

The numbers have three distinct origins: published map budgets, calculated
reference estimates, and personal allowances or reserves. For example, the
**1,898 m/s** Duna low orbit → Gilly low orbit estimate combines a **1,428 m/s
calculated** Duna → Eve high-orbit transfer with **60 + 410 m/s from the Stock
map**. It is not an in-game measurement or a simulated flight.

These estimates add up the maneuvers available on the map; they do not simulate
a flight. Stock/OPM retain their Kerbin-centered
reference branches and RSS its Earth-centered branches, with modeled direct
bound-orbit links between supported non-home planets.
The planetary links reach low circular and supported high elliptical orbits used
by moon branches; sibling-moon links provide supported local alternatives.
Other reference routes can still include parent-planet parking stops because
more direct escape or transfer trajectories are absent from the graph. Those
stops describe the supplied itinerary, not physical requirements for spaceflight.
Kcalbeloh adds complete reference-pair transfers; custom pack estimates depend
on their supplied data.
Flight dates, plane-change optimization, gravity assists, and vehicle performance
are not modeled.

**Direct planetary transfers use circular, coplanar planetary orbits.** Spacecraft endpoints
can be low circular or supported high elliptical reference orbits. Stock and RSS
high-orbit energy at the retained map references is inferred from the rounded
circularization increment only when it implies a valid bound orbit. OPM and eight
RSS planets use explicit high-orbit geometry; RSS Vesta and Jupiter retain their
bound map-inferred references. Each pair includes
powered departure and arrival capture, rounded separately. Planetary
eccentricity, inclination, and
dated encounter geometry are omitted. The same nominal pair reverses its two
components for the return. These figures are calculated estimates, rather than new
published map budgets.

**Sibling-moon estimates use circularized reference orbits.** The transfer lies
in the inner moon's orbital plane and meets the outer moon at an assumed mutual
node, using their relative inclination and longitude of ascending node. Escape
and capture at the moons are both charged. Orbital eccentricity, actual phase,
travel dates, and gravity assists are not solved. Co-orbital rendezvous,
retrograde pairs, and unsupported binary geometry keep their reference routes
instead of receiving an ordinary Hohmann estimate.

**Atmospheric choices do not simulate entry.** Ideal capture assumes the
atmosphere replaces separately listed arrival and circularization burns with
0 m/s of engine burns; later correction burns are excluded. Built-in Stock,
OPM, and their Kcalbeloh configurations assume **0 m/s** for Kerbin's landing
step, using atmospheric braking and parachutes. This leaves ascent, orbital
capture, and combined transfer costs unchanged. Safe entry and any deorbit or
correction burns are not calculated. In **Landing & Capture**, choose
**Powered landing** to enter an engine-burn budget, or
**Reference map budget** to restore the original landing cost.

Other supported bodies keep their reference landing budgets until you choose a
different method. **Atmospheric landing** explicitly assumes no landing
engine burn; **Powered landing** accepts your own amount, including zero.
Entry heating, guidance, and parachute performance are not modeled.
The reference option restores the source's original landing budget.
Built-in atmospheric landing placeholders reuse launch
budgets; they are not verified landing costs or guaranteed maximums.
The source data and exported packs retain their original figures.
See the [data guide](DATA.md) for worked examples and the exact scope of
the adjustments.

**OPM uses calculated estimates.** Orbital and airless-body budgets use
pinned official 2.2.12 constants and parking orbits above current atmospheres.
The original encounter branches use inclination at a nominal orbital-node
encounter; direct planet-pair links use the coplanar model described above.
Neither simulates a dated trajectory. Tekto and Thatmo retain historical
atmospheric ascent allowances, also used as landing placeholders.
See the [data guide](DATA.md) for the calculations and limitations.

**Kcalbeloh uses its official 1.1.8 reference map.** Missing stellar-connector and
binary-system costs require user allowances, as does the wormhole link when
enabled. With wormholes off, no interstellar transfer is supplied. Noi and
individual Simetra/Simeht low orbits lack priced map states; see the
[data guide](DATA.md#kcalbeloh-configurations) for exact coverage and supported
installation settings.

**RSS combines a community Solar System map with calculated estimates** for
33 base-mod bodies. Saturn, Uranus, Neptune, Pluto, and Triton use selected
parking altitudes above their modern atmospheres. Mercury, Venus, Mars, and
Ceres retain their stated low altitudes and use explicit bound high ellipses.
Affected orbital budgets are recalculated and labeled as models; retained map
figures and atmospheric surface allowances remain separate. See the
[inner-system](DATA.md#rss-inner-system-reference-model) and
[outer-system](DATA.md#rss-outer-system-reference-model) reference models
for choices and calculation assumptions.

**Relay coverage is equatorial.** A working local ring estimates local
coverage. Use Signals to check a direct link or configure a path back to the
homeworld's Deep Space Network (DSN). Signals uses source-backed 3D orbits
where available. Its orbital envelope estimates potential performance before
blockage. Advanced checks modeled obstructions at selected positions or dates.
Spacecraft altitude, local horizons, unknown occluders, power consumption,
antenna deployment, breakage, plasma and storms are outside these estimates.
Radio presets use stock CommNet rules with Stock, RSS, PBC, and Kerbalism
configurations. Communotron 8 can send but cannot relay. RealAntennas and
RemoteTech use different models and are not simulated; custom powers do not
reproduce those models. The
[validation record](VALIDATION.md) describes the
checked data, independent calculation tests, and remaining limits.

