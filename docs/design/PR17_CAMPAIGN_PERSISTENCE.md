# PR 17 — Campaign persistence and portable backups

[Roadmap](../V2_ROADMAP.md#phase-7--campaigns-and-timeline) · [API](../../src/campaign/index.ts) · [Example backup](../examples/campaign.json) · [Browser tests](../../e2e/campaign-persistence.spec.ts)

Refs [#91](https://github.com/AntonioToni/ksp-deltav/issues/91) and [#112](https://github.com/AntonioToni/ksp-deltav/issues/112).
This is a storage boundary. The public Timeline still shows its empty state.
There is no campaign initialization in the shell, plan restore, workspace
navigation or sharing. There are no campaign links, downloads, server sync,
background notifications or automatic changes to the active system.

## Data and ownership

The [model](../../src/campaign/model.ts) uses lowercase random UUID v4 strings
for both IDs and opaque revisions. Compare revisions for equality. Sorting
them or using wall time to decide which copy wins would be incorrect.

| Owner | Stored fields and rules |
| --- | --- |
| Campaign | ID, revision, name, createdAt and updatedAt in Unix milliseconds, system and ordered missions. Multiple campaigns may share a name and system. |
| Mission | ID, revision, title, optional span with startUT ≤ endUT, ordered events and at most one snapshot. Empty missions are valid. |
| Event | ID, revision, title, status, priority, notes, provenance, intervention, optional utS and optional durationS. |
| Snapshot | Stable association ID, revision and complete portable plan. The mission owns the contents. |

Arrays encode both membership and order. The format has no parent pointers,
parallel order lists or global event registry. The decoder rejects unknown
fields, duplicate IDs and missing required fields. Reordering takes an exact
permutation of the owner's current IDs. A repeated visit gets its own ID.
Moving children between parents is unsupported.

- Status defaults to `planned`. Other manual choices are `active`, `completed`
  and `cancelled`. Priority defaults to `normal` with `low` and `high` alternatives.
- Notes default to the empty string. Provenance defaults to `{ kind: 'manual' }`
  or takes `{ kind: 'source', text }` with nonblank evidence. Intervention
  defaults to false. Render imported names and text as plain text. Never
  execute a note or follow an embedded URL during inspection.
- Missing timing is unknown. A zero-second event at UT 0 has both values.
  [Game time](../../src/utils/gameTime.ts) validates finite UT seconds against
  Kerbin or Earth calendar years 1–9999, including fractions and valid negative
  Earth UT. Durations must be nonnegative and fit from the scheduled start,
  or from the earliest calendar instant if unscheduled. An end beyond the
  supported range is invalid. Spans can overlap freely.
- Wall time only supplies modification metadata. The repository has no
  clock, Signals inspection or live sample dependency. It never advances UT,
  changes status automatically, or generates schedules.

## Consumer contract for PR 18

Import `campaigns` and `observeCampaigns` from [src/campaign](../../src/campaign/index.ts)
only at the point of use. Each operation returns a promise of
`{ status: 'ok', value }` or `{ status: 'error', code, message }`.
Keep the loaded record and the user's draft separate.

```ts
import { campaigns, type LoadedCampaign } from '../../src/campaign'

async function scheduleRotation(base: LoadedCampaign, missionId: string) {
  const mission = base.campaign.missions.find(m => m.id === missionId)
  if (!mission) throw new Error('Review the selected mission.')
  return campaigns.update(base, {
    type: 'add-event', missionId, missionRevision: mission.revision,
    event: { title: 'Crew rotation', intervention: true, utS: 322.25, durationS: 0 },
  })
}
```

- `create(name, packId)` creates an empty campaign for an exact configuration.
  `list()` returns summaries including IDs, names, pack IDs, update times
  and mission counts. It can include individual failures. Treat it as a
  discovery view. It reads rows individually, skips tombstones and does not
  require all packs to be installed. `load(id)` verifies the entire selected
  record and returns a detached `{ campaign, token }`.
- `update(base, change)` applies one [typed command](../../src/campaign/model.ts)
  to authoritative data. It accepts a rename, mission addition or mission
  reorder. Editing or deleting a mission, changing its events or managing
  its snapshot also requires its ID and revision. Event edits and deletions
  require the event ID and revision. Edit commands replace editable fields.
  Include all retained values, since omitted timing is cleared and omitted
  event options reset to defaults. Use the returned record for the next edit.
- `delete(base)` removes one campaign and its children. Review the target
  first. Any edit rotates the campaign revision and local token. Changes to
  a mission or its children also rotate the mission revision. Unchanged
  siblings retain their own revisions. Reordering changes the owner without
  changing child identities.
- `observeCampaigns(check)` returns a disposer. BroadcastChannel messages after
  commit, window focus and pack storage events are hints to re-read the
  authoritative record. Cancel stale reads on selection changes. Preserve
  dirty inputs on `conflict`, show the fresh copy alongside them and let the
  player decide what to reapply. Never retry a stale edit automatically.
  Call the disposer on exit. Writes remain protected without notifications.

The manual clock, editing UI, preparation buffers and overlap evaluation
belong to PR 18. No conflict warning should follow from mission overlap alone.

## Plan copies for PR 19

Use [capturePortablePlan](../../src/planning/snapshots.ts) with the selected
sections and required custom pack. Pass the validated contents to
`attach-snapshot` with the mission ID and revision. Neither a saved name nor
a working or named record is a portable plan. The stored copy stays independent
when its source is edited or deleted. `replace-snapshot` and `remove-snapshot`
also require snapshotId and snapshotRevision. Replacement preserves the
association ID and rotates its revision. There is no in-place plan patch.

PR 19 owns user-facing capture, route-order checklists, regeneration review,
deployment release calculations and event-time Signals inspection. Use
mission-owned ordered events for distinct visits, source text for evidence
and explicit manual status. Leave UT absent without a validated schedule and
anchor. Do not silently regenerate events when replacing a plan.

## Transactions and isolation

[Database implementation](../../src/campaign/database.ts) · [Repository](../../src/campaign/repository.ts)

IndexedDB uses `appStorageKey('ksp-deltav:campaigns')`. A PR 17 preview on
the same origin would use `ksp-deltav:preview:pr-17:ksp-deltav:campaigns`.
The planning database stays at schema 1 with its original working, isolated
orbital and named records. Campaigns never use localStorage for persistence.

- Campaign DB schema 1 has one `campaigns` store keyed by campaign ID.
  Record version 1 holds the local token, compact JSON and a derived
  list of owned IDs. A unique multi-entry `ownership` index enforces global
  uniqueness among live campaigns, including root, mission, snapshot and
  event IDs. Validate the row key and derived IDs against its document.
- A bounded aggregate makes one campaign load, revision check, index change
  and atomic replacement straightforward. An edit rewrites that campaign.
  Concurrent edits to different children of the same campaign can conflict.
  Different campaigns remain independent. Deleted rows retain a fresh local
  token with null JSON and empty index keys. These small tombstones persist
  to detect intervening creates and deletes.
- Validate dependencies and prepare fingerprints outside the write transaction.
  Inside it, reread the current record and compare the entire previous document
  including ownership and nested revisions, plus its token. Recheck the
  installed pack and write synchronously in the request callback. Only
  transaction completion is success. An aborted put rolls back index changes.
  The local token is never exported. Restoring even byte-identical data
  invalidates old tabs' writes.
- Connections close after each operation and on version change. A blocked or
  timed-out open rejects and aborts a late upgrade. No automatic database
  deletion, schema downgrade or recovery overwrite is attempted.

## Portable backup and recovery

1. Call `export(id)` for one compatible campaign. The result is a UTF-8 JSON
   string with `kind: "ksp-deltav-campaign"`, document `version: 1` and
   `campaign`. Preserve the file privately. It can contain notes, plan inputs,
   source labels and custom pack attachments. No automatic download occurs.
2. On the destination, install the matching custom system separately if
   needed. Call `inspect(text)`. A file picker should check file size before
   reading and decode as strict UTF-8. Review the detached summary. Validation
   precedes any campaign write. Inspection can open the empty database.
3. Call the returned review's `cancel()` or `await review.commit()`. Confirmation
   is single-use and bound to the private validated content and observed
   absence or deletion token. Rechecking configuration, token and index
   uniqueness prevents a later collision from overwriting data. Clean restore
   preserves all IDs, order, timestamps, evidence and revisions. There is no
   merge, duplicate, or restore over a live record.

The [codec](../../src/campaign/backup.ts) and model apply these limits.

| Limit | Maximum |
| --- | --- |
| Input or compact exported document | 2 MiB UTF-8 |
| Each compact embedded plan | 512 KiB, up to 8 per campaign within the overall limit |
| JSON shape | 32 levels including root, 100,000 values, 16,384 UTF-16 units per key or string |
| Campaign | 100 missions, 500 events per mission, 2,000 events total |
| Nonblank name or title | 120 UTF-16 units without control characters |
| Notes and source text | 4,096 and 512 UTF-16 units respectively |

Malformed JSON, nonfinite values, unsafe object keys, bad ownership and
unsupported versions are rejected. [Invalid examples](../../src/campaign/backup.test.ts)
mutate the documented fixture with duplicate IDs, dangling references,
out-of-domain values, unexpected keys and invalid plan contents. Schema,
record, campaign document, planetary evidence and portable plan versions
are independent of entity revisions.

[System verification](../../src/campaign/system.ts) requires the exact pack kind
and ID, calendar, planning and reference fingerprints and complete compatible
body evidence including parentage. This distinguishes Stock and OPM Eeloo,
RSS and the four Kcalbeloh configurations including wormhole settings. The
existing portable validator checks plan versions 1–3, inputs, included
sections and required evidence. An attachment cannot install a custom pack.
A reused ID alone is insufficient. A changed installation fails the final
synchronous guard. Browser pack storage and IndexedDB cannot commit atomically.
A later pack change can make the record inaccessible until the original
pack is restored. Every load checks again.

| Outcome | Response |
| --- | --- |
| invalid, unsupported | Keep the input. Check format and bounds or use a client supporting the document, snapshot, record or DB version. |
| missing-system, incompatible-system | Keep the original data. Restore the exact installed configuration, then inspect again. |
| collision, conflict | Preserve both copies. Review current data or use a clean compatible profile. |
| not-found, closed | Refresh the list or start a new review. |
| blocked, unavailable | Close blocking tabs or restore secure browser storage access. |
| quota, aborted | Retain the draft, free space safely or reload the last committed version before retrying. |
| corrupt | Preserve the damaged record and try opaque extraction. |

`recover(id)` extracts the original stored string when the schema and store
are accessible, even for an absent system, failed validation or unknown row
version. Treat it as untrusted, potentially damaged data. An older client
cannot recover missing bytes, a missing store, an inaccessible origin or
a newer database schema. Never clear browser data as a repair step. A
backup kept outside the browser is the recovery path for eviction or loss.

## Local validation

The reviewed [#131](https://github.com/AntonioToni/ksp-deltav/pull/131)
head `4d4b557be39655b7610351acc16ea6730109aecc` and development squash
`cb5e96d4a9b4facd8e6c7e193943de8db892536e` have tree
`d9f3e02506069eace2d5c085941616605ccf8fd6`. The two-endpoint diff was
empty. The squash parent was `720565fb3303a378c7cc335d71c116baaa995fbe`
and the departure information keyboard assertion survived.

Local Node 24.22.3, npm 11.19.1, Vitest 5.1.2 and Playwright 1.65.1 with
system Chromium 156.0.8078.79 on Linux, two CPU cores and 8 GiB. Ran
`npm ci` with the existing lockfile. Suites ran sequentially with default
timeouts, one worker, normal retain-on-failure traces and no retries.
The [fixture bundle](../../e2e/fixtures/campaignBundle.ts) runs only in an
injected Playwright document. The navigation case exercises the app itself.

- `npm test -- src/campaign --maxWorkers=1` passed 26/26. The first
  `npm test -- --maxWorkers=1` at `01224e5` passed 2,052/2,052 across
  96 files in 115.96 s. An early TypeScript check caught over-narrowing
  of the add-mission command. The corrected type passed before publication.
  The final full one-worker run at `b50d074` independently passed 2,052/2,052
  across 96 files in 109.53 s. Only documentation changed after this checkpoint.
- `npm run test:e2e -- e2e/campaign-persistence.spec.ts --workers=1`
  passed 16/16 initially. After adding named-source deletion and using an
  actual version 3 orbital draft, the complete file passed 18/18, nine per
  project. A separate local strict TypeScript check covered the new spec
  and harness. Desktop and mobile both use Chromium emulation.
- Browser cases use synthetic data. Two pages in one context read the same
  token with BroadcastChannel disabled. One writer committed and one got
  `conflict`. Independent campaigns saved successfully. Stale deletes,
  stale saves, a stale restore after create/delete and an old edit after
  identical restoration all failed. A second context restored and reopened
  both same-name Stock campaigns and the pre-epoch RSS example with equal
  contents. An observer re-read the committed revision and kept its draft.
- Aborts after two provisional request successes left the original row
  unchanged and the attempted import's IDs free. Tests injected quota and
  access exceptions, held a real upgrade blocker using a test-only higher
  open version and then created a future schema. Corrupt and future rows
  survived. Legacy JSON and both link encodings, a null working tombstone,
  the isolated orbital record, a named save, preferences and installed
  packs stayed independent. Preview restore and deletion left production
  data untouched on the same origin.

- The expanded code and test checkpoint was `b50d074d8ca4cdcdd45f78fe2a37fc2b59bf21ea`.
  `npm run lint`, `npm run build` including strict TypeScript, and
  `npm run test:deployment` passed (61 Node and 25 Python cases).
  Searching all 167 output files found no campaign database name, document
  tag, example ID, fixture symbol or fixture path. The build retained the
  large chunk advisory. Development logged the known Mission Emotion
  `:first-child` warning.

### Real-build rollback

Built the [v1.3.0 tag](https://github.com/AntonioToni/ksp-deltav/commit/77441a0f24166581e06b5585483e61e7192763f2)
and the development candidate separately with identical lockfiles. Served
each build in turn on one isolated loopback origin with one fresh desktop
Chromium context. A separate observer page compared raw stores. The local
static server omitted deployment headers to allow test injection. No route
or script was added to either build.

1. v1.3.0 saved a Kerbin–Mun route at 5,120 m/s and a named copy, Landing.
2. Development restored both, visited the empty Timeline and returned to
   Mission. Changing reserve to 5% gave 5,376 m/s. Injecting the external
   harness created a separate campaign and exported 4,784 bytes.
3. The only 1.3.x tag, v1.3.0, served as the rollback. It reopened the
   working route and showed Landing. Reserve 10% gave 5,632 m/s.
4. Development reopened 5,632 m/s. Working edits matched the rollback
   record, the original named record was unchanged, and all campaign store
   keys, values and the parsed backup matched. Ordinary app opens across
   all four steps accessed only the planning database.

### Synthetic timings

One warm-up then five measured cycles per size in a local Chromium page,
using `performance.now()` around each awaited API operation. One Stock
mission, one portable Mission snapshot, either two visits or 500 generated
events with 160-character notes. Each cycle inspected and restored after
deletion, loaded, renamed, exported, compared and deleted again. Medians
in milliseconds include validation and database access. Restore is the
median of per-cycle inspection plus confirmation, without user think time.

| Events | Bytes | Rename | Load | Export | Restore |
| --- | --- | --- | --- | --- | --- |
| 2 | 4,786 | 15.3 | 7.2 | 5.3 | 16.4 |
| 500 | 224,066 | 56.6 | 15.2 | 16.8 | 66.4 |

These small samples on one virtual machine describe repository operations.
They exclude UI, file selection and device-specific storage pressure and
establish no performance thresholds.

### Selected production regressions

Reproduce the selection with the local production configuration. The injected
harness exercises the repository independently of the application bundle.
The navigation and existing regression cases exercise the local Wrangler app.

```sh
npm run test:production -- \
  e2e/campaign-persistence.spec.ts e2e/working-plan.spec.ts \
  e2e/workspaces.spec.ts e2e/plan-sharing.spec.ts \
  e2e/saved-plans.spec.ts e2e/orbital-relays.spec.ts \
  --grep 'campaign-persistence.spec.ts|persistently restores a mission|both tabs’ inputs|preserves unreadable and unsupported records|native revision transactions|retains the document, shell|Network edit is protected|shares only selected inputs|blocks a stale working replacement|accepts custom files|holds the original record|protects named saves|keeps unsaved changes|keeps new working revisions isolated|reopens and shares the authored' \
  --workers=1
```

The first selected production run passed 46/46 in 7.3 minutes of browser
time. No retries or assertion, trace or timeout changes were needed.

| File | Desktop | Mobile |
| --- | --- | --- |
| campaign-persistence | 9/9 | 9/9 |
| orbital-relays | 2/2 | 2/2 |
| plan-sharing | 4/4 | 4/4 |
| saved-plans | 2/2 | 2/2 |
| working-plan | 4/4 | 4/4 |
| workspaces | 2/2 | 2/2 |

This covers the complete new file and selected existing regressions.
The full browser catalogue, other engines, physical devices, actual disk
exhaustion and hosted results are outside this evidence. PR 14 remains
paused after Test 13A. There was no live connection or real player data.
