# PR 14 · Direct kRPC provider and validation

Related to [#93](https://github.com/AntonioToni/ksp-deltav/issues/93),
[#112](https://github.com/AntonioToni/ksp-deltav/issues/112) and
[#90](https://github.com/AntonioToni/ksp-deltav/issues/90).

**Paused after Test 13A on December 29, 2026.** The direct provider is
implemented for local diagnostics. The [December 28 modded flight record](PR14_KRPC_MODDED_REAL_GAME.md)
covers the maintainer's Windows Edge tests on kRPC 0.9.0/P3 at
`e5ebccf866d8cb1623127963245c52422bdf5451`. Discovery verified
65 bodies and found 65 vessels. The 18 reported runs accepted 1,424
observations with zero rejections, including 448 in a 304.2 s mixed run.
[Resume at Test 13B](PR14_KRPC_MODDED_REAL_GAME.md#resume-at-test-13b)
when the maintainer returns. Signed orientation, remaining lifecycle
cases and browser gates are open. Keep #129 draft and unmerged, with
PR 15 and live PR 20 deferred.

Earlier Stock flights on both releases and the ten synthetic profiles
per protocol remain separate evidence.

[Reviewed profiles and release evidence](PR14_KRPC_SYSTEMS.md) ·
[Windows reconnect checklist](#first-disposable-game-check-on-windows) ·
[Modded discovery](#modded-windows-discovery-evidence) ·
[Stock game evidence](#maintainer-reported-stock-flight-results) ·
[Matched synthetic measurements](PR14_KRPC_BENCHMARKS.md) ·
[Synthetic screenshots](../assets/krpc-review/README.md) ·
[Earlier PR 14 record](https://github.com/AntonioToni/ksp-deltav/blob/20dfe84d111cc5e37a2559ddb97175ecfda8b173/docs/design/PR14_DIRECT_KRPC_PROVIDER.md)

[Option D in #116](https://github.com/AntonioToni/ksp-deltav/pull/116)
accepts a specific limitation. **The planner requests telemetry only.
kRPC grants an approved client the ability to issue game commands too.**
Use a trusted checkout, disposable game and one-time approval. No server
role enforces the planner's procedure restrictions.

## First disposable-game check on Windows

**Inventory passed.** Reconnect for [13B, switching craft during a scoped coherent observation](PR14_KRPC_MODDED_REAL_GAME.md#resume-at-test-13b).
Use the same independent copy, save, mods, vessels and planetary settings.
Skip the completed benchmark series. The earlier
[initial setup](https://github.com/AntonioToni/ksp-deltav/blob/b4ed9a65b49e1ec9c774d8d3357b25cbc1aa5939/docs/design/PR14_DIRECT_KRPC_PROVIDER.md#first-disposable-game-check-on-windows)
is historical. Skip copying and plugin installation.

If the clean reviewed planner worktree is still available, verify its
HEAD against the tested SHA below and run the Node 24 commands from
`research\krpc`. Otherwise start PowerShell **in the existing planner
Git checkout**, outside KSP. This example checks that the tested commit
is in the feature history and opens that exact revision in a separate
detached worktree, preserving local work. A later documentation tip
has a different SHA. Stop on error. Review any intervening implementation
changes and record the revision used when resuming.

```powershell
$ErrorActionPreference = 'Stop'
$sha = 'e5ebccf866d8cb1623127963245c52422bdf5451'
$origin = git remote get-url origin
if ($LASTEXITCODE -or $origin -notin @('https://github.com/AntonioToni/ksp-deltav.git',
    'https://github.com/AntonioToni/ksp-deltav','git@github.com:AntonioToni/ksp-deltav.git')) {
  throw 'Check the planner origin'
}
git fetch --no-tags origin refs/heads/feature/v2-direct-krpc-provider
if ($LASTEXITCODE) { throw 'Feature fetch failed' }
git merge-base --is-ancestor $sha FETCH_HEAD
if ($LASTEXITCODE) { throw 'Review the feature history' }
$review = Join-Path $env:LOCALAPPDATA ("planner-pr14-" + [guid]::NewGuid().ToString())
git worktree add --detach $review $sha
if ($LASTEXITCODE) { throw 'Worktree creation failed' }
Set-Location -LiteralPath "$review\research\krpc"
if ((git rev-parse HEAD) -ne $sha -or $LASTEXITCODE) { throw 'Unexpected revision' }
if ((node --version) -notmatch '^v24\.' -or $LASTEXITCODE) { throw 'Use Node 24' }
npm ci --ignore-scripts
if ($LASTEXITCODE) { throw 'Dependency installation failed' }
npm test
if ($LASTEXITCODE) { throw 'Tests failed' }
npm run diagnostics -- --game
```

1. In the existing disposable copy, use kRPC 0.9.0 with automatic startup
   and acceptance disabled. Start only Protobuf over WebSockets at
   `127.0.0.1:50001` with the single exact origin `http://127.0.0.1:4179`.
   Keep TCP and HTTP off. Enter a stable flight at **1×**. In another
   PowerShell window check the listeners. Expect KSP on loopback 50001 and
   Node on loopback 4179. Investigate extra listeners before connecting.

   ```powershell
   $game = Get-Process KSP_x64 -ErrorAction Stop
   Get-NetTCPConnection -State Listen | Where-Object {
     $_.OwningProcess -in $game.Id -or $_.LocalPort -in 4179,4180,50000,50001,50002,50003,50011
   } | Select-Object LocalAddress,LocalPort,OwningProcess,@{n='ProcessName';e={(Get-Process -Id $_.OwningProcess).ProcessName}}
   ```

2. Close untrusted tabs. Open <http://127.0.0.1:4179/> in **Edge**, keep
   it visible and verify **Disposable game** and `ws://127.0.0.1:50001/`.
   Select **0.9.0 · Protocol 3** and **Inventory only**. Click **Connect**,
   manually approve only the expected **KSP Mission Planner** request
   once within 20 s and leave the page idle. Approval can permit commands.
3. Check the fresh profile and inventory against the [previous discovery](PR14_KRPC_MODDED_REAL_GAME.md#initial-in-flight-inventory).
   Investigate differences before continuing. On failure share only
   **Copy compatibility report**. Keep logs, payloads, vessel names,
   local paths and saves private. Once verified, select a small scoped
   coherent group and [resume at Test 13B](PR14_KRPC_MODDED_REAL_GAME.md#resume-at-test-13b).
4. After testing, disconnect, confirm client removal, stop the listener,
   revoke temporary browser permission and stop Node with Ctrl+C.

### Modded Windows discovery evidence

On `b4ed9a6` the maintainer observed a loopback listener owned by KSP,
HTTP 101, the named client, approval and four binary messages through
the P3 GetServices response. Manual approval made no difference.
A deliberate P2 attempt was independently refused. On P3 there was no
subsequent status or planetary discovery. The generic mismatch report
could not identify the failing stage.

The maintainer's **private offline Python reproduction** reported one
error-free RPC result, 900,175 envelope bytes, 900,158 catalog bytes,
15 services, 3,412 procedures/accessors and 927 repeated strings. The
first rejected value was a legitimate 13-byte optional requirement at
`Services.services.classes.methods.required_mods.mods`. The corrected
mirror charged 45,862 fields and matched all 34 reviewed signatures.
An advertised integration does not establish installation. Codex used
only synthetic inputs and never replayed the private response.

The target includes OPM 2.2.12, Kcalbeloh 1.1.8, Kopernicus and Kerbalism
3.32, DistanceFactor 0.1, Wormholes and RealisticStarSize on, HomeSwitch
and RemoveKerbolWhenHomeSwitch off and Rescale 1. After the fix the
flight guard correctly withheld discovery at the Space Center. Connecting
in flight then verified the target and found **65 vessels**, superseding
the 30–50 estimate. The [measured scopes and limits](PR14_KRPC_MODDED_REAL_GAME.md#spatial-agreement)
leave independent signed orientation and unmeasured geometry open.
The Windows Firefox high-warp pointer effect remains unresolved.

### Why the exact origin matters

In [0.8.0](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Server/AllowedOrigins.cs)
and [0.9.0](https://github.com/krpc/krpc/blob/v0.9.0/core/src/Server/AllowedOrigins.cs)
`localhost` admits HTTP and HTTPS on **any port** at `localhost`,
`127.0.0.1` or `[::1]`. “Local clients only” does not pin the page origin.
An explicit origin matches scheme, host and port. A native client can omit
Origin. Neither the handshake nor the client name authenticates a local process.
No wildcard, LAN, forwarding, tunnel, certificate override or disabled
browser protection. Earlier 0.8.0 captures showed `localhost`. The maintainer
later reported forbidden-origin rejection and restoration on 0.9.0. The
HTTP response code and exact configuration of that trial were not recorded.

### Disposable-game performance progression

**Original test plan for reference.** The [completed runs](PR14_KRPC_MODDED_REAL_GAME.md#completed-runs)
show which workloads the maintainer measured. The stage numbers below
are local to this plan. No general rerun is requested.

For any targeted comparison keep the [reported settings](PR14_KRPC_SYSTEMS.md#coverage)
and installation unchanged. Use **Edge**, 1× and a visible page. Keep
focus arrangement, scene, camera, graphics and active craft fixed. Warm up after load. The comparison unit
is **60 seconds**. Return to controls between groups. Use **Stop** and
**Copy benchmark summary** before changing selections. Add browser,
warp, FPS and frame-time distribution or 1% lows, stutter, CPU and memory
where available. Keep raw clocks, coordinates, names, screenshots of the
game, files, saves and paths private.

| Stage | What to run | What to verify locally |
| --- | --- | --- |
| 1 · Idle | After the inventory match, disconnect for a baseline, explicitly reconnect, recheck inventory and remain idle. | Record the flight control and idle overhead separately. No recurring observations or unsolicited approvals. |
| 2 · Date | **UT only**, then **Clock + local model** with **Kerbin–Duna**. Switch Path to System, pan, fit, zoom, change Centre, inspect Manual UT and return to Follow primary. Try Sample history. | Seven calls per clock bracket with checks off. System calculates all 65 locally. Camera and date changes do not request movement. Graph samples stay at a fixed window. The horizon and antenna state remain unknown. |
| 3 · Independent evidence | Enable **First + every 30 s**, repeat the model view, then choose a relevant extra support body if needed. Repeat for the Kcalbeloh region even without craft. | Compare signed phase, direction and parent geometry against independent game information where feasible. Check residuals, limits, extra calls and 3 s expiry separately. A gap between checks is intentional. Stop on frame mismatch. |
| 4 · Selected | **Scoped detailed** with 1, 3, 5 and 10 only as stable. Then **Scoped coherent** with 1, 3 and 10 as stable. | Select actual craft by row, parent and state. First N uses inventory order, including duplicates. Match the region preset and verify the displayed ancestry. Only use cross-region, moon or outer craft where eligible. Do not create craft for the test. |
| 5 · Tracking | **Background positions**, then **Clock + model + tracked**. Track 10, 25 and all eligible up to 50 at 2 s. **Scoped detailed + tracked** with 1 and 5, then 10 only if stable, with the full tracked set. | Select tracked and detailed rows separately. Check missing or expired markers and primary delays. Optional 5 s and 10 s controls intentionally leave gaps. Never treat a marker as a relay. |
| 6 · Controls | Briefly compare **Full** bodies and equivalent full selections on stable scenes. | Stop that comparison on repeated withholding. The rapid motion of Onrefni can exhaust the cap even in 0.24 s. Never adjust thresholds or game settings. |
| 7 · Repeat | Repeat stable conditions three times. Extend one stable configuration with **Until stopped** and independent checks enabled. Repeat important matched runs in Firefox. | Record accepted / attempted, cause, span, age, interval, RPC totals, residuals, validation coverage and time without data. Report interruptions. Avoid comparing different rendering settings or warmups. |

Stop escalation on stutter, unexpected approvals, loss, incorrect identity,
frame or profile, privacy concerns or repeated withholding. Check
[identity and lifecycle](#identity-and-spatial-checks) and
[signed geometry](#independent-spatial-checks), then clean up as in step 4
of the Windows checklist. Keep the prior [Windows series A–J](#windows-interaction-series-aj)
as an open finding. On disposable **Stock**, briefly repeat those conditions
in both browsers with one coherent craft and the existing 1000 Hz setting,
stationary and moving over the browser, Normal and Reduced, 1×, 5× and
briefly 100× only while stable. Return to 1× on withholding, confirm
fresh recovery without reconnecting and check that stale vectors disappear.
No further polling-rate experiments are needed without new evidence.

## Maintainer-reported Stock flight results

### Earlier 0.8.0 / P2 series

**Source and scope.** The maintainer ran the earlier local diagnostics on
Stock KSP 1.12.5 with kRPC 0.8.0, direct Protobuf over WebSockets at
`ws://127.0.0.1:50001/` and the page at `http://127.0.0.1:4179/`. A disposable
save began with a launchpad vessel, followed by orbiters at Kerbin, Minmus
and Mun. Codex did not run KSP. Hardware, browser and exact build suffix
were not supplied. These results establish a reference for retesting the
refined provider.

Initial discovery verified **17 bodies and 1 vessel** in **88 ms** with
**213 RPCs** across discovery. Connecting took **2,113 ms** including setup
and human approval. That total cannot isolate protocol latency.

Each run lasted 60 seconds. Mixed runs have two rows, one per channel.
Only completed summaries count. RPCs are per observation and times are ms.

| Mode | RPCs | Median | p95 | Accepted | Rejected |
| --- | ---: | ---: | ---: | ---: | ---: |
| UT only | 7 | 20 | 42 | 59 | 0 |
| Stock bodies | 46 | 20 | 36 | 59 | 0 |
| 1 detailed | 65 | 21 | 61 | 59 | 0 |
| 1 coherent | 65 | 20 | 51 | 59 | 0 |
| 1 background, 5 s | 18 | 19 | 24 | 12 | 0 |
| Mixed 1 + 1, primary | 65 | 22 | 50 | 59 | 0 |
| Mixed 1 + 1, background 2 s | 18 | 20 | 38 | 30 | 0 |
| 1 coherent, 5× | 65 | 21 | 44 | 59 | 0 |
| 1 coherent, 100× | 65 | 21 | 55 | 51 | 8 |
| 1 detailed, Kerbin orbit | 65 | 21 | 54 | 59 | 0 |
| 1 detailed, Minmus orbit | 65 | 20 | 58 | 59 | 0 |
| 3 coherent | 103 | 21 | 52 | 59 | 0 |
| Mixed 3 + 3, primary | 103 | 20 | 31 | 59 | 0 |
| Mixed 3 + 3, background 2 s | 26 | 20 | 40 | 30 | 0 |

**721 attempted, 713 accepted, 8 rejected.** All eight were temporal skew
at 100×. No observation exceeded the processing budget. The maximum
one-vessel coherent UT spans at 1×, 5× and 100× were respectively 0.06,
0.20 and 4.00 s. Fresh observations resumed at 1×. Three-vessel coherent
reads spanned at most 0.04 s with 103 RPCs, peak 16 concurrent and mean
interval about 1,024 ms. The three-vessel mixed run averaged about
1,022 ms primary and 2,022 ms background.

The maintainer saw no noticeable FPS drop or stuttering. This qualitative
small-save result and its substantially shorter timings than the earlier
simulation do not establish an FPS change, a safe large-save limit or
performance on slower machines, modded systems or longer runs.

**Lifecycle.** An initial attempt outside the required flight context was
invalidated. In-flight connection and discovery succeeded, as did all five
individual modes, combined scheduling, warp and recovery, pause/resume,
Space Center invalidation, quickload, vessel switching, server interruption
and explicit reconnection with rediscovery. Permission denial, exact-origin
refusal, revocation and broader browser behavior still need game tests.

### Earlier 0.8.0 orbital regression references

The maintainer derived these results from displayed **parent-relative**
vectors and compared them with the configured orbits and KSP speed display.

| Circular case | Configured radius / altitude / inclination | Calculated radius | Speed / KSP display | Calculated inclination |
| --- | --- | --- | --- | --- |
| Kerbin | 700,000 m / 100,000 m / 0° | ≈700,000 m | 2,246.139 / 2,246.1 m/s | No separate value reported |
| Minmus | 100,000 m / 40,000 m / 30° | ≈100,000 m | 132.883 / 132.9 m/s | 29.9999° |

The inclined Minmus result supports preservation of the orbital plane.
Both cases displayed 0.000 m position and 0.0000 m/s velocity residuals.

| Simultaneous orbiters | Configured radius | Observed radius | Orbital speed | State |
| --- | ---: | ---: | ---: | --- |
| Minmus | 100,000 m | 100,000.283 m | 132.883 m/s | Unloaded, packed |
| Kerbin | 800,000 m | 799,999.761 m | 2,101.071 m/s | Unloaded, packed |
| Mun | 300,000 m | 300,000.000 m | 465.970 m/s | Loaded, unpacked |

All three names were identical and each vessel was selectable separately.
Both residuals were zero at displayed precision for all three. These are
internal comparisons of shared and translated parent frames. Display
rounding limits the conclusion. Agreement with configured radii and KSP
speed is a separate check. Neither establishes absolute signed orientation
or phase.

### Windows Stock · 0.9.0 / P3

This is a **separate maintainer report**, before the current changes. The
game build, browser for this first series and unrecorded conditions are
unknown. Codex used no save or live game. Discovery verified 17 bodies
and three craft in 225 RPCs. Inventory took 99 ms, total 3,360 ms including
approval. Initial approval denial, rejection of a disallowed origin,
restoration and reconnect, return to 1×, pause/resume, quickload reversal,
vessel-change invalidation, socket loss on server stop and restart were
reported successful. No particular HTTP status is implied.

Each run lasted 60 s. The two mixed channels belong to one run. Latency is
median/p95 in milliseconds. Gap means cumulative seconds without fresh data.

| Workload | Accepted/rejected | Latency | Max ms | Max span s | Gap s | RPCs/read |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| UT | 59/0 | 20/41 | 42 | 0 | 0.01 | 7 |
| Stock bodies | 59/0 | 20/42 | 177 | 0.14 | 0.03 | 46 |
| Detailed 3 | 59/0 | 22/44 | 50 | 0.04 | 0.02 | 103 |
| Coherent 3 | 59/0 | 21/69 | 211 | 0.14 | 0.02 | 103 |
| Background 3, 2 s | 30/0 | 20/42 | 43 | 0.02 | 0.03 | 26 |
| Mixed 3+3 primary | 59/0 | 21/38 | 48 | 0.02 | 0.04 | 103 |
| Mixed 3+3 background, 2 s | 30/0 | 20/45 | 45 | 0 | 0.05 | 26 |
| Coherent 1 at 5× | 59/0 | 20/69 | 101 | 0.30 | 0.05 | 65 |
| Coherent 1 at 100× | 49/10 | 21/59 | 71 | 4 | 10.35 | 65 |

Six normal-speed runs gave **355/355** accepted. Including these two warp
runs gives **463/473**, all ten rejections skew. Partial captures add no
reads. Simultaneous parent-relative values were as follows.

| Parent | Altitude m | Speed m/s | Inclination | State |
| --- | ---: | ---: | ---: | --- |
| Minmus | 40,001.656 | 132.883 | 29.9998° | Unloaded, packed |
| Kerbin | 200,000.503 | 2,101.070 | 0° | Loaded, unpacked |
| Mun | 100,000.154 | 465.970 | 0° | Unloaded, packed |

Using the same pinned Stock GM, the circular speed check gives 132.88231,
2,101.07049 and 465.96983 m/s, respectively, all within 0.001 m/s of
the displayed speeds. Residuals displayed zero at the shown precision.
These short Stock results
leave modded geometry, signed orientation and sustained performance open.

### Windows interaction series A–J

Separate maintainer trials with the same protocol and one coherent vessel,
60 s each, 65 RPCs per read, peak 16. All rejections were skew. There were
no budget, timeout or expiry rejections. G502 HERO desktop profile, 1200 DPI,
nominal 1000 Hz except J at 125 Hz. The profile indicates configuration.
Actual input report rates were not independently measured. Focus and other
conditions are unknown unless recorded in the table.

| Test | Browser and condition | Warp | Accepted/rejected | Median/p95 ms | Max ms | Max span s | Gap s |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A | Firefox focused, stationary | 100× | 56/3 | 20/43 | 53 | 2 | 3.11 |
| B | Firefox focused, moving over KSP | 100× | 50/9 | 21/52 | 132 | 8 | 9.33 |
| C | Firefox focused, moving over browser | 100× | 1/57 | 41/74 | 97 | 6 | 58.94 |
| D | Firefox, KSP focused, stationary | 100× | 55/4 | 20/43 | 61 | 4 | 4.14 |
| E | Firefox, moving over browser, KSP focused | 100× | 0/58 | 48/74 | 112 | 8 | 60 |
| F | Firefox, moving over browser | 100× | 0/58 | 40/65 | 124 | 10 | 60 |
| G | Firefox, moving over browser | 1× | 58/0 | 42/71 | 81 | 0.06 | 0.06 |
| H | Edge, stationary | 100× | 59/0 | 13.7/26.2 | 28.9 | 0 | 0.02 |
| I | Edge, moving over browser | 100× | 57/2 | 19.2/25 | 38.4 | 2 | 2.08 |
| J | Firefox, moving over browser at 125 Hz | 100× | 1/56 | 43/97 | 186 | 14 | 58.90 |

A/C and D/E suggest checking the effect of movement over the page under
both focus arrangements. G shows that a comparable wall-time delay can
remain usable at 1×. J did not isolate polling frequency. Discrete game
steps can cross the one-second threshold even when a read completes
quickly. These observations cannot assign a cause to Firefox, the mouse,
KSP or kRPC. See the [synthetic comparison](PR14_KRPC_BENCHMARKS.md#interaction-and-rendering)
and repeat the short matched test above before drawing platform conclusions.

### Independent spatial checks

For the earlier 0.8.0 series, Codex [recomputed circular speeds](../../research/krpc/direct/diagnostics.test.mjs)
from the reported radii and [pinned Stock GM](../../src/data/stockPhysics.ts)
using √(GM/r), independently of the fixture and orbit solver. Kerbin and
Minmus in the first two cases give 2,246.13955 and 132.88341 m/s.
The three simultaneous radii give 132.88322, 2,101.07147 and 465.96995 m/s
in table order. Each differs from the reported value by less than 0.001 m/s.
This scalar check assumes circular motion. It provides no independent
direction or phase measurement and does not change any provider tolerance.

The refined summary uses parent-frame ‖r‖, ‖v‖, reference altitude
‖r‖ − equatorial radius (terrain and ground clearance are unknown) and
inclination `atan2(hypot(h.x, h.y), h.z)` for h = r × v with +Z north.
It withholds inclination when ‖h‖ ≤ 10⁻¹⁰ ‖r‖ ‖v‖. The local tests cover
known signed velocities at opposite nodes, 0°, 30° and 150° inclinations,
degenerate motion, basis projection and moving-parent translation. The
current fixture uses independent numeric rows and a separate C# solver.
It cannot certify the handedness of KSP's actual frames.

In KSP, pause at two or more independently known phases. Compare
coordinates with configured elements, epoch and prograde direction.
For a circular prograde 30° orbit with known ascending node on +X, expect
velocity toward +Y and north there, then opposite signs at the descending node. Check both
sides of Minmus's plane and the direction of phase advance. Compare
Kerbin, Mun and Minmus distances and component signs. Add Mun's measured
root position and velocity separately to its craft's local vectors and
compare with the independent root reads. A reflection can preserve norms
and distances. Investigate sign or epoch discrepancies before using any
frame in Signals.

Use an existing orbit with independently known elements in the disposable
copy. If the LAN differs, rotate the expected in-plane signs by that LAN.
For Efil, −3° at Ω = 75° is equivalent to +3° with **both** Ω and ω
advanced by 180°. At the configured node the vertical velocity is negative,
at the opposite node positive. Check motion on both sides. A matching speed
alone does not suffice. Keep raw vectors and absolute times local. If an
independent reference is unavailable, leave the check open.

## Protocol compatibility

The [0.8.0 tag](https://github.com/krpc/krpc/tree/2784aa03e4caba11ad152018e939c7e77f7c4518)
and [0.9.0 tag](https://github.com/krpc/krpc/tree/bd93c2d16c90adf895ebbb36bf19960f763b22fc)
were reviewed alongside the [19 December 2026 release](https://github.com/krpc/krpc/releases/tag/v0.9.0),
both protocol schemas and official JS implementations. The new handshake,
object, service, type and stream formats require a matching client.
WebSocket, HTTP, compiler and server UI changes also preclude attributing
timing changes to any single cause. No streams or HTTP RPCs are used.

| Installed release | Isolated client and worker | Service metadata | Object wire representation |
| --- | --- | --- | --- |
| [0.8.0 / protocol 2](https://github.com/krpc/krpc/blob/v0.8.0/protobuf/krpc.proto) | `@krpc-org/krpc@0.8.0`, `direct-worker.js` | `SERVICES` directly, flat procedure names and explicit receiver parameter | Canonical positive uint64 |
| [0.9.0 / protocol 3](https://github.com/krpc/krpc/blob/v0.9.0/protobuf/krpc.proto) | `krpc-v3` alias for `@krpc-org/krpc@0.9.0`, `direct-worker-v3.js` | Length-prefixed bytes containing Services, distinct property, class method and static metadata, implicit instance receiver | Canonical `Object { id }` for exact declared class |

Each [entry point](../../research/krpc/direct/start-worker.ts) binds its
own official connect function and protocol. A mismatch fails that attempt.
The selected version, worker, handshake and status must agree. There is
no alternate probe, downgrade or retry. A [structural interface](../../research/krpc/direct/client.ts)
keeps the SDK confined to the worker. The flight reader, typed observations,
geometry, lifecycle, budgets and schedule are shared. Public-facing IDs
inside the telemetry contract use a random session and local ordinals.
Server handles and SDK caches stay in the worker.

**Service metadata correction after b4ed9a6.** The previous bounded
walker treated every non-message list on wire type 2 as a packed enum.
The P3 schema also declares `ModRequirement.mods` as repeated string #1
under Procedure.requiredMods (#12) and Accessor.requiredMods (#7).
The [preflight](../../research/krpc/direct/services.ts) now consumes one
bounded, valid UTF-8 string per tag, even for empty elements. Neither
schema declares repeated bytes. Only schema-declared byte fields can
contain opaque bytes. P2 has flat procedures and no mod requirements.
Both schemas permit packed and unpacked scene enums. Each unpacked tag
costs one field. Packed lists still cost one tag plus each payload byte.
Invalid enum values, overflowing lengths, truncated elements, unknown
fields and invalid wire types fail before generated decoding.

The selected SDK schema must decode, then the existing declaration,
owner, type, ID and signature checks must pass. Optional services grant
no calls. The [wire guard](../../research/krpc/direct/wire.ts) stops
a rejected message before the SDK receives it and closes the worker.
[Compatibility reports](../../research/krpc/direct/compatibility.ts)
distinguish protocol or handshake failures, malformed metadata, resource
limits, required signatures and subsequent planetary failures. They use
fixed stages and bounded integer counts when available. Counts show work
seen at rejection and can include the first over-limit tag. There is no
remote error text, catalog, service name or arbitrary path. Reports are
memory-only, copied on explicit request and cleared on reset or retry.
See the [matched catalog tests](PR14_KRPC_BENCHMARKS.md#service-catalog-correction).

**Protocol 3 review.** [Connection](https://github.com/krpc/krpc/blob/v0.9.0/client/js/src/connection.ts)
bootstraps with the internal `KRPC.GetServices`. The public `get_Services`
is separate and forbidden. The SDK generates property and method accessors
from declarations. The procedure string used by the
[session](https://github.com/krpc/krpc/blob/v0.9.0/client/js/src/session.ts)
can differ from the JS member name. The [validator](../../research/krpc/direct/services.ts)
matches owner, kind, expected name, dispatch string, receiver, parameter
types, nullability and return shape. It rejects ambiguous mappings,
setter aliases, zero or duplicate procedure IDs, inherited required classes,
conflicting type references, enum changes and incompatible status fields. The
[codec](https://github.com/krpc/krpc/blob/v0.9.0/client/js/src/codec.ts)
can resolve a derived object via service and class IDs. No reviewed read
needs polymorphism. The wire guard rejects overrides, extra fields, unknown
argument handles, noncanonical IDs and reuse across kinds. The common
message envelope and collection fields are wire-compatible. Matching
generated schemas decode each version's service catalog. Recheck the
internal schema import paths, wire numbers and all signatures on upgrade.

## Observation policy

The [limits](../../src/telemetry/krpc/policy.ts) are experimental maxima
per batch. The direct adapter accepts smaller per-mode caps. The worker
also enforces the ceiling for its compiled target. No public defaults
are approved. Discovery runs once per explicit connection. Rediscover
by reconnecting independently of the observation cadence.

| Request | Disposable game | Fixture | RPC budget per complete read |
| --- | ---: | ---: | --- |
| Complete inventory | 1,000 vessels | 1,000 | F + 6V or F + 5V, maximum 6,207 |
| UT or clock + local model | 0 vessels | 0 | 7 |
| Independent validation | ≤6 targets including added parents, ≤12 after closure | Same | 12 + 2M |
| Scoped detailed / coherent | 10 selected | 50 / 25 | 12 + 2M + 19S |
| Bodies | Reviewed graph | Same | 12 + 2B |
| Background positions | 50 vessels | 200 | 14 + 4T |
| Detailed | 10 vessels | 50 | 12 + 2B + 19S |
| Coherent analysis check | 10 vessels | 25 | Same as detailed, one group |

B counts verified runtime bodies, M measured bodies including the root,
V eligible vessels, S selected vessels and T tracked vessels. F = 3 + 12B for Stock. For extensions F = 3 + 13B.
The additional B calls measure B−1 orbital periods and one Kerbin rotation.
First allow only five calls (services, status, two flight checks, body
dictionary). Reject unsupported identities before walking handles. For a
reviewed count allow four properties per body, eight per non-root orbit,
the extension reads where applicable and three root-frame reads, reaching
F−3. Open one vessel-list call only after verification. Two closing flight
checks and the measured V determine the remaining budget. If F + 6V exceeds
6,207, defer **only situation** until detailed/coherent reads for every
craft. This keeps complete 1,000-vessel coverage including loaded/packed.
For the target F = 848, so 893 craft fit six reads each, 894–1,000 use
five each. The 1,000-craft total is 5,848. Excess inventory is refused
before individual vessel calls. The wire guard bounds collection entries
before SDK array or map construction and rejects duplicate keys or handles.

UT reads use four scene/load guards, two clock calls and pause state.
Spatial reads add two pairs of axes and one root-frame identity. Body
motion costs two per body. Detailed/coherent craft add six identity/state
reads on either side, local frame plus two axes and four motion reads.
Markers instead use two root motion calls and four per craft. The worker
derives M and the exact allowed receivers and procedure counts from the
verified inventory. Full controls retain M = B. The [scope resolver](../../src/telemetry/krpc/scope.ts)
includes requested canonical support and every selected parent up to Sun,
deduplicated in verified order. It never uses the viewport. The worker and
owner [verify](../../src/telemetry/krpc/measurement.ts) ordered membership,
session, model revision, generation, purpose, measured provenance, bracket,
origin, frame, counts and recomputed residuals. This checks internal
consistency. A dishonest server can still fabricate consistent data.

- Discovery includes everyone eligible or fails. Discovery state is a
  snapshot. Display filtering belongs to a future consumer. Inventory,
  visibility, tracking and selection imply nothing about authored plans,
  radio participation or the existing three hypothetical relay slots.
- `trackVessels`, `observeBackground` and `readBackground` use a separate
  slot. Each marker inherits source, session, system, measured UT interval,
  monotonic age and checked diagnostic frame from its reading. Check name,
  parent and root-frame position per craft, plus root motion and axes per
  batch. Omit per-vessel velocity, local vectors and orbital residuals.
  These display positions carry no guarantee of simultaneity.
- `selectVessels(ids)` requests full measurements. For future analysis,
  request all participants via `selectVessels(ids, 'analysis')`, then
  `observe()`. Only consume a fresh `readAnalysis()`. It requires all
  bodies in full mode. Pass canonical support as a third argument for a
  scoped group. Both require ordered identities, parent checks, velocities and bounded
  residuals in **one** compatible frame and bracket. No stitching across
  reads or treating ordinary details or markers as a coherent group.
  Frame validation remains diagnostic pending signed flight checks.
- The [scheduler](../../src/telemetry/schedule.ts) waits from completion,
  one second for primary work and 2 (default), 5 or 10 seconds for tracking.
  One timer, one batch, at most 16 RPCs outstanding and no catch-up queue.
  When due, priority is primary, independent validation, then tracking.
  An already running background batch can delay a scheduled primary read
  by its remaining duration. New foreground
  intent cancels superseded work. Drain the in-flight calls without any
  further dispatch. Discard the partial bracket, retain only the last checked
  time as a lower bound and require fresh flight guards on the next read.
  Budget drops still complete closing frame, time and flight checks.
- At 2.5 seconds, drop the batch at the next checkpoint. Reject excessive
  spatial uncertainty even below this duration. Keep the connection only
  if the session and closing checks still pass. Six seconds without a
  response ends the connection. Each slot expires independently at 3 s
  from request start. The first read at expiry drops the payload, keeping
  only the start time and sequence. A rejection replaces the previous
  reading. Its message cannot carry vectors. Longer intervals deliberately
  leave gaps. Never extrapolate. A lost session clears all three slots
  and revokes the model.
- The diagnostics page holds the latest samples and at most 120 timing
  records per channel. **Stop** retains the local summary until a change,
  new run or disconnect. No automatic export. Fixed runs last 30 or 60
  seconds. **Until stopped** uses the same bounds and rolling statistics.
  Page through 25 inventory rows at a time. Changes to group or mode
  clear old results. Run totals and maxima are cumulative. Percentiles use
  up to 120 recent timings and age uses fresh deliveries. The mean interval
  measures completions. A timeout ends the session and leaves aggregate
  evidence until the next attempt. **Copy benchmark summary** transfers
  only settings and numeric aggregates by explicit action. Never share
  personal names, identifiers, times of flight, vectors or save data.

**Instrumented comparisons.** Use the same selection and delay with Normal
and Reduced rendering. Reduced hides the raw tables and cards and defers
visible results to Stop. RPCs, validation, skew and expiry rules stay the
same. The timing panel reports medians, p95, maxima and sample counts
from the latest 120 completed reads per channel. Dispatch and delivery
use the translated monotonic origin (`performance.timeOrigin + performance.now()`).
The other intervals stay in their own clock context. Clock RPCs are timed
directly. The opening call overlaps the pause read. Status, frame, vessel
identity and state, body, vessel, marker and residual phases include the
applicable transport or validation work. Independent body vector pairs
fill spare slots in initial identity and vessel reads. These timings
overlap. The root must pass before vessel motion, and the final identity
check follows all motion. Envelope decode time is nested
and covers the guard's protobuf decode only. SDK parsing remains in RPC
time. Reading DOM work excludes paint and the benchmark panel. Scheduling
lateness is relative to each due time and can include priority waits.
Do not sum overlapping phases. No input event data is collected.

## Implementation and isolation

- The [shared owner](../../src/telemetry/session.ts) accepts the original
  [provider contract](../../src/telemetry/provider.ts) and single-vessel mock.
  `selectVessels(null)` requests UT only, `[]` all verified bodies and
  distinct selected handles additionally request those craft. Inventory
  order and names confer no identity or radio capability.
- The [direct adapter](../../src/telemetry/krpc/provider.ts) creates one
  [dedicated worker](../../research/krpc/direct/start-worker.ts) per explicit
  connection. The [local page](../../research/krpc/direct/diagnostics.ts)
  requires a trusted click and labels the fixed target. The build fixes
  game or fixture independently in both bundles. Neither the page URL,
  incoming plans nor worker requests can supply a socket address.
- The [local server](../../research/krpc/serve.mjs) binds literal IPv4
  loopback, checks Host, serves five fixed in-memory resources and sets
  a single allowed socket in the page and worker CSP. Direct game diagnostics
  require HTTP 4179 and WS 50001. Only the synthetic provider on WS 50011
  also permits the trusted HTTPS 4180 experiment. Each accepts
  only the root WebSocket path. The page server never receives telemetry.
- No application entry imports this adapter. Hosted production retains
  `connect-src 'self'`, preview retains `connect-src 'none'` and both keep
  `worker-src 'none'`. No route, build permission, deployment, plan or
  schema change. No telemetry in logs, analytics, URLs, files, browser
  storage, working revisions, named plans or portable snapshots. The UI
  uses text nodes and a fixed set of errors. Keep diagnostics private.
- Discovery goes through connecting (5 s), awaiting approval (20 s) and
  verifying (30 s). The first reading requires a separate start action. Age uses
  monotonic milliseconds from request start. At three seconds `read()`
  returns stale with no payload. The UI checks every 150 ms while active.
  It never extrapolates UT. Selection changes invalidate pending results,
  even A → B → A. Each connection has a fresh token and request sequence.
- Disconnect, hidden page, freeze or page exit stop scheduling, clear
  measurements and inventory, reject pending work and close the SDK and
  socket. The adapter terminates the worker after acknowledgment or at
  1,250 ms. Suspension can delay events and timers. Recheck the listener
  on resume. Loss, timeouts, unverified data and incompatible sessions
  require a fresh user action and rediscovery.

## Reviewed procedure allowlist

The [policy](../../src/telemetry/krpc/policy.ts) and
[wire guard](../../research/krpc/direct/wire.ts) check the official client's
binary messages inside the worker. The SDK owns the native WebSocket and
has no socket factory. Only this worker wraps it. The application sees
typed discovery and observation requests. No generic RPC is exported.

Protocol lifecycle permits one selected-version connection request and successful
matching response with a 16-byte identifier, discovery once, correlated responses
and disconnect. Unsupported versions, legacy sockets, unexpected traffic
and invalid signatures fail closed. Maximums are 1,024 outbound bytes,
8 MiB for service discovery, 64 KiB for other inbound messages, 64 services,
8,192 procedures and 16 concurrent single-call requests. Before generated
protobuf decoding, the guard walks large envelopes and the selected
service schema with at most 16 nested levels and a budget of 262,144
field tags and packed enum bytes. Only one result is permitted. It rejects
non-finite doubles, non-boolean flag bytes and both truncated and extended
vector tuples before the SDK constructs its arrays. Malformed service metadata has a separate discovery report.
A well-formed but physically incompatible number
identifies the affected public field, units and body. Dispatch requires
exact named methods, arity and argument positions, including instance
handles. Unrelated services have no dispatch authority. Numeric dispatch,
streams, server functions, mod calls, setters, flight controls, staging,
autopilot, maneuvers, antenna changes, warp, pause commands and save/load
commands are excluded.

The first two procedures are protocol reads. Everything else is telemetry.
All spatial and inventory reads require flight and matching
capabilities. Failure, a missing method, malformed data or inconsistent
identity invalidates the whole operation. Triples contain three doubles.

| Service | Exact procedure | Return and check |
| --- | --- | --- |
| KRPC | `GetServices` | Services once, bounded, unique required signatures |
| KRPC | `GetStatus` | ServerStatus, exactly 0.8.0 / 2 or 0.9.0 / 3 |
| KRPC | `get_GameScene` | GameScene, Flight only |
| KRPC | `get_GameStateLoads` | UInt32, unchanged across discovery and every read |
| KRPC | `get_Paused` | Boolean, pause context only |
| SpaceCenter | `get_UT` | Finite signed double seconds, bracket both ends |
| SpaceCenter | `get_Bodies` | String → CelestialBody dictionary, check keys and exact hierarchy |
| SpaceCenter | `get_Vessels` | Distinct Vessel list, bounded inventory |
| SpaceCenter | `CelestialBody_get_Name` | String, unique catalog identity |
| SpaceCenter | `CelestialBody_get_EquatorialRadius` | Double m, effective radius check |
| SpaceCenter | `CelestialBody_get_GravitationalParameter` | Double m³/s², gravity check and parent dynamics |
| SpaceCenter | `CelestialBody_get_RotationalPeriod` | Double s, Kerbin only in extension discovery |
| SpaceCenter | `Orbit_get_Period` | Positive double s, extension body orbits only |
| SpaceCenter | `CelestialBody_get_Orbit` | Orbit, null only for root |
| SpaceCenter | `CelestialBody_get_NonRotatingReferenceFrame` | ReferenceFrame, common root or local parent only |
| SpaceCenter | `Orbit_get_Body` | CelestialBody, resolve known parent |
| SpaceCenter | `Orbit_get_SemiMajorAxis` | Positive double m, body ellipse |
| SpaceCenter | `Orbit_get_Eccentricity` | Dimensionless double in [0,1) |
| SpaceCenter | `Orbit_get_Inclination` | Signed double rad within one turn, check plane and motion |
| SpaceCenter | `Orbit_get_LongitudeOfAscendingNode`, `Orbit_get_ArgumentOfPeriapsis` | Finite double rad, orientation |
| SpaceCenter | `Orbit_get_MeanAnomalyAtEpoch`, `Orbit_get_Epoch` | Finite double rad and signed fractional UT seconds, orbital phase |
| SpaceCenter | `Orbit_static_ReferencePlaneDirection`, `Orbit_static_ReferencePlaneNormal` | Unit triples in supplied frame, basis and stability checks |
| SpaceCenter | `CelestialBody_Position`, `CelestialBody_Velocity` | Finite triples in m and m/s, root and parent motion checks |
| SpaceCenter | `Vessel_get_Name` | String ≤256 characters, blank allowed, recheck selection |
| SpaceCenter | `Vessel_get_Orbit` | Orbit for parent lookup only |
| SpaceCenter | `Vessel_get_Loaded`, `Vessel_get_Packed` | Boolean, check transitions inside bracket |
| SpaceCenter | `Vessel_get_Situation` | Known VesselSituation, recheck state |
| SpaceCenter | `Vessel_Position`, `Vessel_Velocity` | Finite triples in m and m/s, compare parent and root frames |

Both added getters are instance properties with exactly one receiver and
a non-null double result. The [0.8.0](https://github.com/krpc/krpc/tree/v0.8.0/service/SpaceCenter/src/Services)
and [0.9.0](https://github.com/krpc/krpc/tree/v0.9.0/service/SpaceCenter/src/Services)
implementations return InternalOrbit.period and InternalBody.rotationPeriod.
They check explicit overrides and Kerbin day length that static shapes
alone cannot verify. The wire guard accepts the rotation getter only
once on the Kerbin handle from the body dictionary. It requires one
period from each of B−1 distinct body orbits. Duplicate receivers,
missing measurements and either getter after verification are rejected.
No vessel-period or rotation calls during observations.

## Identity and spatial checks

[Flight reads](../../research/krpc/direct/flight.ts) bind a random inventory
ID to the current connection and flight load count. SDK handles stay in the worker.
The session ID, object kind and ordinal identify each inventory row.
Scene and load count bracket discovery and **every** observation, even UT-only. A load counter can restart and
cannot identify a save. Rediscover after any ambiguous transition.

- Reject empty or oversized body inventories (>256) and vessel inventories
  over 1,000. Verify one [reviewed graph](PR14_KRPC_SYSTEMS.md). Read
  name, orbit, parent, loaded/packed flags and, where budgeted, situation.
  Group independent reads into waves of at most 16 calls. Subsequent
  reads target only the required bodies and requested craft.
  The lists in [0.8.0](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/SpaceCenter.cs#L155-L172)
  and [0.9.0](https://github.com/krpc/krpc/blob/v0.9.0/service/SpaceCenter/src/Services/SpaceCenter.cs#L152-L170)
  exclude EVA, flags, space objects and Unknown. No antenna or relay
  availability is inferred.
- Duplicate names have separate rows. A blank name displays as Unnamed.
  Recheck selected identity, parent, loaded/packed and situation around
  reads. Reject missing handles, renaming or SOI mismatch with discovery
  and state changes within a read. Switching active craft cannot retarget
  a selection. The inventory is a snapshot. Reconnect for additions,
  destruction or docking, including when a surviving handle and unchanged
  metadata cannot reveal a merge, split or replacement.
- [System verification](../../src/telemetry/krpc/systems.ts) requires
  exact internal keys, distinct handles, one Sun root with no orbit, and
  the complete parent graph. Enforce relative radius and semimajor axis
  errors <10⁻⁶ and GM and period errors <10⁻⁵. Require eccentricity error
  <10⁻⁶, inclination error <0.0001°, epoch difference <10⁻⁵ s and signed
  position and velocity differences <10⁻⁴ of a and 2πa/period respectively
  at UT zero and a quarter reference period. Test special phases explicitly.
  Singular angles may be equivalent. For extensions require Kerbin sidereal
  rotation 21,549.425183090 s within 10⁻⁶ relative. Kerbin calendar rendering
  is a convention, separate from any unobservable game display preference.
- A session binds the effective ID including factor and wormhole presence
  to every sample and frame. Reject a changed ID, session or incompatible
  pack expectation. No automatic protocol change, plan selection or mutation.
  A candidate based on partial names can explain a failure only.
- On a failed match withhold **all** modes, including UT. End the connection
  before vessel reads on a body mismatch. The only retained discovery
  evidence is a bounded local [compatibility summary](../../research/krpc/direct/compatibility.ts).
  It distinguishes a measured mismatch, unavailable reference, refusal,
  protocol and transport failure. It uses fixed labels, public IDs, anonymous
  ordinals, counts, units, scalar facts or error magnitudes, and a local
  comparison hint. No absolute observed epoch, UT sample, raw error,
  vectors, vessel/save details, handles, paths or unknown names. **Copy
  compatibility report** requires an explicit action. Clear it manually,
  change protocol, reconnect or hide/leave the page to erase the local
  summary. A copy already on the system clipboard is outside the page.

### Conversion and uncertainty

For each supplied non-rotating origin, read [reference direction D and
normal N](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/Orbit.cs#L741-L766).
Validate finite unit triples and orthogonality within 10⁻⁶. Recheck
the common root handle, axes (drift <10⁻⁷), and near-zero origin
(<1 m and <0.1 m/s per component). Project incoming left-handed
components onto **(v·D, v·(D × N), v·N)** using the ordinary component
cross product. For D = (1,0,0), N = (0,1,0), this gives (x,z,y).
The right-handed result carries basis, origin, rotation and **diagnostic**
status. Empirical orientation in flight remains pending.

All objects are read in the root frame. A selected vessel also gets
a separate non-rotating parent-frame measurement. Compare both position
and velocity after adding the measured parent's motion once. Never mix
rotating frames or apply a rotation alone to a moving-origin velocity.
Vessels remain observed vectors. No extrapolation, patch assumptions,
surface or hyperbolic ellipse conversion, or authored relay updates.

Compare each non-root body relative to its observed parent using the
existing [ellipse solver](../../src/utils/orbitalGeometry.ts) at the
bracket midpoint and the analytic velocity in the same signed perifocal
basis. Mean motion is 2π/period, including measured binary overrides.
Differencing large positions to estimate velocity loses precision. Convert only inclination,
ascending node and argument of periapsis from radians to degrees.
Mean anomaly stays in radians. Epoch and UT are signed fractional seconds.
Kerbin date display uses the shared calendar helper where representable.
RSS conversion remains separate until the system is verified.

Require nondecreasing UT both within and between batches. Forward jumps
between batches are allowed. Use the **full** UT span Δ for diagnostic
tolerances, including parent motion, even though the model uses the midpoint.

- Position tolerance in m is 100 for bodies or 10 for vessels, plus
  (relative speed + parent speed) × Δ. Use periapsis speed for bodies
  and measured local speed for craft.
- Velocity tolerance in m/s is 0.1 + (μ / r² + 1 m/s²) × Δ.
  For bodies use the periapsis and μ = (2π/period)² a³. For craft use
  the measured parent distance and parent GM. The extra term
  allows for parent acceleration. This is a diagnostic heuristic.
- Reject any Δ >1 s, position tolerance ≥50 km or velocity tolerance
  ≥100 m/s. Any failed vector comparison withholds the batch. These
  limits reject uncertain comparisons and cannot establish navigation
  accuracy. Paused measurements should be compared first.
- **Subsecond withholding is possible at 1×.** For example, Onrefni's
  a = 19,560,000,000 m, e = 0.0462 and Kcalbeloh GM ≈ 7.8641 × 10²⁰
  m³/s² imply about 210 km/s at periapsis. Even before including parent
  motion, (50,000 − 100) / 209,999.78 ≈ 0.2376 game seconds. A measured
  0.24 s bracket already exceeds the spatial cap. Return to 1×, reduce
  the group or compare a paused control if the listener keeps servicing
  reads. Stop escalation if withholding persists. Do not widen the limit.

## Verified release files

Downloaded the server ZIPs and JS tarballs independently from the official
[0.8.0](https://github.com/krpc/krpc/releases/tag/v0.8.0) and
[0.9.0](https://github.com/krpc/krpc/releases/tag/v0.9.0) releases.
SHA-256 matched the published digests. Both tarballs also matched the
npm SHA-512 integrity values in the [research lock](../../research/krpc/package-lock.json).

| File | SHA-256 |
| --- | --- |
| krpc-0.8.0.zip | `eb0ad5ce0d2007d0060f4812c633596d7d6e28205dcdd0892253f43b37ef55f1` |
| krpc-0.9.0.zip | `70c3b97466968a51a4d2f3d2b9f6abe9cf07a1c6e6711ec68f757683eb582858` |
| krpc-js-0.8.0.tgz | `5edb2ccf1b110232347e3b35d4426a512ec9735c548bd18fbd383f3b10ed5494` |
| krpc-js-0.9.0.tgz | `4d60ee69470c75175535f4722532868d44777519e6b17f5ab301a31e05d5c1b1` |

In PowerShell, define this helper once. It stages each verified ZIP outside
the checkout in a new temporary directory. The JS packages come from
`npm ci --ignore-scripts`.

```powershell
function Get-VerifiedKrpcGameData([ValidateSet('0.8.0','0.9.0')] [string]$Version) {
  $expected = @{
    '0.8.0' = 'eb0ad5ce0d2007d0060f4812c633596d7d6e28205dcdd0892253f43b37ef55f1'
    '0.9.0' = '70c3b97466968a51a4d2f3d2b9f6abe9cf07a1c6e6711ec68f757683eb582858'
  }
  $stage = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
  $zip = Join-Path $stage.FullName "krpc-$Version.zip"
  Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/krpc/krpc/releases/download/v$Version/krpc-$Version.zip" -OutFile $zip -ErrorAction Stop
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $expected[$Version]) { throw 'Unexpected release digest' }
  Expand-Archive -LiteralPath $zip -DestinationPath $stage.FullName -ErrorAction Stop
  return (Join-Path $stage.FullName 'GameData')
}
```

**Fresh Stock game installation only.** Stop on any error. Set the version and path to a fresh,
closed game. Keep just one ModuleManager (4.2.3 supplied). Seed a new
configuration before first launch. These keys come from the
[0.8.0 configuration](https://github.com/krpc/krpc/blob/v0.8.0/server/src/ConfigurationFile.cs)
and [0.9.0 settings](https://github.com/krpc/krpc/blob/v0.9.0/server/src/ConfigNodeSettings.cs).
Verify both switches in KSP. If prompted to use defaults, stop and fix the
configuration first. The [0.9.0 changes](https://github.com/krpc/krpc/blob/v0.9.0/server/CHANGELOG.md)
include a default HTTP server and startup behavior on save transitions.

```powershell
$version = '0.9.0'
$ksp = 'C:\KSP-Disposable-090'
if (!(Test-Path "$ksp\KSP_x64.exe") -or (Test-Path "$ksp\GameData\kRPC") -or
    (Test-Path "$ksp\GameData\ModuleManager*.dll")) { throw 'Check clean disposable KSP path' }
$gameData = Get-VerifiedKrpcGameData $version
Copy-Item "$gameData\*" "$ksp\GameData" -Recurse -ErrorAction Stop
$cfg = "$ksp\GameData\kRPC\PluginData\settings.cfg"
if (Test-Path $cfg) { throw 'Use a fresh disposable install' }
New-Item -ItemType Directory -Force (Split-Path $cfg) | Out-Null
@'
KRPCConfiguration
{
    autoStartServers = False
    autoAcceptConnections = False
}
'@ | Set-Content -Path $cfg -Encoding ascii
```

### Licensing

[Upstream licensing](https://github.com/krpc/krpc/blob/v0.9.0/LICENSE)
covers the JS client and stubs (© 2015–2026 kRPC Org, LGPL-3.0-or-later),
protocol schema (MIT), core (LGPL) and SpaceCenter (GPLv3). Keep the
[JS notice](https://github.com/krpc/krpc/blob/v0.9.0/client/js/LICENSE),
protobuf-es Apache-2.0 and BSD-3-Clause and Acorn 8.19.2 MIT notices.
esbuild 0.28.2 and TypeScript 6.0.3 are local tooling. This change
supplies source and build instructions. No DLLs, bundled client or
modified library are distributed. To relink locally replace the installed
SDK with a compatible modified package at the same path and restart
`npm run diagnostics` to rebuild from source. Before any distribution,
review all notices, include GPL and LGPL texts, supply corresponding
library source, modifications, linkable application code and build and
installation instructions. Preserve replacement and debugging rights,
including reverse engineering for modified-library debugging.

## Released-core fixture

Keep KSP and other local page servers closed. The automated scripts use
only HTTP 4179 and the simulator's WS 50011. Use Node 24, .NET SDK 10 and
Chromium. Install the root test dependencies from the repository root.
Then, with the [PowerShell helper](#verified-release-files) defined, run

```powershell
npm ci --ignore-scripts
npx playwright install chromium firefox
Set-Location research\krpc
npm ci --ignore-scripts
npm test
foreach ($p in 2,3) {
  $v = if ($p -eq 2) { '0.8.0' } else { '0.9.0' }
  $data = Get-VerifiedKrpcGameData $v
  $dest = New-Item -ItemType Directory -Force "fixture\lib\p$p"
  Copy-Item "$data\kRPC\KRPC.Core.dll","$data\kRPC\Google.Protobuf.dll" -Destination $dest.FullName -ErrorAction Stop
}
node direct/fixture/catalog.mjs
Push-Location direct/fixture
dotnet build Stock.csproj -p:Protocol=2 -o bin/p2
dotnet build Stock.csproj -p:Protocol=3 -o bin/p3
Pop-Location
node direct/fixture/check.mjs
node direct/fixture/security.mjs
node direct/fixture/catalog-scale.mjs
node direct/fixture/metadata-browser.mjs
node direct/fixture/metadata-browser.mjs --firefox
node direct/fixture/profiles.mjs
node direct/fixture/compatibility.mjs
node direct/fixture/time.mjs
node direct/fixture/hybrid.mjs
node direct/fixture/accuracy.mjs
node direct/fixture/benchmark.mjs --screen
node direct/fixture/benchmark.mjs --screen --target
node direct/fixture/benchmark.mjs --screen --target --advancing
node direct/fixture/interaction.mjs
node direct/fixture/interaction.mjs --p2 --quick --reverse
```

See [hybrid reproduction](PR14_KRPC_BENCHMARKS.md#repeat-the-hybrid-comparison)
for the matched archive, sampling measurements and input controls.
The browser scripts start and stop their own servers. The
[fixture](../../research/krpc/direct/fixture/Program.cs) uses real KRPC.Core,
Google.Protobuf and simulated SpaceCenter for both releases. It sets
the reported version explicitly and answers approvals in the harness.
Only the simulator can use automatic test responses. The service uses
frozen UT −0.25 s by default. It contains no Unity or game assemblies.
The generated body model and the named test craft are artificial. To inspect
it manually, run `dotnet bin/p3/Stock.dll --vessels 200` from
`research/krpc/direct/fixture` and `npm run diagnostics` from
`research/krpc` in another terminal. Choose 0.9.0. Use `bin/p2` and
0.8.0 together for protocol 2. Add `--profile opm+kcalbeloh:0.1:wh`
for the target. Stop both processes before the next test. The browser
packages belong to the root checkout, so install both engines there.

The first two screens freeze the simulator clock for throughput tests.
The third advances time at 1× in the combined system with 30 and 50
craft. Optional numeric arguments select inventory sizes. The interaction
script uses one coherent Stock craft at 1×, 5× and 100×. It runs both
engines in sequence by default. Choose `--chromium` or `--firefox` for one.
The default is P3 with 60 s per condition. `--p2` selects 0.8.0,
`--quick` takes four measured reads per condition and `--reverse`
reverses condition order. The scripts print synthetic aggregates only.

## Observation benchmarks

The table below is the historical Stock baseline. See the [new comparison](PR14_KRPC_BENCHMARKS.md) for the current provider.

The [complete matrix](PR14_KRPC_BENCHMARKS.md) gives timings, calls,
throughput, CPU and memory observations, warm-ups and measurement limits.
At 200 discovered craft the following burst results use the same workloads.
Every entry is **median / p95 milliseconds**.

| Group | 0.8.0 | 0.9.0 |
| --- | --- | --- |
| Background 50 | 379.0 / 408.8 | 307.0 / 388.7 |
| Detailed 10 | 441.1 / 501.4 | 444.0 / 565.8 |
| Coherent 10 | 441.7 / 545.0 | 398.1 / 441.7 |

Protocol 2 accepted 466/466 and protocol 3 accepted 465/465. One more
primary read completed in the final 0.8.0 mixed run. Peak outstanding RPCs
were 16. Both discovered 1,000 vessels in about 10.3 s (6,207 RPCs), rejected
1,001 without publishing a partial inventory, and progressed on both
channels in all tested mixed groups. There was no consistent speedup.
These are frozen-UT simulator measurements. They cannot establish game FPS,
the effect of compiler optimizations or safe warp factors.

At 50 tracked craft the two-second delay produced no observed freshness
gaps across four measured intervals on either release. Five seconds left
about 11 s uncovered and ten seconds left 30–31 s. Two seconds increases
load and cannot guarantee continuous display. Even accepted 50-vessel
detail bursts in the fixture showed expiry between results. Keep 2 s
as the experimental background default, reduce groups on slowdown and
accept deliberate gaps when selecting 5 or 10 s.

## Local verification and production impact

### Metadata correction from b4ed9a6

[Measurements and reproduction](PR14_KRPC_BENCHMARKS.md#service-catalog-correction)
use synthetic data only. The client and provider changes are confined to
the isolated path. No production activation, dependency, planning data,
configuration, CI or deployment changes.

| Local check | Result |
| --- | --- |
| Repository | `npm run lint`, `npm run build` (strict TypeScript and Vite) and `npm run test:deployment` passed. Deployment tests covered 61 Node and 25 Python cases. The first `npm test -- --maxWorkers=1` overlapped browser and fixture work. The [Signals replay](../../src/planning/signalTime.test.ts#L37) exceeded its 5 s limit (2,044/2,045 passed). The same command in isolation passed **2,045/2,045** in 96 files. No timeout or CI edits. |
| Isolated package | Strict TypeScript and 63/63 tests passed. Repeated on an archive of the implementation at `d45ee66` with `npm ci --ignore-scripts --offline` in `research/krpc`, without a root app installation. |
| [Schema and wire](../../research/krpc/direct/services.test.mjs) | Both packed and unpacked scenes, message lists, opaque bytes, nested P3 mod strings, empty elements at the field cap, invalid UTF-8, lengths, enum values, wire types, depth, bytes, services, members, result count and malformed declarations. Rejected catalogs never enable reads. |
| [Browser reports](../../research/krpc/direct/fixture/metadata-browser.mjs) | 6/6 scenarios each on Chromium 156.0.8078.79 and Firefox ESR 153.8.0, Debian 13. Both protocols rejected service 65 and a wrong UT type after only one RPC, with no inventory or observations. Checked UI, real clipboard readback, clearing, explicit reconnect, successful large inventory and disconnect. Chromium also counted worker teardown. |
| [Released cores](#released-core-fixture) | Both stock fixture builds passed with zero warnings. On each release, inventory, scheduling, storage, teardown, seven security scenarios, all ten effective profiles, 893/894/1,000 vessels, six compatibility cases and nine advancing-time cases passed. At 100× the guard withheld all four Stock samples per protocol, recovered after the injected stall and withheld the 0.24 s uncertain case. Reversal and reflected axes disconnected. |
| [Hybrid controls](PR14_KRPC_BENCHMARKS.md#focused-hybrid-regression) | Both protocols passed clock motion, scope, mirrored frame, wrong profile, lifecycle, expiry and privacy checks. All 24 measured 1× samples accepted with unchanged call counts. All 20 five-date accuracy summaries matched the previous run byte for byte, including 3,300 obstruction comparisons with zero unknowns. |
| Production browser | 20/20 focused Chromium desktop and mobile cases passed using the built app and generated headers. Used the same one-worker 120 s local CLI and filter [documented below](#reproduction-failures-and-limits-in-this-refinement). The earlier four development-only Emotion console failures remain historical. No repeat of development mode or the full browser suite in this round. |
| Production manifest | Built both trees with the same toolchain. 166/166 files identical by path, size and SHA-256 (4,249,483 bytes), including 14 JS assets (1,404,427 bytes). No kRPC, telemetry, worker entry, local endpoint or WebSocket markers in production JS. Unchanged CSP `connect-src 'self'`, `worker-src 'none'`. |

The SHA-256 of `dist/_headers` was
`dd18e1068635f837c0e9cbb62897e1c39bca82e2c7f444b5a295b32aae128ca5`.
An initial `npm ls` in the archive misclassified symlinked dependencies.
The two locked production graphs (`npm ls --package-lock-only --omit=dev --all --json`)
and the actual installed production tree (`npm ls --omit=dev --all --json`
in the checkout) matched byte for byte. Neither SDK nor the protobuf
package was in that graph. Vite retained its large-chunk advisory.

**Test setup and reruns.** The first boundary tests needed typed byte
arrays and the length reader needed the public input buffer. The large
P2 scanner exceeded the ordinary 20 s fixture startup deadline. Only
the new generated fixture allows 90 s for pre-listener initialization.
Client timeouts, thresholds and ordinary fixture deadlines are unchanged.
The initial Chromium test looked for a summary in the wrong element.
The corrected check reads the inventory panel and fixture counters.
Firefox BiDi exposed the browser's automatic local favicon request
blocked by `default-src 'none'`. The test reports that precise denial
separately. No CSP relaxation or clipboard substitution. Firefox used
the shared trial via Puppeteer Core 26.3.0 and WebDriver BiDi, with a
fresh temporary profile and keyboard paste. Chromium used Playwright.
Firefox also emitted browser-internal remote settings/backup diagnostics
and an interrupted shutdown warning on an earlier failed run.

The [Windows handoff](#first-disposable-game-check-on-windows) was
syntax-checked with PowerShell 7.6.9 on Linux (five examples). All 19
earlier Windows measurement rows and 31 gallery images were preserved.
There was no KSP, Windows, private-response or hosted validation.

### Hybrid refinement from 22d236d

The [paired archive](PR14_KRPC_BENCHMARKS.md#hybrid-comparison)
pins `22d236dedee981239f9fc9de2182bcc7f4b45266`. Compare the previous
series below separately. All new runs used generated data and local
browsers. The real Stock series above is unchanged.

| Local step | Outcome |
| --- | --- |
| Root lint and production | `npm run lint` and `npm run build` passed, including strict `tsc -b`. The usual Vite chunk-size warning remains. |
| Root tests | `npm test -- --maxWorkers=1` passed 2,045 tests in 96 files. The focused set passed 64/64 under `src/telemetry`. |
| Deployment | `npm run test:deployment` passed 61 Node and 25 Python cases. |
| Local package | `npm test` in `research/krpc` passed strict TypeScript and 55/55 tests. Repeated successfully on the archived source with only the local lockfile installation (`npm ci --ignore-scripts --offline`), no root app install and no .NET on PATH. |
| Released cores | Both SDK 10.0.405 builds passed without warnings or errors. P2 and P3 passed `check`, `security`, `profiles`, `compatibility` and `time` on the released cores. All ten profiles and the 893/894/1,000 boundary checks passed per version. Tests cover pre-vessel mismatch denial, transport, permission, origin, cancellation, recovery, skew and reversal. |
| [Hybrid diagnostics](../../research/krpc/direct/fixture/hybrid.mjs) | Both versions passed the clock-only movement trace, Path/System, manual and follow dates, 0.24 s control, reflected frame, wrong distance, preset restrictions, copy checks, selection during a read, empty storage, reconnect, pagehide and freeze. Independent numerical output reproduced byte for byte. |
| [Fresh measurements](PR14_KRPC_BENCHMARKS.md#hybrid-comparison) | 200 benchmark runs with 132 discovery records plus 104 input and control records, 20 geometry records and six cache workloads. The 1× fleet series accepted 24/24 scoped ten-craft brackets against 0/24 full controls. Independent numerical checks agreed on all 3,300 blockage classifications. No in-game orientation or latency inference. |
| Focused desktop and mobile planner | Production assets with generated CSP passed the 20-case comparison plus six additional Signals camera, workspace and competing Timeline edit checks. Development passed 16/20 here and on the reviewed archive. |
| [Synthetic gallery](../assets/krpc-review/README.md#hybrid-workflow) and [handoff](#first-disposable-game-check-on-windows) | All 31 synthetic PNGs and all 19 supplied Windows measurement rows verified. Seven PowerShell examples parsed on PowerShell 7.6.9 on Linux. No Windows game commands were executed. |

The isolated model and existing authored-plan checks include relay 2
at Jool at UT 1,650,000, 32.89% and 6.06 kB/s. The planner references
remain Kerbin–Duna 31.724 Gm / 76.19%, 0% Kerbol blockage, Kerbalism
370.64 kB/s and the 17/45 Gm orbital relay examples.

A fresh production build of each tree matched by relative path, byte
count and SHA-256 for **166/166 files** (4,249,483 bytes) including
**14/14 JS assets** (1,404,427 bytes). The generated headers matched
(`worker-src 'none'`, `connect-src 'self'`). The production JS scan
found no local endpoints, WebSocket, worker entry, kRPC or telemetry
markers. No dependency, lockfile, public asset, route, deployment,
CI, storage, sharing, planning or existing calculation code changed.
The local page now includes dated orbital geometry, path sampling and
radio calculations. Each worker still contains only its matching SDK.
The following local-only bytes / gzip bytes use the existing esbuild
entries, literal connection targets, no minification and Node gzip.

| Isolated JS | Old fixture | Hybrid fixture | Old game | Hybrid game |
| --- | ---: | ---: | ---: | ---: |
| Page | 59,570 / 17,060 | 203,212 / 54,971 | 59,520 / 17,056 | 203,163 / 54,961 |
| P2 worker | 800,639 / 171,023 | 811,489 / 173,909 | 800,643 / 171,023 | 811,493 / 173,910 |
| P3 worker | 825,325 / 176,597 | 836,175 / 179,534 | 825,329 / 176,597 | 836,179 / 179,535 |

#### Reproduction, failures and limits in this refinement

- The first root run with two workers overlapped browser and fixture
  work. The OPM and RSS direct-path cases at
  [line 66](../../src/components/directTransferGeometry.test.ts#L66) and [line 83](../../src/components/directTransferGeometry.test.ts#L83)
  hit 5 s timeouts. An isolated one-worker rerun passed the then-current
  2,044 tests. The final suite includes the additional Jool control.
  No test threshold changed.
- During development an old wire test passed the previous budget argument.
  Updating the test to use the verified request exposed a duplicate test
  binding. The first hybrid page test also timed out selecting a hidden
  View control. Fixed the test inputs and made View available before Start.
  Reran the affected tests with their existing assertions.
- The first Firefox ESR input run logged script termination in
  `shutdown` when the driver closed disconnected tabs. A repeat checked
  the disconnected state, re-enabled Connect, hidden controls and empty
  vector/marker fields before close. All 64 measured reads passed again,
  but three warnings remained on entering the redundant handler. Binding
  listeners to the explicit connection and aborting them on disconnect
  removed the diagnostic warning on the next repeat (64/64). The
  temporary browser profile still logged an internal Firefox
  `BackupService.sys.mjs` path error. This was separate from the page.
  Chromium also passed 64/64 on the repeat. Reconnect after hiding or
  freezing requires a new manual action. Neither this fix nor these
  repeats resolve the reported Windows input effect.
- The first development launch on the new tree found an obsolete Vite
  command lock for an exited process. No test ran in that attempt. Saved
  the stale record outside the checkout and retried unchanged. The
  [installation draft](../../e2e/kcalbeloh-settings.spec.ts#L112) and
  [disabled wormholes](../../e2e/kcalbeloh-settings.spec.ts#L156) cases
  failed the no-console-errors assertion on desktop and mobile in both
  development builds. Emotion warns about the existing
  [`:first-child` selector](../../src/workspaces/Mission.tsx#L307).
  All four passed against locally served production files with the
  generated global headers. No console filtering, assertion change,
  public style edit or CI change. The same one-worker 120 s local CLI
  limit was used for every run. To reproduce the development comparison
  on either revision, install the pinned root dependencies and run

  ```bash
  npm run test:e2e -- --workers=1 --timeout=120000 \
    e2e/telemetry-isolation.spec.ts e2e/orbital-relays.spec.ts e2e/signals-workspace.spec.ts e2e/kcalbeloh-settings.spec.ts \
    -g 'keeps installation changes|retains disabled wormholes|offline Signals|historical phase|positioned relay|reopens and shares|places a precise|creates and edits independent|shows actual blockage|selects a usable relay chain'
  ```
- No KSP installation, save, Windows, physical mouse, actual mod stack,
  Safari, real browser origin/revocation or public HTTPS test was used.
  The previous [interaction series](#windows-interaction-series-aj) remains
  unresolved. Historical long runs were preserved separately. The new
  comparison uses the [specified matrix](PR14_KRPC_BENCHMARKS.md#matched-method).
  The full unfiltered browser suite was outside this focused selection.
  Hosted checks, Actions results, Cloudflare builds and previews are
  unreviewed. Production remains v1.3.0 and PR 15 stays deferred.

### Previous comparison through 22d236d

Tested locally from the feature head at `4db8be8` through the reviewed
[provider revision](https://github.com/AntonioToni/ksp-deltav/commit/830ff9ba1e24469e244334328bb30ca29253c109).
The [profile table](PR14_KRPC_SYSTEMS.md#coverage) and
[benchmark record](PR14_KRPC_BENCHMARKS.md) separate released-core
fixtures, quantized clocks, browser tests and earlier Stock flights.
The local simulator uses generated data only.

| Local step | Outcome |
| --- | --- |
| `npm run lint` and `npm run build` | Passed. Strict `tsc -b` and Vite completed. The existing Vite chunk-size warning appeared in both builds. |
| `npm test -- --maxWorkers=2` | 2,041 tests in 95 files passed with repository timeouts. |
| `npm run test:deployment` | 61 Node and 25 Python tests passed. |
| `npm test` under `research/krpc` | Strict TypeScript and 48 tests passed. A separate clean archive with only the research dependencies installed from the lockfile, no root packages and no .NET on PATH also passed all 48. The focused root telemetry run passed all 60 tests. |
| P2 and P3 simulator builds | Both built with zero warnings and errors. The generated numerical catalog comes from release facts. |
| [Profile checks](../../research/krpc/direct/fixture/profiles.mjs) | Both cores passed all ten profiles and the 893, 894 and 1,000 craft controls. Those controls used 6,206, 5,318 and 5,848 calls. Loaded, packed and full situation checks still worked in a subsequent three-craft coherent read. |
| [Failure and recovery](../../research/krpc/direct/fixture/compatibility.mjs) | Both cores rejected a changed epoch, inconsistent scale and period, unknown alias and incomplete wormhole pair with zero vessel requests. Copy, reset, keyboard operation and the 320 px layout passed. A label with HTML stayed plain text and out of the copied benchmark. |
| [Guard checks](../../research/krpc/direct/fixture/security.mjs) | Both protocol mismatches, wrong version, denial, wrong origin, manual approval, fixed skew, stale removal, loss and recovery passed. Process suspension exercised budget rejection, recovery and hard timeout. Corrupted service, receiver, argument and wire examples run in memory only. |
| [Diagnostic UI](../../research/krpc/direct/fixture/check.mjs) | Both protocols passed inventory, duplicate names, mixed groups, orbit display, clipboard, teardown and empty storage checks. See [desktop and phone screenshots](../assets/krpc-review/README.md). |
| [Moving simulator](../../research/krpc/direct/fixture/time.mjs) | Both protocols passed 1×/5×/100× screens, a stalled closing clock with recovery, reversal, orbits around Efil at both distances, a reflected velocity and a forced 0.24 s rejection. |
| [Browser interaction](PR14_KRPC_BENCHMARKS.md#interaction-and-rendering) | Chromium and Firefox ESR completed 24 P3 conditions of 60 s each plus 24 short P2 cross-checks. All 937 P3 reads at 1× and 5× were accepted. At 100× only 55/469 were accepted. Both engines had substantial skew even when stationary. |
| Desktop and mobile Chromium | 20/20 passed against the local production files with generated CSP. In development 16/20 passed. Four settings checks also fail on the starting revision. Details below. |
| Windows instructions | Seven examples parsed with PowerShell 7.6.9 on Linux. Checked only the pre-launch root and switch assertions against nine synthetic settings files. The Windows copy, plugin installation and game commands were not run. All 19 supplied measurement rows matched the tables above. |

Offline checks retained Kerbin–Duna 31.724 Gm / 76.19%, 0% signal when blocked,
370.64 kB/s, 17/45 Gm propagation and Jool relay 2 at UT 1,650,000
with 32.89% and 6.06 kB/s.

Compared a separate production build of
`4db8be8` with the revised build by relative path, byte size and SHA-256.
All 166 output files matched (4,249,483 bytes), including all 14 JavaScript
assets (1,404,427 bytes). The header file also matched, including
`worker-src 'none'` and `connect-src 'self'`. The production JavaScript
scan found no telemetry, kRPC, WebSocket, worker entry or local endpoint
markers. Package manifests, locks, hosted routes, CI, deployment config,
public assets, offline data, planner state and calculators are unchanged.

Isolated JS sizes are bytes / gzip bytes, from in-memory esbuild with
the same entries and target constants and Node gzip defaults. The
diagnostic page gained compatibility and timing displays. Each worker
now imports the numerical references directly, avoiding the wider
planner catalog. The page has neither SDK connection implementation.
Each worker bundles only its matching implementation.

| Isolated JS | Starting fixture | Revised fixture | Starting game | Revised game |
| --- | ---: | ---: | ---: | ---: |
| Page | 43,481 / 12,204 | 59,570 / 17,060 | 43,428 / 12,193 | 59,520 / 17,056 |
| P2 worker | 894,442 / 194,143 | 800,639 / 171,023 | 894,446 / 194,141 | 800,643 / 171,023 |
| P3 worker | 919,285 / 199,860 | 825,325 / 176,597 | 919,289 / 199,859 | 825,329 / 176,597 |

#### Failures, retries and limits

- During development an automatic-recognition mock omitted a vessel
  parent. A browser assertion looked in the old statistics section after
  the profile moved. One protocol 3 metadata test tried to mutate a flat
  procedure instead of the class method. Corrected the inputs and selectors
  and reran the affected suites. No compatibility or safety limit changed.
- The initial .NET setup encountered a non-writable home for NuGet state.
  Using a local build home fixed it. The Module Manager ZIP fetch returned
  HTTP 403. The [source review](PR14_KRPC_SYSTEMS.md#release-audit)
  records the independently available DLL.
- Focused Chromium used one worker with a local CLI timeout of 120 s
  per case in place of the 30 s default, including the first run. No
  assertion timeout changed. The 16 checks for isolation, orbital editing,
  persistence, sharing, routing, historical Signals and blockage passed
  in development. On desktop and mobile, both
  [settings cases](../../e2e/kcalbeloh-settings.spec.ts#L112) failed the
  no-console-errors assertion. Emotion warned about the
  [existing `:first-child` selector](../../src/workspaces/Mission.tsx#L307)
  during development. All four failed identically on `4db8be8`.
  Ran the same 20 tests unchanged against locally served `dist` with
  the generated global headers, including the CSP. All passed. No public
  style, test assertion or CI setting was changed.
- Playwright's Firefox downloads returned HTTP 403, including on retry.
  A direct Firefox ESR launch in the Linux workspace sandbox failed to
  create its child processes. A separate Chromium driver probe failed at
  sandbox startup. Chromium tests used the repository's Playwright launcher.
  Two Firefox command sessions ended before the test began. After
  launching just the extracted Debian Firefox ESR outside the sandbox
  with a temporary profile, a workspace-only Puppeteer Core driver
  ran the repository's synthetic scenario over loopback WebDriver BiDi.
  No package was added to the checkout. All conditions completed.
- The Firefox terminal logged six WebDriver `Realm.sys.mjs` errors
  at line 184 during the timed trials. The driver also reported a
  page error on navigation. Separate controls with an empty page,
  disconnected diagnostics and short runs on both protocols isolated
  a CSP event on the diagnostics page even before connection. In
  seven instrumented navigations (idle plus three cases per version),
  the only policy event was **`img-src` for the automatic
  `/favicon.ico` request**, blocked by `default-src 'none'`. No page
  script error or unhandled promise rejection was observed in the
  controls. Keep the policy intact. Investigate any worker, script
  or connection violation independently.
- Those Firefox controls also verified both 50-craft target inventories
  at 1,148 calls, 25-row paging, disconnect and 320 px layouts. A
  shifted epoch and an unknown alias on each protocol produced bounded
  reports, no clock and zero vessel requests. Clearing each report
  removed its text. These additional controls are excluded from the
  timed results. The temporary browsers, cores and local page servers
  exited and their loopback ports were closed.
- A workspace interruption broke the command session during the
  security run. Repeated the security, profile and UI scripts on the
  verified checkout and confirmed successful exits. The separate older
  feasibility fixture passed the denial-only test. Its successful path
  sends a counter write and sets up streams, so it was excluded from
  this read-only exercise.
- No real game, save, Windows hardware, modded flight, in-game axis
  validation, sustained KSP load, Safari or hosted browser origin was
  tested. The full planner browser matrix was outside this focused run.
  No CI configuration was changed. GitHub checks, Actions results and
  Cloudflare builds and previews were left unreviewed.

### Prior revision at `4db8be8`

Codex tested both released cores on Linux with Chromium 156.0.8078.79.
[UI checks](../../research/krpc/direct/fixture/check.mjs) cover keyboard
entry, version selection, paging, independent selections, duplicate names,
loaded and unloaded vessels, inclinations, mixed results, clipboard privacy,
empty browser storage and worker teardown. Desktop, 390 px and 320 px
views are in the [screenshot index](../assets/krpc-review/README.md).
[Security tests](../../research/krpc/direct/fixture/security.mjs) cover
both handshake mismatches, unsupported versions, blocked origins, refusal,
manual approval, stale removal, skew and recovery after interruption.
Linux process suspension also exercised a soft budget rejection, fresh
recovery and hard timeout. The [wire tests](../../research/krpc/direct/fixture/wire-check.mjs)
use real handshake and catalog responses. Altered signatures, member
redirection, bad handles, excessive messages, concurrency and disallowed
RPCs are tested in memory. No mutation test is sent to a listener.

- Root `npm run lint`, `npm run build` (strict `tsc -b` and Vite),
  `npm run test:deployment` (61 Node and 25 Python) and
  `npm test -- --maxWorkers=2` (2,035 tests in 95 files) passed.
  Four Vitest cases hit five-second timeouts during a concurrent build.
  The full repeat passed on its own with unchanged timeouts.
  The existing Vite chunk-size warning remains. The research package
  passed strict TypeScript and 27 tests after clean installation.
- Planner references include Stock Kerbin–Duna 31.724 Gm / 76.19%,
  blocked Kerbol 0%, Kerbalism 370.64 kB/s, 17 and 45 Gm propagation
  and Relay 2 at Jool UT 1,650,000 with 32.89% and 6.06 kB/s across
  both reviewed windows. Storage and session tests cover plan isolation,
  transitions, stale reads, supersession, prioritization and no overlapping
  batches.
- Focused Chromium planner checks passed on desktop and mobile for
  offline isolation, orbital editing, constellation precision and sharing,
  plus desktop checks for routing and historical results. Three desktop
  cases initially hit the 30 s limit. The repeat used a 120 s local CLI
  timeout on both layouts. Repository timeouts and CI were unchanged.
- Compared the same production build at `20dfe84` and the refinement.
  All 14 JavaScript assets matched by filename and SHA-256, totaling
  1,404,427 bytes in each build. No direct worker, kRPC, telemetry,
  WebSocket or test port markers were found in production JS. No root
  package, lock, CSP, CI or deployment changes. Hosted checks are left
  for maintainer review.

The isolated in-memory esbuild output below gives **bytes / gzip bytes**
using Node gzip defaults. The game and fixture builds have distinct target
constants. Only the chosen worker loads. Inspection of esbuild inputs
found one SDK connection implementation per worker and none on the page.

| Local JS | Earlier fixture | Refined fixture | Refined game |
| --- | --- | --- | --- |
| Page | 34,034 / 9,568 | 43,481 / 12,204 | 43,428 / 12,193 |
| Protocol 2 worker | 877,152 / 188,014 | 894,442 / 194,143 | 894,446 / 194,141 |
| Protocol 3 worker | — | 919,285 / 199,860 | 919,289 / 199,859 |

## Maintainer gates

The [December 29 pause and checklist](PR14_KRPC_MODDED_REAL_GAME.md#resume-at-test-13b)
sets the next action. The table below describes broader release evidence.
Use the existing inventory, scoped performance and pause/resume results.

Keep a private local table per test run. Record browser and version,
fixture/game, count bucket, mode, action, acceptance or error category,
duration, calls, age, UT **span**, maximum position and velocity residuals
and limits, frame-time change and cleanup outcome. Use the on-screen
measurements before disconnect. Omit vessel names, handles, absolute UT,
coordinates, save data, payloads and identifiers. There is no upload or
automatic history.

| Follow-up | Required evidence |
| --- | --- |
| Identity | Load another save with later UT, revert and restart. Try rename, destruction, duplicate names, docking, undocking, packed/unpacked, unloaded craft, changing active vessel and SOI crossings. Confirm rejection or fresh verified selection. |
| Compatibility | Test Stock across epochs and compare Kerbin, Mun, Minmus and a Mun craft independently. Check signed motion against an external reference in the measured target. Rescaled, RSS, altered or custom systems remain negative controls. Investigate discrepancies before changing any tolerance. |
| Lifecycle | Repeat disconnect during approval/discovery/reads, listener loss, slow server, reload, minimize, sleep and resume. Verify disappearance on stale data, no silent reconnect, no accumulating clients, workers, timers or selection history. |
| Performance | Use the [mixed and sustained results](PR14_KRPC_MODDED_REAL_GAME.md#maximum-mixed-workload) for the tested scope. Target resource measurements, reconnect behavior and supported-browser comparisons where evidence is missing. |
| Browser and release | Verify Windows browsers, fixture-only trusted local HTTPS, permission denial and revocation, then Safari where available. Any public HTTPS experiment needs separate approval, a dedicated isolated test origin, fixed worker and exact loopback connect policy and synthetic data first. Existing hosted policies remain in force. |

**Before PR 15** review the measured inventory, timing, orbital
residuals and selected-group load alongside the remaining checks for
one-time permission, refusal and revocation, independent signed axes,
session transitions, loss and supported browsers. Resolve failed or
inconclusive checks before using any diagnostic vector in Signals. Future consumers must read fresh verified
observations through the same owner, preserve provenance and uncertainty,
and leave manual campaign time, hypothetical inspection and authored
orbits separate. Public activation and live countdowns remain gated
independently. No automatic import, antenna sync or relay creation.

### Browser, mod and PR 15 handoff

The [earlier browser matrix](../research/KRPC_DIRECT_FEASIBILITY.md)
used local HTTP and trusted local HTTPS with the older synthetic probe.
The earlier dual-version run covered local HTTP in Linux Chromium. Repeat
on Windows Chrome, Edge and Firefox, then macOS Safari where available.
A trusted HTTPS loopback page is a distinct origin. Public HTTPS to local
WS can face mixed-content, local network permissions and CSP restrictions.
No public origin is enabled or proven viable here.

Keep Stock verification even when only non-planetary mods are installed.
Use matched Stock controls where needed to isolate service or identity changes.
For extensions, fail closed on any unverifiable system or mismatched expectation.
Require separate reference catalogs, hierarchy and root, scale, gravity,
epoch/calendar, orientation and signed motion checks for each supported
combination before considering live data. Offline pack support provides
no live evidence. Verify Kerbalism and other radio mods independently for
antenna state, routing and rates. There are no live radio calculations here.

Future map consumers must distinguish temporary gaps at warp from a lost
session. Hide unavailable markers and calculations even if still connected.
Use only a fresh coherent group for analysis. On loss clear all readings
and require manual rediscovery. Inventory, tracked craft, detailed selection
and analysis remain separate. The current caps are experimental and require
review with sustained game evidence before any increase.
