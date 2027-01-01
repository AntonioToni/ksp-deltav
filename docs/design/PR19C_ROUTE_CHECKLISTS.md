# PR 19C · Route checklists in Timeline

**Recommendation.** Keep generation a separate decision after attaching a plan. Automatically pair event identities only while the same tab can prove the complete route and the local chain of saves. After a route change, reload or restore, make the player pair events. This costs a comparison per reused task. It keeps two visits to the Mun from trading a time, a completion or someone's notes.

Refs #91 and #112. [19A study](PR19A_CROSS_WORKSPACE.md) · [19B attachment contract](PR19B_TIMELINE_PLANS.md#boundary-for-19c) · [Campaign storage](PR17_CAMPAIGN_PERSISTENCE.md) · [Timeline](PR18B_TIMELINE.md).

## Four minutes in Red Horizon

1. **0:00–0:45** In Mission, set Stock Kerbin low orbit → Mun low orbit → Minmus low orbit → Mun low orbit → Duna low orbit. Choose one way and 10% reserve. From Maneuvers use **Add to Timeline**. Choose an existing campaign and empty mission. Copy only Mission route. **View in Timeline** shows the independent plan and zero events.
2. **0:45–1:30** Open **Review route checklist**. Check legs 2 and 3. Both cost 330 m/s and point in opposite directions. Select none, pick those two and cancel. Reopen, **Add 10 tasks** once and **View Checklist**. Reopening offers zero additions.
3. **1:30–2:30** Schedule the first Mun insertion on Y1 D5 at midnight for one minute. Change its title, note, priority and status. Check Agenda. Update only Signals through **Attached plans**. Check the same route again. The Mun edit survives.
4. **2:30–4:00** Update Mission without the second Mun stop and enable ideal Duna capture. Open the nine-task review. Compare visit one to the completed event. Keep the title. Pair the appropriate capture and choose only the source change. Add missing tasks, inspect **Preview stored order** and acknowledge possible duplicates. Save or cancel. After reload, check the picker before adding anything.

## Production gallery

| Review point | 1440 × 900 | 390 × 844 |
| --- | --- | --- |
| Attached plan · empty mission | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/desktop-entry.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/phone-entry.png) |
| Ten tasks and full budget | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/desktop-preview.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/phone-preview.png) |
| Partial selection · opposite 330 m/s visits | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/desktop-visits.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/phone-visits.png) |
| Two candidates · no automatic pairing | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/desktop-ambiguous.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/phone-ambiguous.png) |
| Completed Mun visit and protected title | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/desktop-edits.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/phone-edits.png) |
| Aerobraking · replace source only | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/desktop-compare.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/phone-compare.png) |
| 500-event limit and backup | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/desktop-capacity.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/phone-capacity.png) |
| Concurrent edit and fresh review | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/desktop-conflict.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/phone-conflict.png) |
| Filtered Checklist after regeneration | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/desktop-result.png) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/578fa2d3eb2db9cf2da00b5130e2a03f9479cb43/docs/assets/pr19c/phone-result.png) |

## What the Duna journey saved

The paired desktop and mobile journeys use synthetic saves. The first attaches via Mission, cancels and then generates. The second begins with the same validated attachment, generates through the UI and continues through editing, Signals, route update, regeneration and a fresh-profile restore.

| Operation | Events before → after | Completed campaign writes in that operation |
| --- | ---: | ---: |
| 19B add Mission only | 0 → 0 | 1 |
| Open, select two, cancel | 0 → 0 | 0 |
| Generate, then reopen unchanged | 0 → 10 | 1 for generation, 0 on reopen |
| Edit first insertion, cancel another step in the editor, add a lookalike | 10 → 11 | 3 |
| 19B update Signals, then update Mission | 11 → 11 | 2 independent saves, no event changes |
| Pair lookalike and request a source edit, then cancel | 11 → 11 | 0 |
| Pair seven, add two and accept one source change | 11 → 13 | 1 |
| Repeat, reload and export | 13 → 13 | 0 |
| Restore to a free identity in a fresh profile, explicitly pair nine and review | 0 → 13 → 13 | 1 restore, 0 checklist writes |

| Prior stored positions | Revised route steps | Resulting stored positions and fields |
| --- | --- | --- |
| 1–3 | 1–3 | 1–3 unchanged. Event 2 retains “Enter Mun orbit · crew A”, UT 86400, 60 s, high priority, completed, original source, intervention and “🛰️ Verify fuel • Δv 280 m/s”. |
| 4–6 | Unpaired | 4–6 stay in place, including the cancelled return to Mun. |
| None | 4–5 | 7–8 new, planned, normal priority, intervention, blank notes. No start or duration keys. |
| 7–8 | 6–7 | 9–10 unchanged. |
| 9 | 8 | 11 retains identity and title. Only the approved source changes to ideal capture with a 250 m/s reference. Its event revision rotates. |
| 10 | 9 | 12 keeps its original title and source by choice. |
| 11 | Unpaired | 13 remains a manual event with the same title as event 1. |

Twelve undated rows are visible in Checklist. The thirteenth is the completed, dated event in Agenda. The separate 500-event test pairs events 500 and 1 in reverse order, selects route order, verifies both positions and preserves all 498 intervening rows.

## Authority and route evidence

[deriveRoute](../../src/checklist/route.ts) reads the selected mission's attached portable Mission section. It checks system, calendar, built-in or installed custom data, embedded snapshot, planning and reference fingerprints through [checkSystem](../../src/campaign/system.ts) and [validatePlanningSnapshot](../../src/planning/snapshots.ts). Mission already has its decoded shape in every supported portable version. The review never loads a working plan, opens a named source, installs data or switches systems.

The shared [itineraryDirections](../../src/utils/mission.ts) supplies the same ordered stages as [MissionItinerary](../../src/workspaces/MissionItinerary.tsx). Graph, connection allowances, atmospheric adjustment, ordered route, estimate basis and reserve use the existing production functions. [Parity tests](../../src/checklist/route.test.ts) compare raw directed edges against engine output and rows rendered by the actual itinerary, stubbing the body navigation button. The 19A values remain exact.

| Stock orbit fixture | Tasks | Base m/s | With 10% reserve m/s |
| --- | ---: | ---: | ---: |
| One way | 10 | 4,610 | 5,071 |
| Round trip | 20 | 9,220 | 10,142 |
| Return only, beginning at Duna | 10 | 4,610 | 5,071 |
| Remove second Mun and use Duna aerobraking | 9 | 3,610 | 3,971 |

One way costs 860, 280, 330, 330, 280, 860, 930, 130, 250 and 360 m/s in order. Revised tasks 8 and 9 are modeled atmospheric captures at zero budget with 250 and 360 m/s references. Reserves, totals, checkpoint labels and references never become tasks. Full-route totals stay fixed during partial selection. Each included maneuver or modeled atmospheric task requires player intervention. A reference landing placeholder stays an estimate. Explicit user allowances and plain zero links are excluded. This narrows the study's edge enumeration. The Mun encounter gives a 3,390 m/s route with no inferred gravity assist. No transfer windows, safe-entry claims, dates, durations or completion are inferred.

The 123 m/s Kcalbeloh–Rouqea whole-link allowance and a start equal to the end without stops both produce a valid empty list. A missing required link fails with recovery guidance. Neither can publish. Additional checks include OPM 11,927 m/s and RSS 14,660 m/s return fixtures, asymmetric fractional custom costs, long Unicode labels, zero links and repeated directed edges. Only new generated strings are fitted by grapheme to the existing bounds. Review shows the full directed endpoints. Comparisons use unrounded inputs and engine results.

## Reconciliation, ordering and publication

- [Tab memory](../../src/checklist/memory.ts) holds up to eight recent successful mappings. It checks campaign, mission, association and nonportable record token. Only known local writes advance that token. Full replacement or loss of the association discards evidence. Restore, other tabs and a reload break continuity. No sidecar, source marker, URL parameter, database change or durable relationship.
- The complete route signature includes system evidence, mode, ordered stops, settings and the directed context of every leg, including occurrences, visits and skipped rows. Reserve and other workspaces cannot change step identity. Only exact evidence permits reuse of a still-present event ID at a known step. Locally skipped or deleted events stay skipped. After losing evidence a genuinely empty current list offers all tasks again. v1 cannot distinguish a cleared list from a new mission.
- [Comparison](../../src/checklist/Compare.tsx) suggests candidates by previous edge, title or source. These hints never grant a match. Without proof, existing work means zero additions by default. Search spans the whole receiving mission, including dated, cancelled and completed events. Positions disambiguate labels. IDs enforce one-to-one pairing. Only one picker is rendered. Search and paging keep the staged choices. Previous generated fields are available only for fields actually generated in this tab. Otherwise treat the current fields as player work.
- Pairing alone writes nothing. Two independent checkboxes authorize replacement of title or source, with exact current and proposed values. Everything else survives. No concatenation, deletion or implicit cleanup. Additions in a populated mission require duplicate acknowledgement. Changed choices clear that acknowledgement. The stored preview pages 25 rows at a time.
- [Staging](../../src/campaign/checklist.ts) inserts each run of new tasks before the next paired event or immediately after the last. With no anchors it appends. Inverted pairs require an explicit choice before changes can be saved. Keeping order appends additions. Route order refills only paired slots, leaving other rows interleaved. The preview flags changes to equal-UT ties. Moves alone preserve event revisions. Counts for updates and moves may overlap. The main action counts distinct changed rows.
- [Review](../../src/checklist/Review.tsx) uses the existing modal history entry. Escape and Back dismiss it, Cancel returns to Attached plans. Dirty choices require confirmation. Forward cannot replay a write. **View Checklist** deliberately scopes the view to the mission, clears status and intervention filters and reveals the relevant page. Done preserves the prior context. Dated work, even a fully scheduled route, stays in Agenda. Existing Timeline editing guards still take precedence.
- **One transaction.** Preparation detaches and freezes a validated review and allocates identities once. The UI and [repository](../../src/campaign/repository.ts) share the same pure projection. Confirmation reads the current record, compares the complete document, token and nested revisions, re-derives the route and rechecks every choice. Only add, skip or reuse of an owned distinct ID with explicit field flags are permitted. Order is derived. Malformed commands, stale reads and invalid final results cannot write a prefix.
- Expensive checks run before the read/write transaction. [commit](../../src/campaign/database.ts) compares the actual record token and serialized original again, checks the installation and writes a single record. The unique index guards cross-campaign identities. Notification and receipt follow transaction completion. Only a material result rotates the campaign and mission revisions. No updates to other missions, snapshots, planner stores or clock settings.
- Conflicts require fresh review and consent. Recoverable errors leave selections available for explicit retry. Browser quota differs from document capacity. A pending commit locks controls and guards navigation. Forced closure can leave the outcome unknown. Reopen and check the stored events before trying again.
- Compact UTF-8 preflight uses the v1 backup encoder. Limits stay at 100 missions, 500 events per mission, 2,000 total, eight attachments, 512 KiB per plan, 2 MiB per campaign and 120/4,096/512 characters for title/notes/source under existing string rules. Tests exercise 499/500/501 and 1,999/2,000/2,001, exact and one byte over with multibyte content, and the 100,000-value bound. Select fewer additions or back up before deliberate cleanup.

## Reader compatibility and rollback

Production candidate exports were restored and exported byte-for-byte by the unchanged #145 squash. Generation measured 13,607 bytes, regeneration 13,853. After a rename in the old app, fresh candidate profiles restored and re-exported 13,610 and 13,856 bytes exactly. This independent reader probe changes only task 9's paired source in a ten-row mission. It also checks a sibling Unicode note and UT 0.125 s milestone. Rollback to #145 leaves ordinary editable events and attachments. The older build has no comparison UI. There is no migration or automatic undo. Export before manual cleanup.

## Next boundary

19D can reuse the detached review, trusted allocations, exact final-document preflight and single-record compare-and-swap pattern. Give any future release staging a separate typed command and its own engine evidence. The checklist command accepts no arbitrary event payload or times. Persistent automatic regeneration would need versioned route occurrence lineage, last-generated fields, deletion intent, reader negotiation and migration. Those decisions, deployment releases and event-time Signals inspection are outside this change.

## Local evidence

### Environment and method

Git transport verified development at `df37b9afc93680ecb07b6021ea6495e9e82ecf0a`, parent `c6b8ecfd5fa863f2a0e9882f9c24ca4eebbf6e63`. The reviewed #145 head `f3364312d1c0a1e38a02f6f59f3efcc680ff45ea` and squash share tree `d5cd1a44194ec51ebafbca81ac0a0e0dd96da958`. The sole inherited checkout was clean on obsolete `ad0fe3d` with ignored dependencies and output. Left it intact. Started with 31,883,264,000 available bytes and 2,096,290 free inodes. Used one new worktree, lockfile install, Linux, four CPU equivalents, 16 GiB limit, Git 2.52, Node 24.19.0, npm 11.9 and Chromium 154.0.8037.57. Before publication the volume still had 30,896,590,848 bytes available and 2,021,897 free inodes.

### Time to review and save

All cells give median / nearest-rank p95 in milliseconds. Five fresh Chromium contexts per profile, one first cycle and four repeats each. Cold p95 is the slowest of five. Each 1440 × 900 production cycle starts after Attached plans loads. Synthetic clicks are timed to the first animation frame with the expected DOM state. Picker opens one comparison, Pair chooses a real ID and Receipt includes validation, durable commit and receipt render. Return measures Done until focus returns. Revised and Compare time the nine-step open and picker after a separate 19B update, with modules already loaded. These numbers include rendering and browser scheduling. They do not measure reading, thinking or user preference.

Derive is independent. A production Vite build of the actual selector in a blank tab times verification and route derivation without UI or database work. The separate timing fixtures use the same validated profiles with an extra existing event for pairing in ordinary and custom. The other cases have 490 receiving events and 1,990 total. Atlas embeds a 511,663-byte portable plan. Near limit starts 8,192 B below 2 MiB.

**First use per context, n = 5**

| Operation | Ordinary | Dense | Custom | Near limit |
| --- | ---: | ---: | ---: | ---: |
| Derive | 14.6 / 19.6 | 12.1 / 12.9 | 84.8 / 130 | 13.4 / 27.9 |
| Open | 339.5 / 359.9 | 378.5 / 387.3 | 487.4 / 596.4 | 441.7 / 536 |
| Select | 16.3 / 16.8 | 25.1 / 74.3 | 26 / 35.7 | 54.4 / 66.7 |
| Picker | 16.8 / 16.9 | 23.3 / 25.2 | 16.8 / 17.8 | 25.2 / 28.4 |
| Pair | 16.8 / 18.1 | 21.2 / 29 | 21.5 / 38.4 | 53.1 / 99.5 |
| Receipt | 35.8 / 47 | 131.3 / 182.6 | 259.5 / 392.1 | 199.2 / 250.5 |
| Return | 17.3 / 17.4 | 22.6 / 34.8 | 29.5 / 156 | 34.3 / 59.5 |
| Revised | 23.5 / 33.2 | 60.5 / 65.9 | 207.8 / 237.5 | 105.1 / 132.7 |
| Compare | 16.9 / 18.1 | 20.5 / 33.4 | 17.3 / 21.3 | 20.9 / 23.7 |

**Repeated use, n = 20**

| Operation | Ordinary | Dense | Custom | Near limit |
| --- | ---: | ---: | ---: | ---: |
| Derive | 4.55 / 6.2 | 3.7 / 5.3 | 71.05 / 138.9 | 3.75 / 5.6 |
| Open | 21.95 / 33.9 | 48.3 / 81 | 169.9 / 267.3 | 102.6 / 154.5 |
| Select | 16.75 / 16.8 | 17.4 / 27.4 | 19.4 / 27.9 | 39.2 / 74.1 |
| Picker | 16.7 / 17.1 | 18.95 / 48.2 | 16.5 / 20.2 | 19.75 / 28.3 |
| Pair | 16.75 / 16.9 | 20.35 / 32.9 | 17.4 / 28.2 | 43 / 73 |
| Receipt | 34.45 / 110.7 | 113.85 / 198.4 | 223.45 / 364.3 | 214.85 / 338.6 |
| Return | 17.1 / 17.4 | 16.95 / 25.7 | 22.25 / 73.6 | 29.05 / 54.8 |
| Revised | 20.25 / 33.6 | 53.2 / 95.4 | 166.2 / 224.5 | 101.65 / 227.5 |
| Compare | 17 / 17.3 | 21.15 / 42.8 | 15 / 22.9 | 22.2 / 32.7 |

| Fixture | Events before | Backup before → after checklist → after plan update (bytes) |
| --- | ---: | --- |
| Ordinary | 16 | 9,232 → 9,826 → 10,008 |
| Dense | 1,990 | 460,505 → 461,099 → 461,281 |
| Custom | 16 | 519,202 → 519,800 → 519,980 |
| Near | 1,990 | 2,088,960 → 2,089,554 → 2,089,736 |

The interactive runner took 226.36 s for 100 cycles, verifying 100 checklist saves (one insertion plus one accepted source edit) and 100 independent plan updates. Independent verification reads, fixture resets and setup are outside interaction times. Reads required by the UI are included. No changes were observed in the working or named records.

The first open includes fetching the review modules over loopback. Near capacity, changing a pairing cost 43 ms at the warm median compared with 16.75 ms in the ordinary sample. Each material selection validates the prospective document once. Searching the picker, paging and expanding a comparison do not recompute the document. The custom pack had the slowest warm receipt (223.45 ms median) despite holding fewer events. Keep the pending state and installation checks. A slower device or real network may take longer.

### Layout, accessibility and cost

Both builds show six complete 390 × 844 phone Agenda rows and a 1024 × 270.46875 plot at 1280 × 720 with the same 18-event whole-second fixture and manual clock. The initial 1440 × 900 plot was 1152 × 402.17. No permanent checklist chrome or additional map controls.

The review uses the existing dialog and visual viewport handling. The cost and field comparison stack on narrow screens. The summary and confirmation remain outside the list scroller. The page shows one active comparison and provides a shortcut to duplicate consent. Reviewed hierarchy, focus and contrast with Impeccable guidance and inspected independent renders. The shared 19B color pairs give 9.70:1 for confirmation, 10.44:1 for secondary text on inset and 10.66:1 for the warning. Disabled colors are excluded. Controls were checked at 1280 × 720, 390 × 844 with a 20 px root, 320 × 568, 667 × 320 and 390 × 356. Tests cover Tab, arrow navigation, Space, Enter, Escape, Back, Forward, accessible names, long text, reduced motion and at least 44 px label/button height. Chromium desktop and Pixel 7 emulation only. Physical devices, real software keyboards, assistive technology and other browser engines remain unverified.

| Browser JS phase | #145 requests / gzip B | Candidate requests / gzip B |
| --- | ---: | ---: |
| Initial Mission | 12 / 351,968 | 13 / 352,579 |
| Enter Timeline | 3 / 33,492 | 3 / 34,558 |
| Attached plans | 2 / 8,331 | 2 / 8,750 |
| Review route checklist | Unavailable | 2 / 9,099 |

Each distinct local script response was recompressed independently with Node gzip. Initial raw JS changed from 1,110,234 to 1,110,449 B. The shared Mission utilities now have a separate chunk, costing an extra request and 611 B compressed overall (+0.17%). The checklist review and command load only on demand. No new public assets, routes or runtime dependencies.

Unchanged desktop controls were measured from click through two animation frames with result assertions, alternating the two builds. Each cell gives median / nearest-rank p95 in ms. The frame floor here is about 33 ms.

| Fixture and interaction | Base first (5) | Candidate first (5) | Base warm (20) | Candidate warm (20) |
| --- | ---: | ---: | ---: | ---: |
| 18 events, select marker | 34.5 / 36.6 | 34.9 / 35.2 | 33.3 / 34.9 | 33.3 / 33.8 |
| 18, Agenda | 33.3 / 33.5 | 33.4 / 34.2 | 33.3 / 38.3 | 33.3 / 33.5 |
| 2,000, select marker | 34.9 / 37.3 | 35.2 / 49.9 | 33.3 / 33.8 | 33.3 / 35.0 |
| 2,000, Agenda | 33.5 / 54.4 | 33.8 / 62.7 | 34.75 / 46.3 | 36.65 / 76.3 |
| 2,000, Timeline | 33.5 / 34.1 | 33.5 / 39.7 | 33.35 / 35.7 | 33.3 / 37.2 |

The dense Agenda tail rose 30 ms in this sample. The review was unopened. Twenty samples cannot isolate a cause or establish perceived responsiveness. Keep dense switching in regression coverage. The controls plus derivation runner took 86.81 s. Cross-reader runner time was 10.84 s.

## Reproduction

Use a clean checkout, Node 24, npm and an installed Chromium. Save the base `dist` separately before applying the feature. All servers are loopback-only. The browser journeys run on the repository's dev server and local Wrangler server. The 4218/4219 previews serve the isolated measurement runners. No player saves or hosted evidence are needed.

```bash
npm ci --no-fund --no-audit
export VITE_DEPLOY_TARGET=cloudflare WRANGLER_SEND_METRICS=false
export CHROMIUM=/usr/bin/chromium
npm run build
# At df37b9a, set BASE_DIST to a new absolute scratch directory.
mkdir "$BASE_DIST"
cp -a dist/. "$BASE_DIST/"
# Repeat the install and build at the candidate. Serve in separate terminals.
node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort --outDir "$BASE_DIST"
node_modules/.bin/vite preview --host 127.0.0.1 --port 4219 --strictPort --bypass-lock
node e2e/route-checklist-readers.mjs 4218 4219 readers
node e2e/route-checklist-readers.mjs 4218 4219 timeline derive
node e2e/route-checklist-measure.mjs 4219
npm test
npm run lint
npm run test:deployment
node_modules/.bin/tsc --noEmit -p tsconfig.app.json
node_modules/.bin/tsc --noEmit -p tsconfig.node.json
node_modules/.bin/tsc --noEmit --target es2023 --module esnext --moduleResolution bundler --strict --skipLibCheck --types node,vite/client --lib es2023,dom,dom.iterable --allowImportingTsExtensions --ignoreConfig e2e/route-checklists*.spec.ts
node_modules/.bin/playwright test --retries=0 e2e/route-checklists*.spec.ts
node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 e2e/route-checklists*.spec.ts
node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 e2e/route-checklists*.spec.ts -g 'two valid reviews race|double submit and interrupted navigation|forced closure during'
ROUTE_GALLERY="$PWD/test-results/captures" node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 e2e/route-checklists*.spec.ts -g 'concurrent event edit|500 events|attach from Mission|preserve edited Mun'
node_modules/.bin/playwright test --config=playwright.production.config.ts --retries=0 e2e/{timeline,timeline-navigation,timeline-chart,timeline-editing,campaign-persistence,saved-plans,workspace-layout,multi-stop,attached-plans,attachment-destinations,attachment-signals,return-only,planner,atmospheric-assistance}.spec.ts --grep 'creates a real checklist|keeps drafts through view switches|declining Back twice|declining Forward|retargets an open context menu|creates once on the clicked mission|preserves unreadable|round-trips two same-name|same-origin tabs arbitrate|renaming and deleting a named source|aborting after put|keeps unsaved changes across remote update|reopens unfinished Signals|desktop dock stays pinned|mobile results replace|keyboard-sized viewport|visits the Mun before|Duna keeps one independent|Timeline requires explicit sections|incompatible shared radio|full campaigns allow|unchanged copies and cancelled|matching names cannot|precise applied Signals date|switches modes|preserves the Duna ascent|adds redundancy|keeps filters while adding|confirms the precise repeated visit|keeps prep and the exact clock'
git diff --check df37b9a
pandoc -f gfm -t html5 docs/design/PR19C_ROUTE_CHECKLISTS.md -o /tmp/pr19c.html
```

## Validation ledger

Production code at `838c402c88b1798034831d12cf8cd2402c9bfeba`. The timing, browser and screenshot commits through `755d5a978c84e2e3c630c3c1eae7e10870c071c8` do not change that code. The additional scheduled-route test is at `c2e396f013d2cc4c24cc991acec5a404907f34f2`. The gallery is pinned to `578fa2d3eb2db9cf2da00b5130e2a03f9479cb43`. All results below are local.

| Check | Evidence |
| --- | --- |
| Focused during development | 66 route, Mission and basis tests, 12 staging tests and four session-memory tests passed. These sets overlap the full run. |
| Final Vitest | 2,250 passed in 110 files, 27.98 s. |
| Static and build | Full ESLint, strict app and tooling TypeScript, separate strict browser-test TypeScript and Cloudflare-targeted production build passed. Both builds emitted the existing chunk-size warning. |
| Deployment contract tests | 61 Node and 25 Python tests passed locally. |
| New browser journeys | 36/36 in development (34 in 2.6 min plus two dated-route cases in 12.9 s). 36/36 on local production (34 in 1.5 min plus two dated-route cases in 7.6 s). |
| Additional production samples | Eight repeated race, double-submit and forced-close cases passed (24.6 s). Eight separate gallery journeys passed (51.7 s). |
| Existing production controls | 60/60 in 2.2 min across 14 unchanged files covering persistence, backup, 19B, Timeline editing, chart, navigation, Mission, named plans and layout. |
| Documentation | Four changed Markdown documents rendered with Pandoc. Checked 124 local or pinned targets including 18 distinct full-size PNGs against the evidence commit. No synthetic fixture globals, study paths or gallery links in the production JS, CSS or HTML. Whitespace checked against the base. |

The browser projects kept their normal assertions, limits, two workers, retain-on-failure traces and zero retries. In disposable same-origin tabs both broadcast modes produced one winning writer and one conflict. Event edits, a plan replacement and a delete followed by identical restore each stopped a pending proposal. The large-pack test removes the installed pack during validation. No loser wrote. Denial, quota, controlled transaction abort, held reads and disabled notifications are injected faults. The repository, IDB writes, completed transaction counts, reopen reads, native backup and editor flows are real. Forced close accepts only an unchanged or complete stored record.

**Earlier observations.** Initial desktop and mobile editor probes timed out on the Status label. Selecting the named combobox resolved the test error. Both reruns passed. Three early desktop stale-refresh tests left the new discard confirmation unanswered. The corrected journeys check both declining and accepting it. The 34-case development run passed after those corrections. In the later scheduled-route test, the unscoped Mission label matched a global link on both projects. Scoping to the named combobox inside the dialog fixed the selector. The new test verifies that the one paired title change leaves UT 0.125 s and a milestone intact, a same-name mission unchanged and the dated event in Agenda. The Mission development server also emitted the existing Emotion server-rendering advisory about the first-child selector. No assertion, tracing setting or timeout was weakened. No hosted results are included.
