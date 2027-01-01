import { join } from 'node:path'
import type { Page } from '@playwright/test'
import type { Campaign } from '../../src/campaign'
import { openRedHorizon, releaseUT } from './deploymentReleases.ts'
import { plannerRecords, seedRouteChecklist } from './routeChecklist.ts'
import { button } from './timeline.ts'

export const inspect = (p: Page) => button(p, 'Inspect Signals')
export const inspection = (p: Page) => p.getByRole('dialog', { name: 'Signals at event time', exact: true })
export const exitInspection = (p: Page) => button(p, 'Return to Timeline')
export const row = (p: Page, id: string) => p.locator('.queue [data-event="' + id + '"]')

export async function openEvent(page: Page, data: Campaign, index = 0) {
  await openRedHorizon(page)
  await button(page, 'Agenda').click()
  await row(page, data.missions[0]!.events[index]!.id).click()
  await page.locator('.detail').waitFor()
}

type Profile = 'direct' | 'relay' | 'network' | 'modded' | 'near' | 'custom' | 'blocked' | 'missing' | 'long' | 'phase' | 'paged'

// Author attachments through the actual capture and backup readers on a separate fixture document.
export async function seedInspection(page: Page, profile: Profile = 'direct'): Promise<Campaign> {
  const data = await seedRouteChecklist(page, { attached: true, prepareOnly: true, long: profile === 'long',
    events: profile === 'near' ? 485 : profile === 'paged' ? 45 : 2, variant: profile === 'near' || profile === 'custom' ? profile : undefined })
  return page.evaluate(async ({ data, profile, anchor }) => {
    const { state, plans, storage, named, orbits, refs, stock: { stockPack }, packs, campaign: { campaigns } } = window.AttachmentFixture
    const owner = data.missions[0]!
    const copy = owner.snapshot!
    const custom = copy.plan.customPack
    const pack = profile === 'modded' ? packs.planetPacks.find(p => p.id === 'opm-kcalbeloh')! : custom ?? stockPack
    if (profile === 'modded') {
      const blank = await campaigns.create('System reference', pack.id)
      if (blank.status !== 'ok') throw Error(blank.message)
      data.system = blank.value.campaign.system
      if ((await campaigns.delete(blank.value)).status !== 'ok') throw Error('Could not release system reference')
    }
    const mission = { ...state.defaultMission(pack, !custom), ...copy.plan.inputs.mission, packId: pack.id }
    const radio = state.defaultRadio(pack.id)
    const bodies = orbits.getSignalOrbitalCatalog(pack).bodies
    const direct = state.defaultSignals(bodies, pack.transferHubBodyId, 'stock:duna', 'date')
    direct.receivingEndpoint = 'a'
    direct.savedADraft.selection = 'dsn:dsn3'
    // PR 19A's separate Eve chain. Retain the sparse identities, loadouts and authored override.
    const eve = structuredClone(direct)
    eve.bId = 'stock:eve'
    eve.ut = '345600'
    eve.windowUT = '345000'
    eve.pathMode = 'forced'
    eve.relays = [{ id: 8, bodyId: 'stock:moho' }, { id: 2, bodyId: 'stock:duna' }]
    eve.relayLoadouts = new Map([[2, { ...state.defaultSignalLoadout, selection: 'ra-15' }], [8, state.defaultSignalLoadout]])
    eve.orbitalDrafts = new Map([[eve.bId, { meanAnomalyAtEpochRad: '90' }]])
    const signals = profile === 'relay' ? eve : direct
    if (profile === 'network') {
      signals.pathMode = 'network'
      signals.relays = [8, 2, 12].map((id, i) => ({ id, kind: 'orbit', orbit: {
        systemId: pack.id, parentId: 'stock:kerbol', plane: 'stellar-xy-prograde-v1', radiusM: 9e9, phaseRad: i - 1, epochS: 0,
      } }))
    }
    if (profile === 'phase') signals.positionMode = 'phase'
    if (profile === 'blocked' || custom) {
      // Explicitly authored test orbits. A custom installation has no built-in orbital data.
      signals.geometry = 'actual'
      signals.orbitalDrafts = new Map([signals.aId, signals.bId].map((id, i) => [id, {
        semiMajorAxisM: i ? '20' : '13', periodS: i ? '18000000' : '9000000', eccentricity: '0',
        inclinationDeg: '0', longitudeAscendingNodeDeg: '0', argumentOfPeriapsisDeg: '0',
        meanAnomalyAtEpochRad: i ? (custom ? '45' : '180') : '0', epochS: String(anchor),
      }]))
    }
    const body = pack.bodies.find(b => b.id === 'stock:duna')!
    const relay = state.defaultRelay(body, refs.createPlanetaryReferenceResolver(pack).relayPreset(body.id), radio)
    const capture = await plans.capturePortablePlan({ mission, radio, signals, relay }, custom,
      profile === 'missing' ? ['relay'] : profile === 'modded' || custom ? ['signals'] : plans.planSections)
    if (capture.status !== 'valid') throw Error(JSON.stringify(capture.issues))
    copy.plan = capture.value
    Object.assign(owner.events[0]!, { title: 'Duna downlink check', utS: anchor, durationS: 120, intervention: false })
    if (profile === 'long') owner.events[0]!.title += ' · Polar communications, transfer and sample return to Kerbin — Δv 🛰️'
    Object.assign(owner.events[1]!, { title: 'Post-burn survey', utS: 0, status: 'completed' })
    if (profile === 'paged') owner.events.slice(2).forEach((event, i) => { event.utS = anchor + i * 1200 })
    if (!custom && profile !== 'modded') {
      for (const [name, signal] of [['Duna direct', direct], ['Eve chain', eve]] as const) {
        const draft = await plans.captureWorkingDraft({ mission, signals: signal, radio })
        if (draft.status !== 'valid') throw Error(JSON.stringify(draft.issues))
        await named.changePlan({ kind: 'create', name, draft: draft.value })
      }
    }
    // Always use unrelated Stock work. If the editor itself uses Atlas, the
    // ordinary planner re-saves it on an external pack reinstall, even with no
    // inspection. Observe that lifecycle separately from event-time reads.
    const working = await plans.captureWorkingDraft({
      mission: { ...mission, packId: stockPack.id }, signals: eve,
      radio: { ...state.defaultRadio(stockPack.id), rangeMultiplier: '2' },
    })
    if (working.status !== 'valid') throw Error(JSON.stringify(working.issues))
    const db = await storage.openWorkingPlanDatabase(indexedDB)
    try {
      if ((await db.write(await db.read(), working.value)).status !== 'saved') throw Error('Working fixture failed')
    } finally { db.close() }
    const backup = await campaigns.inspect(JSON.stringify({ kind: 'ksp-deltav-campaign', version: 1, campaign: data }))
    if (backup.status !== 'ok') throw Error(backup.message)
    const saved = await backup.value.commit()
    if (saved.status !== 'ok') throw Error(saved.message)
    return saved.value.campaign
  }, { data, profile, anchor: releaseUT[0] })
}

// Observe API attempts even if a transaction aborts or writes an identical value.
// Installed only after the fixture, campaign opening and deliberate preferences.
export async function watchInspection(page: Page) {
  const handle = await page.evaluateHandle(() => {
    const attempts: string[] = []
    function watch(prototype: object, operations: string[]) {
      for (const op of operations) {
        const method = Object.getOwnPropertyDescriptor(prototype, op)!
        Object.defineProperty(prototype, op, { ...method, value(this: object, ...args: unknown[]) {
          const label = this instanceof IDBObjectStore ? this.name : this.constructor.name
          attempts.push(label + '.' + op)
          return Reflect.apply(method.value, this, args)
        } })
      }
    }
    watch(IDBObjectStore.prototype, ['put', 'add', 'delete', 'clear'])
    watch(IDBCursor.prototype, ['update', 'delete'])
    watch(IDBFactory.prototype, ['deleteDatabase'])
    watch(Storage.prototype, ['setItem', 'removeItem', 'clear'])
    if (window.BroadcastChannel) watch(BroadcastChannel.prototype, ['postMessage'])
    const observers = new Set<ResizeObserver>()
    const { observe, disconnect, unobserve } = ResizeObserver.prototype
    ResizeObserver.prototype.observe = function (target, options) {
      if (target.closest('.event-inspection')) observers.add(this)
      observe.call(this, target, options)
    }
    ResizeObserver.prototype.disconnect = function () { observers.delete(this); disconnect.call(this) }
    ResizeObserver.prototype.unobserve = function (target) { observers.delete(this); unobserve.call(this, target) }
    return () => ({ attempts, observers: observers.size })
  })
  return () => handle.evaluate(report => report())
}

// Read the raw compact document (including its token) without the app's reader.
export async function storedState(page: Page, id: string) {
  const records = await plannerRecords(page)
  const campaign = await page.evaluate(id => new Promise<unknown>((resolve, reject) => {
    const request = indexedDB.open('ksp-deltav:campaigns')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('campaigns', 'readonly')
      const row = tx.objectStore('campaigns').get(id)
      tx.oncomplete = () => { db.close(); resolve(row.result) }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }), id)
  const preferences = await page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }])
  return { campaign, records, preferences }
}

export async function eventGallery(page: Page, mobile: boolean) {
  const directory = process.env.EVENT_GALLERY
  if (directory) await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 })
  return async (name: string) => {
    if (!directory) return
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ scale: 'css', path: join(directory, (mobile ? 'phone-' : 'desktop-') + name + '.png') })
  }
}
