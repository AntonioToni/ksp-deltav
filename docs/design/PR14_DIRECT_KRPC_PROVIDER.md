# PR 14 · Direct kRPC provider and validation

Related to [#93](https://github.com/AntonioToni/ksp-deltav/issues/93),
[#112](https://github.com/AntonioToni/ksp-deltav/issues/112) and
[#90](https://github.com/AntonioToni/ksp-deltav/issues/90).

**Local diagnostics only. PR 15 remains blocked on real-game validation.**
No disposable KSP installation was available. The released core, a synthetic
service and real browsers exercise the transport. Flight measurements,
authorization in KSP and public-origin behavior remain unverified.

[Option D in #116](https://github.com/AntonioToni/ksp-deltav/pull/116)
accepts a specific limitation. **The planner only requests telemetry. kRPC
does not limit approved clients to read-only access.** An approved client
could control a game. The application's own restrictions and the user's
approval are both necessary.

## First disposable-game check on Windows

Use PowerShell, Node 24 LTS and a fresh checkout containing this PR.
No .NET installation is needed for the game path.

```powershell
git clone --branch feature/v2-direct-krpc-provider --single-branch https://github.com/AntonioToni/ksp-deltav.git krpc-review
Set-Location krpc-review\research\krpc
npm ci --ignore-scripts
npm test
```

1. **Prepare a separate Stock KSP 1.12.5.3190 copy and throwaway save.**
   Keep the game closed. Use the [release verification commands](../research/KRPC_DIRECT_FEASIBILITY.md#verify-the-release-and-prepare-the-optional-test-server)
   through the assignment of `$gameData`. Install kRPC **0.8.0** and follow
   the [disposable installation and settings block](../research/KRPC_DIRECT_FEASIBILITY.md#disposable-game-only--p)
   before first launch. Stop before the old probe commands. New servers
   can default to auto-start and auto-accept. Disable both, verify again
   in game and stop immediately if either is active. Never overwrite an
   existing game configuration.
2. **Connect separately from Chrome, Edge and Firefox.** In windowed
   flight, start only Protobuf over WebSockets at `127.0.0.1:50001`.
   Keep TCP and HTTP services off. Replace the allowed origins with exactly
   `http://127.0.0.1:4179` (no trailing slash). Check that only KSP owns
   the loopback socket. In the research directory run

   ```powershell
   Get-NetTCPConnection -State Listen -LocalPort 50001 | Select-Object LocalAddress,LocalPort,OwningProcess
   npm run diagnostics -- --game
   ```

   Open <http://127.0.0.1:4179/>. Verify **Disposable game** and
   `ws://127.0.0.1:50001/`. Keep the page visible beside KSP. Hiding
   the page disconnects. No connection should appear before **Connect**.
3. **Test permission.** First deny a request and check that no readings
   appear. Click **Connect** again. Allow only the immediately expected
   **KSP Mission Planner** request, once, within 20 seconds. Reject
   unsolicited prompts. Persistent Allow can enable global auto-accept.
   Record any browser permission prompts or denials. Keep normal protections.
4. **Inventory only** should show 17 Stock bodies and all eligible craft.
   Open **Body hierarchy at discovery** and check Sun/Kerbol at the root.
   Expand the numbered vessel list. Check duplicate names, parents and
   state against the save. Verify there are no continuous reads yet.
5. Choose **UT only**, then **Start benchmark**. Verify the flight UT
   bracket against KSP, including pause. **Stop** clears readings. Changing
   a group or mode also stops the run. Repeat with **Stock bodies**.
6. In **Detailed selection**, tick one vessel or use **Select first**.
   Start a run and inspect the shared and parent measurements. Repeat
   with two, then five where available. Confirm that selection changes
   hide old samples. Repeat with **Coherent analysis check** and verify
   one fresh bracket for all participants. No route is computed.
7. Compare Kerbin, Mun and inclined Minmus in the shared frame. Check
   component signs, orbital phase, and position and velocity residuals
   over multiple orbital phases. Repeat paused to minimize timing error.
8. Select a Mun orbiter. Independently add the displayed parent-frame
   vessel vector to Mun's shared vector. Repeat for velocity and compare
   both with the independent shared-frame vessel read.
9. Verify prograde direction, the sign of Minmus's out-of-plane motion,
   and pairwise distances at two or more epochs against known orbits.
   A reflection can preserve distances. Reject a sign error even if the
   separation is correct.
10. Pause and resume using **KSP's UI**. Leave the kRPC server running
    through pause. Fresh repeated UT is valid. A stalled server must go stale.
11. Try normal and high warp in KSP. Expect coherent reads or explicit
    rejection when the spatial time budget is exceeded. Reduce warp or
    group size after a rejection. Reconnect only on session loss.
12. Quickload an earlier save. Confirm loss of the old session and its
    selections. Reconnect and verify fresh discovery.
13. Switch active craft and change scene. A selected handle must never
    silently follow the active vessel. Leaving flight invalidates the session.
14. Stop and restart kRPC during a read. Confirm loss and no automatic
    reconnection. Connect again explicitly.
15. Confirm stale positions disappear. **Disconnect**, check the kRPC
    client list, revoke any remaining client in KSP, stop the listener,
    remove the origin, revoke any browser permission and stop the page
    server with Ctrl+C. A settings change alone may leave a socket open.

Never expose a listener on the LAN, forward a port, use a wildcard or
`localhost` shorthand, tunnel the page or bypass browser/certificate checks.
An exact origin limits browser admission. A native process can omit Origin,
another process can occupy the port, and compromised code on the approved
origin can act as that origin. The name, handshake ID, metadata and loopback
address provide no cryptographic authentication. Close untrusted tabs and
verify the two local processes before approving.

### Disposable-game performance progression

Start with the small save used above. Repeat with roughly 50 and 200
eligible vessels **if available**. Do not construct a large save just to
begin. Use the same scene, active craft, camera, graphics settings, warp
(1×), browser and foreground arrangement throughout a comparison. Record
game, browser and hardware versions. Keep a paused control for spatial
checks. Note the approval delay separately from inventory time.

1. Measure disconnected KSP, then a connected inventory at rest. Choose
   **60 seconds** for each mode. Allow one short warm-up, then take three
   timed runs per condition and repeat the disconnected control at the end.
2. Measure UT only, bodies, then one detailed vessel. Increase to five
   and only then ten if timing, residuals and gameplay remain acceptable.
   Check the same small group in analysis mode.
3. Start with **Background positions**, ten or fewer tracked, five seconds.
   Compare ten and two seconds with the same group. Only increase towards
   50 if stable. **Detailed + background** uses independent checkboxes.
   Start with one selected and ten tracked, then try five and 50. Reduce
   demand on repeated rejection, noticeable slowdown or stale measurements.
   Stop immediately on unexpected approval, identity or frame changes.
4. Record FPS or frame times where available, KSP and browser process CPU
   and working set (include workers), responsiveness, calls/read, effective
   interval, median/p95 duration, age, UT span, counts and rejection reasons.
   Count timeouts and incomplete runs separately. Note load changes and
   interactions. Check teardown between saves. Keep notes local and strip
   names, identifiers and positions before sharing any aggregate results.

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
  Frame validation remains diagnostic pending flight evidence.
- The [scheduler](../../src/telemetry/schedule.ts) waits from completion,
  one second for primary work and 2, 5 (default) or 10 seconds for tracking.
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

## Implementation and isolation

- The [shared owner](../../src/telemetry/session.ts) accepts the original
  [provider contract](../../src/telemetry/provider.ts) and single-vessel mock.
  `selectVessels(null)` requests UT only, `[]` all verified bodies and
  distinct selected handles additionally request those craft. Inventory
  order and names confer no identity or radio capability.
- The [direct adapter](../../src/telemetry/krpc/provider.ts) creates one
  [dedicated worker](../../research/krpc/direct/direct-worker.ts) per explicit
  connection. The [local page](../../research/krpc/direct/diagnostics.ts)
  requires a trusted click and labels the fixed target. The build fixes
  game or fixture independently in both bundles. Neither the page URL,
  incoming plans nor worker requests can supply a socket address.
- The [local server](../../research/krpc/serve.mjs) binds literal IPv4
  loopback, checks Host, serves four fixed in-memory resources and sets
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

Protocol lifecycle permits one v2 connection request and successful
v2 response with a 16-byte identifier, discovery once, correlated responses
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
| KRPC | `GetStatus` | ServerStatus, release 0.8.0 and protocol 2 |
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
ID to the current connection and flight load count. Positive object IDs
are scoped by inventory and kind. Scene and load count bracket discovery
and **every** observation, even UT-only. A load counter can restart and
cannot identify a save. Rediscover after any ambiguous transition.

- Reject empty or oversized body inventories (>256) and vessel inventories
  over 1,000. Only the exact 17-body Stock graph passes. At discovery,
  read each vessel's name, orbit, parent, loaded/packed flags and
  situation in groups of five. Subsequent reads target only the required
  bodies and requested craft.
  The [upstream list](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/SpaceCenter.cs#L155-L172)
  excludes EVA, flags, space objects and Unknown. No antenna or relay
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

## Local verification and reproduction

### Dependencies and licensing

Checked [upstream v0.8.0](https://github.com/krpc/krpc/tree/2784aa03e4caba11ad152018e939c7e77f7c4518),
the service definitions and the official JS client. The release ZIP
matched SHA-256 `EB0AD5CE0D2007D0060F4812C633596D7D6E28205DCDD0892253F43B37EF55F1`.
The [isolated lock](../../research/krpc/package-lock.json) verifies
npm integrity. The official SDK 0.8.0 negotiates protocol 2 and builds
proxies from service discovery. The guard imports the same package's
generated runtime schema directly because the public schema export is
type-only. Recheck this path on any version review. The only lock change
declares the already resolved protobuf-es 2.17.0 directly. No application
dependency changes.

[Upstream licensing](https://github.com/krpc/krpc/blob/v0.8.0/LICENSE)
covers the JS client and stubs (© 2015–2026 kRPC Org, LGPL-3.0-or-later),
protocol schema (MIT), core (LGPL) and SpaceCenter (GPLv3). Keep the
[JS notice](https://github.com/krpc/krpc/blob/v0.8.0/client/js/LICENSE),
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

### Released-core fixture

Keep KSP closed. From `research/krpc` run the install and test commands
above. Use the [verified DLL preparation](../research/KRPC_DIRECT_FEASIBILITY.md#verify-the-release-and-prepare-the-optional-test-server)
through the copy to `fixture/lib`. Use .NET 10 SDK for this fixture only.
In one terminal run

```powershell
node direct/fixture/catalog.mjs
Push-Location direct/fixture
dotnet run --project Stock.csproj
```

In another terminal in `research/krpc`, run `npm run diagnostics` and open
<http://127.0.0.1:4179/>. Confirm **Synthetic fixture** on port **50011**.
The [server](../../research/krpc/direct/fixture/Program.cs) loads the released
KRPC.Core and Google.Protobuf libraries, with synthetic SpaceCenter,
17 bodies, 200 craft, duplicate and blank names and frozen UT −0.25 s.
Only the simulator auto-approves. From a third terminal with the root
Playwright dependency and Chromium installed, run
`node direct/fixture/check.mjs` from `research/krpc`. It checks the fixed
fixture target before clicking. Stop local servers with Ctrl+C.

Restart the simulator with `-- --deny` or `-- --wrong-version` for negative
tests. For local HTTPS, use `-- --https` on the simulator and
`npm run diagnostics -- --cert $cert --key $key` with an already trusted
local certificate for 127.0.0.1. Open <https://127.0.0.1:4180/>. A
mismatched HTTP-only fixture must refuse that origin. Add `--policy none`
to the page command to test CSP denial. Do not ignore certificate errors.

### Initial evidence by source (6076740)

| Evidence | Local outcome |
| --- | --- |
| Tagged source | Confirmed target KSP 1.12.5.3190, v2 WebSocket, API signatures, server defaults and lack of per-client permission limits. |
| Deterministic | Strict root build and repository lint passed. 168 distinct targeted Vitest cases across 13 files including session, geometry, relay routing, clocks, v1/v2/v3 plans, autosave isolation and deployment. Four focused local Cloudflare policy tests passed. Isolated strict TypeScript and three Node test files passed. |
| Released core | Actual v2 negotiation, introspection and serialization, bounds, clock, body-only, one and five selections, error paths, teardown and empty browser storage. The C# fixture transforms positions generated by the planner. Independent circular, inclined, reflection and moving-origin tests supplement it. No Unity or game assemblies were used. |
| Application | Seven desktop Chromium scenarios and the mobile isolation case passed on the production build. Mission, Network, legacy CommNet, Signals, named and portable relay plans and offline inspection covered. No game socket or worker on Signals startup and interaction. |
| Numerical | Stock Kerbin–Duna 31.724 Gm / 76.19%, Kerbol blockage 0%, Kerbalism 370.64 kB/s, 17 and 45 Gm propagation preserved. At UT 1,650,000 with three 45 Gm relays, direct Jool–Kerbin was blocked. Relay 2 gave 32.89% and 6.06 kB/s in both one-year and full-orbit windows. |
| Game | **Pending.** No real KSP server, prompt, flight data or game performance measurement. |

Linux browsers used normal security policies. HTTPS used a locally
trusted certificate in disposable browser profiles. Both origins used
plain WebSockets to the numeric fixture listener. No browser permission
override or mixed-content bypass was used.

| Browser | Local HTTP | Trusted local HTTPS | HTTPS with connections denied |
| --- | --- | --- | --- |
| Chrome 159.0.8154.112 | Passed | Passed | No connection |
| Edge 159.0.4402.72 | Passed | Passed | No connection |
| Firefox ESR 153.8.0 | Passed | Passed | No telemetry, generic read error |
| Chromium 156.0.8078.79 | Passed | Untested | Untested |

Chrome also rejected a wrong origin, denied approval and an unsupported
version. Suspending the synthetic server hid stale vectors before the
read timeout. Explicit reconnect cleared selection. Server shutdown ended
the session. Reload did not reconnect. Local-to-local success cannot
establish public-to-local permissions or mixed-content behavior. No
Windows, Safari, public-origin or real approval dialog result is claimed.

### Initial resource observations (6076740)

At `6076740`, one Chrome HTTP run used Linux, Node 24.22.3 and .NET 10.0.405.
Discovery
took 1,279.9 ms including 1,065.6 ms for inventory and 807 calls total.
No re-enumeration per tick. The following are individual samples except
the last row. RPC count excludes socket setup.

| Read | Calls | Duration | Observed age | UT span |
| --- | ---: | ---: | ---: | ---: |
| UT | 7 | 51.0 ms | 394 ms | 0 s |
| One vessel | 65 | 202.8 ms | 391 ms | 0 s |
| Five vessels | 141 | 132.6 ms | 236 ms | 0 s |
| Next ten five-vessel reads | 141 each | 222.6–403.9 ms, median 316.9 ms | 224–405 ms | 0 s |

Across those ten reads the main page's post-GC heap went from 2,418,364
to 2,987,372 bytes, nodes 762 to 763, listeners 221 to 234 and synthetic
server RSS 84,564 to 84,500 KiB. This short automated run excludes the
worker heap and cannot establish long-run resource stability or game cost.
The local page and worker scripts measured 18,177 and 873,279 bytes
respectively (5,537 and 186,972 gzip). The worker loads only on Connect.
Production JS asset names and reported sizes matched the PR 13 build,
including the existing main chunk warning. The built app contained no
provider entry or kRPC endpoint. No startup speed change is claimed.

## Observation benchmarks

**Start with one selected vessel** at a one-second
delay and at most ten display positions at five seconds. At 1× warp a
one-second UT budget makes multi-second scans poor candidates for a
coherent group. Ten detailed or analysis vessels and 50 background vessels
each stayed below 0.66 s p95 in the reference run. At 25 detailed vessels
the median exceeded one second. Even the faster 100-marker scan left little
margin in the 500-craft save. Reserve those sizes for the fixture.
Flight load, warp, browser scheduling and residual checks can invalidate
even a **single** measurement. No real-game capacity or FPS claim follows.

### Reproduce the matrix

Keep the game closed. Use the released-core preparation above, install
the repository's existing Playwright dependency at the root and install
Chromium or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. Stop both local
servers first. From `research/krpc`, the [runner](../../research/krpc/direct/fixture/benchmark.mjs)
starts and stops only the fixture page and synthetic service.

```powershell
node direct/fixture/catalog.mjs
Push-Location direct/fixture
dotnet build Stock.csproj -o bin/run
Pop-Location
node direct/fixture/benchmark.mjs 200 1 50 500
```

Use a single size for a shorter run or `--mixed-only` for priority timing.
Output is aggregate synthetic data on stdout. Linux also reports server
CPU time and resident memory. The manual fixture still defaults to 200
vessels. Pass `-- --vessels 50` to `dotnet run` for a smaller inventory.

### Measured results

Headless Chrome 159.0.8154.112 on Linux (Debian 13, AMD EPYC 9V74, CPU
quota of two cores), Node 24.22.3, .NET 10.0.405, local HTTP and released
kRPC 0.8.0 core with a synthetic service. The simulator sleeps 16 ms
between updates. All successful brackets were **−0.25 to −0.25 s**.
This exercises real transport, serialization and browser work with
frozen synthetic inputs. It cannot measure Unity, moving craft, the cost
of real SpaceCenter getters, approval latency or physics load.

Discard the first connection per inventory and take the median of three
explicit reconnects. Connect includes negotiation, service discovery and
inventory in the worker. Inventory includes Stock verification. Neither
includes rendering the list. Other columns show median/p95 batch ms
for the same group size across inventories.

| Eligible | Calls | Connect ms | Inventory ms | UT | Bodies | Background 10 | Detailed 10 | Analysis 10 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 213 | 501 | 359 | 61/74 | 118/176 | 127/219¹ | 245/326¹ | 251/313¹ |
| 50 | 507 | 996 | 855 | 33/63 | 158/221 | 199/391 | 553/731 | 563/624 |
| 200 | 1,407 | 2,377 | 2,256 | 41/72 | 141/174 | 198/268 | 547/631 | 543/652 |
| 500 | 3,207 | 5,669 | 5,524 | 21/53 | 158/200 | 128/258 | 504/646 | 534/655 |

¹ All available (one). Tracking all 50 took 478/563 ms. Tracking 50
and 100 of 500 took 483/507 and 824/949 ms respectively. The 500-craft
inventory exceeds the fixture marker cap. No unbounded sweep was attempted.

The **200-vessel reference** used one warm-up, then ten reads per row with a
fixture-only 100 ms delay after completion. Times below are ms. Median and
p95 use nearest rank (fifth and tenth). Duration covers worker reads and
checks. Age is measured from monotonic request start through delivery.
Interval is mean completion spacing. Peak counts outstanding RPCs.
CPU is synthetic server process time divided by wall time over the run
including warm-up and waits, as a percentage of one core.

| Mode | Craft | Calls | Median | p95 | Age p95 | Interval | Peak | CPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| UT | 0 | 7 | 40.5 | 72.0 | 72.7 | 147.1 | 2 | 3.1% |
| Bodies | 0 | 46 | 141.2 | 174.4 | 176.5 | 251.1 | 16 | 17.5% |
| Background | 1 | 18 | 107.6 | 207.6 | 209.4 | 227.1 | 2 | 6.1% |
| Detailed | 1 | 65 | 239.7 | 363.9 | 366.3 | 360.2 | 16 | 8.2% |
| Analysis | 1 | 65 | 212.5 | 326.4 | 327.5 | 336.6 | 16 | 6.7% |
| Background | 5 | 34 | 140.6 | 187.0 | 187.8 | 238.8 | 10 | 7.1% |
| Detailed | 5 | 141 | 397.0 | 441.1 | 445.1 | 498.9 | 16 | 7.8% |
| Analysis | 5 | 141 | 341.9 | 426.6 | 428.8 | 442.5 | 16 | 7.6% |
| Background | 10 | 54 | 198.3 | 268.4 | 269.6 | 308.0 | 16 | 9.5% |
| Detailed | 10 | 236 | 547.4 | 630.6 | 632.4 | 644.5 | 16 | 8.4% |
| Analysis | 10 | 236 | 543.0 | 652.1 | 654.3 | 673.4 | 16 | 7.7% |
| Background | 25 | 114 | 280.1 | 401.7 | 403.3 | 400.3 | 16 | 8.0% |
| Detailed | 25 | 521 | 1062.4 | 1268.4 | 1269.0 | 1176.3 | 16 | 8.5% |
| Analysis | 25 | 521 | 1069.2 | 1133.8 | 1137.1 | 1138.1 | 16 | 8.2% |
| Background | 50 | 214 | 468.9 | 560.1 | 560.8 | 562.1 | 16 | 8.7% |
| Detailed | 50 | 996 | 1994.0 | 2179.0 | 2183.7 | 2145.9 | 16 | 9.1% |
| Background | 100 | 414 | 792.1 | 855.4 | 856.5 | 892.7 | 16 | 8.8% |
| Background | 200 | 814 | 1399.2 | 1465.0 | 1467.8 | 1500.2 | 16 | 8.9% |

**Completion delays.** One warm-up per channel and four tracking reads
per run. Mixed mode also completed 16 measured detailed reads. A timer
could initially fire just before its deadline and run background work
early. The scheduler now rechecks deadlines. The mixed row uses the
corrected remeasurement. Delays are minimum waits, not target frequencies.

| Mode | Delay s | Median / p95 ms | Age p95 ms | Mean interval s | Server CPU |
| --- | ---: | ---: | ---: | ---: | ---: |
| Background 50 | 2 | 473 / 531 | 538 | 2.48 | 3.2% |
| Background 50 | 5 | 482 / 534 | 535 | 5.47 | 2.0% |
| Background 50 | 10 | 498 / 557 | 560 | 10.50 | 1.8% |
| Mixed, detailed 5 | 1 | 375 / 490 | 492 | 1.35 | 5.5% combined |
| Mixed, background 50 | 5 | 475 / 524 | 526 | 5.52 | same run |

Across the four inventories and corrected mixed run, 512 measured reads
were accepted, zero rejected, incomplete or timed out. The 48 ten-read
series include clock and bodies for each inventory, plus one, five and ten
craft in all three modes where available, and larger groups as above.
The scheduler held at most one batch and the wire guard bounded outstanding
calls at 16. Stopping, changing groups and disconnecting discard pending
results. No missed work is queued.

### Costs and limitations

- The [initial reference](#initial-resource-observations-6076740) recorded
  1,280 ms discovery and a 317 ms five-vessel median. A local rerun of
  that adapter gave 1,718 ms on first connection and about 392 ms for
  five. The refined five still costs 141 RPCs (397 ms median). Run order,
  delays, rounding method and host load differ. No speedup is inferred.
- Discovery now requests loaded, packed and situation once per eligible
  craft in addition to name, orbit and parent. That raises 200-craft
  discovery from 807 to 1,407 calls. This deliberate cost buys a complete
  snapshot while avoiding repeated inventory reads during tracking.
- Clock/flight checks take seven calls. Spatial reads add five common
  frame checks. Background adds two origin reads and four per marker
  (name, orbit, parent, position). Detailed and analysis add 34 body
  reads plus 19 per craft (12 identity/state calls across both ends,
  three local frame calls and four position/velocity reads). This
  isolates the added RPC work. Wire totals include service dispatch,
  serialization and waiting for responses. The harness cannot assign
  individual server costs to those stages.
- Main-page post-GC heap for the 200-craft matrix went from 2.42 to
  3.16 MB and 3.02 MB after disconnect. Synthetic server RSS went from
  84,212 to 84,836 KiB. At 500, page heap went from 2.67 to 3.40 MB
  then 3.05 MB and server RSS from 85,124 to 86,628 KiB. Snapshots bracket
  the original matrix including its first mixed attempt. They cannot
  establish long-term memory stability. Workers terminated on disconnect.
- In a separate Chrome DevTools worker profile (500 µs requested sampling
  interval, 200 vessels), post-GC heap was 4.11 MB after discovery,
  4.26 MB after 11 detailed reads of ten vessels and 4.27 MB after
  11 background reads of 50. Of 7,639 and 7,955 samples, 7,200 and
  7,517 respectively were idle, including scheduled waits. Named
  protobuf encode/decode stacks accounted for 102 and 98 samples,
  named projection setup, axes, origin and residual checks for five
  and zero. Anonymous and inlined work cannot be reliably attributed.
  This supports limiting RPC fan-out before optimizing vector arithmetic.

### Refinement validation

| Source | Result |
| --- | --- |
| Deterministic | Strict root production build, repository ESLint, 187 targeted Vitest cases across 15 files, isolated package TypeScript and three Node test files passed. Includes lower caps, A → B → A supersession, early timers, delayed wake, warp, time reversal, invalid identity and frames, interrupted reads, stale samples, allowlist, synthetic provider, v1/v2/v3 and autosave isolation. |
| Released core and browsers | Chromium exercised inventory-only, clock, bodies, individual and grouped selection, coherent and mixed data, stop, disconnect and empty local/session storage and IndexedDB. Chrome withheld a 1,001-craft inventory. Suspending the synthetic process produced a 2.96 s rejected background read after 14 calls. The same session recovered, then withheld stale markers. Server loss during a 200-marker read cleared inventory. An explicit reconnect followed by a hard stall removed the worker at timeout. |
| Hosted isolation tested locally | Four deployment policy tests passed. No provider, game endpoint or telemetry string in the production assets. JavaScript filenames and reported sizes matched the starting build, including the existing large-chunk warning. The separate local page and worker measure 33,977 and 877,156 bytes (9,559 and 188,009 gzip). Only Connect starts that worker. |
| Offline planner | Four desktop Chromium cases and one emulated mobile case passed. The phase/Kerbalism and relay save/share cases hit their original 30 s limit while lint and two browsers ran together. They passed serially in 7.8 and 14.4 s with unchanged assertions and timeouts. Both form factors stayed offline. |
| Numerical | The historical Stock, Kerbol, Kerbalism and 17/45 Gm checks above passed. The Jool check again selected relay 2 at 32.89% and 6.06 kB/s in both windows at UT 1,650,000. |
| Real game | **Pending.** No KSP process, live provider, FPS, physics, Windows or game approval measurements. No PR 15 integration. |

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
