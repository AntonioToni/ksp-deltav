# Spatial placement · coordinate and eligibility probes

**Both System and Path can resolve stellar XY coordinates.** The deciding factors are a dated scene, a shared supported stellar region, and a point clear of that region’s exclusions. Camera scope alone cannot answer any of these questions.

## Reproduce

Run from the repository root with Node 24 and the locked dependencies. The regular Vitest configuration collects `src` only. This disposable configuration runs [the eight review tests](spatial.test.ts) without changing application discovery.

```sh
study="$(mktemp -d)"
printf '%s\n' "export default {test:{include:['docs/design/pr18e-prototype/spatial.test.ts'],maxWorkers:1,fileParallelism:false}}" > "$study/numeric.config.mjs"
npx --no-install vitest run --reporter verbose --config "$study/numeric.config.mjs"
```

All eight passed against `7e2a88a`. The table uses **algebraic camera fixtures** and the actual catalogue, tracks, placement validator and route evaluator. Browser measurements are separate. A 9 × 7 grid samples the centers of equal cells, including any pixels occupied by objects. Counts measure valid coordinates. Object menus still have priority on screen.

| Dated pair · UT seconds | System Mm/CSS px · valid /63 | Path Mm/CSS px · valid /63 | Valid across three fixtures /189, System · Path |
| --- | ---: | ---: | ---: |
| Stock Kerbin → Duna · 0 | 519.74 · 32 | 121.11 · 63 | 97 · 167 |
| Stock Kerbin → Mun · 12,345.625 | 519.74 · 32 | 0.0702 · **0** | 97 · 14 |
| OPM Kerbin → Sarnus · 53,450.125 | 3,086.74 · 32 | 734.01 · 63 | 98 · 165 |
| RSS Earth → Mars · −0.5 | 32,342.93 · 32 | 1,207.09 · 63 | 99 · 189 |

The first two columns use a 720 × 400 fit. The third also includes 302.75 × 211.25 at 2.5× zoom and 628 × 196 at 0.45×, both panned, with CSS transforms of 1.125× and 0.8×. The fixtures include fractional offsets, scroll and letterboxing. One megameter (Mm) is 1,000 km. A single CSS pixel in the Stock System example represents about 520,000 km. At 10× zoom that drops to about 52,000 km. Prefer Path or zoom for picking, then numeric entry for precision.

**Local-frame trap.** All 63 fitted Kerbin → Mun Path samples fell within Kerbin’s sphere of influence. Its scene origin is Kerbin. Kerbol’s position in that scene changes over time. Only the zoomed-out and panned local fixture admitted points. Suggest switching to System and picking again when this happens. Silently selecting a planet-centric orbit would change the physical model.

## Error budget

- Each grid point passes through a simulated inverse screen transform and the map’s inverted-Y algebra. Subtract the current stellar XY origin, then take `hypot` and `atan2`. [The existing preview](../../../src/utils/orbitalRelay.ts) validates one relay at that epoch. [The actual route evaluator](../../../src/utils/orbitalSignals.ts) then samples the authored relay in the route frame. An independent ruler from the top-left world coordinate converts it back to CSS px through the original camera.
- Of **1,512** probes, **926** were valid. The other **586** yielded an explicit stellar, planetary or outer-boundary error. Nearest-rank absolute error in CSS px was **5.68 × 10⁻¹⁴** median, **2.22 × 10⁻¹³** p95 and **2.05 × 10⁻¹¹** worst. These numbers exclude browser event quantization, painted marker size, formatting and any later reframe.
- At epoch, one quarter and one full independently calculated period, compare the parent-relative vectors to `(x,y,0)`, `(−y,x,0)`, `(x,y,0)`. All **2,778** comparisons had error below **3.02 × 10⁻¹⁵** of orbital radius. The period is 2π√(r³/μ). The probes check the moving Kerbol origin and a synthetic star at (7, −3, 25), keeping its Z plane. Both ±π and signed zero give equivalent positions. Negative controls with a reversed Y, omitted origin or quarter-period epoch shift each miss by over one pixel at 1 m/px.
- At a synthetic origin of 10¹⁶ m, adding 5 m then subtracting the origin returns 4 m. For extreme frames, reject unresolvable proposals if their evaluated reprojection misses by more than one CSS px. Preserve unrounded radius and phase independently until the corresponding input changes.

## Gates for both scopes

| Configuration or state | Decision and reason |
| --- | --- |
| Listed Stock, OPM, RSS pairs | Permit actual dated scenes with complete positions. Require valid point, antenna and free slot. |
| Stock or OPM + Kcalbeloh, portals on or off | Reject all six tested pairs per composition. Kerbin → Duna, Kerbin → Rouqea and Rouqea → Onrefni encounter the companion restriction under Kerbol. Simetra → Simeht and Anneheg → Anehta likewise encounter non-planet children under their stellar parent. Maelg’s Mehtna → Meiuqer lacks a reviewed nested outer bound. Wormholes never enter the [orbital catalogue](../../../src/data/signalOrbitalCatalog.ts). |
| Missing shared frame or unverified custom copy | Reject. Matching labels cannot supply gravity, radius, hierarchy or planet exclusions. A black hole or barycenter alone supplies no stellar plane. A synthetic nested star with a reviewed 70 m SOI caps the 108 m nominal extent at 70 m. |
| Phase, circular, manual distance, nonfinite time, incomplete geometry | Reject the shortcut. A direct link with missing inclination even returns a successful **circular fallback**, while the placed path fails. Require resolved Actual geometry and a fresh point after any mode transition. |
| Exclusion boundaries | Reject radius ≤ stellar radius or > outer bound. Equality at the outer bound passes if clear. A planet’s exclusion rejects 3D separation ≤ max(SOI, planet radius). The synthetic 8 m exclusion rejects equality, yet a projected coincidence with 9 m vertical separation passes. Missing planet position rejects placement. This tests clearance only at the inspection epoch. |
| Capacity and compatibility | [Radio validation](../../../src/utils/signalPath.ts) accepted 0–3 intermediate rows in authored order and rejected 4 or an empty antenna catalogue. A mixed body/placed route retained its precise orbit, IDs and loadouts through [portable capture and validation](../../../src/planning/snapshots.ts) with RA-100 and RA-2. An altered system ID failed. This probe uses a v2 ordered plan in memory. First-relay automatic networks use the existing v3 path. |
