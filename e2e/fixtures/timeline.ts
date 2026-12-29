import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { Campaign, CampaignEvent, CampaignSystem, Mission } from '../../src/campaign'
import type { Page } from '@playwright/test'

const example = JSON.parse(readFileSync('docs/examples/campaign.json', 'utf8'))
const identity = () => ({ id: randomUUID(), revision: randomUUID() })
export const reference = 41 * 21600 + 2 * 3600 + 50 * 60

// Disposable test profiles only. Enter through the real backup validator.
export function career(size = 18, distribution = 'spread', system: CampaignSystem = example.campaign.system): Campaign {
  const earth = system.calendar === 'earth'
  const time = earth ? -600 : reference
  const missionCount = distribution === 'uniform' || distribution === 'burst' ? 4 : size > 18 ? 20 : 5
  const titles = earth ? ['Mars Expedition', 'Lunar Relay', 'Phobos Resupply', 'Earth Station', 'Venus Survey']
    : ['Duna Expedition', 'Mun Relay', 'Minmus Resupply', 'Kerbin Station', 'Eve Survey',
      'Sarnus polar magnetosphere observatory', 'Noira long-baseline relay deployment', 'Tekto atmospheric sampling and return']
  const missions: Mission[] = Array.from({ length: missionCount }, (_, i) => ({
    ...identity(), title: titles[i] ?? 'Long-range science and crew exchange mission ' + (i + 1), events: [],
  }))
  function event(m: number, title: string, minutes?: number, durationS?: number, intervention = false, details: Partial<CampaignEvent> = {}) {
    missions[m]!.events.push({ ...identity(), title, intervention, status: 'planned', priority: 'normal', notes: '',
      provenance: { kind: 'manual' }, ...(minutes !== undefined && { utS: time + minutes * 60 }),
      ...(durationS !== undefined && { durationS }), ...details })
  }
  if (missionCount >= 5) {
    const year = earth ? 365 * 86400 : 426 * 21600
    missions[0]!.span = { startUT: time - 432000, endUT: time - 432000 + year }
    event(0, 'Transfer cruise', -7200, year, false, { status: 'active' })
    event(0, 'Course correction', 10, 240, true, { priority: 'high', notes: 'Check fuel before ignition.' })
    event(0, 'Thruster test', 30, 60, true, { status: 'cancelled' })
    event(1, 'Relay release', 13, 120, true, { priority: 'high', notes: 'Confirm antenna lock before separation.',
      provenance: { kind: 'source', text: 'Relay team flight notes' } })
    event(1, 'Antenna test', 25, 180)
    event(1, 'Power check', -2, 0, true, { status: 'completed' })
    event(2, 'Cargo docking', 28, 300, true)
    event(2, 'Inspect docking port', undefined, undefined, true, { notes: 'Before unloading.' })
    event(2, 'Transfer supplies', undefined, 180, true)
    event(2, 'Check hatch seal', undefined, 0)
    event(3, 'Cabin air sample', -3, 60)
    event(3, 'Station visit', 4, 0)
    event(3, 'Materials study', 18, 360)
    event(3, 'Station visit', 39, 0)
    event(4, 'Spectral scan', 34)
    for (const title of ['Flyby', 'Camera trigger', 'Pressure sample']) event(4, title, 22, 0)
  }
  if (size > 18) missions.forEach((m, i) => {
    const add = size / missionCount - m.events.length
    for (let n = 0; n < add; n++) {
      const t = distribution === 'burst' ? 10 : distribution === 'uniform' ? n / add * 45 - 5
        : n < 3 ? 5 + i % 7 : n < 6 ? n * 6 + i % 4 : n * 100
      event(i, 'Science sequence ' + (n + 1), t, n < 3 ? 0 : (1 + n % 4) * 60, distribution === 'burst')
    }
  })
  return { ...identity(), createdAt: 1, updatedAt: 1, name: earth ? 'Lunar programme' : size > 18 ? 'Outer systems' : 'Kerbalism career', system, missions }
}

export const file = (campaign: Campaign) => ({ name: 'example.json', mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify({ kind: example.kind, version: example.version, campaign })) })
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
export const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })

export async function restore(page: Page, campaign: Campaign, confirm = true) {
  await button(page, 'Restore backup').click()
  await page.locator('input[type=file]').setInputFiles(file(campaign))
  if (confirm) await button(page, 'Confirm restore').click()
}

export async function manual(page: Page, prep = '0', earth = false) {
  await button(page, 'Manual reference time').click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('Year').fill(earth ? '1950' : '1')
  await modal.getByLabel('Day', { exact: true }).fill(earth ? '365' : '42')
  await modal.getByLabel('Time', { exact: true }).fill(earth ? '23:50' : '02:50')
  await modal.getByLabel(/Preparation before/).fill(prep)
  await button(page, 'Apply').click()
}
