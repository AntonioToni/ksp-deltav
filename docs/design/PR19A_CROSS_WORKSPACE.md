# PR 19A · Connect the Mission Control workspaces

**Recommend a shared Timeline review with two entry points.** Start from **Mission plans** for an existing campaign mission. Offer **Add to Timeline** in Mission and Network & Deployment when the player is already looking at the source. Keep every saved result in Timeline. The extra entry point costs space and requires a safe handoff from an editor. It saves a round trip for a player who just wants to keep the route and continue planning.

**Antonio, would you approve both entry points with one review and no ongoing link, or start with Timeline alone?** Choose the narrower A if the planner action cannot fit alongside the existing system and Plans controls. This draft proposes a direction. It ships no product change. [Roadmap](../V2_ROADMAP.md#phase-7--campaigns-and-timeline) · Refs [#91](https://github.com/AntonioToni/ksp-deltav/issues/91) and [#112](https://github.com/AntonioToni/ksp-deltav/issues/112).

## Compare at full size

| Step | A · desktop | B · desktop | A · phone | B · phone |
| --- | --- | --- | --- | --- |
| Start | [A 1440](../assets/pr19a/A-1440-entry.png) | [B 1440](../assets/pr19a/B-1440-entry.png) | [A 390](../assets/pr19a/A-390-entry.png) | [B 390](../assets/pr19a/B-390-entry.png) |
| Choose destination | [A 1440](../assets/pr19a/A-1440-destination.png) | [B 1440](../assets/pr19a/B-1440-destination.png) | [A 390](../assets/pr19a/A-390-destination.png) | [B 390](../assets/pr19a/B-390-destination.png) |
| Review sections and checklist | [A 1440](../assets/pr19a/A-1440-copy.png) | [B 1440](../assets/pr19a/B-1440-copy.png) | [A 390](../assets/pr19a/A-390-copy.png) | [B 390](../assets/pr19a/B-390-copy.png) |
| Revisit the Mun | [A 1440](../assets/pr19a/shared-1440-changes.png) | [B 1440](../assets/pr19a/shared-1440-changes.png) | [A 390](../assets/pr19a/shared-390-changes.png) | [B 390](../assets/pr19a/shared-390-changes.png) |
| Time the releases | [A 1440](../assets/pr19a/shared-1440-releases.png) | [B 1440](../assets/pr19a/shared-1440-releases.png) | [A 390](../assets/pr19a/shared-390-releases.png) | [B 390](../assets/pr19a/shared-390-releases.png) |
| Inspect release 1 | [A 1440](../assets/pr19a/shared-1440-inspection.png) | [B 1440](../assets/pr19a/shared-1440-inspection.png) | [A 390](../assets/pr19a/shared-390-inspection.png) | [B 390](../assets/pr19a/shared-390-inspection.png) |
| Return to the same event | [A 1440](../assets/pr19a/shared-1440-return.png) | [B 1440](../assets/pr19a/shared-1440-return.png) | [A 390](../assets/pr19a/shared-390-return.png) | [B 390](../assets/pr19a/shared-390-return.png) |

1440 × 900 and 390 × 844. After the copy, B offers [stay or view on desktop](../assets/pr19a/B-1440-saved.png) and [phone](../assets/pr19a/B-390-saved.png). Both use the same event surfaces. We captured each path independently. After handoff the differences were confined to the header or phone map controls, so both columns link to one representative frame per shared step and size.

**Current production controls.** [Mission](../assets/pr19a/mission1440.png) · [Network](../assets/pr19a/network-deployment1440.png) · [Signals](../assets/pr19a/signals1440.png) · [Timeline](../assets/pr19a/timeline1440.png) · [phone Agenda](../assets/pr19a/timeline390.png) · [phone Mission](../assets/pr19a/mission390.png). These are the clean build's initial planner states and the existing 18-event career fixture. The matched alternatives use the same separate Duna story. Neither control dataset represents user work.

**Extra cases.** [Network entry](../assets/pr19a/B-390-network.png) · [No campaigns](../assets/pr19a/A-390-empty.png) · [Custom pack](../assets/pr19a/B-390-custom.png) · [Wrong system](../assets/pr19a/B-390-mismatch.png) · [Conflict](../assets/pr19a/B-390-conflict.png) · [Undated](../assets/pr19a/A-390-undated.png) · [Stale](../assets/pr19a/A-390-stale.png) · [320 px and long name](../assets/pr19a/H-320-hybrid.png) · [Short landscape](../assets/pr19a/H-667-hybrid.png) · [125% root text](../assets/pr19a/H-390-hybrid.png) · [420 px high with an error](../assets/pr19a/H-390-invalid.png).

## Walk through in under five minutes

From the repository root with Node 24, Python 3 and locked dependencies (use `npm ci` in a fresh checkout):

```sh
node docs/design/pr19a-prototype/build.mjs
python3 -m http.server 4319 --bind 127.0.0.1 --directory node_modules/.tmp/mission-study
```

Open [Timeline A](http://127.0.0.1:4319/?flow=A), [Mission B](http://127.0.0.1:4319/?flow=B), [Network B](http://127.0.0.1:4319/?flow=B&network) or [combined H](http://127.0.0.1:4319/?flow=H&mission). Use separate tabs. Refresh resets everything. H enables both launchers on the same components. No new editor. Append `&none`, `&long`, `&dense` or `&proposal` for alternative fixtures. Force a start with `&timeline` or `&mission`.

1. **0:00–0:45.** In A choose Mission plans. In B choose Add to Timeline and cancel once. Confirm you still see the 5,071 m/s route. Try Duna expedition II, then choose Duna expedition in Red Horizon. Choose plan.
2. **0:45–1:30.** Switch between the working plan and Duna survey. Open the ordered maneuvers. Keep the three sections and the separate checklist choice. Save copy & checklist. In B choose View in Timeline.
3. **1:30–2:30.** Edit Mun 1 → Apply note. Review changes. The alternate route omits Mun 2. Compare the edited arrival and uncertain transfer. Scroll down, keep the old events separately and update the checklist.
4. **2:30–3:20.** Schedule releases. Clear the first-release time switch to see relative offsets. Re-enable it. Try deselecting release 1, check the conflict, reselect it and add all three.
5. **3:20–4:30.** Done → Release 1 in Upcoming events → Inspect Signals. Compare Path and System. Return to Timeline. Check the same event, then Signals in navigation for the separate unfinished Eve draft.

The route, visit tokens, competing antenna check, target names, example edit, alternate route, manual dates, satellite configuration and unfinished Eve session are authored. Duna Atlas is a synthetic custom Stock derivative. Costs, offsets, conflicts and link results are calculated.

## What connects today

- **Mission** owns the plotted route. [Mission](../../src/workspaces/Mission.tsx) calls `findMissionRoute` on the adjusted graph. [MissionItinerary](../../src/workspaces/MissionItinerary.tsx) shows the chronological breakdown and budget. A player can save a plan or copy the maneuvers by hand into Timeline. There is no reviewed conversion.
- **Network & Deployment** shares one relay setup between the geometry and carrier calculations. [RelayPlannerDialog](../../src/components/RelayPlannerDialog.tsx) and [NetworkDeploymentCard](../../src/components/NetworkDeploymentCard.tsx) expose the resonant interval. There is no first-release UT handoff.
- **Timeline** already owns campaigns, ordered missions, their optional plan copies and individual events. [Workspace](../../src/timeline/Workspace.tsx) switches Agenda, Timeline and Checklist and retains view state while mounted. The [PR 17 empty-state description](PR17_CAMPAIGN_PERSISTENCE.md) and roadmap's early placeholder are historical. [18A](PR18A_TIMELINE.md) led to [18B](PR18B_TIMELINE.md). A repository command exists for attaching a copy, but the public editor does not offer that journey.
- **Signals** has its own date, window, overrides and directional radio configuration. Typing an event date there would change the working inspection. [The PR 12 layout](PR12_SIGNALS_WORKSPACE.md) predates [orbital routing](PR13_ORBITAL_RELAY_PLANNING.md) and [paused placement](PR18F_SPATIAL_RELAY_PLACEMENT.md). A released satellite has no automatic correspondence with an orbital relay.
- [PlanningLifecycle](../../src/app/PlanningLifecycle.tsx) coordinates restore, import and cross-tab gates. [Working persistence](../../src/planning/workingPlanPersistence.ts) authorizes writes after recovery. [The store](../../src/planning/store.ts) distinguishes visit, edit and commit. Keep these untouched. Use detached validated input from the source at review time. Do not call `replace`, switch packs, or open a named plan into the live store to make a copy. See [planning and time](../ARCHITECTURE.md#time-and-transient-observations-pr-05), [Mission](PR08_MISSION_WORKSPACE.md) and [Network](PR09_NETWORK_DEPLOYMENT_WORKSPACE.md).

## Ownership and navigation

The Mission workspace is a calculator. A campaign mission is an ordered container owned by Timeline. The copy is independent. Later edits to either copy won’t affect the other.

| Start and intent | Truth and selection | Preview and permitted write | Cancel, stale result and return |
| --- | --- | --- | --- |
| A · Timeline → Mission plans | Loaded campaign and event owner if selected, otherwise a visible mission choice. Show order, title and event count to separate similar names. | Confirm campaign, mission, source, sections, system and optional checklist. Only the chosen mission receives a copy. | Close restores the trigger. Recheck the campaign generation and source before confirming. Reopen on conflict. Stay in Timeline. |
| B · Mission or Network → Add to Timeline | Working sections or detached Duna survey. The destination picker lists existing campaigns, an empty one and explicit creation. | Same review. Stage a new destination until consent. No planner write. Show Stay here and View in Timeline after success. | Cancel leaves the originating planner mounted. An unavailable source or system mismatch blocks confirmation. Never change global configuration. |
| Timeline → Replace or remove | Current association, owner, original sections and candidate | Replace the whole copy or remove only that association. Show event count. No regeneration. | Keep every event on failure. Reject a stale association even if the name matches. Return to mission detail. |
| Mission detail → Checklist | Engine stage order and reviewed event identities | New route items have no dates. Separate edit and regeneration reviews preserve the note, status, priority, time and older evidence. | Discard the candidate on cancellation, ambiguity or concurrent change. Explicitly keep uncertain events apart. Re-review before a fresh batch. Return to mission detail. |
| Copied Network setup → Releases | Validated target, clear carrier and optional manual first release. Player selects rows. | Show offsets, resulting dates and advisory conflicts against all campaign events. Only selected events are added. | Invalid time, changed carrier, preparation or selection requires a new calculation. Cancel leaves all dates intact. Return to mission detail. |
| Timeline event → Signals | Event owner’s compatible dated Signals copy and exact UT. Never the unrelated open draft. | Read-only separate camera. No working, campaign, URL or clock writes. | On stale event stop showing the result. Close, Escape or Back returns to the mounted event. Block if a placement would be lost. |

### What the player must do

Counts from [the browser driver](pr19a-prototype/timing.mjs). Both paths use the same preselected Red Horizon mission, working source, three sections and checked checklist. Count a switch, button or selection once. The useful preview is the validated section list, destination, budget and checklist count. Expanding the named maneuver list adds one action. Choosing Duna survey adds one native selection. No repeated typed fields. Counts end in the same Timeline mission detail.

| Starting workspace | Path | Preview | Confirm | See result | Switches through result |
| --- | --- | ---: | ---: | ---: | ---: |
| Timeline | A or H | 2 | 3 | 3 | 0 |
| Timeline | B | 3 | 4 | 5 | 2 |
| Mission or Network | A | 3 | 4 | 4 | 1 |
| Mission or Network | B or H | 2 | 3 | 4 | 1 |

A makes the receiving mission visible first. B keeps the planner visible behind review, but asks the player to choose where the copy goes. From a planner both take four actions to see the same saved result. B lets a player save **without** changing workspace. Starting in Timeline shows the stronger case against a planner-only workflow. Today no action sequence reaches an equivalent portable association and event-time inspection in the UI. Re-entering ten maneuvers by hand does not reproduce the source evidence.

**Review critique.** Group commitments by destination, selected sections, changed items and timing. Keep the final action specific. Reuse the production navigation, theme, body portraits, fields, Agenda and plot. The study substitutes a contextual button for the global utility group. The fit beside the real system selector and Plans still needs proof. In production try the Mission itinerary toolbar, deployment detail and Timeline mission context before displacing any global action. No permanent rail or new workspace. [18C](PR18C_CONTEXT_MENUS.md) and [18D](PR18D_CONTEXT_ACTIONS.md) already cover point shortcuts. This operation targets an entire plan. Another marker menu saves no selection and could conflict with [18F placement](PR18F_SPATIAL_RELAY_PLACEMENT.md). No new context-menu interception.

| Resting surface | Clean production | Study | Cost while reviewing |
| --- | --- | --- | --- |
| [1280 × 720 plot](../assets/pr19a/timeline1280.png) | 1024 × 270 | [1024 × 270](../assets/pr19a/H-1280-plot.png) | The centered review temporarily covers up to 660 px of width. |
| 1440 × 900 plot | 1152 × 402 | 1152 × 402 | Event detail uses the existing results panel. |
| 390 × 844 Agenda | 6 complete rows | 6 | A bottom sheet covers rows until dismissal. |
| Mission map at 1280 and 390 | 1280 × 531 (517 with touch) and 390 × 457 | Same rounded bounds | No dock displacement. The phone sheet may cover nearly the whole route. |

A non-resting event detail may reduce visible rows. Counts use the queue, heading and body boundaries from [timeline-review](../../e2e/timeline-review.mjs). The plot runs from the ruler’s lower edge to the lane scroller’s bottom. No manual resizing for the acceptance sizes. The dense test is a throughput probe, not a row-count guarantee.

### Back, stale data and drafts

[Study.tsx](pr19a-prototype/Study.tsx) keeps the workspace layers mounted and inactive ones inert. One dialog changes content. A review uses a page-local key in history state with no URL change. The in-dialog release shortcut can return to event detail. Opening from a real Agenda row keeps its selection, scroll and chart range. Traversal can replay a valid read only. An expired key cannot publish, and a refresh rebuilds the synthetic campaign. No cross-refresh promise for focus, camera, selected hop, playback, partial text, preparation, filters or inspection. In production only committed campaign data and existing validated layout preferences can be relied on here.

The production [guardTraversal](../../src/app/navigation.ts) and [useLeaveGuard](../../src/timeline/session.ts) protect history and dirty drafts. The study blocks its own actions while a Timeline editor is dirty. A declined production Back preserves Forward. For shipping, hold navigation while saving, respect native unload protection, reject fresh-generation mismatches even after identical restore, and re-read event, owner, copy and system before a history replay. If an active editor, playback controller or ephemeral placement cannot survive a workspace change, keep the player in place and offer to finish it first. [18F](PR18F_SPATIAL_RELAY_PLACEMENT.md) placement is transient. Do not promise resurrection after blur or reload.

The independent Eve editor is a **simulated session** with a pending decimal, camera, selected hop, inspection date, graph window, playback flag and optional pending proposal. The browser comparison checks those fields and the actual in-memory planning inputs. It does not run two live controllers, restore a lost edit, or test real playback progression. No persistent reverse links. No campaign share URL.

## Feasibility and delivery boundaries

PR 19 remains independent copies, route checklists, deployment releases and event-time inspection. **19B–F below are proposed slices, pending review.** Every write must use the current campaign generation, rerun validation and publish all or nothing. No new limits, fields or readers here.

| Stage and owners | Required data and existing capability | Missing contract, migration and backup implications | Dependency, acceptance and rollback |
| --- | --- | --- | --- |
| [19B · Copies](pr19a-prototype/plans/README.md) · planning snapshots, named plans, campaign model, repository and backup | Live selected inputs or validated named revision, radio, installed pack, campaign system, owner. `capturePortablePlan` → `attach-snapshot`, `replace-snapshot`, `remove-snapshot`. | Add a detached review and source freshness check. Existing portable format and campaign v1 suffice. New destination plus copy needs one create-and-attach transaction or explicitly separate saves. | After decision. Rename, edit and delete original, restore, stale owner, size, quota and denial. Remove entry points without modifying copies. |
| [19C · Checklist](pr19a-prototype/route/README.md) · Mission, itinerary, graph, campaign and Timeline | Directed chronological stages, selected visits, old event evidence, manual fields. `changeCampaign` supports add, edit and reorder. | One batch API. Keep old rows by default. Existing v1 can store outcomes. Persistent automatic comparison needs versioned occurrence keys, association, system, generation and last generated fields. No durable matching in this study. | After 19B. Repeat unchanged, reorder, change stops, remove visit, preserve edited sibling, reject concurrent change. Withdraw generator and keep ordinary events. Gate any future version separately with forward and rollback tests. |
| [19D · Releases](pr19a-prototype/route/releases.ts) · Network, relay engine, game time, Timeline schedule | Clear `calculateRelayPlan` result, chosen first release, system calendar and optional session preparation. `addSeconds`, `analyze` and add-event. | Reuse the batch API. Existing source text and optional UT suffice for reviewed one-time generation. Preserve precision. No scheduling service. | After 19B and batch support. Test both carrier modes, boundaries, invalid settings, conflicts and partial selection. Remove generator and retain milestones. |
| [19E · Inspect](pr19a-prototype/signals/README.md) · Signals, system, planning time, navigation | Owner’s Signals inputs, exact event UT, configuration fingerprints and endpoint direction. Reuse shared radio, overrides, direct and path solvers. No write command. | Isolated controller and guard for unsupported geometry, in-flight work, token changes and history. No persistence or migration. | After 19B, independent of generators. Verify identical UT, relay order, no stores touched, stale Back and exact return. Remove read-only action. |
| 19F · Integration · shell and browser journeys | Existing launchers, one review, explicit return, all earlier safeguards. | Production placement and lifecycle wiring. Keep rollback independent by entry point. No reverse-link or URL schema. | After B–E. Repeat the Duna journey with actual editors, accessibility hardware, long names and dense backups. Remove launchers without touching user data. |

### Decision evidence

- **Copies.** [Tests and storage measurements](pr19a-prototype/plans/README.md#bounds-and-recovery) found 3,920 UTF-8 bytes for all three Stock sections and 162,634 for the custom Mission example. Eight copies in nine missions used 36,114 and 1,305,829 bytes respectively. Keep eight for the first iteration. There is no usage evidence justifying a higher ceiling. Exactly 512 KiB per plan and 2 MiB per exported campaign passed, one extra byte failed. A valid plan can overflow the remaining document. Test 8/9 copies, 100/101 missions, 500/501 events per mission, 2,000/2,001 total. Preflight both sizes, then offer fewer sections, another compatible destination or backup followed by deliberate removal. Do not silently evict. Browser quota remains independent.
- **Regeneration.** [The route probe](pr19a-prototype/route/README.md#19c--keep-order-and-evidence) checks 10 outbound maneuvers at 4,610 m/s before 10% reserve, 20 round-trip and 10 return-only, encounter, repeated endpoint, custom allowance and atmospheric cases. Use occurrence identity and direction. Same name, same body or array position is insufficient. Mun 1 keeps its manually assigned Y1 D5, 60 s, high priority, active status and note. Removing Mun 2 and revising Duna capture yields nine route tasks plus three kept separately. Separate consent preserves the original copy. A second identical regeneration adds nothing. With absent lineage after restore, explicitly pair or skip proposals while keeping old work. Never parse editable provenance as authority.
- **Dates.** A milestone has zero duration, an unknown end has no duration and an undated item has no start. No UT from delta-v. Release 1 is separation at offset zero. For the Duna lower 2:3 example use the unrounded 4,923.046383054265 s carrier period, not the target period. First UT 9201000.5 s, last offset twice that period. Five minutes of preparation overlaps the antenna check, 90 seconds is clear and starting at the check overlaps directly. Removing release 1 from selection does not re-anchor the others. Recheck all unfiltered interventions, including manual edits. Earlier unknown durations can leave uncertain conflicts. See [resonances and rollover](pr19a-prototype/route/README.md#19d--anchor-the-first-release).
- **Signals.** Duna RA-100 → Kerbin DSN level 3 at UT 9201000.5 s gives 10.861 Gm and 98.65% raw signal. The separate forced Eve relay example gives 84.19%. The dialog deliberately limits results to the direct case. Path and System change the projected scene. No release creates a relay. No dated solution from a manual distance or phase. [Geometry and recovery](pr19a-prototype/signals/README.md) cover overrides, missing packs, unavailable geometry and changed fingerprints.
- **Atomicity.** The current repository protects one command at a time. An update loop can leave a prefix. A new aggregate command should verify the loaded document and local generation in one transaction, check ownership, pack and current bounds, apply the reviewed operations together and notify only after commit. Source reads from another store cannot be atomic with that transaction. Show exactly which reviewed inputs are retained.

### Measured cost

[Browser timing driver](pr19a-prototype/timing.mjs), Chromium 154 at 1280 × 720, reduced motion. Nine events across five missions or 1,900 across twenty. Four fresh pages per row, two for each start, interleaved variant order. First means first use on a loaded page. Ten more cycles per page give 40 warm observations. Each cell is **median / nearest-rank p95 in milliseconds**. With four observations p95 is the maximum. No human think time. An extra animation frame after the first observed outcome includes browser scheduling. The switch to the correct workspace precedes timing. Publication ends at the receipt or detail, before optional navigation.

| Events · flow | First picker | Warm picker | First validated preview from picker | Warm preview | In-memory publication, n=4 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 9 · A | 90.8 / 108.9 | 50.0 / 69.2 | 76.2 / 100.0 | 50.3 / 82.6 | 34.5 / 79.3 |
| 9 · B | 78.8 / 96.0 | 50.0 / 72.6 | 83.1 / 85.0 | 56.7 / 88.6 | 43.2 / 46.5 |
| 9 · H | 87.6 / 91.0 | 50.0 / 59.6 | 83.6 / 109.0 | 51.1 / 84.2 | 35.4 / 47.7 |
| 1,900 · A | 107.5 / 165.9 | 50.0 / 84.8 | 271.2 / 388.0 | 167.9 / 243.9 | 65.2 / 100.1 |
| 1,900 · B | 77.9 / 81.5 | 50.0 / 68.0 | 210.1 / 271.4 | 168.5 / 218.3 | 74.1 / 102.2 |
| 1,900 · H | 76.1 / 87.4 | 49.9 / 50.4 | 218.4 / 252.7 | 166.5 / 199.9 | 59.9 / 66.6 |

Runner wall time was 82.4 s after browser launch. These samples do not establish human preference or a winning speed. The strong signal is campaign size. [Node staging](pr19a-prototype/route/README.md#local-calculation-and-staging-cost) took 107.54 / 152.09 ms warm to stage ten additions at density, compared with 1.49 / 2.29 ms normally. Profile one aggregate validation instead of cloning on every row. [Direct signal engine](pr19a-prototype/signals/README.md#local-probe) warm 0.26 / 0.68 ms. [Actual IndexedDB attachment](pr19a-prototype/plans/README.md#separate-persistence-experiment) warm 8.85 / 12.8 ms with six events and 26.45 / 43.5 ms with 500. These independent probes use different fixtures and boundaries. Do not add them together.

## Local evidence and isolation

### Reproduce

Run from the root using the original scripts. Use a disposable checkout for production controls. The prototype [builder](pr19a-prototype/build.mjs) uses Vite with no product config, a private output under ignored node_modules, and in-memory substitutions for navigation, storage and the event action. It checks the source seams before replacing them. The real [Workspace](../../src/timeline/Workspace.tsx) takes the [study record adapter](pr19a-prototype/session.ts). Manual editor saves and file export are unavailable there. This is a reduced shell with the actual Mission, Network, navigation, Timeline, map and theme components. It does not mount PlanningLifecycle. Only the study build enables its entry. Its CSP prohibits connections. The server serves local static assets only.

```sh
study=docs/design/pr19a-prototype
npm test
npm run lint
node_modules/.bin/tsc -p "$study"
node_modules/.bin/vitest run --config "$study/vitest.config.mts"
node "$study/plans/storage.mjs"
node "$study/route/timing.mjs"
# With the local study running on 4319
node "$study/review.mjs"
node "$study/timing.mjs"

# In the same worktree before and after the docs change
VITE_DEPLOY_TARGET=cloudflare npm run build
(cd dist && find . -type f -print0 | sort -z | xargs -0 sha256sum)
# Save those two listings outside dist and compare with diff -u.
# Serve this build in another terminal for control.mjs
npm run preview -- --host 127.0.0.1 --port 4218 --strictPort
node "$study/control.mjs"
```

Set `REVIEW_OUTPUT` to an existing empty scratch directory to retain captures. The [control driver](pr19a-prototype/control.mjs) uses the current production shell in disposable profiles and [existing fixture](../../e2e/fixtures/timeline.ts). The study script captures both variants before gallery deduplication. Use the supported executable override `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` when needed. For the focused local Wrangler runs, point XDG_CONFIG_HOME and results at writable scratch space.

```bash
scratch=$(mktemp -d)
XDG_CONFIG_HOME="$scratch/config" WRANGLER_SEND_METRICS=false \
node_modules/.bin/playwright test --config=playwright.production.config.ts \
  --retries=0 --output="$scratch/results" \
  e2e/{timeline,timeline-navigation,campaign-persistence,multi-stop,signals-workspace,network-workspace}.spec.ts \
  --grep 'creates a real checklist|declining Back twice|renaming and deleting a named source|visits the Mun before|opens at the dated map|shares the Stock constellation'
git diff --check ad2ccf2bcd36b22a55d02fb52bdec0069a188ee6
```

### Results

| Boundary | Evidence |
| --- | --- |
| Production | Full Vitest 2,183/2,183 in 105 files, 23.03 s. ESLint passed. Strict app/project TypeScript and Vite passed with the existing large-chunk advisory. Strict study TypeScript passed independently. |
| Domain study | 40/40 across four files in 3.34 s, outside [normal collection](../../vitest.config.ts). Eight copy cases, 13 route/release cases, 19 Signals cases. Synthetic dates and assertions are deterministic. Production UUIDs and creation timestamps vary. |
| Browser controls | 12/12 passed, six desktop and six Pixel 7 emulations in 37.1 s, two workers, retain-on-failure, zero retries. First server startup failed before any test because Wrangler could not create its home config directory. Redirected XDG_CONFIG_HOME and reran the same selection. No shard sweep or changed expectations. |
| [Integrated review](pr19a-prototype/review.mjs) | Four complete A/B journeys using pointer or emulated touch, plus six keyboard/error layouts, creation, recovery and guard scenarios. Same inputs before and after cancel. Four simulated publications per Duna run (copy plus checklist, edit, regeneration, releases), zero browser stores or real writes in the interactive prototype. The independent [storage probe](pr19a-prototype/plans/storage.mjs) made 130 successful writes, refused two stale attempts and re-exported two identical backups using its own prefixed databases. |
| Isolation | 485 tracked source/public hashes unchanged. Clean and candidate builds at the same path and target, with no packaging stamp generated by the local build. **174/174 filenames and SHA-256 digests identical**. Digest of the sorted checksum listing was `69fac558583e77455820b71e731edb574ad20b919355f284c21ecd8bff1a34b2`. No study marker in dist, no dependency from product code, no new route or public file. Existing six HTML entries unchanged. |
| Review hygiene | Checked 183 relative links in five Markdown files and 41 PNGs for decoding, dimensions, duplicate files, whitespace and docs-only diff. No changes to CI, package or runtime setup. No hosted results consulted. |

### Render and interaction findings

- In the first render, the compact navigation consumed the workspace and the desktop map collapsed. Restored the production grid sizing, corrected a 4 px overflow in the failure picker and removed a duplicate time error. Narrow camera controls moved below the map. A real double-click could land on View in Timeline after saving. The study now suppresses repeat activation at the same point. Early study driver failures included stale result and picker selectors, a background selection behind the dialog and an overbroad repeat guard that swallowed a deliberate follow-up tap. Narrowed the guard to repeated clicks at nearly the same point. Final checks target the visible result and dialog.
- Chromium 154.0.8037.57 on Linux, headless. Checked 1440 × 900, 390 × 844, 1280 × 720, 1920 × 1080, 320 × 568, 667 × 375, 390 × 420, long names, reduced motion and 125% root text. The 320 px case needs vertical scrolling. Keyboard focus, Escape, activation, dismissal, invalid time, cancellation, rapid source changes, stale history, refresh and visible actions exercised. No horizontal overflow in sampled shell, navigation, review body, footer or error containers. Main controls target 44–46 px through labels and buttons. Map points are smaller. Color contrast against panel for main text, muted notes and warnings was 14.8, 9.06 and 10.75 to 1. Primary action contrast was 9.42 to 1. These token checks do not certify every state.
- All four complete journeys preserved all other missions, working inputs, independent copy through generation, and the edited Mun event. The selected Release 1 remained in Agenda on phone and Timeline at window start UT 9201330.5 on desktop. Both retained a 20 px queue offset after returning. No URL changes. Forward reopened a valid inspection. After simulating a changed event, the result was withheld and expired Forward was refused. Refresh restored only the seed.
- No second installed browser engine, physical phone, IME, screen reader or real player study. Test those, high zoom and production header fit before approval to ship. The phase-only, unavailable and conflicting cases combine real validator outcomes with explicit simulated conditions. The study limits interactive deployment to the reviewed Duna preset. It does not prove a general planner adapter, live multi-tab freshness, reliable assistive announcements or a versioned lineage format.

### Resource ledger

Started on clean `work` at `ad0fe3d1371aa5099278b31b789ca3053b7c48c9` with no untracked files, one registered worktree, old dependencies and dist. A targeted fetch and Git ref comparison established `ad2ccf2bcd36b22a55d02fb52bdec0069a188ee6` (#143) exactly, including [18G](PR18G_ENVIRONMENT_AUDIT.md), current campaign code and spatial placement. No intervening commits or repository AGENTS file. One clean task worktree protected the inherited installation. Git 2.52.0, Node 24.19.0, npm 11.9.0, fresh lockfile install (317 packages), TypeScript 6.0.3, Playwright 1.65.1 and system Chromium.

| Sample | Available bytes | Free inodes | Worktrees | Limits |
| --- | ---: | ---: | ---: | --- |
| Before task setup | 32,034,467,840 | 2,097,045 | 1 | 4 CPU quota, 16 GiB memory |
| After local validation, before disposal | 30,969,868,288 | 2,022,938 | 2 | Same |

Task checkout about 787 MiB and task scratch 137 MiB at the second sample. The 18G low-space measurements describe a different environment. For #140 keep tracking available blocks, inodes and trace growth separately from interaction latency. No maintenance, cache reset, historical cleanup, CI changes or Stage B work here. Stop for Antonio’s decision before any implementation.
