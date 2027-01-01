import type { Page } from '@playwright/test'
import type { Campaign } from '../../src/campaign'
import { attachmentFixture } from './attachedPlans.ts'
import { button, career } from './timeline.ts'

export const revisedPlan = 'Duna aerobrake'

export async function openRouteReview(page: Page) {
  await page.goto('/timeline')
  await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
  await button(page, 'Attached plans').click()
  await button(page, 'Review route checklist').click()
}

// Inspect the working and named stores without consulting application state.
export function plannerRecords(page: Page) {
  return page.evaluate(() => new Promise<unknown[]>((resolve, reject) => {
    const request = indexedDB.open('ksp-deltav:planning')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction(['working', 'named'], 'readonly')
      const calls = ['working', 'named'].map(store => tx.objectStore(store).getAll())
      tx.oncomplete = () => { db.close(); resolve(calls.map(call => call.result)) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }))
}

// Install after seeding. Count only puts in completed transactions, per tab.
export async function countCampaignWrites(page: Page) {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.transaction.db.name === 'ksp-deltav:campaigns') {
        this.transaction.addEventListener('complete', () => {
          sessionStorage.setItem('test-writes', String(Number(sessionStorage.getItem('test-writes')) + 1))
        })
      }
      return put.apply(this, args)
    }
  })
  return () => page.evaluate(() => Number(sessionStorage.getItem('test-writes')))
}

interface Options {
  attached?: boolean
  prepareOnly?: boolean
  events?: number
  long?: boolean
  variant?: 'dense' | 'near' | 'custom'
}

/** Call once per disposable browser profile. Leave the fixture page before
 * exercising the app. No fixture modules are installed on the actual routes. */
export async function seedRouteChecklist(page: Page, options: Options = {}): Promise<Campaign> {
  await attachmentFixture(page)
  return page.evaluate(async ({ data, options, revisedPlan }) => {
    const { state, plans, named, storage, orbits, stock: { stockPack }, campaign } = window.AttachmentFixture
    const { campaigns, backupLimits, campaignLimits } = campaign
    const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length
    const receiver = data.missions[0]!
    const dense = options.variant === 'dense' || options.variant === 'near'
    data.name = 'Red Horizon'
    if (options.long) receiver.title += ' · Polar communications, transfer and sample return to Kerbin — Δv 🛰️'
    for (const [index, mission] of data.missions.entries()) {
      if (index && !dense) continue
      const length = index ? 375 : options.events ?? (dense ? 490 : 0)
      mission.events = Array.from({ length }, (_, i) => ({
        id: crypto.randomUUID(), revision: crypto.randomUUID(), title: 'Instrument check ' + (i + 1),
        status: 'planned', priority: 'normal', intervention: false, notes: '', provenance: { kind: 'manual' },
        ...(i ? {} : { utS: .125, durationS: 0 }),
      }))
    }

    // Same permitted assumption padding as the 19B measurements.
    const custom = options.variant === 'custom' ? { ...structuredClone(stockPack), id: 'atlas', name: 'Duna Atlas' } : undefined
    if (custom) {
      let missing = 510_000 - bytes(custom)
      for (const edge of custom.maneuvers) {
        while (edge.assumptions.length < 30 && missing > 0) {
          edge.assumptions.push('a'.repeat(1000))
          missing -= 1003
        }
      }
      localStorage.setItem('ksp-deltav:custom-packs:v1', JSON.stringify({ version: 1, packs: [custom] }))
      const empty = await campaigns.create(data.name, custom.id)
      if (empty.status !== 'ok') throw Error(empty.message)
      data.system = empty.value.campaign.system
      if ((await campaigns.delete(empty.value)).status !== 'ok') throw Error('Could not release Atlas fixture.')
    }
    const pack = custom ?? stockPack
    const mission = {
      ...state.defaultMission(pack, !custom), startId: 'stock:kerbin:orbit', endId: 'stock:duna:orbit',
      waypointIds: ['stock:mun:orbit', 'stock:minmus:orbit', 'stock:mun:orbit'], redundancy: 10,
    }
    const revised = await plans.captureWorkingDraft({ mission: {
      ...mission, waypointIds: mission.waypointIds.slice(0, 2),
      atmosphericPlan: [...mission.atmosphericPlan, { bodyId: 'stock:duna', capture: true, landing: false, landingDeltaV: 0 }],
    } }, custom)
    if (revised.status !== 'valid') throw Error(JSON.stringify(revised.issues))
    await named.changePlan({ kind: 'create', draft: revised.value, name: revisedPlan })
    const signals = state.defaultSignals(orbits.getSignalOrbitalCatalog(pack).bodies, pack.transferHubBodyId, 'stock:duna', 'date')
    const working = await plans.captureWorkingDraft({ mission, signals, radio: state.defaultRadio(pack.id) }, custom)
    if (working.status !== 'valid') throw Error(JSON.stringify(working.issues))
    const db = await storage.openWorkingPlanDatabase(indexedDB)
    try {
      const previous = await db.read()
      if (previous.present || (await db.write(previous, working.value)).status !== 'saved') throw Error('Expected fresh profile.')
    } finally { db.close() }
    if (options.attached) {
      const plan = await plans.capturePortablePlan({ mission }, custom)
      if (plan.status !== 'valid') throw Error(JSON.stringify(plan.issues))
      receiver.snapshot = { id: crypto.randomUUID(), revision: crypto.randomUUID(), plan: plan.value }
    }

    const backup = { kind: 'ksp-deltav-campaign', version: 1, campaign: data }
    if (options.variant === 'near') {
      let padding = backupLimits.bytes - bytes(backup) - 8192
      for (const event of data.missions.flatMap(m => m.events)) {
        const n = Math.min(padding, campaignLimits.notes)
        event.notes = 'x'.repeat(n)
        padding -= n
      }
      if (padding) throw Error('Not enough notes in near-limit campaign.')
    }
    if (options.prepareOnly) return data
    const checked = await campaigns.inspect(JSON.stringify(backup))
    if (checked.status !== 'ok') throw Error(checked.message)
    const saved = await checked.value.commit()
    if (saved.status !== 'ok') throw Error(saved.message)
    return saved.value.campaign
  }, { data: career(), options, revisedPlan })
}
