import { expect, it } from 'vitest'
import { decodeBackup, encodeBackup } from '../../../../src/campaign/backup'
import { checkSystem } from '../../../../src/campaign/system'
import { byteLength, review } from '../plans'
import { attach, profiles, project, scenario, size } from './model'

it.each(profiles)('%s · compare projections to the unchanged v1 writer and reader', async profile => {
  const { base, plans, installed } = await scenario(profile)
  const rows = project(base, plans)
  const expected = {
    Combined: [8, 16, 24, 24], Split: [8, 16, 32, 64], OPM: [8, 16, 32, 64], Atlas: [8, 12, 12, 12],
    Mixed: [8, 16, 32, 64], Dense: [8, 16, 32, 64], AtlasLogs: [8, 8, 8, 8], Shape: [8, 12, 12, 12],
  }
  expect(rows.map(r => r.feasible)).toEqual(expected[profile])
  if (profile === 'Shape') expect(rows[1]!.reason).toBe('values')
  if (profile === 'Atlas' || profile === 'AtlasLogs') expect(rows[1]!.reason).toBe('bytes')
  const actual = rows[0]!
  let full = base
  for (let i = 0; i < actual.feasible; i++) full = attach(full, i, plans[i % plans.length]!)
  const text = encodeBackup(full)
  const restored = decodeBackup(text)
  expect(encodeBackup(restored)).toBe(text)
  expect(size(restored)).toEqual({ bytes: actual.bytes, nodes: actual.nodes })
  const copies = restored.missions.flatMap(m => m.snapshot ? [m.snapshot.plan] : [])
  expect((await checkSystem(restored.system, copies, installed))()).toBe(true)
  const fail = actual.reason === 'count' ? /Too many mission snapshots/ :
    actual.reason === 'bytes' ? /byte limit/ : /Too many values/
  expect(() => encodeBackup(attach(full, copies.length, plans[copies.length % plans.length]!))).toThrow(fail)
  expect(encodeBackup(full)).toBe(text)
  if (profile === 'Combined') expect(byteLength(JSON.stringify(plans[0]))).toBe(3920)
  if (profile === 'Atlas') expect(byteLength(JSON.stringify(plans[0]))).toBe(162634)
  if (profile === 'Dense') {
    expect(restored.missions).toHaveLength(100)
    expect(restored.missions.slice(0, 4).map(m => m.events.length)).toEqual([500, 500, 500, 500])
  }
  console.log('capacity', JSON.stringify({ profile, planBytes: plans.map(plan => byteLength(JSON.stringify(plan))), rows }))
})

it('requires a separate owner even below eight, permits replacement at eight, and frees exactly one space on removal', async () => {
  const { base, plans } = await scenario('Split')
  let full = attach(base, 0, plans[0]!)
  expect(() => attach(full, 0, plans[1]!)).toThrow(/Explicit replacement/)
  for (let i = 1; i < 8; i++) full = attach(full, i, plans[i % plans.length]!)
  const original = full.missions[0]!.snapshot!
  const replaced = (await review(full, 0, 'replace', plans[1])).commit(full)
  const next = replaced.missions[0]!.snapshot!
  expect(next.id).toBe(original.id)
  expect(next.revision).not.toBe(original.revision)
  expect(() => attach(replaced, 8, plans[0]!)).toThrow(/Too many mission snapshots/)
  const removed = (await review(replaced, 0, 'remove')).commit(replaced)
  const filled = (await review(removed, 8, 'attach', plans[0])).commit(removed)
  expect(filled.missions.filter(m => m.snapshot)).toHaveLength(8)
  expect(filled.missions[8]!.snapshot!.id).not.toBe(original.id)
  expect(decodeBackup(encodeBackup(filled))).toEqual(filled)
})
