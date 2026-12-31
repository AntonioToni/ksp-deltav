# Try the shared review

[Decision record and gallery](../../PR19A_CROSS_WORKSPACE.md) · [Count and size experiment](../capacity/README.md)

From a clean checkout with Node 24, the locked dependencies and Chromium installed, run the following at the repository root.

```sh
study=docs/design/pr19a-prototype
node "$study/hybrid/build.mjs" --serve
```

Open [Mission](http://127.0.0.1:4320/), [Timeline](http://127.0.0.1:4320/timeline), [Network & Deployment](http://127.0.0.1:4320/network-deployment) or [Signals](http://127.0.0.1:4320/signals). **Use the workspace navigation within one tab to keep the same career.** Loading a link, reloading or closing the page discards session changes. Keep this on loopback. All campaign and source data are invented.

## What runs

- [Builder](build.mjs) uses a separate Vite entry, no product config, private output in `node_modules/.tmp/hybrid`, local public assets and a no-connect policy. It checks each insertion against the host source. No changes to the product tree or route table. The original [A/B/H builder](../build.mjs) and viewer on port 4319 remain independent.
- [ApplicationShell](../../../../src/App.tsx) renders the actual responsive chrome, navigation, map, sheet, planner and context controls. The harness injects one Stock store in place of PlanningLifecycle. System management, Plans library and outbound GitHub navigation are inert or explain their boundary. The long title and optional preview badge are local test inputs. The Atlas source can be copied to Atlas programme without changing the displayed Stock planner.
- [Timeline](Timeline.tsx) substitutes an in-memory campaign for the library and uses the existing [session adapter](../session.ts) with the real Workspace, clock, chart and editor guard. Normal campaign edits do not persist here. Use **Attached plans** for the study operations. The independent remove review offers a real download of the synthetic v1 backup. Take care when saving locally.
- [Model](model.ts) uses the real portable capture, detached named-record validation, system check, campaign commands, compact codec and route derivation. [Copy](Copy.tsx) ignores superseded async results. [Hybrid](Hybrid.tsx) compares the original parent and source before one in-memory publication. Receipts, source display names, simulated concurrent tabs, failure injection and the Eve controller are session data. No promises about cross-store transactions, persistent provenance or restoring a mounted editor after reload.
- [Events](Events.tsx) demonstrates future reviews. Checklist consent starts off. Only the exact repeated-Mun fixture enables revision comparison. Only the original Duna deployment inputs plus matching radio enable release scheduling. Other valid plans can still be copied. The supplied release anchor is authored example data.
- [Inspection](Inspection.tsx) uses a separate production SignalOrbitMap. [The evaluator](eve.ts) supports the earlier direct example and ordered Stock body relay paths with explicit direction, loadouts, path choice and overrides. Network search, arbitrary orbital relay chains and non-Stock relay evaluation stop at an explanation. The separate Eve draft includes a partly typed value, hop, camera, playback flag and window. The synthetic editor state has no bridge to a real unmounted Signals controller.

## Reproduce the edges

Append query parameters to the local path before opening it. The player screens have no variant or fault buttons.

| Parameter | Case |
| --- | --- |
| `?control` | Same Duna inputs with entry insertions suppressed. Compare utility geometry separately against the real production server. |
| `?badge&long` | Local PR branding, long pack, destination and named plan titles. |
| `?none`, `?empty`, `?sole` | No campaigns, an empty mission or only one available working section. Open the last two on Timeline before visiting another planner. |
| `?incomplete` | Missing Mission endpoint. Other valid sections are still available in Timeline. |
| `?dense` | 20 missions and 1,900 events for the rendering comparison. |
| `?full`, `?tight` | First receiver has no copy and eight other owners already have one, or the document has just 1,900 bytes left. Try a smaller selection or deliberately choose a different owner. |
| `?playing`, `?proposal` | Simulated guard on event inspection. The real placement editor is exercised separately. |

The browser drivers call `window.study` only in this harness. `read()` clones working, draft and campaign data and counts simulated publications. `changeNamed(false)` renames the detached Duna record, `changeNamed(true)` deletes it. `breakDraft()` invalidates the working route. `interrupt('campaign' | 'deleted' | 'event')` changes the parent, deletes a receiver or invalidates a reading. `failNext('quota' | 'unavailable')` rejects the next publication. To verify a retry, wait until the failure is visible and activate deliberately. A double activation at one point must count once.

## Local verification

In separate terminals serve the original study and a freshly built production control. The latter uses disposable Playwright contexts on port 4218. These commands do not visit a hosted site.

```sh
node docs/design/pr19a-prototype/build.mjs
python3 -m http.server 4319 --bind 127.0.0.1 --directory node_modules/.tmp/mission-study
```

```sh
VITE_DEPLOY_TARGET=cloudflare npm run build
node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort
```

Run the drivers from another terminal. Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to select an installed Chromium if it is outside `/usr/bin/chromium`. Set `REVIEW_OUTPUT` to a separate disposable directory for each capture driver to keep PNGs.

```sh
study=docs/design/pr19a-prototype
node_modules/.bin/tsc -p "$study" --noEmit
node_modules/.bin/vitest run --config "$study/vitest.config.mts"
node "$study/control.mjs"
node "$study/review.mjs"
node "$study/plans/storage.mjs"
node "$study/capacity/measure.mjs"
node "$study/hybrid/placement.mjs"
node "$study/hybrid/safety.mjs"
node "$study/hybrid/guards.mjs"
node "$study/hybrid/journey.mjs"
node "$study/hybrid/timing.mjs"
```

[Placement](placement.mjs) checks shell parity, local hit testing, usable content and focus. [Safety](safety.mjs) covers selection, interruption, recovery, capacity and backup. [Guards](guards.mjs) covers placement, navigation, mission management, reduced visual height and inspection refusal. [Journey](journey.mjs) compares before and after each operation and exercises return history. [Timing](timing.mjs) times the final input to a usable preview with no confirmation. Run timing separately from heavy workloads when comparing machines.
