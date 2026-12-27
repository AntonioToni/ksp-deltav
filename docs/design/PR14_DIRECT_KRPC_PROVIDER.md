# PR 14 · Direct kRPC provider and validation

Related to [#93](https://github.com/AntonioToni/ksp-deltav/issues/93),
[#112](https://github.com/AntonioToni/ksp-deltav/issues/112) and
[#90](https://github.com/AntonioToni/ksp-deltav/issues/90).

**Local diagnostics only.** PR 15 remains deferred. The maintainer verified a
small Stock save using 0.8.0 on the earlier branch. Both refined paths ran
against released server cores with simulated vessels. Real KSP on 0.9.0,
exact origins in game on both versions, independent signed spatial checks
and sustained workload tests remain open.

[Windows checklist](#first-disposable-game-check-on-windows) ·
[Game evidence](#maintainer-reported-stock-flight-results) ·
[Matched synthetic measurements](PR14_KRPC_BENCHMARKS.md) ·
[Synthetic screenshots](../assets/krpc-review/README.md) ·
[Earlier PR 14 record](https://github.com/AntonioToni/ksp-deltav/blob/20dfe84d111cc5e37a2559ddb97175ecfda8b173/docs/design/PR14_DIRECT_KRPC_PROVIDER.md)

[Option D in #116](https://github.com/AntonioToni/ksp-deltav/pull/116)
accepts a specific limitation. **The planner requests telemetry only.
kRPC grants an approved client the ability to issue game commands too.**
Use a trusted checkout, disposable game and one-time approval. No server
role enforces the planner's procedure restrictions.

## First disposable-game check on Windows

Use PowerShell with Node 24 LTS and Git. The game path requires no .NET SDK.
Use one fresh checkout for both versions.

```powershell
git clone --branch feature/v2-direct-krpc-provider --single-branch https://github.com/AntonioToni/ksp-deltav.git krpc-review
Set-Location krpc-review\research\krpc
git rev-parse HEAD
npm ci --ignore-scripts
npm test
```

1. **Prepare the game.** Start with a separate clean Stock KSP 1.12.5
   copy and disposable save per release. Follow [archive verification and
   installation](#verified-release-files) for a fresh install. Keep any
   existing 0.8.0 setup separate. To upgrade, disconnect, stop all listeners,
   close KSP and repeat with a clean copy for 0.9.0. Use only its own
   GameData files. No client archive goes in KSP. Both clients are pinned
   locally. Switch using the selector without downgrading the game.
2. **Check the settings before connecting.** In 0.8.0 use the advanced
   settings. In 0.9.0 use the revised Settings window and server editor.
   Disable auto-start and auto-accept. Verify no clients or listeners are
   active. Check all entries, including TCP 50000 and HTTP (50002 by
   default on 0.9.0). Stop immediately if defaults have started services.
   In windowed flight use only **Protobuf over WebSockets** on
   **127.0.0.1:50001**. For normal testing replace the entire Origins field
   with `http://127.0.0.1:4179` (no trailing slash). Save, reopen and
   verify. Restart that listener after each change.
3. **Launch the diagnostics** from `research\krpc`.

   ```powershell
   npm run diagnostics -- --game
   ```

   In another terminal check socket owners and all listening ports for KSP.

   ```powershell
   $game = Get-Process KSP_x64 -ErrorAction Stop
   Get-NetTCPConnection -State Listen | Where-Object {
     $_.OwningProcess -in $game.Id -or $_.LocalPort -in 4179,4180,50000,50001,50002,50003,50011
   } | Select-Object LocalAddress,LocalPort,OwningProcess,@{n='ProcessName';e={(Get-Process -Id $_.OwningProcess).ProcessName}}
   ```

   Expect only your Node process on 127.0.0.1:4179 and KSP on
   127.0.0.1:50001 for this test. Investigate extra listeners before
   proceeding. Close untrusted tabs. Open <http://127.0.0.1:4179/> and
   keep the page visible. Verify **Disposable game**, `ws://127.0.0.1:50001/`
   and select **0.9.0 · Protocol 3** or **0.8.0 · Protocol 2** to match KSP.
   No prompt or client should appear yet.
4. **Test refusal and consent on each release.** With no connected client
   or service on 4180, temporarily allow only `https://127.0.0.1:4180`.
   Restart the listener and click **Connect** from the HTTP page. Expect
   refusal before any game prompt, no inventory and no retry. A generic
   socket error alone is inconclusive. Confirm a denied upgrade (403
   where visible), then restore the single exact HTTP origin and restart.
   Deny the next expected approval in KSP. Check that the page clears and
   remains disconnected. Click **Connect** again and allow the immediately
   expected **KSP Mission Planner** request once within 20 s. Reject any
   other request. Never select persistent Allow. Record browser permission
   prompts separately.
5. **Verify discovery.** Check verified server/protocol, 17 Stock bodies,
   Sun/Kerbol root, eligible vessels, calls and inventory time. Time to
   connect includes manual approval. Verify idle inventory before starting
   a run. A mismatch ends the session. Check the installed files and choose
   the matching version before an explicit new attempt.
6. **Repeat the [game baseline](#maintainer-reported-stock-flight-results)**
   on 0.9.0 and spot-check the refined 0.8.0 path. Use 60 s runs in UT,
   Stock bodies, detailed, coherent and background modes, then mixed.
   Check the Kerbin and inclined Minmus references and all three identical
   names across loaded and unloaded craft. Verify independent selection and
   tracking. Open the advanced vectors for [signed checks](#independent-spatial-checks).
   Copy the aggregate summary after each run and before changing mode.
7. **Exercise transitions using KSP controls.** Try 1×, 5× and 100×, return
   to 1× and pause/resume. Watch for rejected reads versus loss. Switch
   vessels without retargeting the selection. Quickload an earlier save,
   leave flight and interrupt the listener in separate trials. Check that
   stale positions disappear, invalidated sessions clear and no reconnect
   occurs. Return to flight and reconnect manually after each loss.
8. **Revoke and clean up.** Revoke an active client in KSP, check loss,
   then test **Disconnect** on a fresh session. Verify no clients remain.
   Stop the listener, remove the test origin, revoke any browser permission
   and stop Node with Ctrl+C. Recheck ports. Changing an origin alone can
   leave an established socket open.

### Why the exact origin matters

In [0.8.0](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Server/AllowedOrigins.cs)
and [0.9.0](https://github.com/krpc/krpc/blob/v0.9.0/core/src/Server/AllowedOrigins.cs)
the setting `localhost` admits HTTP and HTTPS pages on **any port** at
`localhost`, `127.0.0.1` or `[::1]`. “Local clients only” does not pin the
page origin. A specific origin matches the canonical scheme, host and port.
The server rejects forbidden browser origins before approval. A native
client can omit Origin. Neither the handshake nor the client name authenticates
a local process. Code running at the trusted origin inherits its access.

The maintainer screenshots showed **Origins: localhost** and **Local clients
only**. Exact-origin enforcement in KSP is **unverified**. The positive
and negative tests passed on both released cores in Chromium. No wildcard,
LAN, port forwarding, tunnel, certificate override or disabled browser
protection is an acceptable test configuration.

### Disposable-game performance progression

After the functional checks, use an existing disposable mature save if
available. There is no need to launch hundreds of satellites. Keep scene,
active vessel, camera, graphics, warp, browser and foreground arrangement
fixed. Match save and KSP version where possible. Record hardware, exact
builds and enabled mods. Warm up each condition, repeat three 60 s runs,
then extend promising groups to sustained gameplay. Bracket each comparison
group with **disconnected** controls.

1. Compare idle connected inventory to the controls. Try 1, 3, 5 and 10
   detailed vessels in order and small coherent groups within the same cap.
2. Try 10, 25 and 50 background vessels, comparing 2, 5 and 10 s delays.
   Mix 1 + 10, 3 + 3 and then 5 + 50 only while stable. Repeat with larger
   inventories when available. Stop on unexpected approvals, identity or
   frame discrepancies. Reduce demand on stutter, rejection or freshness gaps.
3. Record average FPS and frame-time percentiles or 1% lows, KSP, browser
   and worker CPU and memory where measurable, responsiveness, calls,
   interval, latency, age, UT span, rejections by cause, incomplete runs and
   time without fresh observations. Compare local controls before proposing
   provisional limits. There is no universal FPS threshold.

## Maintainer-reported Stock flight results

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

### Orbital regression references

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

### Independent spatial checks

Codex [recomputed circular speeds](../../research/krpc/direct/diagnostics.test.mjs)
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
fixture shares the planner's body catalog and solver. It cannot certify
the handedness of KSP's actual frames.

In KSP, pause at two or more independently known phases. Compare
coordinates with configured elements, epoch and prograde direction.
For a circular prograde 30° orbit with ascending node on +X, expect
velocity toward +Y and north there, then opposite signs at the descending node. Check both
sides of Minmus's plane and the direction of phase advance. Compare
Kerbin, Mun and Minmus distances and component signs. Add Mun's measured
root position and velocity separately to its craft's local vectors and
compare with the independent root reads. A reflection can preserve norms
and distances. Investigate sign or epoch discrepancies before using any
frame in Signals.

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
| Complete inventory | 1,000 vessels | 1,000 | 207 + 6 per vessel, max 6,207 |
| UT | 0 vessels | 0 | 7 |
| Bodies | 17 Stock bodies | 17 | 46 |
| Background positions | 50 vessels | 200 | 14 + 4 per tracked vessel |
| Detailed | 10 vessels | 50 | 46 + 19 per selected vessel |
| Coherent analysis check | 10 vessels | 25 | Same as detailed, one group |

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
  bodies, ordered identities, parent checks, velocities and bounded
  residuals in **one** compatible frame and bracket. No stitching across
  reads or treating ordinary details or markers as a coherent group.
  Frame validation remains diagnostic pending signed flight checks.
- The [scheduler](../../src/telemetry/schedule.ts) waits from completion,
  one second for primary work and 2 (default), 5 or 10 seconds for tracking.
  One timer, one batch, at most 16 RPCs outstanding and no catch-up queue.
  Primary wins when both are due. An already running background batch can
  delay a scheduled primary read by its remaining duration. New foreground
  intent cancels superseded work at chunk boundaries. Drain pending calls
  and check closing axes, time and flight before dispatching again.
- At 2.5 seconds, drop the batch at the next checkpoint. Reject excessive
  spatial uncertainty even below this duration. Keep the connection only
  if the session and closing checks still pass. Six seconds without a
  response ends the connection. Each slot expires independently at 3 s
  from request start. Longer intervals deliberately leave gaps. No
  extrapolation or reuse after rejection. A lost session clears both.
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
  a single allowed socket in the page and worker CSP. HTTP uses port
  4179, trusted HTTPS 4180. Game uses 50001, fixture 50011. Each accepts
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
8,192 procedures and 16 concurrent single-call requests. Dispatch requires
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
| SpaceCenter | `CelestialBody_get_EquatorialRadius` | Double m, Stock size check |
| SpaceCenter | `CelestialBody_get_GravitationalParameter` | Double m³/s², gravity check and parent dynamics |
| SpaceCenter | `CelestialBody_get_Orbit` | Orbit, null only for root |
| SpaceCenter | `CelestialBody_get_NonRotatingReferenceFrame` | ReferenceFrame, common root or local parent only |
| SpaceCenter | `Orbit_get_Body` | CelestialBody, resolve known parent |
| SpaceCenter | `Orbit_get_SemiMajorAxis` | Positive double m, body ellipse |
| SpaceCenter | `Orbit_get_Eccentricity` | Dimensionless double in [0,1) |
| SpaceCenter | `Orbit_get_Inclination` | Double rad in [0,π], orientation |
| SpaceCenter | `Orbit_get_LongitudeOfAscendingNode`, `Orbit_get_ArgumentOfPeriapsis` | Finite double rad, orientation |
| SpaceCenter | `Orbit_get_MeanAnomalyAtEpoch`, `Orbit_get_Epoch` | Finite double rad and signed fractional UT seconds, orbital phase |
| SpaceCenter | `Orbit_static_ReferencePlaneDirection`, `Orbit_static_ReferencePlaneNormal` | Unit triples in supplied frame, basis and stability checks |
| SpaceCenter | `CelestialBody_Position`, `CelestialBody_Velocity` | Finite triples in m and m/s, root and parent motion checks |
| SpaceCenter | `Vessel_get_Name` | String ≤256 characters, blank allowed, recheck selection |
| SpaceCenter | `Vessel_get_Orbit` | Orbit for parent lookup only |
| SpaceCenter | `Vessel_get_Loaded`, `Vessel_get_Packed` | Boolean, check transitions inside bracket |
| SpaceCenter | `Vessel_get_Situation` | Known VesselSituation, recheck state |
| SpaceCenter | `Vessel_Position`, `Vessel_Velocity` | Finite triples in m and m/s, compare parent and root frames |

## Identity and spatial checks

[Flight reads](../../research/krpc/direct/flight.ts) bind a random inventory
ID to the current connection and flight load count. SDK handles stay in the worker.
The session ID, object kind and ordinal identify each inventory row.
Scene and load count bracket discovery and **every** observation, even UT-only. A load counter can restart and
cannot identify a save. Rediscover after any ambiguous transition.

- Reject empty or oversized body inventories (>256) and vessel inventories
  over 1,000. Only the exact 17-body Stock graph passes. At discovery,
  read each vessel's name, orbit, parent, loaded/packed flags and
  situation in groups of five. Subsequent reads target only the required
  bodies and requested craft.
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
- [Stock verification](../../src/telemetry/krpc/geometry.ts) resolves
  the [catalog](../../src/data/signalOrbitalCatalog.ts) independently
  of any plan. Require unique names, Sun ↔ Kerbol, one root with no orbit
  and exact parent associations. Relative radius and semi-major axis
  errors must be <10⁻⁶ and GM error <10⁻⁵. Require eccentricity error
  <10⁻⁶, inclination error <0.0001° and relative vector agreement within
  10⁻⁴ of reference semi-major axis at UT zero and a quarter reference
  period. The last check avoids singular node and apsis angles. These
  initial tolerances need flight evidence.
- OPM adds bodies, RSS changes scales and calendar, and Kcalbeloh and
  combinations can change roots and parents. Rescaled and custom systems
  lack independent tested identity, gravity, epoch and frame evidence.
  Unsupported inventories end discovery, even for UT-only mode. A mod
  indistinguishable by these checks cannot be identified by name.
  Offline planning and its selected pack are independent.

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
bracket midpoint and a centered one-second velocity difference. Use
measured elliptic elements with parent GM. Convert only inclination,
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
- Velocity tolerance in m/s is 0.1 + (parent GM / r² + 1 m/s²) × Δ.
  Use body periapsis or measured craft parent distance. The extra term
  allows for parent acceleration. This is a diagnostic heuristic.
- Reject spatial Δ >1 s, position tolerance ≥50 km or velocity tolerance
  ≥100 m/s. Any failed vector comparison withholds the batch. These
  limits reject uncertain comparisons and cannot establish navigation
  accuracy. Paused measurements should be compared first.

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
  Invoke-WebRequest "https://github.com/krpc/krpc/releases/download/v$Version/krpc-$Version.zip" -OutFile $zip -ErrorAction Stop
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $expected[$Version]) { throw 'Unexpected release digest' }
  Expand-Archive -LiteralPath $zip -DestinationPath $stage.FullName -ErrorAction Stop
  return (Join-Path $stage.FullName 'GameData')
}
```

**Game installation only.** Stop on any error. Set the version and path to a fresh,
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
npx playwright install chromium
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
node direct/fixture/benchmark.mjs 200 1 50 500 1000 1001
```

Each script starts and stops its own servers. The
[fixture](../../research/krpc/direct/fixture/Program.cs) uses real KRPC.Core,
Google.Protobuf and simulated SpaceCenter for both releases. It sets
the reported version explicitly and answers approvals in the harness.
Only the simulator can use automatic test responses. The service uses
frozen UT −0.25 s by default. It contains no Unity or game assemblies.
The generated body model and the named test craft are artificial. To inspect
it manually, run `dotnet bin/p3/Stock.dll --vessels 200` from
`research/krpc/direct/fixture` and `npm run diagnostics` from
`research/krpc` in another terminal. Choose 0.9.0. Use `bin/p2` and
0.8.0 together for protocol 2. Stop both processes before the next test.

## Observation benchmarks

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
| Compatibility | Test Stock across epochs and compare Kerbin, Mun, Minmus and a Mun craft independently. Include rescaled, OPM, RSS, Kcalbeloh, combined and custom systems as negative controls. Investigate discrepancies before changing any tolerance. |
| Lifecycle | Repeat disconnect during approval/discovery/reads, listener loss, slow server, reload, minimize, sleep and resume. Verify disappearance on stale data, no silent reconnect, no accumulating clients, workers, timers or selection history. |
| Performance | Follow the [staged game comparison](#disposable-game-performance-progression) including mixed groups. Extend to a sustained run with repeated reconnects. Check worker resources, error and age distributions. |
| Browser and release | Verify Windows browsers and trusted local HTTPS, permission denial and revocation, then Safari where available. Any public HTTPS experiment needs separate approval, a dedicated isolated test origin, fixed worker and exact loopback connect policy and synthetic data first. Existing hosted policies remain in force. |

**Before PR 15** the maintainer must verify real one-time permission,
refusal and revocation, game inventory and timing, signed axes and
orbital residuals, transitions and loss, selected-group load and supported
browser behavior. Resolve failed or inconclusive checks before using any
diagnostic vector in Signals. Future consumers must read fresh verified
observations through the same owner, preserve provenance and uncertainty,
and leave manual campaign time, hypothetical inspection and authored
orbits separate. Public activation and live countdowns remain gated
independently. No automatic import, antenna sync or relay creation.

### Browser, mod and PR 15 handoff

The [earlier browser matrix](../research/KRPC_DIRECT_FEASIBILITY.md)
used local HTTP and trusted local HTTPS with the older synthetic probe.
This dual-version run covered local HTTP in Linux Chromium only. Repeat
on Windows Chrome, Edge and Firefox, then macOS Safari where available.
A trusted HTTPS loopback page is a distinct origin. Public HTTPS to local
WS can face mixed-content, local network permissions and CSP restrictions.
No public origin is enabled or proven viable here.

Keep Stock verification even when only non-planetary mods are installed.
First repeat the Stock controls and check service metadata and identity.
For Kopernicus, rescaling, OPM, RSS, Kcalbeloh and combined installations,
fail closed on any unverifiable system or mismatch with the intended plan.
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
