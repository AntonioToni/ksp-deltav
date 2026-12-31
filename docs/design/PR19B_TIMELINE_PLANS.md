# PR 19B · Attach and update mission plans in Timeline

**Keep one independent plan per mission and update only the sections the player picks.** A Duna route saved on Monday survives Wednesday’s constellation and Friday’s antenna edits. The trade-off is that Network & Deployment and Signals have one shared radio configuration. When they disagree, the player must resolve the conflict before saving. Keep the v1 limit of eight plans per campaign.

[19A study](PR19A_CROSS_WORKSPACE.md) · [Storage](PR17_CAMPAIGN_PERSISTENCE.md) · [Timeline](PR18B_TIMELINE.md) · [Roadmap](../V2_ROADMAP.md) · Refs #91 · Refs #112

## Four minutes in Red Horizon

Use a disposable browser profile. The [Duna journey](../../e2e/attached-plans.spec.ts) creates the starting campaign, missions, events and named plans locally. In an ordinary profile use existing missions or create one in Timeline first. **Add to Timeline** never creates a destination.

1. **0–1 min.** In Mission, open Maneuvers on the Kerbin → Mun → Minmus → Mun → Duna route. Choose **Add to Timeline**, then Red Horizon and Duna Expedition. Leave only **Mission route** checked. **Add plan** and **Stay here** keep the itinerary open.
2. **1–2 min.** Change the working route to Eve. In Deployment results choose **Add to Timeline**, the same destination and **Mun relay survey** under **Plan source**. Its route ends at the Mun. Review **Keep** beside Duna and **Add** beside four higher-carrier satellites. **Update plan** still uses one space.
3. **2–3 min.** In Signals Setup choose the same destination. Try **Extended range** to see why the multiplier conflicts with the attached network. Choose the compatible working plan and save Signals alone. Change the receiver to HG-5, update Signals again, then **View in Timeline**. The Duna route and four satellites survive both saves.
4. **3–4 min.** Inspect **Attached plans**. Check **Replace entire plan**, choose one section, read the removal list and cancel. Try **Remove plan**, download the campaign backup and cancel. Review the saved mission again. To practice restore, use a fresh profile with the original system installed. Importing over an occupied identity is deliberately blocked.

## Production gallery

Full-size Chromium captures at the [evidence revision](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b). Use the links to inspect the controls without shrinking multiple screens into one image.

| Step | Desktop · 1440 × 900 | Phone · 390 × 844 |
|---|---|---|
| Mission itinerary | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/mission-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/mission-390.png?raw=true) |
| Deployment results | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/network-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/network-390.png?raw=true) |
| Signals Setup | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/signals-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/signals-390.png?raw=true) |
| Timeline and Agenda | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/timeline-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/timeline-390.png?raw=true) |
| Add the named deployment, keep Duna | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/update-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/update-390.png?raw=true) |
| Resolve a radio difference | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/radio-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/radio-390.png?raw=true) |
| Acknowledge omitted sections | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/replace-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/replace-390.png?raw=true) |
| Eight spaces used | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/capacity-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/capacity-390.png?raw=true) |
| Recover after quota failure | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/recovery-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/recovery-390.png?raw=true) |
| Inspect the assembled plan | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/success-1440.png?raw=true) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99c281c361a141be272cc0b0bd06b647a700f6a6/docs/assets/pr19b/success-390.png?raw=true) |

## Ownership and entry

| Entry | First selection | Receiver and exit |
|---|---|---|
| Mission, open Maneuvers itinerary | Mission route | Select campaign and mission every visit. Stay returns to the itinerary. |
| Network & Deployment, Deployment results | Network & Deployment | Same explicit destination. Staying retains the constellation and results. |
| Signals, Setup | Signals | Same explicit destination. Pause playback and finish or cancel pending edits first. |
| Timeline, Upcoming events or Agenda heading, event details or Manage missions | Only available initialized section if there is just one. Otherwise choose explicitly. | The selected mission is visible in Attached plans. Change it there before opening the review. Return to that detail after saving. |

[Host](../../src/attachments/Host.tsx) loads the [review](../../src/attachments/Review.tsx) on demand. Opening Mission alone reads no campaign library. Planner review reads local campaign summaries and named records. The library enumerates and decodes campaigns, so a large library can add work beyond the single-campaign benchmarks below. Timeline passes its existing record. A missing campaign or an empty campaign offers an explicit trip to Timeline. A mission with no events works directly.

The first choice of destination retains visible checks. Retargeting or changing source resets defaults and destructive consent. IDs select records, while ordered labels, event counts, attachment state and wrapping text distinguish similar names. Timeline keeps its current event, filters, reference and preparation. An active Timeline edit keeps its existing leave guard and suppresses attachment actions. Back closes the same-URL review. Forward and reload cannot reopen a stale candidate. Escape, Cancel and Stay recover the trigger or a surviving local control. Only **View in Timeline** carries the committed record and mission to Timeline in memory. The saved plan has no URL or planner link.

## What gets saved

“This saves a separate copy. Later edits won’t sync.” The source selector identifies this operation. Inspection describes the assembled contents, without assigning all their history to the last source. The campaign owns the single association. The working store and named library retain independent lifecycles.

| Existing section | Incoming checked | Ordinary result | Replace entire plan |
|---|---|---|---|
| Absent | No | Omit | Omit |
| Present | No | Keep | Remove, listed by name and acknowledged |
| Absent | Yes | Add | Add |
| Present | Yes | Update the whole section, or Unchanged | Same |

- [proposeAttachment](../../src/campaign/attachment.ts) captures the selected working inputs or the inspected named draft using [capturePortablePlan](../../src/planning/snapshots.ts). The player labels correspond to `mission`, `relay` and `signals`. Present sections come from the portable selection. A decoded default mission only supplies pack context for communication-only plans. Unselected working drafts never supply retained data.
- Decode the old and incoming plans with `validatePlanningSnapshot`. Rebuild from the section owners through the same encoder. This recalculates requirements, coverage and the minimum supported version. [checkSystem](../../src/campaign/system.ts) verifies the calendar, pack identity, planning and reference fingerprints and custom coverage. A matching name cannot authorize a different pack. Keep the original installation, embed the required pack once and never switch the global system.
- If all radio consumers are retained, retain their radio. If all are selected, take their source radio. Without either consumer, omit radio. For mixed ownership compare all eight authored fields including raw numeric spelling, DSN extension, damping and science rate. Matching outputs alone are insufficient. Keep the old radio on equality. Otherwise show both values and block. Choose another source, align the settings outside review, select both consumers from one source, or deliberately replace the entire plan.
- [Draft guards](../../src/attachments/drafts.ts) exclude uninitialized sections and incomplete numbers. Signals shows the applied authored UT. The separate window anchor, exact numeric text, ordered relays, loadouts, direction and overrides survive the codec. The moving cursor, playback, unapplied date fields and proposed orbital placements are excluded. Review never applies a plan to a workspace. Future callers must also apply the draft guards. The portable codec alone can accept a finite number ending in a decimal point.
- [hasPlanChanges](../../src/planning/namedPlans.ts) compares encoded authorship with normalized object and map order. Route and relay order remain significant. A format-only upgrade, a new revision or a change to an unrelated section cannot create a save. Removal has its own confirmation with a campaign download. Mission identity, events, notes, provenance, durations, dates and session clocks stay intact.

## Publication and recovery

[useResult](../../src/attachments/useReview.ts) associates each asynchronous result with its exact inputs. A selection change immediately disables the prior proposal. A separate read gate discards late destination reads. Named sources go through `listPlans` / `inspectPlan` and a revision-checked `openPlan` read at confirmation. That read never loads the planner. The working source checks [the repository baseline](../../src/planning/workingPlanPersistence.ts) without flushing unrelated edits and checks the in-memory state and pack again. Reopen or **Review latest** to inspect newer inputs.

**The stores have separate transactions.** The final source read is the freshness cutoff. A source change after that point cannot change the detached reviewed contents. [campaigns.update](../../src/campaign/repository.ts) checks the loaded token and campaign revision. [changeCampaign](../../src/campaign/model.ts) checks the mission and association revisions. The database compares the previous slot and installation before publication. A real update sends one `replace-snapshot` command, keeps the association ID and rotates its revision. Initial attachment and removal use `attach-snapshot` and `remove-snapshot`. No remove-and-add interval exists.

An in-flight save locks repeat activation and traversal. The receipt follows transaction completion. A browser forced closed mid-write should reopen and inspect the mission before retrying. Stale tokens, deletion and restoration require review even with notifications disabled. A quota failure retains the choices for explicit retry. Unreadable records stay in place for recovery. No fallback creates a blank campaign.

[Backup v1](../../src/campaign/backup.ts) stays at 100 missions, 500 events per mission, 2,000 total, eight attached plans, 524,288 compact UTF-8 bytes per plan and 2,097,152 for the complete document. The original structural guards still apply. The UI shows current and proposed count and bytes. A ninth plan needs another campaign or deliberate removal after backup. At eight an update can still fit. For excess bytes try fewer sections, another compatible destination or carefully reviewed whole replacement. Nothing is evicted. Browser quota remains independent of the document limits.

## Local evidence

### Independent copies and rollback

The fixture uses 18 synthetic events including a fractional UT, intervention, source evidence and an undated task. The first through fourth committed copies are **Duna**, **Duna + named deployment**, **Duna + named deployment + Signals**, and **the same route and deployment + revised Signals**. Each step compares the exact retained planner inputs, other missions and event arrays against the previous record. In the Duna test a counter listens for successful campaign put transactions in the app tab, excluding fixture initialization, other profiles and reads.

| Action | Durable result |
|---|---|
| Attach once, then three updates | Four completed writes, one occupied slot. Same association ID through the updates. Its revision, the mission revision, campaign revision and local token change each time. |
| Rename, edit and delete the source in another tab, then reload | The four-satellite copy survives. No additional campaign writes. |
| Cancel whole replacement, then confirm the working Eve route alone | Still four writes after cancellation. Five after deliberate replacement. Removal of the other two sections requires explicit acknowledgement. |
| Download, then remove and restore in a fresh profile | Six writes after removal in the first profile. The separate restore reproduces the downloaded campaign with a fresh local token. |
| Try a different radio, a ninth attachment, a stale source or a stale destination | No replacement of durable data. In particular a range multiplier of 2 versus 1 blocks a mixed network. Both consumers together can be supplied explicitly. |
| Simulate quota abort, then retry | The first attempt keeps the original durable token and review choices. Only the explicit retry saves. |

[Proposal tests](../../src/campaign/attachment.test.ts) exercise 112 section/mode combinations, all eight radio fields in both directions, retained engine results on Stock and OPM, ordered and sparse inputs, a frozen older encoding, custom data, malformed evidence, limits and a structurally excessive document below the byte ceiling. Multibyte fixtures exercise the exact plan and campaign limits and one byte over. An individual incoming plan can fit where its combination cannot.

The local baseline build from the merged 19A tree accepted the candidate’s **12,008-byte three-section export** and returned the same bytes. Renaming the campaign there kept all missions unchanged. The candidate then accepted and re-exported its **12,011-byte** file identically. Rollback to that reader retains v1 records. It lacks the new editing controls. Existing collision rejection still applies. These two concrete files do not establish compatibility with every historical client or a missing custom pack.

### Local timing

[Reproduce the measurements](../../e2e/attached-plans-measure.mjs). Production build from source `7e57ff9`, before the duplicate-name echo adjustment. Headless Chromium 154.0.8037.57 at 1440 × 900 in one process. Five fresh contexts per profile, each with a first open and four warm repetitions. Loopback routing disables HTTP caching. The app tab runs the shipped code. A second tab seeds and verifies each committed result through a fresh repository connection and resets the previous plan outside the timer.

Each figure is **median / nearest-rank p95, milliseconds**. First-use n = 5, so p95 is the maximum. Warm n = 20. A synthetic DOM click or change starts each timer. The first animation frame at which the condition holds ends it. Open waits for both catalogs. Load waits for missions. Review waits for the validated, enabled proposal. Ready sums those three intervals within each trial, excluding gaps. Toggle adds Network & Deployment to a route update from 5% to 10% reserve, retaining Signals. Receipt includes source recheck and campaign publication. Return waits for Stay here to restore focus. Total runner time was 118.97 s for 100 measured updates, setup, 80 resets and reader checks. This measures local responsiveness, with no inference about player preference.

| Profile and sample | Open | Load | Review | Ready | Toggle | Receipt | Return |
|---|---:|---:|---:|---:|---:|---:|---:|
| ordinary · cold | 350.7 / 383.9 | 17.4 / 22.3 | 23.8 / 31.1 | 399.2 / 422.3 | 19.7 / 21.9 | 34.2 / 39.8 | 17.6 / 18.1 |
| ordinary · warm | 19 / 34.3 | 16.9 / 17.4 | 17.8 / 22.4 | 54.2 / 75.4 | 17.2 / 18.1 | 34.1 / 84 | 17.5 / 18.1 |
| dense · cold | 369.4 / 400.7 | 55.2 / 96.2 | 48.8 / 68.7 | 470.4 / 546.5 | 50.7 / 80.2 | 125.1 / 161.8 | 17.7 / 22.3 |
| dense · warm | 34.1 / 50.1 | 33.7 / 71.1 | 40.1 / 81 | 107.6 / 166.3 | 39.3 / 54.3 | 104.2 / 140.3 | 17.4 / 18 |
| custom · cold | 416.5 / 433.6 | 109.7 / 115.6 | 258 / 297.4 | 791.6 / 846.6 | 205.1 / 264.4 | 219 / 306.2 | 8.8 / 16.4 |
| custom · warm | 34.1 / 50.8 | 96.1 / 124.5 | 212.9 / 280.2 | 365.1 / 433.6 | 175.3 / 221.5 | 183.7 / 276.3 | 12.6 / 27.2 |
| near · cold | 383.5 / 385.4 | 74.9 / 93.2 | 82.5 / 126.3 | 559.2 / 586.6 | 81.7 / 87.1 | 156.8 / 161.5 | 14.8 / 21.1 |
| near · warm | 50.1 / 83.2 | 52 / 76.6 | 59.6 / 100.5 | 166.9 / 213.9 | 61.3 / 81.8 | 146.3 / 182.5 | 13.1 / 17.5 |

| Synthetic case | Missions / events / occupied slots | Compact document before → after (B) | Resulting plan (B) |
|---|---:|---:|---:|
| Ordinary Stock | 5 / 18 / 1 | 11,227 → 12,008 | 3,918 |
| Dense Stock | 20 / 2,000 / 8 | 536,547 → 537,328 | 3,918 |
| Custom Atlas | 5 / 18 / 1 | 521,325 → 522,105 | 514,017 |
| Near capacity | 20 / 2,000 / 8 | 2,093,056 → 2,093,837 | 3,918 |

Large embedded data cost more here than many small events. Keep validation on discrete choices and guard stale completions. Avoid serializing on every planner keystroke. Older production has no equivalent save control. The original 19A study simulated receipts, so it supplies no comparable durable latency.

### Layout and loading

The production controls use local actions and the existing desktop panels and phone navigation. Compare the [19A placements](PR19A_CROSS_WORKSPACE.md#where-the-action-fits). The system selector, Plans, utility links and global navigation stay in place. The Mission map keeps its header and zoom controls. The Network action sits above the diagram. Signals wraps onto a second line in narrower Setup columns. Setup can scroll independently of the graph. The review covers the underlying workspace temporarily.

The design critique used Impeccable’s hierarchy, interaction and accessibility guidance and independent render inspection. One primary decision stays in the footer. The free-scrolling section list separates the attached and incoming values. A high-contrast live error sits above the footer. A native selection echoes long names in wrapping text. At small heights, including large text, scroll the body and long error independently. A keyboard focus ring and Escape work without hover. The sheet fits the visual viewport with safe-area padding. Calculated foreground/background contrast is 9.70 for confirmation, 10.44 for secondary text on inset and 10.66 for the warning. These are token comparisons, excluding disabled states.

At 1280 × 720 the ordinary Timeline plot measures 1,024 × 270.47 CSS px before and after. The cue in its lower heading goes from 1,019 to 906 px wide. The control row stays 46 px high. The 1440 × 900 plot is 1,152 × 402.17. At 390 × 844 six complete Agenda rows fit on the same 18-event whole-second fixture. A fractional time wrapping over two lines left five rows in a separate stress run. The ordinary result is fixture-specific. An early extra action beside the compact Timeline chart cut width from 390 to 276. Removing it restored 390 × 631 and pixel-identical captures on the same fixture. From the compact chart use Agenda or open an event. In a maximized wide chart restore the lower heading.

The [capture runner](../../e2e/attached-plans-review.mjs) checked 24 host placements across 1440 × 900, 1280 × 720, 390 × 844, 320 × 568, 667 × 375 and 390 × 462. The last case used 125% root text. The four main controls passed nine sampled hit points each, with no detected clipping or page overflow. At 390 × 844 each is 44 px high. The fine-pointer planner actions are 32 px. All 24 incremental, conflict, replacement and quota layouts retained an accessible footer and no measured horizontal overflow. At the smallest enlarged height no Agenda row fits in full without scrolling. This remains a constrained reading layout.

A separate matched Duna check in both builds found identical map rectangles before, during and after opening Maneuvers. At 390 × 844 this was 390 × 456.81 → 390 × 351.31 → 390 × 456.81. At 667 × 375 and 390 × 462 the open itinerary already replaces the map. Closing restores it. At 1280 × 720 after rotating up from phone sizes the map width went from 1,280 to 947.20 in both builds.

Initial Mission browser script responses changed from 11 to 12, 1,107,006 to 1,110,234 raw bytes and 350,770 to 351,968 summed gzip bytes (+1,198 B, 0.34%). Node 24 default gzip was applied independently to each response. The extra initial request is the shared Close icon. Review, Timeline and Signals are separate lazy chunks and absent from the initial requests. The review JS itself is 19.42 kB raw and 7.23 kB gzip by Vite, plus 3.11 kB raw CSS and shared dependencies. The preceding timing build differs by one compressed byte on the initial route. Both builds retain the Vite large-chunk warning. Asset names and shipped JS intentionally change for 19B. The isolated 19A harness, gallery, fixture bundle and test controls are outside the product graph.

### Reproduction

Use Node 24, a clean disposable checkout and the locked install. The scripts below use loopback, synthetic plans, separate browser profiles, Chromium and the two existing Playwright projects. The fixture bundle is built only in memory on a Playwright-fulfilled blank document. Keep the existing browser installation. Run one browser job at a time.

```bash
npm ci --no-fund --no-audit
npm test
npm run lint
node_modules/.bin/tsc --noEmit -p tsconfig.app.json
node_modules/.bin/tsc --noEmit -p tsconfig.node.json
node_modules/.bin/tsc --noEmit --target es2023 --module esnext --moduleResolution bundler --strict --skipLibCheck --types node,vite/client --lib es2023,dom,dom.iterable --allowImportingTsExtensions --ignoreConfig e2e/{attached-plans,attachment-signals,attachment-destinations}.spec.ts
npm run test:deployment
export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium
new=(e2e/{attached-plans,attachment-signals,attachment-destinations}.spec.ts)
node_modules/.bin/playwright test --retries=0 "${new[@]}"
export VITE_DEPLOY_TARGET=cloudflare WRANGLER_SEND_METRICS=false
npm run build
prod=(node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0)
"${prod[@]}" "${new[@]}"
"${prod[@]}" "${new[@]}" --grep 'two tabs reviewing|double activation|only the latest section|a cold review|silent working revision|delete and restore of the identical'
"${prod[@]}" e2e/{timeline,timeline-navigation,timeline-chart,campaign-persistence,saved-plans,plan-sharing,workspaces,workspace-layout,multi-stop,signals-workspace,network-workspace,context-mission,context-signals,spatial-placement,mobile-usability}.spec.ts --grep 'creates a real checklist|keeps drafts through view switches|declining Back twice|declining Forward|retargets an open context menu|creates once on the clicked mission|preserves unreadable|round-trips two same-name|same-origin tabs arbitrate|renaming and deleting a named source|aborting after put|keeps unsaved changes across remote update|reopens unfinished Signals|shares only selected inputs|shares the saved revision|blocks a stale working replacement|retains the document|a Network edit is protected|desktop dock stays pinned|mobile results replace|keyboard-sized viewport|visits the Mun before|opens at the dated map|links compact relay|shares the Stock constellation|retains the compact draft|rapid Mission retargeting|phone picker, Tab|rapid System retargeting|Path picker inspects|rapid spatial retarget|System pick agrees|plans a mission by touch'
git diff --check c6b8ecf
```

For the reader comparison first build the unchanged `c6b8ecf` in a clean checkout with the same environment. Keep that output separately and serve it on 4218. Serve the candidate on 4219. When using two outputs with one Vite installation the second local preview needs the duplicate-server option. No production service is involved.

```bash
# Separate terminals, with BASE_DIST set to the absolute clean build directory
node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort --outDir "$BASE_DIST"
node_modules/.bin/vite preview --host 127.0.0.1 --port 4219 --strictPort --bypass-lock
CHROMIUM=/usr/bin/chromium node e2e/attached-plans-measure.mjs
REVIEW_OUTPUT="$(mktemp -d)" node e2e/attached-plans-review.mjs
```

## Validation ledger

- Verified `develop/v2.0.0` at `c6b8ecfd5fa863f2a0e9882f9c24ca4eebbf6e63`. Parent `ad2ccf2bcd36b22a55d02fb52bdec0069a188ee6`. The squash and reviewed head `40d5f0ed91b6f60ff38ca8abdeb13cac0ca7d8dc` share tree `4bec5f63f76e0016b896b067cb6ab9b12f54d436`. Built the clean control before editing with the same locked install, path and Cloudflare target.
- The original `work` checkout at `ad0fe3d` was clean including untracked files. Its ignored state was left alone. One task worktree was added. Startup free space 31,932,444,672 bytes, 2,096,631 free inodes, 4 CPU equivalents, 16 GiB memory limit. Git 2.52, Node 24.19, npm 11.9, Chromium 154.0.8037.57. After validation, with the worktree and evidence present, 30,921,310,208 bytes and 2,022,279 inodes remained free.
- The shipped source under test is `929a0dc1cf5d34d2fbc6796bfe54283f4a1f6b95`. Development 46/46 on `4b35e7d` before removing the extra chart action. Local production 46/46 afterward. Existing production controls passed 67 cases in 2.4 minutes with one built-in desktop skip for the touch-only case, which passed on mobile. A separate 14-case production repeat of races, suppressed notifications, delayed validation, rapid activation and Back passed in 39 seconds. Both projects use normal limits, retain-on-failure tracing, two workers and zero retries. The development suite took 3.2 minutes and production took 2.0 minutes. These are runner times.
- Full Vitest passed 2,222 tests in 107 files (27.16 s). Strict TypeScript passed for application and tooling projects. The new Playwright files also compiled independently in strict mode. Full ESLint passed. Local deployment-policy tests passed 61 Node and 25 Python cases. Production build, whitespace, rendered Markdown, local file references and pinned image checks passed. No hosted results were requested.
- Early development evidence is separate. Two new baseline-reading regressions failed before implementation, then 39/39 working persistence cases passed. Corrected initial test assumptions about frozen pack identity, versioned network mode and typing. Removed an unsupported MUI escape prop and fixed hook lint issues. A held lazy module exposed a duplicate opener and edit window. A blocking fallback now admits one entry. An early dirty-guard test awaited an intentionally declined cross-document traversal and now checks a declined in-app departure. Hot updates interrupted two exploratory runs. Two concurrent Signals probes missed the pre-interaction workspace expectation. Both passed on a standard two-worker job. The first gallery launch needed a second Vite preview on its own port. The first six-row comparison used fractional UT which differed from the reference fixture. Both measurements are reported above. A final development subset initially found the ended server’s lock. Confirmed its zombie PID and closed port before moving the task-owned lock aside.
- Physical touch, a real software keyboard, screen readers and non-Chromium engines remain unverified. Pixel 7 emulation, CSS viewports, keyboard actions and accessible-name assertions are distinct from those checks. Quota, denied access, held requests and suppressed notifications are controlled faults in disposable profiles. Storage, codecs, commands and successful browser transactions are real. No player telemetry or saved data was used.
- A subsequent six-case development check passed five. The extra mobile assertion assumed the two identically named campaigns always occupied positions one and two. The initial Red Horizon campaign can sort between them, making the selected campaign third. The application displayed the correct position. Test-only fix `53c4ff5` verifies the selected identity and its exact ordinal. The corrected development subset passed 6/6 (21.7 s) and the affected case passed 2/2 on local production (7.4 s). Strict browser-test TypeScript and targeted lint also passed after this correction. No limits, traces, original assertions or timeouts changed.

## Boundary for 19C

The association has its own identity and a rotating revision, with no durable per-section source genealogy. Even an update to Signals can rotate the revision of the copy holding an unchanged route. Never infer that events are obsolete from this alone. A later checklist proposal needs separate player consent, chronology from the route engine, stable visit and step lineage or human review, preservation of manual edits and atomic publication against current campaign state. No checklist, scheduling, event-time inspection, applying a copy back to a planner or live integration is part of 19B.
