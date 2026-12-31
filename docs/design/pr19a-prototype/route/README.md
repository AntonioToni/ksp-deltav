# Route and release evidence

Use Node 24 and the locked dependencies from the repository root.

```sh
node_modules/.bin/vitest run --config docs/design/pr19a-prototype/vitest.config.mts docs/design/pr19a-prototype/route/ --maxWorkers=1
```

[Route tests](route.test.ts) and [release tests](releases.test.ts) exercise real planner calculations and campaign validation. Publication is simulated. Neither suite opens a database. The repeated visits, crew note, change of route, lost lineage, competing antenna check and first release date are authored examples.

## 19C · Keep order and evidence

[derive](checklist.ts) follows [Mission](../../../../src/workspaces/Mission.tsx) through `buildGraph`, `applyConnectionAllowances`, `applyAtmosphericAssistance`, [findMissionRoute](../../../../src/utils/mission.ts) and `calculateBudget`. It traverses outbound stages then return stages, exactly as [MissionItinerary](../../../../src/workspaces/MissionItinerary.tsx) does. We checked the resulting sequence and per-edge costs against the flattened engine legs. The source UI also displays arrival states, model explanations and reference figures. The proposed checklist keeps a shorter title and source text.

| Stock route from Kerbin orbit to Duna orbit via Mun, Minmus and Mun orbits | Steps | Base m/s | With 10% reserve, m/s |
| --- | ---: | ---: | ---: |
| One way | 10 | 4,610 | 5,071 |
| Round trip | 20 | 9,220 | 10,142 |
| Return only, starting at Duna | 10 | 4,610 | 5,071 |
| One way, skip second Mun visit and aerobrake at Duna | 9 | 3,610 | 3,971 |

- In order, the first route costs 860, 280, 330, 330, 280, 860, 930, 130, 250 and 360 m/s. Keep the two 330 m/s transfers distinct. Stage totals, reserve and rounding add no actions.
- The revised capture steps each show zero engine budget and their former 250 and 360 m/s estimates. They are atmospheric tasks. Neither safe entry nor an exact burn is established. A Mun encounter waypoint gives two transfer legs at the encounter and a 3,390 m/s route. There is no gravity-assist solver here.
- The Stock + Kcalbeloh whole-link allowance of 123 m/s from Kcalbeloh reference to Rouqea orbit belongs only in the budget. It produces zero tasks. A repeated endpoint with no stops also yields zero. Disable checklist creation for these cases. Keep unavailable routes distinct from successful empty ones.
- Newly proposed interventions have neither UT nor duration. A known start with an unknown end has no duration field. A milestone has explicit zero duration. Only an explicit manual edit sets the first Mun insertion to Y1 D5 00:00 for 60 s, active with high priority and “Check the fuel margin.” Delta-v implies no clock, transfer length or departure window.

### Separate consent

[compare](checklist.ts) compares only unique occurrences with authored visit tokens, system, direction and directed edge. Row keys are local handles for this fixture. They cannot establish lineage. For the revised route, two events are added, two move, two change, and three stay, including the edited Mun insertion. Two leave the route and one lacks reliable lineage. With explicit consent, keep those three at the end of the same mission in their original relative order, for 12 events total. No deletion, status inference, replacement of the plan copy or automatic relinking occurs. The separate grouping is session-only. The ordinary campaign format stores just the resulting order and fields.

[applyChecklist](index.ts) stages real [changeCampaign](../../../../src/campaign/model.ts) add, edit and reorder commands and runs [encodeBackup](../../../../src/campaign/backup.ts) before returning a candidate. Retained events keep identity. Unchanged generation is a no-op. Changed Duna evidence records the earlier source too. Discarding the candidate cancels all edits. The tests reject a changed campaign revision, wrong mission and failing final row without publishing partial changes. A retry needs a fresh review.

**Shipping boundary.** [campaigns.update](../../../../src/campaign/repository.ts) accepts a single command. Add a reviewed aggregate command that checks the loaded token, owner, revisions, source identity and limits once, stages every change, rechecks compatibility and commits once. A loop of repository updates could publish a prefix. With current backups, treat all restored routes as lacking trustworthy lineage. Show side-by-side choices to keep, skip or explicitly pair events, defaulting to keeping existing work. For automatic comparisons across sessions, version and validate a source association, system fingerprint, generation, durable visit and maneuver occurrence keys plus the last generated fields or a baseline digest. Preserve manual differences separately. [missionActions](../../../../src/workspaces/missionActions.ts) has only revision-local slot keys and free source text is editable. Neither suffices. No new fields ship here.

## 19D · Anchor the first release

The [Duna fixture](fixture.ts) uses the Stock reference preset with 426.667 km target altitude and 10 km safety margin. [releases](releases.ts) passes SI inputs through [calculateRelayPlan](../../../../src/utils/relay.ts). As in [NetworkDeploymentCard](../../../../src/components/NetworkDeploymentCard.tsx), only a clear carrier offers release timing. The first release is the shared-apsis separation at offset zero. The player supplies its UT explicitly. The planner makes no claim about when injection or launch occurred.

| Satellites | Carrier / target period | Interval (s) | First to last (s) |
| ---: | --- | ---: | ---: |
| 2 | Higher 3/2 | 11,076.854 | 11,076.854 |
| 3 | Lower 2/3 | 4,923.046 | 9,846.093 |
| 3 | Higher 4/3 | 9,846.093 | 19,692.186 |
| 4 | Lower 3/4 | 5,538.427 | 16,615.282 |
| 6 | Higher 7/6 | 8,615.331 | 43,076.656 |
| 12 | Lower 11/12 | 6,769.189 | 74,461.077 |

Both directions were probed at 2, 3, 4, 6 and 12 satellites. The two-satellite lower carrier intersects Duna. Count 1, 3.5 or 13, invalid altitude, missing sphere of influence and out-of-range times are rejected. A changed target altitude changes the interval. Require another explicit review whenever configuration, selected releases, anchor or campaign changes. The UI limits this example to the fixed copied deployment. Engine variants are tested separately.

[RelayPlannerDialog](../../../../src/components/RelayPlannerDialog.tsx) rounds displayed intervals to whole seconds. Multiply the original carrier period by the zero-based release number and compare the last offset with `deploymentDurationS`. Never sum rounded displays or substitute the target period. Our lower three-relay case uses 4923.046383054265 s, and the study displays offsets to milliseconds. [Timeline addSeconds and stamp](../../../../src/timeline/clock.ts) preserve the stored UT precision. The authored first release Y1 D426 05:50:00.5 leads to Y2 D1 01:12:03.546383055 and Y2 D1 02:34:06.592766108. The Earth calendar probe crosses 1950 D365 to 1951 D1 from UT −0.5. It tests date arithmetic only. Without a validated anchor, show relative offsets and save selected milestones undated.

[analyze](../../../../src/timeline/schedule.ts) sees all existing interventions and just the selected releases. At the example anchor, a 30 s antenna check starts 120 s earlier. Five minutes of session preparation overlaps it, 90 s just touches its end and is clear. Starting at the check gives direct contact. Omitting release 1 removes the first warning without shifting subsequent offsets. With 5,000 s preparation, consecutive releases overlap each other's reservation even without existing events. Unknown earlier duration can mean uncertain contact. Reanalyze upon edits and before publication. Keep the current [Timeline rules](../../PR18B_TIMELINE.md#exact-scheduling-decisions) and advisory warnings. Store no buffer and move no events automatically.

## Local calculation and staging cost

Run `node docs/design/pr19a-prototype/route/timing.mjs` after installing the locked dependencies. [The probe](timing.mjs) measures single synchronous calls in Node 24.19.0 with Vite-loaded modules. These are elapsed milliseconds per operation. First means first timed call after imports and setup, with module-level fixture derivation already complete. Each row has 50 subsequent calls on identical inputs, median of the middle two and nearest-rank p95. Runner startup, fixture construction, browser rendering and durable persistence are excluded.

| Operation | First | Warm median | Warm p95 |
| --- | ---: | ---: | ---: |
| Route graph, engine, budget and proposals | 1.7574 | 1.3592 | 4.5734 |
| Deployment engine alone | 1.1777 | 0.0115 | 0.1131 |
| Deployment, dates and conflicts with 9 events | 1.1219 | 0.0823 | 0.1860 |
| Same with 1,900 events | 15.7658 | 2.5014 | 3.9773 |
| Stage 10 route events alongside 9 | 4.5728 | 1.4933 | 2.2910 |
| Same alongside 1,900 | 92.7876 | 107.5446 | 152.0910 |

The 5- and 20-mission inputs here deliberately use only dated planned interventions, 180 seconds apart, to exercise conflict analysis. The gallery campaigns also contain passive work. Repeated cloning and validation of the whole aggregate for each added event plus one final encoding is expensive at density. Profile a single validated batch on real devices before adopting this path. These figures do not predict player task duration.
