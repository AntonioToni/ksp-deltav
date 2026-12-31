# 19E · Inspect one event without leaving Timeline

**Keep Timeline mounted and give inspection its own map.** The player chooses the event and its mission’s independent Signals copy. A second camera can pan, zoom and select a link without touching the camera or inline editor in the player’s working Signals plan. Use **Return to Timeline** to drop the read-only view. No import, saved-date change, URL payload, event update or automatic completion.

## What runs

- [Inspection](Inspection.tsx) renders the production [SignalOrbitMap](../../../../src/components/signals/SignalOrbitMap.tsx) with a new camera, body-navigation provider disabled and no placement controls. Path fits the link and relevant tracks. System adds supported context with [systemTracks](../../../../src/components/signals/signalOrbitScene.ts). Both are XY projections of one 3D calculation. Enlarged markers and frozen-parent tracks cannot establish line of sight by eye.
- [inspect](inspect.ts) checks the selected campaign’s calendar and fingerprints through [checkSystem](../../../../src/campaign/system.ts) with an empty installed-pack adapter. [validatePlanningSnapshot](../../../../src/planning/snapshots.ts) decodes a detached plan. Receiving endpoint, shared radio, effective DSN, directional loadouts, range multiplier, occlusion factor and orbital overrides follow [InterplanetaryPlanner](../../../../src/components/InterplanetaryPlanner.tsx). Only the **evaluation** uses the event’s UT. The [saved UT and window](../../../../src/planning/signalTime.ts) never change.
- The [direct engine](../../../../src/utils/orbitalSignals.ts) receives exact UT seconds. [stamp](../../../../src/timeline/clock.ts) formats the campaign date. The result is a model of body endpoints, without a vessel orbit, ground station horizon or evidence of actual deployment. A deployment release does **not** create a Signals relay.
- The route through Eve below is a separate [path engine](../../../../src/utils/signalPath.ts) probe. The sheet rejects plans containing relays instead of reporting only the direct baseline. A shipping version should share the controller’s directed path projection with [useSignalPathInspection](../../../../src/components/signals/useSignalPathInspection.ts). Preserve authored ordering and loadouts, orbital relay epochs and placement, and best, forced or automatic network selection. Recompute the selected point, including unknown local visibility and blockage. Never infer availability from an envelope. The older [PR 12 inventory](../../PR12_SIGNALS_WORKSPACE.md) predates the [version 2 orbital and version 3 network inputs](../../../../src/planning/snapshotInputs.ts). No new format is needed to read them.

## Recovery

Open **Try other conditions** to substitute isolated examples. A missing Signals section, missing custom installation, changed reference fingerprint, different campaign system, unavailable orbital solution, unscheduled or invalid date, phase or manual geometry and changed event all withhold the result. Explicit dated circular reference mode works and is labelled. An unexpected fallback from actual to circular requires review. Restore the original installation before rechecking a custom system. The example changes system evidence to request a missing installation. The probe never reads local packs. Revalidate both event and association on invalidation or history traversal. Never carry the previous result across a new selection.

In production, leave a dirty Timeline editor under [useLeaveGuard](../../../../src/timeline/session.ts) and [guardTraversal](../../../../src/app/navigation.ts). Return focus to the same event, or the nearest remaining event if deleted. An opaque, session-scoped history entry can expire on reload, like [body navigation](../../../../src/app/bodyNavigation.ts). No plan selection should be guessed from an expired entry. Working playback and camera in the integrated study are synthetic state. [SignalInspectionBar](../../../../src/components/signals/SignalInspectionBar.tsx) can stop real playback on inactivity. [18F proposals](../../PR18F_SPATIAL_RELAY_PLACEMENT.md) can expire on navigation or blur. If an edit, proposal or running session cannot stay intact, refuse the transition and let the player deliberately finish or pause. Do not promise to reconstruct ephemeral state on another route or across refresh.

## Local probe

From the repository root with the locked installation, run

```sh
node_modules/.bin/vitest run --reporter=verbose --config docs/design/pr19a-prototype/vitest.config.mts docs/design/pr19a-prototype/signals
```

[19 checks](inspect.test.ts) passed. At Y1 D426 05:50:00.5, UT 9201000.5 s, the entire direct engine result matched an independent call with Stock Kerbin receiver A at 250 G and Duna transmitter B at 100 G. Distance was 10,861,334,999.993963 m, raw signal 98.64920586706849%, modelled available. The forced route via a separate RA-100 at Eve gave 84.19436079045398%. Its direct baseline matched to 12 decimal places. Additional cases reverse direction, use an array, apply a 90° mean anomaly override, and preserve the original copy at UT 0.

Node 24.19.0, single-file Vitest run. After fixture creation, each of 31 iterations took a synchronous direct measurement and then timed the complete async read with validation, second calculation and scene construction. No React render, repository transaction or browser I/O. The first complete measurement benefits from the prior engine call. Warm values use nearest ranks 15 and 29 of 30. These observations are diagnostic only.

| Operation | First ms | Warm median ms | Warm p95 ms |
| --- | ---: | ---: | ---: |
| `calculateOrbitalSignal` | 3.63 | 0.26 | 0.68 |
| `inspect` | 17.32 | 2.40 | 4.28 |

In a separate Chromium 154 render of the component with the study theme, the original floating camera controls covered part of the lower orbit at 320 × 568. Below 600 CSS px the study moves them into a 48 px row beneath the map, preserving room to inspect the full arc. The trade-off is more scrolling. Touch-emulated System, zoom, Fit and the missing-copy example worked. The projected markers and hop still have smaller hit targets than the buttons. This check covered the component alone.
