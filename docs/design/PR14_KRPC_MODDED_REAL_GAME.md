# PR 14 · Windows modded flight record

**Paused on December 29, 2026 after Test 13A.** When the maintainer returns
to the Windows PC, [resume at Test 13B](#resume-at-test-13b). The successful
performance series stands. [Draft PR #129](https://github.com/AntonioToni/ksp-deltav/pull/129)
remains open and unmerged.

On December 28, 2026 the maintainer verified the effective OPM + Kcalbeloh
configuration in flight, discovered **65 bodies and 65 vessels** and recorded
**1,424 accepted observations with zero rejections** across 18 runs.
The largest workload ran for 304.2 seconds with ten detailed vessels,
50 tracked markers and separate periodic checks. The maintainer noticed
no FPS drops or stuttering, including during that run. Frame times, FPS,
CPU and memory use were not measured.

**Source.** The maintainer supplied the discovery readings, completed
diagnostic summaries and qualitative observations from Windows. The
tested implementation was
[`e5ebccf866d8cb1623127963245c52422bdf5451`](https://github.com/AntonioToni/ksp-deltav/commit/e5ebccf866d8cb1623127963245c52422bdf5451).
This documentation checkpoint records those results. Codex checked the
transcription and arithmetic without running KSP. The earlier
[Stock P2 and P3 flights](PR14_DIRECT_KRPC_PROVIDER.md#maintainer-reported-stock-flight-results),
[released-core benchmarks](PR14_KRPC_BENCHMARKS.md) and
[synthetic catalog comparison](PR14_KRPC_BENCHMARKS.md#service-catalog-correction)
are separate evidence.

[Discovery](#flight-and-discovery) · [Run ledger](#completed-runs) ·
[Channel ledger](#channel-measurements) · [Residuals](#spatial-agreement) ·
[Timing](#timing-and-workload-findings) · [Remaining work](#resume-at-test-13b)

## Flight and discovery

The maintainer used a complete, independent disposable copy of the modded
installation and save, unchanged throughout. The [reported installation](PR14_KRPC_SYSTEMS.md#coverage)
included 100+ CKAN entries and dependencies, OPM 2.2.12, Kcalbeloh System
1.1.8, Kopernicus and Kerbalism 3.32. Kcalbeloh used DistanceFactor 0.1,
Wormholes True, HomeSwitch False, RemoveKerbolWhenHomeSwitch False,
Rescale 1 and RealisticStarSize True.

All runs used Microsoft Edge on Windows with Normal rendering. **1× was
the maintainer's intended test condition.** Diagnostics reported warp as
unknown. Browser version and hardware were unspecified. Craft identities,
save data, paths, absolute UT and coordinates remain private.

The maintainer selected kRPC 0.9.0 / Protocol 3 and manually approved
Protobuf over WebSockets at `ws://127.0.0.1:50001/` from the diagnostics
page at `http://127.0.0.1:4179/`. Use the exact origin
`http://127.0.0.1:4179` and [loopback safeguards](PR14_DIRECT_KRPC_PROVIDER.md#why-the-exact-origin-matters).
The planner requests telemetry only. Approval can also give a kRPC
client authority to issue game commands.

### From the metadata failure to flight

Before the fix, the approved P3 connection stopped at GetServices. The
[private offline inspection](PR14_DIRECT_KRPC_PROVIDER.md#modded-windows-discovery-evidence)
found a 900,175-byte envelope, 900,158-byte catalog, 15 services, 3,412
procedures/accessors and 927 repeated strings. The old preflight expected
a packed enum at `Services.services.classes.methods.required_mods.mods`.
The corrected mirror passed all 34 reviewed signatures. The TypeScript
correction was tested separately with synthetic data. The capture stays
private.

The first post-fix connection was at the Space Center. The guard correctly
withheld discovery outside flight and displayed the following message.

> Flight changed · Return to a stable flight scene before reconnecting.

Once the maintainer entered a vessel in flight, discovery succeeded. This
confirms the metadata correction in this installation. The Space Center
attempt counts neither as a benchmark rejection nor as the mid-observation
scene transition in Test 13D.

### Initial in-flight inventory

| Measurement | Observed |
|---|---:|
| Server | kRPC 0.9.0 / P3 |
| Verified graph | 65 bodies |
| Vessels | 65 of 1,000 maximum |
| Profile | OPM + Kcalbeloh, wormholes on, DistanceFactor 0.1 |
| Root | Sun · Kerbol |
| Home geometry | Kerbin, 1× scale |
| Sun radius | 63,245,400 m |
| Kcalbeloh semimajor axis | 27.18 Tm |
| RealisticStarSize | Matches on |
| Sime binary period | 46,140.978 s |
| Connect including human approval | 2,792.6 ms |
| Inventory time | 439.3 ms |
| Discovery RPCs / peak in flight | 1,238 / 16 |

The measured profile matched `opm+kcalbeloh:0.1:wh`. The diagnostic
checked the graph, radii, gravitational parameters (GM), signed orbital
elements, periods and Kerbin rotation, including the unshifted epoch
and Efil's 184° phase. It could not confirm installed versions, display
settings or empirical in-game axes. Orientation remains provisional.
No live radio analysis ran.

The measured inventory supersedes the earlier estimate of 30–50 vessels.
The RPC count agrees with the [synthetic scaling](PR14_KRPC_BENCHMARKS.md#complete-discovery)
of 1,148 for 50 vessels plus 15 × 6, giving 1,238. The 439.3 ms inventory
substage was part of the 2,792.6 ms connection with human approval.
Subsequent successful sessions showed 294.6–418.9 ms for inventory.
Those substage times cannot be compared directly to synthetic end-to-end
connection times.

| Test labels sharing displayed discovery values | Inventory (ms) | Model construction (ms) |
| --- | ---: | ---: |
| 2 | 388.4 | 1.20 |
| 3 | 348.8 | 1.00 |
| 4, 5, 6A–6C | 373.9 | 1.20 |
| 6D | 418.9 | 1.00 |
| 7A–7C, 8A–8C, 9, 10C, 11 | 294.6 | 1.00 |
| 12 | 405.0 | 1.00 |

Each display showed 65 vessels and 1,238 discovery RPCs. Several runs
can show the same session's discovery values. Count those values once
per session, without assuming that each run required a reconnect.

## Completed runs

Seventeen runs lasted 60.0 s each. Test 11 lasted 304.2 s, giving
**1,324.2 s** of displayed benchmark duration. Setup, idle comparisons
and lifecycle checks are outside that sum. Test 1 has no separately
timed disconnected/idle baseline or numeric FPS result. No summaries
were supplied for 10A or 10B.

The delay for background work was 2 s. Validation used the prescribed
region settings. Body ancestry varied with the selection. Model values
are local computation times in ms. Graph samples are local history
points, separate from telemetry. A dash means unavailable or inapplicable.
RPC/s is the displayed completed rate. Rounded durations do not reproduce
every displayed rate exactly.

| Test | Mode | Detailed / tracked | View | Validation | Completed RPC/s | Model mean / max | Graph samples |
|---|---|---:|---|---|---:|---|---:|
| 2 | UT only | 0 / 0 | — | Off | 6.88 | — | — |
| 3 | Clock + local model | 0 / 0 | Path | Off | 6.88 | 0.23 / 3.40 | 0 |
| 4 | Clock + local model, Kerbin–Duna | 0 / 0 | Path | First + every 30 s | 7.48 | 0.18 / 0.80 | 0 |
| 5 | Clock + local model, Kcalbeloh | 0 / 0 | Path | First + every 30 s | 7.62 | 0.17 / 0.80 | 0 |
| 6A | Scoped detailed | 1 / 0 | Path | Off | 38.35 | 0.16 / 0.80 | 0 |
| 6B | Scoped detailed | 3 / 0 | Path | Off | 75.71 | 0.16 / 0.80 | 0 |
| 6C | Scoped detailed | 5 / 0 | Path | Off | 115.02 | 0.16 / 0.60 | 0 |
| 6D | Scoped detailed | 10 / 0 | Path | Off | 197.57 | 0.18 / 1.00 | 0 |
| 7A | Scoped coherent | 1 / 0 | Path | Off | 36.38 | 0.14 / 0.70 | 0 |
| 7B | Scoped coherent | 3 / 0 | Path | Off | 73.74 | 0.14 / 0.60 | 0 |
| 7C | Scoped coherent | 10 / 0 | Path | Off | 201.04 | 0.18 / 0.90 | 0 |
| 8A | Background positions | 0 / 10 | — | Off | 26.99 | — | — |
| 8B | Background positions | 0 / 25 | — | Off | 57.00 | — | — |
| 8C | Background positions | 0 / 50 | — | Off | 106.98 | — | — |
| 9 | Clock + model + tracked | 0 / 50 | System | Off | 113.88 | 0.26 / 0.90 | 0 |
| 10C | Scoped detailed + tracked | 10 / 50 | System | Off | 308.00 | 0.28 / 1.20 | 0 |
| 11 | Scoped detailed + tracked | 10 / 50 | System | First + every 30 s | 302.39 | 0.28 / 0.90 | 0 |
| 12 | Clock + local model / graph | 0 / 0 | Path (final) | Off | 6.88 | 0.15 / 0.90 | 562 |

## Channel measurements

P denotes primary, B background and V independent validation. The counts
cover **completed brackets only**, excluding discovery, lifecycle probes
and any unfinished or uncounted work. Each row reconciles as accepted
observations × calls per read = requested = sent. The shared in-flight
cap is 16. Peaks from separate channels must not be added.

| Channel | Summaries | Accepted | Rejected | Reported RPCs |
| --- | ---: | ---: | ---: | ---: |
| Primary | 15 | 1,111 | 0 | 118,929 |
| Background | 6 | 298 | 0 | 55,972 |
| Independent validation | 3 | 15 | 0 | 278 |
| **Total** | **24** | **1,424** | **0** | **175,179** |

All 24 summaries reported zero skew, budget, timeout and expiry
rejections. Processing time plus scheduler delay explains why short
primary runs completed 57–59 reads. Latency, age and mean interval
are in ms. Maximum UT span and time without fresh data are in seconds.

| Test / channel | Accepted/rejected | Latency median/p95/max | Age median/p95/max | Max UT span | Mean interval | Calls/read / peak | Requested=sent | Scope/accepted bodies | Without fresh data |
|---|---:|---|---|---:|---:|---|---:|---|---:|
| 2 P | 59/0 | 13.3/24.4/25.1 | 13.6/24.8/25.5 | 0 | 1021.7 | 7/2 | 413 | 0/0 | 0.01 |
| 3 P | 59/0 | 10.8/23.8/141.2 | 11.0/24.1/141.4 | 0 | 1023.2 | 7/2 | 413 | 0/0 | 0.01 |
| 4 P | 59/0 | 12.9/21.2/24.3 | 13.1/21.4/24.7 | 0 | 1019.8 | 7/2 | 413 | 0/0 | 0.01 |
| 4 V | 2/0 | 14.6/33.9/33.9 | 15.1/34.7/34.7 | 0.02 | 30018.5 | 18/6 | 36 | 3/3 | 54.05 |
| 5 P | 59/0 | 13.0/25.2/112.9 | 13.3/25.4/113.3 | 0 | 1023.4 | 7/2 | 413 | 0/0 | 0.02 |
| 5 V | 2/0 | 14.6/16.3/16.3 | 15.0/16.9/16.9 | 0 | 30020.0 | 22/10 | 44 | 5/5 | 54.04 |
| 6A P | 59/0 | 15.3/22.6/34.5 | 15.6/23.1/35.2 | 0 | 1021.8 | 39/13 | 2301 | 4/4 | 0.04 |
| 6B P | 59/0 | 14.5/32.4/167.3 | 15.0/32.8/167.7 | 0.04 | 1029.0 | 77/15 | 4543 | 4/4 | 0.02 |
| 6C P | 59/0 | 21.5/38.6/47.8 | 21.9/39.2/48.2 | 0.02 | 1031.6 | 117/16 | 6903 | 5/5 | 0.04 |
| 6D P | 57/0 | 43.9/67.9/92.6 | 44.5/68.5/94.3 | 0.08 | 1053.6 | 208/16 | 11856 | 3/3 | 0.10 |
| 7A P | 59/0 | 13.2/35.9/40.4 | 13.7/37.2/40.8 | 0.02 | 1022.6 | 37/11 | 2183 | 3/3 | 0.04 |
| 7B P | 59/0 | 14.2/60.9/125.0 | 14.6/61.4/125.6 | 0.04 | 1027.9 | 75/15 | 4425 | 3/3 | 0.02 |
| 7C P | 58/0 | 36.2/52.5/324.3 | 36.8/53.0/325.0 | 0.04 | 1049.4 | 208/16 | 12064 | 3/3 | 0.03 |
| 8A B | 30/0 | 15.5/26.8/78.9 | 15.8/27.4/79.4 | 0 | 2023.4 | 54/16 | 1620 | 1/1 | 0.02 |
| 8B B | 30/0 | 17.7/38.0/38.0 | 18.3/38.4/38.4 | 0.02 | 2027.2 | 114/16 | 3420 | 1/1 | 0.01 |
| 8C B | 30/0 | 35.8/49.3/49.4 | 36.3/49.8/49.9 | 0.04 | 2044.4 | 214/16 | 6420 | 1/1 | 0.05 |
| 9 P | 59/0 | 11.0/22.3/24.8 | 11.3/22.6/25.2 | 0 | 1019.0 | 7/2 | 413 | 0/0 | 0.02 |
| 9 B | 30/0 | 37.3/59.4/65.6 | 38.0/59.9/66.2 | 0.04 | 2045.0 | 214/16 | 6420 | 1/1 | 0.08 |
| 10C P | 58/0 | 36.9/81.5/146.4 | 37.5/82.1/147.0 | 0.14 | 1050.8 | 208/16 | 12064 | 3/3 | 0.06 |
| 10C B | 30/0 | 36.3/79.0/127.3 | 36.8/79.5/127.9 | 0.12 | 2056.4 | 214/16 | 6420 | 1/1 | 0.10 |
| 11 P | 289/0 | 42.7/67.5/364.1 | 43.3/68.1/364.8 | 0.20 | 1053.2 | 208/16 | 60112 | 3/3 | 0.05 |
| 11 B | 148/0 | 42.2/67.6/86.3 | 42.7/68.2/86.7 | 0.08 | 2063.3 | 214/16 | 31672 | 1/1 | 0.12 |
| 11 V | 11/0 | 13.6/24.5/24.5 | 14.2/24.9/24.9 | 0 | 30027.0 | 18/6 | 198 | 3/3 | 271.35 |
| 12 P | 59/0 | 12.7/21.9/23.0 | 13.1/22.3/23.2 | 0 | 1018.5 | 7/2 | 413 | 0/0 | 0.01 |

## Spatial agreement

Each entry gives a displayed peak residual and peak limit. The two peaks
can come from different observations. Their ratio cannot identify the
worst individual fraction of the allowed error. A displayed zero reflects
rounding. The existing tolerances depend on UT span and were unchanged.
No other channels reported residuals. The one-body scope in background
rows serves marker display only.

| Test / channel | Position residual / limit (m) | Velocity residual / limit (m/s) |
|---|---|---|
| 4 V | 92.845 / 285.690 | 0.0001 / 0.1201 |
| 5 V | 0.013 / 100.000 | 0.0000 / 0.1000 |
| 6A P | 0.000 / 100.000 | 0.0000 / 0.1000 |
| 6B P | 185.690 / 493.080 | 0.0830 / 0.3060 |
| 6C P | 92.845 / 296.540 | 0.0002 / 0.2030 |
| 6D P | 220.338 / 933.713 | 0.1482 / 0.7729 |
| 7A P | 185.690 / 285.690 | 0.0001 / 0.1201 |
| 7B P | 185.690 / 471.513 | 0.0001 / 0.4320 |
| 7C P | 217.738 / 473.116 | 0.1483 / 0.4534 |
| 10C P | 215.176 / 1630.980 | 0.2964 / 1.3375 |
| 11 P | 387.646 / 2325.704 | 0.3136 / 1.8679 |
| 11 V | 0.000 / 100.000 | 0.0000 / 0.1000 |

The independent Kerbin–Duna check accepted both samples over 3/3 bodies.
The Kcalbeloh check accepted both over 5/5, with a 1.3 cm peak position
residual and velocity residual rounded to zero. Test 11 accepted 11/11
independent checks over 3/3 bodies. These measurements support agreement
between the model and telemetry at the sampled times and scopes. They
cannot establish dynamic accuracy for every body, independent signed
orientation, handedness or live signal, antenna and radio behavior.

Independent checks expire after 3 s and recur about every 30 s. The
54.05 s and 54.04 s without fresh validation in Tests 4 and 5, and
271.35 s in Test 11, fit that cadence. Primary and background results
have their own freshness windows and continued independently.

## Timing and workload findings

- **Clock and local model.** UT only and clock plus model used seven
  recurring RPCs per primary read. The earlier [synthetic architecture comparison](PR14_KRPC_BENCHMARKS.md#hybrid-comparison)
  reduced routine 65-body demand from 142 to seven calls (95.1%).
  That percentage describes call demand only. No matched game FPS
  comparison was made. Model means ranged from 0.14 to 0.28 ms and
  maxima from 0.60 to 3.40 ms.
- **Background tracking.** The standalone 10, 25 and 50 marker groups
  used 54, 114 and 214 calls, consistent with 14 shared plus four per
  vessel. Markers never become implicit relays or coherent participants.
  Test 9 displayed 65 bodies and 50 markers in System, averaged 0.26 ms
  for the model and recorded primary DOM median/p95/max of 2.30/3.00/3.30 ms.
  Primary median/p95 latency was 11.0/22.3 ms versus 10.8/23.8 ms in
  Test 3. Both accepted 59/59 with seven calls per read. This pair shows
  no obvious interference with the clock.
- **Scoped observations.** Tests 6A–7C accepted 410/410. The ten-vessel
  detailed, coherent and mixed primary reads each cost 208 RPCs, matching
  the earlier synthetic same-region cost. Test 7C's p95 was 52.5 ms
  compared with 67.9 ms for 6D. Selections, ancestry and repeatability
  were not controlled well enough to infer a general advantage.
- **Graph sampling.** Test 12 generated 562 local history points. The
  displayed elapsed time rounded to 0.0 ms. Its 59/59 primary reads
  cost seven calls each, 413 in total. Recurring demand stayed unchanged.
  The summary does not confirm every requested map gesture, manual UT
  change or return to Follow primary.

### Maximum mixed workload

**Test 10C** combined ten detailed vessels with 50 tracked markers.
It accepted 88/88 and reported 18,484 RPCs at 308.00 RPC/s. Mean primary
and background intervals were 1,050.8 and 2,056.4 ms. Model mean/max was
0.28/1.20 ms. Tail latency and UT spans rose relative to some standalone
runs without causing a rejection. Coverage of the mixed-size matrix
remains incomplete.

**Test 11** added periodic independent checks for 304.2 s at the same
selection counts. All **448/448** completed observations passed (289 P,
148 B, 11 V), totaling **91,982 RPCs at 302.39 RPC/s**. Primary/background
p95 latencies were 67.5/67.6 ms, compared with 81.5/79.0 ms in 10C.
Model mean/max was 0.28/0.90 ms. Primary maximum latency reached 364.1 ms
and age reached 364.8 ms. Independent validation p95 was 24.5 ms.
The summaries show no obvious accumulating latency. They cannot rule
out memory growth or establish performance on other hardware.

Test 11 phase distributions use a capped window of 120 primary, 120
background and 11 independent samples. The following phase values are
in ms.

| Channel and phase | Median | p95 | Maximum |
| --- | ---: | ---: | ---: |
| P · Flight guards | 9.30 | 22.80 | 41.20 |
| P · Vessel identity/state | 8.90 | 38.60 | 163.50 |
| P · Vessel frames/motion | 19.20 | 24.70 | 43.30 |
| P · DOM update | 2.70 | 3.50 | 3.80 |
| B · Scheduler | 10.00 | 59.90 | 378.60 |
| B · Identity | 25.00 | 38.50 | 53.00 |
| B · Positions | 4.00 | 21.10 | 32.70 |

### Isolated latency spikes

| Test | Primary maximum (ms) | Phase with a large maximum | Phase maximum (ms) |
| --- | ---: | --- | ---: |
| 3 | 141.2 | Flight guard | 140.6 |
| 5 | 112.9 | Flight guard | 112.4 |
| 6B | 167.3 | Flight guard | 161.0 |
| 7B | 125.0 | Flight guard | 120.2 |
| 7C | 324.3 | Vessel frames/motion | 287.8 |

A phase maximum and a latency maximum can occur in different brackets.
These spikes suggest where to investigate, without establishing cause.

## Resume at Test 13B

**Test 13A passed.** The maintainer paused for ten seconds and resumed.
No numeric summary accompanied this observation. It is the only reported
modded lifecycle test. Earlier Stock lifecycle and origin results remain
separate. On December 29 the maintainer deliberately deferred further
PC-dependent checks while away.

On return, follow the [reviewed Windows handoff](PR14_DIRECT_KRPC_PROVIDER.md#first-disposable-game-check-on-windows).
Reconnect explicitly from stable flight in the same disposable copy,
confirm fresh inventory and start a small scoped coherent observation.
Keep existing craft, mods and settings. Resume with 13B without repeating
the performance series by default. All five checks below are pending.

| Test | Action | Expected behavior |
| --- | --- | --- |
| 13B | Switch to another existing craft during scoped coherent observation. | Never silently retarget. Continue only on verified unchanged identity. Otherwise invalidate the session and rediscover as needed. |
| 13C | Quickload an earlier save in the independent disposable copy. | Withhold old results, handle session invalidation or UT reversal and rediscover. |
| 13D | Leave flight for the Space Center during an observation. | Invalidate the session and clear old observations. The initial out-of-flight refusal covered a different case. |
| 13E | Stop the WebSocket listener during an observation. | Disconnect cleanly, remove stale data and expect no unsolicited connection or approval. |
| 13F | Restart the listener and explicitly reconnect from stable flight. | Approve once, obtain a fresh inventory and confirm a fresh observation. |

Further gates include [independent component signs, phase and parent frames](PR14_DIRECT_KRPC_PROVIDER.md#independent-spatial-checks),
targeted modded high-warp and 1× recovery, a matched Firefox comparison
and the unresolved [Windows Firefox high-warp pointer effect](PR14_DIRECT_KRPC_PROVIDER.md#windows-interaction-series-aj).
Leave orientation provisional if an independent reference is unavailable.
Use brief full-body controls or cross-region cases only where useful and
stable. No new craft or configuration changes are needed. Supported
browsers, permission refusal and revocation, sustained resource behavior
and the other [activation gates](PR14_DIRECT_KRPC_PROVIDER.md#maintainer-gates)
remain subject to review. Live radio paths, DSN and antenna parity and
public deployment have not been validated.

## Pause decision and independent work

The provider is implemented and its earlier synthetic suites passed.
The maintainer validated modded inventory and the reported 1× workloads
in this installation. PR 14 remains incomplete pending correctness,
lifecycle and browser checks. Keep #129 draft and unmerged. PR 15 live
Signals and PR 20 live countdowns remain conditional and deferred.

Under the [existing roadmap](../V2_ROADMAP.md#phase-5--signals-and-conditional-telemetry),
PR 16 Body Library can proceed independently from the current
`develop/v2.0.0`. Design exploration (16A) is next. Implementation
(16B) needs separate approval. Neither phase starts in this checkpoint.
PRs 17–19 cover manual campaign persistence, Timeline/interventions
and cross-workspace integration without requiring the direct provider.
PR 21 reference-import research remains optional and nonblocking.
Compatible PR 22 hardening can begin independently. Final release
validation remains gated. The maintainer will decide later whether kRPC
ships in v2.0.0 or a subsequent release.

When independent development has advanced, compare the feature branch
with the then-current development ref. Review the integration approach
before reconciling changes and revalidate affected boundaries. Preserve
the tested revision and record the revision used for any follow-up.
Avoid force-pushing or merging unfinished work into development. A
documentation commit or independent progress alone does not require
repeating successful benchmarks.
