import { expect, it } from 'vitest'
import { createCampaign } from '../campaign/model'
import { captureSystem } from '../campaign/system'
import { changed, compactTime } from './session'
import { findEvent } from './target'

it('never promotes an approximate label to a new day or year', () => {
  expect(compactTime(0, 'kerbin')).toBe('Y1 D1 00:00')
  expect(compactTime(9_201_000.5, 'kerbin')).toBe('Y1 D426 05:50:00.5')
  expect(compactTime(9_205_923.546383055, 'kerbin')).toBe('≈ Y2 D1 01:12:03.546')
  expect(compactTime(426 * 21600 - 0.00001, 'kerbin')).toBe('≈ Y1 D426 05:59:59.999')
  expect(compactTime(-0.00001, 'earth')).toBe('≈ 1950 D365 23:59:59.999')
})

it('keys freshness by owner, event instant, local generation and system evidence, independently of labels', async () => {
  const campaign = createCampaign('Same', await captureSystem('stock'))
  const target = { missionId: 'owner', eventId: 'burn' }
  campaign.missions.push({ id: 'owner', title: 'Same', revision: '1', events: [{
    id: 'burn', revision: '1', utS: 0, priority: 'normal', intervention: false, title: 'Same',
    status: 'planned', notes: '', provenance: { kind: 'manual' },
  }] })
  const before = { campaign, token: 'first' }
  const next = structuredClone(before)
  const { mission, event } = findEvent(next.campaign, target)!
  expect(changed(before, next, target)).toBeUndefined()
  next.token = 'second'
  expect(changed(before, next, target)).toMatch(/restored/)
  next.campaign.revision = '2'
  expect(changed(before, next, target)).toMatch(/elsewhere/)
  event.utS = Number.MIN_VALUE
  expect(changed(before, next, target)).toMatch(/event changed/)
  const { requirements } = next.campaign.system
  next.campaign.system.requirements = { ...requirements, identity: { ...requirements.identity, referenceFingerprint: 'new' } }
  expect(changed(before, next, target)).toMatch(/system changed/)
  next.campaign.missions.push({ ...mission, id: 'other' })
  mission.events = []
  expect(changed(before, next, target)).toMatch(/removed/)
})
