# PR 14 · Planetary verification for local kRPC diagnostics

The [verifier](../../src/telemetry/krpc/systems.ts) identifies one effective
body configuration. It does not identify installed mods. Only the diagnostic
page opts into automatic recognition. The user still chooses a specific
protocol. An explicit expected system must match before vessel enumeration.
No pack selection, plan, radio link or offline element is changed.

## Coverage

All ten rows passed inventory and a three-craft coherent read through
the [released-core browser test](../../research/krpc/direct/fixture/profiles.mjs).
P2 is kRPC 0.8.0 and P3 is 0.9.0. **The table reports synthetic tests.**
Separately, the maintainer reported Stock flights on both releases and
[verified the highlighted target in game on P3](PR14_KRPC_MODDED_REAL_GAME.md#initial-in-flight-inventory)
on December 28, 2026. Edge discovery found 65 bodies and 65 vessels.
Independent in-game confirmation of signed axes remains open.

| Effective ID | Bodies | WH3141A / B parents | Kcalbeloh semimajor axis | P2 / P3 |
| --- | ---: | --- | --- | --- |
| `stock` | 17 | Absent | — | Pass / pass |
| `opm` | 32 | Absent | — | Pass / pass |
| `stock+kcalbeloh:1:no-wh` | 48 | Absent | 271.8 Tm | Pass / pass |
| `stock+kcalbeloh:1:wh` | 50 | Jool / Sera | 271.8 Tm | Pass / pass |
| `stock+kcalbeloh:0.1:no-wh` | 48 | Absent | 27.18 Tm | Pass / pass |
| `stock+kcalbeloh:0.1:wh` | 50 | Jool / Sera | 27.18 Tm | Pass / pass |
| `opm+kcalbeloh:1:no-wh` | 63 | Absent | 271.8 Tm | Pass / pass |
| `opm+kcalbeloh:1:wh` | 65 | Sarnus / Sera | 271.8 Tm | Pass / pass |
| `opm+kcalbeloh:0.1:no-wh` | 63 | Absent | 27.18 Tm | Pass / pass |
| **`opm+kcalbeloh:0.1:wh`** | **65** | **Sarnus / Sera** | **27.18 Tm** | **Pass / pass** |

The target is the maintainer's reported OPM 2.2.12, Kcalbeloh 1.1.8,
Kopernicus release-1.12.1-247, Kopernicus Expansion Continued-er Beta9.1.1
and Module Manager 4.2.3. Wormholes and RealisticStarSize are true,
HomeSwitch, RemoveKerbolWhenHomeSwitch and DisableSkybox false,
DistanceFactor 0.1 and Rescale 1. Kerbin remains home. Keep these settings.
Kerbalism 3.32 default, Probes Before Crew 3.3.1, JX2Antenna 2.0.5 and
Near Future Exploration 1.3.6 are context only. No live antenna state,
throughput or routing is established. Geometry cannot reveal a skybox
choice, a dormant HomeSwitch option, the UI calendar preference, a hidden
home flag or a mod with indistinguishable effects.

## Session model and evidence

[Discovery](../../research/krpc/direct/flight.ts) first checks the complete
graph against the reviewed facts below, then validates the signed projection
basis before authorizing vessel enumeration. The page rechecks the received
inventory, mapping and effective parameters in [createModel](../../src/telemetry/krpc/model.ts).
These are two checks against the same pinned references. Neither establishes
signed in-game orientation. The frame stays provisional even after a
successful vector comparison.

| Input | Meaning | Lifetime |
| --- | --- | --- |
| Configuration | Effective identity, parent, radius, GM, fixed elements, epoch, phase, period, calendar convention and projection basis. Stock retains derived periods. Extensions require the actual period and Kerbin spin getters. | One discovery, session and model revision. No change to a saved pack or default orbit. |
| Calculated state | Position and analytic velocity at the selected UT. Cancel common ancestry before adding local offsets. Preserve signed inclination, explicit binary periods, the Sun origin and the measured distance. | Manual dates may be revisited while the model is active. Eight recent date frames cache local geometry. Follow requires an unexpired primary bracket. |
| Measured motion | Independent vectors in the selected bracket, checked against that bracket's midpoint and motion bounds. The diagnostic basis is D, D × N, N in metres and m/s. | Three seconds from request start. Reject partial coverage and clear the affected slot on skew or budget loss. |
| Validation | One additional measured group with required ancestry. A separate bracket can falsify the model. | Its own 3 s expiry. Only counts, timings and residual summaries outlive samples. No accumulated simultaneous coverage. |
| Display markers | Position, identity and parent checks in a separate background bracket. | Three seconds. Never use as participants or inferred relays. |

The [reference builder](../../src/telemetry/krpc/reference.ts) supplies
expected facts only. Runtime propagation never rebuilds an extension from
the offline 1× defaults. Thus a verified 0.1× system uses its measured
27.18 Tm branch, the patched stellar radii, Eeloo at Sarnus and the
conditional Efil and Kcalbeloh phases. Unknown or missing elements do
not become zeros. The two wormhole objects remain possible geometric
blockers in the diagnostic model and cannot be endpoints or shortcuts.

### Local consumer contract

[Inspection](../../src/telemetry/inspection.ts) distinguishes manual UT
from following the closing time of a fresh primary observation. A planned
milestone countdown uses that checked clock even during manual inspection.
Predicted event dates remain authored data. For a live participant the
owner must supply one fresh analysis bracket with every requested identity
and supporting branch. Use its explicit midpoint for comparison, never
extrapolate a vessel or combine brackets. Re-read the owner for each use.
Request a new complete scope including any additional support. If that
cannot be obtained, withhold the result. Unchecked regions, possible thrust,
unknown terrain and the provisional frame preclude current live radio
claims even on an accepted bracket. The reported screening margin includes
the observed parent deviation, the two-frame discrepancy and its limit,
and motion over the bracket. It cannot certify a trajectory.

The isolated [model path](../../src/telemetry/modelPath.ts) uses the PR 13
dated evaluator, authored network and hop/radio logic. Placement requires
the effective system and valid elements. No discovered vessel is an
authored relay. All candidate edges include the entire possible blocker
set. The finite-segment test uses three dimensions even though the canvas
projects onto XY. During refinement, the maximum speed of either endpoint
relative to a blocker bounds the change in clearance. Exclude an interval
only when clearance and this motion bound allow it. The shared sampler
starts with 241 anchors and allows 2,800 poses, 120,000 probes and 640
extra samples plus a final boundary insertion. Gaps, unresolved intervals,
missed short events and sampled extrema must remain qualified. One fixed
window is cached per chart. A new plan or interval cancels the previous
job. Follow ticks, camera changes and exact cursor inspection need no chart
restart or telemetry per sample.

Geometric range bounds use the common-ancestor orbital envelopes before
blockage. For a dated point, return unknown on missing geometry, missing
local horizon, marginal range or grazing clearance. The numerical screen
uses 1 cm plus 512 machine epsilons times the largest relevant length and
at least one part per billion of blocker radius for limb tests. It guards
floating-point sensitivity within the fixed model. It does **not** bound
the difference between KSP and those elements over long intervals. No
error from the numerical reference tolerance is assumed to be small enough
for a radio decision. These hypothetical results establish neither observed
connectivity nor science throughput. Public integration remains gated.

### Independent vector comparison

The [aggregate controls](krpc/hybrid-geometry.csv) use the
[fixture's C# vector methods](../../research/krpc/direct/fixture/Program.cs)
without a socket. They solve by bisection and resolve radial and transverse
velocity. Run `node direct/fixture/accuracy.mjs` after compiling both
cores. The [comparison](../../research/krpc/direct/fixture/accuracy.mjs)
checks every body on all ten profiles at UT −0.25, 0, 1,650,000,
12,345,678 and 987,654,321. Both builds use the same release transcription
and assumed axes. This tests solver agreement, translations and signed
conventions without an independent source for the game's parameters.

Across these controls the maximum root position difference was 0.201 m
rounded up and maximum velocity difference was below 0.000000241 m/s.
For 3,300 body pairs, including 92 blocked segments, both evaluations
agreed on every blockage classification. No point was unknown in this
sample. Maximum separation difference was 0.09375 m. Using the same PR 13
radio functions on each geometry, absolute differences were below
6 × 10⁻¹⁵ in signal fraction, 1.2 × 10⁻¹⁴ in efficiency and
1.2 × 10⁻⁸ bits/s in modeled rate. This uses synthetic hop settings,
including deliberately long ranges for outer-system pairs. It tests
sensitivity to geometry, without validating the radio model or measuring
a real rate. Repeating the fixture on two builds provides paired controls.
Do not use the observed maxima as safety limits.

The browser fixture separately delivers a reflected Duna component through
each real worker. Both reject the validation, clear the clock and revoke
the model. The same 0.24 s synthetic step accepted ten scoped Duna craft
and withheld a full-tree one-craft control. Real phase and handedness
remain pending the [signed checks](PR14_DIRECT_KRPC_PROVIDER.md#independent-spatial-checks).

### Validation cadence

Turn on independent checks explicitly for the first visit to a region,
after changing support, and on suspected drift. Run once behind due
primary work, then wait 30 s from completion. For Kerbin and Duna this
adds one 18-call bracket per check, about 0.6 RPC/s in steady state
before contention. The remaining 27 s or more typically lack fresh
independent evidence. In the [sustained runs](PR14_KRPC_BENCHMARKS.md#sustained-tracking-and-validation)
all six checks passed. They cost 108 RPCs combined, with fresh independent
evidence for only 13.4% of the two runs. Keep the primary gate independent.
Checks include at most six named targets and twelve measured bodies after
closure. Narrow an oversized group explicitly. There is no background
walk of the entire catalog. Use Full controls deliberately for comparisons.

Session changes, invalid motion, frame changes, UT reversal, hidden page,
socket loss or explicit disconnect revoke the model. Reconnect and verify
again. No fallback to a previous session, pack or date. A clock bracket
checks flight, loads, pause and time. It cannot detect every in-place
configuration or vessel change. Rediscover whenever validity is in doubt.

## Release audit

Independently downloaded the packaged archives and checked SHA-256 against
[CKAN metadata](https://github.com/KSP-CKAN/CKAN-meta). Compared the shipped
163 Kcalbeloh and 46 OPM cfg files to the pinned source trees, ignoring CR
line endings. The package tree and source revisions were reviewed separately
from the [offline sources](../DATA.md#kcalbeloh-configurations).

| Release | Pinned source | Archive SHA-256 |
| --- | --- | --- |
| OPM 2.2.12 | [ffedf02](https://github.com/Poodmund/Outer-Planets-Mod/tree/ffedf02e23d2d620e1018d1467f5e485f7950fa0/GameData/OPM/KopernicusConfigs) | `092805fb869c9984e7c469b7a3fc432fff4e07f2e6d44615e49c4523afac561e` |
| Kcalbeloh v1.1.8 | [1c61f4d](https://github.com/jcyuan06/Kcalbeloh-System/tree/1c61f4d3a9d72c76054855c4ee9330d3a3ee85a9/GameData/KcalbelohSystem) | `3f388dc5bd324ec2014d060daf8c94ac2703a3e06e7f5a02edcdcebe3836bfe8` |
| Kopernicus release-247 | [2398a50](https://github.com/Kopernicus/Kopernicus/tree/2398a50e208a22315a68553b89918c791ea0f073/src/Kopernicus) | `185baece655ea19e74e98ad62e714ccc116159ff98710f5041417d9212ef915c` |
| KEX Beta9.1.1 | [aec5a5f](https://github.com/VabienArt/KopernicusExpansion-Continueder/tree/aec5a5f0d32086115bdd042a98783b33c83cc2e3/src/KEX-Wormholes) | `e08ae577aa2f4c11eff9943d7b8c8a368d153ddeb0cebd8bc530e43405e3a5b9` |

[Module Manager v4.2.3](https://github.com/sarbian/ModuleManager/blob/54b6de3d28175e0be3acd5bfc5454e232ed7dd78/ModuleManager/PatchList.cs)
uses sorted mod passes with BEFORE, FOR, AFTER, then the LAST passes and FINAL.
The 4.2.3 DLL in the verified kRPC 0.9.0 ZIP has SHA-256
`d6cc22d3a5b29854bc71b3b6cb4302364597ed850537bfc1603bbce51ccfb8e5`.
The separate Jenkins ZIP returned HTTP 403. No Module Manager or Unity
execution was simulated. The following is a source review plus strict
runtime predicates. Extra compatibility patches in a particular install
can invalidate them.

1. [SettingsRelated](https://github.com/jcyuan06/Kcalbeloh-System/blob/v1.1.8/GameData/KcalbelohSystem/OtherFeatures/SettingsRelated.cfg)
   copies the settings before KcalbelohSystem and removes the copy at FINAL.
   The FOR pass adds 31 bodies. The conditional
   [A](https://github.com/jcyuan06/Kcalbeloh-System/blob/v1.1.8/GameData/KcalbelohSystem/OtherFeatures/Wormholes/WH-3141-A.cfg)
   and [B](https://github.com/jcyuan06/Kcalbeloh-System/blob/v1.1.8/GameData/KcalbelohSystem/OtherFeatures/Wormholes/WH-3141-B.cfg)
   also require KopernicusExpansion. Check presence of both or neither.
   KEX ships the Wormholes plugin. Its vessel transfer has no role in this provider.
2. [RealisticStarSize](https://github.com/jcyuan06/Kcalbeloh-System/blob/v1.1.8/GameData/KcalbelohSystem/OtherFeatures/RealisticStarSize.cfg)
   multiplies Maelg, Sunorc, AralcA and AralcB radii once by 0.241764 after
   KcalbelohSystem. Effective radii in m are 6,185,456.509632,
   42,753,932.5824, 112,893,150.384 and 22,831,611.9264 respectively.
   The shared facts already include the multiplier. Their masses are unchanged.
3. [DistanceScale](https://github.com/jcyuan06/Kcalbeloh-System/blob/v1.1.8/GameData/KcalbelohSystem/OtherFeatures/DistanceScale.cfg)
   runs after Kopernicus. With the normal Sun root, only
   [Kcalbeloh](https://github.com/jcyuan06/Kcalbeloh-System/blob/v1.1.8/GameData/KcalbelohSystem/Configs/Kcalbeloh.cfg)
   moves to a different ellipse. Its a = 2.718 × 10¹⁴ m becomes
   2.718 × 10¹³ m at factor 0.1. Eccentricity remains 0.001, inclination
   30°, node 135°, argument 90°. This is a semimajor axis. Instantaneous
   separation varies. The other patch target `Kerbol` belongs to alternate
   configurations. Do not multiply the orbit of the root or any child orbit.
4. Before ModularFlightIntegrator the applicable star-size branch sets Sun
   radius 63,245,400 m and mass 1.75654591319326 × 10²⁸ kg. From
   [PropertiesLoader](https://github.com/Kopernicus/Kopernicus/blob/2398a50e208a22315a68553b89918c791ea0f073/src/Kopernicus/Configuration/PropertiesLoader.cs#L559-L590)
   G = 6.67408 × 10⁻¹¹ SI, giving GM ≈ 1.172332794832487 × 10¹⁸ m³/s²,
   essentially the Stock GM. Check GM and radius separately. For geeASL
   use 9.80665 times geeASL times radius squared.
5. OPM adds 15 bodies. [Eeloo](https://github.com/Poodmund/Outer-Planets-Mod/blob/ffedf02e23d2d620e1018d1467f5e485f7950fa0/GameData/OPM/KopernicusConfigs/SarnusMoons/Eeloo.cfg)
   replaces the existing orbit about Sun with one about Sarnus. Its argument,
   mean anomaly and epoch are inherited. AFTER[OPM] moves WH3141A from Jool
   to Sarnus with a = 331,210,000 m. WH3141B stays at Sera, a = 24,153,600 m.
   Both have radius 10,000 m and GM 7,845,320,000 m³/s². They clone Minmus
   and omit mean anomaly. Require the inherited phase of 51.566200196°
   from [KSPTOT](https://github.com/Arrowstar/ksptot/blob/9972b57398742263af12374652799db210395499/bodies.ini),
   with their explicit epoch 0. No radio shortcut is evaluated.

## Conditional phase and period evidence

- The [Sun template](https://github.com/Kopernicus/Kopernicus/blob/2398a50e208a22315a68553b89918c791ea0f073/src/Kopernicus/Configuration/TemplateLoader.cs#L119-L130)
  is cloned. [OrbitLoader](https://github.com/Kopernicus/Kopernicus/blob/2398a50e208a22315a68553b89918c791ea0f073/src/Kopernicus/Configuration/OrbitLoader.cs#L300-L336)
  keeps the template orbit or creates a new Orbit, then adds Templates.Epoch
  (unshifted in the reviewed system). Kcalbeloh supplies mean anomaly
  **0 rad** and no explicit epoch. The commented 180 is inactive. KSPTOT's
  all-zero Sun is a root convention and cannot establish the Unity constructor's
  result. We test one conditional signature, **an explicit readback of epoch
  0 s and the configured phase**. An absent, shifted or unsupported epoch
  is unavailable. No default is inserted into a received orbit.
- [Efil](https://github.com/jcyuan06/Kcalbeloh-System/blob/v1.1.8/GameData/KcalbelohSystem/Configs/Efil.cfg)
  supplies both 12 rad and 184°. [Both setters](https://github.com/Kopernicus/Kopernicus/blob/2398a50e208a22315a68553b89918c791ea0f073/src/Kopernicus/Configuration/OrbitLoader.cs#L121-L137)
  write the same scalar. Reading the release DLL with System.Reflection.Metadata
  found MeanAnomalyAtEpoch at `0x170001e4` followed by MeanAnomalyAtEpochD
  at `0x170001e5`. The [parser](https://github.com/Kopernicus/Kopernicus/blob/2398a50e208a22315a68553b89918c791ea0f073/src/Kopernicus.Parser/Parser.cs#L1070-L1109)
  enumerates reflected members. Metadata order alone cannot guarantee
  Unity's order. Require the degree-setter result, 3.21140582367 rad modulo
  2π, and the signed −3° plane. A 12-rad result, guessed zero or a reflected
  plane fails. The measured result never edits offline Efil or Kcalbeloh.
- [FinalizeOrbit defaults false](https://github.com/Kopernicus/Kopernicus/blob/2398a50e208a22315a68553b89918c791ea0f073/src/Kopernicus/Configuration/Body.cs#L154-L159).
  Ordinary periods use 2π√(a³/GMparent). Kcalbeloh's target period is
  about 8.22296780517 × 10¹¹ s. A tenfold increase in a multiplies this by
  10√10. The [injector](https://github.com/Kopernicus/Kopernicus/blob/2398a50e208a22315a68553b89918c791ea0f073/src/Kopernicus/Injector.cs#L260-L274)
  applies [custom period and mean motion](https://github.com/Kopernicus/Kopernicus/blob/2398a50e208a22315a68553b89918c791ea0f073/src/Kopernicus/Configuration/OrbitLoader.cs#L447-L481)
  afterward. SimeSystem is a runtime barycenter. Simetra and Simeht have
  different radii of orbit, −4° inclinations, opposing periapses and the
  same explicit 46,140.9776743941 s period. Require both measurements.
- The [reference composition](../../src/telemetry/krpc/reference.ts)
  copies only numerical facts and canonical names. Internal kRPC names
  and keys use `body.name`. Sun maps to `stock:kerbol`. Do not accept
  localized aliases, `Aralc-A` or a planner region in place of a body.
  Recompute from the observed graph on each connection. The independent
  [fixture transcription](../../research/krpc/direct/fixture/release.json)
  uses numerical archive facts in SI units, KSPTOT's degree-to-radian mean
  conversion and a separate C# bisection and radial/transverse solver.
  [Node-crossing goldens](../../src/telemetry/krpc/geometry.test.ts)
  use true anomaly −ω and π−ω. They test signed motion, translation and
  precision at long range without using the provider to generate its input.

In the tested installation, discovery matched the expected runtime graph,
Kerbin home geometry at 1× scale, signed elements, unshifted epoch,
Efil's 184° phase and Sime period (46,140.978 s displayed). This records
the effective outcome. The loader's exact inheritance and setter order
cannot be inferred from that match alone. [Scoped motion checks](PR14_KRPC_MODDED_REAL_GAME.md#spatial-agreement)
support agreement at the sampled times. Absolute orientation and dynamic
coverage of all bodies, including binary velocities, remain provisional.
RSS, HomeSwitch, other scales, Principia and custom
hierarchies have no reviewed profile. Readback of all facts is required.
There is no trust-on-first-use, partial observation or profile bypass.
