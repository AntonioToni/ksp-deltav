# PR 14 · Matched released-core measurements

**Synthetic measurements only.** Use the [game record](PR14_DIRECT_KRPC_PROVIDER.md#maintainer-reported-stock-flight-results)
for the maintainer's earlier Stock observations. Codex used no KSP
installation, real save or remote listener.

## Combined fixture at 1×

Using Debian 13, Chromium 156.0.8078.79, Node 24.22.3 and .NET 10.0.405,
run `node direct/fixture/benchmark.mjs --screen --target --advancing`
from `research/krpc` after [setup](PR14_DIRECT_KRPC_PROVIDER.md#released-core-fixture).
P2 is 0.8.0 and P3 is 0.9.0. Each group uses a 1 s primary and 2 s
background delay from completion. Exclude one warm-up per active
channel and record four measured reads of the slower channel.

### What changes when the clock advances

For the maintainer's 30–50 craft scenario, the
[advancing comparison](krpc/advancing.csv) repeats the combined screen
at 1× with the **same 16 ms server sleep** as the frozen screen. The
clock steps in 0.02 s increments, all bodies advance, and the first
selected vessel circles Efil. The 1 ms fixture used for the warp
experiment below is a separate workload. Neither update loop models
Unity frame times.

Two schedules use the same calls, group sizes, clock, identity and frame
checks. In [`separate`](https://github.com/AntonioToni/ksp-deltav/commit/3ae87dbd72714170f1f7689aa901c672dc9b0cc0), body motion and vessel calls run in consecutive
groups. In `shared`, independent position/velocity pairs take available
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

**For the disposable copy**, start with inventory. If it matches, compare
idle, UT and body controls before trying one vessel at 1×. Check the
reported span. Reduce the group, compare a paused control if available
and stop escalation if withholding persists. Keep the 2 s background
delay for the first trial. A measured gap can also occur between
accepted reads if an interval outlives the previous sample.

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
