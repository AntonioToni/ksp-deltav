# How many independent plans fit?

**Keep eight per campaign and one combined copy per mission for v1.** At eight, the Stock example preserves eight complete trips. Splitting each into three single-section copies would cover two complete trips plus two partial sections and require separate owners. Combining the sections also avoids repeating shared radio settings and system evidence. A ninth small Stock copy would fit the byte budget easily. The current count is a real constraint on longer campaigns.

If review establishes demand beyond eight, evaluate **16 with the same byte and shape guards** behind a versioned compatibility decision. It would double Stock coverage and reach the effective ceiling for both custom fixtures here. A fixed 32 or 64 would help more small plans, with more potential validation work on every load and save. A byte-led policy with a defensive count such as 64 has the same arithmetic as that fixed ceiling but less predictable space for the next edit. No sample establishes typical player behavior or acceptable device cost above eight.

## What was measured

[Model and fixtures](model.ts) · [Reader and writer checks](limits.test.ts) · [Existing boundary probes](../plans/copies.test.ts)

Each profile starts from a real empty-copy campaign with all intended owners and events. [`encodeBackup`](../../../../src/campaign/backup.ts) measures the whole compact UTF-8 envelope, including system evidence. The model measures the difference after one real [`attach-snapshot`](../../../../src/campaign/model.ts) per section combination, including its 115 bytes of association and field overhead. It counts JSON values via the parser's reviver, including arrays, objects and root. IDs and revisions have fixed widths. Generated timestamps have 13 digits.

**Only the eight-copy rows were accepted and round-tripped.** All other rows project the measured increments in order. No modified codec, oversized export or higher production limit was used. Repeating sibling subtrees preserves maximum depth and string length. Each plan and the initial document already pass the 512 KiB plan, depth 32, text 16,384 UTF-16 unit and other structural checks. Total bytes and total JSON values can still bind independently.

- **Combined** uses 24 Stock trip owners, one 3,920-byte plan each for Mission, Network & Deployment and dated Signals. **Split** asks for the same 24 trips across 72 owners, cycling single sections of 1,691, 1,526 and 2,013 bytes. A second attachment to the same mission actually fails even below eight. At caps 8 / 16 / 32 / 64, splitting covers 2 / 5 / 10 / 21 complete trips. A 100-mission campaign has room for only 33 complete groups of three owners even with sufficient copy slots.
- All other fixtures have 100 owners. **OPM** uses all three sections for Sarnus, 3,487 bytes. **Atlas** repeats the complete 162,634-byte Duna Atlas custom Mission plan. The required custom attachment travels each time. **Shape** stresses structure with 30 one-character assumptions per maneuver on a separate valid custom import, 79,484 bytes per plan.
- **Mixed** cycles Combined, Mission, Network & Deployment and Signals within Stock. The sparse case includes the edited repeated-Mun route and three anchored releases. **Dense** fills four owners to 500 events each with additional 700-character log notes. **AtlasLogs** adds the route and 160-character logs to Atlas, also reaching 2,000 events. The logs include multibyte text. Mission titles, notes and the demand scenarios are synthetic.

## Compact campaign cost by proposed count

Numbers in the third column are requested / feasible **copies**. Costs and remaining space refer to the feasible prefix. Count means the selected ceiling was reached, demand means all requested copies fit. Bytes and values mean the next copy exceeds 2,097,152 bytes or 100,000 values. AtlasLogs reaches eight with too little space for a ninth even if count were relaxed.

| Profile | Cap | Wanted / fit | Bytes used | Bytes free | JSON values | First stop |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Combined | 8 | 24 / 8 | 38,022 | 2,059,130 | 1,891 | count |
| Combined | 16 | 24 / 16 | 70,302 | 2,026,850 | 3,523 | count |
| Combined | 32 | 24 / 24 | 102,582 | 1,994,570 | 5,155 | demand |
| Combined | 64 | 24 / 24 | 102,582 | 1,994,570 | 5,155 | demand |
| Split | 8 | 72 / 8 | 26,387 | 2,070,765 | 1,201 | count |
| Split | 16 | 72 / 16 | 41,471 | 2,055,681 | 1,924 | count |
| Split | 32 | 72 / 32 | 70,987 | 2,026,165 | 3,337 | count |
| Split | 64 | 72 / 64 | 130,671 | 1,966,481 | 6,196 | count |
| OPM | 8 | 100 / 8 | 45,989 | 2,051,163 | 2,176 | count |
| OPM | 16 | 100 / 16 | 74,805 | 2,022,347 | 3,608 | count |
| OPM | 32 | 100 / 32 | 132,437 | 1,964,715 | 6,472 | count |
| OPM | 64 | 100 / 64 | 247,701 | 1,849,451 | 12,200 | count |
| Atlas | 8 | 100 / 8 | 1,317,314 | 779,838 | 24,711 | count |
| Atlas | 16 | 100 / 12 | 1,968,310 | 128,842 | 36,747 | bytes |
| Atlas | 32 | 100 / 12 | 1,968,310 | 128,842 | 36,747 | bytes |
| Atlas | 64 | 100 / 12 | 1,968,310 | 128,842 | 36,747 | bytes |
| Mixed | 8 | 100 / 8 | 38,830 | 2,058,322 | 1,732 | count |
| Mixed | 16 | 100 / 16 | 58,050 | 2,039,102 | 2,674 | count |
| Mixed | 32 | 100 / 32 | 96,490 | 2,000,662 | 4,558 | count |
| Mixed | 64 | 100 / 64 | 173,370 | 1,923,782 | 8,326 | count |
| Dense | 8 | 100 / 8 | 1,898,249 | 198,903 | 21,602 | count |
| Dense | 16 | 100 / 16 | 1,917,469 | 179,683 | 22,544 | count |
| Dense | 32 | 100 / 32 | 1,955,909 | 141,243 | 24,428 | count |
| Dense | 64 | 100 / 64 | 2,032,789 | 64,363 | 28,196 | count |
| AtlasLogs | 8 | 100 / 8 | 2,080,431 | 16,721 | 44,723 | count |
| AtlasLogs | 16 | 100 / 8 | 2,080,431 | 16,721 | 44,723 | bytes |
| AtlasLogs | 32 | 100 / 8 | 2,080,431 | 16,721 | 44,723 | bytes |
| AtlasLogs | 64 | 100 / 8 | 2,080,431 | 16,721 | 44,723 | bytes |
| Shape | 8 | 100 / 8 | 652,114 | 1,445,038 | 63,527 | count |
| Shape | 16 | 100 / 12 | 970,510 | 1,126,642 | 94,971 | values |
| Shape | 32 | 100 / 12 | 970,510 | 1,126,642 | 94,971 | values |
| Shape | 64 | 100 / 12 | 970,510 | 1,126,642 | 94,971 | values |

The thirteenth Shape copy would exceed the JSON value guard with more than 1 MiB still free. Even the 64-copy Dense projection leaves just 64,363 bytes for later edits. Space in an exported document is separate from browser quota. A valid proposal can still fail at commit. Keep the draft and support review or retry after safe recovery.

## Actual v1 acceptance and rollback

Every profile accepted eight and refused nine. Replacement at eight preserved the association, rotated its revision and left the count full. Removal allowed a new association on another mission. The [historical tests](../plans/README.md#bounds-and-recovery) also cover 524,288 vs 524,289 plan bytes, 2,097,152 vs 2,097,153 document bytes, a valid plan that exceeds remaining room and 100/101 missions, 500/501 events per mission, 2,000/2,001 total. No automatic eviction, pruning, pack substitution or deduplication is safe.

Raising a constant would create documents that old v1 readers reject. [`readSlot`](../../../../src/campaign/database.ts) treats a failed decode as a corrupt row. An older client could lose ordinary access to a valid newer save. Keep writing readable v1 within old bounds. Before permitting larger saves, design explicit newer-version handling, old-tab write exclusion and a rollback drill. Preserve an untouched original and a verified compatible backup. Never silently trim extra copies for downgrade.

## Validation, restore and export on eight accepted copies

[Isolated Chromium runner](measure.mjs) · [Probe](probe.ts). Run from the repository root with locked dependencies and Chromium installed.

```sh
node_modules/.bin/vitest run --config docs/design/pr19a-prototype/vitest.config.mts capacity/limits plans/copies --maxWorkers=1 --reporter=verbose --silent=false
node docs/design/pr19a-prototype/capacity/measure.mjs
```

Chromium 154.0.8037.57, Linux, headless. Each cell gives first operation / warm median / warm nearest-rank p95 in milliseconds from `performance.now()`, one first cycle plus 20 warm cycles per profile. Setup builds fixtures and prepares compatibility before the first cycle. These are operation timings, excluding rendering, launch, setup and cleanup. The runner took 26.365 s wall time.

| Profile | Decode and check system | Inspect and commit restore | Export |
| --- | ---: | ---: | ---: |
| Combined | 14.4 / 6.25 / 10.3 | 68.2 / 22.2 / 40.8 | 11.5 / 9 / 13.7 |
| OPM | 42.2 / 13.1 / 22.5 | 104.4 / 53.05 / 80.7 | 12.1 / 18 / 31.5 |
| Atlas | 109.9 / 92.5 / 104.4 | 302.6 / 232.8 / 295.3 | 144.3 / 108.15 / 162.2 |
| Dense | 27.4 / 16.95 / 23.2 | 140.3 / 113.3 / 193.9 | 43.9 / 29 / 47.3 |

Each profile ran in a fresh disposable context with only a fulfilled blank loopback document and study-prefixed keys. All 84 restores re-exported identical strings. The [repository](../../../../src/campaign/repository.ts) performed 84 restore writes plus 84 cleanup tombstones. Atlas also installed its fixture once in isolated localStorage. Restore and export include their own verification. Repeated custom validation cost more than the larger Dense document on this machine. Do not extrapolate linearly to larger limits.
