# PR 09A — Network & Deployment workspace design

The maintainer approved the three-column workspace, shared Setup, Network results hierarchy and four compact views. The refined prototype opens both diagrams when the center has room, stacks them at typical desktop widths and places them side by side on wider centers. Deployment remains independently collapsible.

[Rendered review gallery](../assets/network-deployment-review/README.md) · [Prototype instructions](pr09-prototype/README.md)

## Why combine the existing views?

Network and Deployment already read the same relay plan. Their tabs repeat body and orbit fields, make it harder to check Network performance while planning the carrier orbit, and obscure the relationship between target orbit and release timing. Preserve the existing calculations, conditional warnings, geometric diagrams and supporting dialogs. Give shared inputs one editing location and keep both outputs within reach.

Planning context comes from the merged Mission shell and current [roadmap](../V2_ROADMAP.md), [architecture](../ARCHITECTURE.md) and [workspace issue #112](https://github.com/AntonioToni/ksp-deltav/issues/112). [Issue #26](https://github.com/AntonioToni/ksp-deltav/issues/26) informs future integration only.

## Desktop and compact layouts

| Region | Recommended behavior |
| --- | --- |
| Desktop Setup | Independently scrollable and collapsible. Keep body, radio profile, orbit altitude, relay count, relay antenna and surface-client antenna together. Retain Basic and Advanced. Advanced adds grouped radio, DSN and Kerbalism controls when applicable. Body data opens within Setup with a clear way back, using the existing body inputs, references and guidance. |
| Desktop center | Keep the technical relay diagram primary, including the example craft, reachability arcs, neighbor links, link legend and Rotate relays. Keep title, diagram and legend in a consistent frame as values change. Use existing line styles, colors and descriptions. |
| Desktop Results | Independently scrollable and collapsible. Put local equatorial coverage, neighbor connectivity, worst rotational surface link and relevant science rate first. Keep spacing, period, current link, best case, model limitations and sources underneath. Preserve warnings and their remediation. |
| Desktop Deployment | Collapsible within the center. Carrier configuration and feasibility stay beside or below its diagram. Shared orbit inputs remain in Setup. |
| Phone and narrow tablet | Keep the global header and five destinations. A four-button view bar exposes Network, Setup, Results and Deployment, with local equatorial coverage or an unavailable/incomplete message. Start on Network. Give the active view full width and one scroll region. Return from Deployment to the previous view, restoring prior focus and useful scroll position. |
| Short landscape | Keep the same view bar and shell. Fit the relay diagram vertically with the legend alongside at suitable widths. Let form and release details scroll within their view. Use labeled controls so gestures are optional. |

The prototype follows the shared compact thresholds. At 768 × 1024 it shows a single view. At 1024 × 768 the side panels reappear and Deployment starts collapsed. Both collapsed desktop panels and the mobile view switch are local presentation choices. For production, keep manual input and diagram rotation across view changes, move focus into a view when appropriate, and return it to the originating control when a panel or dialog closes. Keep disclosure state and focus predictable when crossing the responsive breakpoint. Target 44 px for primary touch actions, retain visible focus and support reduced motion, safe areas and keyboard opening at narrow widths.

### Combined desktop visualization

- Open Deployment by default when the center measures at least **680 × 730 CSS px**. Stack both diagrams from the top. At 1440 × 900 this keeps each diagram and its labels readable without stretching the Network graphic across the full height.
- Use side by side at **1160 × 740 CSS px** or more in the center. At 1920 × 1080 it puts both geometries on the same scan line with room for their legends. The stacked comparison gives each diagram more horizontal space and places the carrier controls closer to its legend, at the cost of more vertical travel. At 2560 × 1440 the side-by-side treatment uses the wider center and leaves room for Deployment details to expand. Measurements are for the available center **after** subtracting open side panels.
- At 1280 × 720, start with Network and open Deployment on demand. The diagrams stack at readable sizes and the center scrolls independently while Setup and Results stay in place. Explicit open/close choices survive viewport changes during the session.
- Replace the repeated workspace title with a slim row of labeled Show/Hide controls. Setup and Results keep their own independently scrollable panels. The controls remain in the row when a panel closes. Escape from Deployment closes it and restores focus to its control.
- Keep carrier direction, feasibility and limits, and release timing for a clear orbit near the Deployment diagram. In side-by-side mode, also show estimated carrier injection and circularization costs. Expand **Deployment details** for apsides, modeled burns, release instructions and the field guide. A plan that is blocked, marginal, unchecked or incomplete omits the actionable timing summary. Existing calculated values and guidance remain available where the model supplies them; the ordered release instructions still require a clear orbit.

## Capability and state inventory

| Existing capability | Proposed location and authority |
| --- | --- |
| Global planetary system, built-in systems and installed custom packs | Persistent shell controls the active planetary system. The relay body selector in Setup selects within that system. The in-panel Body data view preserves body browsing, stellar/related-body links and current reference/characteristics/help. A pack change continues to use the established compatibility and confirmation rules. |
| Reviewed preset, manual body edits, suggested matches, custom bodies | Body data owns radius, gravitational parameter, atmosphere height and optional sphere of influence. Use the existing planetary reference resolver for reviewed presets and attribution, keep explicit adoption/restore, retain the raw per-body draft and automatic orbit-altitude flag, and preserve manual fallback when no reviewed body exists. Built-in data displays read-only until the existing edit path is used. |
| Radio profile, range modifiers and Kerbalism | Setup has the radio profile up front. Advanced has the effective range multiplier, DSN modifier, OPM extension and Kerbalism automatic/custom damping, antenna speed and minimum throughput. These settings are shared `RadioPlanning` fields and use `useRadioConfiguration`. Their effective defaults and applicable fields come from the selected profile and system. |
| DSN antenna/power, relay/client loadouts and rates | Advanced Setup shows the relay-specific DSN selection and custom power. Relay and surface-client antenna selectors remain in Basic. Preserve each individual custom power/rate and array editor, calculated aggregation, explicit Apply/Cancel and unavailable catalog selection recovery. Loadouts and DSN overrides remain relay draft fields. |
| Relay count, circular altitude, Basic/Advanced and rotation | Setup owns the relay count and target circular altitude once for both tools. Keep existing unit and automatic/default behavior. Basic/Advanced is a UI preference outside the plan. Rotate relays in the center uses the existing persisted relay phase and example craft longitude. Ordinary panel switching does not change phase. |
| Occlusion and clearance | Expose radio occlusion once in Advanced Setup, with the current profile or full-body behavior. Keep the clearance margin with Deployment carrier settings in Advanced. Radio blocking and carrier clearance are distinct. Both retain their current relay draft fields, defaults and validation. |
| Network geometry and readings | Reuse the equatorial can-reach-a-relay arcs, range/occlusion geometry, current example surface link, neighbor-link availability and link legend. Readouts include equatorial coverage, available/marginal/unavailable connectivity, distance/spacing, period, applicable direct-to-DSN range estimate, current rotational link and worst/best across a full rotation. Keep hover source hints and supply actionable readings in Results for keyboard and touch. |
| Science rate and model limitations | Preserve raw CommNet strength and Kerbalism efficiency/rates where configured, sender rate/array assumptions, the minimum-rate rule and no-link/no-surface states. Coverage refers to the local equator. Connectivity refers to neighboring relays. The model does not establish global surface coverage or end-to-end connectivity to the DSN. Keep Assumptions & limitations, invalid DSN diagnostics and missing/affected antenna warnings reachable. |
| Orbit geometry, resonance and carrier limits | Deployment edits higher/lower carrier orbit direction and clearance. Count and target orbit read back the shared fields. Preserve period ratio, target and carrier periods, apoapsis, periapsis, clearance from surface/atmosphere and sphere-of-influence checks where known. Keep scaled geometry, legend, limiting constraint and unavailable/marginal/blocked states. |
| Deployment burns, release timing and guidance | Preserve the injection and per-relay circularization maneuvers and directions, ordered instructions, release interval and elapsed time through the last release. The first release is the planner's time origin. Keep the source/help and carrier diagram. Deployment costs stay independent of Mission totals. |
| Invalid, incomplete, incompatible or unavailable inputs | Keep the precise diagnostic beside its output or editor. Show an actionable path to the failing field while preserving what the user typed. Keep the existing notice when Advanced settings are active in Basic mode. Retain valid Network readings when only the carrier is infeasible. A blocked or incomplete Deployment cannot show a stale schedule. Compatibility between configurations still belongs to the existing global switch flow. |

Shared and derived components come from `RelayPlannerDialog`, including `RelayDiagram`, `NetworkOverview`, `NetworkLinkPerformance`, `RelayNetworkAssumptions`, `DeploymentDiagram`, `DeploymentValidity`, `DeploymentPlan`, `DeploymentInstructions` and the existing antenna/body/dialog primitives. The prototype presents these actual components in a disposable copy. It establishes panel composition and reading order. Its spacing and presentation copy remain reviewable.

## PR 09B integration and parity

1. Compose the current Network and Deployment sections under `WorkspaceLayout` and the persistent application shell. Reuse shared disclosure and scroll contracts. If needed, add an opt-in central lower region and compact exclusive-view option. Keep the default `WorkspaceLayout` behavior and Mission layout intact.
2. Keep one relay editor/controller and the existing calculation inputs. Continue using the shared planetary resolver and per-body profiles. Move existing dialogs with their ownership and explicit commit/cancel behavior. Make invalid-setting and provenance links reveal the correct panel, focus the target and restore the trigger across mobile views and desktop disclosures.
3. Keep the application-level `PlanningLifecycle`, store and slice initialization. Open Network through the existing relay and Radio visits. Visiting it must leave the Signals slice uninitialized. Shared radio changes should propagate to the other communications workspace without duplicating setters or relaying data through a component store.
4. Keep raw drafts, adoption state, manual fallback, same-system restores and the existing destructive switch safeguard. Keep working-plan revisions, named plans, portable sharing, custom packs and `/commnet` compatible. Disclosure, modal staging, focus, scroll and resizing are transient. Verify that navigation and disclosure cause no extra planning publications or writes. Verify intentional persisted updates, including diagram rotation, through the current owner.
5. Check numerical parity for changed radio models, counts, array/custom loadouts, body presets/manual values, both carrier directions, infeasible or unchecked carrier cases, saved/imported plans and legacy entry. Include keyboard, touch, breakpoint focus, tall/short viewport, scroll, safe-area and destructive-switch cancellation coverage. No calculation, reference, storage or transport changes are required.

PR 10 owns the deterministic recommendation engine. PR 11 owns the optional entry, comparison and explicit application of a candidate. Leave room for a secondary action near Setup on desktop and after the main Setup fields on compact layouts. The current review has no placeholder button or ranking UI.

## Focused evidence

The 1440 × 900 comparison uses Stock Kerbin, four relays, a 600 km circular target and the same antennas and radio model on both screens. Captures used the verified development baseline `95fd2f13bd7ca112d34c3ff49d16773a3445ac7e`. Displayed outputs compared exactly in Chromium.

| Network | Deployment |
| --- | --- |
| 100% local equatorial coverage | 54m 56s release interval |
| Neighbor ring available | 2h 44m 49s through the last release |
| 1h 13m 15s target period | 181.2 km periapsis and 600 km apoapsis |
| 41.16% worst rotational surface signal | 192.1 m/s injection and 192.1 m/s circularization |

The matched Probes Before Crew + Kerbalism run used a four-antenna relay array. Both layouts displayed 6.643 kB/s neighbor rate and 2.611 kB/s worst rotational surface rate. Tekto in OPM used the reviewed body preset. The imported Haven example pack exercised the manual form and blocked release state with missing physical parameters. Its sample bodies are synthetic, so that capture is evidence of input handling only.

## Decisions for maintainer review

Approve the measured desktop breakpoints, the compact secondary control row, and the Deployment summary with modeled burns previewed when the diagrams are side by side. Review wide and short desktop comparisons first. The approved Setup, Results, body references and four compact views carry forward.

The isolated Chromium checks cover both desktop arrangements, keyboard disclosure, independent scrolling, compact view changes and retained rotation. PR 09B still needs full persistence and accessibility verification, extreme body and orbit data, focus behavior across viewport changes, and responsive warning cases. See the [refinement gallery](../assets/network-deployment-review/README.md#combined-desktop-refinement) for the matched captures and measured center dimensions.
