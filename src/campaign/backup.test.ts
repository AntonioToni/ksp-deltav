import { expect, it } from 'vitest'
import text from '../../docs/examples/campaign.json?raw'
import frozen from '../planning/fixtures/v1.3.0.json?raw'
import { backupLimits, decodeBackup, encodeBackup } from './backup'
import { changeCampaign } from './model'
import { campaigns } from './repository'
import { checkSystem } from './system'

const invalid = expect.objectContaining({ code: 'invalid' })
const plan = JSON.parse(frozen).mission

function attached() {
  const campaign = decodeBackup(text)
  const { id, revision } = campaign.missions[0]!
  return changeCampaign(campaign, { type: 'attach-snapshot', missionId: id, missionRevision: revision, plan })
}

it('reads the documented backup with the frozen v1.3.0 mission and detaches both copies', async () => {
  const campaign = attached()
  const restored = decodeBackup(encodeBackup(campaign))
  expect(restored).toEqual(campaign)
  const snapshot = restored.missions[0]!.snapshot!
  expect((await checkSystem(restored.system, [snapshot.plan]))()).toBe(true)
  snapshot.plan.sections.length = 0
  expect(campaign.missions[0]!.snapshot!.plan.sections).toEqual(['mission'])
})

it('rejects invalid fixtures before opening storage', async () => {
  const document = JSON.parse(text)
  const { campaign } = document
  const mission = campaign.missions[0]
  const event = mission.events[0]
  for (const bad of [
    '', '{', '[]', JSON.stringify(plan), text.replace('"utS": 0', '"utS": 1e500'),
    ...['__proto__', 'prototype', 'constructor'].map(key => JSON.stringify({ ...document, [key]: {} })),
    ...[{ id: event.id }, { createdAt: -1 }, { missions: [mission, mission] },
      { missions: [{ ...mission, campaignId: crypto.randomUUID() }] },
      { missions: [{ ...mission, events: [{ ...event, missionId: crypto.randomUUID() }] }] },
      { missions: [{ ...mission, events: [{ ...event, priority: 'automatic' }] }] },
    ].map(fields => JSON.stringify({ ...document, campaign: { ...campaign, ...fields } })),
  ]) expect(await campaigns.inspect(bad)).toMatchObject({ status: 'error', code: 'invalid' })
  expect(await campaigns.inspect(JSON.stringify({ ...document, version: 2 }))).toMatchObject({ code: 'unsupported' })
  const broken = attached()
  broken.missions[0]!.snapshot!.plan.inputs.mission!.endId = 'unknown'
  expect(await campaigns.inspect(encodeBackup(broken))).toMatchObject({ code: 'invalid' })
})

it('bounds UTF-8 bytes exactly and rejects excessive nesting, strings and node counts', () => {
  const compact = encodeBackup({ ...decodeBackup(text), name: 'Δ' })
  const exact = compact + ' '.repeat(backupLimits.bytes - new TextEncoder().encode(compact).length)
  expect(decodeBackup(exact).name).toBe('Δ')
  expect(() => decodeBackup(exact + ' ')).toThrow(invalid)
  for (const [value, message] of [
    ['['.repeat(32) + '0' + ']'.repeat(32), /nesting/],
    [JSON.stringify(Array(backupLimits.nodes).fill(0)), /Too many/],
    [JSON.stringify('x'.repeat(backupLimits.text + 1)), /Text too long/],
  ] as const) expect(() => decodeBackup(value)).toThrow(message)
})

it('bounds the compact embedded plan before attempting semantic validation', () => {
  const campaign = attached()
  const snapshot = campaign.missions[0]!.snapshot!
  const padding = Array<string>(32).fill('x'.repeat(16_000))
  padding.push('')
  Object.assign(snapshot.plan.inputs, { padding })
  padding[32] = 'x'.repeat(backupLimits.planBytes - new TextEncoder().encode(JSON.stringify(snapshot.plan)).length)
  expect(decodeBackup(encodeBackup(campaign))).toEqual(campaign)
  padding[32] += 'x'
  expect(() => encodeBackup(campaign)).toThrow(/byte limit/)
})
