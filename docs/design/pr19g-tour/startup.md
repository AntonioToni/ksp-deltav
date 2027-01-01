# First presentation · proposal for 19H

New players and players returning from v1.3.0 see **the same complete tour, starting at step 1**. What’s new is voluntary. A clean profile and one containing saves take identical paths. No visitor classification, telemetry, age checks, cookie access or reading plan contents for eligibility.

## First-show decision table

Evaluate from the original document launch, including signals arriving while the planner opens. A veto lasts for this document. Resolving a warning or closing a preview never queues a welcome. A later ordinary launch can try again.

| Observed state | Automatic action | Preference change |
| --- | --- | --- |
| Ordinary `/` or `/index.html`, restoration or workspace still loading | Wait for both. Vetoes below still apply. | None |
| Query or fragment, including `#plan=` and `#body=`, direct workspace, unknown path or legacy `/commnet` | Defer. Respect the original destination and any import. | None |
| Import preview, incoming error, recovery, warning, conflict, migration, pending edit or replacement, unsaved receipt, dialog, menu or failed workspace | Defer, even if later resolved | None |
| Player input, navigation, hidden tab, page exit or back/forward cache restoration before opening | Defer. Discard delayed load results. | None |
| Ready or saved, Mission mounted and visible, no veto | Verify preference under a lock if available | None |
| Marker present, including on a later v2.x build | Suppress. Do not fetch the dialog or pictures. | None |
| No marker, eligible, accessible modal visibly presented | Start at step 1 | One value `1` |
| Denied lock, failed import or mount, stale owner before presentation | Leave the app usable. No delayed retry on this launch. | None |
| Skip, Close, Finish, Escape, Back or optional changes view | Follow the dialog controls | None |
| Manual Welcome tour or What’s new via About | Wait for About to exit and respect any newer focus or navigation. Open only the chosen view. | None, even before the first eligible launch |

Use `appStorageKey('ksp-deltav:welcome:v2')` in 19H. [Runtime](../../../src/build/runtime.ts) and [deployment](../../../src/build/deployment.ts) already isolate browser origins and prefix preview keys per PR. Prefixes separate keys on a trusted origin. They provide no access control. Use **one** localStorage string with presence meaning seen. No build, route, system, campaign or patch component. Keep it outside planning and campaign databases, backups, links, named plans and exports. A different profile, device, private session, site-data reset or eviction can start over. Normal edits, plan replacements, imports, restores and system changes never reset it.

Record **after visible presentation**. A dismissed-only write would repeat after refresh or a crash halfway through. With the visible rule a crash just after presentation can count even if the player read nothing. About remains available. Check the current document, modal focus and real layout after mounting. Do not wait for image decode. A missing illustration still leaves an accessible tour. Closing an already visible dialog promptly counts too.

## Proposed integration points

1. Capture the initial URL and first interaction before [Strict Mode](../../../src/main.tsx) starts. Use a single document owner above the keyed shell. Treat navigation, pointer, keyboard, scrolling, pagehide and loss of visibility as vetoes. On persisted pageshow never auto-open again. Retire a stale modal and ignore stale history on Forward.
2. [PlanningLifecycle](../../../src/app/PlanningLifecycle.tsx) already gates the shell during startup. Observe readiness and blockers there, including `pending.current.input`, `incoming`, `unsaved`, Plans visibility and pack warnings. Read [persistence](../../../src/planning/workingPlanPersistence.ts) status via `getStatus()` as the React status callback omits pending edits. Do not treat the absence of a notice as readiness. [useIncomingPlan](../../../src/planning/useIncomingPlan.ts) owns the fragment and receipt through actual save completion. Leave those untouched.
3. [ApplicationShell](../../../src/App.tsx) and [WorkspaceBoundary](../../../src/app/WorkspaceBoundary.tsx) need an explicit Mission mount/overlay signal. A mounted header can precede lazy content. Load the welcome module only after eligibility and recheck all guards just before showing. A second Strict Mode effect can share the same attempt. An obsolete owner cannot present. Keep the planner mounted throughout. Use [navigation](../../../src/app/navigation.ts) for same-URL history and preserve its traversal guards. Avoid URL payloads and changes to existing history state.
4. Add replay actions to the shared [About surface](../../../src/components/EstimateInfoDialog.tsx) when opened via the header. Keep the current sources and Legacy CommNet links. Hand off after exit, preserving the existing lost-focus check in `restoreAboutFocus`. Keep `aria-modal="true"` explicit for [Mission’s capture-phase Escape handler](../../../src/workspaces/Mission.tsx). Never overlap focus traps.
5. Roll out the manual entries and optional lazy module first. Enable the document-level automatic attempt only after dismissal, stale startup, import and return tests. To roll back, remove automatic invocation independently. Remove manual actions and their import before removing assets. Catch unavailable chunks and leave focus on a surviving control. An inert marker can remain indefinitely. No migration or save rewrite.

## Evidence and bounds

Run `node --test docs/design/pr19g-tour/simulate.mjs` from the repository root. [Simulation](simulate.mjs) uses [eligibility.mjs](eligibility.mjs) with injected status transitions, stores and races. Its native-tab case serves a minimal modal in memory to two pages in a fresh Chromium context. The [interactive adapter](shell.mjs) uses the same presentation decision on a disposable origin, key `pr19g-tour:study:welcome:v2`. Its separate controls record only study choices. It observes DOM readiness, route changes and interaction and can inject a deferred launch. The richer `launchGate` transitions above are simulated. No production lifecycle hook is installed.

- The ordinary trace reads the two marker locations, observes visible step 1 and writes one durable marker. Manual opens, failed mounts and deferrals write zero. The simulator has no planning or campaign write path. Count ordinary planner autosaves separately, including edits that flush on focus loss in [browserWorkingPlan](../../../src/planning/browserWorkingPlan.ts).
- With Web Locks the second page re-reads after presentation. In the native Chromium case one modal appeared, one page suppressed and reload stayed suppressed. Without locks a per-document queue covers remounts. The deliberate simultaneous two-document simulation reproduced **two presentations** before either write, then suppression on the next launch. No polling.
- If the durable read fails or quota prevents saving, try the same key in sessionStorage. A real startup storage warning wins first. If neither store can be read, use manual access only. If both writes fail after presentation, a document latch still suppresses remounts. Reload or another tab can repeat. Session-only fallback cannot guarantee cross-tab suppression. The study models storage denial, private lifetime, page restoration and resource failures. Real eviction and cache behavior depend on the browser.
