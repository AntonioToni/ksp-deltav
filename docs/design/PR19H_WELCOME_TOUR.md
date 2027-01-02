# PR 19H — Welcome to Mission Control

**Timeline B is implemented for review.** Every eligible player, including a returning v1.3.0 player, gets the same seven static screens. Skip is available immediately. The schedule has its own screen so players can see a conflict before following a saved release into Signals. The extra Next action buys space for both the calendar and the independent copy. What’s new is always voluntary.

## PR 152 follow-up

Retested from `02028878ee098f0f912e4466baf00253500032b6` on Linux with Node 24.19.0, Playwright 1.65.1 and Chromium 154. The seven screens, artwork and startup contract are unchanged. The original measurements below describe the earlier build.

### What failed

The original case passed once per project locally. On both layouts a separate first-document probe observed one failed script request for `WelcomeTour-uS1WohiR.js`, CSS 200 and no image. A diagnostic control issued an early uncached fetch to that exact URL before the automatic import. This deliberately reproduces repeated matching requests without attributing the second request in the supplied report to a specific browser mechanism.

| First document on both projects | Observed sequence | Successful JS | Dialog | History index | Local / session |
| --- | --- | ---: | --- | --- | --- |
| Original, ordinary | Script failed | 0 | Absent | 0 → 0 | null / null |
| One-shot denial, controlled repeat | Fetch failed, script 200, welcome image 200 | 1 | Visible | 0 → 1 | `1` / null |
| Persistent denial, controlled repeat | Fetch and script failed | 0 | Absent | 0 → 0 | null / null |

Both denied requests in the persistent control reported net::ERR_FAILED. CSS loaded in every case. Both one-shot controls failed the unseen assertion because the successful mount legitimately counted. [The test](../../e2e/welcome.spec.ts) now blocks every match until the observed presentation lock is released, checks failed and successful loads, history, Mission zoom and both stores, then unregisters only its handler in `finally`. The same profile reloads, presents once and shows the 4,345 m/s alternative when the route image fails. Next still works.

### Controls and evidence

[Phone step 6](https://github.com/AntonioToni/ksp-deltav/blob/aedbd42d2a0811cdc91ec2d6cdd8e00cd51d3355/docs/assets/pr19h/follow-up/phone-connect.webp) · [Phone step 7](https://github.com/AntonioToni/ksp-deltav/blob/aedbd42d2a0811cdc91ec2d6cdd8e00cd51d3355/docs/assets/pr19h/follow-up/phone-finish.webp) · [Desktop keyboard](https://github.com/AntonioToni/ksp-deltav/blob/aedbd42d2a0811cdc91ec2d6cdd8e00cd51d3355/docs/assets/pr19h/follow-up/desktop-keyboard-route.webp)

All eight initial Back regressions failed. At 390 × 844 the step-6 rectangle was (14, 790, 49.22, 44) in CSS px. Step 7 moved its left edge to 150.67. A tap at (38.61, 812) opened What’s new. It now moves back one step at a time through the entire tour. The compact footer also covers short landscape up to 1023 × 545. At 200% text the optional action can move above Back. An initial 320 × 568 pass still wrapped primary labels. Giving them the available row width fixed the top edge too.

All four initial keyboard regressions failed. Hints start from device capabilities. Tab, Shift+Tab, plain horizontal navigation arrows and Enter or Space on buttons prefer Shift+F10 through the tour and changes view. A primary pointer press restores current mouse, touch or hybrid guidance. Pointer motion, focus and compatibility clicks do not switch hints. Replay starts fresh.

### Final local acceptance

Tested source `14f30c8b27afb508b5338bbbb74d19e51ea340bd`. Chromium used the configured two workers, retain-on-failure tracing, unchanged timeouts and zero retries. Counts overlap across selections.

- Failed-module production case with `--repeat-each=20` passed 20/20 per project. Both welcome specs passed 74/74 in development and 74/74 in production. Immediate dismissal counted once. Populated replays made zero observed planner writes or mutation broadcasts.
- About, history, picker and layout controls passed 115 cases with the desktop touch-only skip. Desktop and mobile shard 2 each passed 485 with one preview-only skip. The collection kept all 1,934 previous cases and added ten. No hosted results were accessed.
- All 136 responsive states, 2,314 unit tests, lint, both strict TypeScript projects, build and diff checks passed. One development server start was blocked by the previous test process’s stale lock. Verified the process had exited, moved only its lock and restarted the server. Firefox and WebKit binaries were unavailable. Real devices, pen and screen readers remain manual.
- Two fresh contexts per layout and launch mode confirmed 23 requests on seen and deferred visits, zero tour requests and 26 requests on eligible launches. Initial Mission JS grew by 7 gzip bytes. Its contents matched after normalizing asset hashes. Lazy JS grew by 137 gzip bytes and CSS by 107. All 22 WebPs matched byte for byte.

Use the commands below for the build and focused tests. For this follow-up, replace the original four-way local split with `--project=desktop --shard=2/2` and then `--project=mobile --shard=2/2` on the production config. For the repeat run select `e2e/welcome.spec.ts -g 'failed module leaves' --repeat-each=20` without a shard or project filter.

## Production gallery

Full-size captures from [the evidence commit](https://github.com/AntonioToni/ksp-deltav/commit/99b827c403514509d816da7479fd62efb35a9d5b). Open each link at its natural size. Desktop is 1440 × 900 and phone is touch-emulated 390 × 844.

| View | Desktop | Phone |
| --- | --- | --- |
| 1 · Welcome | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/desktop-welcome.webp) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/phone-welcome.webp) |
| 2 · Mission | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/desktop-route.webp) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/phone-route.webp) |
| 3 · Network & Deployment | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/desktop-network.webp) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/phone-network.webp) |
| 4 · Signals | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/desktop-signals.webp) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/phone-signals.webp) |
| 5 · Organize your missions | [Three lanes](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/desktop-overview.webp) | [Agenda](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/phone-overview.webp) |
| 6 · Connect your plans | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/desktop-connect.webp) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/phone-connect.webp) |
| 7 · Start planning | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/desktop-finish.webp) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/phone-finish.webp) |
| What’s new | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/desktop-news.webp) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/phone-news.webp) |
| About | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/desktop-about.webp) | [Phone](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/phone-about.webp) |

[Small phone](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/320x568-overview.webp) · [Landscape](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/667x375-overview.webp) · [Laptop](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/1280x720-overview.webp) · [Keyboard](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/keyboard-route.webp) · [Hybrid](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/hybrid-overview.webp) · [200% text](https://github.com/AntonioToni/ksp-deltav/blob/99b827c403514509d816da7479fd62efb35a9d5b/docs/assets/pr19h/text-phone-overview.webp)



## A four-minute review

1. Open the root in an isolated browser profile. Try **What’s new**, then browser Back. Expect the same welcome, focus on the same button and one dialog. Choose **Show me around**.
2. Follow Kerbin → Mun → Duna. Find the budget, the release interval and the direct link. Try a tap on the picture. The illustration has no controls. Use the live Next button or a deliberate horizontal swipe.
3. On **Organize your missions**, find the overlapping checks. Compare the three lanes with Agenda. On **Connect your plans**, follow the separate copy through the scheduled release to its read-only check.
4. Choose **Start planning**, make a route and refresh. The tour stays closed. Open **About → Welcome tour** or **About → What’s new**. Below the header overflow breakpoint use **More options → About**. Close with Escape. Check focus, route and camera. Try a direct workspace link in another fresh profile.

### What the pictures mean

The [seven captions, alternatives and tips](../../src/welcome/story.ts) are live text. The [approved Timeline B study](PR19G_WELCOME_TOUR.md#what-the-pictures-actually-use) supplies the seven static compositions and four optional crops per layout. No images of the outer dialog, sample data or calculation code are needed at launch.

| Picture | Player takeaway and fixture |
| --- | --- |
| Welcome to KSP Mission Planner | Kerbin via the Mun to Duna. The smaller release identity is v2.0.0 — Mission Control. |
| Plan your route | Low orbits, 10% reserve, 4,345 m/s total. Maneuvers shows the breakdown. |
| Plan a relay network | Three Duna satellites, 426.667 km, lower 2/3 carrier and 10 km margin. The interval is 4,923.046383054265 seconds. |
| Check the link home | Separately authored Duna RA-100 → Kerbin DSN 3 direct path, 98.65%. |
| Organize your missions | Red Horizon includes Duna Expedition plus Mun Relay and Kerbin Station. Their checks on Y2 D1 run 00:25–00:47 and 00:35–00:58. The 12 minutes are direct overlap. Preparation is separate. |
| Connect your plans | Explicitly copy compatible Deployment and dated Signals. Confirm three releases at UT 9201000.5, 9205923.546383055 and 9210846.592766108. The first saved start, Y1 D426 05:50:00.5, gives the same 98.65% in read-only inspection. No sync, automatic scheduling or new relay. |
| Start planning | Find Bodies, the system selector and Plans. Dismiss into the mounted workspace. |

Only Mission, standalone Signals and the schedule get a tip. Fine pointer alone teaches right-click. Coarse pointer or touch points alone teach map actions and ruler taps. With both capabilities, players see a hybrid cue. With neither, the cue teaches focus and Shift+F10. These are the initial hints. Keyboard navigation inside the dialog now takes precedence until the next primary pointer press. The compact schedule always bridges from Agenda to Timeline. Optional changes preserve the CommNet bookmark guidance and use the touch action sheet only for touch-only input.

## When it opens

[Entry](../../src/main.tsx) captures the actual launch before React Strict Mode. [Startup](../../src/welcome/startup.ts) and the [preference](../../src/welcome/eligibility.ts) have no plan-reading or visitor-classification path.

| Signal | Outcome for this document |
| --- | --- |
| Root or index.html without query or fragment | Wait for working restoration and the committed, visible Mission map. |
| Any query, fragment, receipt, direct, legacy or unknown route | Leave explicit intent alone even if a link is later removed. |
| Loading | No entry until persistence reports ready or saved. Restoring validated inputs is normal. Database v1 has no new migration. |
| Incoming preview, rejected load, pending or unsaved replacement, conflict, warning, recovery, changed working inputs or active overlay | Defer. The persistence subscription catches transient pending edits omitted from the React callback. |
| Navigation, interaction, hidden document, exit or workspace failure before presentation | Cancel the attempt, including a stalled import. No delayed popup. |
| Marker present, both reads unavailable or lock unavailable through contention | Leave the planner open. A dismissed launch requests no tour payload. |
| Eligible and visible | Use a nonblocking exclusive Web Lock where supported. Recheck inside it, after loading and through visible presentation. |
| About replay | Explicit entry after About exits. The marker is never consumed or reset. |

The only preference is `appStorageKey('ksp-deltav:welcome:v2')` with string value `1`. Presence suppresses subsequent v2 visits, including patch updates. The production key is unprefixed. Preview builds use the existing per-PR prefix. The lock uses the same scoped name. The marker is separate from all IndexedDB records, shared links and exports. A fresh device, new profile, eviction or clearing site data can reset it.

Recording follows a successful modal mount with layout and focus. It does not wait for art or completion, so an immediate dismissal or refresh counts. Without Web Locks a storage event and final read narrow the race. Simultaneous last reads can still both win. Storage warnings take precedence. Failed durable writes fall back to session storage in that tab. With neither store readable, only manual entry remains. If both allow reads but reject writes, the document latch survives and a fresh launch may repeat. There are no probe writes, background retries or storage clears.

[Presentation](../../src/welcome/WelcomeTour.tsx) uses a native modal, modal semantics for Mission’s capture handler, a scrollable reading region, explicit keyboard navigation and a status announcement. The title and primary button remain live even when an image fails. A failed manual import returns an accessible error. A failed automatic import leaves the planner usable and unmarked. About keeps its existing Sources & assumptions and Legacy CommNet planner access.

The [document owner](../../src/welcome/owner.ts) keeps same-URL history separate from planner traversal. It adds one entry for the session and a second only for nested changes. Slide changes have no entries. Back restores the previous slide, scroll and invoker from changes. Forward unwinds expired layers without notifying workspace guards. Direct changes has only Done and Close. No payload or slide number enters the URL. The workspace stays mounted. Existing edits can still flush on focus loss independently of the tour.

## Updating or removing the feature

1. Use [the calendar capture procedure](PR19G_WELCOME_TOUR.md#review-the-calendar-study) on the reviewed squash for an exact refresh. Use a disposable loopback origin with Chromium and ImageMagick 7. On a later UI revision set only the returning-player marker in the fixture context before capture. The historical script expects a bare planner. Recheck real labels, directions, warnings, dates and the independent radio calculation.
2. Use the study’s 3× source crops and 2× WebP compositions. Copy only desktop-wide and phone welcome, route, network, signals, overview, connect and finish plus desktop and phone update-1 through update-4 into [art](../../src/welcome/art). Check new alt text, byte budgets and the [artwork credits and unresolved individual terms](../ARTWORK.md). Review original asset permissions again before release.
3. To roll back, first remove the automatic call at entry. Manual replay remains available. Remove About actions and the lazy import before retiring the module, CSS and assets. Remove the lifecycle and history hooks with their callers. Leave the harmless preference in place. No data migration or reset is involved.

### Suggested release note

Take a short trip to Duna in the new Mission Control welcome tour. See how your route, communications and Timeline fit together. Skip at any time or replay it from About.

## Visual and interaction review

The approved [#150 calendar gallery](PR19G_WELCOME_TOUR.md) and this implementation share the same 22 source files byte for byte. The shell now uses real app fonts, buttons, a native modal and the mounted workspace behind it. The review switches, simulation marker and prototype observer are absent. Desktop width uses `min(96vw, clamp(858px, 50vw + 340px, 1160px))` with a 96dvh cap. Below 600 CSS px the dialog fills the viewport, with safe area padding. The artwork changes independently of the input cue.

| Viewport in CSS px | Dialog | Overview art | Primary top | What changes |
| --- | --- | --- | --- | --- |
| 320 × 568 | 320 × 568 | 292 × 429 | 518 | Caption and tip first. Scroll 118 px to see all the art. |
| 390 × 844 | 390 × 844 | 362 × 531 | 790 | Agenda, warning labels and tip fit together. |
| 412 × 839 | 412 × 839 | 370 × 543 | 785 | Height constrains the phone art. |
| 599 × 839 | 599 × 839 | 370 × 543 | 785 | Agenda even with a mouse. |
| 600 × 839 | 576 × 481 | 544 × 220 | 601 | Lanes even with touch. The reading panel can scroll 25 px. |
| 667 × 375 | 640 × 360 | 605 × 244 | 317 | Tip first and 116 px to scroll. |
| 768 × 1024 | 737 × 546 | 697 × 282 | 726 | Chart and touch cue. |
| 1024 × 545 | 858 × 523 | 808 × 326 | 483 | Hybrid, short-height arrangement. |
| 1280 × 720 | 980 × 644 | 930 × 376 | 630 | Matches the laptop target. |
| 1440 × 900 | 1060 × 676 | 1010 × 408 | 729 | Full chart. |
| 1920 × 1080 and 2560 × 1440 | 1160 × 716 | 1110 × 448 | 839 and 1019 | Same capped width. |

At normal scale the two 12-minute warnings read clearly in Agenda and the three chart lanes distinguish the two checks from the first release. Arrows on the next screen show the order of the decisions. The illustrated Add to Timeline control can still look tempting. It has no click handler, pointer cursor or focus target. The fourth row in What’s new has room for the real contextual action on both main sizes. At minimum tablet width, chart text is small. The caption and illustration alternative carry the main idea. Text enlargement cannot enlarge labels inside the bitmaps independently.

The local geometry pass covered 17 configurations × 8 states, including simulated keyboard and hybrid input, 200% root text at three sizes and a 720 × 450 CSS viewport as a proxy for 200% desktop zoom. It tested visible controls, target dimensions (minimum 44 px), pairwise button intersections, text and illustration intersections, horizontal overflow, tip placement, image load and stable action anchors. All 136 states passed. The reading panel scrolls vertically when needed. For example, 200% text at 390 × 844 adds 299 px of scrolling on the overview. The short-screen ordering applies at up to 660 px tall on phones and 545 px on desktop. Real OS scaling and browser chrome still need device review.

## Startup cost

Sequential local production builds on the same four-CPU, 16 GiB Linux environment. Both used the same target, path, lockfile, Chromium, loopback Vite server, DPR 2 and Playwright tracing with snapshots, sources and screenshots. Five fresh contexts per layout and condition, including the unmodified base. No network shaping. Capture requests from navigation through the first visible actions and font readiness, including the opening image where applicable. Sum Node gzipSync bytes of the requested JS and CSS files separately. WebPs use file lengths. These are payload estimates without transport headers.

| Path | Requests | JS gzip bytes | CSS gzip bytes | First art bytes, desktop / phone |
| --- | ---: | ---: | ---: | ---: |
| Clean development base | 23 | 353,614 | 222 | 0 |
| Seen, deferred or before manual replay | 23 | 355,283 | 222 | 0 |
| Eligible or after first manual replay | 26 | 359,150 | 2,041 | 53,210 / 29,732 |

The ordinary delta is +1,669 bytes JS, zero CSS and zero requests. Seen and deferred loads requested no tour module, stylesheet or image. No eager Timeline, Signals, Network or Bodies workspace appeared. A first pass split a small pointer hook into an extra ordinary request. Using the existing media query conventions directly in the lazy dialog kept the count flat.

Opening adds 3,867 bytes JS, 1,819 bytes CSS and one WebP. Each Next fetched one new illustration, for seven totaling **390,256 / 284,972 bytes** (390 / 285 decimal kB in the study). Only a voluntary detour added the four row images, **26,550 / 13,768 bytes**. The contextual row uses the action sheet for touch-only input, including a wide touchscreen. No speculative next image. The built inventory grew from 200 to 224 files, adding one JS file, one stylesheet and 22 WebPs. Each matched its selected source. HTML routes were unchanged. A scan of shipped HTML, JS and CSS found no study launcher, gallery, alternative art or fixture identifiers.

### Measured frame times

Milliseconds, median / nearest-rank p95. With five samples the latter is the maximum. Desktop is 1440 × 900, phone is 390 × 844 with touch. Observe Mission actions with nonzero layout and take the next animation frame. Use a frame after the live primary control appears, then a frame after image decode for the second measure. The automatic path starts at navigation. Manual timings start at the click on the About action and include the existing exit transition. Step timings start at the click. These measure readiness in a traced local browser, not human reading or task completion.

| Operation | n per layout | Desktop controls | Desktop art | Phone controls | Phone art |
| --- | ---: | ---: | ---: | ---: | ---: |
| Base Mission | 5 | 769.4 / 895.7 | — | 762.1 / 779.7 | — |
| Seen Mission | 5 | 779.0 / 1054.7 | — | 735.9 / 763.6 | — |
| Deferred Mission, query | 5 | 757.0 / 941.6 | — | 727.4 / 806.6 | — |
| Mission before About | 5 | 803.7 / 923.1 | — | 738.9 / 771.4 | — |
| Eligible Mission | 5 | 701.3 / 737.4 | — | 720.7 / 734.1 | — |
| Automatic welcome | 5 | 737.8 / 801.5 | 815.2 / 821.8 | 821.3 / 829.1 | 844.8 / 854.5 |
| First About open, seen profile | 5 | 262.6 / 348.0 | 353.6 / 427.4 | 264.7 / 275.4 | 310.1 / 315.4 |
| Next, first traversal | 30 | 11.5 / 60.1 | 72.7 / 119.6 | 28.8 / 42.4 | 49.6 / 78.3 |
| What’s new, first traversal | 5 | 10.9 / 64.2 | 86.5 / 135.6 | 27.5 / 31.5 | 48.9 / 52.9 |
| First replay after finish | 5 | 242.2 / 258.4 | 258.4 / 347.9 | 250.9 / 261.9 | 277.6 / 290.4 |
| Two more replays | 10 | 243.0 / 259.9 | 250.1 / 326.1 | 255.1 / 275.3 | 276.0 / 286.8 |
| Route on those three replays | 15 | 11.4 / 12.7 | 11.6 / 84.1 | 27.9 / 29.2 | 28.8 / 50.9 |

Seen Mission median differences were +9.6 ms desktop and -26.2 ms phone. The p95 differences were +159.0 and -16.1 ms. These small sequential samples cannot separate contention from startup cost. Paired automatic controls followed the Mission frame by a median 48.6 / 95 ms on desktop / phone. The primary bottom and right edges moved **0 px** across decode. Window and document listener counts by event type stayed constant after three replay cycles in all ten eligible contexts. This does not rule out retained objects elsewhere.

## Acceptance record

The original worktree was clean at an obsolete revision, so this used one extra worktree and a locked install. At entry about 30 GiB and 2.09 million inodes were free. Git verified #150 as development commit `7a5f8b7865d99e25cb976f68df702dace6a8dc5a`, parent `88c11c64b483a5a1a648498c75aa006982075842`. Its tree `94d9036c5de1f5eae344f24824a8abe4aa4450db` matched reviewed head `dbd86f151590c0e402149bb14a207064c451232b`. The calendar gallery matched `56c10a09fe0570bf0e6615faf04178bd167d9f2c`. Production source for the first catalogue and captures was `fe5eb2fe3bf8d48555c256196de501c986054552`. The upgrade driver was included at `f7a2d2a782fa53fa1a26f784baadb001b3b17372`.

### Coverage and isolation

- The [returning-player fixture](../../e2e/fixtures/returningPlayer.ts) installs only the scoped marker in Playwright’s initial storage state for the configured origin. No init script keeps replacing it. The same prefix helper as the deployment resolves preview identity. A production key and a preview key are different even on one origin.
- Audited desktop and mobile collection, raw contexts, multi-tab tests, storage assertions and screenshot drivers. 68 existing spec files opt in where their journeys need an unobstructed Mission launch. Four local measurement or capture drivers also opt in. Mixed files retain native Playwright for unmarked cases. Neither deployment configuration nor production code knows about the fixture.
- Compared project, file and test name with line numbers removed. The base had 1,870 tests in 95 files. All remained, with 64 more in [welcome](../../e2e/welcome.spec.ts) and [replay](../../e2e/welcome-replay.spec.ts). Additional tests can move shard boundaries. Workers, tracing, assertions and time limits stayed unchanged. Acceptance used zero retries.
- The [eligibility](../../src/welcome/eligibility.test.ts) tests simulate storage and the shared v2 key across versions. The [startup regression](../../src/welcome/startup.test.ts) exercises a real working persistence controller with an injected database. Browser cases exercise actual React, history and storage on disposable origins, including a clean first launch through creating a route. Storage denials, blocked chunks, delayed modules, missing art, capability changes and an unavailable lock API are deliberately induced. No later v2 patch binary was needed to exercise the stable key.
- Replayed both About entries in six populated contexts on each layout. Mission retained stop selection and camera. Network retained an empty altitude draft. Signals retained a partial UT, hop, camera and cursor. Agenda retained the selected event, filter, long-list scroll, reference clock and preparation. Chart retained the range and lane context. Bodies retained the selected moon. The before/after record, navigation and UI comparisons were equal. There were **zero observed write or broadcast attempts** attributable to replay. Observation starts after setup, including the deliberate altitude edit and its ordinary save.
- A separate Chromium navigation exercise allowed the browser back-forward cache, left a nested changes view for a local asset and returned. Both layouts retained the document nonce, reported a persisted pageshow, had no live dialog or transient history depth and kept the single marker.

### First runs and corrections

1. Manual entry first passed 6/8. Forward through an expired nested view also closed the tour. Fixed the extra traversal and a layout-prop warning. A subsequent development server attempt hit a stale task-owned Vite lock. After recovery the manual suite passed 8/8 before automatic entry was added.
2. First combined development pass was 50/54. About previously canceled Mission stop selection and changed the viewport. It now suspends shortcuts without resetting that state. The missing-image harness had blocked Vite image *module* imports too. It now blocks only actual image requests.
3. Two added regressions reproduced an assistive click losing priority during slow startup and stale Forward reaching Plans. That selection passed 2/6 before correction. Latching click as well as pointer input and owning the return traversal fixed both. The expanded focused run passed 12/12.
4. Initial app type checking caught optional controller narrowing in a closure. Lint caught mixed component exports and a fixture callback name. Split the mount and dialog, clarified the callback and fixed the narrowing.
5. The first upgrade probe assumed a global coordinate in a local projection. Corrected the probe to compare the preview with the restored projection in the same frame and check the authored orbital inputs independently. The final driver passed. No calculations changed.
6. After the four-shard run, an additional review found a second capture-phase keyboard handler. Both new Escape cases failed with the target picker armed, and both short-panel scroll cases canceled the underlying pick. The shared [map action handler](../../src/components/contextActions/MapActions.tsx) now leaves keyboard and scroll events to an overlying modal. The four regressions passed in development before the integrated rerun.
7. During the post-fix repeat, omitting the local Chromium executable path stopped one upgrade driver launch before any assertions. Running with the documented path passed. The local Markdown validator initially mistook Pandoc’s generated code line links for document anchors. Rendering GFM without syntax highlighting checks the authored links directly.

### Local validation

Lint, strict application and tooling TypeScript, all 2,314 unit tests across 116 files, 61 Node and 25 Python deployment-policy tests and the production build passed. The build retained the large-chunk advisory. All 60 welcome cases passed in development Strict Mode (3.3 minutes) and production (1.7 minutes). Those focused executions are separate from the full production catalogue.

| First production catalogue | Passed | Conditional skips | Failed |
| --- | ---: | ---: | ---: |
| 1 of 4 | 482 | 1 | 0 |
| 2 of 4 | 482 | 1 | 0 |
| 3 of 4 | 481 | 1 | 0 |
| 4 of 4 | 481 | 1 | 0 |
| Total | 1,926 | 4 | 0 |

This pass took about 86 minutes. The mobile usability case requires touch, and the system close-up artifact case requires desktop. Each passed on its intended project. The preview-only CSP case skips on both projects for this production target. No hosted results were accessed.

After the [picker fix](../../src/components/contextActions/MapActions.tsx) at `2a263759b9298adac1de63081456bcba5eca45e9`, final collection was 1,934 cases in 97 files. Lint, both strict projects, full Vitest, deployment-policy tests, the production build and the upgrade driver passed again. Development passed 64/64 welcome cases. Production passed 132/132 across the two welcome suites and both Mission and Signals context suites. These are targeted reruns on the corrected build. The full four-shard result above precedes this small map-handler change. The performance tables use the corrected build. A fresh capture reproduced all 136 geometry records exactly. Of the 24 linked WebPs, 18 were byte-identical. In six touch frames, differences above a 7% grayscale threshold were confined to the Next control, consistent with capture during tap feedback.

Chromium ran locally on Linux, with Playwright mobile emulation. Firefox and WebKit launches were attempted. The Playwright executables were absent, and no additional engines were downloaded. The procedures below remain manual.

## Reproduce locally

Node 24.19.0, npm 11.9.0, Chromium 154 and a locked install on Linux. Use only disposable browser profiles. Run one workload at a time. The ordinary app still uses the repository development command. An eligible visit needs a new context and an unqualified root URL.

~~~sh
npm ci
npm run dev -- --host 127.0.0.1 --port 4173 --strictPort
~~~

Stop the development server before running acceptance with the configured server. Keep separate output directories for traces.

~~~sh
scratch=$(mktemp -d)
export WRANGLER_SEND_METRICS=false VITE_DEPLOY_TARGET=cloudflare
npm run lint
node_modules/.bin/tsc --noEmit -p tsconfig.app.json
node_modules/.bin/tsc --noEmit -p tsconfig.node.json
npm test
npm run test:deployment
npm run build
node_modules/.bin/playwright test e2e/welcome.spec.ts e2e/welcome-replay.spec.ts \
  --workers=2 --retries=0 --output="$scratch/dev"
node_modules/.bin/playwright test --config=playwright.production.config.ts \
  e2e/welcome.spec.ts e2e/welcome-replay.spec.ts e2e/context-mission.spec.ts e2e/context-signals.spec.ts \
  --workers=2 --retries=0 --output="$scratch/focused"
for i in 1 2 3 4
do
  node_modules/.bin/playwright test --config=playwright.production.config.ts \
    --workers=2 --retries=0 --shard="$i/4" --output="$scratch/shard-$i"
done
~~~

### Rollback exercise

The [independent driver](../../e2e/welcome-upgrade.mjs) intercepts all requests on one disposable loopback origin. It uses two local builds and their own content security policies. Do not use a public URL. Use the same Node installation. The v1.3.0 tag points to `77441a0f24166581e06b5585483e61e7192763f2`. Its package and lock files matched, so the verified installation could be shared.

~~~sh
mkdir "$scratch/v1"
git archive v1.3.0 | tar -xf - -C "$scratch/v1"
git diff --exit-code v1.3.0 HEAD -- package.json package-lock.json
ln -s "$PWD/node_modules" "$scratch/v1/node_modules"
(cd "$scratch/v1" && VITE_DEPLOY_TARGET=cloudflare npm run build)
CHROMIUM=/usr/bin/chromium node e2e/welcome-upgrade.mjs "$scratch/v1/dist" dist
~~~

In v1.3.0 save **Landing** (Kerbin surface → Mun surface, 5,120 m/s), change only the working reserve to 5% (5,376 m/s) and retain Advanced mode. The fresh and upgrade contexts must produce identical seven-screen text, images and alternatives. The upgraded working record and named plan must compare equal to their original values. Each automatic presentation writes the marker once.

Next deliberately author a 17 Gm, −90° stellar relay in v2. Roll back to v1.3.0, read the unchanged original slot and named plan, then re-upgrade and verify the separate orbital slot, displayed projection and preferences. Reopening v2 should make zero additional marker writes. This demonstrates the existing two-slot contract. It does not claim that v1.3.0 understands orbital relay data.

## Follow-up before release

- Windows Firefox with a keyboard and NVDA. Check the dialog name, progress and tips, ability to read the illustration once, Tab in both directions, the changes detour, Escape in stop selection and focus on return.
- iPhone Safari with VoiceOver. Try a short viewport with browser chrome, rotate during loading, use text enlargement and verify reachable controls, pinch zoom, vertical scroll, native edge Back and no stale Forward or page-cache restore.
- On a hybrid device pair and disconnect a mouse. Check the three hints against real actions. Ask players to identify the overlapping checks and distinguish the copied plan from the working one. No participant comprehension or completion-time claim.
