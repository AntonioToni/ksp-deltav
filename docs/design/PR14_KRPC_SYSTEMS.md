# PR 14 · Planetary verification for local kRPC diagnostics

The [verifier](../../src/telemetry/krpc/systems.ts) identifies one effective
body configuration. It does not identify installed mods. Only the diagnostic
page opts into automatic recognition. The user still chooses a specific
protocol. An explicit expected system must match before vessel enumeration.
No pack selection, plan, radio link or offline element is changed.

## Coverage

All ten rows passed inventory and a three-craft coherent read through
the [released-core browser test](../../research/krpc/direct/fixture/profiles.mjs).
P2 is kRPC 0.8.0 and P3 is 0.9.0. **All extension results are synthetic.**
The earlier maintainer reports cover small Stock saves on both releases.
No in-game modded result or absolute axis confirmation is available.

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

The real game still needs to confirm runtime names, epochs, Efil precedence,
template inheritance, binary periods and velocities, signed axes, scale,
home and timing. RSS, HomeSwitch, other scales, Principia and custom
hierarchies have no reviewed profile. Readback of all facts is required.
There is no trust-on-first-use, partial observation or profile bypass.
