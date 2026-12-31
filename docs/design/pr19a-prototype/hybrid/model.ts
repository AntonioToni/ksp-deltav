import { createContext } from 'react'
import { backupLimits, encodeBackup } from '../../../../src/campaign/backup'
import { campaignLimits, changeCampaign } from '../../../../src/campaign/model'
import { stockPack } from '../../../../src/data/stock'
import { inspectPlan, planChange, sourceOf } from '../../../../src/planning/namedPlans'
import { capturePortablePlan, planSections } from '../../../../src/planning/snapshots'
import type { PlanningState } from '../../../../src/planning/state'
import { byteLength, custom, destination, fixture, prepareCopy, review, savedSource, type Campaign, type PlanSection } from '../plans'
import { applyChecklist, checklist } from '../route'
import { derive } from '../route/checklist'
import { params, seed as redHorizon, store } from '../scenario'
import { eveDraft } from './eve'

export type Host = PlanSection | 'timeline'
export type Source = 'working' | 'named' | 'atlas' | 'eve'
export type Pair = { base: Campaign, index: number }
export const eve = { ...eveDraft(), playing: params.has('playing'), proposal: params.has('proposal') }
const names = {
  named: await savedSource(fixture()),
  atlas: await savedSource(fixture(true)),
  eve: { ...await savedSource(eve.plan), name:'Eve return' },
}
export const events = (n: number) => n + (n === 1 ? ' event' : ' events')
export const sources = {
  working: 'Working plan', named: params.has('long') ? 'Duna survey · northern polar communications and crew transfer demonstration' : names.named.name,
  atlas: names.atlas.name, eve: 'Eve return · saved settings',
}
let named: typeof names.named | undefined = names.named
export function changeNamed(remove: boolean) {
  if (!named) return
  const expected = sourceOf(named)
  const result = planChange([named], remove ? {kind:'delete', expected} : {kind:'rename', expected, name:'Duna science'})
  named = 'saved' in result ? result.saved : undefined
  sources.named = named?.name ?? 'Duna survey · deleted'
}

export async function seed() {
  const list = await redHorizon()
  if (params.has('none')) return []
  if (params.has('incomplete')) store.replace({ ...fixture(), mission:{ ...fixture().mission, endId:null } })
  if (params.has('sole')) store.replace({ mission:fixture().mission })
  if (params.has('empty')) list.unshift(await destination('First flight', ['Untitled flight']))
  if (params.has('full')) {
    let c = await destination('Long career', Array.from({length:9}, (_,i) => 'Expedition ' + (i+1)))
    const plan = await prepareCopy('working',['mission'])
    for (let i=1;i<9;i++) c = (await review(c,i,'attach',plan)).commit(c)
    list.unshift(c)
  }
  if (params.has('tight')) {
    let c = list[0]!
    // Pad real event notes to leave room for just a small copy.
    for (const m of c.missions.slice(0,2)) {
      while (m.events.length < 310) m.events.push({
        ...c.missions[0]!.events[0]!, id:crypto.randomUUID(), revision:crypto.randomUUID(),
        title:'Mission log', notes:'',
      })
    }
    let left = backupLimits.bytes - size(c) - 1900
    for (const event of c.missions.flatMap(m => m.events)) {
      if (!left || event.notes !== '') continue
      const length = Math.min(left, campaignLimits.notes)
      event.notes = 'a'.repeat(length)
      left -= length
    }
    c = structuredClone(c)
    encodeBackup(c)
    list[0] = c
  }
  return list
}
export const size = (c: Campaign) => byteLength(encodeBackup(c))
export const count = (c: Campaign) => c.missions.filter(m => m.snapshot).length
export const cap = campaignLimits.snapshots
export const findSource = (key: Source) => key === 'working' ? store.getState() : key === 'named' ? named : names[key]
type Token = ReturnType<typeof findSource>
export async function loadSource(key: Source, token: Token) {
  if (!token) throw Error('This plan is gone. Choose another plan source.')
  const state = 'mission' in token ? token : (await inspectPlan(token, id => id === custom.id ? custom : undefined)).state
  if (!state) throw Error('Restore the original pack or choose another plan source.')
  return { key, token, state, ...await describe(state,key === 'working'), name:sources[key] }
}

export async function describe(state: PlanningState, working = false) {
  const atlas = state.mission.packId === custom.id
  const pack = atlas ? custom : stockPack
  const body = (id: string) => pack.bodies.find(b => b.id === id || id.startsWith(b.id + ':'))?.name ?? 'Unknown'
  const { mission, relay, signals } = state
  const route = () => derive(mission, undefined, pack)
  let result: ReturnType<typeof route> | undefined
  try { result = route() } catch { /* still allow valid communication sections */ }
  const exact = JSON.stringify(mission) === JSON.stringify(fixture().mission)
  const rows = exact ? checklist : result?.steps ?? []
  const summary = {
    mission: result ? [mission.startId!, ...mission.waypointIds, mission.endId!].map(body).join(' → ')
      + ' · ' + result.route.totalDeltaV.toLocaleString('en-US') + ' m/s before reserve' : 'Complete the route first.',
    relay: relay ? body(relay.bodyId) + ' · ' + relay.satelliteCount + ' satellites · ' + relay.deploymentMode + ' carrier · shared radio' : 'No deployment settings.',
    signals: signals ? (signals.receivingEndpoint === 'a' ? [signals.bId, signals.aId] : [signals.aId, signals.bId]).map(body).join(' → ')
      + ' · ' + signals.relays.length + ' relays · shared radio' : 'No authored path.',
  }
  // The working Signals fixture starts at epoch. A scrub or in-flight calendar
  // edit has no independent authored-date baseline in the shipping store.
  const cursor = working && signals && (signals.calendarDraft || signals.ut !== '0' || signals.windowUT !== '0')
  const valid: PlanSection[] = []
  for (const section of planSections) {
    if (!state[section] || section === 'mission' && !result) continue
    if (section === 'signals' && cursor) {
      summary.signals = 'Finish the date edit and return to the saved epoch or choose a saved plan.'
      continue
    }
    const test = await capturePortablePlan(state, atlas ? custom : undefined, [section])
    if (test.status === 'valid') valid.push(section)
    else summary[section] = 'Finish the invalid draft in the planner first.'
  }
  return { atlas, valid, summary, rows, exact }
}
export type Loaded = Awaited<ReturnType<typeof loadSource>>
export const defaults = (host: Host, valid: PlanSection[]) => host === 'timeline'
  ? valid.length === 1 ? valid : [] : valid.includes(host) ? [host] : []
export function checkSource(source: Loaded) {
  if (source.token !== findSource(source.key)) throw Error('The plan changed or was deleted. Reopen the review and check the source.')
}
export async function proposal(pair: Pair, src: Loaded, selection: PlanSection[], generate: boolean) {
  checkSource(src)
  const { base,index } = pair
  const mission = base.missions[index]!
  if (!selection.length || selection.some(s => !src.valid.includes(s))) throw Error('Choose a valid section.')
  if (src.state.mission.packId !== base.system.requirements.identity.packId) throw Error('Different systems. Choose a matching campaign or plan source. Your system stays unchanged.')
  if (!mission.snapshot && count(base) >= cap) throw Error('All 8 plans are in use. Choose another campaign or replace an existing plan. Back up before removing a plan.')
  const capture = await capturePortablePlan(src.state, src.atlas ? custom : undefined, selection)
  if (capture.status !== 'valid') throw Error('Check the selected sections and their shared radio settings.')
  const plan = capture.value
  const bytes = byteLength(JSON.stringify(plan))
  if (bytes > backupLimits.planBytes) throw Error('Plan exceeds 512 KiB. Choose fewer sections.')
  const prepared = await review(base,index,mission.snapshot ? 'replace' : 'attach',plan)
  const add = generate && !mission.snapshot && plan.inputs.mission && src.rows.length
    ? applyChecklist(prepared.campaign,mission.id,undefined,src.rows) : undefined
  const next = add?.campaign ?? prepared.campaign
  return { next, prepared, ids:add?.ids, bytes, total:size(next) }
}

export function asNew(base: Campaign, title: string) {
  return { base:changeCampaign(base,{type:'add-mission',title}), index:base.missions.length }
}
export function breakDraft() {
  const input: PlanningState = store.getState()
  store.replace({ ...input, mission:{ ...input.mission, redundancy: -50 } })
}

export const Current = createContext<Campaign | undefined>(undefined)
export function usage(base: Campaign) {
  return count(base) + ' of ' + cap + ' plans used'
}
