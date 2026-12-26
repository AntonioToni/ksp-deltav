# PR 13 — Interactive orbital relay planning

Signals can place and edit interplanetary relays in the existing Analysis map. **Place relay** opens a preview, with optional radius and phase inputs. Click or tap empty space, then confirm. Pan, pinch and wheel zoom remain camera gestures. Select a relay to see its track and connected hops. Drag a relay or use **Edit selected orbit** to propose a change. Escape or Cancel discards the preview. The relay card in Setup owns antennas, arrays, order and removal. Body relays and orbital relays share the three-slot limit.

## Placement regions and propagation

Supported placement regions are derived from the reviewed orbital catalog. The route must share a stellar frame with a known radius, gravity, direct planet elements and planet spheres of influence. Where a reference gives masses and a semi-major axis instead of an SOI, the planner derives the patched-conic SOI as `a × (μplanet / μstar)^(2/5)`. The outer limit is the largest direct planet apoapsis plus that planet's exclusion radius, maximized across the planets. A nested single-star region would additionally be bounded by its verified stellar SOI. This policy replaces the prototype's percentage margin with one derived from the reference data.

| Configuration | Region | Approximate outer radius |
| --- | --- | --- |
| Stock | Kerbol | 113.67 Gm |
| Outer Planets Mod | Kerbol | 675.76 Gm |
| Real Solar System | Sun | 7,288.44 Gm |

Placement rejects a point inside the star or a planet's SOI at the inspection epoch. It also rejects a point when clearance cannot be evaluated. Stock and OPM may share body names, but use their own configuration-specific region. The current Kcalbeloh configurations and their wormhole variants have companion, binary or black-hole frames or lack a verified stellar boundary. Custom imports lack reviewed physical/orbital references. These checks are per frame. Existing body-based Signals remains available. Local planetary orbits and multi-star dynamics are outside the placement model. An accepted orbit carries no guarantee of long-term SOI clearance, orbital stability or deployment feasibility.

The versioned plane is `stellar-xy-prograde-v1`. A position starts at its authored phase and follows positive angles from +X toward +Y in the pinned Cartesian frame. The renderer projects this onto the screen with a Y inversion. Propagation uses the existing Keplerian routines with zero eccentricity and inclination and `T = 2π√(r³/μ)`. Each relay owns its own radius and epoch. Confirming a drag changes only that relay and re-epochs it at the exact inspected UT. Fit includes placed tracks and points when requested, while presentation changes preserve the current camera.

## Evaluation and sampling

Celestial endpoints resolve through the body hierarchy. The orbital adapter adds the independently propagated Cartesian position to the resolved parent origin. Both endpoint types then feed the same 3D position table, distance and segment-occlusion evaluator. The parent star remains a possible blocker for an orbital relay. Only a genuine body endpoint gets the existing endpoint exclusion. Unknown blocker data qualifies availability. The existing CommNet and Kerbalism radio, directional antenna-array, DSN, minimum-rate and path aggregation logic is reused. Best available compares the direct link with the single configured ordered chain.

A placed chain needs Actual orbits and an in-game date. The explicit mode transition retains historical phase and manual drafts. The possible-alignment envelope remains available for supported body-only plans. A dated chain has a finite window of 241 scheduled samples. Its orbit preset uses the longest relevant body or relay period. Window or geometry changes invalidate the scheduled work. Radio changes reevaluate the compatible sampled geometry. The exact selected date is evaluated separately. Previous and Next step between distinct sampled blockages in the displayed route, with no wrap. A long window can miss brief events. Path ranges in Results summarize the dated samples.

## Persistence and rollback

- Body-only working, named and portable plans retain version 1. Mixed routes use snapshot version 2. Relay rows are `{ kind: "body", id, bodyId }` or `{ kind: "orbit", id, orbit: { systemId, parentId, plane, radiusM, phaseRad, epochS } }`. Loadouts remain keyed by stable relay ID. A version 2 link uses the existing size and compression policy with a `#plan=2.` prefix.
- The IndexedDB schema version stays at 1. The first orbital save claims the separate `working/current:orbits-v2` slot. The newer reader prefers that slot and uses its own revision gate. Later body-only writes and tombstones from that working session stay isolated. The released client reads and writes only `working/current`, so it can still open and edit its working draft during rollback. Newer clients recover the isolated revision after returning. Each slot contains an independent whole working plan.
- Named v2 records use their existing store and revision gate. The original reader rejects the record version before granting a usable rename, delete, update or open action. A newer reader can reopen the named plan. Version 1 rows continue to round-trip through the existing reader and writer.
- The planetary identity and reference fingerprint guard the stored dependencies. Unsupported planes and incompatible references stay recoverable through the normal protected-plan states. The legacy CommNet UI recognizes the route and directs users to Signals without dropping the authored relay rows. Cartesian positions, camera, sample caches and telemetry stay transient.

## Verification and handoff

The 17 Gm and 45 Gm Stock tests compare the derived periods with an independent analytic formula and compare epoch, quarter-period, reverse-quarter, full-period and 4,096-revolution positions. Position tolerance is `radius × 10⁻¹¹` to cover numeric error in large UT offsets. The 3D reference fixture independently checks an inclined endpoint separation and the star blocking a segment between two orbital relays. Release-format working, named and portable fixtures are kept unchanged.

Future telemetry adapters can supply a position in the same resolved frame and UT with provenance and validation. An observed vessel remains distinct from an authored circular planning relay. Provider connectivity, observation framing and live integration belong to PRs 14–15. See the [production captures](../assets/orbital-relay-review/README.md).

A local same-origin Chromium rehearsal loaded the frozen v1.3.0 build at `bc1e789` alongside the new build. The old release saved and then cleared a Mission route in its original slot, while rejecting the newer named plan. The new build recovered the mixed three-relay working route with the original identity, order, radius, phase and epoch, and showed the unchanged orbital named plan as available to open. Automated browser coverage separately checks that an old-slot tombstone leaves the orbital draft intact and that removing its last orbital relay keeps subsequent working revisions isolated.

A warmed local measurement of the 241-point Stock mixed-chain geometry and radio evaluation had a median of 14.3 ms across five sweeps. The median exact evaluation was 0.043 ms over 240 positions. This measures the calculation in isolation. During the browser review the plotted line stayed unchanged across 12 cursor steps.
