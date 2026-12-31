import { encodeBackup } from '../../../src/campaign/backup'
import { rememberClock } from '../../../src/timeline/campaignClock'
import { createPlanningStore } from '../../../src/planning/store'
import { append, destination, fixture, type Campaign } from './plans'
import { anchorUT } from './route/fixture'

export const params = new URLSearchParams(location.search)
export const variant = params.get('flow') === 'B' ? 'B' : params.get('flow') === 'H' ? 'H' : 'A'
export const missing = params.has('none')
export const store = createPlanningStore(fixture())
export const draft = {
  title: 'Eve link', draft: '12.', camera: [23, -8, 1.8], selectedHop: 1,
  inspectionUT: 345600, windowUT: 345000, playing: true, proposal: params.has('proposal'),
}
export const asRecord = (campaign: Campaign) => ({ campaign, token: campaign.revision })
export async function seed() {
  const title = params.has('long') ? 'Duna expedition · northern polar communications and crew transfer demonstration flight' : 'Duna expedition'
  const dense = params.has('dense')
  const names = [title, 'Duna expedition II', 'Mun relay', 'Kerbin station', 'Eve survey']
  if (dense) for (let i = 5; i < 20; i++) names.push('Survey ' + i)
  let c = await destination('Red Horizon', names)
  c = append(c, 0, [{ title: 'Antenna check', utS: anchorUT - 120, durationS: 30, intervention: true }])
  const jobs = ['Fuel gauge', 'Crew handover', 'Battery check', 'Docking', 'Camera trigger', 'Relay test', 'Orbit report', 'Pressure sample']
  for (let i = 0; i < jobs.length; i++) {
    c = append(c, 1 + i % 4, [{ title: jobs[i]!, utS: Math.floor(anchorUT) + 60 + 72 * i, durationS: 60 }])
  }
  if (dense) {
    // Bulk synthetic input. Validate the entire document once before use.
    for (const [i, m] of c.missions.entries()) {
      while (m.events.length < 95) m.events.push({
        ...c.missions[1]!.events[0]!, id: crypto.randomUUID(), revision: crypto.randomUUID(),
        title: 'Sample ' + m.events.length, utS: anchorUT + 2000 + i + m.events.length * 120,
      })
    }
  }
  encodeBackup(c)
  rememberClock(asRecord(c), { reference: anchorUT - 240, prep: 300 })
  return [c, await destination('Pioneer', []), await destination('Atlas programme', ['Duna relay'], 'duna-atlas')]
}
export const labels = { mission: 'Mission route', relay: 'Network & Deployment', signals: 'Signals' }
