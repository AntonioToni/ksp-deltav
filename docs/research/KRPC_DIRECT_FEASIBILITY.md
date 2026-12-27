# Direct kRPC WebSocket feasibility

**PR 02 · 13 December 2026 · [#93](https://github.com/AntonioToni/ksp-deltav/issues/93) · [#112](https://github.com/AntonioToni/ksp-deltav/issues/112)**

> **PR 14 update · 27 December 2026.** The PR 02 probe and browser
> matrix below are historical 0.8.0 evidence. For current instructions use
> the [Windows checklist and protocol review](../design/PR14_DIRECT_KRPC_PROVIDER.md)
> and [matched released-core results](../design/PR14_KRPC_BENCHMARKS.md).
> Local diagnostics now explicitly select 0.8.0 / protocol 2 or 0.9.0 /
> protocol 3 in separate workers. Start with `npm run diagnostics -- --game`
> after setup. The older `npm start` probe remains separate.
>
> Stock flight tests reported by the maintainer cover 0.8.0. Both refined
> paths passed local HTTP Chromium tests with released cores and synthetic
> data. Actual 0.9.0 gameplay and exact origins in KSP remain unverified.
> In both versions `localhost` permits multiple loopback hosts on any port.
> Replace it with the single exact page origin and test refusal and approval.
> The default 0.9.0 server list adds HTTP 50002. Stop every extra listener.
> Manual consent, application-enforced telemetry requests, production CSP
> and public-origin release gates remain in force.

**Maintainer decision — conditional approval to pursue direct integration.**
The maintainer reviewed this research and approved Option D from the
follow-up review. Direct browser-to-kRPC WebSockets are the primary v2.0.0
transport. Three Linux browsers connected from local HTTP and trusted local
HTTPS to the released kRPC core with synthetic data. Once kRPC admits a
client, that client can invoke writes. A compromised script at an approved
origin could exercise that authority.

The maintainer accepts the absence of a server-enforced read-only role for
this optional single-player planning tool. The planner must request reads
only through a reviewed procedure allowlist and disclose that kRPC grants
broader permissions. Connections require a user action, a numeric loopback
endpoint, a restricted origin list, one-time in-game approval and clear
disconnect controls. Process observations locally and keep saved plans and
standalone workflows independent. Upstream read-only permissions would be
an improvement. The approved roadmap has no dependency on that improvement,
a companion application or a custom mod.

PR 02 can merge after ordinary review and CI. Public activation requires
successful supported-browser, real-game telemetry, orbital accuracy and
lifecycle validation alongside the required connection and application
safeguards.

## Evidence and gates

Each marker below applies to the claim or group it accompanies.

| Marker | Evidence classification |
| --- | --- |
| G | Verified against a real KSP/kRPC installation. **No results in this class.** |
| B | Verified against a real browser and test server. Vendor headless builds, released kRPC core, synthetic service. |
| F | Verified through deterministic fixtures or simulation. Includes the Node client driving the test server, local builds and numerical tests. |
| S | Confirmed through upstream documentation or source inspection. Includes published artifacts and the planner's source. |
| P | Not yet verified. Includes the maintainer's Windows machine, public-origin transport and every KSP observation. |

| Gate | Result | Basis |
| --- | --- | --- |
| Protocol | PASS | B/F — Official JS and actual 0.8.0 core negotiated v2, discovered services and exchanged calls. F — stream updates and teardown. |
| Browser | PENDING | B — local origins work over IPv4 with the research policy. Deployed connection rules block this. P — public-to-loopback permission flow, Windows and Safari. |
| Security and authorization | ACCEPTED LIMITATION | S/F — exact origins and individual approval are available. The maintainer accepts the absence of a server-enforced read-only subset. P — review the production procedure allowlist and verify approval, refusal and revocation in KSP. |
| Locality | PASS | B/F/S — literal loopback listeners and direct socket. No game-data relay, uploads or credentials. Applies to this experiment. |
| Telemetry | PENDING | S/B — APIs and synthetic values. P — actual game, unloaded vessels, saves and mod compatibility. |
| Orbital accuracy | PENDING | S/F — basis and hierarchy tests. P — absolute orientation, skew and residuals in flight. |
| Lifecycle | PENDING | B/F — explicit close, loss of freshness and manual recovery. P — game transitions, performance and sustained operation. |
| Standalone operation | PASS | F — v1.3.0 production asset digest reproduced and frozen compatibility tests passed. |

## Release and client evidence · S

Checked the [upstream repository](https://github.com/krpc/krpc),
[latest release redirect](https://github.com/krpc/krpc/releases/latest),
[release assets](https://github.com/krpc/krpc/releases/tag/v0.8.0),
[npm](https://www.npmjs.com/package/@krpc-org/krpc/v/0.8.0) and
[CKAN metadata](https://github.com/KSP-CKAN/CKAN-meta/blob/master/kRPC/kRPC-v0.8.0.ckan).
The [documentation](https://krpc.github.io/krpc/latest/),
[JS guide](https://krpc.github.io/krpc/latest/js.html),
[WebSockets](https://krpc.github.io/krpc/0.8.0/communication-protocols/websockets.html),
[changelog](https://krpc.github.io/krpc/latest/changelog.html) and
[client design](https://krpc.github.io/krpc/latest/client-design/js.html)
were checked through the official [published pages](https://github.com/krpc/krpc/tree/2e0b3c9c88a6a592b3528540e36dc4d7d63d6da6/latest)
and [release sources](https://github.com/krpc/krpc/tree/v0.8.0/doc/src).
The documentation host itself was blocked in the research environment.

The latest stable release was **v0.8.0**, 20 November 2026, peeled tag
[`2784aa03`](https://github.com/krpc/krpc/commit/2784aa03e4caba11ad152018e939c7e77f7c4518).
Downloaded `krpc-0.8.0.zip` (1,461,065 bytes, SHA-256 below matches CKAN)
and `krpc-js-0.8.0.tgz`. Installed the official npm release. Upstream
[`main` at 536d218](https://github.com/krpc/krpc/blob/536d2181039b433c920a5e5aae01563799dd8497/config.bzl)
targets 0.9.0. No unreleased behavior is required here.

| Release and KSP range from tagged config | Browser transport and defaults |
| --- | --- |
| [0.5.4](https://github.com/krpc/krpc/blob/v0.5.4/config.bzl) and [0.6.0](https://github.com/krpc/krpc/blob/v0.6.0/config.bzl) · 1.12.3.3173–1.12.5.3190 | [Legacy WebSockets](https://github.com/krpc/krpc/blob/v0.6.0/doc/src/communication-protocols/websockets.rst) used separate RPC and optional stream sockets, ordinarily 50000/50001, without the 0.7 subprotocol. 0.6 auto-start and auto-accept defaulted off. |
| [0.7.0](https://github.com/krpc/krpc/blob/v0.7.0/config.bzl) · 1.12.5.3190 only | [v1](https://github.com/krpc/krpc/blob/v0.7.0/doc/src/communication-protocols/websockets.rst) uses `krpc.1`, separate ports, optional client name and stream client ID in the URI. [Origin](https://github.com/krpc/krpc/blob/v0.7.0/core/src/Server/WebSockets/RPCServer.cs) can supply a display name. No 0.8 origin gate. [Auto-start/accept off](https://github.com/krpc/krpc/blob/v0.7.0/core/src/Configuration.cs). |
| [0.8.0](https://github.com/krpc/krpc/blob/v0.8.0/config.bzl) · 1.12.5.3190 only | [Breaking changes](https://github.com/krpc/krpc/blob/v0.8.0/core/CHANGELOG.md). One WebSocket for RPC and updates. [New installs](https://github.com/krpc/krpc/blob/v0.8.0/server/CHANGELOG.md) have loopback TCP 50000 and WebSockets 50001, **auto-start and auto-accept on**. Optional HTTP defaults to 50003 and lacks per-connection approval. Leave it off. |

Ports are configurable. Existing settings may omit WebSockets, preserve
approval choices or leave both protocols on 50000. Inspect every listener
after upgrading. Never point the new client at an old stream socket or
silently downgrade. Historical rows are source findings only.

- [Handshake](https://github.com/krpc/krpc/blob/v0.8.0/doc/src/communication-protocols/messages.rst)
  and [transport](https://github.com/krpc/krpc/blob/v0.8.0/doc/src/communication-protocols/websockets.rst)
  use RFC 6455 version 13 at `/`, no subprotocol, then a binary protobuf
  `Message` with `ConnectionRequest` protocol **2** and a display name.
  Upgrade and initial request must arrive within 3 s. Approval is separate.
  Responses correlate by ID. A successful response includes a client ID.
- [Official ESM client](https://github.com/krpc/krpc/tree/v0.8.0/client/js)
  debuted in this release. npm listed 0.8.0 and a staging version. Recent
  release activity, little stable history. Use the pinned version with a
  bundler, native WebSocket, BigInt, WeakRef and modern JS. Node 22+ is
  supported upstream. The probe uses Node 24 and type-checks against generated
  declarations. `connect()` introspects `GetServices` at runtime. Generated
  types cannot guarantee that a mod or method is actually present.
- [License split](https://github.com/krpc/krpc/blob/v0.8.0/LICENSE) and
  [JS license](https://github.com/krpc/krpc/blob/v0.8.0/client/js/LICENSE)
  cover client and generated stubs under LGPL-3.0-or-later, protocol schema
  under MIT, core under LGPL and SpaceCenter under GPLv3. CKAN's package
  label is coarse. No binaries are committed. Review notices, corresponding
  source and user replacement/relinking obligations before any distribution.
  The isolated lock pins protobuf-es, Acorn, esbuild and TypeScript. No
  production dependency or hand-written wire codec is needed.

## Security assessment

**S — Admission.** [Configuration](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Configuration.cs),
[origin parsing](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Server/AllowedOrigins.cs)
and [upgrade checks](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Server/WebSockets/Connection.cs#L163-L189)
support an exact scheme, host and port with no trailing slash. The default
`localhost` shorthand admits pages on *any port* on localhost, 127.0.0.1
or [::1]. Replace it with one exact origin. A disallowed browser origin
gets HTTP 403. An absent Origin (e.g. a native client) skips this check.
Browser CORS headers are insufficient for WebSocket authorization.

With auto-accept off, the [add-on](https://github.com/krpc/krpc/blob/v0.8.0/server/src/Addon.cs)
and [dialog](https://github.com/krpc/krpc/blob/v0.8.0/server/src/UI/ClientConnectingDialog.cs)
ask about a name and address. The name is supplied by the caller. The
persistent Allow option enables global auto-accept. Choose one-time Allow
only. Reject unsolicited requests. Disconnect the client in the server
window, stop the listener and remove the origin to revoke access. Revoke
browser permissions separately. Never assume a settings change ends an
existing session.

**S — Dispatch.** [RequestContinuation](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Service/RequestContinuation.cs)
runs calls through [ProcedureCallContinuation](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Service/ProcedureCallContinuation.cs)
and the [shared service registry](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Service/Services.cs#L64-L90).
[Invoke](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Service/Services.cs#L217-L249)
checks required mods and scene availability. Neither the configuration nor
this dispatch path supplies a per-client service/procedure ACL. The same
[core service](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Service/KRPC/KRPC.cs#L171-L242)
exposes pause and scene setters. [SpaceCenter](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/SpaceCenter.cs)
contains save/load and warp controls alongside UT, and vessel names are
writable. Streams and server functions can have side effects too. Hiding
a service, filtering names in JS or omitting controls cannot enforce safety.

**F — Boundary check.** The released core rejected an incorrect origin
(403) and a refused client (`DENIED`). In a separate allowed session the
official Node client read, incremented and read back only `Fixture.Counter`
on a synthetic service. This tests actual dispatch after admission. The Node
client sends no browser Origin. The browser experiment used only reads.
No real game procedure was exercised.

| Threat | Controls and residual risk · S unless marked |
| --- | --- |
| Hostile page, opaque/file origin, DNS rebinding | Bind to a numeric loopback address, restrict Origin exactly and require manual approval. kRPC [requires a Host header](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Server/WebSockets/ConnectionRequest.cs) without pinning its value. Use no hostname or URL supplied by a link. The probe server enforces its own exact Host (F — wrong host returned 404). |
| Other local process or substituted service | [Client](https://github.com/krpc/krpc/blob/v0.8.0/client/js/src/connection.ts#L227-L250) constructs `ws://`. The shipped listener uses TCP without TLS. No built-in WSS, shared-secret challenge, server authentication or scoped token found. A client ID, version, discovery response or approval name cannot authenticate the endpoint. Verify the listener independently. A local impostor can lie or send expensive metadata before validation. |
| Approved-origin XSS, dependency, analytics or extension | Any executing script with access could open its own authorized socket. Production allows a Cloudflare RUM script and same-origin reporting. Never put telemetry in URLs, diagnostics, reports, analytics or crash logs. The test page uses no third-party fetches, dynamic code evaluation or HTML from telemetry. Its worker is for cleanup, not security isolation. |
| Accidental exposure | No wildcard origins, public/LAN bind, router changes, certificate exceptions or security overrides. Exact CSP, one target and one user action constrain this experiment. Avoid other local web apps and untrusted mods. No guarantee against a compromised machine. |

## Browser matrix

**B — Debian 13.7 x86-64, Linux 6.18.64.** Unpacked Google stable,
Microsoft stable and Debian Firefox ESR. Headless engines driven through
CDP and Marionette with normal browser security, no pre-granted local
network permission and certificate checking enabled. A short-lived local CA
was trusted only in disposable profiles. Versions come from the binaries,
not the reduced user-agent strings. No installed game or Unity runtime.
The test process used .NET SDK 10.0.405, the two 0.8.0 release DLLs named
below and a synthetic SpaceCenter. All successful tests saw protocol 2,
UT, three bodies, 200 handles, a selected name, two positions, velocity
and elements, then disconnected.

- **H** is `http://127.0.0.1:4179`. **T** is `https://127.0.0.1:4180`.
  Each reported `isSecureContext=true`. Allow exactly the selected origin.
  The fixture automatically admits matching requests. No KSP prompt exists.
- **4** is `ws://127.0.0.1:50011/`, **6** is `ws://[::1]:50011/`.
  Test CSP specifies just that socket origin for connections and permits
  the local worker. The two policy controls replace only `connect-src`,
  including on the worker response.
- **P** entries require further testing. No interactive browser prompt
  was needed for local success. Headless results cannot determine what
  a desktop prompt looks like.

| Browser | H → 4 | T → 4 | T → 4 with `'self'` / `'none'` | T → 6 | Public HTTPS / KSP |
| --- | --- | --- | --- | --- | --- |
| Google Chrome 159.0.8154.58 | B success | B success | B both blocked by CSP | B invalid CSP source ignored, connection blocked | P / P |
| Microsoft Edge 159.0.4402.55 | B success | B success | B both blocked by CSP | B same invalid source error | P / P |
| Mozilla Firefox 153.8.0esr | B success | B success | B both failed, generic connection error | B connection failed, exact cause unconfirmed | P / P |
| Safari on macOS | P | P | P | P | P / P |

**S/F — Interpretation.** The upstream JS guide warns about HTTPS → WS.
[Secure Contexts](https://w3c.github.io/webappsec-secure-contexts/#is-origin-trustworthy)
treats 127/8 and ::1 as potentially trustworthy. [Mixed Content](https://w3c.github.io/webappsec-mixed-content/)
uses that concept. Local success does not generalize to a LAN IP or
to a public page. The [Local Network Access proposal](https://github.com/WICG/local-network-access/blob/main/explainer.md)
distinguishes public → loopback from loopback → loopback, with secure-context
and permission checks. Enforcement, WebSocket coverage, permission lifetime,
enterprise policy, OS prompts and worker behavior need testing per browser.
No permission can override an enforcing CSP.

The [planner policies](../../src/build/deployment.ts) already prevent this
experiment. Production has `connect-src 'self'`, previews `connect-src 'none'`
and **both** have `worker-src 'none'`. A dedicated worker receives its own
CSP, so protect both responses in any future design. The controls above
isolate the connection directive. They do not simulate public address space
or full deployment. No test ran from the canonical site or a hosted preview.
A future direct connection would require explicit review of a narrowly
scoped socket source, execution context, analytics and permission UX.

The Node client read UT over IPv6 with the same core (F). A successful bind
does not establish a portable CSP expression. The [KSP editor](https://github.com/krpc/krpc/blob/v0.8.0/server/src/UI/EditServer.cs)
filters manual addresses to digits and periods. Keep IPv4 literal loopback
for KSP. No wildcard or fallback hostname to work around IPv6 failures.

## What can be observed

**S** describes the tagged API. **B** covers synthetic equivalents where
specified. Every game-specific result remains **P**.

| Topic | Capabilities and limits |
| --- | --- |
| Clock | [SpaceCenter.UT](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/SpaceCenter.cs#L721-L805) is a double from `Planetarium.GetUniversalTime()` in seconds. B — periodic UT. WarpMode, WarpRate and rails/physics factors are available. `KRPC.Paused` is separate. No complete public calendar configuration found. Confirm the system and calendar independently. |
| Load and identity | `KRPC.GameScene` and `GameStateLoads` expose scene and completed loads, including revert, quickload and scene changes. [GameState](https://github.com/krpc/krpc/blob/v0.8.0/core/src/Service/GameState.cs) can be unsettled while loading. This count can restart and cannot identify a save. Even increasing UT can cross saves. |
| Bodies | B — name map. [CelestialBody](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/CelestialBody.cs) supports satellites and optional orbit → body, equatorial radius (m), GM (m³/s²), position and velocity in a specified frame. Handle a root without an orbit. Verify names, parents, system and physical evidence together, especially Sun/Kerbol and modded or rescaled systems. |
| Vessels | [Enumeration](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/SpaceCenter.cs#L154-L195) skips EVA, Flag, SpaceObject and Unknown. B — the client exposes `getObjectId` (BigInt, displayed as decimal), name, loaded state, orbit/body, flight position and velocity of the center of mass. [Vessel.Id](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/Vessel.cs#L50-L133) is an internal KSP GUID without a published getter. Scope handles to one session. Names are mutable and may repeat. |
| Unloaded and relay cases | Loaded and Packed are distinct. A distant vessel may have orbital data without instantiated parts. Verify center-of-mass quality separately. [VesselType.Relay](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/VesselType.cs) is a classification that can be changed. It cannot certify relay capability. |
| Radios | [Antenna](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/Parts/Antenna.cs) exposes deployment, power, combinability, exponent and packet fields. [Comms](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/Comms.cs) has communication, power, signal, delay and control path. [Links](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/CommLink.cs) expose endpoints, strength and additional mod-dependent fields. Zero or empty results can reflect a missing network. Effective difficulty, unloaded, mod and planner-model equivalence remain unresolved. No automatic discovery or synchronization. |

### Frames and accuracy

**S.** kRPC uses [left-handed coordinates](https://github.com/krpc/krpc/blob/v0.8.0/doc/src/user-guide/reference-frames.rst).
A rotating body frame follows its surface, +X at the prime meridian, +Y north,
+Z at 90° east. Its non-rotating frame shares the moving center with fixed
axes ([implementation](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/ReferenceFrame.cs#L765-L846)).
The latter is suitable for relative orbital motion. Its origin accelerates
around the parent. There is no implicit system origin in a returned tuple.
Rotating velocities require origin velocity and angular terms. Use the same
non-rotating frame for both objects or validated `TransformVelocity` with
position. Never substitute a direction transform for a velocity transform.

[Orbit](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/Orbit.cs#L474-L531)
gives semi-major axis in m, dimensionless eccentricity, inclination, longitude
of ascending node (LAN), argument of periapsis and mean anomaly at epoch in
radians, epoch in UT seconds. [Signals geometry](../../src/utils/orbitalGeometry.ts)
uses a right-handed mathematical XY plane, +Z normal, rotations by argument,
inclination and LAN. Convert **only the first three orientation angles** to
degrees. Keep mean anomaly in radians. Advance by 2π(UT − epoch)/period using
parent GM for an ellipse. Stock catalog epochs are zero. A vessel epoch need
not be zero. Do not feed open conics, changing patches, maneuvers or surface
states into the elliptic solver. Compare vectors rather than unstable
individual angles near zero inclination or eccentricity.

**F — Candidate mapping.** In each non-rotating frame request
[`Orbit.referencePlaneDirection` and `referencePlaneNormal`](https://github.com/krpc/krpc/blob/v0.8.0/service/SpaceCenter/src/Services/Orbit.cs#L741-L766)
(Planetarium.right and up). Call these unit vectors D and N. Check lengths
and orthogonality. Try `(v·D, v·(D × N), v·N)` with the ordinary component
cross product on the incoming triples. For D = (1,0,0), N = (0,1,0) this
gives (x,z,y). Verify the sign using prograde velocity and an inclined orbit.
Distance alone would miss a reflection.

[Deterministic tests](../../research/krpc/research.test.mjs) use the actual
[Stock catalog](../../src/data/stockOrbitalElements.ts), fixed circular-orbit
components calculated at UT 0 with argument plus mean anomaly, a rotated
basis and a synthetic polar vessel 250 km from Mun's center. At epoch −750 s
with a synthetic 3,000 s period its quarter turn points along planner +Z.
Add vessel/Mun to Mun/Kerbin once, then optionally Kerbin/Sun. Translating
both endpoints by Kerbin/Sun preserves separation to Minmus. The numerical
roundoff bound of 0.0001 m is for these fixtures alone. The server fixture
uses arbitrary, frozen vectors and an advancing clock to test transport.

**P — Flight comparison.** Record the probe's bounding UT pair, raw vectors,
axes, epoch and elements. In low warp, compare the selected vessel in Kerbin's
frame with its local vector transformed and translated through Mun. Compare
Mun and inclined Minmus with `orbitalPositionAtUT` at the bracket midpoint,
then repeat a quarter orbit later. Check directions, radii, 3D residuals,
velocity sign and pairwise distances. Repeat on either side of an epoch.
As initial diagnostic bounds, try 10 m for a local vessel and 100 m for
a moon plus a conservative relative-speed bound times the **full** UT span,
and 0.1 m/s plus acceleration bound times span for velocity. Reject samples
whose skew dominates the comparison. Measure residuals over multiple orbits,
separate element rounding from frame bias and agree on tolerances before
using them for occlusion or link decisions. No running-game accuracy claim.

## Lifecycle, load and performance

[Probe](../../research/krpc/) design · **F/B**. Connect creates one worker
with a fixed target. The handshake timeout is 20 s for a one-time approval.
The page allows 25 s for connection and discovery and 6 s per read. Only
one observation is in flight. Reads inside it use bounded independent
groups. Wait 1 s after completion. Enumerate once (limits 256 bodies,
1,000 vessels), request details for one handle, never poll every vessel.
Reconnect to refresh the initial inventory. No retry loop, plan writes,
credentials or browser storage. The UI shows the last observed UT range,
never extrapolated wall time.

| Condition | Behavior or test needed |
| --- | --- |
| Connect, decline, wrong version | B/F — explicit start, runtime checks, missing methods or unsupported version fail closed. Refusal and incorrect origin tested on the fixture. P — real prompt and revocation. |
| Normal, paused, rails or physics warp | F — equal, fractional and advancing UT valid. S — pause can freeze UT or hold requests if “Pause the server when the game pauses” is set. P — check both, record UT span and avoid precise comparisons at large warp. Fresh receipt does not imply advancing game time. |
| Quicksave reload, save switch, scene change | S/F — bracket with UT, scene and load counter. Reject backwards time, changed count or leaving flight. Objects may survive loads. P — transition timing, forward jumps and changes between reads. Require a new inventory and explicit system confirmation. |
| Switching, docking, destruction, SOI | Selection follows a handle independently of active vessel. Suppress mismatched replies. Invalid handle, destroyed object, inconsistent body or invalid numbers stop the probe. P — changes within a read and surviving handles after docking. Reconnect and reselect after any known identity change. |
| Stalls, loss, stop, shutdown | B — suspended the fixture process during a selected read. All three T browsers hid the position as stale after 3 s of local age, then unavailable on timeout. Resuming the process did not reconnect. Manual reconnect returned live UT with no selection. P — real server restart, shutdown, sleep and background throttling. |
| Disconnect or refresh | B — explicit close clears observations and choices. Worker calls `close()`, cancels pending work on termination and is replaced on a new connection. Page hides request teardown. P — verify abrupt refresh and server release when a browser is killed. |
| Stream disposal | S/F — see [object lifetime](https://github.com/krpc/krpc/blob/v0.8.0/doc/src/user-guide/object-lifetime.rst) and [JS streams](https://github.com/krpc/krpc/blob/v0.8.0/doc/src/js.rst). Updates are change-driven. Unloaded objects and unsupported scenes can retain old values. Limit rate, remove callbacks and streams in cleanup, then close. Confirm removal after another server update. No change notification alone proves liveness. |

Age is measured from request start with a monotonic timer. “Live” means
recently received and validated, including paused UT. “Stale” hides the
payload. “Unavailable” covers pending or invalid reads and deadlines.
“Disconnected” covers explicit close or reported connection loss. A
failed read ends the session even when the UI retains the unavailable
reason. The SDK's handshake timeout alone does not bound discovery.
The worker termination backstop is 1.25 s. A frozen tab cannot guarantee
prompt teardown. No tick holds or server-side functions are used.

### Measurements

**B — One illustrative trusted HTTPS observation per browser**, milliseconds
from inside the worker. Connection includes service discovery. Server
approval was automatic. Enumeration excludes per-vessel detail. Selected
time includes the bracket and both frames.

| Browser | Connect | 3 bodies | 200 handles | UT-only sample | Selected sample |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chrome | 81.1 | 1.3 | 0.9 | 9.9 | 51.4 |
| Edge | 107.9 | 1.6 | 1.4 | 13.3 | 56.6 |
| Firefox | 80 | 17 | 3 | 23 | 60 |

**F — `npm run test:fixture`**, Node 24.22.3 on the same two-CPU quota
host, synthetic 16 ms sleep between core updates. After one warm-up,
11 new sessions gave medians [min–max] in ms. Connection 89.31
[79.95–146.85], bodies 17.38 [0.99–20.93], vessels 17.33 [0.68–24.44],
single UT request 12.23 [0.17–21.59], selected sample 130.72
[72.58–226.52]. A separate stream capped at 2 Hz gave 9 changes in 5 s
after the initial value and returned to zero streams after removal. Ten
selected polls with 1 s sleeps consumed 133.8 ms Node process CPU over
10.76 s (~1.24% of one core). Process RSS went from 74.3 to 77.0 MiB.
These short, noisy samples include runtime allocation and concurrent
host activity. They give no browser memory bound, leak finding or KSP
frame-time estimate. KSP services have much larger schemas and real
physics costs. Browser resource use and game impact are **P**.

## Reproduce on Windows

### Initial verification in a disposable game

Use KSP **1.12.5.3190**, kRPC **0.8.0** and Node **24 LTS**. Start with
local HTTP and one disposable Stock save. Repeat the connection and reads
in actual Chrome, Edge and Firefox with their normal security settings.

1. Install kRPC via CKAN or the verified release ZIP in a separate KSP
   copy. Follow the [disposable game setup](#disposable-game-only--p) to
   turn off auto-start and auto-accept before starting the listener.
2. Start only Protobuf over WebSockets at `127.0.0.1:50001`. Allow exactly
   `http://127.0.0.1:4179`. Verify the listening address and owning process.
3. Run the checkout commands below, then `node serve.mjs --game` from
   `research/krpc`. Open `http://127.0.0.1:4179/` in each browser in turn.
4. Click **Connect** and approve **Planner research** once in KSP. Verify
   the reported server version, UT, body list and vessel inventory. Select
   a handle and confirm its name and parent body match the expected vessel.
5. Check the selected vessel position against its orbit. For a Mun orbiter,
   compare its Mun-centered distance and position in the Kerbin frame.
   Record the UT bracket and raw vectors for later numerical comparison.
6. Use the KSP UI to pause, resume, warp and quickload to earlier UT.
   Observe whether samples freeze, advance or invalidate. Test **Disconnect**
   in the probe, then reconnect and stop the kRPC listener in KSP. Check
   that old positions disappear and a fresh connection requires a click.

Record browser versions and outcomes locally. These checks are an initial
pass. The [extended release matrix](#extended-release-validation--p) covers
trusted and public HTTPS, detailed orbital residuals and sustained operation.

### Checkout and local test setup

Use a fresh checkout, Node 24 LTS and PowerShell. All commands below run
from `research/krpc` after this block. Only the optional simulator needs
the .NET 10 SDK. Nothing here needs deployment credentials. The harness
bundles only into memory, binds to 127.0.0.1, serves four fixed resources
and never forwards traffic. Do not publish or tunnel it.

```powershell
git clone --no-checkout https://github.com/AntonioToni/ksp-deltav.git krpc-study
Set-Location krpc-study
git fetch origin refs/pull/116/head
git switch --detach FETCH_HEAD
Set-Location research/krpc
npm ci --ignore-scripts
npm test
```

The PR ref remains available after the research branch is deleted. After
merge, a development checkout containing PR #116 also includes the harness.

### Verify the release and prepare the optional test server

```powershell
$ErrorActionPreference = 'Stop'
$lab = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ("krpc-" + [guid]::NewGuid()))
$zip = Join-Path $lab.FullName 'krpc.zip'
Invoke-WebRequest 'https://github.com/krpc/krpc/releases/download/v0.8.0/krpc-0.8.0.zip' -OutFile $zip
if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne 'EB0AD5CE0D2007D0060F4812C633596D7D6E28205DCDD0892253F43B37EF55F1') { throw 'Unexpected release' }
Expand-Archive $zip (Join-Path $lab.FullName 'release')
$gameData = Join-Path $lab.FullName 'release\GameData'
New-Item -ItemType Directory -Force fixture/lib | Out-Null
Copy-Item "$gameData\kRPC\KRPC.Core.dll","$gameData\kRPC\Google.Protobuf.dll" fixture/lib/
dotnet run --project fixture
```

Keep KSP closed for fixture work. The test executable references only the
two release libraries. It sets the host version string as the plugin would
and supplies synthetic services. Missing XML documentation warnings are
expected. In a second terminal in the same research directory run

```powershell
npm run test:fixture
npm start
```

Open [H](http://127.0.0.1:4179/), click **Connect**, check advancing UT,
choose the first handle and expect “Synthetic relay 1”, Mun and
[250000, 0, 0] m. Disconnect and verify the data clears. Use Ctrl+C to
stop each process before changing mode. Run `dotnet run --project fixture -- --deny`
with `npm run test:fixture -- --deny` to test refusal. Only the Node
fixture test calls a setter, on its own counter at fixed port 50011.

For **T**, use a development certificate valid and trusted for the **IP**
127.0.0.1. For example, with an already trusted mkcert development CA in
a disposable test account, run this in the second terminal. Keep all keys
outside the checkout. If trust is unavailable, mark T pending and stop at
any certificate warning.

```powershell
$tls = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ("krpc-tls-" + [guid]::NewGuid()))
$cert = Join-Path $tls.FullName 'loopback.pem'
$key = Join-Path $tls.FullName 'loopback.key'
mkcert -cert-file $cert -key-file $key 127.0.0.1
node serve.mjs --cert $cert --key $key
```

Start the fixture with `dotnet run --project fixture -- --https`. Visit
[T](https://127.0.0.1:4180/) and repeat. Try H against this HTTPS-only
origin list and expect refusal. Append `--policy self` and then
`--policy none` to the page command in separate runs. Expect no data.
For the IPv6 diagnostic append `--ipv6` to both HTTPS commands and record
CSP errors. Keep the fixture off during game work.

### Disposable game only · P

Use a clean, separate Stock **KSP 1.12.5.3190** copy and a throwaway sandbox
save. Keep personal saves, add-ons and other browser tabs out of it. Follow
[Getting Started](https://github.com/krpc/krpc/blob/v0.8.0/doc/src/getting-started.rst).
Use CKAN identifier `kRPC` version v0.8.0 with ModuleManager, or copy the
verified ZIP's GameData contents into that copy's GameData (includes
ModuleManager 4.2.3). Avoid duplicate ModuleManager versions. Do not put
the harness or fixture into GameData.

Before first launch, in the first PowerShell terminal set the path below.
This optional manual-install command expects the clean copy and verified
`$gameData` from above. For CKAN, skip the copy command. Seed a **new**
[settings file](https://github.com/krpc/krpc/blob/v0.8.0/server/src/ConfigurationFile.cs)
with auto-start and auto-accept off. This precaution is source-derived,
pending verification in KSP. Never overwrite an existing setup.

```powershell
$ksp = 'C:\KSP-Disposable'
if (!(Test-Path "$ksp\KSP_x64.exe")) { throw 'Check disposable KSP path' }
# Manual ZIP only, skip this line for CKAN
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

1. Launch the disposable game and load its test save. Verify both advanced
   switches are off and no clients are present. Stop all servers immediately
   if defaults are active. Leave TCP and HTTP stopped. Add or edit **Protobuf
   over WebSockets**, address localhost (127.0.0.1), port 50001. Replace
   Origins with exactly `http://127.0.0.1:4179` for H or
   `https://127.0.0.1:4180` for T. Save and start only that listener.
2. Check the owning PID in Task Manager. Stop on any unexpected listener,
   external bind, client or certificate warning. Choose one server command
   below and use the matching page.

   ```powershell
   Get-NetTCPConnection -State Listen -LocalPort 50001 | Select-Object LocalAddress,LocalPort,OwningProcess
   node serve.mjs --game
   # Or, in the terminal with the trusted cert variables
   node serve.mjs --game --cert $cert --key $key
   ```
3. In flight, deny the first request. Verify no data, then connect again
   and allow **Planner research** just once within 20 s. A request without
   your click is unexpected. Never use the persistent approval option.
   Record the observation locally. Disconnect in KSP, verify loss, then
   reconnect deliberately. Stop, remove the origin, restart and verify
   refusal. Close both listener and page server when done.

### Extended release validation · P

- Repeat H and T with actual Chrome, Edge and Firefox on Windows, first
  with the fixture, then with the disposable game. Repeat on genuine Safari
  with local services on the same Mac where available. No cross-machine
  listener. Record browser build, OS build, KSP/kRPC and mods, exact page
  origin, protocol, bind address, port, CSP, origin list, server options,
  prompt wording, user decision, timestamps, outcome and console category.
  Keep identifying data, screenshots of saves and raw telemetry private.
- A public-address-space HTTPS page needs its own review. The unchanged
  production and preview policies should block a socket. Inspect their
  headers without injecting code. If a separate controlled HTTPS-origin
  experiment is approved later, use a minimal synthetic-only test page,
  exact origin, fixture and explicit user gesture. Record mixed-content
  errors, worker support, local-network grant, refusal, revocation and
  retry after browser restart. Never point a hosted experiment at KSP.
  The current PR supplies no hosted client or public-origin result.
- In the game UI, use ordinary flight, pause/resume with each server pause
  setting, physics and high rails warp, quickload to earlier UT and a
  different disposable save at later UT. Check advancing, stationary and
  reversing clocks, loading gaps and invalidation. Do not send RPC commands
  for these actions. Check Kerbin, Mun, Minmus and a vessel orbiting Mun as
  described above, both loaded and distant. Switch vessels, dock, observe
  loss or recovery of an object and transition through the tracking station
  and main menu. Recheck identity after each change.
- Stop and restart kRPC, quit KSP, refresh, interrupt a read and suspend
  the browser. Confirm old data never reappears as live, no automatic retry,
  server client/stream counts return to baseline and reconnect starts with
  a fresh inventory. Use only synthetic inputs for malformed values and
  version mismatch. Do not exercise game setters.
- For each of 1, 50 and ~200 vessel saves compare three 60 s periods each
  with the probe off, UT only and one selected vessel. Use the same camera,
  scene, physics settings and warp. Record median/p95 frame time, kRPC info
  counters, browser and KSP CPU and working set (Task Manager), sample ages,
  UT skew, connection/enumeration timings, dropped reads and paused behavior.
  Repeat with normal mods separately. Review material changes against the
  idle baseline with the maintainer. A passing fixture is insufficient.

## Architectural recommendation

Keep [PR 05](../V2_ROADMAP.md) transport-independent. Model fresh, stale,
unavailable and disconnected observations in deterministic mocks with
session, system, source, frame, UT and receipt time. Preserve
[canonical conversions](../../src/utils/gameTime.ts) (Kerbin Y1 D1 at
zero, 426 six-hour days, RSS Gregorian 1951-01-01 epoch) and independent
live, manual and hypothetical clocks. No writes from telemetry to
[planning](../../src/planning/store.ts) or its
[autosave subscription](../../src/planning/workingPlanPersistence.ts).
Never put credentials, connection state or live data into plan storage,
share fragments or exports. A future compatible snapshot copy would need
explicit user action.

- Signals can compare labeled observations in one frame at compatible UT
  and settings. Preserve independent phase, fixed angles, date drafts and
  sampling windows. Hide stale endpoints and retain standalone calculations.
- Timeline can derive countdowns from explicitly selected live UT, suspend
  on loss and re-evaluate after a new session. Never complete events on warp,
  overwrite dates or write alarms, maneuvers or game state.
- For #92, verify hierarchy, units and provenance against the
  [reference resolver](../../src/data/planetaryReferences.ts). Observed
  physical data cannot establish reviewed transfer costs.

PR 14 implements the direct provider behind the transport-independent
interface. Review its telemetry procedure allowlist and surface this
disclosure at connection time: “The planner only requests telemetry.
kRPC does not limit approved clients to read-only access.” Validate browser
permissions, real-game data, frame accuracy and lifecycle before public
activation. PR 15 and the live portion of PR 20 depend on that validated
provider. PRs 03–13 and other independent work can proceed while game
testing is pending. The separate local companion and telemetry-only mod
options would add installation or maintenance costs and are outside the
approved direction. Offline reference import is independent of live updates.

## Regression and isolation · F

Root lint, forced TypeScript build, 1,907 tests in 82 files, 59 Node and
23 Python deployment tests passed. Replayed all nine
[v1 compatibility cases](../../src/planning/v1Compatibility.test.ts)
and 36 local production desktop/mobile checks (header links, SEO, working
plan notice). The isolated package passed strict TypeScript and nine tests.
The [production artifact validator](../../.github/scripts/cloudflare-build.mjs)
returned the [v1.3.0 baseline](../V1_3_0_BASELINE.md) site digest
`9b3121111e119cbaf4e36241d9ab510011d184f6e837449086ca6fc96ac5ca93`.
The original large-chunk warning remains. No application import, public
asset, Vite entry, root dependency, CSP, deployment rule or persistence
change. The isolated package needs its own `npm ci --ignore-scripts` and
`npm test`. Root CI does not run the optional fixture or vendor matrix.
Check the PR for hosted full regression, preview and managed CodeQL results.
