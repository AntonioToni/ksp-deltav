# v1.3.0 regression baseline

Measured 13 December 2026 against [Planning & Sharing](https://github.com/AntonioToni/ksp-deltav/releases/tag/v1.3.0).
Tag `v1.3.0`, GitHub `main` and the initial integration branch all resolved to
[`77441a0f24166581e06b5585483e61e7192763f2`](https://github.com/AntonioToni/ksp-deltav/commit/77441a0f24166581e06b5585483e61e7192763f2).
These checks describe released behavior. They make no claims about real flight
accuracy, browser-to-game connectivity or future performance budgets.

## Test environment and reproduction

Local detached release checkout on Debian 13.7 x86-64, Linux 6.18.64,
virtual Xeon Platinum 8370C at 2.80 GHz, three visible CPUs, a two-CPU quota
and 8 GiB cgroup memory. Node 24.22.3, npm 11.19.1, TypeScript 6.0.3,
ESLint 10.16.0, Vite 8.4.0, Vitest 5.1.2, Wrangler 4.172.1,
Python 3.12.14, Playwright 1.65.1 and system Chromium 156.0.8078.79.
Installed package versions matched the lockfile. A separate clean `npm ci`
with a writable npm cache also succeeded. No game, live profile or credentials
are needed. Use a disposable checkout with writable npm and Wrangler caches.

```sh
git worktree add --detach ../baseline-v1.3.0 v1.3.0
cd ../baseline-v1.3.0
git rev-parse HEAD
npm ci
export VITE_DEPLOY_TARGET=cloudflare WRANGLER_SEND_METRICS=false
unset VITE_PREVIEW_PR_NUMBER
npm run lint
npx tsc -b --force
npm test
npm run test:deployment
npm run build
# Local provenance for the offline stamp/package check only.
export CF_SOURCE_SHA=$(git rev-parse HEAD) GITHUB_SHA=$(git rev-parse HEAD)
export GITHUB_RUN_ID=1 GITHUB_RUN_ATTEMPT=1
node .github/scripts/cloudflare-build.mjs stamp production
node .github/scripts/cloudflare-build.mjs package production
export REGRESSION_MODE=full REGRESSION_SPECS='[]'
for REGRESSION_PROJECT in desktop mobile; do
  for REGRESSION_SHARD in 1/2 2/2; do
    export REGRESSION_PROJECT REGRESSION_SHARD
    node .github/scripts/run-regression-shard.mjs || exit 1
  done
done
diff -qr dist cloudflare-build-artifact/site
```

Install Chromium if needed as described in [Development](DEVELOPMENT.md).
The local commands exercise the same shard runner and static server. Hosted
jobs additionally download and verify the actual uploaded artifact independently.

| Release evidence | Result |
| --- | --- |
| Local lint, forced project type check, production build | Passed. Existing Vite large-chunk warning. |
| Local Vitest | 81 files, 1,898 tests passed. Unit and integration coverage share this command. |
| Local deployment tooling | 56 Node and 23 Python tests passed. Local stamp, package and static digest verification passed. |
| [Release production workflow](https://github.com/AntonioToni/ksp-deltav/actions/runs/49104594131), attempt 1 | Desktop shards 306 + 305 passed, mobile 306 + 305 passed. Two preview-only skips per project. Production regression, deploy and live receipt verification succeeded. |
| [Managed CodeQL](https://github.com/AntonioToni/ksp-deltav/actions/runs/49104593181) | Actions and JavaScript/TypeScript analyses passed. |
| [Release PR live preview](https://github.com/AntonioToni/ksp-deltav/actions/runs/49100888032) and [cleanup](https://github.com/AntonioToni/ksp-deltav/actions/runs/49104594279) | 38 live smoke passes and successful close reconciliation on the main-based PR. |

The full browser counts above come from the release jobs. In the local replay,
Wrangler first needed a writable configuration directory. The two-worker
desktop run was stopped after a 30 s timeout in `antenna-arrays.spec.ts:241`
(17 passed, two interrupted). That case, both interrupted atmospheric cases
and the indexing and storage checks passed on both projects with one worker
(10/10). Keep CI timeouts and shard selection unchanged. Do not count this
local subset as a second complete run.

Local and live production receipts agree on the source/build SHA and
`siteDigest` of
`9b3121111e119cbaf4e36241d9ab510011d184f6e837449086ca6fc96ac5ca93`.
The digest covers sorted asset paths, SHA-256 values and sizes, excluding
the run-specific receipt. Compare the digest and actual assets across builds.
Run IDs, receipt bytes and ZIP metadata can legitimately differ.

## Calculation fixtures

Use [the existing validation record](VALIDATION.md) for source pins, independent
oracles and model limits. The registry contains **three bases and four
compositions**. Kcalbeloh is an add-on with a wormholes setting. There is
no standalone Kcalbeloh or separately named “portals” pack.

| Configuration ID | Representative tested route | Expected m/s |
| --- | --- | --- |
| `stock` | Kerbin surface → Kerbin orbit → Mun surface | 5,120 out, 10,240 round trip |
| `opm` | Kerbin surface → Sarnus orbit → Tekto surface | 11,927 out, 23,854 round trip |
| `rss` | Earth surface → Earth orbit → Moon surface | 14,660 out, 29,320 round trip |
| `stock-kcalbeloh` | Stock + Kcalbeloh, wormholes on, home surface → orbit → home with default reentry | 3,400 |
| `opm-kcalbeloh` | OPM + Kcalbeloh, wormholes on, same home round trip | 3,400 |
| `stock-kcalbeloh-no-wormholes` | Stock + Kcalbeloh, Suluco surface → Suluco orbit → Tot surface | 3,931 out, 7,862 round trip |
| `opm-kcalbeloh-no-wormholes` | OPM + Kcalbeloh, same local itinerary | 3,931 out, 7,862 round trip |

The first three rows use unadjusted graphs in
[orderedMission](../src/utils/orderedMission.test.ts).
[Configuration tests](../src/data/kcalbelohConfigurations.test.ts) check both
disabled compositions, including disconnected systems. The
[snapshot matrix](../src/planning/snapshots.test.ts) exercises **all seven**
through home surface → home orbit → surface with default assistance before
reserve. With its exact inputs, the six Kerbin cases give 3,400 m/s,
5,658.264769 s relay period, clear deployment, 31,723,862,095.726 m endpoint
distance, 0.895385516839 signal and 98.83732286 bit/s. RSS gives 18,000 m/s,
5,668.144414 s, blocked deployment, 142,044,252,526.598 m, 0.028888357591
and 164.99752322 bit/s. Compare these fixed release values as well as equality
before and after the JSON/URL round trip.

| Existing fixture | Landmark |
| --- | --- |
| [Atmospheric assistance](../src/utils/atmosphericAssistance.test.ts) | Duna landing 1,450 → 100 m/s. Ideal capture changes the 250 and 360 m/s legs to zero. Reverse burns stay priced. |
| [Directional allowances](../src/utils/connectionAllowances.test.ts) | 1,234.5 forward + 3,000 reverse = 4,234.5 m/s. Explicit zero works one way while an absent reverse stays unreachable. |
| [Relay and deployment](../src/utils/relay.test.ts) | Three Kerbin relays at 800 km, 5 M relay and 500 k client power. Period 5,538.423582 s, full equatorial coverage, neighbor clearance 100 km. Lower carrier 3,692.282388 s. Injection and each circularization are separately 269.306685 m/s. |
| Same full-rotation surface fixture | Raw best/worst 0.491053785921 / 0.134987789161. Exponent 6 gives 0.014020851264 / 0.000006050161. At 4,500 bit/s, speed 1.5 and floor 0 the rates are 94.640746 / 0.040839 bit/s. |
| [Signal paths](../src/utils/signalPath.test.ts) | Synthetic two-hop raw 0.108, bottleneck efficiency 0.216², science 2 bit/s. PBC Kerbalism Jool → Duna → Kerbin sampled route strength 0.0125–0.5773 versus direct 0.4361–0.7489. |
| [Shared references](../src/data/planetaryReferences.test.ts) | Eeloo resolves to Kerbol in Stock and Sarnus in OPM. A custom Stock copy stays unreviewed and requires explicit preset adoption. |

Radio coverage uses `radioProfileOptions` in the path tests and the existing
radio/array and profile tests for `stock`, `rss`, `rss-cbk`, `pbc`,
`kerbalism`, `rss-kerbalism`, `rss-cbk-kerbalism` and `pbc-kerbalism`.
Custom cases include the [Haven teaching pack](examples/custom-pack.json),
a Stock copy and the small synthetic adoption fixture below.

## Frozen storage samples

[The fixture](../src/planning/fixtures/v1.3.0.json) was captured with the
release's `captureWorkingDraft`, `createNamedSnapshot`, `capturePortablePlan`
and `encodePlan` using synthetic inputs, fixed local IDs, revisions and times.
It groups separate samples for testing. **Do not import the outer object** or
regenerate it with a new writer. The [compatibility tests](../src/planning/v1Compatibility.test.ts)
read these values independently of the current encoder, then compare re-encoded
inputs and evidence.

- Seed `working` at key `current` and `named` by ID in the corresponding
  version 1 stores on a disposable origin. The working copy has an unfinished
  calendar and fixed zero angle. Its named source has only Mission initialized.
- Pass each of `mission`, `relay`, `signals`, `combined` and `custom` as a
  separate JSON plan. Check shared radio projection, null versus zero
  allowances, orbital overrides, adopted versus edited physical values and
  the embedded custom pack. Removing required connection evidence must fail
  even with unchanged planning and reference fingerprints.
- Append `gz` or `raw` to an isolated root URL. Both must decode to
  `mission`. Exercise preview, explicit application, cancellation and reload.
  Check decoded contents independently of compressor byte choices.
- For future migrations, save copies first. Run the upgrade, rollback and
  forward recovery sequence in [Architecture](ARCHITECTURE.md) with a second
  tab and unsupported records. Compare IDs, revisions, absence of unused
  sections and recomputed outputs. The fixtures do not certify a future migration.

## Performance observations

Production emitted one JS asset, `main-5DFeO3HT.js`. It loads on both routes.
The initial map waits for working-plan restoration. Opening Network and
Signals initialized UI and planning slices without another JS request in the
measured sessions. No lazy JS chunk existed to size. Reproduce the byte counts
with Node 24 defaults after a production build.

```sh
node --input-type=module <<'JS'
import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync, brotliCompressSync } from 'node:zlib'
for (const file of readdirSync('dist/assets').filter(name => name.endsWith('.js'))) {
  const bytes = readFileSync('dist/assets/' + file)
  console.log(file, bytes.length, gzipSync(bytes).length, brotliCompressSync(bytes).length)
}
JS
```

Raw **1,274,553 bytes**, gzip **390,212**, Brotli **318,106**. Vite's own
gzip estimate was 393.14 kB. Use the same compressor and settings for future
comparisons. These are local byte sizes, independent of edge encoding and cache.

### Warm engine timings

In a temporary Vitest case on the release, use `performance.now()` around
synchronous calls. Prepare inputs outside timing, assert success afterwards,
discard two warm-ups and record 11 samples. Sort ascending and take the sixth.
For the fast network case time 1,000 calls per sample and divide by 1,000.

| Workload | Median ms per call | Observed range ms |
| --- | ---: | ---: |
| `calculateRelayPlan(example())` from the default Kerbin relay fixture, reuse input, includes deployment | 0.0113 | 0.0090–0.0200 |
| `sampleOrbitalEnvelope` with Stock catalog, Kerbin, Duna, circular flag false | 90.93 | 79.60–191.59 |
| PBC Kerbalism Jool → Duna → Kerbin from the signal path fixture, time `samplePathEnvelope(preparePathEnvelope(stock.bodies, ids, false), model, 1)` | 585.95 | 385.51–738.84 |

Use the “reproduces the PBC Jool” case's exact prepared radio, RA-100,
RA-100 and DSN3, exponent 6.00918, speed 1.5 and floor 1. These synchronous
engine calls exclude React, scheduling and graph rendering.

### Local browser timings

One headless Chromium process against local Wrangler on port 4175. Run
Playwright's Desktop Chrome (1280×720) then Pixel 7 (412×839) presets, eight
fresh contexts each. Discard the first of each group. Measure elapsed
`performance.now()` in the driver around each operation below. Use visible
locator waits, close the context between trials and report median [min–max]
in ms for seven trials. No CPU or network simulation.

| Operation | Desktop | Mobile emulation |
| --- | ---: | ---: |
| Navigate to `/` with DOMContentLoaded, wait for the CommNet relay planner button | 1,720 [1,378–2,334] | 1,788 [1,270–2,432] |
| Click that button, wait for `relay-period` | 592 [444–923] | 608 [396–849] |
| Click the Signals tab, wait for `interplanetary-planner` | 386 [257–557] | 393 [256–434] |

All final views had zero document width overflow. The timings include
automation, local serving and actionability waits. They do not measure
completed background sampling, Core Web Vitals, real phones or public CDN
latency. Virtual CPU contention, caches and garbage collection can vary.
Repeat under comparable conditions before drawing conclusions.
