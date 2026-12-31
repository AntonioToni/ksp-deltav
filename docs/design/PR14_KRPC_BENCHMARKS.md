# PR 14 · Matched released-core measurements

**Synthetic measurements only.** Codex used no KSP installation, real save
or remote game listener. For the maintainer's observations see the
[earlier Stock flights](PR14_DIRECT_KRPC_PROVIDER.md#maintainer-reported-stock-flight-results)
and [December 28 Windows modded ledger](PR14_KRPC_MODDED_REAL_GAME.md).
In the latter, Edge and kRPC 0.9.0/P3 reached 65 bodies and 65 vessels,
with 1,424 accepted and zero rejected observations over 18 runs.
The 304.2 s maximum mixed run included 448 of those observations.
The two environments lack matched frame-time data. Testing is
[paused until Test 13B](PR14_KRPC_MODDED_REAL_GAME.md#resume-at-test-13b).

The [hybrid comparison](#hybrid-comparison) uses a fresh archive of
[`22d236d`](https://github.com/AntonioToni/ksp-deltav/commit/22d236dedee981239f9fc9de2182bcc7f4b45266)
and the [refined adapter](https://github.com/AntonioToni/ksp-deltav/commit/7dba18180491d3b246e670c7d7775990bed5e3af).
The previous series and CSVs remain intact.

## Service catalog correction

The [maintainer's private offline evidence](PR14_DIRECT_KRPC_PROVIDER.md#modded-windows-discovery-evidence)
identified a P3 repeated string. To reproduce it, the
[wire regression](../../research/krpc/direct/fixture/wire-check.mjs)
adds a schema-created optional requirement to the real fixture catalog.
Before the source change, P2 passed and the unmodified P3 catalog passed,
then the first nested method string triggered `InvalidTelemetry: protocol`
at the enum-only check in `services.ts:126` on
[`b4ed9a6`](https://github.com/AntonioToni/ksp-deltav/commit/b4ed9a65b49e1ec9c774d8d3357b25cbc1aa5939).
The same case now passes, as do method, class getter and service getter
variants with one or several entries. The private payload was never used.

### Representative released-core catalogs

[Generated C# declarations](../../research/krpc/direct/fixture/catalog-scale.mjs)
add 12 optional panels with distinct methods, typed arguments and getters.
Each released core scans and serializes its own declarations, including
the real reviewed fixture members. Only P3 supports mod requirements.
The optional integration is synthetic and unavailable. Its extra methods
throw if called. The [runner](../../research/krpc/direct/fixture/metadata.mjs)
also verifies in memory that an advertised panel getter cannot pass the wire
guard. No such request reaches the server.

| Catalog | Envelope B | Catalog B | Services | Members | Mod strings | Field cost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0.8.0 P2 | 668,371 | 668,357 | 15 | 3,412 | 0 | 96,443 |
| 0.9.0 P3 common | 815,533 | 815,516 | 15 | 3,412 | 0 | 100,135 |
| 0.9.0 P3 with requirements | 831,292 | 831,275 | 15 | 3,412 | 927 | 101,989 |

The 927 strings cover 922 methods/procedures and five accessors. Each
additional requirement adds two tags, one for its message and one for
its string. Synthetic argument lists make this workload more field-heavy
than the private sample. No limits changed.

### Matched local timings

Linux Debian 13, Xeon Platinum 8573C host, 2 CPU quota, 8 GiB, Node
24.22.3, .NET SDK 10.0.405, headless Chromium 156.0.8078.79.
The comparison uses hash-verified `src` and `research/krpc` from the
starting commit and the same pinned packages. Parse time covers the
actual TypeScript validator, including preflight, generated decode and
signature checks, on the same in-memory GetServices result per pair.
Three warm-ups, then 21 calls per implementation in alternating order.

Discovery is the worker's elapsed connection time through verified
inventory, including synthetic approval, handshake, SDK and network,
excluding subsequent local model construction. Each run uses a fresh
worker. One warm-up and five measured connections per successful cell,
baseline first, then corrected, on the same server. Core startup and
synthetic declaration scanning are outside both timers. Quantiles are
nearest rank in ms. With five discoveries, p95 is the sample maximum.
Small differences on a shared host do not establish a speed change.

| Median / p95 (ms) | b4ed9a6 parse | Fixed parse | b4ed9a6 discovery | Fixed discovery |
| --- | ---: | ---: | ---: | ---: |
| P2 common | 67.8 / 86.4 | 66.5 / 93.9 | 1,603.4 / 1,623.3 | 1,563.7 / 1,717.8 |
| P3 common | 53.8 / 81.7 | 48.5 / 73.0 | 1,619.2 / 2,189.8 | 1,509.8 / 1,570.2 |
| P3 with requirements | Rejected | 47.5 / 73.5 | Rejected after one RPC | 1,566.1 / 1,603.2 |

The old P3 rejection occurred before inventory. No successful time is
assigned to it. Every successful connection used 1,148 RPCs and one
vessel inventory on the synthetic 65-body, 50-vessel system. The wire
guard permits only the initial GetServices. The independent core counter
also checked the exact cost of subsequent observations.

### Focused hybrid regression

At advancing 1× with a 16 ms server sleep and 20 ms clock steps, one
warm-up and four measured observations per row and protocol, no extra
validation channel. P2 used the large flat catalog. P3 used all 927
requirements. Wire totals include warm-up. Acceptance excludes it.

| Workload | RPCs per read | Wire total per protocol | P2 accepted | P3 accepted |
| --- | ---: | ---: | ---: | ---: |
| System, local model | 7 | 35 | 4/4 | 4/4 |
| Coherent, ten Duna | 208 | 1,040 | 4/4 | 4/4 |
| Coherent, ten cross-region | 220 | 1,100 | 4/4 | 4/4 |

No skew rejection, no repeated inventory, zero body-motion RPCs for
System and at most 16 in flight. These short synthetic controls leave
the earlier sustained series below as historical evidence. They cannot
establish frame rate, sustained performance or signed orientation in KSP.

### Repeat the catalog comparison

Use the [released-core setup](PR14_DIRECT_KRPC_PROVIDER.md#released-core-fixture)
with both pinned cores and the root and research packages installed. Run
sequentially from the repository root with KSP and other local listeners
closed. The browser scripts own their synthetic servers. The Firefox
command uses Playwright Firefox when available.

```bash
set -euo pipefail
d=$(mktemp -d)
git archive b4ed9a65b49e1ec9c774d8d3357b25cbc1aa5939 src research/krpc | tar -xf - -C "$d"
(cd "$d/research/krpc" && npm ci --ignore-scripts)
cd research/krpc
node direct/fixture/catalog.mjs
node direct/fixture/catalog-scale.mjs
node direct/fixture/metadata.mjs "$d"
node direct/fixture/metadata-browser.mjs
node direct/fixture/metadata-browser.mjs --firefox
```

## Hybrid comparison

In the two combined-system Path and System runs per protocol at 1×,
routine demand fell from 142 to 7 calls per bracket. The fixture counted
**2,840 versus 140 executed RPCs** over 20 brackets including warmups,
with **zero body-motion calls** on the hybrid side. This 95.1% reduction
applies only to routine clock-based geometry. It excludes discovery,
independent checks and tracking. The old application lacks a local map.
Its two controls repeat the same full body read.

| Body-only case | Full → clock calls/read | Accepted / measured, full → clock | Worker median in ms, full → clock |
| --- | ---: | ---: | ---: |
| Stock frozen | 46 → 7 | 16/16 → 16/16 | 48.7 → 10.2 |
| Stock 1× | 46 → 7 | 16/16 → 16/16 | 44.2 → 27.6 |
| Combined frozen | 142 → 7 | 16/16 → 16/16 | 215.6 → 13.9 |
| Combined 1× | 142 → 7 | 15/16 → 16/16 | 205.4 → 23.4 |

Each latency here is the median of four per-run medians. These short
measurements are sensitive to event-loop and simulator scheduling.
The measured timing improvement is specific to this workload. Changes
in call count do not imply proportional changes in latency or game FPS.

### Scoped groups at 1×

The same selected craft ran on both sides, with 50 eligible in the
Duna and historical groups and 30 at the Mun. Each cell below pools
P2 and P3, four measured reads per protocol. Slashes within a cell
separate the group sizes in the first column. The full side measured
65 bodies every time. Each scoped bracket measured the verified
ancestry of the selected craft and the requested targets, including Sun.

| Group and selected craft | Scoped bodies | Full → scoped RPCs/read | Accepted out of 8 each, full → scoped | Largest scoped span (s) |
| --- | ---: | --- | --- | ---: |
| Duna coherent 1 / 3 / 5 / 10 | 3 | 161 / 199 / 237 / 332 → 37 / 75 / 113 / 208 | 2 / 3 / 3 / 0 → 8 / 8 / 8 / 8 | 0.34 |
| Duna detailed 1 / 3 / 5 / 10 | 3 | 161 / 199 / 237 / 332 → 37 / 75 / 113 / 208 | 6 / 4 / 1 / 0 → 8 / 8 / 8 / 8 | 0.34 |
| Efil then cross-region coherent 1 / 3 / 5 / 10 | 5 / 8 / 9 / 9 | 161 / 199 / 237 / 332 → 41 / 85 / 125 / 220 | 3 / 1 / 0 / 0 → 8 / 8 / 8 / 8 | 0.32 |
| Mun coherent 3 / detailed 5 | 3 | 199 / 237 → 75 / 113 | 2 / 1 → 8 / 8 | 0.18 |

Over these 56 runs the full strategy accepted 26/112 and scoped
112/112. All 86 rejections were skew. Including warmups the fixture
executed 32,230 calls in 167.16 s versus 15,250 in 145.21 s
(192.8 vs 105.0 RPC/s). Peaks stayed at or below 16 in flight.
The ten-craft comparison was **0/24 → 24/24**, including 0/8 → 8/8
for the original advancing parent sequence (Efil, Kerbin, Minmus,
then Mun, with Duna and Efil as cross-region targets). Keep this
separate from the older 0/57 across different workload cells.

Onrefni still participates in local system geometry and possible
occlusion. Its fast motion no longer gates an unrelated measurement.
Across accepted scoped fleet runs, maximum observed position and
velocity residuals were 1,915.46 m and 0.289 m/s. Maximum dynamic
limits were 7,764.87 m and 2.727 m/s. These are separate extrema.
Each comparison used its own limit and bracket. No spatial cap was
raised. A passed bracket does not establish a safe live radio link,
in-game frame orientation or a sustainable Windows workload.

### Mixed tracking at 1×

Two runs per row (one per protocol), 50 eligible. Use a two-second
delay after marker completion unless specified. The first three rows
compare the older marker-only mode with a **new additional** seven-call
clock and local geometry. The older build has no combined clock and
marker mode. Both strategies perform the same marker work per complete
read, 54 / 114 / 214 calls for 10 / 25 / 50 craft.

| Primary + markers | Seconds each | Accepted primary, old → new | Accepted markers, old → new | Executed RPC/s, old → new | Time without fresh primary, old → new |
| --- | ---: | --- | --- | ---: | ---: |
| Clock + 10 | 7 | — → 14/14 | 8/8 → 8/8 | 30.3 → 37.2 | — → 1.0% |
| Clock + 25 | 7 | — → 14/14 | 8/8 → 8/8 | 64.2 → 71.0 | — → 0.5% |
| Clock + 50 | 7 | — → 14/14 | 6/6 → 7/7 | 105.5 → 127.0 | — → 0.3% |
| Detailed 1 + 50 | 9 | 8/15 → 18/18 | 8/8 → 8/8 | 226.5 → 129.7 | 51.4% → 1.5% |
| Detailed 5 + 50 | 9 | 0/14 → 16/16 | 8/8 → 8/8 | 276.2 → 193.2 | 100% → 1.1% |
| Detailed 10 + 50 | 9 | 0/12 → 14/14 | 8/8 → 8/8 | 312.8 → 257.5 | 100% → 2.4% |

Time without fresh data includes startup, rejections and expiry. A
scheduled primary wins a tie. Work already in flight drains first.
Mean intervals for the scoped ten plus fifty were 1,382 and 1,278 ms
for primary, 2,323 and 2,539 ms for markers. Rejections in this table
were all skew. For timed Stop, `requested` is the nominal budget of
completed brackets. The independent wire counter also saw interrupted
work. Clock + 50 used 1,807 of 1,596 nominal calls across both runs
and the marker-only control used 1,504 of 1,284. Detailed 10 + 50 used
4,696 of 4,624 on the scoped side. These excesses do not represent
larger individual brackets.

At **5 and 10 s** delay, both 50-marker controls accepted 4/4 each but
left intentional gaps. In 8 and 13 s runs respectively, markers were
unavailable for 32.4% and 61.5% of the old elapsed time, 37.4% and 62.3%
of the new. A lower call rate at these delays cannot preserve continuous
coverage with the three-second expiry.

### Sustained tracking and validation

One 65 s run per protocol and strategy at 1×. Five detailed Duna craft
and 50 tracked, delays of 1 and 2 s. The hybrid runs added an independent
Sun, Kerbin and Duna bracket after the first primary and every 30 s
from check completion. Baseline had no equivalent separate check.

| Core and strategy | Primary | Markers | Checks | Budget / executed | RPC/s · RPC/min | Primary median / p95 / max (ms) | No fresh primary |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| P2 full | 3/48 | 26/26 | — | 16,940 / 17,012 | 261.2 · 15,672 | 335 / 383 / 468 | 93.8% |
| P2 scoped | 55/55 | 28/28 | 3/3 | 12,261 / 12,261 | 188.2 · 11,294 | 180 / 269 / 276 | 0.4% |
| P3 full | 5/48 | 27/27 | — | 17,154 / 17,154 | 263.5 · 15,808 | 332 / 434 / 567 | 89.7% |
| P3 scoped | 56/56 | 28/28 | 3/3 | 12,374 / 12,374 | 190.0 · 11,400 | 166 / 295 / 323 | 0.4% |

The 88 full rejections were skew. Maximum primary spans were 0.52 s
full and 0.26 s scoped. Each check used 18 calls and took at most 102 ms,
with at most 0.08 s of UT span. The initial check brings the observed
cost to about 0.83 RPC/s over these short runs, under 0.45% of total
executions. At the observed mean intervals of 30.07 and 30.10 s, continuing
the series costs about 0.60 RPC/s. This supports 30 s as a starting
**drift check** for a relevant region. It does not keep measured geometry
fresh. Verification was unavailable for 86.6% of elapsed time across both
scoped runs. Get a new complete primary bracket when simultaneous support
is required. Stop and reconnect on a frame failure.

Peak concurrency was 16. The owner and scheduler tests also hold a
cancelled read open, change intent and verify that the next batch waits
for drain. Timed runs count interrupted work separately from complete
brackets. No permanent workload limit follows from two 65 s samples.

### Complete discovery

Combined 0.1× system at 1×. Three connects per cell at 3, 30 and 50
craft, using explicit disconnect and renewed synthetic approval each time.
One connect for each larger control. Each arrow shows the old and new
median inventory time in ms. The last column is the additional local
profile recheck and model construction, after worker discovery.

| Eligible | Calls either strategy | P2 inventory | P3 inventory | Model ms P2 / P3 |
| ---: | ---: | ---: | ---: | ---: |
| 3 | 866 | 916 → 957 | 1,004 → 958 | 3.3 / 2.1 |
| 30 | 1,028 | 1,070 → 1,061 | 1,211 → 1,078 | 3.0 / 6.4 |
| 50 | 1,148 | 1,191 → 1,314 | 1,333 → 1,339 | 3.0 / 2.1 |
| 200 | 2,048 | 2,178 → 2,300 | 2,454 → 2,380 | 6.7 / 4.8 |
| 1,000 | 5,848 | 5,996 → 6,220 | 6,590 → 6,115 | 6.1 / 11.1 |
| 1,001 | 846 | rejected | rejected | — |

The new model added no discovery RPCs. The slowest construction in this
group was 21 ms. Check the per-trial connection totals separately, since
approval and setup vary. At 1,000 the reviewed 6,207-call ceiling defers
situation until a detailed read. Every eligible craft still has identity,
parent, loaded and packed checks. At 1,001, all four sessions stopped
before per-vessel reads and exposed no partial inventory. A first measured
validation costs a separate bracket, e.g. 18 calls for Sun, Kerbin and Duna.

### Warp, uncertainty and recovery

Three eligible craft in the combined system. Normal advancing clock,
four measured completions per protocol after one warmup, both versions
pooled. Values are **accepted out of 8 · maximum game seconds spanned**
across all attempts, including rejections. UT-only costs seven calls on
either side. Both one-craft scoped controls cost 37 instead of 161.

| Mode | 1× old → new | 5× old → new | 100× old → new |
| --- | --- | --- | --- |
| UT only | 8 · 0.02 → 8 · 0.02 | 8 · 0.10 → 8 · 0.20 | 6 · 2 → 4 · 2 |
| Duna coherent | 2 · 0.28 → 8 · 0.10 | 0 · 1.30 → 8 · 0.30 | 0 · 28 → 0 · 18 |
| Onrefni coherent | 3 · 0.26 → 8 · 0.10 | 0 · 1.40 → 3 · 0.30 | 0 · 28 → 0 · 16 |

All rejections were skew. Both scoped groups reached 0.30 s at 5×,
but the fast parent can breach the spatial limit long before 1 s.
The largest accepted Onrefni position residual at 5× was 41,041 m,
with maximum dynamic limit 42,142 m. The greatest accepted velocity
residual in the warp group was 0.432 m/s rounded up. Limits apply
per vector. At 100×, one 20 ms simulator tick advances UT by 2 s.
Only zero-tick clock brackets qualified. There is no dependable
high-warp clock or live spatial result here.

The stall control sleeps 60 ms on the first measured closing UT, advances
at the requested factor, then switches to 1× for three more reads on
the same connection. For each of 1×, 5× and 100×, clock accepted
2/2, 2/2 and 0/2 stalled reads on each strategy. Maximum stalled
clock spans were 0.10, 0.40 and 8 s. The old Duna control withheld all
six stalls (maxima 0.32, 1.60 and 28 s). Scoped accepted 2/2, 2/2 and
0/2 (maxima 0.16, 0.90 and 16 s). After returning to 1× both clocks
accepted 18/18 and scoped Duna accepted 18/18. Full Duna recovered at
least once on every connection but only accepted 11/18. See
`stallAccepted`, `stallSpan` and `recovered` in the run records.

### Local calculation and resource samples

Across the four combined Path/System 1× cells per strategy, old versus
new executed 131.8 vs 7.93 calls/s (7,907 vs 476/min, including warmup).
Browser CPU totalled 3.64 vs 2.64 s and server CPU 1.96 vs 1.06 s.
Largest observed server RSS was 198,756 vs 182,988 KiB. Page heap samples
reached 3.75 vs 5.09 MB. The p95 frame interval ranged from 17.5 to
18.6 ms on the old page and 17.2 to 18.5 ms on the new page. Across the
20 hybrid evaluations, local geometry and the example signal used 29.8 ms
elapsed excluding drawing. These are brief samples at different wall
durations. Neither a memory saving nor sustained smoothness is established.

The [Node calculation test](../../research/krpc/direct/fixture/model-cost.mjs)
isolates positions and velocities for every body relative to Sun, with no
transport, drawing or radio. [Measurements](krpc/hybrid-model.csv) cover
20 batches of 72 dates after six warmup batches per case. Each batch cycles
through the same one, eight or nine consecutive seconds, starting at UT
1,650,000. Eight fit in the frame cache. Nine evicts each entry before
reuse. Relative sums and output objects are still produced on hits.

| Cache experiment | Median µs per date | p95 µs per date | Process CPU µs/date | Approx. allocated bytes/date |
| --- | ---: | ---: | ---: | ---: |
| Stock, 1 date | 9.1 | 19.3 | 30.5 | 22,149 |
| Stock, 8 dates | 18.6 | 99.2 | 51.8 | 19,788 |
| Stock, 9 dates | 32.0 | 87.2 | 98.7 | 35,475 |
| Combined, 1 date | 66.9 | 118.4 | 78.5 | 79,459 |
| Combined, 8 dates | 37.1 | 80.1 | 78.1 | 82,267 |
| Combined, 9 dates | 193.7 | 354.0 | 330.6 | 172,641 |

Percentiles describe batch means. Node process CPU includes runtime threads.
A separate pass sums V8 `allocated` counters between forced collection
boundaries, including loop overhead. The totals include transient objects. Retained heap
is a separate measurement. Runtime optimization, GC and scheduling can reorder close
results. These timings do not rank single-date and eight-date access.

### Browser input and local interaction

[Input records](krpc/hybrid-input.csv) use the
[same trial](../../research/krpc/direct/fixture/hybrid-input.mjs) for
both protocols, 1280 × 900 and 390 × 844 CSS pixel viewports, 50 eligible
Duna orbiters, first craft explicitly selected, advancing 1×. No other
workload ran in parallel. Each two-second disconnected and connected-idle
window had **zero** RPCs after setup. Per viewport and protocol, the order
was Normal stationary, Normal moving, Reduced moving, Reduced stationary.
One warmup, then four measured coherent reads at the usual cadence.
The old page measured the whole system (161 calls/read), the new page
measured three bodies with the craft (37) and selected the System view.
Reduced disables drawing. Compare movement within the same strategy
and rendering setting. The two strategies differ in both scope and UI.

Headless Chromium ran hybrid first, then the archive. Headless Firefox
ESR 153.8.0 ran the archive first. On this host the Playwright Firefox
download was unavailable. The measured Firefox driver used Puppeteer
Core 26.3.0 via loopback WebDriver BiDi and a temporary profile, calling
the same exported `inputApp` and `inputTrial` with `page.select`.
The reproduction commands use Playwright's Firefox build by default.
No Firefox driver dependency is added. Browser automation generates
movement at most once per 25 ms plus driver overhead. Only aggregate
counts are recorded. There was no monitoring of real input.

| Engine and rendering | Input | Accepted / 16, old → new | Median worker ms, old → new | Median p95 frame interval ms, old → new |
| --- | --- | --- | ---: | ---: |
| Chromium Normal | Still | 9 → 16 | 250 → 50 | 17.9 → 18.5 |
| Chromium Normal | Moving | 9 → 16 | 248 → 61 | 18.1 → 18.9 |
| Chromium Reduced | Still | 10 → 16 | 197 → 58 | 17.9 → 18.3 |
| Chromium Reduced | Moving | 12 → 16 | 188 → 46 | 17.8 → 18.2 |
| Firefox Normal | Still | 7 → 16 | 270 → 83 | 18.0 → 18.5 |
| Firefox Normal | Moving | 9 → 16 | 234 → 55 | 18.0 → 18.5 |
| Firefox Reduced | Still | 10 → 16 | 188 → 41 | 18.0 → 18.0 |
| Firefox Reduced | Moving | 10 → 16 | 220 → 54 | 18.5 → 18.0 |

Worker times are medians of cell medians. Each engine passed 32/32
hybrid reads at each viewport. Old Chromium passed 18/32 desktop and
22/32 compact. Old Firefox passed 19/32 and 17/32. All losses were skew.
Moving raised median Chromium process CPU per hybrid run from 710 to
835 ms Normal and 540 to 660 ms Reduced. Firefox process CPU and heap
were unavailable in this driver. Frame timestamps include scheduling
and do not isolate compositor paint. No evidence here settles the
[Windows 100× finding](PR14_DIRECT_KRPC_PROVIDER.md#windows-interaction-series-aj).

In eight additional hybrid trials, each performed twelve rapid
Path/System switches, manual date changes and fit actions, then one
chart with 560–562 local samples. Body-motion calls stayed at zero.
Median handler times per trial ranged from 1.4–4.2 ms for switching,
1.7–5.6 ms for scrubbing and 1.1–5.7 ms for fit. Graph completion took
479–607 ms in Chromium and 266–326 ms in Firefox, including yields.
The synchronous burst could stall the page. Maximum frame intervals
were 251.3 and 183 ms respectively. The 1× telemetry result does not
imply smooth continuous editing.

The paired records use the original hybrid implementation cited above.
Subsequent checks tightened handling of expired payloads and rejected
messages. Firefox also warned about interrupted shutdown scripts as
the driver closed disconnected tabs. A repeat with explicit DOM and
worker closure checks passed 64/64 reads in each engine and still
showed Firefox warnings on entering shutdown. The final change releases
the page event listeners at disconnect. See the [local verification
record](PR14_DIRECT_KRPC_PROVIDER.md#local-verification-and-production-impact)
for the follow-up. Neither the timed intervals nor their acceptance
criteria changed. Repeats are excluded from the paired data.

### Matched method

The [runner](../../research/krpc/direct/fixture/paired.mjs) verifies every
tracked source under `src` and `research/krpc` in the archive against the
reviewed tree. Both pages use the same synthetic DLL and immutable service
data, pinned SDKs, browser, protocol, selection, inventory and clock regime.
One active browser workload and one server at a time. P2 runs baseline
first and P3 runs hybrid first in each group. Linux x64, Xeon Platinum
8573C reported by the host, two CPU quota, 8 GiB cgroup, Node 24.22.3,
.NET SDK 10.0.405, headless Chromium 156.0.8078.79 on Debian 13,
1280 × 900. Server sleep 16 ms. Time is frozen or quantized in 20 ms
wall steps with the specified multiplier. Each update uses one game time.
These are released cores with a synthetic service and an independent
bisection solver. They do not simulate Unity frame cost, KSP performance
or mod interactions. See the [five-date numerical control](PR14_KRPC_SYSTEMS.md#independent-vector-comparison).

- [Runs](krpc/hybrid-runs.csv) give the requested workload and actual mode,
  B bodies, n eligible, s selected, t tracked and the maximum requested
  body scope of the primary. `wire` counts RPCs executed on the released
  server core. `bodyCalls` counts just position and velocity on bodies.
  Rates divide the total by measured click-to-stop wall time, including
  automation overhead. The counter is read after a 120 ms drain grace.
  Stop can leave extra work outside completed-bracket budgets.
- [Channels](krpc/hybrid-channels.csv) give counts, rejection causes,
  latency, age at fresh delivery, maximum span in game seconds, inter-completion
  interval, peak concurrency and elapsed / unavailable time in ms.
  `age` is p95. `calls` is the mean per completed bracket. The new
  summaries also record requested and actual totals, coverage and separate
  maxima for accepted residuals and limits in m and m/s. Zero limits
  indicate no residual evidence. Empty fields denote unavailable values.
- The [phase table](krpc/hybrid-phases.csv) joins by run and channel.
  Times are monotonic milliseconds. Several phases overlap and must never
  be summed. Envelope decode is nested in RPC wall time. Dispatch and
  delivery include message transfer and queueing. DOM time excludes the
  summary panel and paint. `modelMs` is accumulated local evaluation time
  excluding canvas drawing. Frame intervals come from requestAnimationFrame
  and include stalls. Browser CPU is summed over surviving Chromium processes.
  Core CPU uses Linux process ticks. RSS is in KiB. Heap snapshots are
  point samples of the page's used JS bytes without forced garbage collection.
  Differences include collection and are not allocation totals.
- [Discovery](krpc/hybrid-discovery.csv) includes one-time setup for each
  test. Connect duration includes synthetic approval. Inventory and the
  additional owner-side model construction time are separate. A missing
  time on rejection is intentional.
- A zero in the seconds column means one warmup followed by four measured
  completions with the ordinary one-second primary delay after completion.
  Run totals include warmup. Channel summaries exclude it. Timed runs use
  every completion and the requested delay after background work. Delay
  is irrelevant without tracking. No accepted sample extends a clock or
  vector beyond three seconds from request start.

### Repeat the hybrid comparison

Use Linux with Node 24, Python 3, Chromium, Firefox, the repository test
dependencies and the [released-core setup](PR14_DIRECT_KRPC_PROVIDER.md#released-core-fixture).
Build both fixtures and generate their catalog first. Keep other local
servers and KSP closed. From the repository root, use a temporary archive
so the checkout stays on the feature branch. This example installs from
the same pinned files. The measurement archive reused the matching local
dependency installations. Scripts with browser controls start their own
synthetic servers. Run sequentially.

```bash
set -euo pipefail
d=$(mktemp -d)
mkdir "$d/baseline"
git archive 22d236dedee981239f9fc9de2182bcc7f4b45266 src research/krpc | tar -xf - -C "$d/baseline"
(cd "$d/baseline/research/krpc" && npm ci --ignore-scripts)
cd research/krpc
node direct/fixture/hybrid.mjs
node direct/fixture/accuracy.mjs > "$d/geometry.jsonl"
for group in body fleet mixed sustained discovery warp; do
  node direct/fixture/paired.mjs "$d/baseline" "$group" > "$d/$group.jsonl"
done
node direct/fixture/hybrid-input.mjs > "$d/chromium.jsonl"
node direct/fixture/hybrid-input.mjs --baseline="$d/baseline" > "$d/chromium-base.jsonl"
node direct/fixture/hybrid-input.mjs --firefox --baseline="$d/baseline" > "$d/firefox.jsonl"
node direct/fixture/hybrid-input.mjs --firefox >> "$d/firefox.jsonl"
python3 direct/fixture/report.py "$d" "$d/output"
node direct/fixture/model-cost.mjs > "$d/output/hybrid-model.csv"
```

[Summary checks](../../research/krpc/direct/fixture/report.py) expect
complete groups, separate controls and the two protocols. Use
`--paired-only` after the output directory to omit the browser input series.
The model cost test uses a separate Node process with the current V8
GC trace format for allocation estimates. Keep traces local. Only the
synthetic aggregate fields belong in the repository.

## Earlier combined-system series

Both released cores
reached the target's 65-body inventory with 30 and 50 simulated craft
(1,028 and 1,148 RPCs). When the clock was frozen, the combined runs
accepted all 458 measured channel reads. With a [clock advancing at
1×](#what-changes-when-the-clock-advances) and the same 16 ms server
sleep, the revised schedule accepted 48/62 one-craft primary reads and
**0/57 ten-craft primary reads**. The spatial uncertainty limit can
withhold a frame even below a one-second span. Inventory success alone
cannot establish a usable group size.

The [staged 1× comparison](PR14_DIRECT_KRPC_PROVIDER.md#disposable-game-performance-progression)
was the original plan for following up these synthetic results.
Use the [quantized clock and stall tests](#advancing-time-and-independent-frame-controls)
to interpret warp results separately. The [browser comparison](#interaction-and-rendering)
found high rejection rates even when stationary at 100× in both engines.
The [historical Stock screen](#historical-stock-baseline) uses different
workloads and cadence.

### Previous synthetic comparison

The throughput tests used headless Chromium 156.0.8078.79 on Debian 13, Node
24.22.3 and .NET 10.0.405. The CPU was an Intel Xeon Platinum 8573C with
a two-core quota on a shared host. **P2** uses the released 0.8.0 core and
official client. **P3** uses 0.9.0. Both use a synthetic SpaceCenter service
and fixed loopback endpoints. No KSP, Unity, real save, human authorization
delay or FPS measurement was involved. These are screening samples,
unsuitable for setting real-game limits.

- **Starting Stock** uses the isolated provider and page from
  [`4db8be8`](https://github.com/AntonioToni/ksp-deltav/commit/4db8be8f4767f927a196788b446afc7cbb86f2dd)
  in a separate archive with the same dependencies, generated Stock bodies,
  simulator and [screening script](../../research/krpc/direct/fixture/benchmark.mjs).
  The earlier provider deliberately cannot discover the combined profile.
  That comparison cell is unavailable.
- Both revised screens use
  [`830ff9b`](https://github.com/AntonioToni/ksp-deltav/commit/830ff9ba1e24469e244334328bb30ca29253c109).
  **Revised Stock** still verifies 17 bodies. **Combined 0.1×** is the
  [65-body reference](PR14_KRPC_SYSTEMS.md) with OPM, Kcalbeloh,
  RealisticStarSize and both wormholes. Only Kcalbeloh's semimajor axis
  about Sun changes with DistanceFactor.
- For each system the fixed order is 3, 30, 50, 200, 1,000 and 1,001
  discovered craft, P2 before P3. Start a fresh core per pair of size
  and protocol. Discard one connection and record three more. Reuse
  the final inventory for the workload screen. UT is frozen at −0.25 s
  and the server sleeps 16 ms between updates. Advancing clocks are
  tested separately below.
- At 3, 30 and 50 exercise UT, bodies, detailed 1/3/5/10, coherent 1/3/10,
  background 10/25/all eligible up to 50 and mixed 1/5/10 plus all tracked.
  Omit groups larger than the inventory. With 200 use UT, bodies, 10 detailed,
  10 coherent, 50 tracked and mixed 10+50. The 1,000 and 1,001 cases are
  inventory boundaries only. No craft were added to meet a group size.
- Wait **1 s after primary completion and 2 s after background completion**.
  One scheduler serves both. Discard one warm-up per active channel, then
  measure four completions on the slower channel. A mixed run can complete
  more than four primary reads. Mixed rows are two views of one run, so
  wall and CPU time appear only on the primary row. The displayed interval
  is the mean between measured completions. No latency or span threshold
  is relaxed. There is no retry of rejected samples.
- **Latency** is worker elapsed time. **Age** starts at page request and
  includes dispatch and return. Latency and age triples below are median /
  nearest-rank p95 / max in ms. With only four samples, p95 equals max.
  Age is unavailable if no reading was fresh. **Gap** is the accumulated
  time without fresh data in a channel, including expiration between
  completions. A gap does not necessarily mean a rejected read. A blank
  CSV cell indicates an unavailable measurement or an inapplicable field.

Reproduce with the [local commands](PR14_DIRECT_KRPC_PROVIDER.md#released-core-fixture).
The [discovery data](krpc/discovery.csv) include min, median and max total
and inventory time, RPCs, peak and memory snapshots. The
[throughput data](krpc/throughput.csv) include every measured workload,
channel, read count, acceptance, rejection by cause, median/p95/max
latency and age, maximum measured UT span, interval, calls, concurrency,
wall and CPU time, and gaps. [Phase timings](krpc/throughput-phases.csv)
are available for the instrumented provider. The starting revision did
not expose maximum age, discovery peak or per-phase breakdowns.

### Frozen-clock results

| Case | Accepted / measured | Peak | Largest gap total in one cell (s) | Cells with a gap |
| --- | ---: | ---: | ---: | ---: |
| Starting Stock P2 | 232/232 | 16 | 0.30 | 3 |
| Starting Stock P3 | 234/234 | 16 | 0.69 | 4 |
| Revised Stock P2 | 236/236 | 16 | 0.15 | 2 |
| Revised Stock P3 | 234/234 | 16 | 0.00 | 0 |
| Combined 0.1× P2 | 229/229 | 16 | 0.02 | 1 |
| Combined 0.1× P3 | 229/229 | 16 | 0.00 | 0 |

All **1,394** completions had zero measured UT span. No channel lost
a read to skew, budget, timeout or expiry. The different totals reflect
the number of primary completions during mixed runs. All ten cells with
freshness gaps were mixed background channels. For example, the revised
combined P2 run at 50 craft had 21.2 ms without fresh markers, even
though it accepted every batch.

### Discovery

Median inventory / total milliseconds after the warm-up. V is the
number of eligible vessels. Both releases reached 1,000 in each of
the three cases and refused 1,001 without publishing a partial inventory.
At 1,000 the combined profile deferred situation and used 5,848 calls.
See the [budget and cutoff](PR14_DIRECT_KRPC_PROVIDER.md#observation-policy).

| System | V | RPCs | P2 inventory / total | P3 inventory / total |
| --- | ---: | ---: | ---: | ---: |
| Starting Stock | 3 | 225 | 271.6 / 414.0 | 353.4 / 464.5 |
| Starting Stock | 30 | 387 | 607.6 / 818.6 | 612.1 / 728.5 |
| Starting Stock | 50 | 507 | 755.2 / 896.2 | 800.0 / 905.1 |
| Starting Stock | 200 | 1,407 | 2,323.0 / 2,451.9 | 2,374.7 / 2,485.6 |
| Starting Stock | 1,000 | 6,207 | 10,619.1 / 10,763.7 | 10,422.8 / 10,550.0 |
| Revised Stock | 3 | 225 | 299.9 / 499.3 | 330.4 / 469.9 |
| Revised Stock | 30 | 387 | 486.5 / 638.1 | 498.8 / 620.8 |
| Revised Stock | 50 | 507 | 655.3 / 786.2 | 708.1 / 831.7 |
| Revised Stock | 200 | 1,407 | 1,640.1 / 1,782.1 | 1,660.1 / 1,781.5 |
| Revised Stock | 1,000 | 6,207 | 6,966.1 / 7,110.0 | 6,820.3 / 6,952.1 |
| Combined 0.1× | 3 | 866 | 914.7 / 1,169.9 | 982.1 / 1,095.6 |
| Combined 0.1× | 30 | 1,028 | 1,227.7 / 1,363.8 | 1,160.0 / 1,287.8 |
| Combined 0.1× | 50 | 1,148 | 1,235.5 / 1,397.9 | 1,356.9 / 1,477.3 |
| Combined 0.1× | 200 | 2,048 | 2,293.9 / 2,431.4 | 2,246.8 / 2,364.7 |
| Combined 0.1× | 1,000 | 5,848 | 5,997.9 / 6,137.2 | 5,887.5 / 6,007.0 |

### First target at 30 and 50 craft

Selected rows from the 65-body fixture. Durations, age and mean interval
are in milliseconds. Primary and background results in each pair come
from the same mixed session. The linked CSV includes the smaller groups,
all P2 ages and both sets of intervals.

#### 30 eligible craft

| Workload | Calls | P2 latency | P3 latency | P3 age | P3 interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| UT | 7 | 18.7 / 32.7 / 32.7 | 25.3 / 52.6 / 52.6 | 26.2 / 53.2 / 53.2 | 1023 |
| Bodies | 142 | 174.9 / 220.1 / 220.1 | 158.1 / 253.4 / 253.4 | 159.1 / 256.2 / 256.2 | 1189 |
| Detailed 10 | 332 | 421.4 / 440.8 / 440.8 | 376.7 / 405.1 / 405.1 | 378.0 / 406.5 / 406.5 | 1374 |
| Coherent 1 | 161 | 128.9 / 195.5 / 195.5 | 240.1 / 243.2 / 243.2 | 242.1 / 244.6 / 244.6 | 1244 |
| Coherent 10 | 332 | 405.0 / 467.6 / 467.6 | 403.7 / 489.7 / 489.7 | 404.9 / 490.9 / 490.9 | 1435 |
| Background 30 | 134 | 185.0 / 232.0 / 232.0 | 93.1 / 136.6 / 136.6 | 93.8 / 137.5 / 137.5 | 2094 |
| Mixed 10+30 primary | 332 | 427.1 / 441.7 / 441.7 | 376.7 / 415.4 / 415.4 | 378.1 / 416.3 / 416.3 | 1399 |
| Mixed 10+30 background | 134 | 180.5 / 261.1 / 261.1 | 147.1 / 173.9 / 173.9 | 147.7 / 174.5 / 174.5 | 2156 |

#### 50 eligible craft

| Workload | Calls | P2 latency | P3 latency | P3 age | P3 interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| UT | 7 | 20.0 / 36.7 / 36.7 | 7.7 / 61.6 / 61.6 | 8.5 / 62.2 / 62.2 | 1012 |
| Bodies | 142 | 221.7 / 244.4 / 244.4 | 193.3 / 216.0 / 216.0 | 194.3 / 217.1 / 217.1 | 1204 |
| Detailed 10 | 332 | 395.2 / 484.0 / 484.0 | 417.7 / 481.2 / 481.2 | 419.2 / 482.2 / 482.2 | 1410 |
| Coherent 1 | 161 | 216.4 / 226.2 / 226.2 | 202.3 / 268.6 / 268.6 | 203.6 / 269.8 / 269.8 | 1223 |
| Coherent 10 | 332 | 286.3 / 444.9 / 444.9 | 369.2 / 439.3 / 439.3 | 370.1 / 440.9 / 440.9 | 1382 |
| Background 50 | 214 | 278.2 / 352.6 / 352.6 | 272.8 / 358.6 / 358.6 | 273.7 / 359.6 / 359.6 | 2297 |
| Mixed 10+50 primary | 332 | 430.0 / 509.6 / 509.6 | 420.3 / 465.6 / 465.6 | 421.1 / 466.9 / 466.9 | 1520 |
| Mixed 10+50 background | 214 | 284.6 / 328.3 / 328.3 | 281.7 / 385.3 / 385.3 | 282.6 / 385.9 / 385.9 | 2280 |

### Changes at matched loads

Median worker milliseconds for the same workload with the starting
Stock provider, revised Stock provider and revised combined provider,
in that order. The combined profile adds 96 body calls to each spatial
primary read. UT and background budgets are unchanged.

| V · workload | P2 starting / revised / combined | P3 starting / revised / combined |
| --- | ---: | ---: |
| 3 · Coherent 1 | 90.9 / 53.7 / 278.4 | 101.0 / 41.7 / 271.4 |
| 30 · Detailed 10 | 456.9 / 288.5 / 421.4 | 559.2 / 317.0 / 376.7 |
| 30 · Background 30 | 244.9 / 104.3 / 185.0 | 185.9 / 120.3 / 93.1 |
| 50 · Coherent 10 | 414.3 / 327.7 / 286.3 | 463.3 / 320.1 / 369.2 |
| 50 · Background 50 | 337.0 / 273.7 / 278.2 | 344.9 / 290.1 / 272.8 |
| 50 · Mixed 10+50 primary | 484.3 / 327.7 / 430.0 | 402.3 / 327.3 / 420.3 |
| 50 · Mixed 10+50 background | 359.9 / 346.5 / 284.6 | 426.9 / 312.6 / 281.7 |
| 200 · Detailed 10 | 420.3 / 292.8 / 402.4 | 439.7 / 376.1 / 379.5 |
| 200 · Coherent 10 | 474.6 / 352.4 / 449.1 | 445.1 / 301.8 / 393.4 |
| 200 · Background 50 | 350.9 / 306.6 / 265.5 | 377.2 / 331.1 / 265.3 |

Revised Stock had a lower median in 54 of 56 matched primary workloads
with selected vessels and in all 18 with ten selected. Across those 18
the median of workload medians was about 451 ms for starting Stock,
303 ms for revised Stock and 403 ms for the combined system. Background
(including mixed) improved in 25 of 32 comparisons. UT alone improved
in four of eight. Each pair uses the same protocol, inventory size,
mode, channel and selection.

At 50 craft, a coherent group of ten used 236 calls in Stock and 332 in
the combined system. In that combined P3 run the median time spent on
identity checks was 149.5 ms and on body motion 149.4 ms. Median wire
guard decoding, page delivery and DOM work were 2.1, 0.6 and 0.5 ms.
The phase clocks include overlapping or nested work and cannot be summed.
These observations favor overlapping independent RPCs. The short runs,
fixed order and shared host do not establish an absolute gain or a
consistently faster protocol.

### Resource samples

At 50 discovered craft the CPU and wall columns cover one mixed run
with ten selected and 50 tracked, including warm-up. Chromium CPU
sums deltas across browser processes present at both boundaries via CDP.
Core CPU is Linux user plus system time from the simulator process.
Heap and resident memory are snapshots before the observation screen,
after all workloads and after disconnect. Page heap follows a forced
collection and excludes the worker. Core RSS includes the .NET runtime.
These samples cannot establish a leak, Unity memory use or game FPS.

| 50 craft | Wall s | Browser CPU ms | Core CPU ms | Page heap MiB | Core RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Starting Stock P2 | 10.89 | 2950 | 590 | 1.99 / 2.72 / 2.68 | 198.3 / 198.4 / 198.4 |
| Starting Stock P3 | 11.41 | 2210 | 530 | 1.99 / 2.72 / 2.68 | 162.5 / 200.0 / 200.3 |
| Revised Stock P2 | 11.48 | 2550 | 460 | 2.02 / 2.78 / 2.74 | 198.6 / 198.6 / 198.6 |
| Revised Stock P3 | 10.21 | 2210 | 400 | 2.02 / 2.80 / 2.75 | 162.5 / 200.9 / 200.9 |
| Combined 0.1× P2 | 10.44 | 2600 | 390 | 2.04 / 2.80 / 2.73 | 200.5 / 201.5 / 201.5 |
| Combined 0.1× P3 | 10.12 | 2280 | 420 | 2.03 / 2.80 / 2.73 | 178.4 / 200.9 / 200.9 |

### What changes when the clock advances

Using the maintainer's earlier estimate of 30–50 craft, the
[advancing comparison](krpc/advancing.csv) repeats the combined screen
at 1× with the **same 16 ms server sleep** as the frozen screen. The
clock steps in 0.02 s increments, all bodies advance, and the first
selected vessel circles Efil. The 1 ms fixture used for the warp
experiment below is a separate workload. Neither update loop models
Unity frame times.

Two schedules use the same calls, group sizes, clock, identity and frame
checks. In [`separate`](https://github.com/AntonioToni/ksp-deltav/commit/3ae87dbd72714170f1f7689aa901c672dc9b0cc0), body motion and vessel calls run in consecutive
groups. In [`shared`](https://github.com/AntonioToni/ksp-deltav/commit/830ff9ba1e24469e244334328bb30ca29253c109), independent position/velocity pairs take available
slots during the initial identity and vessel reads. A wave must complete
before the next one starts. Check the root before reading any vessel
motion and repeat selection checks after the motions. For one selected
craft the instrumented [dispatch test](../../research/krpc/direct/flight.test.mjs)
counts 18 successive waves in place of 21. Both issue exactly 161 RPCs
and stay at or below 16 outstanding. Identity, body and vessel timings
now overlap. No results cross a UT bracket.

The [spatial rule](PR14_DIRECT_KRPC_PROVIDER.md#conversion-and-uncertainty)
can reject a reading at 1× even with a span well below 1 s. For example,
the speed bound near Onrefni can consume the whole 50 km allowance in
less than 0.24 game seconds. The table uses **accepted / measured**,
and the CSV retains per-mode brackets, gaps, timing and rejection causes.
Read the paired numbers as two small samples on a shared host.

| V · workload | P2 separate → shared | P3 separate → shared | Shared max span P2 / P3 (s) |
| --- | ---: | ---: | ---: |
| 30 · Bodies | 4/4 → 4/4 | 4/4 → 4/4 | 0.16 / 0.20 |
| 30 · Coherent 1 | 2/4 → 3/4 | 1/4 → 2/4 | 0.28 / 0.24 |
| 30 · Coherent 3 | 1/4 → 2/4 | 2/4 → 3/4 | 0.26 / 0.24 |
| 30 · Coherent 10 | 0/4 → 0/4 | 0/4 → 0/4 | 0.44 / 0.42 |
| 30 · Mixed 10+30 primary | 0/6 → 0/6 | 0/6 → 0/6 | 0.42 / 0.46 |
| 30 · Mixed 10+30 background | 4/4 → 4/4 | 4/4 → 4/4 | 0.20 / 0.20 |
| 50 · Bodies | 4/4 → 4/4 | 4/4 → 3/4 | 0.20 / 0.24 |
| 50 · Coherent 1 | 2/4 → 2/4 | 3/4 → 4/4 | 0.26 / 0.22 |
| 50 · Coherent 3 | 0/4 → 1/4 | 0/4 → 3/4 | 0.30 / 0.26 |
| 50 · Coherent 10 | 0/4 → 0/4 | 0/4 → 0/4 | 0.48 / 0.44 |
| 50 · Mixed 10+50 primary | 0/6 → 0/7 | 0/6 → 0/6 | 0.50 / 0.42 |
| 50 · Mixed 10+50 background | 4/4 → 4/4 | 4/4 → 4/4 | 0.32 / 0.34 |

**Outcome.** The one-craft groups accepted 34/61 with separate calls
and 48/62 with shared slots. Across the 12 one-craft cells per schedule
(two inventory sizes, two protocols and detailed, coherent or mixed
primary), the median of cell medians moved from 232.9 to 217.6 ms.
Three-craft groups accepted 5/32 then 17/32, five-craft groups 2/41
then 3/44. Ten-craft groups accepted **0/56 then 0/57**. The first
30-craft detailed P2 cell dropped from 4/4 to 2/4 at group size one.
The body-only control fell from 16/16 to 15/16. UT accepted 16/16
and background 96/96 for each schedule. Background lacks the body
and local-frame residual checks and cannot replace a coherent group.

| Schedule | P2 accepted / measured | P3 accepted / measured | Skew | Budget / timeout / expired |
| --- | ---: | ---: | ---: | ---: |
| Separate | 85/160 | 84/158 | 149 | 0 / 0 / 0 |
| Shared | 95/163 | 100/160 | 128 | 0 / 0 / 0 |

All 277 rejections occurred with a measured span below one second.
The independent spatial limits remained in force. The smaller number
of sequential waits helps some groups, but the design still cannot
guarantee fresh ten-craft results. Faster mixed work can finish an
additional primary read before the fourth background completion.
Run order and host load are confounders. The comparison justifies
keeping the more compact schedule without increasing any limit.

**Why ten is difficult.** Of 332 calls, four flight guards are
outside the bracket, one pause read overlaps the opening clock and
two calls read UT. That leaves **325 RPCs between clock reads**
(130 body motions, 190 craft calls and five frame guards). Even
with all 16 slots filled, this work requires at least 21 groups of
calls. At 1× the spatial limit above permits at most 11 advances of
the 20 ms clock. More than one group must fit into some clock steps
to pass. The server can process several calls per update, so neither
the sleep interval nor the number of groups predicts the bracket.
Always use the measured start and end times.

The original trial plan used inventory, idle, UT and body controls before
one vessel at 1×, with a 2 s background delay. For any targeted repeat,
check span, reduce the group or compare a paused control if available and
stop escalation if withholding persists. A gap between accepted reads
can occur if an interval outlives the previous sample.

### Advancing time and independent frame controls

The [moving fixture](../../research/krpc/direct/fixture/Program.cs) uses
a monotonic stopwatch. Every elapsed 20 ms step advances UT by 0.02,
0.10 or 2 game seconds, with a 1 ms core sleep. The individual kRPC
clock values bracket each group. Latency is never multiplied by warp
to decide if a sample passes. The limit stays at one game second, with
the separate spatial checks still active. At 100× even one tick can
invalidate a bracket. A short read can straddle a tick and a longer
one can fall inside it.

The [script](../../research/krpc/direct/fixture/time.mjs) selects one
of three simulated craft. In Stock the moving craft is in a 300 km
radius orbit around Mun. In the combined graph it follows a 30° circle
at 550 km from Efil's centre, 100 km above the reference radius and
above its 72 km atmosphere. From the release GM of 1.4264336307375 ×
10¹² m³/s² its speed is 1,610.440 m/s. The fixture returns local vectors
directly and translates the root-frame motion separately. Both distance
factors must retain the local altitude, speed, inclination and changing
position. Reversing the sign of the root-relative contribution from the
local normal velocity must invalidate the session, even though its local
speed magnitude is unchanged. The check is independent of the planner's
position and velocity functions. It cannot establish the real kRPC axes.

The [quantized results](krpc/quantized.csv) separate short screens from
forced faults. On the fourth UT request of a separate 100× run the server
holds the closing read for 60 ms and returns to 1×. The page must show
withholding and clear all previous vectors while connected. The next
fresh read clears the warning without erasing rejection counts. A
separate UT reversal must end the session with no remaining clock,
orbits or inventory.

Each screen below discards a warm-up and uses four measured completions.
Latency is median / nearest-rank p95 / max in ms. Both Stock versions
accepted all 1× and 5× readings and withheld all four at 100×. Both
combined profiles accepted all four at 1× on this faster update loop.
These short controls illustrate the effect of update cadence. They
cannot set a safe warp factor.

| System | Warp | Accepted / measured | Latency | Max span (s) | Gap (s) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock P3 | 1× | 4/4 | 43.9 / 53.1 / 53.1 | 0.04 | 0.00 |
| Stock P3 | 5× | 4/4 | 38.9 / 47.5 / 47.5 | 0.2 | 0.00 |
| Stock P3 | 100× | 0/4 | 36.3 / 61.1 / 61.1 | 4 | 4.19 |
| Combined 0.1× P3 | 1× | 4/4 | 66.3 / 98.4 / 98.4 | 0.08 | 0.00 |
| Combined 1× P3 | 1× | 4/4 | 68.4 / 81.1 / 81.1 | 0.06 | 0.00 |
| Stock P2 | 1× | 4/4 | 31.1 / 38.8 / 38.8 | 0.04 | 0.00 |
| Stock P2 | 5× | 4/4 | 46.1 / 76.3 / 76.3 | 0.3 | 0.00 |
| Stock P2 | 100× | 0/4 | 35.7 / 48.4 / 48.4 | 4 | 4.17 |
| Combined 0.1× P2 | 1× | 4/4 | 64.5 / 97.6 / 97.6 | 0.1 | 0.00 |
| Combined 1× P2 | 1× | 4/4 | 64.3 / 93.4 / 93.4 | 0.08 | 0.00 |

On each core the injected stall run recorded two skew rejections,
one accepted recovery and a maximum bracket of 10 s. Both reversal
and velocity reflection ended the session. A separate deterministic
control advances the combined clock by 12 ticks on closing UT.
Both versions withheld the resulting 0.24 s reading after 161 calls,
cleared the clock and orbit panels, and showed the spatial warning
without disconnecting. These fault cases are excluded from throughput
and interaction totals.

### Interaction and rendering

The [input comparison](../../research/krpc/direct/fixture/interaction.mjs)
uses a foreground tab in a headless browser at 1,280 × 900. With three
synthetic Stock craft it selects one coherent Mun orbiter, 65 calls/read. Each new
protocol, engine and warp combination starts a fresh local core,
connects once, then discards a short warm-up run. The P3 sequence is
normal still, normal moving, reduced moving, reduced still. Each measured
condition lasts 60 s. The separate P2 cross-check reverses the order,
with one warm-up and four measured completions per condition. In both
series the scheduler waits a second after each completion. Partial
work at Stop is cancelled. Only completed readings count.

The synthetic server uses the same 1 ms sleep and quantized UT as the
warp controls. The [repository commands](PR14_DIRECT_KRPC_PROVIDER.md#released-core-fixture)
use Playwright for both engines where its browsers are available.
Here Chromium 156.0.8078.79 used Playwright, with a new browser per
warp and protocol. Firefox ESR 153.8.0 used Puppeteer Core 26.3.0
over WebDriver BiDi in a temporary profile with a fresh tab per pair.
The Firefox driver invoked the same exported test function, including
the check that the tab was visible. Chromium ran first. Differences in
automation, browser lifetime and machine load limit comparisons between
engines. The test did not simulate Edge, Windows or a KSP window.
The [startup controls](PR14_DIRECT_KRPC_PROVIDER.md#failures-retries-and-limits)
record the Firefox automation errors and blocked icon request separately.

The driver targets one generated move per 25 ms over the page, waiting
for each command to finish. It records only the total number of generated
moves. This says nothing about mouse report rates, physical input paths,
keyboard use, KSP focus or the Windows compositor. The page has no
input recorder. Reduced mode defers the benchmark display and hides
cards and vectors while leaving the live status, RPCs and validation
active. The [full results](krpc/interaction.csv) include call counts,
latency, freshness, gaps, rejection causes and phase distributions.
Timing subgroups overlap. See [timing definitions](PR14_DIRECT_KRPC_PROVIDER.md#observation-policy).

Each cell gives accepted / measured reads, then median / p95 / max
latency in milliseconds. The last two columns list stationary / moving.
Every completed read counts, including rejections. There are no retries.

| P3 workload | Still · accepted and latency | Moving · accepted and latency | Max span (s) | Gap (s) |
| --- | ---: | ---: | ---: | ---: |
| Chromium 1× normal | 59/59 · 25.5 / 56.5 / 78.9 | 59/59 · 25.3 / 40.0 / 47.5 | 0.06 / 0.04 | 0.04 / 0.04 |
| Chromium 1× reduced | 58/58 · 26.7 / 72.3 / 121.9 | 59/59 · 23.8 / 49.3 / 56.8 | 0.12 / 0.06 | 0.13 / 0.04 |
| Chromium 5× normal | 59/59 · 23.6 / 45.3 / 57.9 | 58/58 · 24.5 / 103.5 / 190.6 | 0.20 / 0.90 | 0.05 / 0.04 |
| Chromium 5× reduced | 59/59 · 23.3 / 38.9 / 109.1 | 59/59 · 21.9 / 32.5 / 41.2 | 0.40 / 0.20 | 0.03 / 0.05 |
| Chromium 100× normal | 9/59 · 25.0 / 54.2 / 57.5 | 9/58 · 30.4 / 74.2 / 82.8 | 6.00 / 6.00 | 51.60 / 50.76 |
| Chromium 100× reduced | 8/59 · 24.7 / 42.2 / 85.6 | 5/59 · 25.6 / 63.4 / 92.5 | 6.00 / 6.00 | 51.76 / 54.86 |
| Firefox 1× normal | 59/59 · 27.0 / 48.0 / 105.0 | 58/58 · 30.0 / 60.0 / 101.0 | 0.10 / 0.08 | 0.03 / 0.04 |
| Firefox 1× reduced | 58/58 · 28.0 / 67.0 / 88.0 | 58/58 · 32.0 / 87.0 / 108.0 | 0.06 / 0.08 | 0.03 / 0.05 |
| Firefox 5× normal | 59/59 · 29.0 / 52.0 / 72.0 | 58/58 · 28.0 / 70.0 / 120.0 | 0.30 / 0.60 | 0.04 / 0.03 |
| Firefox 5× reduced | 58/58 · 30.0 / 58.0 / 81.0 | 59/59 · 29.0 / 46.0 / 55.0 | 0.30 / 0.20 | 0.03 / 0.04 |
| Firefox 100× normal | 6/59 · 29.0 / 50.0 / 70.0 | 7/58 · 30.0 / 57.0 / 76.0 | 4.00 / 6.00 | 54.78 / 52.71 |
| Firefox 100× reduced | 7/59 · 27.0 / 49.0 / 100.0 | 4/58 · 30.0 / 55.0 / 116.0 | 6.00 / 6.00 | 53.70 / 55.88 |

**The Linux fixture did not reproduce the Windows interaction.** At
1× and 5× the two engines accepted all 937 P3 readings. At 100× the
stationary control was already poor. In normal rendering Chromium
accepted 9/59 still and 9/58 moving. Firefox accepted 6/59 and 7/58.
Across rendering modes at 100× the totals were 31/235 and 24/234.
Reduced rendering did not restore acceptance. All 414 P3 rejections
were skew. There were no budget, timeout or expiry rejections.
Observed mean completion intervals were 1,026–1,041 ms. Moving
conditions generated about 39.6–40.4 commands/s, counting automation
commands per 60 s trial, with no measurement of hardware report rate.

The short P2 reverse-order cross-check accepted 16/16 in each engine
at each of 1× and 5×. At 100× it accepted 3/16 in Chromium and 0/16
in Firefox. The 29 rejections were all skew. Every P2 and P3 workload
here peaked at 15 RPCs outstanding with the revised schedule. The
[maintainer's A–J series](PR14_DIRECT_KRPC_PROVIDER.md#windows-interaction-series-aj)
recorded 16 on the earlier schedule. Keep the two data sets separate.

#### Where the time went at 100×

Selected P3 p95 values in ms. Late is the scheduler's delay after a read
was due. Open and Close are the two UT RPCs. Identity checks include
vessel state. Decode is the guard's protobuf envelope work. Render covers
the reading's DOM update, excluding paint and the benchmark panel.
The CSV also includes the two flight guards, axes and residual checks.

| 100× P3 | Late | Dispatch | Open | Identity | Bodies | Vessels | Close | Decode | Delivery | Render |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Chromium normal still | 8.4 | 2.1 | 2.5 | 15.7 | 25.2 | 9.6 | 3.1 | 1.1 | 1.0 | 0.9 |
| Chromium normal moving | 2.0 | 1.5 | 3.7 | 22.5 | 30.0 | 12.4 | 3.1 | 1.4 | 2.2 | 0.8 |
| Chromium reduced still | 1.1 | 1.0 | 2.2 | 13.3 | 15.5 | 8.8 | 2.3 | 0.9 | 0.5 | 0.3 |
| Chromium reduced moving | 1.9 | 1.2 | 6.2 | 21.8 | 20.4 | 14.5 | 2.5 | 1.9 | 1.2 | 0.3 |
| Firefox normal still | 2.0 | 1.0 | 5.0 | 17.0 | 17.0 | 8.0 | 3.0 | 4.0 | 1.0 | 1.0 |
| Firefox normal moving | 3.0 | 3.0 | 4.0 | 25.0 | 19.0 | 10.0 | 3.0 | 3.0 | 1.0 | 1.0 |
| Firefox reduced still | 1.0 | 4.0 | 5.0 | 16.0 | 16.0 | 10.0 | 3.0 | 3.0 | 2.0 | 1.0 |
| Firefox reduced moving | 10.0 | 6.0 | 6.0 | 22.0 | 21.0 | 10.0 | 4.0 | 4.0 | 1.0 | 1.0 |

For example, the normal Firefox moving run had 25 ms p95 in vessel
identity and 19 ms in body motion. Delivery and the reading DOM update
were each 1 ms p95. The Firefox timings have coarse precision. The
smaller DOM cost in reduced Chromium (0.3 ms p95 moving) coexisted
with 54.86 s without fresh data. Startup, scheduling and the phase of
the discrete clock can all affect which update a bracket straddles.
Neither wall latency nor a shorter DOM update implies a valid bracket.

A and C in the Windows series went from 56/59 to 1/58 with movement
over Firefox. D and E also differed with KSP focused. Here, all eight
100× P3 cells spent more than 50 of 60 seconds without fresh data.
That leaves little room to detect a further drop. These screens cannot
attribute the Windows result to a particular browser, input device or
RPC implementation. Keep the rejection visible, return to 1× and use
the [instrumented Windows retest](PR14_DIRECT_KRPC_PROVIDER.md#disposable-game-performance-progression)
to compare the same vessel, camera, focus and load.

## Historical Stock baseline

**Synthetic Stock service only.** Both clients completed the matrix. Protocol 2 accepted 466 measured reads and protocol 3 accepted 465. Neither had rejections, timeouts or incomplete groups. One extra primary read finished in the last protocol 2 mixed run. Peak concurrency was 16. All UT spans were zero. There is no consistent speedup across modes. In particular, ten detailed reads per version at group size ten gave similar medians, with a higher p95 on 0.9.0. The differences cannot isolate a compiler effect or predict FPS.

The [historical runner](https://github.com/AntonioToni/ksp-deltav/blob/4db8be8f4767f927a196788b446afc7cbb86f2dd/research/krpc/direct/fixture/benchmark.mjs) used the same worker logic at `23df543`, generated synthetic model, .NET 10.0.405, Node 24.22.3 and headless Chromium 156.0.8078.79 on Debian 13, Intel Xeon Platinum 8573C with a two-core quota. The only server libraries came from the corresponding verified releases. Subsequent metadata and worker teardown checks were exercised on both cores separately. The table retains the original measured run. The simulator sleeps 16 ms between updates. The fixed UT is −0.25 s. Protocol 3 wraps object IDs in messages and uses length-prefixed service bytes with explicit class members. The synthetic service response value was 32,953 bytes versus 28,164 in protocol 2. Procedure counts are identical for the same read. Processing times include transport and serialization.

For the historical order after [setup](PR14_DIRECT_KRPC_PROVIDER.md#released-core-fixture), use `node direct/fixture/benchmark.mjs 200 1 50 500 1000 1001` from `research/krpc` without `--screen`. The 0.8.0 core ran first within each pair. The host was shared and the order fixed. These short sequential runs give descriptive comparisons only.

### Discovery

Median milliseconds from three explicit connections after one discarded warm-up per inventory and release. Total spans the worker's connect through discovery, including the simulator's approval and status verification. Inventory covers the Stock graph and eligible craft inside that operation. Calls count the entire discovery. Both versions rejected 1,001 craft without publishing any rows.

| Vessels | Calls | 0.8 total | 0.8 inventory | 0.9 total | 0.9 inventory |
| --- | --- | --- | --- | --- | --- |
| 1 | 213 | 441.7 | 268.2 | 409.7 | 302.9 |
| 50 | 507 | 947.2 | 774.7 | 928.3 | 810.2 |
| 200 | 1407 | 2416.1 | 2262.3 | 2455.7 | 2337.9 |
| 500 | 3207 | 5507.2 | 5352.7 | 5454.6 | 5358.3 |
| 1,000 | 6207 | 10509.4 | 10325.6 | 10444.7 | 10323.2 |

### Observation groups

Each cell pairs **0.8.0 / 0.9.0**. Times are milliseconds. Latency spans the worker read and checks. Age includes the trip from request start through delivery. Interval is mean completion spacing. RPC/s is mean calls per read divided by mean completion spacing in seconds, including waits. Percentiles use nearest rank. Per-channel gap time measures milliseconds without a fresh observation after warm-up through stop, including expiry during an in-flight batch. Every batch has a 2.5 s soft limit, a 6 s hard timeout and a 3 s request-age expiry.

The burst rows discard one warm-up then take ten reads with 100 ms after completion. Larger groups are fixture-only stress cases. With 50 detailed vessels, both versions spent over six seconds without fresh results despite accepting every read. The previous observation can expire during the next request.


#### 200 discovered

| Group | Reads | RPCs | Median | p95 | Age median | Age p95 | Interval | RPC/s | Gap ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clock | 10 / 10 | 7 | 18.4 / 17.4 | 54.0 / 35.7 | 18.9 / 18.0 | 54.7 / 36.6 | 128.0 / 122.1 | 54.7 / 57.3 | 0.0 / 0.0 |
| bodies | 10 / 10 | 46 | 44.4 / 86.8 | 68.6 / 163.5 | 45.2 / 87.6 | 69.2 / 164.3 | 149.4 / 201.4 | 307.9 / 228.4 | 0.0 / 0.0 |
| detailed 1 | 10 / 10 | 65 | 157.8 / 176.8 | 210.2 / 217.0 | 158.5 / 177.7 | 211.0 / 219.7 | 259.7 / 286.4 | 250.3 / 227.0 | 0.0 / 0.0 |
| detailed 3 | 10 / 10 | 103 | 195.7 / 207.5 | 282.7 / 250.2 | 196.3 / 208.2 | 283.6 / 251.0 | 300.4 / 303.9 | 342.8 / 338.9 | 0.0 / 0.0 |
| detailed 5 | 10 / 10 | 141 | 255.4 / 249.0 | 412.1 / 302.0 | 256.4 / 250.4 | 413.0 / 305.7 | 379.0 / 355.5 | 372.1 / 396.7 | 0.0 / 0.0 |
| detailed 10 | 10 / 10 | 236 | 441.1 / 444.0 | 501.4 / 565.8 | 442.4 / 445.1 | 502.1 / 566.5 | 549.3 / 544.0 | 429.6 / 433.8 | 0.0 / 0.0 |
| detailed 25 | 10 / 10 | 521 | 918.6 / 926.2 | 1043.3 / 1077.5 | 919.9 / 926.9 | 1044.3 / 1078.7 | 1040.6 / 1053.3 | 500.7 / 494.6 | 0.0 / 0.0 |
| detailed 50 | 10 / 10 | 996 | 1767.1 / 1719.8 | 1844.2 / 1926.7 | 1768.4 / 1721.4 | 1845.2 / 1928.0 | 1855.0 / 1844.4 | 536.9 / 540.0 | 6181.3 / 6115.4 |
| analysis 1 | 10 / 10 | 65 | 124.8 / 175.3 | 179.6 / 181.6 | 125.4 / 176.3 | 180.6 / 182.4 | 236.5 / 266.7 | 274.9 / 243.7 | 0.0 / 0.0 |
| analysis 3 | 10 / 10 | 103 | 179.8 / 195.5 | 252.9 / 229.8 | 180.7 / 197.1 | 253.5 / 231.2 | 302.9 / 298.7 | 340.0 / 344.9 | 0.0 / 0.0 |
| analysis 5 | 10 / 10 | 141 | 236.9 / 236.0 | 339.4 / 354.9 | 237.7 / 236.7 | 340.8 / 356.0 | 350.2 / 344.9 | 402.6 / 408.8 | 0.0 / 0.0 |
| analysis 10 | 10 / 10 | 236 | 441.7 / 398.1 | 545.0 / 441.7 | 442.8 / 399.3 | 546.2 / 443.6 | 571.3 / 512.5 | 413.1 / 460.5 | 0.0 / 0.0 |
| analysis 25 | 10 / 10 | 521 | 1009.1 / 903.6 | 1080.6 / 971.7 | 1010.3 / 904.5 | 1082.0 / 973.0 | 1097.0 / 1017.6 | 474.9 / 512.0 | 0.0 / 0.0 |
| background 1 | 10 / 10 | 18 | 69.4 / 39.0 | 112.9 / 56.0 | 70.3 / 39.4 | 113.9 / 56.4 | 169.3 / 138.1 | 106.3 / 130.3 | 0.0 / 0.0 |
| background 10 | 10 / 10 | 54 | 122.6 / 62.7 | 174.7 / 66.7 | 123.4 / 63.4 | 175.1 / 67.0 | 227.1 / 157.4 | 237.8 / 343.1 | 0.0 / 0.0 |
| background 25 | 10 / 10 | 114 | 230.1 / 173.0 | 254.0 / 229.7 | 231.0 / 173.9 | 254.9 / 230.7 | 325.5 / 281.4 | 350.3 / 405.1 | 0.0 / 0.0 |
| background 50 | 10 / 10 | 214 | 379.0 / 307.0 | 408.8 / 388.7 | 379.4 / 308.0 | 410.2 / 389.3 | 465.2 / 398.3 | 460.0 / 537.3 | 0.0 / 0.0 |
| background 100 | 10 / 10 | 414 | 681.8 / 648.1 | 784.7 / 747.8 | 682.5 / 648.8 | 785.6 / 750.7 | 802.3 / 761.8 | 516.0 / 543.4 | 0.0 / 0.0 |
| background 200 | 10 / 10 | 814 | 1309.3 / 1290.2 | 1471.3 / 1341.9 | 1310.5 / 1291.2 | 1472.7 / 1342.7 | 1438.5 / 1391.5 | 565.9 / 585.0 | 0.0 / 0.0 |

#### 1 discovered

| Group | Reads | RPCs | Median | p95 | Age median | Age p95 | Interval | RPC/s | Gap ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clock | 10 / 10 | 7 | 17.1 / 16.9 | 34.7 / 35.2 | 17.6 / 17.3 | 35.3 / 35.4 | 120.7 / 121.8 | 58.0 / 57.5 | 0.0 / 0.0 |
| bodies | 10 / 10 | 46 | 106.7 / 76.5 | 157.7 / 189.8 | 107.5 / 77.3 | 158.4 / 190.5 | 218.3 / 181.7 | 210.7 / 253.2 | 0.0 / 0.0 |
| detailed 1 | 10 / 10 | 65 | 158.5 / 143.2 | 195.9 / 281.4 | 159.3 / 143.5 | 196.6 / 282.2 | 257.5 / 244.4 | 252.5 / 266.0 | 0.0 / 0.0 |
| analysis 1 | 10 / 10 | 65 | 156.1 / 157.5 | 248.9 / 195.3 | 156.8 / 158.0 | 249.7 / 196.0 | 267.1 / 258.9 | 243.3 / 251.0 | 0.0 / 0.0 |
| background 1 | 10 / 10 | 18 | 38.6 / 39.5 | 51.3 / 54.6 | 39.0 / 39.7 | 52.0 / 55.1 | 137.1 / 138.1 | 131.3 / 130.4 | 0.0 / 0.0 |

#### 50 discovered

| Group | Reads | RPCs | Median | p95 | Age median | Age p95 | Interval | RPC/s | Gap ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clock | 10 / 10 | 7 | 15.1 / 17.4 | 32.3 / 49.7 | 16.1 / 18.0 | 33.2 / 50.4 | 118.8 / 122.7 | 58.9 / 57.0 | 0.0 / 0.0 |
| bodies | 10 / 10 | 46 | 103.2 / 60.1 | 135.5 / 126.9 | 103.7 / 61.1 | 136.3 / 127.4 | 204.1 / 177.6 | 225.4 / 259.0 | 0.0 / 0.0 |
| detailed 1 | 10 / 10 | 65 | 174.6 / 161.1 | 214.7 / 222.4 | 175.4 / 161.9 | 215.8 / 223.2 | 282.3 / 271.9 | 230.3 / 239.1 | 0.0 / 0.0 |
| detailed 10 | 10 / 10 | 236 | 341.1 / 443.0 | 537.1 / 556.5 | 342.4 / 443.9 | 537.7 / 557.4 | 501.5 / 562.3 | 470.6 / 419.7 | 0.0 / 0.0 |
| analysis 1 | 10 / 10 | 65 | 177.3 / 177.6 | 249.5 / 293.7 | 178.1 / 178.2 | 250.8 / 294.7 | 281.7 / 290.6 | 230.7 / 223.7 | 0.0 / 0.0 |
| analysis 10 | 10 / 10 | 236 | 497.6 / 443.3 | 591.4 / 613.7 | 498.7 / 444.9 | 593.1 / 614.4 | 597.1 / 529.6 | 395.2 / 445.6 | 0.0 / 0.0 |
| background 1 | 10 / 10 | 18 | 38.7 / 42.8 | 56.0 / 71.9 | 39.1 / 43.2 | 56.6 / 72.8 | 137.6 / 145.1 | 130.8 / 124.1 | 0.0 / 0.0 |
| background 10 | 10 / 10 | 54 | 86.6 / 82.3 | 155.1 / 157.9 | 87.1 / 82.8 | 155.5 / 158.4 | 200.6 / 199.3 | 269.2 / 271.0 | 0.0 / 0.0 |
| background 50 | 10 / 10 | 214 | 320.0 / 328.2 | 426.4 / 425.2 | 320.6 / 329.6 | 427.0 / 426.1 | 419.3 / 445.9 | 510.4 / 480.0 | 0.0 / 0.0 |

#### 500 discovered

| Group | Reads | RPCs | Median | p95 | Age median | Age p95 | Interval | RPC/s | Gap ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| clock | 10 / 10 | 7 | 18.5 / 18.7 | 52.6 / 34.0 | 19.8 / 19.0 | 53.1 / 34.6 | 126.0 / 124.9 | 55.6 / 56.0 | 0.0 / 0.0 |
| bodies | 10 / 10 | 46 | 44.3 / 95.8 | 62.8 / 224.2 | 45.6 / 97.0 | 63.5 / 230.3 | 147.3 / 231.7 | 312.2 / 198.5 | 0.0 / 0.0 |
| detailed 1 | 10 / 10 | 65 | 147.8 / 160.2 | 193.0 / 249.0 | 148.5 / 161.0 | 194.1 / 251.6 | 255.8 / 268.1 | 254.1 / 242.4 | 0.0 / 0.0 |
| detailed 10 | 10 / 10 | 236 | 404.8 / 373.0 | 466.1 / 542.0 | 405.8 / 374.0 | 467.0 / 543.1 | 514.5 / 490.6 | 458.7 / 481.0 | 0.0 / 0.0 |
| analysis 1 | 10 / 10 | 65 | 141.7 / 142.7 | 276.7 / 191.4 | 142.6 / 143.3 | 277.3 / 192.5 | 275.3 / 243.2 | 236.1 / 267.3 | 0.0 / 0.0 |
| analysis 10 | 10 / 10 | 236 | 357.1 / 398.1 | 442.8 / 493.3 | 357.9 / 399.0 | 443.7 / 494.3 | 470.6 / 508.8 | 501.4 / 463.8 | 0.0 / 0.0 |
| background 1 | 10 / 10 | 18 | 43.5 / 55.9 | 71.8 / 140.9 | 44.0 / 56.6 | 72.3 / 141.5 | 146.6 / 168.7 | 122.8 / 106.7 | 0.0 / 0.0 |
| background 10 | 10 / 10 | 54 | 82.9 / 58.6 | 176.3 / 79.2 | 83.4 / 60.1 | 177.0 / 79.7 | 205.1 / 157.8 | 263.3 / 342.2 | 0.0 / 0.0 |
| background 50 | 10 / 10 | 214 | 310.3 / 323.2 | 440.6 / 386.8 | 310.9 / 323.6 | 441.4 / 388.2 | 448.3 / 425.5 | 477.4 / 502.9 | 0.0 / 0.0 |

### Tracking delays and mixed runs

For 200 discovered craft the scheduler waited the indicated seconds after each background completion and one second after each primary completion. One warm-up per channel precedes four measured background reads. The primary wins simultaneous deadlines. Both channels progressed on both versions. None of the tested combinations starved, though a running group can delay the other channel. Stopping cancels pending work, so counts refer to completed reads.

With 50 markers and a two-second delay, the previous reading stayed fresh until the next completion on both versions. A five-second wait left about 11 seconds uncovered over four intervals, ten seconds about 30–31 seconds. The two-second experimental default increases requests per second. Reduce the group or choose a longer delay when gameplay slows. Keep the 3 s cutoff.

| Group | Reads | RPCs | Median | p95 | Age median | Age p95 | Interval | RPC/s | Gap ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| background 50 · 2 s | 4 / 4 | 214 | 399.1 / 333.3 | 463.7 / 355.0 | 399.9 / 333.9 | 464.7 / 356.0 | 2406.0 / 2345.1 | 88.9 / 91.3 | 0.0 / 0.0 |
| background 50 · 5 s | 4 / 4 | 214 | 370.4 / 386.9 | 537.6 / 439.8 | 372.7 / 388.2 | 540.5 / 440.9 | 5457.5 / 5407.8 | 39.2 / 39.6 | 11345.9 / 11042.3 |
| background 50 · 10 s | 4 / 4 | 214 | 372.6 / 282.2 | 452.5 / 349.0 | 373.5 / 282.8 | 453.5 / 350.0 | 10371.5 / 10302.8 | 20.6 / 20.8 | 31100.1 / 30386.8 |
| mixed 1 + 10 primary · 2 s | 7 / 7 | 65 | 144.6 / 129.9 | 225.7 / 141.5 | 146.0 / 130.6 | 227.0 / 142.4 | 1149.0 / 1134.4 | 56.6 / 57.3 | 0.0 / 0.0 |
| mixed 1 + 10 background · 2 s | 4 / 4 | 54 | 75.3 / 84.0 | 144.0 / 163.0 | 75.8 / 84.5 | 144.9 / 164.8 | 2120.6 / 2111.9 | 25.5 / 25.6 | 0.0 / 0.0 |
| mixed 3 + 3 primary · 2 s | 7 / 7 | 103 | 111.0 / 93.3 | 161.8 / 132.6 | 111.9 / 93.8 | 162.5 / 133.2 | 1111.8 / 1094.8 | 92.6 / 94.1 | 0.0 / 0.0 |
| mixed 3 + 3 background · 2 s | 4 / 4 | 26 | 30.8 / 39.8 | 51.7 / 53.0 | 31.5 / 40.7 | 52.2 / 55.4 | 2037.0 / 2042.2 | 12.8 / 12.7 | 0.0 / 0.0 |
| mixed 5 + 50 primary · 2 s | 8 / 7 | 141 | 258.5 / 270.0 | 300.0 / 320.6 | 259.4 / 272.2 | 300.9 / 321.5 | 1265.7 / 1288.1 | 111.4 / 109.5 | 0.0 / 0.0 |
| mixed 5 + 50 background · 2 s | 4 / 4 | 214 | 415.0 / 281.4 | 476.8 / 337.0 | 417.6 / 283.5 | 477.6 / 337.6 | 2514.1 / 2315.4 | 85.1 / 92.4 | 0.0 / 0.0 |

### Resource samples

Chromium process CPU time from CDP SystemInfo includes browser, renderers and workers for processes present at both boundaries. Server CPU time is from Linux process counters. Percentages are fractions of one core over wall time including click, warm-up, rendering and waits. Short intervals amplify noise. Mixed rows measure both channels together. No Unity cost or sustained memory trend can be inferred.

| 200 discovered | 0.8 wall s | 0.8 browser CPU | 0.8 core CPU | 0.9 wall s | 0.9 browser CPU | 0.9 core CPU |
| --- | --- | --- | --- | --- | --- | --- |
| clock | 1.44 | 18.1% | 2.8% | 1.37 | 18.3% | 3.7% |
| bodies | 1.67 | 25.8% | 17.4% | 2.13 | 21.6% | 15.5% |
| detailed 1 | 2.64 | 21.2% | 6.1% | 3.11 | 21.5% | 7.4% |
| detailed 3 | 3.39 | 22.7% | 7.1% | 3.3 | 23.6% | 7.9% |
| detailed 5 | 4.22 | 25.8% | 7.1% | 3.81 | 25.2% | 7.1% |
| detailed 10 | 5.91 | 26.6% | 7.9% | 5.73 | 27.4% | 8.6% |
| detailed 25 | 11.45 | 27.1% | 7.8% | 11.61 | 28.2% | 7.3% |
| detailed 50 | 20.44 | 27.2% | 7.4% | 20.35 | 28.9% | 7.3% |
| analysis 1 | 2.59 | 21.6% | 7.3% | 2.93 | 21.2% | 6.1% |
| analysis 3 | 3.26 | 22.1% | 7.4% | 3.19 | 23.8% | 7.5% |
| analysis 5 | 3.76 | 24.2% | 8.0% | 3.74 | 24.1% | 7.0% |
| analysis 10 | 6.19 | 25.9% | 8.1% | 5.5 | 25.8% | 7.5% |
| analysis 25 | 12.14 | 26.0% | 7.9% | 11.2 | 25.5% | 7.3% |
| background 1 | 1.86 | 22.6% | 5.9% | 1.58 | 17.7% | 6.3% |
| background 10 | 2.35 | 20.5% | 6.8% | 1.7 | 30.0% | 7.6% |
| background 25 | 3.53 | 24.7% | 7.9% | 2.88 | 25.3% | 8.0% |
| background 50 | 5.18 | 25.3% | 8.5% | 4.49 | 26.7% | 7.8% |
| background 100 | 8.79 | 27.3% | 8.8% | 8.57 | 29.9% | 7.3% |
| background 200 | 15.7 | 29.0% | 7.7% | 15.15 | 28.1% | 7.5% |
| background 50 · 2 s | 9.99 | 14.3% | 2.4% | 9.85 | 12.5% | 1.9% |
| background 50 · 5 s | 22.2 | 9.5% | 1.3% | 22.0 | 9.5% | 1.2% |
| background 50 · 10 s | 41.96 | 6.4% | 0.8% | 41.57 | 6.6% | 0.7% |
| mixed 1 + 10 · 2 s | 8.92 | 12.0% | 2.7% | 9.01 | 11.3% | 2.2% |
| mixed 3 + 3 · 2 s | 8.52 | 12.0% | 2.6% | 8.47 | 13.0% | 2.4% |
| mixed 5 + 50 · 2 s | 10.72 | 16.5% | 4.6% | 9.66 | 16.7% | 4.1% |

Post-GC main page heap and server resident memory in MiB, before observation, after observation and after disconnect. Heap excludes the separate worker. The runner verified worker exit and cleared inventory.

| Vessels | Release | Page heap | Core RSS |
| --- | --- | --- | --- |
| 1 | 0.8.0 | 1.98 / 2.64 / 2.63 | 198.96 / 200.87 / 200.88 |
| 1 | 0.9.0 | 1.97 / 2.64 / 2.63 | 154.95 / 170.46 / 170.48 |
| 50 | 0.8.0 | 2.00 / 2.69 / 2.65 | 199.06 / 200.86 / 200.88 |
| 50 | 0.9.0 | 2.00 / 2.69 / 2.65 | 162.04 / 203.04 / 203.06 |
| 200 | 0.8.0 | 2.04 / 2.77 / 2.68 | 199.10 / 201.39 / 197.74 |
| 200 | 0.9.0 | 2.04 / 2.78 / 2.68 | 184.55 / 204.51 / 204.54 |
| 500 | 0.8.0 | 2.16 / 2.83 / 2.65 | 198.69 / 204.41 / 204.43 |
| 500 | 0.9.0 | 2.15 / 2.82 / 2.65 | 201.03 / 203.20 / 203.20 |
| 1000 | 0.8.0 | 2.30 / 2.30 / 2.01 | 200.83 / 200.83 / 200.85 |
| 1000 | 0.9.0 | 2.30 / 2.30 / 2.00 | 201.83 / 201.83 / 201.84 |
