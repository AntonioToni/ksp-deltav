import type { Page } from '@playwright/test'
import { build } from 'vite'
import type { Campaign, LoadedCampaign } from '../../src/campaign'
import { career } from './timeline.ts'

// Build only in memory, like campaignBundle. Expose actual contracts solely on a
// Playwright-fulfilled blank document in a clean browser context.
const modules = {
  state: 'planning/state', plans: 'planning/snapshots', named: 'planning/namedPlanDatabase',
  storage: 'planning/workingPlanDatabase', campaign: 'campaign/index', stock: 'data/stock',
  packs: 'data/planetPacks', refs: 'data/planetaryReferences', orbits: 'data/signalOrbitalCatalog',
}

declare global {
  interface Window {
    AttachmentFixture: {
      state: typeof import('../../src/planning/state')
      plans: typeof import('../../src/planning/snapshots')
      named: typeof import('../../src/planning/namedPlanDatabase')
      storage: typeof import('../../src/planning/workingPlanDatabase')
      campaign: typeof import('../../src/campaign')
      stock: typeof import('../../src/data/stock')
      packs: typeof import('../../src/data/planetPacks')
      refs: typeof import('../../src/data/planetaryReferences')
      orbits: typeof import('../../src/data/signalOrbitalCatalog')
    }
  }
}

async function bundle() {
  const entry = process.cwd() + '/e2e/fixtures/attachment.browser.ts'
  const result = await build({
    configFile: false, logLevel: 'silent',
    plugins: [{
      name: 'attachment-fixture',
      resolveId: id => id === entry ? id : undefined,
      load: id => id === entry ? Object.entries(modules)
        .map(([name, path]) => `export * as ${name} from "../../src/${path}.ts"`).join('\n') : undefined,
    }],
    build: { write: false, lib: { entry, name: 'AttachmentFixture', formats: ['iife'] } },
  })
  const output = Array.isArray(result) ? result[0] : result
  const chunk = output && 'output' in output && output.output.find(file => file.type === 'chunk')
  if (!chunk || chunk.type !== 'chunk') throw Error('Attachment fixture missing.')
  return chunk.code
}

let built: Promise<string> | undefined
export async function attachmentFixture(page: Page) {
  built ??= bundle()
  await page.route('**/__attachment-fixture', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }), { times: 1 })
  await page.goto('/__attachment-fixture')
  await page.addScriptTag({ content: await built })
}

type Options = {
  size?: number
  wholeSeconds?: boolean
  full?: boolean
  empty?: boolean
  long?: boolean
  attached?: 'mission' | 'relay' | 'all'
}

export async function seedAttached(page: Page, options: Options = {}): Promise<Campaign> {
  const data = career(options.size)
  data.name = 'Red Horizon'
  if (!options.wholeSeconds) data.missions[0]!.events[1]!.utS! += .125
  if (options.long) data.missions[0]!.title += ' · Polar communications, transfer and sample return to Kerbin'
  if (options.empty) data.missions = []
  await attachmentFixture(page)
  return page.evaluate(async ({ data, options }) => {
    const { state, plans, named, storage, campaign, stock: { stockPack }, refs, orbits } = window.AttachmentFixture
    const radio = state.defaultRadio(stockPack.id)
    const body = stockPack.bodies.find(b => b.id === 'stock:duna')!
    const relay = state.defaultRelay(body, refs.createPlanetaryReferenceResolver(stockPack).relayPreset(body.id), radio)
    const catalog = orbits.getSignalOrbitalCatalog(stockPack)
    const signals = state.defaultSignals(catalog.bodies, stockPack.transferHubBodyId, body.id, 'date')
    const mission = {
      ...state.defaultMission(stockPack, true), startId: 'stock:kerbin:orbit', endId: 'stock:duna:orbit',
      waypointIds: ['stock:mun:orbit', 'stock:minmus:orbit', 'stock:mun:orbit'], redundancy: 10,
    }
    const source = { mission, relay, signals, radio }
    const draft = await plans.captureWorkingDraft(source)
    if (draft.status !== 'valid') throw Error(JSON.stringify(draft.issues))
    const db = await storage.openWorkingPlanDatabase(indexedDB)
    try {
      const expected = await db.read()
      if (expected.present || (await db.write(expected, draft.value)).status !== 'saved') throw Error('Expected fresh profile.')
    } finally { db.close() }

    for (const [name, rangeMultiplier] of [['Mun relay survey', '1'], ['Extended range', '2']] as const) {
      const other = await plans.captureWorkingDraft({
        mission: { ...mission, endId: 'stock:mun:orbit', waypointIds: [] },
        relay: { ...relay, satelliteCount: 4, deploymentMode: 'higher' },
        signals, radio: { ...radio, rangeMultiplier },
      })
      if (other.status !== 'valid') throw Error(JSON.stringify(other.issues))
      await named.changePlan({ kind: 'create', draft: other.value, name })
    }
    if (options.full || options.attached) {
      const capture = await plans.capturePortablePlan(source, undefined,
        options.attached === 'all' ? plans.planSections : [options.attached ?? 'mission'])
      if (capture.status !== 'valid') throw Error(JSON.stringify(capture.issues))
      const first = options.attached ? 0 : 1
      const end = options.full ? first + 8 : 1
      for (let i = first; i < end; i++) {
        const id = crypto.randomUUID(), revision = crypto.randomUUID()
        data.missions[i] ??= { id, revision, title: 'Expedition ' + (i + 1), events: [] }
        data.missions[i]!.snapshot = { id: crypto.randomUUID(), revision: crypto.randomUUID(), plan: capture.value }
      }
    }
    const checked = await campaign.campaigns.inspect(JSON.stringify({ kind: 'ksp-deltav-campaign', version: 1, campaign: data }))
    if (checked.status !== 'ok') throw Error(checked.message)
    const restored = await checked.value.commit()
    if (restored.status !== 'ok') throw Error(restored.message)
    return restored.value.campaign
  }, { data, options })
}

// A read-only assertion on the active page, without adding scripts to the app.
export async function readAttached(page: Page, id: string): Promise<LoadedCampaign> {
  return page.evaluate(key => new Promise<LoadedCampaign>((resolve, reject) => {
    const request = indexedDB.open('ksp-deltav:campaigns')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction('campaigns', 'readonly')
      const row = tx.objectStore('campaigns').get(key)
      tx.oncomplete = () => {
        db.close()
        if (!row.result?.json) return reject(Error('Missing campaign.'))
        resolve({ campaign: JSON.parse(row.result.json).campaign, token: row.result.token })
      }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
  }), id)
}
