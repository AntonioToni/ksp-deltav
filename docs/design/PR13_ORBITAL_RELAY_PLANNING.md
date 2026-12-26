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

## Automatic routing and dated inspection

New Signals networks evaluate the direct link and every eligible simple route through the configured relays. Three relays allow 16 routes and 13 directional edges. Geometry is resolved once per date and reverse edges share the same 3D blockage check. Antenna eligibility, DSN restrictions, attenuation, per-hop damping and the minimum science rate use the existing evaluator. The map, Results and graph use the same selection logic.

CommNet selects the strongest usable aggregate signal. Kerbalism selects the highest modeled bottleneck science rate when all usable candidates have comparable rates. If any usable candidate has an unknown rate, the entire comparison falls back to aggregate strength. Equivalent candidates prefer stronger signal, fewer hops and stable relay identities in traversal order. Results show the active hops and their weakest signal and science-rate bottleneck separately. **All links** exposes candidate connections, including non-adjacent relays. The default map focuses on the active path and direct comparison.

A placed network needs Actual orbits and an in-game date. The independent alignment envelope remains available for supported historical body-only routes. Automatic networks use Signal over time, where coherent positions allow each candidate to be compared. The chart plots active strength, direct comparison and Kerbalism's weakest-hop efficiency when applicable. It distinguishes direct blockage with a functioning alternative from a modeled network outage.

The dated sampler starts with 241 anchors and probes possible obstruction intervals with a conservative relative-motion bound on distance to the finite segment. It checks direct stellar blockage first, then other stellar links, then planets and moons. The proof uses the faster endpoint relative to the moving body and can subdivide a gap whose endpoints are both clear. Work is capped at 2,800 refinement positions, 120,000 probes and 640 additional plotted positions, with terminal near-contact probes at 0.25–20 seconds depending on window length. Cancellation and stale-result protection follow the existing sliced schedule. Exact inspection does its own evaluation and never inherits an interpolated result or a sampled route. Previous and Next step among separate sampled interruptions in the selected window with no wrap. Unresolved intervals are labeled. Short or grazing interruptions, range changes, and route switches between plotted times may be missed.

## Persistence and rollback

- Historical version 1 body plans and version 2 orbital plans retain their direct-versus-ordered or forced-route policies. **Use automatic path selection** explicitly adopts the new policy in Signals. Newly authored networks default to it.
- Automatic plans write version 3 with `pathMode: "network"` and the existing discriminated body and orbit rows. That policy stays independent of route order, geometry, relay identity and saved epochs. The transport uses `#plan=3.` with the same size/compression checks. Removing every relay leaves a version 1 direct plan. Scope-filtered exports without Signals stay version 1.
- IndexedDB stays at database version 1. Version 2 and 3 write to the existing isolated `working/current:orbits-v2` slot. Older production clients only read and write `working/current`. Their normal edits and tombstones cannot overwrite the isolated slot. Later body-only saves stay isolated after the slot has been claimed.
- Unsupported snapshots do not open. A named record with valid metadata keeps its label and disabled Open action even if its nested snapshot has a future version. It is separate from records with unreadable metadata. Planetary reference and custom-pack fingerprints retain their existing protections.
- Legacy CommNet retains historical body-based workflows and directs automatic or orbital plans to the full Signals workspace without discarding authored inputs. Selection, time-driven rerouting, graph navigation and placement previews stay transient.

## Verification and handoff

The 17 Gm and 45 Gm Stock tests compare the derived periods with an independent analytic formula and compare epoch, quarter-period, reverse-quarter, full-period and 4,096-revolution positions. Position tolerance is `radius × 10⁻¹¹` to cover numeric error in large UT offsets. The 3D reference fixture independently checks an inclined endpoint separation and the star blocking a segment between two orbital relays. Release-format working, named and portable fixtures are kept unchanged.

Future telemetry adapters can supply a position in the same resolved frame and UT with provenance and validation. An observed vessel remains distinct from an authored circular planning relay. Provider connectivity, observation framing and live integration belong to PRs 14–15. See the [production captures](../assets/orbital-relay-review/README.md).

A local same-origin Chromium rehearsal loaded the frozen v1.3.0 build at `bc1e789` alongside the new build. The old release saved and then cleared a Mission route in its original slot, while rejecting the newer named plan. The new build recovered the mixed three-relay working route with the original identity, order, radius, phase and epoch, and showed the unchanged orbital named plan as available to open. Automated browser coverage separately checks that an old-slot tombstone leaves the orbital draft intact and that removing its last orbital relay keeps subsequent working revisions isolated.

A warmed local measurement of the 241-point Stock mixed-chain geometry and radio evaluation had a median of 14.3 ms across five sweeps. The median exact evaluation was 0.043 ms over 240 positions. This measures the calculation in isolation. During the browser review the plotted line stayed unchanged across 12 cursor steps.


### Final refinement evidence

The Stock fixture uses Jool with RA-100, Kerbin with DSN level 3, and three Kerbol-centered relays sharing a 45 Gm radius at phases −120°, 0° and 120° at UT 0. The independent reference also checks the geometric occultation against a denser sampling of the same coarse gap. Over the 104,661,432-second Jool orbit, the anchors near UT 1,308,268 and 1,744,357 were both clear. A Kerbol interruption was refined near UT 1,617,675 and was also found in the one-year window. At UT 1,650,000 the exact direct link is blocked and the network uses a subset of the configured relays. This fixture exercises a narrow event missed by the old uniform series.

For a three-relay Stock CommNet measurement using RA-100 at every node, the warmed median for the full refined sweep and routing was 123.7 ms over five passes, versus 14.3 ms for the earlier 241-point ordered benchmark with less work. The exact median was 0.069 ms over 240 positions. The full window used 2,800 pose calculations and 6,982 probes during refinement and produced 557 plotted points. The one-year window used 2,800 poses and 15,712 probes, producing 543 points. Both hit the position budget and display sampling limitations. The scheduler slices this work and exact scrubbing reuses the prepared geometry and sample cache.

Final focused validation included the repository-wide lint, production build, 167 tests across the affected geometry, radio, persistence and compatibility suites, and affected desktop/mobile Chromium cases. Browser playback crossed a Kerbol obstruction and selected a relay without changing the saved working revision. The two Signals chunks increased from 57.64 kB to 59.98 kB gzip.

The same-origin rollback rehearsal was repeated for version 3 against the frozen v1.3.0 build. Its working plan was cleared in the old slot, while the development build still recovered the original three relay definitions and identified the unchanged version 3 named plan as available.
