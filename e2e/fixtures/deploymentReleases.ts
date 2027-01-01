import { join } from 'node:path'
import type { Page } from '@playwright/test'
import type { Campaign } from '../../src/campaign'
import { seedRouteChecklist } from './routeChecklist.ts'
import { button, field } from './timeline.ts'

export const releaseUT = [9_201_000.5, 9_205_923.546383055, 9_210_846.592766108] as const
export const releaseTitle = (n: number) => 'Duna · Release ' + n + ' of 3'
export const revisedDeployment = 'Duna high carrier'
export const releaseEntry = (p: Page) => button(p, 'Schedule releases')
export const releaseReview = (p: Page) => p.getByRole('dialog', { name: 'Schedule releases', exact: true })
export const releaseReceipt = (p: Page) => p.getByRole('dialog', { name: 'Releases saved', exact: true })
export const selectRelease = (p: Page, n: number) => field(p, 'Add release ' + n)

export async function openRedHorizon(page: Page) {
  await page.goto('/timeline')
  await page.getByRole('button', { name: /Red Horizon.*Open/ }).click()
}

export async function openReleaseReview(page: Page) {
  await openRedHorizon(page)
  await button(page, 'Attached plans').click()
  await releaseEntry(page).click()
}

export async function anchorReleases(page: Page, time = '05:50:00.5') {
  await button(page, 'Set first release time').click()
  await field(page, 'Year').fill('1')
  await field(page, 'Day').fill('426')
  await field(page, 'Time').fill(time)
}

type Options = {
  start?: 'full' | 'route' | 'relay'
  geometry?: 'blocked' | 'marginal' | 'unchecked'
  variant?: 'dense' | 'near' | 'custom'
  long?: boolean
  events?: number
  shift?: number
  empty?: boolean
  twins?: boolean
}

// Separate synthetic setup from user actions. Reuse 19C's real Duna route,
// working database, dense distribution, near-limit padding and custom pack.
export async function seedReleases(page: Page, options: Options = {}): Promise<Campaign> {
  const dense = options.variant === 'dense' || options.variant === 'near'
  const data = await seedRouteChecklist(page, { attached: true, prepareOnly: true, ...options,
    events: options.events ?? (dense ? 485 : 0) })
  return page.evaluate(async ({ data, options, anchor, revisedDeployment }) => {
    const { state, plans, named, storage, stock: { stockPack }, refs, campaign: { campaigns } } = window.AttachmentFixture
    const owner = data.missions[0]!
    const twin = data.missions[1]!
    if (options.shift) twin.events.push(...owner.events.splice(-options.shift))
    if (options.twins) twin.title = owner.title
    if (options.empty) for (const m of data.missions) m.events = []
    else {
      const first = twin.events[0]!
      Object.assign(first, {
        title: 'Antenna check', status: 'planned', intervention: true, utS: anchor - 120, durationS: 30,
      })
      if (owner.events[0] && options.variant !== 'near') Object.assign(owner.events[0], {
        title: 'Check the fuel reserve', priority: 'high', status: 'completed', notes: 'Crew A · Centred on Duna',
      })
    }

    const custom = owner.snapshot!.plan.customPack
    const db = await storage.openWorkingPlanDatabase(indexedDB)
    try {
      const current = await db.read()
      const record = storage.readWorkingRecord(current.value)
      const source = await plans.validatePlanningSnapshot(record?.draft, custom)
      if (source.status !== 'valid') throw Error(JSON.stringify(source.issues))
      const body = stockPack.bodies.find(b => b.id === 'stock:duna')!
      const preset = refs.createPlanetaryReferenceResolver(stockPack).relayPreset(body.id)!
      const relay = state.defaultRelay(body, preset, source.value.radio!)
      const profile = relay.profiles.get(body.id)!
      if (profile.altitude !== '426.667' || relay.safetyMargin !== '10') throw Error('Duna reference changed')
      if (custom) profile.adoptedPreset = preset
      if (options.geometry === 'blocked') relay.satelliteCount = 2
      if (options.geometry === 'unchecked' || options.geometry === 'marginal') {
        // Marginal example places the SOI just above apoapsis (within tolerance).
        Object.assign(profile, { edited: true, altitudeAutomatic: false,
          soi: options.geometry === 'unchecked' ? '' : '746.667000001' })
      }
      const input = { ...source.value, relay }
      const draft = await plans.captureWorkingDraft(input, custom)
      if (draft.status !== 'valid') throw Error(JSON.stringify(draft.issues))
      if ((await db.write(current, draft.value)).status !== 'saved') throw Error('Fixture write failed')
      const revised = await plans.captureWorkingDraft({ ...input, relay: { ...relay, deploymentMode: 'higher' } }, custom)
      if (revised.status !== 'valid') throw Error(JSON.stringify(revised.issues))
      await named.changePlan({ kind: 'create', draft: revised.value, name: revisedDeployment })
      const captured = await plans.capturePortablePlan(input, custom, options.start === 'full'
        ? plans.planSections : options.start === 'route' ? ['mission', 'signals'] : ['relay'])
      if (captured.status !== 'valid') throw Error(JSON.stringify(captured.issues))
      owner.snapshot!.plan = captured.value
    } finally { db.close() }

    const checked = await campaigns.inspect(JSON.stringify({ kind: 'ksp-deltav-campaign', version: 1, campaign: data }))
    if (checked.status !== 'ok') throw Error(checked.message)
    const saved = await checked.value.commit()
    if (saved.status !== 'ok') throw Error(saved.message)
    return saved.value.campaign
  }, { data, options, anchor: releaseUT[0], revisedDeployment })
}

export async function releaseGallery(page: Page, mobile: boolean) {
  const directory = process.env.RELEASE_GALLERY
  if (directory) await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 })
  return async (name: string, anchor?: string) => {
    if (!directory) return
    if (anchor) await page.locator(anchor).first().evaluate(node => node.scrollIntoView({ block: 'center' }))
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ scale: 'css', path: join(directory, (mobile ? 'phone-' : 'desktop-') + name + '.png') })
  }
}
