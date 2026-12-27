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
4. Verify the flight UT bracket against KSP, including pause, and open
   **Body hierarchy at discovery**. Expect 17 Stock bodies and Sun/Kerbol
   at the root. A mismatch stops the connection. Keep the error for review.
5. Check the vessel count against eligible craft. Enable **Include Stock
   bodies and selected vessels** for body vectors alone. Expand **Select
   vessels**, choose one by its numbered inventory row, then up to five.
6. Verify all selected objects share one fresh bracket and root frame.
   Check the sixth choice is unavailable and that changing selection hides
   the previous measurements until a new observation arrives.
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
    rejection when the spatial time budget is exceeded. Reduce warp before
    reconnecting.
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

## Implementation and isolation

- The [shared owner](../../src/telemetry/session.ts) accepts the original
  [provider contract](../../src/telemetry/provider.ts) and single-vessel mock.
  `selectVessels(null)` requests UT only, `[]` all verified bodies and
  one to five distinct current handles additionally request those craft.
  Five covers two endpoints and three relays. Inventory order and names
  confer no identity or radio capability.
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
  verifying (30 s). The first reading starts from waiting. The harness
  waits one second **after completion** before another read. The owner
  permits one batch and no backlog. Each batch has six seconds. Age uses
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
  read each vessel's name, orbit and parent in groups of eight. Each
  subsequent spatial batch reads bodies and **only the selection**.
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

### Evidence by source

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

### Resource observations

One Chrome HTTP run on Linux, Node 24.22.3 and .NET 10.0.405. Discovery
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
| Performance | With matched camera and warp, compare disconnected, UT-only, bodies, one and five craft on 1-, 50- and ~200-vessel saves where feasible. Record several minutes per condition and a sustained run with repeated reconnects. Compare frame times, CPU, memory including worker, network, errors and age distributions. |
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
