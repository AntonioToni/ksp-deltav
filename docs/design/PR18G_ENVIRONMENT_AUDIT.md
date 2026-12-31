# PR 18G Stage A — Codex Cloud storage and validation headroom

Refs [#140](https://github.com/AntonioToni/ksp-deltav/issues/140) and [#112](https://github.com/AntonioToni/ksp-deltav/issues/112). Investigation only.

**Conditional go for a small PR 19 validation loop with existing tools. Hold an install, an additional full checkout or a large local trace campaign on this volume.** The first post-setup observation gave the user **43.516 MiB** on the block-backed overlay. Even two existing result archives together exceed that. The short workflow passed in isolated memory-backed storage. No pre-existing output qualified for deletion. **Block space reclaimed was 0 B.**

## What was measured

The existing clean #142 worktree was at `c7564da3f2bf530f1a238b585d561f0a9c2b12aa`. First observations preceded any fetch, package command, build or browser. After inventory and the no-op cleanup, a targeted Git fetch supplied the missing squash `07da4f42390c20a548005a5c325f1c8e50a260d6`. Its sole parent was `784225ca73daaee5b722dedecdb10890c672ad3a`. Both reviewed and squashed trees were `f7a2e21f5b142251fbdfdf34ddd890112f8b3317`, with an empty direct diff. The squash was the development tip, so there were no intervening changes. No checkout switch was needed.

High confidence in **user-available block pressure** here. Moderate confidence that accumulated project material is a major contributor. There are several generations of registered work, copies with matching lockfiles, large installations and retained diagnostics. **Old site builds matter at the margin** (127.42 MiB visible across 29 directories, nearly three times the opening headroom) but represent only 1.7% of reported use at face value. They cannot explain most of it. Exact writable-layer charges and prior session boundaries are unknown.

The [performance audit](PR18C1_PERFORMANCE_AND_TEST_AUDIT.md), [context actions](PR18D_CONTEXT_ACTIONS.md) and [spatial relay](PR18F_SPATIAL_RELAY_PLACEMENT.md) provide context. Reported startup samples for #138, #139 and #142 were about 71/20, 19/70 and 49 MiB respectively. Mount identity was not recorded consistently. Neither a trend nor a Cloud-wide quota follows. The separate review sandbox is outside this census.

## Volumes and availability

MiB means 1,048,576 bytes. Both volumes had 4,096-byte allocation units. Values below use user-available blocks. Independent minima may be from different samples.

| Volume | Capacity MiB | Initially used MiB | Available MiB | Free / total inodes |
| --- | ---: | ---: | ---: | ---: |
| W · overlay | 8,027.465 | 7,558.352 | 43.516 | 155,189 / 524,288 |
| T · temporary shared memory | 4,984.109 | 0 | 4,984.109 | 1,275,917 / 1,275,932 |

| Boundary | W available B | W free inodes | T available B | T free inodes |
| --- | ---: | ---: | ---: | ---: |
| Post-setup | 45,629,440 | 155,189 | 5,226,217,472 | 1,275,917 |
| First dry run | 45,576,192 | 155,186 | 5,226,217,472 | 1,275,917 |
| Second dry run, no removals | 45,621,248 | 155,186 | 5,226,217,472 | 1,275,917 |
| Workload entry | 45,625,344 | 155,188 | 5,226,217,472 | 1,275,916 |
| Sampled workload minima | 45,469,696 | 155,182 | 5,206,151,168 | 1,274,972 |
| Before temporary session ended | 45,473,792 | 155,185 | 5,216,423,936 | 1,275,486 |
| Fresh observation after validation | 45,625,344 | 155,188 | 5,226,217,472 | 1,275,917 |

- W was shared by the checkout, common Git store, workspace parent, physical dependency targets, normal output locations and default temporary directory. Root, home, default caches and system tools reported the same device and counters through read-only sandbox views. Count capacity once. The image layers, host backing and writable-layer breakdown were unavailable.
- Initially W had 491,900,928 B free in total. The 446,271,488 B gap between free and available is inaccessible to this user. Reservation, overlay accounting and owner quotas cannot be separated from these counters. No explicit user quota reading was available. Inodes had 29.6% headroom.
- T was a separate, writable tmpfs. A private directory was absent on the next command. Use one session for short-lived outputs. Its apparent capacity competes with the cgroup memory budget. A fresh mount view cannot prove reclamation on an earlier mount.

## Inventory and retention

Approximate MiB from allocated blocks and apparent lengths, without following symlinks. Count is roots or files as labeled. Registered roots exclude nested worktrees and the shared Git directory is counted once. Scratch excludes three registered roots. The groups below are disjoint within this census. Every row is on W and has **0 MiB authorized recovery**.

| Category | Count | Allocated | Apparent | Why retained |
| --- | ---: | ---: | ---: | --- |
| Root dependencies | 3 installs | 2,010.89 | 1,336.55 | Serve 14 worktrees including 11 links |
| Scratch dependencies | 11 physical roots | 1,051.73 | 807.97 | Includes partial/tool installations, earlier tasks |
| Other scratch | 11,005 files | 744.97 | 725.72 | Includes database-like files, origin uncertain |
| Registered source and directory overhead | 14 roots | 711.05 | 679.58 | Tracked work and sparse checkouts |
| Scratch runtime component | 1 tool family | 628.62 | 618.34 | Tooling, no verified recovery path |
| Scratch documentation paths | 7,190 files | 575.30 | 561.23 | Copies and potential evidence |
| Other scratch archives | 59 files | 399.34 | 399.23 | May contain unique diagnostics |
| Scratch Firefox component | 67 files | 295.04 | 294.89 | Browser-like tree, usability unknown |
| Other scratch images and HTML | 5,279 files | 192.21 | 184.05 | Includes possible exports and review evidence |
| Scratch test results | 3 roots | 188.07 | 188.02 | Preserve failures |
| Scratch npm content cache | 1 root | 140.22 | 138.34 | Reuse and offline needs unknown |
| Scratch source and test paths | 13,990 files | 135.40 | 135.40 | Mixed earlier projects and tooling |
| Common Git metadata and history | 1 store | 114.68 | 109.41 | All registrations, branches and objects |
| Registered test results | 5 roots | 96.97 | 96.93 | Seven ZIPs alone account for 96.78 MiB |
| Scratch site outputs | 18 dirs | 78.72 | 74.04 | 17 adjacent to matching lockfiles, earlier tasks |
| Registered site outputs | 11 dirs | 48.70 | 45.70 | Includes the current reference build |
| Nested project dependencies | 1 install | 42.93 | 41.19 | Independent lock and purpose |
| Registered tool caches | 3 roots | 23.56 | 22.49 | Vite and incremental data shared via links |
| Other local files | 139 files | 17.50 | 17.15 | Protected local state |
| Registered and scratch Wrangler state | 9 + 7 roots | 13.57 | 10.41 | Local state, includes generated maps |

The three largest individual rows are the two dependency groups and mixed scratch. Among separately identifiable contributors, repeated documentation is also substantial (611.18 MiB in registered trees plus 575.30 MiB in scratch). There is **no positive recovery ranking**. Dependency reuse, extra checkouts and scratch archives all tie at zero under this authorization. A directory name, file age, equal size or ignore rule establishes no ownership.

### Reconciliation and provenance

- Registered roots total 3,076.39 MiB and additional scratch about 4,433.09 MiB. Subtracting these from initial reported use leaves **48.88 MiB arithmetically unexplained**. Default temporary storage also showed 407.84 MiB, including a project-named npm cache of 279.92 MiB, 34.92 MiB of ZIPs under project-like roots and 55.75 MiB under Playwright-like names. Including that view already exceeds reported use by about **359 MiB**, before system tools. Visible allocations are not a physical ledger. Lower layers, shared extents, differing mount views, protected areas and snapshot timing preclude a physical residual estimate. No deleted-open descriptor was visible in the observing process. Other users' descriptors and host layers were outside scope.
- System Chromium accounted for 494.66 MiB and the selected Node executable 121.07 MiB in read-only views. The default npm directory had only 0.05 MiB of logs. No default Playwright browser cache, local bundled browser directory, matching revision directories in scratch or standard user pnpm/Yarn store was identified. A scratch browser component does not prove a second usable revision. No recovery download was tested.
- All 14 worktrees had identical root lockfiles and no pending tracked or non-ignored changes. Ten branch checkouts and four detached heads were registered. Four trees were sparse. No checkout operation, registered worktree lock, index lock or stash surfaced. One common lock-like file was left alone. There was no visible additional top-level project clone. Root dependency allocations excluding caches were 658.47, 658.80 and 693.61 MiB, serving 2, 2 and 10 roots. All three matched the lock on five sampled tool versions. Scratch held 21 matching lockfile copies, 43 dependency links and two matching-lock physical directories of very different sizes. These observations cannot establish when installs ran or whether every package is available offline.
- The full reviewed Git tree has 1,677 blobs by path (93.67 MiB) and 1,663 unique IDs (92.28 MiB). Duplicate payload is only 1.39 MiB. Gallery assets account for 85.82 MiB, prototypes about 0.63 MiB and fixture-named paths about 0.06 MiB in the path classification. The largest blob is the planner preview (880,968 B). No separate benchmark-named tree surfaced. Standalone report and coverage roots were absent in the registered trees. Profiles and benchmark exports could not be separated reliably from diagnostics. In the actual checkouts gallery paths occupy 593.12 MiB across revisions. Preserve credits, fixtures, canonical screenshots and reports.
- Before fetching, the non-shallow shared store had 1,843 loose objects (51.72 MiB), one pack with 4,168 objects (58.69 MiB) and no missing objects in a bounded walk of 5,990 reachable objects. No alternate store was configured. Current blob storage estimates were 86.61 MiB and other reachable blobs 17.98 MiB including branch history. Delta bases and metadata make these estimates unsuitable as deletion budgets.

<details>
<summary>Per-worktree split, allocated MiB</summary>

Revision keys identify registrations without machine paths. D indicates detached. Local means ignored or other local state including results and Wrangler, excluding the build, physical installs and their caches. A/B/C identify shared installation targets.

| Revision | Source | Site | Local | Dependency |
| --- | ---: | ---: | ---: | --- |
| 314ad403c | 67.53 | 4.34 | 98.61 | A |
| c7564da3f | 17.26 | 4.55 | 2.84 | → C |
| d487c4624 D | 9.91 | 4.51 | 0.86 | → C |
| 9fb788d94 | 9.95 | 4.51 | 1.42 | → C |
| 1134b1c7f | 62.29 | 0 | 0 | → A |
| 4d4b557be | 64.33 | 4.38 | 15.81 | B |
| 6d8dac863 | 64.47 | 4.38 | 0.45 | C |
| 3f59936f9 | 71.66 | 4.38 | 0 | → C |
| f17ced4ce | 77.48 | 4.51 | 1.95 | → C |
| c0a65b31b | 90.00 | 4.51 | 0.54 | → C |
| cb5e96d4a D | 64.32 | 0 | 0 | → C |
| 77441a0f2 D | 39.97 | 4.14 | 0 | → C |
| 720565fb3 D | 62.29 | 0 | 0 | → B |
| e15dffa64 | 9.58 | 4.51 | 2.11 | → C |

</details>

### Dry run and actual cleanup

Before cleanup, list the candidate root, volume, owner/run, successful canonical result, reproducible inputs, allocated bytes and retention reason. Reject links, multiple links, mixed trees, nested repositories, mount crossings, live users and ambiguous paths. Check the effective Git index, locks and all registrations. Recheck identity, containment and inactivity immediately before any authorized disposal. Repeat the inventory and available-block/inode readings. Never infer eligibility from `.gitignore`.

1. First and second manifests were empty. Builds are inside existing registered checkouts or earlier task directories. Scratch includes archives, toolchains and potentially unique evidence. User files, caches, dependencies, state, Git data and failure artifacts stayed protected. **0 B removed**. The 45,056 B rise between readings with no deletion was background variation.
2. The successful workload left **9,793,536 B** allocated in a private T output tree (430 entries). The workload manifest covered only this session's temporary build, compiler metadata, isolated server, runner and successful test output. No failed test, archive, link, nested Git tree, nested mount or active direct child remained. The tree identity and containment were rechecked. Allowing the private session to end required no removal command. The next view was empty. W gained no attributable space.
3. All 14 heads and 11 dependency links were preserved. Current build, server state and dependency cache entries retained their files. One Vite directory timestamp changed. No new worktree or user change appeared. The report uses a branch from the verified development tree without changing the #142 checkout.

## Small workload

Node 24.22.3, npm 11.19.1, TypeScript 6.0.3, Vitest 5.1.2, Vite 8.4.0, Playwright 1.65.1 and system Chromium 156.0.8078.79. Existing installation only. No package install, browser download, live service or full shard.

Budget for this probe was 512 MiB of temporary growth. The existing site was about 4.55 MiB. Four failures at the largest registered ZIP size would take about 93 MiB, leaving room for intermediate traces, reports, profiles, compiler output and caches. This estimate does not bound every possible failure. The command required over 4,000 MiB free on T and under 4,000 MiB current memory to start. Sampled stop conditions included W at or below 28 MiB or 30,000 inodes, 512 MiB exceeded on T, T at or below 4,000 MiB, memory at or above 5,900 MiB or an OOM kill. No guard fired. These are local precautions, not a platform limit.

| Sequential phase | Wall s | W low MiB | T peak used MiB | Peak memory MiB | CPU s | Throttled periods | Throttled s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 55 unit tests, 2 files | 2.63 | 43.50 | 1.01 | 2,354 | 3.66 | 0/26 | 0 |
| Application types | 19.79 | 43.37 | 1.53 | 2,962 | 30.98 | 30/198 | 0.78 |
| Node types | 1.30 | 43.45 | 1.58 | 2,345 | 2.30 | 7/13 | 0.20 |
| Production bundle | 1.41 | 43.36 | 7.38 | 2,499 | 2.37 | 6/15 | 0.41 |
| Production Chromium, 4/4 | 25.35 | 43.37 | 19.14 | 3,887 | 47.78 | 210/254 | 15.30 |

First attempts passed. Vitest ran `spatialRelay.test.ts` and `mapViewport.test.ts` with caches disabled. Both strict TypeScript projects used separate incremental output files. Vite built the Cloudflare target to a fresh directory. All 174 relative names and SHA-256 digests matched the existing 4,443,139-byte site. The config runner deprecation and large-chunk warnings remain.

A disposable config inherited the production projects, limits and failure tracing. It redirected the test and server roots, ran the installed Wrangler directly on loopback with the repository config and used the isolated site. The [Signals local Path exclusion](../../e2e/spatial-placement.spec.ts) took 8.1/5.8 s and [compact Rouqea reflow/reveal](../../e2e/kcalbeloh-overview.spec.ts) 9.0/8.5 s on desktop/Pixel 7 emulation respectively. Two workers, zero retries, normal assertions. Playwright reported 24.4 s. Overlapping test durations and wall time include startup and teardown. No application latency inference or one-worker comparison was needed.

Cgroup v2 reported 200,000 µs per 100,000 µs, three eligible logical CPUs and two CPU equivalents. Initial counters showed 96,938 throttled periods of 196,071 and 7,431,358,307 µs throttled. The browser batch encountered throttling in 82.7% of periods. That fraction cannot be converted to wall time lost.

Memory started at 1,874 MiB of 8,192 MiB with a pre-existing 4,436 MiB peak. Initial anonymous/file/shared memory was 69/947/891 MiB. Shared memory overlaps file accounting and exceeded the empty private T view. Sampled browser maxima were 1,491/1,441/952 MiB respectively. Observed total memory rose about 1,735 MiB from workload entry and returned to 2,300 MiB after validation. The lifetime peak stayed unchanged. No swap use, memory maximum events, OOM or kills. The process counter was uncapped with zero limit events. An aggregate pre-run sample included 2,521 same-UID zombie entries. Their origin was unverified. No process intervention was attempted. The 250 ms samples can miss spikes. For the next similar run allow at least 3 GiB of current memory headroom, reserve separate durable space for failures and remeasure. The largest sampled temporary use was 19.14 MiB with successful tests only. A 512 MiB working allowance for this small batch on writable disk would leave margin under the observed trace-size assumption. W alone did not have it. Never divert an unbounded run to RAM.

## Reproduction and follow-up

Use the [development guide](../DEVELOPMENT.md) and [roadmap](../V2_ROADMAP.md). At the next independent task start, before package commands or fetch, compare these read-only observations locally. Substitute neutral labels for paths in any shared output.

```sh
export GIT_OPTIONAL_LOCKS=0 GIT_NO_LAZY_FETCH=1
git status --porcelain=v1 -b
git rev-parse HEAD --git-common-dir
git worktree list --porcelain
git count-objects -vH
git ls-tree -lr HEAD
for p in . "$(git rev-parse --git-common-dir)" .. "$HOME" "$HOME/.npm" \
         "$HOME/.cache" node_modules dist / /tmp "${TMPDIR:-/tmp}" /dev/shm
do
  test -e "$p" || continue
  df -B1 -T "$p"
  df -i "$p"
  findmnt -n -o FSTYPE,MAJ:MIN -T "$p"
  stat -f -c '%S %b %f %a %c %d' "$p"
done
for f in cpu.max cpuset.cpus.effective cpu.stat memory.max memory.current \
         memory.peak memory.events memory.swap.current memory.swap.max
do
  test ! -r "/sys/fs/cgroup/$f" || cat "/sys/fs/cgroup/$f"
done
```

For authorized roots only, use a bounded, one-level-first walk with `lstat`, no link following, mount exclusion, device/inode deduplication and separate sums of `st_blocks * 512` and `st_size`. Cap each root (150,000 entries here). Exclude nested registrations before adding worktrees. Compare revision, root count, link targets, lockfile identity, cache sizes and available blocks with a second session at the same revision. A different mount view alone cannot establish whether the same underlying data was reused. Ask the owner for setup, maintenance and restore boundaries. No visible repository script or observed provisioning run establishes whether this is an image, snapshot restore or a retained writable workspace. There is no evidence for persistent savings.

To repeat the probe, isolate temporary and home directories, compiler metadata, bundle, browser output and local server state under a fresh bounded root. Choose a durable failure sink first. Use the existing binaries with Vitest `run --no-cache --no-fsModuleCache` on the two named files, then `tsc --project` for each app/node config with `--incremental --tsBuildInfoFile` pointing inside that root. Use `VITE_DEPLOY_TARGET=cloudflare` and `vite build --outDir` for its isolated site. The probe used `--configLoader runner` for Vitest and Vite. Inherit the production Playwright config, serve that site as `dist` beside a copy of the Wrangler config, and select the two linked specs with `--grep 'local Path explains the planetary exclusion|keeps Rouqea selectable beside the controls' --workers=2 --retries=0`. Preserve the existing assertion and tracing policies.

### Stage B priorities, all deferred

| Order | Owner and proposal | Expected benefit | Risk / effort |
| --- | --- | --- | --- |
| 1 | Environment owner and repo · record setup counters and require preflight before large work | Avoid failures when even two traces exceed available space | Low / small |
| 2 | Environment owner · review provisioning, lockfile + Node/platform-keyed installation reuse, separate writable compiler caches | Two additional registered installs represent about 1.3 GiB gross. Verify offline recovery and native tool compatibility first | Medium / medium |
| 3 | Workspace owners · register scratch purpose and expiry, prefer sparse worktrees and review finished sessions individually | Reduce repeated source, galleries and tool copies. Keep detached work and dirty state safe | High deletion risk / medium |
| 4 | Repo and environment owner · route transient builds to isolated roots, retain failed traces durably, review duplicate npm stores and required browser revisions | Prevent accumulation of 127 MiB of builds and multiple cache copies. Keep a working browser and offline tools | Medium / medium |
| 5 | Repo · audit readiness at actual camera fit (#139) and exposed SVG hit testing (#142), review missing ignore patterns for local exports | Fewer avoidable failure traces. Keep assertions, tracing and full CI coverage | Low / medium |
| 6 | Repo · investigate asset deduplication only when attribution and historical references survive | At most 1.39 MiB of same-ID repeats across the current tree. Low priority | Medium / medium |

No provisioning change, automatic cleanup policy, CI adjustment or implementation of the next roadmap item is included.
