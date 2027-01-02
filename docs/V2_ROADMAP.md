# v2.0.0 — Mission Control roadmap

[Issue #112](https://github.com/AntonioToni/ksp-deltav/issues/112) owns the
approved direction, proposed order and release gates. It numbers 23 deliveries
without naming eight implementation phase boundaries. The eight groupings below
are a working index. Split large changes, combine tightly coupled work and
revise dependencies after evidence or review. Numbers are planning IDs.
Use the existing issues. See the [architecture](ARCHITECTURE.md) for design
contracts and [v1.3.0 baseline](V1_3_0_BASELINE.md) for comparison cases.

**Required** work includes standalone operation, five workspaces, manual
planning parity and a documented feasibility decision for KSP Mission Planner.
Only 14, 15 and 20 depend on a positive live-integration decision.
21 is nonblocking research. Each PR runs the [branch checks](DEPLOYMENT.md#v2-integration)
plus the specific validation below. For UI work, inventory real controls and
results first and verify keyboard, touch and responsive behavior before sign-off.

## Phase 1 — Foundations and feasibility

| PR and objective | Owner · prerequisites | Scope | Validation | Complete when |
| --- | --- | --- | --- | --- |
| 01 Establish development foundations | #112 · verified v1.3.0 | Integration branch, CI, preview boundaries, contracts and frozen fixtures | Compare release assets, run regression and deployment checks, observe first PR events | Reproducible baseline and protection/publication prerequisites are recorded. Verify external gates before feature merges. |
| 02 Decide direct kRPC feasibility | [#93](https://github.com/AntonioToni/ksp-deltav/issues/93) · 01, parallel with 03–05 | Isolated prototype and version, protocol, license and browser matrix | Record loopback and authorization evidence, accepted permission limitation and pending real-game tests | [Reviewed decision](research/KRPC_DIRECT_FEASIBILITY.md) approves direct development conditionally. PRs 03–09, 12–13 and other independent work can continue. |

## Phase 2 — Shared planning services

| PR and objective | Owner · prerequisites | Scope | Validation | Complete when |
| --- | --- | --- | --- | --- |
| 03 Extract lifecycle | #112 · 01 | [PlanningLifecycle](ARCHITECTURE.md#planning-lifecycle-pr-03) owns restoration, recovery, imports and global plan dialogs | StrictMode, cold start, replacement, pending shares, storage failures, competing edits and named copies | One owner restores before writes and existing flows behave identically. |
| 04 Share configuration | #112 · 03 | [Shared radio slice and read-only pack references](ARCHITECTURE.md#shared-planning-configuration-pr-04) with independent planner selections | Standalone Signals, seven systems, custom packs, radio profiles, session changes and unopened slices | Values match fixtures and visiting one tool leaves unrelated drafts untouched. |
| 05 Separate time and observations | #112, #93 · 03–04 | [Manual, observed and inspection time](ARCHITECTURE.md#time-and-transient-observations-pr-05), transient provider contract and synthetic fixture | Calendar edges, phase/date anchors, stale and late reads, session invalidation, storage spies and frozen v1 round trips | Inspection stays independent. Observations cannot autosave. Version 1 remains readable and writable without migration. |

## Phase 3 — Shell and responsive layout

| PR and objective | Owner · prerequisites | Scope | Validation | Complete when |
| --- | --- | --- | --- | --- |
| 06 Preserve navigation state | #112 · 03–05 | Typed routes, shell, lazy boundaries and static metadata. Coordinate trusted artifact validators before new HTML. | Direct loads, aliases, history, fragment recovery, canonicals, sitemap and preview archive checks | All entries are reachable and back/forward preserves working inputs and write gates. |
| 07 Standardize panel behavior | #112 · 06 | Reusable panel layout, mobile bottom navigation and expandable sheets | Focus, reduced motion, gestures, 44 px controls, keyboard-open, tablet and short landscape | Primary actions remain accessible without accidental overflow or gesture-only controls. |

**06 evidence.** Trusted route support landed in [#120](https://github.com/AntonioToni/ksp-deltav/pull/120)
and was synchronized in [#122](https://github.com/AntonioToni/ksp-deltav/pull/122).
[06B](ARCHITECTURE.md#persistent-shell-and-navigation-pr-06b) implements
the shell and six entries. [Registry tests](../src/build/plannerRoutes.test.ts),
[workspace tests](../e2e/workspaces.spec.ts), [import tests](../e2e/plan-sharing.spec.ts)
and [deployment smoke](../e2e/deployment-routes.spec.ts) cover the handoff.
See the [desktop and mobile review](assets/workspace-review/README.md).
Existing planner
adapters, read-only body data and the Timeline empty state leave the later
layouts, library, campaigns and live provider in their original rows.

**07 evidence.** The [responsive layout contract](ARCHITECTURE.md#responsive-workspace-layout-pr-07)
defines the shared header, bottom navigation, panel behaviors and visual
conventions. Mission exercises the pinned desktop dock, compact mobile
setup and replacement results panel. The cleanup makes planetary configuration
global, replaces decorative selection borders with surface fills, and keeps
the legacy combined CommNet view under About. Preserve meaningful provenance
and warnings while keeping recurring controls and workspace layouts usable.
See the [review gallery](assets/responsive-review/README.md)
and [interaction tests](../e2e/workspace-layout.spec.ts). Physical Safari
and keyboard checks remain outstanding. Review the running preview and
gallery before merging 07. Start 08 after merge.

**08A design and regression stabilization.** The desktop comparison on real
missions selected the pinned bottom dock. The chronological itinerary uses
selective portraits at planned checkpoints. Shared About and planetary
switch regression corrections landed separately on the same draft branch.

**08B implementation.** Keep mobile Setup, replacement results and persistent
budget. The desktop dock uses compact trip controls above paired endpoints.
Show the base and reserve inside budget details and the itinerary. Keep source
and adjustment dialogs on the existing planner state and preserve the map
and camera. See the [design record and implemented gallery](design/PR08_MISSION_WORKSPACE.md).

## Phase 4 — Mission and Network

| PR and objective | Owner · prerequisites | Scope | Validation | Complete when |
| --- | --- | --- | --- | --- |
| 08 Migrate Mission | #112, [#60](https://github.com/AntonioToni/ksp-deltav/issues/60) · 07 | Real map, configuration, summary and chronological breakdown | Stops, repeated visits, reverse trips, assistance, allowances, totals and pan/zoom | Every prior input, cost, source and map interaction has a verified equivalent. |
| 09 Combine Network & Deployment | #112 · 04, 07 | Manual inputs, presets, ring and deployment diagrams with shared results | Arrays, modes, rotational extrema, margins, resonances, preset adoption and reload | Manual plans preserve inputs, local coverage, costs and release timing. |
| 10 Find feasible constellations (deferred) | [#26](https://github.com/AntonioToni/ksp-deltav/issues/26) · 04, 09 | Bounded deterministic local circular equatorial search using existing engines | Independent small-grid oracle, worst rotation, bounds, occlusion, SOI, science availability, ranking, no solution and timing | Every result satisfies constraints with explicit resolution, scope and failure reasons. |
| 11 Compare and apply candidates (deferred) | #26 · 09–10 | Optional dialog, comparison, explicit apply and guide | Cancel, apply, edit, save/share, stale inputs, keyboard and touch | Only a confirmed candidate changes manual inputs. Local coverage and deployment burns are clearly scoped. |

PR 09 implements the combined manual workspace under the persistent shell.
See the [design record and implemented gallery](design/PR09_NETWORK_DEPLOYMENT_WORKSPACE.md)
for layout, compatibility boundaries and focused verification.

**Release scope adjustment.** PRs 10 and 11 and [issue #26](https://github.com/AntonioToni/ksp-deltav/issues/26)
are deferred to a prospective v2.1.0. Both PR numbers remain reserved and
the issue remains open. The v2.0.0 release gates cover manual Network &
Deployment workflows. Continue with PR 12 using the existing roadmap numbers.

After PRs 12 and 13, evaluate whether Signals could recommend antenna
loadouts, estimate workable science transmission targets or availability
windows, or suggest intermediate relay configurations. This is future
exploration with no implementation commitment or v2.0.0 release gate.

## Phase 5 — Signals and conditional telemetry

| PR and objective | Owner · prerequisites | Scope | Validation | Complete when |
| --- | --- | --- | --- | --- |
| 12 Migrate Signals | [#90](https://github.com/AntonioToni/ksp-deltav/issues/90) · 04–07 | Full page with existing endpoints, graphs, geometry modes, relays and results | Phase/date, manual distance, overrides, multi-hop direction, blockage and Kerbalism regressions | All prior inputs, modes and numeric outputs survive navigation and sharing. |
| 13 Make orbital inspection interactive | #90 · 12 | 2D projection, interactive relay placement, circular prograde propagation, shared positioned endpoints, compatible UT inspection and versioned persistence. | Verify frame, placement, period, bounded-window sampling, 3D links, accessibility and working/named/portable compatibility. | Authored relay paths restore and validate; inspection agrees with engine results. |
| 14 Implement the direct kRPC provider | #93 · 02, 05 | Explicit loopback connection, exact origins, manual approval, local processing, reviewed read procedure allowlist, permission disclosure and bounded coherent vessel observations | Verify browser, real-game telemetry, orbital accuracy, denial, revocation, stale sessions and offline startup | Validated provider for PR 15 and live PR 20. Public activation requires release validation. |
| 15 Inspect live Signals, conditional | #90, #93 · 13–14 | Live UT, body/vessel discovery, compatible vessels and freshness in the shared Signals view | Frame comparisons, save changes, missing values, manual fallback and explicit snapshot copy | Compatible positions are distinguishable from estimates. No implicit plan writes occur. |

The [PR 12A Signals review](design/PR12_SIGNALS_WORKSPACE.md) coordinates the
map-first design across PRs 12 and 13. PR 12B implements Setup, Analysis and
Results with existing body-based calculations and a shared controller. New
Signals plans use date-first inspection and selectable windows with bounded
sampling. Existing phase and forced-path plans retain their version 1
semantics. [PR 13](design/PR13_ORBITAL_RELAY_PLANNING.md) adds validated orbital relay placement, circular
propagation and sharing.
PRs 14 and 15 retain
the separate provider and observation integration gates.

## Phase 6 — Body reference

| PR and objective | Owner · prerequisites | Scope | Validation | Complete when |
| --- | --- | --- | --- | --- |
| 16 Build the Body Library | #60 · 04, 07 | Hierarchy, search, portraits, stellar and orbital references, attribution and contextual navigation | Unit/parent checks, unavailable data, custom bodies, override separation and map focus | References are traceable, keyboard/touch accessible and consistent across workspaces. |

## Phase 7 — Campaigns and Timeline

| PR and objective | Owner · prerequisites | Scope | Validation | Complete when |
| --- | --- | --- | --- | --- |
| 17 Persist campaigns | [#91](https://github.com/AntonioToni/ksp-deltav/issues/91) · 05 | [Isolated campaign repository and JSON backups](design/PR17_CAMPAIGN_PERSISTENCE.md), stable IDs and revision checks. Consumed by PR 18B. | Lost updates, mixed tabs, unsupported versions, incompatible systems, backup and rollback | Independent campaigns round-trip with identity intact and no change to v1 storage. |
| 18 Schedule interventions | #91 · 07, 17 | [Hybrid study](design/PR18A_TIMELINE.md) and [standalone workspace](design/PR18B_TIMELINE.md), manual clock, Agenda, Checklist, filters and preparation buffers | Instant and unscheduled events, interval boundaries, status changes and overlapping missions | Conflicts concern interventions only and users control status and dates. |
| 18C Explore contextual actions | #112 · 18B | [Two isolated studies and a shipping recommendation](design/PR18C_CONTEXT_MENUS.md) for Mission and Signals | Matched tasks, geometry, keyboard, touch and build isolation | Maintainer reviews the action list and interaction contract. |
| 18C.1 Performance and test audit | #112 · 18C | [Measure planner latency and test cost separately](design/PR18C1_PERFORMANCE_AND_TEST_AUDIT.md) | Matched graph results, case inventory and two-worker shard evidence | Review remaining timeouts before 18D. |
| 18D Implement approved shortcuts | #112 · 18C, 18C.1 | [Mission points and visits, Signals bodies and orbital relays](design/PR18D_CONTEXT_ACTIONS.md) with a shared dialog and sheet | Live retargeting, cancellation, stale actions, native behavior and Timeline parity | Approved tasks preserve drafts, camera, direct manipulation and touch access. |
| 18E Explore spatial relay placement | #90 · 13, 18D | [Current placement and two isolated point shortcuts](design/PR18E_SPATIAL_RELAY_PLACEMENT.md) in Signals | Dated projection, exclusion boundaries, touch, keyboard and preview parity | Maintainer decides whether to add a shortcut and in which scopes. No product integration. |
| 18F Preview spatial relay placement | #90 · 18D, 18E | [Option B on eligible, paused Signals maps](design/PR18F_SPATIAL_RELAY_PLACEMENT.md) | Projection, exclusions, retarget, stale inputs, persistence and existing touch controls | Path and System preview a point immediately. Only editor confirmation adds a relay. |
| 19 Connect workspaces | #91 · 08–09, 12, 18 | [19A design study](design/PR19A_CROSS_WORKSPACE.md) · [19B independent plan updates](design/PR19B_TIMELINE_PLANS.md) · [19C reviewed route checklists](design/PR19C_ROUTE_CHECKLISTS.md) · [19D deployment releases](design/PR19D_DEPLOYMENT_RELEASES.md) · [19E inspect Signals at event time](design/PR19E_EVENT_TIME_SIGNALS.md) · [19F integration and Recheck](design/PR19F_CROSS_WORKSPACE_INTEGRATION.md) | Edit/delete source, explicit regeneration, engine comparison, unscheduled legs and return navigation | Snapshots remain stable, dates have evidence and inspection preserves work. |
| 19G Explore the welcome tour | 19F | [Welcome tour lengths and illustrations](design/PR19G_WELCOME_TOUR.md) for new and returning players | Compare matched captures, replay, startup suppression and production isolation | Timeline B approved with seven static screens. |
| 19H Introduce Mission Control | 19G | [Welcome tour and About replay](design/PR19H_WELCOME_TOUR.md) for all players, including v1.3.0 upgrades | Verify startup priority, storage isolation, history, responsive illustrations and workspace continuity | Production implementation for review. Device and assistive technology follow-up remains. |
| 20 Use live countdowns, conditional | #91, #93 · 14, 18 | Live campaign clock and session invalidation | Warp, reversal, quickload, disconnect, save/system mismatch and manual fallback | Countdown freshness is visible with no automatic completion, persistence or game changes. |

18D uses the approved cursor-anchored B+ review. Timeline remains a behavior reference. PR 19 retains reviewed
snapshot capture, regeneration, distinct route checklists, deployment releases
and opening Signals at an event. Reverse links need a separate decision.
PR 14 remains paused after Test 13A. PR 15 and live PR 20 remain deferred.

## Phase 8 — Research, hardening and release

| PR and objective | Owner · prerequisites | Scope | Validation | Complete when |
| --- | --- | --- | --- | --- |
| 21 Assess reference import, research | [#92](https://github.com/AntonioToni/ksp-deltav/issues/92) · 02, 04 | Investigate effective modded system data and local/offline paths. Scope any validated reference-only experiment separately. | Check hierarchy, units, rescaling, missing data and provenance against known systems | Report limitations and feasibility. Unsupported connections stay unpriced. This cannot block 22 or 23. |
| 22 Prove parity | #112 · core workspace PRs | Retire obsolete wrappers only after parity. Audit accessibility, responsiveness, SEO, performance and migration. | Full regression, direct routes, cross-tab recovery, preview isolation and upgrade/rollback/forward recovery | Inventories reconcile, regressions are resolved or explicitly reviewed and rollback is rehearsed. |
| 23 Release through review | #112 · 22 and release gates | Beta and RC feedback, fixes, guides, release notes and reviewed release PR into main | Validate the current merge, run all shards and review real desktop/mobile layouts and deployment evidence | Maintainer approves release after gates pass. Verify the deployed receipt and recovery path after release. |

PR 22 also reviews cross-workspace sidebar widths, metric typography, card padding
and radii, content gutters, graph and diagram labels, and secondary explanatory
text. The review should preserve room for interactive maps and graphs, including
the wider Signals center column.

### Scope limits

- **Stretch** — automatic antenna discovery, comparison with game-reported
  paths where meaningful, propagation of imported vessels and narrow planetary
  reference import. Each needs independent evidence and review.
- **Deferred** — maneuver/alarm import, background alarms, Kerbalism resource
  forecasting, automatic map generation or pricing, campaign URL sharing,
  global/polar constellation optimization and automatic interplanetary routing.
- **Excluded** — game control, centralized telemetry relay and weakening
  browser protections. Direct browser-to-kRPC is the approved transport.
  A companion app or custom telemetry mod is outside the current plan.
  Standalone planning remains available for any outcome.

## Release gates

1. Reconcile all v1.3.0 inventories and calculations across seven configurations,
   custom packs and radio profiles. Compare measured startup, interaction and
   calculation costs against the baseline. Explain material changes.
2. Require lint, strict TypeScript, unit/integration suites, desktop and mobile
   full regression, CodeQL, production build and artifact/deployment checks.
   Review privileged CI changes separately and keep main deployable.
3. Exercise direct and same-document routes, fragments, SEO, keyboard, touch,
   reduced motion, realistic desktop/mobile beta and RC layouts, and preview
   isolation. Verify working, named and portable recovery across tabs, rollback
   to v1.3.x and subsequent forward recovery with newer data preserved.
4. Gate public activation on supported-browser, real-game telemetry, orbital
   accuracy and lifecycle validation. Verify application-level read-only
   operation, authorization and local processing. The maintainer accepts
   the absence of kRPC-enforced read-only permissions. Review any failed
   required gate with the maintainer. Complete documentation, privacy,
   accessibility and performance review before the release PR is approved.
