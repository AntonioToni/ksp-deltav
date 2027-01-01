# PR 19G · Welcome to Mission Control

**Choose six screens on both phone and desktop.** Give Network & Deployment and Signals a screen each. A triangle of three satellites answers “How often do I release one?” The next picture answers “Will this direct link reach Kerbin?” Separate pictures help distinguish planned satellites from a working link. Keep the saved time and its read-only estimate beside the event on one Timeline screen. Static frames avoided the desktop stutter seen under tracing.

**Approve the six-screen sequence, arrow cues and static opening for 19H?** The trade-off is a busy fifth picture. Seven makes the distinction between choosing a time and inspecting a saved start clearer. It repeats the same strength and adds 16 words and a tap. Five makes the best compact reference once you know which tool does what.

[Compare pictures](#same-trip-different-lengths) · [Run the study](#try-it-locally) · [Review in four minutes](#review-in-four-minutes) · [First presentation](pr19g-tour/startup.md) · [Measurements](#matched-measurements) · [Local results](#refinement-verification) · [Original A/B/C study](#original-exploration)

## Six screens for one trip

| Headline | Sentence |
| --- | --- |
| Welcome to KSP Mission Planner | Plan a trip to Duna, stay connected and track each maneuver. |
| Plan your route | Add a Mun stop, check your delta-v total and open Maneuvers for the breakdown. |
| Plan a relay network | Choose a Duna constellation and see the time between satellite releases. |
| Check the link home | Use Signals to test a direct connection from Duna to Kerbin. |
| Schedule and check releases | Copy a plan to Timeline, schedule releases and inspect attached Signals at a saved time. |
| Start planning | Explore worlds in Bodies, switch systems in the header or save and share with Plans. |

The small header reads **v2.0.0 — Mission Control**. The first image already contains the full path with **From Kerbin**, **Via Mun**, **To Duna**. Use the static opening by default. In the comparison mode a 560 ms trace follows the real out-and-back Mun connection once. Use **Show me around**, four **Next** actions and **Start planning**. The last button closes the tour in place. The optional **What’s new** view never adds a step.

## Same trip, different lengths

Compare Original with Refined 5 first. Then compare 5, 6 and 7 by subject. Each link opens a full desktop or phone frame. Identical pictures are linked once using the six-screen capture. The launcher and viewer show the actual progress marks for each length.

| Topic | Original | Refined 5 | Refined 6 | Refined 7 |
| --- | --- | --- | --- | --- |
| Welcome | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-c-1.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-c-1.webp) | Same picture as 6 | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-welcome.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-welcome.webp) | Same picture as 6 |
| Route | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-c-2.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-c-2.webp) | Same picture as 6 | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-route.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-route.webp) | Same picture as 6 |
| Communications together | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-h-3.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-h-3.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-comms.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-comms.webp) | See next two rows | See next two rows |
| Network | Combined | Combined | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-network.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-network.webp) | Same picture as 6 |
| Signals | Combined | Combined | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-signals.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-signals.webp) | Same picture as 6 |
| Timeline together | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-h-4.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-h-4.webp) | Same picture as 6 | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-timeline.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-timeline.webp) | See next two rows |
| Schedule | Combined | Combined | Combined | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-schedule.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-schedule.webp) |
| Inspect | Combined | Combined | Combined | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-inspect.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-inspect.webp) |
| Finish | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-b-5.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-b-5.webp) | Same picture as 6 | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-finish.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-finish.webp) | Same picture as 6 |
| What’s new | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-news.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-news.webp) | Same picture as 6 | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/desktop-news.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/phone-news.webp) | Same picture as 6 |

[320 × 568](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/320-schedule.webp) · [667 × 375](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/667-signals.webp) · [430 × 932](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/430-network.webp) · [1280 × 720](https://github.com/AntonioToni/ksp-deltav/blob/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined/1280-timeline.webp) · [Full gallery](https://github.com/AntonioToni/ksp-deltav/tree/a09ac91e022b2f816bfc4078b58fa89dc5d6ef65/docs/assets/pr19g/refined)

| Version | Screens / taps through finish | Headline + body words | Added illustration words, desktop / phone | Estimated reading | WebP kB, desktop / phone | What the tap buys and what it costs |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Original hybrid | 5 / 5 | 16 + 69 | 11 / 8 | 20–26 s | 226 / 148 | Familiar map context, uneven source sharpness. The extra branches, golden outlines and competing diagrams obscure the stop and next action. Static. |
| Refined 5 | 5 / 5 | 16 + 67 | 13 / 13 | 20–25 s | 234 / 187 | Cleaner route, budget and timestamp for no extra tap. The two small diagrams still share one phone navigation state. Maintain one communications montage. |
| **Refined 6** | **6 / 6** | **22 + 77** | **9 / 12** | **24–30 s** | **274 / 227** | Dedicated workspace landmarks, larger labels and separate results for about 40 kB more per layout. Maintain two communications images per layout. Timeline still compresses several decisions. |
| Refined 7 | 7 / 7 | 26 + 89 | 6 / 9 | 28–35 s | 329 / 277 | Enough space for selected releases and the full read-only caveat. The repeated event and identical strength take a second Timeline frame and about 50–55 kB more. |

Count whitespace tokens, including the ampersand. Added words count only text composed over illustrations, including world labels, excluding source pixels, arrows, controls and replay hints. At 200–250 words/minute, the reading column covers headlines and body only. It excludes inspecting the pictures and operating controls. No participant timings, preferences or comprehension results. All refinements use the same motion and art direction. Skip or open What’s new in one tap. Replay takes two actions from the wide header, three through More options below 1536 px.

**Picture-only review.** With captions hidden I could identify Mission, the highlighted Duna destination, the 10% reserve, 4,345 m/s total, Maneuvers, the release interval, the link direction, the dated row, the inspection result, Bodies and Plans. Earlier art read “Duna first” and depended on movement to disambiguate the Mun visit. Directional place labels now carry that information. In five the smaller result cards read well, but only Signals has the active phone landmark. In six both landmarks and corresponding results get full-width crops. **Separate copy** and **Add 3 releases** distinguish two commitments. The picture alone cannot explain every prerequisite. A viewer could still mistake Add 3 releases for a live button or assume Signals is always attached. Test those two interpretations with players.

**Why stop at six.** Planned path evaluation and saved-time inspection answer different questions. Seven shows the review rows and the inspector’s “A release does not add a relay” explanation. Six already puts the matching timestamp beside Attached Signals and Read-only, so the seventh frame offers depth rather than a new tool. Splitting Bodies from Plans would extend the ending without resolving the busy Timeline picture. Keep those landmarks together. The seven-frame variant stays useful for testing comprehension of this distinction.

**Cue comparison.** Try Gold outline, Numbered pair and Arrow in the launcher with captions hidden. On the Network diagram, two outlines look like two focus targets. On Signals the numbers compete with progress and on Timeline they compete with the satellite count. The arrow sits in the gutter, directing the eye from setup to outcome. A paired teaching image is a single passive figure. It has no buttons, hand cursor or tap action. The solid live primary action stays in the footer.

**What’s new.** The three rows pair the actual workspace labels, a release and a body search result with the following text.

| Heading | Line |
| --- | --- |
| Redesigned workspaces | Find Relays tools in Network & Deployment and Signals. Your CommNet bookmark still works. |
| Mission Timeline | Keep an independent plan copy and schedule releases for each mission. |
| Body Library | Search Bodies for a planet or moon and check its orbit. |

The historical [v1.3.0 comparison](#why-these-changes) still applies. Deployment and Signals existed under Relays. The workspace links, mission copies and Body Library change where to look. Compact navigation says Network. The legacy CommNet bookmark and About links remain available. No verified user-facing v2 release-notes destination was present in the checkout. Add an optional link below row three only once such a destination exists.

## Try it locally

Use Node 24 and a disposable browser profile. From the repository root, install once if needed and run the [isolated server](pr19g-tour/serve.mjs). No sample opens in a player plan.

~~~sh
npm ci
VITE_DEPLOY_TARGET=cloudflare npm run build
p=docs/design/pr19g-tour
node "$p/serve.mjs" dist
~~~

Open `http://127.0.0.1:4219/study`. The form defaults to Refined 6. Choose Original for the hybrid control or A/B/C for the historical designs. **First visit** and **Returning from v1.3.0** reset only the test marker. Choose **Ordinary launch** to keep it. The launcher also offers replay, denial, suppression, deferral, route, cues, captions and motion. The long changes list applies only to original designs. Back from the planner returns to the launcher. Use the launcher for actual keyboard, touch, scroll, dismissal and local browser history.

The [offline builder](pr19g-tour/review.mjs) uses fixed assets and the existing [portable HTML encoder](pr18c-prototype/build-images.mjs). The generated file is outside Git. Open it in a browser with JavaScript enabled. Use **Options** on a phone. Compare holds the topic across combined and split steps. Switch layouts, inspect **1:1 art**, turn captions or motion off and use **Replay tour**. The viewer simulates the tour controls and embeds both layouts for convenience. It does not mount a planner, exercise startup or manage browser history.

### Review in four minutes

1. **0:00–1:00** Compare Original and Refined 5 at Welcome and Route. Turn captions off. Point to the origin, the stop, where to change Duna, the total and the breakdown. Replay with Motion off and on. The first frame should stand on its own.
2. **1:00–2:00** Compare 5 and 6 on a phone. Find the constellation and release interval, then say which endpoint transmits and how many relays the direct link uses. The answers are Duna and zero.
3. **2:00–3:00** Compare 6 and 7. Point to the separate save and scheduling actions. Find the saved time and identify the plan the estimate uses. Check whether splitting the event gives enough extra information to justify another tap.
4. **3:00–4:00** Try the returning-player path. Open What’s new from the last screen, go Back, locate Bodies and Plans and finish. Replay What’s new alone from More options → About. Return to the same caller and relaunch normally. Record any missed landmarks separately from timing data.

## Boundaries for 19H

**Approved rules.** The same complete tour starts on slide 1 for both new and returning v1.3.0 players on their first eligible v2 visit. No inspection of saves, installation age, cookies or legacy preferences. No automatic changes dialog, telemetry or practice task. Immediate Skip, Close, Escape and Back. Manual replay remains independent.

**Proposed implementation.** Keep the [decision table and owner boundaries](pr19g-tour/startup.md). One document owner watches the original launch above the keyed planner. Defer non-root intent, incoming links, recovery, storage warnings, migration, replacement, menus, hidden tabs or early interaction to a future ordinary launch. A failed or deferred mount consumes nothing. Record one deployment-aware v2 marker after visible presentation. No new preference per patch. Recheck under Web Locks where available. Session fallback cannot promise suppression across profiles or after storage loss. Simultaneous unlocked tabs can both present. Do not poll.

Keep just the selected illustrations and lazy dialog in 19H. Suppressed visits need neither. Replace the disposable DOM observer with explicit lifecycle signals. Keep one modal and one history owner, close About first and restore the surviving invoker. Remove the automatic entry independently for rollback, then remove manual entries before deleting lazy assets. A dormant marker is harmless. No plan, URL, database or backup changes. This draft contains **no** production integration.

## Matched measurements

### What is real

[Source capture](pr19g-tour/frames.mjs) uses a fresh synthetic Stock career on a separate local production origin. Red Horizon → Duna Expedition has Kerbin low orbit → Mun low orbit → Duna low orbit. One way is 3,950 m/s plus 395 m/s reserve. The total is in the budget area. Maneuvers shows the itinerary. The illustration uses a separate copy with all three sections. Scheduling requires an attached deployment, and inspection requires an independently authored, compatible dated Signals section and a scheduled event.

- Three satellites at 426.667 km around Duna, lower 2/3 carrier. The release-review card gives **1 h 22 min 3.046 s**, the higher precision presentation of the same interval rounded to seconds in Deployment. The first release is **Y1 D426 05:50:00.5** (UT 9201000.5). No schedule is derived from the route.
- The [19E fixture](PR19E_EVENT_TIME_SIGNALS.md) uses Duna RA-100 → Kerbin DSN 3, zero relays, **98.65%** at 10.861 Gm. Here the planning view and inspection use the same moment deliberately. There is no strength change, inferred relay, forced chain, live connection or automatic copy.
- The image sequence compresses review. The harness actually captures the three sections from Mission, then shows the equivalent Deployment entry to explain the release prerequisite. Selecting a campaign and mission, reviewing sections, confirming a copy and choosing the release anchor remain user actions. See [19B](PR19B_TIMELINE_PLANS.md), [19C](PR19C_ROUTE_CHECKLISTS.md), [19D](PR19D_DEPLOYMENT_RELEASES.md) and [19F](PR19F_CROSS_WORKSPACE_INTEGRATION.md).
- [Recomposition](pr19g-tour/illustrate.mjs) uses 3× source pixels at the original 1440 × 900 and 390 × 844 CSS sizes. The opening hides unrelated SVG branches only for capture. The trace follows the visible edges in route order. All controls, readings and names are local captures. Compact panels are also used as desktop close-ups. The 2× WebPs use quality 0.89, local Roboto and repository Stock portraits. No full desktop frame shrunk for phone. KSP Wiki contributors and Feinbube’s Delta-V Planner are credited under [Stock sources](../ARTWORK.md#stock-sources). Individual reuse terms remain unconfirmed. Verify rights before release.
- Recheck crop rectangles, route coordinates, tab names and the three results after shell, pack, artwork or calculation changes. The compiler checks crop bounds. A human must still catch stale text and cropped separators. No numerical results are reconstructed by the slideshow.

### Loading and space

[Measure](pr19g-tour/measure.mjs) ran sequentially against one launch build on local Linux Chromium 154 at DPR 2, four CPU quota and 16 GiB, with normal tracing. The same browser, data, density, origin and script served all four variants. Units below are encoded body bytes and Chromium transfer bytes on first visit. The optional column is outside the tour. RGBA is the sum of width × height × four, an upper estimate for retaining every decoded picture once, excluding compositor copies. Only the current slide is requested. The independent viewer embeds both device sets.

| View | Encoded bytes in slide order | Total / transfer B | Requests | RGBA MiB | Optional B / requests / MiB |
| --- | --- | --- | --- | --- | --- |
| Desktop Original | 52422, 40148, 50594, 57972, 24546 | 225,682 / 227,182 | 5 | 23.19 | 12,032 / 1 / 1.49 |
| Desktop 5 | 48392, 50638, 41694, 59528, 33906 | 234,158 / 235,658 | 5 | 24.05 | 18,358 / 3 / 1.06 |
| Desktop 6 | 48392, 50638, 41564, 39484, 59528, 33906 | 273,512 / 275,312 | 6 | 28.86 | 18,358 / 3 / 1.06 |
| Desktop 7 | 48392, 50638, 41564, 39484, 59794, 55228, 33906 | 329,006 / 331,106 | 7 | 33.67 | 18,358 / 3 / 1.06 |
| Phone Original | 23796, 29238, 36842, 39494, 18548 | 147,918 / 149,418 | 5 | 11.12 | 8,322 / 1 / 0.61 |
| Phone 5 | 29732, 41270, 35886, 48460, 31602 | 186,950 / 188,450 | 5 | 13.1 | 10,462 / 3 / 0.52 |
| Phone 6 | 29732, 41270, 40948, 35478, 48460, 31602 | 227,490 / 229,290 | 6 | 15.72 | 10,462 / 3 / 0.52 |
| Phone 7 | 29732, 41270, 40948, 35478, 53112, 44960, 31602 | 277,102 / 279,202 | 7 | 18.34 | 10,462 / 3 / 0.52 |

The original five match **225,682 / 147,918 B** before and after the harness changes. Comparing equal lengths isolates the new art cost (+8,476 / +39,032 B). Splitting communications adds another 39,354 / 40,540 B. Splitting Timeline adds 55,494 / 49,612 B. Budget first paint for the first image only. A stalled request never blocks Skip. The isolated adapter itself loads a 5,805 B bootstrap and 8,298 B CSS. Its 9,847 B lazy dialog includes study alternatives. Across 24 suppressed reloads there were zero dialog module or illustration requests. Only the isolated harness pays these costs.

| View | Art % | Top px | To headline px | Below text px | Max drift px | Later shifts |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop Original | 74.7 | 0 | 20 | 18 | 0 | 0 |
| Desktop 5 | 68.5 | 0 | 20 | 66.9 | 0 | 0 |
| Desktop 6 | 68.5 | 0 | 20 | 66.9 | 0 | 0 |
| Desktop 7 | 68.5 | 0 | 20 | 66.9 | 0 | 0 |
| Phone Original | 59.1 | 0 | 18 | 156.9 | 0 | 0 |
| Phone 5 | 69.7 | 0 | 22 | 69.5 | 0 | 0 |
| Phone 6 | 69.7 | 0 | 22 | 69.5 | 0 | 0 |
| Phone 7 | 69.7 | 0 | 22 | 69.5 | 0 | 0 |

Median fitted image area as a percentage of the reading panel and median CSS gaps over one complete sequence. Art area includes diagram space, labels and crop backgrounds. It does not measure comprehension. Top is measured below the release header. At 390 × 844 the 362 px wide image grows from about 451 to 531 px tall. The extra space goes to network geometry, path results and a separate timestamp. Median slack after the caption falls by 87.4 px. Desktop retains a slightly taller image but sacrifices some proportional area for a stable footer and the replay hint. Primary top at 1440 × 900 stays around 730 px instead of moving from 699 to 714 px. Phone top stays at 790 px. Drift measures button movement between the first control frame and decode. Later shifts count tour-attributed layout-shift entries in the sampled windows, including recent input. Page CLS is a different metric.

### Readiness and motion

Milliseconds, median / nearest-rank p95. Three new contexts per row. Each visits What’s new once, then replays twice via About (six warm opens). First steps pool 12, 15 or 18 forward actions for 5, 6 or 7 respectively. Warm steps pool 24, 30 or 36. Nav starts at document navigation. Cold begins when the Mission controls appear. Later actions start at click dispatch and include the About exit when applicable. Controls measure the first animation frame with buttons present. Art measures the frame after successful decode, a visibility proxy. Neither measures perception. With three opens p95 is the slowest sample.

| View | Nav → controls | Cold controls | Cold art | First steps, art | Replay controls | Replay art | Warm steps, controls | Warm steps, art |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Desktop Original | 751.2 / 803.7 | 29.4 / 34.5 | 102.4 / 105 | 72.3 / 170.9 | 241.4 / 276.2 | 247.7 / 346.8 | 11 / 11.9 | 11.8 / 80 |
| Desktop 5 | 718.3 / 775.2 | 31.8 / 35.2 | 59.7 / 128.6 | 74.6 / 155.2 | 240.9 / 256.9 | 256 / 329.1 | 11 / 22.3 | 12.5 / 119.3 |
| Desktop 6 | 750.1 / 767 | 32.6 / 33.9 | 106.3 / 167.7 | 68.1 / 118.4 | 242.1 / 274.1 | 259.7 / 325.4 | 10.8 / 12.6 | 59.6 / 87 |
| Desktop 7 | 747.5 / 778.2 | 34.1 / 35.3 | 111.2 / 127.4 | 66.6 / 146 | 244 / 250.6 | 290.2 / 326.5 | 11.4 / 13.4 | 58.9 / 121.2 |
| Phone Original | 833.8 / 855.7 | 79.3 / 80.1 | 106.8 / 121.3 | 47.6 / 60.6 | 233.3 / 261.2 | 257.9 / 275.7 | 26.8 / 28.7 | 38.1 / 52.2 |
| Phone 5 | 785.9 / 824.2 | 78 / 106.8 | 105.2 / 129.4 | 45.9 / 60 | 244.4 / 245.4 | 268.2 / 281.4 | 26.6 / 28 | 33.5 / 51.2 |
| Phone 6 | 792.9 / 814.2 | 91.2 / 104.1 | 120.2 / 141.8 | 47.6 / 54.9 | 244.6 / 250.6 | 260.1 / 276.6 | 26.7 / 28.6 | 31.6 / 70.9 |
| Phone 7 | 837.1 / 840.5 | 76.6 / 79.5 | 106.6 / 106.6 | 43.8 / 91.1 | 244.4 / 264 | 272.9 / 297.1 | 27.2 / 35.1 | 33.8 / 73.1 |

Animation-frame gaps in ms, median / p95, then gaps above 25 ms / total samples. Opening windows run about 560 ms after decode. Step windows run about 180 ms from the transition. Original uses identical windows without effects. The normal replay precedes the reduced-motion replay in every context. Gaps include tracing and concurrent layout and image work. The sample order, small counts and cloud scheduling limit attribution.

| View | First open | First steps | Replay | Reduced replay | Next | Reduced Next |
| --- | --- | --- | --- | --- | --- | --- |
| Desktop Original | 16.7 / 16.8 (3/98) | 16.7 / 66.6 (23/77) | 16.7 / 16.8 (3/94) | 16.7 / 50 (5/89) | 16.7 / 50 (15/100) | 16.7 / 50 (18/91) |
| Desktop 5 | 50 / 66.7 (32/33) | 50 / 83.3 (46/49) | 50 / 100 (30/32) | 16.7 / 49.9 (5/92) | 50 / 66.7 (46/47) | 16.7 / 66.6 (18/83) |
| Desktop 6 | 50 / 83.3 (34/37) | 50 / 66.7 (58/62) | 50 / 66.8 (33/33) | 16.7 / 49.9 (6/86) | 50 / 83.3 (57/59) | 16.7 / 66.6 (27/104) |
| Desktop 7 | 50 / 83.4 (32/32) | 50 / 66.7 (69/71) | 50 / 83.3 (31/32) | 16.7 / 33.4 (5/93) | 50 / 50.1 (70/72) | 16.7 / 66.7 (33/116) |
| Phone Original | 16.7 / 16.7 (1/100) | 16.7 / 16.7 (2/131) | 16.7 / 16.7 (0/102) | 16.7 / 16.8 (0/102) | 16.7 / 16.7 (1/131) | 16.7 / 16.8 (2/129) |
| Phone 5 | 16.7 / 16.7 (1/101) | 16.7 / 16.8 (4/127) | 16.7 / 16.8 (0/102) | 16.7 / 16.7 (1/100) | 16.7 / 16.7 (2/130) | 16.7 / 16.8 (0/132) |
| Phone 6 | 16.7 / 16.8 (2/100) | 16.7 / 16.7 (2/163) | 16.7 / 33.4 (9/88) | 16.7 / 16.8 (1/101) | 16.7 / 33.4 (27/137) | 16.7 / 16.7 (0/165) |
| Phone 7 | 16.7 / 16.8 (1/99) | 16.7 / 16.8 (2/195) | 16.7 / 16.8 (1/101) | 16.7 / 16.7 (0/102) | 16.7 / 16.7 (1/197) | 16.7 / 16.8 (3/195) |

**Default to static.** The trace was easy to follow in sampled phone frames. At 0 and 559 ms the route is complete and the labels remain unambiguous. At 280 ms the moving stroke crosses orbit labels briefly. In traced desktop Chromium, all three refinements had a **50 ms** median gap with motion, compared with **16.7 ms** on the reduced replay. With so few updates in a 180 ms transition, its small teaching benefit is hard to defend. The emulated phone usually stayed at 16.7 ms. Cold and first-step rows deliberately measure the motion alternative on refined versions. Static evidence comes from paired warm replays. The timing harness forces this comparison even though the launcher and portable viewer open static. It does not isolate a static cold-start effect. The shared first illustration varied from 59.7 to 111.2 ms across desktop refinements. Do not rank the lengths by those small samples.

Keep the complete static composition as the fallback. The trace never delays interaction. Explicit Back and Next ease the illustration only, 6 px over 180 ms. No motion on text or controls. Cancelling an effect has no navigation callback. New input, a media preference change or a breakpoint change cancels in-flight movement. Ignore a late decode for an image already detached. No timed advance or looping. In the launcher compare Motion off with the trace. In the viewer use Replay tour after changing Motion. Reduced motion takes precedence.

## Refinement verification

The feature and PR refs both pointed to `aeb98ac44253ac07fef5a2a63e825be386fbd156`. Development was `88c11c64b483a5a1a648498c75aa006982075842`. Historical captures were reachable at `054cc059d5f3240c7eb2ed8ea46771c6bdae90be`. The original clean checkout at `ad0fe3d` had a v1.1 lock and retained installations. One task-owned worktree used the feature tip, Node 24.19.0, npm 11.9.0 and a locked install. Startup had about 30 GiB free, 2,094,793 free inodes and 478,089,216 of 17,179,869,184 memory bytes in use.

| Evidence | Local result |
| --- | --- |
| [Startup simulations](pr19g-tour/simulate.mjs) | 10 passed. Includes Strict Mode, failure, deferral, denied storage, private session fallback, competition with and without locks and a real two-tab Chromium check. |
| [Study walkthroughs](pr19g-tour/walk.mjs) | First run 45 passed with the existing desktop touch-only exclusion. Added the Forward-after-changes case on both projects. Final 47 passed, same one exclusion. Two workers, normal tracing, zero retries. |
| [Populated replays](pr19g-tour/replay.mjs) | 8/8 desktop and touch-emulated Welcome / What’s new opens in Timeline and Signals. Equal stored state, navigation and observed UI before and after each. Zero observed write attempts or mutation notifications in the replay intervals. |
| [Offline comparison](pr19g-tour/review.mjs) | 1,649,034 B. 36 embedded WebPs decoded with expected dimensions. Offline interactions passed at 1440 × 900, 390 × 844 and 320 × 568. No external request. Managed Chromium blocked direct file navigation with ERR_BLOCKED_BY_ADMINISTRATOR. Tested the exact saved bytes with setContent. |
| Production | 2,292 Vitest tests in 114 files passed. Lint and strict app and tooling TypeScript passed. Both builds retained the existing large-chunk advisory. All 30 selected production Chromium controls passed on the first run with tracing, two workers and zero retries. |
| [Isolation](pr19g-tour/isolation.mjs) | 200/200 matching paths and SHA-256 digests, including filenames and build metadata. Same 23 Mission requests on each layout. No study module, public route or artwork shipped. |
| Documentation | Rendered three Markdown files with Pandoc GFM. Checked 240 link occurrences, 65 pinned captures against Git objects and 125 image dimensions and decodes. Whitespace clean. |

The performance sweep used study source `d402f011a6245065c577790c84b70a5194e02a91`. The final browser suite used `f0160de25828c1486e36e3045cd4403c646da611` with static selected in the form. Final capture selection at `a09ac91e022b2f816bfc4078b58fa89dc5d6ef65` uses that same UI. A subsequent one-character study CSS adjustment widens only the alternative cue mask. Rechecked both alternative cues and the portable file separately.

**Observed and corrected.** Before editing the control, returning from What’s new at 320 × 568 with a 32 px root reset the last slide from scroll position 372 px to zero. Save the region offset before the detour and restore it with focus on the same button. The regression exercises both ends of all four sequences. A Forward visit to expired changes also returns to the active slide without adding another Back press. The original interaction and measurement record below remains historical.

The first composition runs rejected oversize Signals and Deployment crops. Review caught a cut calendar label, a truncated event thumbnail and a dangling separator. Fixed and regenerated. A first gallery selection reused the control’s combined communications frame over Refined 5. Comparing image hashes exposed it. Selection now uses explicit sources and rejects identical combined frames. Re-selected from the same raw captures. Widened the mask in the gold and numbered desktop alternatives to cover a stray arrow tip. These were study-tool defects. No browser acceptance retries. The direct file, Firefox and WebKit limits below remain.

**Interaction and access.** One named native modal, inert background, focus ring, status announcement, explicit Back and progress with the current step and total. Hide captions is a visual evaluation aid. Accessible descriptions remain available. No invisible button over an image. Ordinary taps, vertical movement, pinch, cancellation and swipes starting at the edge do not advance. Keyboard and touch navigation, rapid changes, reopening About, Escape, Back, Forward, failed requests, rotation during decode, reduced motion during a transition and dismissal while moving have local regressions. Back within changes restores the prior slide. About-only Done returns to the surviving launcher. Backdrop taps do not dismiss.

The [gallery run](pr19g-tour/gallery.mjs) recorded all four sequences at 1440 × 900 and 390 × 844 plus optional changes, blind cue comparisons and the opening at 0, 280 and 559 ms. Checked 1280 × 720, 1920 × 1080, 320 × 568, 412 × 839, 430 × 932 and 667 × 375. No horizontal overflow observed. A fixed footer, 44 px minimum targets, safe-area padding and one vertical reading region keep the controls available. At 320 px the short illustration sacrifices fine print. The ending and changes need scrolling, as does 200% text. Small type in the landscape navigation strip is contextual. The test verifies reachable controls and the accessible labels, not legibility of every screenshot label.

**Preservation.** The real shell on the disposable origin retained the filtered, scrolled Agenda event, manual reference and five-minute preparation. Signals retained its selected hop, camera, inspection cursor and incomplete `12e-` input. About-only changes never opens the tour on exit. The test compares working, named and campaign state, and watches writes after fixture setup. One automatic welcome marker and launcher-only scenario settings are separate from planner writes. Storage races and lifecycle vetoes are simulations except for the native-tab and actual launch evidence described above.

**Manual follow-up.** Impeccable’s hierarchy, contrast and focus guidance informed the review. The detector was unavailable. The prototype was visually inspected independently. Local Firefox and WebKit launch attempts found no installed executables. Test real iPhone Safari Back, pinch, safe areas, browser chrome and reading-region scroll, then Windows Firefox keyboard order and screen-reader announcements. Test a downloaded HTML file in an unrestricted browser. No physical hardware, VoiceOver, NVDA or player study was available. No hosted results were accessed.

### Reproduce this comparison

Use a new scratch directory outside the checkout. With the server above running, run the following from the root. The [historical reproduction commands](#reproduce) below include the full production control selection and strict application and tooling TypeScript checks.

~~~sh
p=docs/design/pr19g-tour
scratch=$(mktemp -d)
node --test "$p/simulate.mjs"
node_modules/.bin/playwright test --config="$p/playwright.config.mjs" --workers=2 --retries=0 --output="$scratch/study"
node "$p/replay.mjs" "$scratch/replay" --refined
TMPDIR="$scratch" node "$p/measure.mjs" --lengths >"$scratch/lengths.jsonl"
node "$p/gallery.mjs" "$scratch/gallery"
node "$p/review.mjs" "$scratch/Mission-Control.html"
magick montage "$scratch/gallery/selected"/phone-{welcome,route,network,signals,timeline,finish}.webp \
  -background '#25354b' -tile 2x3 -geometry '390x844+4+4' -quality 91 "$scratch/Mission-Control-phone.webp"
~~~

The gallery keeps every frame in scratch. Only 24 distinct examples from `selected` are linked above. Rebuild that subset with `node "$p/gallery.mjs" "$scratch/gallery" --select`. To recapture source pixels, run `node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort` in another terminal. Use an unmodified production build. These two commands regenerate only the refined art in the checkout.

~~~sh
node "$p/frames.mjs" "$scratch/detail" --detail
node "$p/illustrate.mjs" "$scratch/detail"
~~~

## Original exploration

The following records the original decision, five-step control and A/B/C evidence at the reviewed revision. The recommendation above supersedes its proposed step count. The original viewer and its generator remain separate from this refinement.

**Recommend the Duna story with guided close-ups.** Start with C’s map and three worlds, use the combined frames for communications and Timeline, then finish with B’s highlighted Bodies and Plans. The decisive detail is **Schedule releases** between **Add to Timeline** and **Inspect Signals**. A copy alone produces no events. The cost is maintaining several source crops every time those controls move.

**Decision for Antonio** · Approve this five-screen sequence and the compact changes view for 19H? Everyone gets the same tour on their first eligible visit to v2, including players who used v1.3.0 yesterday. What’s new is optional. This PR changes no shipped screen or preference.

[Run locally](#run-locally) · [Walkthrough](#four-minute-review) · [First visit](#first-visit) · [Measurements](#measurements) · [Acceptance](#acceptance)

## Matched review

Each pair opens the full 1440 × 900 desktop and 390 × 844 phone captures from [the evidence commit](https://github.com/AntonioToni/ksp-deltav/tree/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g). The offline viewer starts on C. **Compare** holds the same step across A/B/C. Select **Hybrid** for the recommendation or **1:1** to inspect actual pixels. The standalone file is a review download, excluded from the site and repository.

| Step | A · Showcase | B · Guided | C · One mission | Recommended |
| --- | --- | --- | --- | --- |
| Welcome | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-a-1.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-a-1.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-b-1.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-b-1.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-c-1.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-c-1.webp) | C |
| Route | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-a-2.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-a-2.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-b-2.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-b-2.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-c-2.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-c-2.webp) | C |
| Communications | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-a-3.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-a-3.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-b-3.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-b-3.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-c-3.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-c-3.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-h-3.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-h-3.webp) |
| Timeline | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-a-4.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-a-4.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-b-4.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-b-4.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-c-4.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-c-4.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-h-4.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-h-4.webp) |
| Finish | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-a-5.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-a-5.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-b-5.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-b-5.webp) | [Desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-c-5.webp) · [Phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-c-5.webp) | B |

[More options](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-more.webp) → About on [phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-about.webp) and [wide desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-about.webp) · What’s new on [desktop](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/desktop-news.webp) and [phone](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-news.webp) · [320 × 568](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-short.webp) · [667 × 375](https://github.com/AntonioToni/ksp-deltav/blob/054cc059d5f3240c7eb2ed8ea46771c6bdae90be/docs/assets/pr19g/phone-landscape.webp)

## Storyboard and final copy

The app is **KSP Mission Planner**. The smaller header identifies **v2.0.0 — Mission Control**. Each variant keeps the same words, example, viewport, modal and actions.

| Headline | Sentence | What the recommended image teaches |
| --- | --- | --- |
| Welcome to KSP Mission Planner | Plan a trip to Duna, check communications and track each maneuver. | C · Find Mission and follow the highlighted trip to the red planet. |
| Plan your route | Choose a destination in Mission, add stops and open Maneuvers for your delta-v budget. | C · The three portraits give the visit order. The stop, budget and reserve use the actual inputs. |
| Stay connected | Plan relay coverage in Network & Deployment and check the separate path home in Signals. | Combined · The three-satellite constellation and deployment are separate from the direct radio estimate. |
| Bring it into Timeline | Save a separate copy, then schedule releases and inspect Signals at each saved time. | Combined · Pick the mission, choose the releases, then inspect one saved start. |
| Start planning | Explore worlds in Bodies, switch systems in the header or save and share with Plans. | B · Find the header controls and the Bodies link. Close to resume your workspace. |

69 body words and 16 headline words by whitespace, counting the ampersand. At an assumed 200–250 words/minute the 85 words take **20–26 seconds** before taps, labels, replay hint and time spent studying illustrations. This is a reading estimate. No player completion or comprehension study was run.

### Comparison and critique

These are evaluator observations using Impeccable’s cognitive-load, contrast and focus guidance and independent render review. The command launcher and detector were unavailable. No automated design score or participant preference is implied.

| Design | Where the eye goes | Returning players and phones | Weakness and upkeep |
| --- | --- | --- | --- |
| A · Showcase | Big views retain map, itinerary, Agenda and real neighboring controls. | Easiest to recognize the existing layout. Phone views use phone source frames. | Small secondary type and multiple figures compete, especially on 3. Requires the fewest editorial choices but more bytes. |
| B · Guided | The marked stop, budget and **Inspect Signals** show what to use. The marks are amber to distinguish the real blue focus ring. | Good for finding displaced controls. Strongest ending. Explicit Next gives one short slide-in. | Isolated controls lose some location cues. An earlier arrow skipped scheduling and suggested an automatic release. Replaced with the actual separate step. Precise crop and highlight coordinates need checking. |
| C · One mission | Repeated Duna portrait, stop order, mission name, selected release and matching strength hold the example together. | Clear identity on a small screen, weaker guidance about where to click at the event and finish. | The portrait takes room away from the interface. Avoid a bottom workspace bar on desktop. |
| Combined | C1–2 → highlighted communications and Timeline → B5. **Add 3 releases** makes the second commitment visible. | Distinct sections for network and direct link. Enlarged actions lead to one readable event result. | Several small details still need the text equivalent. The pictures compress the review and do not teach every prerequisite. |

All designs take one action to Skip or open What’s new from either end. Show me around, three Next presses and Start planning take five actions total. Back is available after step 1. Replay takes two actions at ≥1536 px and three via More options below that, including 1440 px. No automatic second dialog. The same accessibility and loading code serves all variants.

### Four-minute review

1. **0:00–1:00** Launch C. Check that Skip is available immediately. Open What’s new, use browser Back and follow the three bodies. In the viewer compare A/B/C at step 2. Locate the total and **Maneuvers**.
2. **1:00–2:00** Compare step 3 and then the hybrid at phone size. Identify which graphic plans relays and which estimates the direct link. At step 4, name the copy, the separate scheduling action and the result for release 1. A checklist can stay undated. It needs a saved start before event inspection.
3. **2:00–3:00** Finish, then replay from About. Try Escape, Back or a resize. Launch **Ordinary launch** with the same profile. Expect no automatic tour. Try **Deferred** or a direct workspace and confirm manual access still works.
4. **3:00–4:00** Select **Hide captions** in the study. Without reading the guide, point to the destination selector, the budget, the relay check, the first scheduled release and saved plans. Record misses separately for A, B and C. Then compare the combined version. A useful answer distinguishes the constellation from the Duna downlink.

**I used v1.3.0 yesterday.** Choose Returning from v1.3.0. Confirm the full welcome at step 1, use What’s new and return to the same slide. Look for Network & Deployment and Signals where the workspace links now live, then Skip. Find About → Legacy CommNet planner and Sources & assumptions. Reopen What’s new directly from About. This works even after the marker is set.

### Why these changes

The [v1.3.0 shell](https://github.com/AntonioToni/ksp-deltav/blob/77441a0f24166581e06b5585483e61e7192763f2/src/App.tsx) used the map and RelayPlannerDialog. The [old guide](https://github.com/AntonioToni/ksp-deltav/blob/77441a0f24166581e06b5585483e61e7192763f2/docs/USER_GUIDE.md) already documents Plans, deployment and Signals. In [v2 navigation](../../src/app/WorkspaceNavigation.tsx) Mission, Network, Signals, Timeline and Bodies are distinct workspaces. Compact navigation shortens Network & Deployment to Network. [App](../../src/App.tsx) retains the legacy dialog and About overflow. [Routes](../../src/build/plannerRoutes.ts) retain /commnet.

Use three compact items under the navigation picture. Explain where Relays went, independent Timeline work and [Bodies](PR16B_BODY_LIBRARY.md). The optional five-item comparison adds [marker actions](PR18D_CONTEXT_ACTIONS.md) and [relay preview](PR18F_SPATIAL_RELAY_PLACEMENT.md). The latter needs an eligible dated orbit. The longer list costs vertical scrolling and competes with the return action. Leave it to the [guide](../USER_GUIDE.md). No live integration or comparative speed claim.

## Run locally

Use Node 24, a matching locked installation, Chromium and a **disposable browser profile**. The study serves real planner pages on a dedicated loopback origin. Editing the planner underneath can create real records there. The tour never loads the picture fixture into the player’s workspace. Keep this origin separate from everyday use.

```sh
npm ci
VITE_DEPLOY_TARGET=cloudflare npm run build
node docs/design/pr19g-tour/serve.mjs
# Open http://127.0.0.1:4219/study locally
```

[The server](pr19g-tour/serve.mjs) builds only the isolated module with Vite under node_modules/.tmp, serves fixed local paths and adds a module to the in-memory HTML response. It never writes to dist. Restart after source edits. The launcher controls A, B, C, Hybrid, captions, changes length, workspace, new, upgrade, repeat, suppressed, deferred, denial, replay, changes and marker reset. New and upgrade deliberately reset the same study marker. **Reset** touches only that marker. Use the same tab for session fallback. Use Back from Mission or revisit /study to compare again.

## First visit

| Initial condition | Proposed behavior |
| --- | --- |
| Ordinary root or index.html | Wait for working restoration and the mounted, clean Mission workspace. Show slide 1 only without the v2 marker. |
| Upgrade or new profile | Same check, same welcome. Never inspect saves, cookies, install age or legacy preferences to classify someone. |
| Direct workspace, legacy CommNet, query, fragment or incoming plan | Honor intent and leave the URL intact. Defer until a later ordinary launch, even after the preview closes. |
| Recovery, errors, warnings, migration, pending replacement, modal, early input or hidden page | Veto this launch. Failed mount consumes nothing. |
| Visible modal | Record once. Skip, Escape, Close, browser Back and finish do not write again. Refresh mid-tour suppresses another presentation. |
| Manual entry | Wait for About to exit. Open either view without eligibility changes. |
| Storage failures or competing tabs | Use a per-deployment lock with a fresh read, then session fallback on failed persistence. Defer when neither store is readable. Manual access remains. |

[Full decision table, race results and proposed 19H integration points](pr19g-tour/startup.md). Use one presence key, `appStorageKey('ksp-deltav:welcome:v2')`, scoped by browser origin and existing deployment prefix. No build, route, pack, edition of a plan or patch in the key. Recording on dismissal would nag after refresh. Recording at presentation trades that for possibly counting an immediate crash. Clearing site data, private-session expiry or switching profiles can reset the experience. Web Locks serialized two actual test tabs. Two deliberately concurrent simulated tabs without locks both presented. Nothing polls.

**19H boundary.** Integrate the eligibility gate into the existing startup lifecycle and use actual owner signals in place of the study’s DOM observations. Mount only a lazy dialog and header-origin About actions. Own temporary history through the shared navigation guards. No planner schema, deployment, route or campaign change. First ship manual entry independently, then enable automatic entry only after validating startup priority and real-device dismissal. Rollback removes automatic invocation, then manual launchers and import before retiring assets. Leave any inert marker. Existing data remains readable.

## Interaction evidence

The [study dialog](pr19g-tour/dialog.mjs) uses a single native modal with an accessible heading, initial primary focus, live step text, five progress marks, meaningful image alternatives and an inert background. Back, Next, Enter, Escape, arrows and horizontal swipes have button equivalents. Touch movement over the illustration ignores edge starts, vertical travel, multitouch and cancellation. The backdrop intentionally does nothing. Only B animates on explicit Next, 180 ms, disabled under reduced motion. No timed advance. A failed image leaves its description and controls. The reserved image rectangle does not depend on download completion.

One same-URL entry covers all five screens. A voluntary detour adds one temporary entry. Back from it restores the prior step and link focus. Close from it unwinds both. Forward or refresh retires expired entries. Replay uses the existing About close transition, then returns to About or More options. Automatic dismissal returns to the current workspace link. No plan, name or step is encoded into a URL.

Rechecked native controls at 320 × 568, 390 × 844, 412 × 839, 667 × 375, 1280 × 720, 1440 × 900 and 1920 × 1080. The stress matrix includes reduced height and 200% root text. At small heights, use smaller illustrations or landscape columns. At enlarged sizes, allow one keyboard-focusable scrolling region with the footer outside it. Fine map labels are secondary, especially at 320 px. Button checks require at least 44 × 44 CSS px. From the theme colors, body copy measures 11.2:1, the primary label 10.1:1 and the focus outline against the footer 13.3:1. This does not certify every raster detail. Safe-area insets are provided but hardware cutouts were not tested.

[Replay checks](pr19g-tour/replay.mjs) used the real local build, synthetic IndexedDB and a separate populated fixture. Both About entries in both workspaces on both sizes passed **8/8**. The Agenda retained Instrument check 45, Duna Expedition filter, scroll 3769/3994 px, manual Y1 D42 02:50 and five minutes of preparation. Signals retained zoom 1.35, hop 2, cursor 489896 and unfinished UT `12e-`. Compared exact working and named records, campaign with attached copy, selected state, history, route and scroll. Zero observed storage mutation attempts or broadcasts across these manual opens. Fixtures, app startup and intentional edits precede the observation. Automatic journeys count one study marker separately and no additional database writes during the tour. This demonstrates mounted workspace preservation in the adapter. The startup status transitions remain a simulation.

## Measurements

### Production sources and technique

The [capture script](pr19g-tour/frames.mjs) uses a fresh profile per size and blocks external requests. It uses real codecs to seed Stock, Red Horizon and Duna Expedition. Kerbin low orbit → Mun low orbit → Duna low orbit is one-way, 3,950 m/s base plus 395 m/s reserve (10%), **4,345 m/s**. The Duna deployment uses three satellites, 426.667 km and a lower carrier. The script confirms all three sections via Add to Timeline and Add plan, then separately schedules three releases. At Kerbin Y1 D426 05:50:00.5 (UT 9201000.5) the separately authored direct Duna RA-100 → Kerbin DSN 3 link displays **98.65%** in Signals and at the first event. The event supplies only time. No sample is imported by the tour. See [capture](PR19B_TIMELINE_PLANS.md), [checklists](PR19C_ROUTE_CHECKLISTS.md), [deployment](PR19D_DEPLOYMENT_RELEASES.md), [inspection](PR19E_EVENT_TIME_SIGNALS.md) and [integration](PR19F_CROSS_WORKSPACE_INTEGRATION.md).

[Composition](pr19g-tour/compose.mjs) crops real 1× 1440 × 900 and 390 × 844 UI captures, sometimes using a more compact control from the other layout. It uses phone-specific arrangements, local Roboto, two-dimensional highlights and repository portraits. The final images are static 2× WebP at quality 0.89. Upsampling cannot create additional source detail. Portraits identify bodies, with no orbital scale implied. Stock credit goes to KSP Wiki contributors and Feinbube’s Delta-V Planner. Kerbal Space Program and artwork belong to their respective owners. Original authors and individual terms remain unconfirmed. See [Stock sources and rights](../ARTWORK.md#stock-sources). Revisit permission before introducing new release artwork.

| Technique | Recommendation |
| --- | --- |
| Responsive captures with baked-in callouts | One asset per step and form factor. Real results with no interactive imitation, extra planner imports or active store. Recapture after layout, data, localization or branding changes. |
| SVG annotations over static images | Scalable outlines with little additional data. Still needs two crop coordinate systems and careful alignment. No evidence that shipping an additional layer improves these fixed callouts. |
| Isolated live fragments | Would keep type sharp at zoom but require fresh providers, fixtures and disabled behavior, plus component and engine code. Avoid mounting live planner controls for onboarding. |

Maintain one five-step set in 19H. On relevant UI or engine changes rerun the source assertions, compare crop edges and check both widths with captions off. Review the alt text and labels against the guide and replace only changed frames. Avoid a new precache or preloading other workspaces.

### Visual budget

Encoded image body bytes from local Resource Timing. Columns 1–5 give per-step bytes. Each five-image path makes five requests. The shared optional picture adds one. Cold transfer includes Chromium’s reported 300 bytes of overhead per response here. Figures exclude the already loaded app.

| View | 1 | 2 | 3 | 4 | 5 | Total encoded | Total transfer |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop A | 60,262 | 76,970 | 56,322 | 52,554 | 34,410 | 280,518 | 282,018 |
| Desktop B | 52,950 | 34,156 | 50,114 | 48,138 | 24,546 | 209,904 | 211,404 |
| Desktop C | 52,422 | 40,148 | 47,998 | 52,792 | 30,416 | 223,776 | 225,276 |
| Desktop Hybrid | 52,422 | 40,148 | 50,594 | 57,972 | 24,546 | 225,682 | 227,182 |
| Phone A | 31,536 | 33,132 | 34,082 | 33,490 | 26,388 | 158,628 | 160,128 |
| Phone B | 26,210 | 24,722 | 33,676 | 33,938 | 18,548 | 137,094 | 138,594 |
| Phone C | 23,796 | 29,238 | 32,832 | 33,090 | 21,234 | 140,190 | 141,690 |
| Phone Hybrid | 23,796 | 29,238 | 36,842 | 39,494 | 18,548 | 147,918 | 149,418 |

A desktop 1600 × 760 illustration expands to about 4.64 MiB of RGBA. A 684 × 852 phone image expands to 2.22 MiB. All five would equal about 23.2 or 11.1 MiB if retained decoded. Only the current image is mounted. Browser retention varies. What’s new adds 12,032 bytes at 1600 × 244 or 8,322 bytes at 684 × 232 (1.49 or 0.61 MiB decoded). Median illustration area over five steps was 74.7% desktop and 59.1% phone of the inner scrollable reading region, excluding header and footer. Phone keeps room for wrapping and immediate controls.

The isolated host adds a 5,748-byte study bootstrap and 5,114-byte stylesheet. Its 5,947-byte dialog module loads only on demand. All 24 suppressed reloads requested zero dialog modules or illustrations. **19H target** · Run only a small preference check and existing lifecycle gates on ordinary seen visits. Lazy-load the selected modal, styles and first picture after approval to show. Request each later picture on demand. Keep a failed picture independent of Skip and never import other planners to draw a slide. The measurements apply only to this prototype.

### Interaction cost

[Measurement script](pr19g-tour/measure.mjs), local Linux Chromium 154, four CPU quota, 16 GiB limit, DPR 2, normal Playwright tracing, one context at a time. Per row, three fresh profiles, four subsequent first-view steps per profile, two About replays per profile and four warm step changes per replay. Times in **ms, median / nearest-rank p95**. For 3, 6 or 12 observations p95 is the maximum. Cold starts at observable Mission actions, omitting app boot. Controls use the next animation frame. Pictures use the first frame after decode. Warm replay includes the existing About exit transition. Step timings start at click dispatch and omit human input time, Playwright waits and runner wall time.

| View | Cold controls (3) | Cold picture (3) | First Next pictures (12) | Replay controls (6) | Replay picture (6) | Warm Next controls (24) | Warm Next pictures (24) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Desktop A | 32 / 37.5 | 60.9 / 109 | 75.2 / 123.8 | 239.1 / 243.6 | 314 / 350.8 | 10.3 / 11.7 | 11.2 / 78.6 |
| Desktop B | 36.1 / 39.1 | 129.8 / 135.6 | 105.1 / 151.7 | 242.2 / 402.1 | 301.8 / 412.7 | 42.1 / 49.5 | 46.8 / 123.8 |
| Desktop C | 38.6 / 68.2 | 58.3 / 151.1 | 72.9 / 128.1 | 239.9 / 249.2 | 257 / 325 | 11 / 12.3 | 11.6 / 74.4 |
| Desktop Hybrid | 34.3 / 37.6 | 59.2 / 61.1 | 70.9 / 82.9 | 238.3 / 243.6 | 305.6 / 313.7 | 11 / 13.2 | 12 / 75.5 |
| Phone A | 99.4 / 112.1 | 113.6 / 155.5 | 48.5 / 87.9 | 243.5 / 245.6 | 256.3 / 270.1 | 27.4 / 32.2 | 45.2 / 49.8 |
| Phone B | 93.9 / 103.2 | 121.5 / 135.4 | 57.4 / 76.6 | 241.7 / 246.4 | 243.8 / 266 | 27.1 / 48.2 | 42.5 / 66.8 |
| Phone C | 79.3 / 90.1 | 104.2 / 114.1 | 48.3 / 54.4 | 243 / 245.5 | 245.2 / 276.5 | 27.7 / 32.9 | 39 / 50.3 |
| Phone Hybrid | 83.6 / 85.6 | 112.8 / 113.9 | 49.4 / 52.9 | 243.8 / 246.8 | 263.1 / 278.9 | 26.9 / 31.9 | 38 / 53.7 |

No measured primary-button bottom displacement between the first control frame and image decode. This checks late image motion only. A stalled request still allowed Next and a failed request left a text description, Skip and navigation. B’s desktop warm step controls took 42.1 ms median compared with 11.0 for the combined version. Only B animates, but these short sequential samples cannot attribute the difference to animation alone. The extra illustration bytes in the hybrid buy a visible second scheduling decision. They do not predict comprehension or mobile network performance.

## Acceptance

The development tip was [88c11c6](https://github.com/AntonioToni/ksp-deltav/commit/88c11c64b483a5a1a648498c75aa006982075842), the #149 squash. Git verified parent `aceb16e6d398829a48a78b46d1a19034848d373e` and identical tree `c1763eb7ef0bc44ad1f70d0b367af9ca4714dfc5` with reviewed head `daf1b933262cac5e9e21b5607d565c71d7f39bc6`. No intervening commits at checkout. The original clean work checkout was at ad0fe3d with a v1.1.0 lock, installed dependencies and dist. Preserved it and used one temporary worktree with a locked install. Startup had about 30 GiB free, 2,095,088 free inodes and 458,477,568 of 17,179,869,184 memory bytes in use. Node 24.19.0, npm 11.9.0, Vite 8.4.0, Playwright 1.65.1.

**Local ledger.** Study UI at `e721351`, captures at `054cc05`, final test code at `cdd442b`. Subsequent changes are the report and roadmap.

| Check | Observed result |
| --- | --- |
| Full Vitest | 2,292 tests in 114 files passed. |
| Lint, TypeScript, builds | Repository lint passed, plus final module syntax and lint checks. Strict application and tooling TypeScript passed. Isolated module and both production builds succeeded. Both production builds gave the existing chunk-size advisory. |
| Eligibility | 10/10 including real Chromium tabs with native locks, simulated denial, fallback, remount, interrupted readiness and manual replay. |
| Isolated browser | 21 passed, one desktop exclusion for the phone-only gesture case. Two further runs per project of breakpoint return passed 4/4. Eight populated workspace checks passed separately. |
| Existing production controls | 30/30 on local Wrangler, desktop and touch-emulated mobile, two workers, retain-on-failure tracing, zero retries. Includes About, import, recovery, navigation, Timeline and Signals return. |
| Isolation | Clean base and candidate inventories matched byte-for-byte by SHA-256 for all 200 paths. No differing stamp. Mission on each build made the same 23 observed requests on each viewport through font and image readiness. No study files, labels, marker, new routes, Timeline or Signals entry requests at startup. |
| Review materials | GFM rendered with Pandoc. Local destinations and pinned revision objects checked offline. All 41 pinned captures and 36 responsive source images decoded at expected sizes. Diff whitespace clean. |
| Offline viewer | 36 unique embedded images, 1,505,284 bytes in the self-contained HTML. Checked each image against its input and switched layouts offline at 1440, 390 and 320 px. Managed Chromium denied direct file navigation in the first viewer smoke test. The final validation loaded the same HTML bytes into an offline blank page. Native file opening on a personal device remains unverified. |

**First failures and fixes.** The first populated Timeline probe sought event 45 before expanding the list. Use Show more events first. Early visual review caught stale progress marks on What’s new, a cramped opening at 320 px and an obscured deployment label. Corrected the hidden style, short-screen layout and inset. The first isolated run had 14 passes, three failures and the desktop gesture exclusion. One About check acted before the wide label arrived. Two incoming-link tests changed only the fragment of an already suppressed page. Require the responsive label and use a real fresh document for launch. The next run passed 19 with the desktop exclusion. After extending the coverage, a mobile orientation probe tried to measure an image detached during decode (20 passes, one failure, one exclusion). Require the correct responsive source before decoding. The final and repeated runs above kept the existing timeout and assertion policies. Failed traces remain outside Git.

**Manual follow-up.** Only local Chromium was installed. Touch, zoom and size tests are emulation. Verify iPhone Safari Back, edge swipe, safe areas, orientation and focus with VoiceOver. Check Firefox on Windows with keyboard and NVDA, especially announcements when switching steps or dismissing About. Test actual storage eviction, private sessions and back/forward cache on supported devices before rollout. No hosted results, deployments or remote testing were used.

### Reproduce

From the repository root, keep the production builds and browser measurements sequential. The scripts use /usr/bin/chromium in this environment. Image regeneration also uses ImageMagick 7. The offline generator uses Python 3 and the [existing checked viewer template routine](pr18c-prototype/build-images.mjs). No generated viewer, raw screenshot cache or trace belongs in the site.

```sh
p=docs/design/pr19g-tour
scratch=$(mktemp -d)
npm test
npm run lint
node_modules/.bin/tsc --noEmit -p tsconfig.app.json
node_modules/.bin/tsc --noEmit -p tsconfig.node.json
node --test "$p/simulate.mjs"
# With the study server running in another terminal
node_modules/.bin/playwright test --config="$p/playwright.config.mjs" --retries=0 --output="$scratch/study"
node "$p/replay.mjs" "$scratch/replay"
TMPDIR="$scratch" node "$p/measure.mjs" > "$scratch/measure.jsonl"
node "$p/viewer.mjs" "$scratch/Welcome.html" --memory
# Without --memory the offline test opens the new file directly on hosts permitting file navigation.
```

To regenerate the illustrations, start `node_modules/.bin/vite preview --host 127.0.0.1 --port 4218 --strictPort` on the unmodified local production output. Then run the following in the same shell as above.

```sh
node "$p/frames.mjs" "$scratch/raw"
node "$p/compose.mjs" "$scratch/raw"
GALLERY=docs/assets/pr19g node_modules/.bin/playwright test --config="$p/playwright.config.mjs" --retries=0 --output="$scratch/gallery"
```

For isolation, save clean base dist as `$scratch/base` before making study changes. Use `VITE_DEPLOY_TARGET=cloudflare npm run build` at each revision with the same path and toolchain. [The comparison](pr19g-tour/isolation.mjs) checks file contents and Mission loads. Run the existing production controls against candidate dist.

```sh
node "$p/isolation.mjs" "$scratch/base"
WRANGLER_SEND_METRICS=false VITE_DEPLOY_TARGET=cloudflare node_modules/.bin/playwright test \
  --config=playwright.production.config.ts --workers=2 --retries=0 --output="$scratch/controls" \
  e2e/{header-links,workspaces,working-plan,plan-sharing,event-signals-return,event-signals,timeline-navigation}.spec.ts \
  --grep 'opens About|keeps the GitHub link|loads a fresh shared mission|restores an open manager|preserves unreadable|retries an interrupted startup|retains the document|Back after a silent deletion|rechecking after focus|inspection returns to the same scrolled|declining Back twice'
git diff --check 88c11c6
pandoc -f gfm -t html docs/design/PR19G_WELCOME_TOUR.md > "$scratch/review.html"
```
