# Validation record

Initial review: **28 October 2026**, with dated extensions below. This record
distinguishes source transcription, calculation correctness, and physical
feasibility. It does not certify flight-ready trajectories or compatibility
with arbitrary mod patches.

## v1.3.0 planning and sharing regression

The release candidate reuses the [#11 baseline](#issue-11-calculation-corrections).
These automated comparisons check whether the current engine reproduces
results from restored inputs. They add no in-game observations.

- [Snapshot tests](../src/planning/snapshots.test.ts) compare URL and JSON
  round trips for Stock, OPM, RSS and both Kcalbeloh bases with wormholes on
  and off. They compare the route, relay and deployment results, orbital
  signal and Kerbalism bitrate before and after restoring the same inputs.
- [Reference](../src/data/planetaryReferences.test.ts) and
  [compatibility](../src/utils/planetaryCompatibility.test.ts) tests check
  full IDs, parent context, pack and reference fingerprints, and explicit
  custom inputs. Matching a display name cannot establish compatibility.
- [Working plans](../e2e/working-plan.spec.ts), [named plans](../e2e/saved-plans.spec.ts)
  and [sharing](../e2e/plan-sharing.spec.ts) exercise reloads, independent
  copies, storage failures, competing edits, custom pack installation and
  navigation for all seven nonempty section combinations.

## Issue #11 calculation corrections

The audit reproduced the discrepancies on production baseline
`b177b72f5a958949c2b2330f0b21547ecf2e6ed0`. The table gives model or source
checks. The December 2 comparisons below are separate in-game observations.

| Reproduction and independent expectation | Baseline planner | Corrected planner |
| --- | --- | --- |
| Stock Dres → Duna → Kerbin, one RA-100 per craft, circular reference, 90° and reference UT 11,000,000 s. Forward hop distances are 31.273851 and 13.842436 Gm. Reversal exchanges them, retaining 72.77% raw route strength and the Best available path selection of the relay. | Reverse hops 15.548923 and 58.029413 Gm, 35.59%, selects direct | Reverse hops 13.842436 and 31.273851 Gm, 72.77%, selects relay |
| OPM 2.2.12 with CustomBarnKit and without GPP, RA-100 at 200 Gm, range and DSN modifiers 1. Geometric range from a 100 Gm antenna and a 2 Tm station is 447.2135955 Gm. The CommNet curve gives 57.88854382%. | No level 4. Level 3 gives 158.1138830 Gm and 0%. | Opt-in level 4 gives 447.2135955 Gm and 57.88854382%. Level 3 retains its baseline result. |
| Stock powered Kerbin surface → Duna surface. The pinned map totals 3,400 + 930 + 130 + 250 + 360 + 1,450 = 6,520 m/s. | 950 m/s Kerbin escape or powered capture, 6,540 m/s outbound total | 930 m/s in both directions, 6,520 m/s outbound total |

- **Relay geometry.** Compare all body positions in the same frame and exchange
  hop order. In the circular fixture, place Dres at 0°, Kerbin at 90°, and
  Duna at `3.140000104910371 + 2π × 11000000 / 17315400.142569773` radians.
  The three radii in that order are 40,839,348,203 m, 13,599,840,256 m and
  20,726,155,264 m. Use Euclidean separations and multiply the two raw signal
  values for the 100 Gm hop ranges. The browser fixture checks the audited distances within 0.05 m
  and the displayed strength to 0.01 percentage points. The existing date
  control at UT 0 retains 88.19% raw route strength. The unit fixtures cover
  circular and Actual orbits, direct and one-to-three relay paths and phase
  boundaries. Directional radio eligibility and science can differ on reversal.
  [Pinned Stock orbital reference](https://github.com/Arrowstar/ksptot/blob/9972b57398742263af12374652799db210395499/bodies.ini)
- **OPM DSN.** OPM's four pins are 2, 50, 250 and 2,000 Gm. With
  `x = distance / sqrt(vessel power × effective DSN power)`, the independent
  raw signal inside range is `1 − 3x² + 2x³`. The unit fixture compares signal
  to within `5 × 10⁻¹⁰`. With a 0.35 DSN modifier, the effective maximum is
  700 Gm and the Kerbalism automatic damping exponent is about 45.51146. At
  modifier 1 the calibration uses its `k = 6` fallback. The extension leaves
  vessel powers and RSS tracking profiles intact.
  [OPM 2.2.12 patch](https://github.com/Poodmund/Outer-Planets-Mod/blob/ffedf02e23d2d620e1018d1467f5e485f7950fa0/GameData/OPM/Patches/OPM_CommNet.cfg) ·
  [Kerbalism 3.44 calibration](https://github.com/Kerbalism/Kerbalism/blob/39f9f43afe8b4f77aff0086c3866044287694475/src/Kerbalism/Sim.cs#L1819)
- **Stock map.** SVG `tspan4977` labels the 80 km Kerbin rail 930 m/s.
  The commit introducing 950 m/s gave no separate derivation. The correction
  is an exact map transcription. Stock-derived systems inherit it, and OPM's
  separate home transfer increment adjusts by 20 m/s so the calculated full
  OPM burn still sums to its original total. Atmospheric choices still apply
  only to the selected arrival legs. A 100 m/s custom Duna landing with ideal
  capture yields 4,560 m/s, or 5,472 m/s with a 20% reserve.
  [Pinned Stock map](https://github.com/Kowgan/ksp_cheat_sheets/blob/ca2d4910dd98e5fd14277b04ec686e61cd6967ce/delta_v_map_vanilla/DvMap_A4.svg)

Reproduce the corrections locally using the same inputs and expected values.

```sh
npx vitest run src/utils/signalPath.test.ts src/data/radioProfiles.test.ts src/data/stock.test.ts src/utils/atmosphericAssistance.test.ts src/utils/mission.test.ts
npm run test:e2e -- e2e/signal-path.spec.ts e2e/pbc-radio-profiles.spec.ts e2e/orbital-signals.spec.ts --grep 'audited circular|retains relay loadouts|optional OPM DSN|three-dimensional configuration'
```

The audit also identified limits outside these corrections. The planner uses a
global link-distance multiplier and a small tolerance for the marginal range
label. Extreme near-parabolic custom elements can lose phase precision near
periapsis. Analytic high ellipses use a chosen reference energy or SOI convention.
The relay model compares supplied body-centre routes, with same-body craft
positions and local horizons unknown. Short obstruction events can fall between
overview samples. Equatorial coverage and impulsive deployment use idealized
geometry. Kcalbeloh dates still depend on verified epochs and applicable patches.

Additional flight checks should record the post-patch settings and effective DSN
levels with and without CustomBarnKit and GPP, and compare matched vessel–vessel
and vessel–DSN links at a non-default game range modifier. For routed science,
record simultaneous UT, spacecraft positions, antenna loadouts, path choice,
per-hop status and rates in downstream-limited and obstructed cases. The December
2 comparisons did not independently measure those full input sets. Precise
pack-specific flight budgets and SOI constraints need controlled trajectories and
craft details before comparison with the planner's reference estimates.

## In-game validation

These comparisons use observations from a running KSP save and the public
planner, independently of the automated regression suite. They complement the
source and mathematical audits below; agreement with a displayed value does
not independently establish every model input or certify all configurations.

### Direct interplanetary links — 2 December 2026

Three spacecraft in an OPM + Kcalbeloh installation with Probes Before Crew
(PBC) and Kerbalism were compared with the production planner's Advanced
Signals, Actual orbits and in-game date mode. The game reported a DSN ground
station as the connection target in each case. The RA-15 had a final in-game
power of 15 Gm because of an additional mod override; the pinned PBC preset
expects 20 Gm. The measured 15 Gm value was used for these comparisons rather
than changing the PBC reference catalog. The HG-55's observed 25 Gm power
matches the PBC reference.

Shared planner settings: DSN level 3 (assumed effective power 250 Gm),
range multiplier 1, automatic Kerbalism damping (`k ≈ 6.00918`),
antenna speed 1.5× and minimum science rate 1 bit/s. These settings are
consistent with the reported default damping and the observed results;
the effective DSN power and all active difficulty settings were not
independently read from the save. Exact game/mod versions and the served
planner source SHA were not recorded at measurement time.

| Spacecraft / connection | Antenna configuration | Game date (Y9 D251) | Planner date / UT (s) | Predicted centre separation |
| --- | --- | --- | --- | ---: |
| Duna Exploratory Relay → KSC | 2 × RA-15, 15 Gm each; combined 25.2269 Gm | 04:51:27 | 04:53:00 / 79,030,380 | 30.315 Gm |
| Dres Probe → DSN | 2 × HG-55, 25 Gm each; combined 42.0448 Gm | 04:59:28 | 04:59:28 / 79,030,768 | 30.541 Gm |
| Moho Exploratory Relay → KSC | 1 × RA-15, 15 Gm | 05:02:44 | 05:02:44 / 79,030,964 | 17.470 Gm |

Duna used the equivalent stock-power Kerbalism radio setup with its actual
effective antenna rating. Dres used Probes Before Crew + Kerbalism with a
two-part HG-55 array; Moho used Kerbalism + CommNet to reproduce the overridden
RA-15 rating. Full-strength base science rates were 165 kB/s for RA-15
(including the identical two-part array) and 200 kB/s for HG-55. The game
displayed all three connections as available.

| Connection | Game raw signal | Planner raw signal | Planner transmission efficiency | Game science rate (kB/s) | Planner science rate (kB/s) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Duna → KSC | 67.41% | 67.41% | 9.35% | 23.14 | 23.138 |
| Dres → DSN | 78.67% | 78.66% | 23.64% | 70.94 | 70.934 |
| Moho → KSC | 80.23% | 80.23% | 26.61% | 65.86 | 65.86 |

**Disposition:** All three comparisons show close agreement: the maximum
absolute displayed raw-signal difference is 0.01 percentage points and the
maximum absolute displayed science-rate difference is 0.006 kB/s. The
relative differences calculated from the displayed rates are approximately
0.0086% (Duna), 0.0085% (Dres) and 0% (Moho). These are differences between
rounded readouts, not estimates of underlying model error at that precision.
The results support the combined orbital, antenna, raw CommNet strength,
Kerbalism damping and decimal byte-rate model under the tested conditions,
including identical-antenna power and science-rate aggregation and an
eccentric, inclined Moho orbit. No calculation correction was indicated.

Evidence and limits:

- Game and planner screenshots were compared manually. Duna's planner time
  was 93 seconds after the first game reading; a second game reading at
  04:54:36 showed 67.42% and 23.14 kB/s. Dres and Moho used matching
  displayed game times.
- The planner predicts body-centre separation, not the exact spacecraft-to-DSN
  distance. The spacecraft orbital altitudes were approximately 190.841 km
  (Duna), 277.752 km (Dres) and 343.625 km (Moho). Neither the physical
  link distances nor the effective combined powers were independently
  measured; orbital positions and combination rules have indirect support
  from the observed signal/rate agreement.
- The game's raw signal and science-rate readouts may have different update
  intervals and are rounded. Game transmission efficiency was not separately
  measured. The source-model assumptions remain documented in
  [RELAYS.md](RELAYS.md).
- This sample does not validate all PBC patches, weak-signal extremes,
  mixed arrays, multi-hop routing, obstruction predictions, Kcalbeloh-specific
  orbital paths or delta-v flight budgets. Further in-game checks should be
  recorded separately; final release-candidate validation remains outstanding.

### Weak-signal relay path — 2 December 2026

The same Moho and Duna relays from the direct-link comparisons were observed
with Moho now reporting Duna Exploratory Relay as its next connection target,
DSN connected and signal relayed. At Y9 D251 05:09:40 (UT 79,031,380 s),
the game displayed 13.72% signal and 1.6 B/s science rate. A second map-view
observation at 05:10:24 showed the same rounded readings and a relay path
through Duna toward Kerbin.

The production planner used OPM + Kcalbeloh, Kerbalism + CommNet (matching
the overridden RA-15 rating), Advanced Actual orbits, in-game date at
UT 79,031,380 s, Forced relay path, automatic damping and 1.5× Antenna
speed. The transmitter used one RA-15 (15 Gm), Duna used two RA-15s
(25.227 Gm combined), and the receiver was DSN level 3 (250 Gm).

| Hop | Predicted centre separation | Planner raw signal | Planner science rate |
| --- | ---: | ---: | ---: |
| Moho → Duna | 14.93 Gm | 13.71% | 1.614 B/s |
| Duna → Kerbin | 30.31 Gm | 67.41% | 23.144 kB/s |

The planner reported an available route, combined raw signal of 9.24%
(the product of the two hop strengths), weakest-hop efficiency below
0.01%, and a 1.614 B/s path science rate limited by Moho → Duna.
Its modeled direct Moho → Kerbin alternative was 80.22% and
65.823 kB/s.

**Disposition:** The first-hop signal differs from the in-game readout
by 0.01 percentage points; the predicted path science rate rounds to
the displayed 1.6 B/s. This supports the modeled forced-relay weak-signal
rate and bottleneck calculation under these conditions. The in-game
next-hop signal is not the planner's combined route metric. The latter,
the downstream hop's exact signal/rate, and physical hop distances were
not independently measured at this UT. The cause of the game's direct
path being bypassed was not established; local spacecraft visibility
is outside the body-centre model. This comparison does not establish
automatic route selection, obstruction timing, or bottleneck behavior
when a downstream hop is slower than the first.

### Downstream-limited local relay — 2 December 2026

At Y9 D254 01:07:24 (UT 79,081,644 s), the Duna Exploratory Lander
reported Duna Exploratory Relay as its next target, DSN connected, a
100.00% local signal and a 23.48 kB/s science rate. The lander carried
two Communotron 88-88 antennas, each rated 100 Gm. The relay retained
its two 15 Gm RA-15 antennas.

The planner's Duna → Duna → Kerbin configuration showed the lander's
combined power (168.179 Gm), relay combined power (25.227 Gm),
local maximum antenna range (65.136 Gm), and full-strength sender rate
(780 kB/s with 1.5× Antenna speed). It correctly left the local
separation and complete route performance unknown: a shared body centre
cannot locate a surface craft and a separate orbiting relay.

The downstream hop was therefore checked separately at the same displayed
UT, using Duna → Kerbin, two RA-15s, DSN level 3 (250 Gm),
Kerbalism + CommNet, Actual orbits and the same damping/rate settings
as above.

| Measurement | Observed in game | Planner |
| --- | ---: | ---: |
| Lander → relay raw signal | 100.00% | Unknown |
| Relay → DSN centre separation | Not measured | 30.223 Gm |
| Relay → DSN raw signal | Not measured | 67.57% |
| Relay → DSN transmission efficiency | Not measured | 9.49% |
| Lander science rate / predicted downstream rate | 23.48 kB/s | 23.478 kB/s |

**Disposition:** The calculated downstream rate rounds to the displayed
lander science rate. This is consistent with a downstream bottleneck
rather than the near-full-strength local hop, complementing the
first-hop-limited Moho relay comparison. The 780 kB/s figure is the
lander's full-strength potential, not an independently measured local
hop rate. The relay's contemporaneous in-game signal and science rate,
local distance, and exact downstream route were not separately measured.
This is a component-level comparison and indirect support for downstream
rate limiting, not a successful full-chain simulation of a same-body hop.
No calculation change was indicated.

The comparison also exposed misleading guidance to enter a manual distance
in Advanced for a same-body relay hop. Manual link distance currently
supports single links only; the wording was corrected without extending
the relay-chain geometry model.

### Hierarchical direct link: Ike to Kerbin — 2 December 2026

At Y9 D254 01:23:47 (UT 79,082,627 s), Ike Exploratory reported
a direct DSN connection (Crater Rim), 94.13% raw signal and 542.04 kB/s
science rate. The spacecraft was at approximately 180.191 km altitude
and carried two Communotron 88-88 antennas, each rated 100 Gm.

The production planner used OPM + Kcalbeloh, Kerbalism + CommNet,
a two-part Communotron 88-88 array (168.179 Gm combined), DSN level 3
(250 Gm), Actual orbits and the same displayed in-game time.
Automatic damping, 1.5× Antenna speed, range multiplier 1 and
minimum rate 1 bit/s were used. The Communotron 88-88 power and
base science rate are unchanged between the selected radio profile
and the PBC reference.

| Measurement | Game | Planner |
| --- | ---: | ---: |
| Ike → Kerbin raw signal | 94.13% | 94.12% |
| Science rate (kB/s) | 542.04 | 542.035 |
| Centre separation | Not measured | 30.223 Gm |
| Transmission efficiency | Not measured | 69.49% |
| Maximum antenna range | Not measured | 205.048 Gm |

**Disposition:** The raw-signal difference is 0.01 percentage points,
and the science rate agrees at the game's displayed precision.
The result supports the combined hierarchical dated-position and radio
model for a moon-to-homeworld link. The planner also reported conservative
separation bounds of 6.066–35.386 Gm and signal bounds of 92.09–99.74%
before blockage; these bounds and the sampled eclipse timing were not
independently verified by this single observation. Ike's orbital
displacement is small relative to the interplanetary distance, so the
agreement does not independently establish its precise local position.
No calculation change was indicated.

## Reference data checked

| Dataset | Pinned source | Comparison |
| --- | --- | --- |
| Stock maneuver map | [Kowgan / WAC KSP 1.7.3 map](https://github.com/Kowgan/ksp_cheat_sheets/blob/ca2d4910dd98e5fd14277b04ec686e61cd6967ce/delta_v_map_vanilla/DvMap_A4.svg) | All 49 source segment pairs, their supported reference altitudes, and high-ellipse moon branches. Printed grand totals are not substituted for segment sums. |
| Stock body physics | [KSPTOT constants](https://github.com/Arrowstar/ksptot/blob/9972b57398742263af12374652799db210395499/bodies.ini) | 48 radius, gravity, and atmosphere fields across 16 physical presets, with km → m and km³/s² → m³/s² conversions. |
| OPM | [Official 2.2.12 configs](https://github.com/Poodmund/Outer-Planets-Mod/tree/ffedf02e23d2d620e1018d1467f5e485f7950fa0/GameData/OPM/KopernicusConfigs) | All 16 contextual body records, including inherited Eeloo physics and nested Tal/Karen parents. Only Tekto/Thatmo surface allowances retain the [historical map](https://github.com/Kowgan/ksp_cheat_sheets/blob/ca2d4910dd98e5fd14277b04ec686e61cd6967ce/delta_v_map_outer_planets/DvMap_OP_2_A4.svg). |
| Kcalbeloh | [Official 1.1.8 configs](https://github.com/jcyuan06/Kcalbeloh-System/tree/1c61f4d3a9d72c76054855c4ee9330d3a3ee85a9/GameData/KcalbelohSystem) and [reference map](https://github.com/jcyuan06/Kcalbeloh-System/blob/1c61f4d3a9d72c76054855c4ee9330d3a3ee85a9/Kcalbeloh%20dv%20and%20Transfer%20Windows%20Map.png) | All 33 config contexts, 22 parking rows, and 33 complete transfer pairs. Two parking rows have no surface budget. All N.A. binary links remain unpriced. Both Stock and OPM compositions retain the same add-on data. |
| RSS | [Official configs](https://github.com/KSP-RO/RealSolarSystem/tree/75139b961567f4dab61af83fe162a7e52026558b/GameData/RealSolarSystem/RSSKopernicus) and [community map](https://github.com/davidson16807/mission-planner/blob/dc472f56101b260baee8814a94de985f44a6c9b2/rss-dvmap.webp) | All 32 physical presets and all implemented maneuver-map figures. Giant equatorial-radius patches and Titan's final gravity assignment were included. The initial review omitted five incompatible historical orbit-altitude labels; the separately modeled replacements are recorded below. |

The OPM/Kcalbeloh config comparison covered **49 files and 330 fields**:
radius, gravity, atmosphere, orbit, hierarchy, and explicit SOI overrides where
supplied. Independent SOI derivation also matched all 41 physical OPM/Kcalbeloh
rows. Kcalbeloh uses its default 1× configuration, HomeSwitch off, Wormholes on,
and the default stellar-size patch; Principia and rescaling are outside scope.
RSS review included its settings and plugin sources when checking SOI behavior.
The [data guide](DATA.md) and [relay guide](RELAYS.md) retain full attribution,
configuration assumptions, and model equations.

### Wormholes-disabled configuration extension

The additional Stock/OPM **Wormholes off** configurations were checked against
the same pinned Kcalbeloh 1.1.8
[settings file](https://github.com/jcyuan06/Kcalbeloh-System/blob/1c61f4d3a9d72c76054855c4ee9330d3a3ee85a9/GameData/KcalbelohSystem/Kcalbeloh%20System%20Settings.cfg)
and conditional [WH-3141-A](https://github.com/jcyuan06/Kcalbeloh-System/blob/1c61f4d3a9d72c76054855c4ee9330d3a3ee85a9/GameData/KcalbelohSystem/OtherFeatures/Wormholes/WH-3141-A.cfg)
/ [WH-3141-B](https://github.com/jcyuan06/Kcalbeloh-System/blob/1c61f4d3a9d72c76054855c4ee9330d3a3ee85a9/GameData/KcalbelohSystem/OtherFeatures/Wormholes/WH-3141-B.cfg)
creation rules. `Wormholes = False` removes the two portals. The planner omits
their catalog records, region memberships, and sole unpriced wormhole connector;
priced maneuver records, selectable states, and physical relay presets retain
their previously reviewed values.

Configuration regressions cover both bases, immutable source packs, matching
Stock/OPM setting changes, imports/exports, and retained local route totals.
With every remaining local allowance supplied, Kerbol and Kcalbeloh still have
no connecting route in the wormholes-off graph. This extension does not add
rescaling, HomeSwitch, Principia, or a new audit of their altered physics.

### Direct-transfer extension — 2 November 2026

The initial extension added complete low-parking-orbit transfers between
non-home planets: 30 directed edges in Stock and 72 in OPM. Kcalbeloh compositions
inherited their selected base's additions. No route states or original
map-segment costs were replaced. The shared Stock physical table retained the
pinned facts already used by relay presets; OPM used its existing pinned
configuration constants.

The circular, coplanar model was checked against explicit Hohmann/vis-viva
fixtures, separate departure and capture burns, component-wise ceiling, and
reversed pairs. Example complete totals are Duna → Dres **1,532 m/s**, Eve → Duna
**2,728 m/s**, and Sarnus → Urlum **2,494 m/s** at the documented parking orbits.
At that low-only revision, all 876 homeworld comparisons across Stock/OPM states,
Kerbin surface/orbit origins, and mission modes retained their **atmosphere-off**
budgets.

At that revision, atmospheric choices could reoptimize a mission through an
unrequested intermediate planet's low parking orbit; they were not covered by
that unchanged-default claim. The later selected-itinerary correction below
changes that preference. Complete direct pairs retain both modeled burns. Ordered stops and
arrival rules remain active, so added links do not create free encounter
chaining. Presentation checks cover selected-only connections, shared static
and animated geometry, reverse direction, and the optional JSON metadata.

This extension does not solve eccentric or inclined transfer geometry, dates,
travel times, parking-plane orientation, or vehicle losses. RSS retained its
historical graph at this revision; its later compatible-orbit extension is
recorded below. This is a calculation and
integration extension, not a new certification of physical flight feasibility.

### High-orbit moon-route correction

The low-only model exposed an unnecessary detour for moon journeys. Duna low
orbit → Gilly low orbit chose a **3,280 m/s** Kerbin layover, because the
alternative complete transfer captured into Eve's low orbit and then paid to
raise back to the moon branch's high orbit (**4,498 m/s**). The shortest-path
search was following its supplied costs; the missing reference-state connections
caused the detour.

At that revision, the correction extended complete pairs to existing high
elliptical states, giving **66 directed Stock pairs** and **226 in OPM**, with the
same selectable states and original reference segments. Stock high-orbit energy is inferred
from the rounded map circularization increments. Independent vis-viva checks
place the implied apoapses inside their SOIs: **75.23 Mm at Eve**, **26.68 Mm at
Duna**, and **2,127.74 Mm at Jool**. OPM high states use their explicit half-SOI
apoapses and unrounded endpoint calculations before component-wise ceiling.

The resulting Duna low orbit → Eve high orbit estimate is **1,428 m/s**, followed
by the unchanged **60 + 410 m/s** Gilly transfer/capture segments, totaling
**1,898 m/s**. Both direct endpoint burns remain priced, including powered high
capture. This extends parent-reference routes for moons; it does not solve
moon-to-moon flybys, dated geometry, or gravity assists. Low-to-low direct-pair
figures retain their previous calculations.

The guarded high-orbit extension was compared with the published low-only
revision across the same **876 atmosphere-off homeworld missions**. **332**
estimates decreased and none increased. All OPM outbound comparisons retained
their prior totals; the four changed Stock outbound comparisons end at Eeloo's
low orbit or surface. At that revision, Kerbin surface → Eeloo surface was **7,421 m/s** through
paid Duna low and Jool high reference states, compared with the original
**7,480 m/s** branch. Return-only and round-trip totals also improved under that
former Delta-V-only preference. That comparison expanded the search over the
stated models; it did not establish lower flight costs for arbitrary launch
dates. The later selected-itinerary correction below changes how unrequested
parking visits are treated.

Independent vis-viva calculations matched all **292** directed Stock/OPM
records and their reverse costs. All **102** directed low-to-low records from
the initial extension retained their costs. Another **876** comparisons with all
supported ideal captures and 100 m/s landing allowances showed **328** decreases
and no increases. Legacy encounter arrivals still require their actual low-orbit
reset before a new interplanetary departure; stopping at a high state or moon
does not erase that context. A complete modeled high-orbit arrival already pays
for its stated bound capture and can continue without a second circularization.

### Sibling-moon routes and provenance correction — 3 November 2026

The high-orbit correction still lacked direct transfers between moons sharing a
parent. Mun low orbit → Minmus low orbit consequently used a **2,220 m/s**
reference itinerary through Kerbin low orbit. Similar detours occurred in the
Jool, Sarnus, Urlum, Mars, Jupiter, Saturn, and Uranus systems. These were the
least expensive supplied graph routes, not requirements of orbital mechanics.

The sibling model prices escape and capture at the moons using a parent-centered
Hohmann reference. Its plane is the inner moon's orbital plane; the outer
encounter includes the mutual inclination derived from both inclinations and
ascending nodes. A local transfer preserves any pending parent arrival context,
including through stops and a round-trip turnaround. It does not permit a free
interplanetary departure after a moon visit.

The extension adds **22 directed Stock**, **46 OPM**, and **76 RSS** sibling
records. Independent endpoint calculations matched all **144** generated
records. A separate comparison checked **512 physical and orbital fields** across
the 16 Stock, 16 OPM, and 32 RSS contexts against the pinned source files. All
pre-existing reference-maneuver records remain unchanged: 98 in Stock, 190 in
OPM, and 202 in RSS.

Independent source-based endpoint calculations give **242 + 88 = 330 m/s** for
Mun low orbit → Minmus low orbit, and **798 + 378 = 1,176 m/s** for Laythe → Vall.
They also give **281 m/s** for Bop → Pol, **181 m/s** for Hale → Ovok,
**738 m/s** for Phobos → Deimos, and **2,547 m/s** for Io → Europa, at the
documented parking states. These are nominal model comparisons, not flight tests.

Compared with the previous revision across **1,488 atmosphere-off homeworld
missions**, the new search found **24 lower RSS estimates**, no increases, and
unchanged Stock/OPM totals. Another 1,488 comparisons with all supported ideal
captures and 100 m/s landing allowances found **64 lower RSS estimates**, no
increases, and unchanged Stock/OPM totals. These checks compare graph budgets;
they do not validate actual transfer windows or spacecraft performance.

The audit retains separate checks for published map segments, modeled endpoint
burns, route optimization, and physical interpretation. **1,898 m/s** for
Duna → Gilly remains **1,428 modeled + 60 map + 410 map**. A matching sum or a
passing shortest-path test establishes neither a continuous dated trajectory
nor an in-game flight result. The calculation sources and remaining reference
route limitations are documented in the [data guide](DATA.md#direct-sibling-moon-transfers).

Co-orbital Polta–Priax and retrograde/high-eccentricity Thatmo–Nissee are excluded
from ordinary sibling generation. Native Kcalbeloh's nine complete sibling
pairs retain their official map budgets, including its binary group. Cross-parent
and multilevel escapes may still use parking visits from the supplied graph;
the correction does not certify all possible moon trajectories.

### RSS direct planetary transfers — 3 November 2026

That revision extended the circular, coplanar complete-pair model to compatible
RSS states using the same official physical/configuration revision
`75139b961567f4dab61af83fe162a7e52026558b`. It added **52 directed planetary edges**
across six non-home planets and eight endpoints: low orbit at Mercury, Venus,
Mars, Vesta, Ceres, and Jupiter, plus high orbit at Vesta and Jupiter. The pack
retained all **102 states**, **202 original map edges**, and **76 sibling edges**,
for **330 priced maneuvers**. No local reference-map cost or altitude was changed
by that extension.

Eligibility was deliberately limited. Mercury/Venus/Mars/Ceres map low-to-high
increments imply unbound states with the pinned modern gravity, so these high
endpoints were excluded. Saturn/Uranus/Neptune/Pluto had incompatible or omitted
low-altitude references, so their direct pairs were not generated. Earth kept
its original homeworld branches. Existing map paths remained available for
unsupported pairs. The later outer-system extension below adds reviewed
reference orbits and recalculates affected orbital segments.

Independent component-wise Hohmann/vis-viva calculations give these complete
low-to-low edge totals: **Mars → Venus 7,850 m/s**, **Mercury → Mars 16,894 m/s**,
**Mars → Jupiter 21,608 m/s**, and **Vesta → Ceres 1,102 m/s**. Departure and
capture are each rounded upward before summing. These describe the individual
direct edges. The later selected-itinerary preference below avoids adding
unrequested low/high parking visits merely to lower a complete mission's sum.

The same provenance and arrival-context rules apply as for Stock/OPM. Bundled
direct pairs retain both powered burns under atmospheric assistance; separate
eligible reference segments can still affect the budget within the selected
itinerary. Ordered
stops and return journeys do not create free encounters or gravity assists.
This extension checks the stated reference model, not dated flight feasibility,
planetary inclination/eccentricity, or vehicle losses.

### Selected-itinerary preference

RSS Ceres surface → Mars surface exposed an unwanted automatic Vesta high-orbit
stop; Mercury and Venus journeys could similarly detour through Jupiter high
orbit. Every component burn was charged, but minimizing only their sum presented
an unrequested combination of reference transfers as the default. The model does
not validate timing or parking-plane compatibility between those transfers.
This did not show that the detours were physically impossible, or verify them
as lower-cost flights.

Route search now prefers the fewest unrequested planet/moon parking arrivals,
then minimizes Delta-V. Each ordered stage treats its endpoints and their
ancestor bodies as intended. Necessary parent-system passages and unavoidable
homeworld, map, or Kcalbeloh gateway paths remain available. Explicit mission
stops still request deliberate detours. That search-preference correction left
individual maneuver costs, endpoint burn formulas, reference states, and original
map figures unchanged.

Targeted RSS regressions are:

| Journey from Ceres surface | Default itinerary (m/s) | Explicit detour (m/s) |
| --- | ---: | ---: |
| Mars surface | 8,800 | 8,794 via Vesta high orbit |
| Mercury surface | 25,164 | 21,280 via Jupiter high orbit |
| Venus surface | 39,745 | 38,115 via Jupiter high orbit |

These totals retain the existing surface allowances, including Mars and Venus
powered-descent placeholders.

The Stock atmospheric example also changes: with ideal capture at Duna,
Kerbin surface → Dres low orbit stays **6,240 m/s** by default, while an explicit
Duna low-orbit stop gives **5,992 m/s**. Kerbin surface → Eeloo surface returns
to the **7,460 m/s** source branch unless the detour is deliberately requested.
Earlier change counts in this record describe the former Delta-V-only search;
they are historical comparisons, not assertions about the current preference.

The graph audit checked **81,108 distinct ordered state pairs** across all seven
built-in packs, with synthetic directional allowances for unknown Kcalbeloh
connections: **67,384 reachable** and **13,724 intentionally disconnected**
with wormholes disabled. Reachability matched the previous search in every case.
No invalid route, cumulative-budget mismatch, or legacy arrival-context violation
was found. Among ordinary low-orbit routes, unrelated modeled parking detours
fell from **46 to 0 in Stock**, **470 to 0 in OPM**, and **154 to 0 in RSS**.

A separate label-correcting solver checked **8,324 Kcalbeloh orbital pairs** and
matched both the fewest-extra-visits objective and Delta-V totals. Those checks
used synthetic **123,456 m/s directional allowances** to price otherwise unknown
connections; that value is a connectivity fixture, not a fuel reference. The
remaining gateway visits were necessary under those entered connections.
These checks validate route selection and graph consistency under the stated
model, not all-pair physical trajectory feasibility.

### RSS outer-system references and direct routes — 10 November 2026

Ceres surface → Miranda low orbit exposed a remaining coverage gap: the supplied
graph returned through Earth low orbit, giving a **22,730 m/s** map itinerary.
Uranus and the other three outer planets had no compatible advertised parking
altitudes for direct-transfer generation. That fallback was not a physical
requirement to revisit Earth. Simply removing the Earth capture/reset would
have combined incompatible encounter energies and underpriced the transfer.

The correction defines explicit planner parking altitudes of **2,500 km at
Saturn**, **2,000 km at Uranus**, **1,500 km at Neptune**, and **150 km at Pluto
and Triton**, above their pinned atmospheres. Outer high ellipses use the
selected parking periapsis and apoapsis **0.5 × SOI**. These are modeled
reference choices, not altitude claims from the historical map.

The separate `rss-outer-orbit-model` source identifies **80 recalculated
directed orbital segments**: affected Earth departure rails, local high capture
and circularization, parent-high-to-moon transfers, and moon captures. The
original **202 map edges** remain in the separate `rssReferencePack` comparison
fixture. That revision retained **122 map edges**, added **80 outer-model
edges**, **76 sibling edges**, and **228 complete planetary edges**, for
**506 maneuvers over the same 102 states**. Stock, OPM, and relay physical
constants are unchanged.

Moon encounter calculations use configured inclination at an assumed node of
the parent-centered RSS/Kopernicus reference plane. This includes Triton's
retrograde **156.834°** orbit. The parent high-to-transfer periapsis speed
difference and the moon's own powered capture are both charged. The Earth
departure increment subtracts only the separately charged **3,210 m/s** escape
component from the rounded complete Earth injection burn.

For the reported example, **Ceres surface → Miranda low orbit** became
**14,758 m/s**: **270 map ascent + 5,720 complete modeled Ceres-to-Uranus-high
transfer + 1,854 modeled moon transfer + 6,914 modeled Miranda capture**. The
route includes neither Earth nor Uranus low orbit.

Independent vis-viva and relative-velocity checks matched all **80 local
outer-model segments** and **228 directed planetary records**. Route regressions
exercised **888 origin/target/mode combinations**: eight reported origins ×
37 outer-system targets × three mission modes. A further **2,442 one-way
journeys** covered 66 bound origins outside the Earth system × the same
37 targets. These routes avoided unrequested Earth low-orbit visits. The full
unit suite passed **959 tests across 38 files**; full ESLint and the production
build also passed.

Production browser checks passed **66 cases across desktop and mobile** in the
RSS direct-transfer, RSS, and requested-itinerary suites. Manual screenshot
checks at **320 × 568**, **667 × 375**, and **2560 × 1440** showed no page
overflow, script errors, or console errors.

Pluto/Triton surface allowances remain separately identified historical
atmospheric estimates, uncalibrated for the new parking altitude. These checks
validate the stated reference model and graph accounting; they do not establish
dated nodal alignment, parking-plane compatibility between legs, ring or
atmospheric-entry clearance, or vehicle-specific flight performance. Full
reference choices and equations are in the
[data guide](DATA.md#rss-outer-system-reference-model).

### RSS inner-system high references — 10 November 2026

Mercury, Venus, Mars, and Ceres previously lacked modeled direct high endpoints:
their historical low-to-high increments imply unbound orbits under the pinned
modern gravity constants. This extension replaces those reference states with
explicit ellipses whose periapsis is the retained low-orbit radius and whose
apoapsis is **0.5 × nominal SOI**. Circular parking altitudes remain **100 km at
Mercury**, **400 km at Venus**, **200 km at Mars**, and **20 km at Ceres**.

The separate **`rss-inner-orbit-model`** source identifies **32 recalculated
directed orbital records**: four Earth-rail pairs, eight local high-capture and
circularization pairs, two Mars-high-to-moon transfer pairs, and two moon-capture
pairs. Phobos and Deimos encounter speeds use their configured inclinations at
the same nominal parent-centered `i = 0` reference plane used by the outer model.
Departure, capture, and every requested stop remain paid; no invalid high-state
speed is clamped and no free encounter flyby is introduced.

The shared `rssOrbitReferences.ts` calculation preserves the existing outer
reference geometry and orbital budgets. The original **202 map records** remain
separate for transcription checks. The active pack has **90 retained map**,
**32 inner-model**, **80 outer-model**, **76 sibling**, and **360 direct
planetary records**: **638 maneuvers over the same 102 states**. All ten
non-home planets now supply both low and high planetary endpoints.

Independent vis-viva calculations give high-to-low circularization budgets of
**1,129 / 2,837 / 1,404 / 145 m/s** at Mercury/Venus/Mars/Ceres. Complete direct
high-pair landmarks are **Mercury → Venus 5,523 m/s** and **Ceres → Uranus
5,575 m/s**. Earth low orbit → Mars high orbit is **4,304 m/s**, with the
separate **1,404 m/s** circularization producing **5,708 m/s** to Mars low orbit.
Mars high orbit → Phobos low orbit is **700 + 1,264 = 1,964 m/s**; the Deimos
counterpart is **306 + 910 = 1,216 m/s**. The explicitly requested Ceres surface
→ Earth low-orbit stage is recalculated to **9,699 m/s**, including its retained
**270 m/s** surface allowance.

The atmospheric regression keeps the default **Mars low orbit → Venus low
orbit** estimate at **7,850 m/s**. With ideal Venus capture, the selected route
uses the unchanged complete **5,014 m/s** Mars-low-to-Venus-high pair, followed
by a separate ideal **0 m/s** powered circularization. The complete pair's
departure and high capture remain charged. This checks the supported idealized
route choice, not an atmospheric entry or cleanup trajectory.

Independent component-wise calculations matched all **32 new inner-model
records** and all **360 complete planetary pairs**. Fourteen new inner-reference
tests include **216 high-reference origin/route/mode combinations**. The existing
**80 outer-model** checks and **3,330 outer-route/mode** cases continue to pass;
the **14,758 m/s Ceres surface → Miranda low-orbit** example is unchanged.
The full unit suite passed **973 tests across 39 files**, together with ESLint,
TypeScript, the production build, and diff checks.

Production browser checks validated **74 cases across desktop and mobile** in
the RSS direct-transfer, RSS, and requested-itinerary suites. SVG checks cover
painted route strokes, animated dash movement, and the static selected route
under reduced motion. Screenshots at **320 × 568**, **667 × 375**, and
**2560 × 1440** showed the new high-orbit routes and controls without page
scrolling or clipping; no browser console errors were reported.

Common planetary-model conditions are deduplicated at pack level in exported
JSON. Each maneuver still retains its component figures, endpoint definitions,
and source metadata. The formatted RSS export, including its final newline and
a renamed custom-pack ID, imports under the unchanged **1 MiB** size limit.

Surface allowances retain their source figures and low-orbit altitudes. As with
the outer extension, these are reference-model budgets, not verified dated
trajectories, optimized plane changes, parking-plane alignment, atmospheric
entry, or vehicle-specific flight estimates. Reference choices and assumptions
are in the [data guide](DATA.md#rss-inner-system-reference-model).

### RSS SOI correction

RSS relay presets used the raw Laplace SOI for two small moons. Default
Kopernicus uses `max(Laplace, 2R, R + 40,000 m)` unless a body supplies an explicit
override. The active `2R` floors give:

| Body | Previous raw SOI radius (m) | Effective SOI radius (m) |
| --- | ---: | ---: |
| Enceladus | 488,586.743 | 504,200 |
| Miranda | 459,755.119 | 471,400 |

Only these two preset SOIs changed. Explicit overrides remain intact. That SOI
correction did not recalculate RSS maneuver costs from modern physical
constants; the later orbital-reference extensions are recorded above.

### RSS CommNet configuration

The RSS radio profiles were checked against official revision
`75139b961567f4dab61af83fe162a7e52026558b`:

- [`DSN_Ranges.cfg`](https://github.com/KSP-RO/RealSolarSystem/blob/75139b961567f4dab61af83fe162a7e52026558b/GameData/RealSolarSystem/DSN_Ranges.cfg)
  multiplies configured transmitter powers by 20, including configured upgrades.
  It preserves relay flags and combining metadata. DSN powers of 5e9/5e11/5e13 m
  are applied only to an existing CustomBarnKit node; RSS itself does not require
  CustomBarnKit. The profiles therefore distinguish bare RSS from RSS + CBK.
- [`CommNetFixer.cs`](https://github.com/KSP-RO/RealSolarSystem/blob/75139b961567f4dab61af83fe162a7e52026558b/Source/CommNetFixer.cs)
  sets normal atmospheric and vacuum occlusion to 1.0 when the shipped
  `overrideCommNetParams` setting is enabled.

Independent arithmetic fixtures cover a single RSS HG-5's **100 Mm** power,
its **31.6227766 Mm** link to a Communotron 16, and its DSN level 3 ranges:
**5 Gm** with stock DSN or **70.7106781 Gm** with CBK. Four RSS HG-5 antennas
combine to **282.8427125 Mm**, preserving the stock exponent and applying the
20× catalog scaling once. Custom inputs are already-effective powers and bypass
profile scaling. Existing Stock presets and default array calls retain their
original values.

These checks validate the stated CommNet patch configuration, not other radio
overhauls or an arbitrary RSS/RO/RP-1 installation. RealAntennas and RemoteTech
remain unsupported. See the [RSS radio note](RELAYS.md#rss-radio-configuration)
for profile selection and installation assumptions.

### Probes Before Crew radio configuration — 17 November 2026

The PBC radio profiles use the official community-maintained **v3.3.2 stable
release**, pinned to commit `85eafa7e7b26723cc48d86e53d5d178a3e3d3d99`.
The source audit includes the
[core antenna assignments](https://github.com/Moonlington/ProbesBeforeCrew/blob/85eafa7e7b26723cc48d86e53d5d178a3e3d3d99/GameData/ProbesBeforeCrew/_Core/Zs_ProbesBeforeCrew.cfg#L396),
[Kerbalism compatibility patch](https://github.com/Moonlington/ProbesBeforeCrew/blob/85eafa7e7b26723cc48d86e53d5d178a3e3d3d99/GameData/ProbesBeforeCrew/Mod%20Support/ZsKerbalismPatch.cfg#L50),
and the actual DSN recommendation in the bundled
[Readme.txt](https://github.com/Moonlington/ProbesBeforeCrew/blob/85eafa7e7b26723cc48d86e53d5d178a3e3d3d99/GameData/ProbesBeforeCrew/Readme.txt#L22).

The core patches require `CommunityTechTree` and run in
`FOR[ProbesBeforeCrew]`. They set individual transmitter powers, rather than
one common multiplier, and leave antenna types, combinability, and exponents
unchanged. The [antenna comparison table](RELAYS.md#probes-before-crew-radio-configuration)
records every supported part; the HG-5 identity represents
`HighGainAntenna5_v2`. Catalog and array fixtures retain stable part identities,
direct/relay restrictions, and final custom powers across radio-profile changes.

PBC **recommends** a DSN modifier of **0.35** but does not apply it in its
configuration patches. The planner therefore starts at 1 and applies an
explicit Advanced setting only to PBC's DSN presets. At 0.35 these become
**0.7 / 17.5 / 87.5 Gm**. Custom final DSN powers bypass this setting; the
separate range multiplier still acts once on the geometric-mean link distance.
The automatic Kerbalism calibration uses this effective maximum DSN reference:
its pinned `Sim.cs` calls `GetDSNRange(1f)`, whose modifier behavior is
corroborated by the official
[CustomBarnKit implementation](https://github.com/sarbian/CustomBarnKit/blob/9ab647be4406dbb5952934ea5162b657688569d5/CustomGameVariables.cs#L612).

Kerbalism's pinned **3.44** science patches run later in the
`zzzKerbalismDefault` passes. They reset the packet interval to 1 and assign
the fixed per-part rates already used by the planner. PBC's earlier 16-S
packet interval/resource-cost edits therefore do not change its effective
Kerbalism science rate. The PBC Kerbalism patch changes only Communotron 8's
technology placement; its power stays 250,000 m. Existing raw strength,
transmission efficiency, byte-rate display, and bit-valued minimum configuration
retain the same calculation model.

Independent numerical references, with range multiplier 1 and no blocking:

| PBC reference configuration | Expected value |
| --- | ---: |
| Four HG-5 antennas on one craft, `20 Mm × 4^0.75` | 56,568,542.494924 m effective power |
| Two Communotron 16 antennas | 2,000,000 m effective power |
| Two noncombinable Communotron 16-S antennas | 250,000 m effective power |
| HG-5 to Communotron 16 | 4,472,135.955 m maximum range |
| HG-5 to DSN level 3, modifier 1 | 2,236,067,977.499790 m maximum range |
| HG-5 to DSN level 3, modifier 0.35 | 1,322,875,655.532295 m maximum range |
| Kerbin, 800 km altitude, 3 HG-5 relays | 2,424,871.130596 m neighbor distance; 95.9464560562% raw strength |
| Stock home orbit, maximum DSN 250 Gm | Automatic `k = 6.009182065257` |
| Same home orbit, maximum DSN 87.5 Gm | Automatic `k = 0.770706468870` |
| Above local HG-5 link, Kerbalism speed 1.5, DSN modifier 1 | 77.9845582425% efficiency; 5,263.957681 B/s |
| Same local link, DSN modifier 0.35 | 96.8611422535% efficiency; 6,538.127102 B/s |

The two last cases keep raw local signal identical. The changed DSN reference
affects automatic Kerbalism calibration, rather than local CommNet reach or
coverage. With automatic `k < 1`, transmission efficiency can exceed the raw
signal percentage; no clamp is added. A custom damping exponent remains
independent of that calibration.

`src/data/pbcRadioProfiles.test.ts` covers the pinned catalogs, array rules,
DSN presets, calibration, directed signal links, and science-rate references.
`e2e/pbc-radio-profiles.spec.ts` checks those results through the production UI,
including saved arrays/custom powers, profile switches, unavailable antennas,
Basic/Advanced state, invalid-setting recovery, and the 375 px layout.

The 17 November validation run passed **1,487 unit tests**, lint, TypeScript,
and the production build. Browser coverage accounted for all **820 collected
desktop/mobile cases**: **819 passed**, including all 18 new PBC cases, and one
existing desktop-artifact case intentionally skipped its mobile run. The mobile
suite resumed after an environment reconnect stopped the local preview; the
interrupted connection errors cleared after restarting it. No product failures
remained.

PBC is explicitly selected and is not inferred from OPM, Kcalbeloh, RSS, or
custom body data. No compound PBC + RSS profile is supplied. This source audit
does not establish compatibility with RemoteTech, RealAntennas, later user
patches, additional part catalogs, or alternative Kerbalism science settings.
It does not model technology progression, ElectricCharge, or a full path home.

### Keplerian Signals geometry — 17 November 2026

Signals now defaults to **Actual orbits** where source-backed elements are
available. This changes planetary separation, not the validated CommNet,
antenna-array, DSN, damping, minimum-rate, or science-throughput formulas.
The original circular engine and its fixtures remain available through the
explicit circular reference option.

Source transcription and interpretation are separated from geometry tests:

| Catalog | Pinned source and interpretation |
| --- | --- |
| Stock | [KSPTOT bodies.ini](https://github.com/Arrowstar/ksptot/blob/9972b57398742263af12374652799db210395499/bodies.ini): 16 planets/moons; degree-valued source mean anomalies converted to radians, epoch UT 0. |
| OPM 2.2.12 | [Official configs](https://github.com/Poodmund/Outer-Planets-Mod/tree/ffedf02e23d2d620e1018d1467f5e485f7950fa0/GameData/OPM/KopernicusConfigs): explicit per-body epochs and radian mean anomalies; Eeloo retains inherited Stock elements not replaced by its Sarnus-orbit patch. |
| RSS | [Official configs](https://github.com/KSP-RO/RealSolarSystem/tree/75139b961567f4dab61af83fe162a7e52026558b/GameData/RealSolarSystem/RSSKopernicus): complete elements for all 32 supported bodies; degree-valued means and the global B1950 epoch −31,542,641.784 s. |
| Kcalbeloh 1.1.8 | [Official configs](https://github.com/jcyuan06/Kcalbeloh-System/tree/1c61f4d3a9d72c76054855c4ee9330d3a3ee85a9/GameData/KcalbelohSystem): 31 hierarchy records, 29 complete and two deliberately partial dated records; configured binary periods take precedence. |

Ordinary game-config periods derive from the parent gravitational parameter,
consistent with the verified default `finalizeOrbit = false`. Explicit source
periods are retained, including **46,140.9776743941 s** for both Simetra and
Simeht. This is not a new two-body/barycentric period correction. The default
Kcalbeloh stellar mass/radius patch applies only to the new Signals catalog;
existing shared physics and Delta-V budgets are not repriced.

Kcalbeloh's root bridge has no verified epoch, and Efil has conflicting radian
and degree mean-anomaly keys. Missing values are not synthesized. Common-ancestor
frames allow local dated links that do not require the unknown bridge. Unknown
imported configurations do not inherit dated elements by familiar body name.

The selected relative-phase sweep uses `nu_A = reference_A` and
`nu_B = reference_A + phase`, with each true anomaly measured from its own
periapsis. Intermediate parents remain at the reference UT. It is a configured
orbital exploration, not a dated simultaneous alignment. Date mode instead
propagates all required hierarchy positions at one UT.

Calendar fixtures distinguish the element epoch from the display calendar.
Kerbin uses 6-hour days, 426-day years, and a 1-based Year 1/Day 1 at UT 0.
The official [RSS formatter](https://github.com/KSP-RO/RSSTimeFormatter/blob/50ba770ba8a7b5ccd64110b04898e34d30faaaa8/RSSTimeFormatter/DTReplacer.cs#L89)
starts at **1951-01-01** and formats epoch plus UT seconds, preserving Gregorian
leap years and 24-hour days. RSS's B1950 orbital reference remains separate.

#### Orbital envelope validation

The undated envelope is separate from the selected-position engine. A 360 × 360
grid sweeps both projected longitudes, with bounded local refinement around
sampled extrema. Coplanar circles use one representative per alignment because
rotation leaves the distance and shared-parent clearance unchanged. Tests check
the circular law of cosines, the periodic seam, alignment reversal, an eccentric
and inclined fixture against
an independent 1,440 × 1,440 eccentric-anomaly grid, and sampled obstruction.
They also exercise the supported Stock, OPM, RSS and Kcalbeloh catalogs, missing
geometry, linked binary orbits and sibling moons. The dense-reference fixture
agrees within 0.001 m for global distance estimates and 0.025 m for its
70-degree slice, whose independent samples fall within 0.05° of that alignment.
These tolerances apply to the tested fixture.

Signal, efficiency and science rate continue to use the existing radio
functions. Exact maximum range gives zero signal; the positive-rate floor
never creates science on a zero-signal link. The new tests check a tiny
positive rate both with and without the floor. Blockage is shown separately
from the potential performance boundaries. The dated engine and pinned orbital
and antenna inputs below are unchanged.

An independent Stock Moho check at UT 0 uses RA-100 (100 Gm) to DSN level 3
(250 Gm) at range multiplier 1. Propagation from the pinned source epoch gives
14.479264311 Gm separation, 158.113883008 Gm maximum range, and 97.6377996%
raw signal. This is a source-data regression fixture.

#### Multi-hop path validation

A two-hop reference uses 100 m range per hop and separations of 50 m and
70 m. The CommNet curve gives 0.5 and 0.216, so the path's raw signal is
**0.108 (10.8%)**. With Kerbalism exponent 2, Antenna speed 1 and sender
base rates of 8 and 800 bit/s, the outgoing rates are 2 and 37.3248 bit/s.
The first hop limits science to **0.25 B/s**, while the second limits
weakest-hop efficiency to **4.6656%**. A 4 bit/s minimum moves the rate
to **0.5 B/s**. A blocked hop or a hop at exactly its 100 m range
interrupts the route. A missing rate on a connected path remains unknown.
The reference follows the [pinned Kerbalism forwarding rule](https://github.com/Kerbalism/Kerbalism/blob/39f9f43afe8b4f77aff0086c3866044287694475/src/Kerbalism/Comms/CommHandlerCommNetBase.cs#L46-L95).

For circular radii of 10, 20 and 30 m, five alignments agree within
0.00005 raw strength with an independent 1,440-point relay sweep. For
inclined eccentric bodies at three alignments, the estimated extrema
agree within 0.002 raw strength with an independent 720 × 720 joint
reference using the orbital plane equation. These tolerances apply to the
fixtures. Cases also cover sample-consistent 0° and 360°, a repeated
body sharing one position, mixed receiver and sender powers, improvements
and losses against identical direct endpoints, and shared dated positions
and occluders within a hierarchy. One-hop equivalence is tested with all
eight supported radio profiles.

#### Optional relay path selection

With the pinned PBC + Kerbalism profile at DSN modifier 1, RA-100 transmitters
at Jool and Duna, and Kerbin DSN level 3, the direct potential strength is
**43.61%–74.89%** and the forced chain gives **1.25%–57.73%**. The best of the
two retains the direct endpoints of that range. The relay chain still wins
at some shared positions and provides a backup in sampled direct blockage.
Independent extrema alone would miss both benefits. At UT 7,200 s, the dated
model finds Laythe across the direct segment while both relay hops remain usable.

A circular fixture at the same-side alignment uses body radii 10, 20, and
30 m with 100 m antenna ranges. The direct strength is **89.6%**. The relay
can improve it to **94.4784%** with two 10 m hops, or degrade it at other
relay positions. At the opposite alignment the parent blocks the direct link.
Some relay positions still support a usable link. The test checks both
cases, simultaneous unavailability, and the 0°/360° repeat.

A rate fixture gives a **50%** direct signal and an **80.2816%** relay signal.
The relay wins by CommNet strength despite a slower bottleneck, about
**8.03 B/s** versus the direct **250 B/s**. The selected path's rate stays
unknown if its required sender rate is missing. A path with no usable
alternative has zero effective throughput.

#### Dres comparison

The reported PBC + Kerbalism configuration uses two HG-55 antennas rated at
25 Gm each, DSN level 3 at 250 Gm, both modifiers at 1, automatic
`k = 6.009182065257`, and a full-strength sender rate of 300 kB/s. Source powers
and the unchanged combining rule give:

```text
combined power = 25 Gm × 2^0.75 = 42.044820762686 Gm
maximum range  = sqrt(42.044820762686 × 250) Gm = 102.524168812390 Gm
```

Independent references use the unchanged cubic strength curve and `S^k`:

| Selected separation/configuration | Raw signal | Transmission efficiency | Science rate |
| --- | ---: | ---: | ---: |
| Manual distance exactly 23 Gm, blocking unknown | 87.1598825943% | 43.7876666205% | 131.362999861 kB/s potential |
| Stock Year 8, Day 214, 01:58; 23.001502114423 Gm | 87.1583528722% | 43.7830487262% | 131.349146179 kB/s |
| Stock Year 8, Day 214, 02:01; 23.002038412736 Gm | 87.1578066999% | 43.7814000507% | 131.344200152 kB/s |

The two dated cases correspond to **UT 69,019,080** and **69,019,260 s** and
are independently evaluated from the pinned Stock elements. They explain the
reported approximately 23 Gm / 87.16% / 131.35 kB/s measurement without a Dres
special case. The exact manual-distance result differs slightly from a result
calculated using the already-rounded 87.16% strength. These are planet-center
references for the stated configuration, not a guarantee for another save,
calendar, spacecraft altitude, or modded orbit.

Geometry fixtures cover circular compatibility, periapsis/apoapsis, inclined
positions, source epochs, calendar conversions, parent-relative 3D coordinates,
segment blocking, extrema, missing data, and manual distance. Graph values and
metric cards use the same spatial result. The diagram is only a 2D projection;
a visual overlap does not determine blocking. Curves keep raw signal and
optional Kerbalism efficiency with modeled blocking, while extrema cards retain
before-blocking signal/rate potential and explicit actual availability.
Closest/farthest positions are scoped to the selected sweep or displayed time
window, not all possible orbital configurations.

Occultation regressions include narrow events between regular samples,
repeated transits by the same body, different occluders within one coarse
interval, and exact limb boundaries. A full Stock Kerbin–Duna date window checks
more than 100 Ike transit spans and compares retained graph samples directly
with the scalar evaluator. Adaptive refinement uses per-body relative-motion
bounds; redundant plot points are removed without dropping blocking transitions.
Dense long windows can exceed the finite refinement budget, in which case the
graph is explicitly unavailable and the selected-date result remains valid.

### Interplanetary signal references — 12 November 2026

This section records the original circular implementation and its validation.
Those fixtures remain the explicit circular-mode baseline; the Keplerian
extension above supplies the current default geometry.

The single-link signal model uses the existing pinned Stock, OPM, RSS, and
Kcalbeloh orbit facts. Its common-parent catalog contains **7 Stock**, **10 OPM**,
**11 RSS**, **20 Stock/Kcalbeloh**, and **23 OPM/Kcalbeloh** planetary records.
The Kcalbeloh contribution comprises four planets around Kcalbeloh, two around
Maelg, four around Sunorc, and three around Aralc-A. Moons, wormholes,
binary-center children, singleton centers, and cross-star pairs are not inferred
as same-center planetary links. Unknown custom packs can supply Advanced orbital overrides or use manual geometry.

The added central-radius references are **261,600,000 m for Kerbol**, converted
from the pinned KSPTOT Sun record's 261,600 km, and **696,342,000 m for the RSS
Sun**, from its pinned official `RSSKopernicus/Sun.cfg`. Kcalbeloh centers reuse
the already patched stellar radii in the shared facts. The signal model's
default occlusion sphere uses full physical radius rather than guessing a
normal game factor from the planner's stellar atmosphere flags.

The pinned CommNet calculator's `endpoint.rs` corroborates the stock curve:
`R = sqrt(PA × PB) × multiplier`; `x = clamp(1 − distance/R, 0, 1)`;
`strength = 3x² − 2x³`. Independent scalar reference values at normalized
distances **0.25**, **0.5**, and **0.75** are **0.84375**, **0.5**, and
**0.15625**. Exact maximum range gives zero signal.

For two RA-100 endpoints under Stock CommNet at range multiplier 1, the
circular Kerbin–Duna references specify:

| Relative phase | Distance (m) | Range-only strength | Effective result |
| --- | ---: | ---: | --- |
| 0° | 7,126,315,008 | 98.5488501% | Clear |
| 90° | 24,789,698,808.500137 | 84.6109236% | Clear |
| 180° | 34,325,995,520 | 72.7408663% | 0%, blocked by Kerbol |

Full-radius Kerbol tangency occurs at approximately **178.1746266685°**. These
fixtures distinguish range attenuation from central occlusion and its marginal
boundary. The nearest/farthest strengths are circular-reference, unoccluded
values, not universally attainable extrema for eccentric or inclined orbits.

The pure engine has **80 independent tests**, including **219 phase/configuration
scenarios**, **nine dense line-of-sight sample comparisons**, the quarter-range
strength fixtures, endpoint reversal/scaling properties, and antenna arrays
under Stock/RSS/CustomBarnKit profiles. Tiny positive effective occluders still
block exact opposition; a radius that underflows the supported numerical range
is rejected rather than treated as a clear path. **15 catalog tests** cover
source values, same-parent eligibility, pack/configuration coverage, and
unrecognized custom packs.

The full **1,068-unit-test suite across 41 files**, ESLint, strict TypeScript
checks, and the production build passed for this extension. These results
establish the stated reference calculations and retained behavior, not an
in-game radio measurement.

Production browser validation covers **26 Signals cases across desktop and
mobile**, plus **84 existing relay, antenna-array, RSS-radio, and Kcalbeloh relay
cases**. Checks include central-body blocking, range-only versus effective
strength, manual geometry and invalid-input recovery, DSN endpoint restrictions,
arrays and radio scaling, same-center catalog choices, and preservation of
mission and workspace inputs. Views at **320 × 568**, **667 × 375**, and
**2560 × 1440** keep controls and plots accessible without page overflow; narrow
layouts use the dialog's internal scroll. The phase control and its current
distance/signal labels and values fit together on the phone layout.

Hierarchical geometry fixtures use circular radii of 10 m and 30 m and a
2 m moon orbit. With moon eccentricity 0.25 the radial arithmetic gives
17.5–42.5 m from the inner planet to the moon and 1.5–2.5 m for the parent
link. A shared phase fixture at 90° places the parent at (0, 30, 0) m and
its moon at (0, 32, 0) m, so moving the parent leaves the local hop at 2 m.
The reversed path and the separate moon sweep check the same positions,
range and known blockage. The dated fixture spans a 1,000 s outer period
with a 1 s moon period and checks an exact 12.5 s sample independently.

Catalog checks cover Kerbin–Ike, Duna–Ike, Kerbin–Duna–Ike, the reverse path
to Kerbin DSN, Kerbin–Jool–Laythe, Mun–Kerbin–Duna–Ike, Mun–Vall, RSS
Earth–Mars–Phobos, and Kcalbeloh Suluco–Tot and Tot–Suluco–Sera–Dipuc. Partial inputs test missing
radius, shape or epoch, cycles and disconnected hierarchies. Radio fixtures
check zero out-of-range signal, modeled obstruction, unknown local visibility,
missing rate data and separate weakest-signal and slowest-rate hops.

Targeted Chromium checks passed on desktop and mobile for Basic cross-parent
hop output, Duna and Ike sweep selection, shared date simulation, reversal to
Kerbin DSN, custom-pack recovery, and existing same-parent and circular
controls. The full browser regression suites run in GitHub Actions.

The feature does not certify endpoint-local visibility, other-body obstruction,
a dated trajectory, deployed hardware, relay forwarding, control capability,
or a complete route to the home DSN. Its sources and formulas are documented in
the [signal guide](RELAYS.md#interplanetary-signals).

### Signals visual review (#75)

The first visual pass uses the existing body menu behavior. In Stock, a
transmitter menu can expose a planet twice by accessible name: its selectable
row and a same-named parent heading with an option role. Issue #59 owns the
shared celestial selector. Verify that group headings have no option role or
keyboard stop and each eligible body appears once as an option. Include Stock
Kerbin, OPM Eeloo under Sarnus, RSS, combined Kcalbeloh systems and custom packs.

### Kerbalism CommNet presets — 12 November 2026

The explicit Kerbalism profiles target official **3.44**, pinned to revision
`39f9f43afe8b4f77aff0086c3866044287694475`. The official part configuration
supplies Communotron 8's **250,000 m** power, direct-only antenna type,
combinability, and exponent **1**. The CommNet adapter and signal helper confirm
that raw link strength retains the stock cubic curve. The initial catalog
extension did not calculate damping; the damping extension below adds that
factor. Antenna-rate aggregation, relay-path bottlenecks, and the positive-rate
floor remain outside these presets' signal-strength calculations.

Three profiles layer that antenna catalog onto Stock, RSS without CustomBarnKit,
and RSS with CustomBarnKit. The pinned generic RSS transmitter patch also
scales Communotron 8 by **20**, to **5,000,000 m**. No second scaling is applied
to arrays, and custom effective powers stay unchanged. The original antenna and
DSN powers and occlusion defaults remain those of the selected baseline.

Independent fixtures check four Communotron 8 parts combining linearly to
**1 Mm**, or **20 Mm** with RSS. With HG-5, its single-part surface-link range is
**1,118,033.98875 m** under Stock and **22,360,679.775 m** under RSS. With damping
disabled, the same loadouts of existing stock parts produce identical complete
relay results with and without Kerbalism. Relay forwarding catalogs reject
Communotron 8.

The full **1,083-unit-test suite across 41 files**, ESLint, strict TypeScript,
and the production build passed. Production browser checks passed **20 new
Kerbalism cases** and **110 existing relay/signal cases** across desktop and
mobile. They cover shared preset selection, custom-power preservation, linear
Communotron 8 arrays, RSS/CBK scaling, unavailable single/array choices and
recovery, source visibility, occlusion labels, and mission/session retention.
Controls remain usable at **320 × 568** and **667 × 375** without page overflow.
The source references and interpretation
limits are documented in the [Kerbalism radio guide](RELAYS.md#kerbalism-radio-configuration).

### Kerbalism damping and directed receiver checks

The signal engine keeps raw CommNet strength `S` separate from Kerbalism's
dimensionless transmission efficiency `S^k`. Both local neighbor links and sample
surface-station links receive raw strength and transmission efficiency, masked
to zero for blocked or out-of-range hops. The station summary is the best
currently usable sample hop at the selected rotation, rather than a worst-case strength over an orbit.
Damping does not change geometric coverage, antenna range, or reach status.
Basic and Advanced display raw CommNet strength as signal strength and show
transmission efficiency separately for Kerbalism profiles. Closest/farthest
signal percentages remain raw strength before blocking; Kerbalism efficiency is
separate there too. The chart shows one raw signal-strength curve and, with
Kerbalism, one transmission-efficiency curve. Both include central-body blocking;
unblocked curves are not displayed.

Automatic calibration follows the pinned 3.44 `Sim.cs` calculation using the
physical home orbit and maximum DSN preset, independently of the selected pair,
local body, or current DSN level. Independent scalar fixtures include:

| Reference | Exponent or transmission efficiency |
| --- | ---: |
| Stock home orbit 13,599,840,256 m; maximum DSN 250 Gm | `k = 6.009182065257` |
| RSS home orbit 149,598,261,150.4425 m; maximum DSN 250 Gm | `k = 0.04276280180335` |
| RSS home orbit; maximum DSN 50 Tm | Fallback `k = 6` |
| Raw strength 80%; custom `k = 6` | 26.2144% |
| Raw strength 50%; custom `k = 6` | 1.5625% |
| Kerbin–Duna, 90°, RA-100 pair; automatic Stock calibration | Raw 84.6109236%; transmission efficiency 36.6346662% |

The adaptive calibration checks 2, 1.5, 1, 0.75, 0.5, and 0.25 home-orbit
multiples. Exponents below one are retained when the source calculation yields
them; missing custom home references and unusable points visibly use the
upstream fallback. A custom exponent can match older versions or save settings.
Invalid overrides do not silently revert to another value. Even a factor that
numerically underflows to zero does not turn a reachable raw link into a
disconnected one.

Directed endpoint fixtures reject a direct-only receiver and use only the
relay-capable subset of a mixed receiving array. Sending arrays keep their
combined power. DSN selection and swapping preserve the intended receiving
hardware; custom receiving power is explicitly a relay-hardware assumption.
These checks establish one hop, not a complete route to the DSN.

The full **1,183-unit-test suite across 44 files**, ESLint, strict TypeScript,
and the production build passed for this extension. **150 production browser
cases** passed across desktop and mobile, covering new damping controls and
fixtures alongside the existing relay, signal, array, RSS, and Kcalbeloh flows.
The checks include unavailable-part recovery, direct-only receiver correction,
DSN and swap behavior, invalid overrides, fallback, and preserved mission inputs.
Phone **320 × 568** and landscape **667 × 375** layouts were inspected and stay
within the page, with additional controls accessible inside the dialog.
At that revision, absolute transmission rates in bits per second were deferred;
the following extension added selected-hop rates. Multi-hop bottlenecks were
added in a later extension.

### Kerbalism science bitrate extension — 13 November 2026

The default-science antenna rates, decimal units, antenna-speed settings, and
positive-rate floor were checked against the same pinned Kerbalism **3.44**
revision, `39f9f43afe8b4f77aff0086c3866044287694475`. The
[relay guide](RELAYS.md#kerbalism-science-rates) links the part patches,
vessel adapter, rate-floor implementation, unit definitions, and difficulty
presets. Kerbalism's source antenna-rate values are decimal MB/s. The planner
converts them to internal bit/s using **8,000,000 bits per MB**; the patch's
“Mb/s” comment is not used as a unit definition. Results divide internal bit/s
by **8** and use decimal **B/s**, **kB/s**, **MB/s**, or **GB/s**. The minimum-rate
configuration field stays in bit/s, matching `Settings.cfg`; a science result at
its default **1 bit/s** floor displays as **0.125 B/s**. RSS power scaling does
not multiply these known-part science rates.

Independent scalar engine fixtures with Antenna Speed **1×** and exponent **6**
retain bit/s values; their equivalent displayed byte rates are shown alongside:

| Reference | Expected engine rate | Equivalent displayed rate |
| --- | ---: | ---: |
| HG-5, raw signal 50% | 562.5 bit/s | 70.313 B/s |
| RA-100, raw signal 80% | 1,006,632.96 bit/s | 125.829 kB/s |
| Communotron 8, raw signal 10%, before floor | 0.012 bit/s | 0.0015 B/s |
| Communotron 8, raw signal 10%, default floor | 1 bit/s | 0.125 B/s |
| Communotron 16 + RA-100, full-strength base | 259,969.228948 bit/s | 32.496 kB/s |
| Two Communotron 16 + RA-100, full-strength base | 105,954.365072 bit/s | 13.244 kB/s |
| Two RA-100, full-strength base | 3,840,000 bit/s; identical rates are not added | 480 kB/s |

The additional unit fixtures check every reference part in all three Kerbalism
profiles, physical antenna counts, internal-antenna exclusion, noncombinable
external parts, and mixed sending arrays. They also cover explicit custom rates,
missing and unavailable parts, invalid settings, zero signal, obstruction,
out-of-range links, and strict-positive floors. The rate engine keeps the
source's MB/s multiplication order so numeric underflow stays zero rather than
creating a spurious minimum rate.

All **1,262 unit tests across 45 files**, ESLint, strict TypeScript, and the
production build passed. The 10 added browser scenarios cover rates, sending
direction, swaps, floors, missing and invalid inputs, arrays, internal/DSN
distinctions, and shared settings. Desktop and mobile checks include
**320 × 568**, **667 × 375**, and **1920 × 1080** layouts, fixed close controls,
and the preserved **5,120 m/s** Kerbin–Mun mission. Existing relay, signal,
damping, antenna-array, and radio-profile checks also passed. Manual-orbit
swapping was checked after exposing its existing swap behavior in the controls.

This extension displayed the sender's selected-hop rate. A receiving vessel's
base rate does not cap incoming science; its own onward link can constrain the
complete path. The planner does not solve that path, simulate antenna activation,
or verify power, plasma, failures, storms, or successful in-game delivery.

## Calculation checks

- Ordered mission routing was compared with an independent Bellman–Ford search
  over the complete contextual state graph. Cases cover all mission modes,
  ordered/repeated stops, zero costs, unreachable routes, parking-orbit arrival
  requirements, continuous paths, and stage/mission sum agreement.
- Reserve and ceiling arithmetic was compared with exact rational calculations,
  including fractional imported costs. Published landmarks and atmospheric/user
  allowance examples were checked separately from the route-search oracle.
- OPM orbital estimates are checked against explicit vis-viva/Hohmann fixtures,
  retrograde arrival geometry, atmosphere-clearing parking orbits, separate
  capture segments, and upward whole-m/s rounding.
- Relay coverage was independently compared with densely sampled ray–circle
  visibility. Station links, vis-viva carrier energy, and resonant release phases
  agreed with the analytic model. Stock antenna powers, combining rules, and
  DSN powers were checked against the pinned references in the relay guide.
- Browser checks cover selections, keyboard/touch controls, displayed budget
  bases, and page bounds across desktop and small-screen layouts. Layout changes
  retain every state and source cost.

The repeatable routing/reserve oracle is in
[`missionAudit.test.ts`](../src/utils/missionAudit.test.ts). Pack, orbital,
relay, antenna-array, and estimate-basis tests supply complementary regression
coverage. The dense relay sampling and upstream source comparisons were part of
this audit; they are not network fetches performed by CI.

## Repeating the checks

From a Node.js 24 checkout:

```sh
npm ci
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:production
```

To repeat a source comparison, use the pinned links above and each record's
`configPath`. Read active assignments, ignoring commented alternatives; apply
the documented radius patches and final repeated gravity assignments. Convert
lengths and gravity to SI before deriving anything. Kopernicus uses
`g0 = 9.80665` and `G = 6.67408e-11`. Keep explicit SOI overrides ahead of default
minimums. Compare map components in their printed units and sum each complete
pair once before checking routes. The test suite uses local fixtures and does
not replace an upstream comparison or launch KSP.

## Interpretation limits

Passing checks establishes the stated data transcription and mathematical
behavior within the supplied models. Map budgets can be historical or rough;
analytic transfer references circularize eccentric systems and omit dated
encounter geometry. Signals' relative-phase sweeps are selected configurations;
its date mode propagates fixed game-config Keplerian elements, not live save or
N-body ephemerides. Route estimates cover the manually selected sequence of
craft and the modeled conditions. These models omit vehicle losses, terrain
clearance, atmospheric entry heating and guidance, capture cleanup burns, and
full binary dynamics. A reserve does not calculate omitted physics. Imported figures and
personal allowances remain their authors' planning assumptions.
