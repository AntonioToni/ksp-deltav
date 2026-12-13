# Changelog

## 1.3.0 — Planning & Sharing (pending release)

- Pick up where you left off after a reload. Save independent named plans and update them when you choose.
- Share any combination of Mission, Network & Deployment and Signals by link or JSON. Export a custom system with its plan in one JSON file.
- Preview a link or file before replacing your working plan. The planner opens the map, Network or Signals automatically and keeps your named copies.
- Recover from conflicting edits in another tab. Shared planetary references and compatibility checks help prevent loading a plan against the wrong system.
- Reach Plans and the overflow menu on small phones and review save warnings on the map or in CommNet.
- Refresh the browser favicon and Apple touch icon with opaque PNGs.
- Update Cloudflare development and deployment tooling to include the WebSocket memory exhaustion fix ([GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)).

## 1.2.1 — 10 December 2026

- Make the Privacy section easier to read with consistent text styling. Shorten maneuver breakdown tooltips and accessible descriptions to clarify the source of each Delta-V estimate. [#96](https://github.com/AntonioToni/ksp-deltav/issues/96)
- Improve the Planet packs dialog on desktop and mobile. Highlight the active configuration, clarify when wormhole changes take effect, and make JSON import and export easier to find. [#97](https://github.com/AntonioToni/ksp-deltav/issues/97)
- Update the minimatch development dependency from 11.0.9 to 11.0.12 to incorporate upstream security fixes. [#101](https://github.com/AntonioToni/ksp-deltav/pull/101)

## 1.2.0 — 5 December 2026

### CommNet Signals and radio profiles

- Compare estimated orbital signal envelopes for direct links and manually configured paths with up to three intermediate relays. Best available path compares the direct link with the configured chain by modeled CommNet signal; Forced relay path uses the configured order.
- Use supported elliptical and inclined orbits, or retain circular reference geometry. Advanced can simulate relative phase or a selected in-game date with supported orbital elements.
- Basic shows conservative separation and radio bounds for supported links across orbital parents, with individual estimates for each relay hop. These bounds describe distance-based potential before obstruction.
- Advanced can sweep a selected planet or moon orbit while carrying its descendants. The in-game date overview uses a shared UT for every hop and the direct link, and retains longer planetary variation on routes that include fast moons.
- Separate raw CommNet strength from Kerbalism transmission efficiency. Display science rates in decimal B/s, kB/s, MB/s or GB/s; keep the minimum-rate configuration in bit/s.
- Add Probes Before Crew 3.3.2 radio profiles, optional Kerbalism support and a configurable DSN modifier.
- Preserve the selected planetary positions when reversing a configured relay path.
- Offer OPM’s optional CustomBarnKit tracking station with a fourth DSN level rated at 2 Tm when enabled.

### Maps and interface

- Use the pinned Stock map’s 930 m/s Kerbin interplanetary escape and powered capture budget in both directions.
- Add map zoom, pan and fit-to-view controls, including keyboard and touch navigation.
- Refine Kcalbeloh regional maps and the combined All systems view.
- Refresh the mission controls and Network, Deployment and Signals views, and improve usability on small screens.
- Show the best and worst modeled local surface-link performance across a constellation's rotation.
- Simplify the map background to a navy gradient and introduce consistent planet-and-orbit branding.

### Search and documentation

- Refresh search and social descriptions, site-name structured data and the JavaScript-independent introduction to match supported features.
- Provide SVG and 96×96 PNG favicons at stable URLs.
- Keep a concise README with a dedicated user guide, contributing guidelines and structured issue templates.

### Hosting and privacy

- Host the canonical planner at **[ksp.antoniotoni.com](https://ksp.antoniotoni.com/)** using Cloudflare Workers Static Assets. The former GitHub Pages address now serves a legacy redirect.
- Browser-local data does not move between origins. Import previously exported custom-pack JSON files on the canonical host and reselect your relay planner mode. The redirected legacy address no longer provides the old application's export interface. Do not clear legacy browser storage if you still need to recover data.
- Replace GoatCounter with Cloudflare HTTP Traffic Analytics and Web Analytics for eligible production visits. Cloudflare may inject a browser performance beacon; EEA, UK and Swiss visitors are excluded from RUM. No application-embedded analytics script or custom tracking events. See [Privacy](docs/PRIVACY.md).
- Validate PRs and production using desktop/mobile regression checks; production deploys the exact tested artifact and verifies the live receipt. Native PR previews use separate origins and indexing safeguards.

These are planning estimates, not flight trajectories or automatic in-game network routing. See the [relay guide](docs/RELAYS.md) and [validation record](docs/VALIDATION.md) for model limits and evidence.

## 1.1.0 — 16 November 2026

This update adds Basic and Advanced CommNet views, explains relay deployment
visually, and makes landing assumptions easier to find and change.

**[Open the planner](https://ksp.antoniotoni.com/)**

### CommNet relay planning

- Added a shared **Basic / Advanced** selector across Network, Deployment,
  Body data, and Signals. Basic is the starting view; Advanced retains the
  technical controls. Switching views preserves the active configuration and
  calculated results. Only the view preference is remembered across reloads.
- Basic shows body data as a readable reference, with a shortcut to edit it
  in Advanced. Notices identify active custom Advanced settings and provide
  a way to review them, including hidden clearance margins.
- Added a dedicated **Deployment** diagram showing the target orbit, lower
  or higher carrier orbit, periapsis, apoapsis, and shared release point.
  The diagram reflects the existing deployment calculations and orbit limits.
- Improved signal direction and planet-position labels, relay-to-relay signal
  and science-rate labels, metric readability, and expandable assumptions
  and source references. The surface antenna now displays **Communotron 16**.

### Landing & Capture

- Replaced the Atmosphere / Aero controls with **Landing & Capture**. Select
  a body and choose atmospheric landing at 0 m/s, a custom powered landing
  budget, or the reference map budget. Orbital capture is configured separately.
- Added route-specific landing and capture notices with an **Edit** shortcut.
  Notices describe adjustments applied to the selected route.
- Added distinct **Use map budgets for all** and **Restore recommended
  defaults** actions. Changes remain a draft until Apply; Cancel or Escape
  discards them. Fixed reset tooltips blocking footer buttons on narrow screens.

**Default budget change:** supported built-in Kerbin maps now assume atmospheric
braking and parachutes, with **0 m/s of landing engine burns**. Other atmospheric
bodies keep their reference budgets until configured individually. RSS and
imported custom packs do not receive the Kerbin default.

For the Stock Kerbin surface → Mun surface → Kerbin surface round trip, the
default budget is **6,840 m/s** before reserves. Selecting Kerbin's reference
landing budget restores **10,240 m/s**. Launch, transfer, and unrelated capture
costs remain included. The 0 m/s landing allowance does not guarantee safe entry
or touchdown.

### Layout and usability fixes

- Kept map nodes at a comfortable size on large screens and centered mission
  controls on ultrawide displays.
- Improved spacing between Jool moon points so hover rings and pointer targets
  stay separate in short layouts.
- Improved mobile dialog scrolling, control spacing, text, chart legends,
  and error messages. Fixed antenna-label truncation at 320px.
- Stabilized the antenna-array browser test by waiting for its menu to finish
  opening before selecting an option.
- Added a small scattering of yellow, orange, and red background stars,
  mixing dots and + shapes.

Routing, relay coverage, deployment, CommNet, and Kerbalism calculations retain
their existing models. Signal and bitrate estimates still cover individual
links rather than a complete relay path back to the DSN.

The release baseline passed **1,344 unit tests** and **381 production browser
checks**, with additional mobile and ultrawide layout verification.

**[Full comparison](https://github.com/AntonioToni/ksp-deltav/compare/v1.0.0...v1.1.0)**

## 1.0.0 — 13 November 2026

First stable release of KSP Delta-V Planner.

**[Open the planner](https://ksp.antoniotoni.com/)**

- Interactive maps for Stock, OPM, RSS, Stock + Kcalbeloh, and OPM + Kcalbeloh.
- One-way, round-trip, return-only, and multi-stop mission budgets, with reserves,
  atmospheric options, and optional maneuver breakdowns.
- Custom planet-pack imports and exports, plus Kcalbeloh regional views and
  wormhole configurations.
- Local equatorial relay coverage, antenna arrays, resonant deployment estimates,
  and directed interplanetary signal checks.
- Kerbalism 3.44 signal damping and science bitrate estimates, with editable
  antenna speed, minimum rates, and custom antenna rates.
- Responsive keyboard and touch controls, animated routes, and reduced-motion
  support.

Delta-V figures are planning estimates from documented reference data and models.
Atmospheric options use idealized assumptions or user-supplied landing allowances.
Relay coverage is equatorial. Signals and bitrates cover individual hops;
complete relay paths back to the DSN remain outside the model. Dated trajectories,
ElectricCharge availability, antenna operating state, and storms are not simulated.

The application baseline passed **1,262 unit tests** and **315 production browser
checks**, with live mobile and desktop verification.

This release uses **GNU GPL v3.0 only** (`GPL-3.0-only`). Third-party notices remain
applicable, and previously distributed MIT versions retain their original
permissions.

See the versioned [README](https://github.com/AntonioToni/ksp-deltav/blob/v1.0.0/README.md),
[data guide](https://github.com/AntonioToni/ksp-deltav/blob/v1.0.0/docs/DATA.md),
[relay guide](https://github.com/AntonioToni/ksp-deltav/blob/v1.0.0/docs/RELAYS.md),
and [validation record](https://github.com/AntonioToni/ksp-deltav/blob/v1.0.0/docs/VALIDATION.md)
for supported configurations, sources, and assumptions.
